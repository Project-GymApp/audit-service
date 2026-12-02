import { randomUUID } from 'node:crypto';
import { seed } from '../support/db';
import { RunningService } from '../support/service';
import { TestIssuer } from '../support/tokens';

/** contracts/activity-query.md: C17's filters, order, paging and refusals (FR-017-FR-022). */
interface Item {
  id: string;
  action: string;
  actorType: string;
  staffId: string | null;
  entityType: string;
  entityId: string | null;
  relatedType: string | null;
  relatedId: string | null;
  description: string;
  occurredAt: string;
}

describe('C17 - query activity', () => {
  let issuer: TestIssuer;
  let service: RunningService;
  let base: string;
  let token: string;

  const gym = randomUUID();
  const client = randomUUID();
  const staff = randomUUID();
  const t0 = Date.now() - 60 * 60_000; // an hour ago, within this month's or last month's partition
  const at = (minutes: number) => new Date(t0 + minutes * 60_000);

  beforeAll(async () => {
    issuer = await TestIssuer.start();
    service = await RunningService.start({ AUTH_JWKS_URL: issuer.jwksUrl });
    base = `${await service.url('application')}/internal/v1/activity`;
    token = await issuer.service();
    await seed(gym, [
      { occurredAt: at(1), entityType: 'CLIENT', entityId: client, staffId: staff, action: 'people.client.registered' },
      { occurredAt: at(2), entityType: 'BRANCH', entityId: randomUUID(), staffId: staff, action: 'organization.branch.created' },
      { occurredAt: at(3), entityType: 'PAYMENT', entityId: randomUUID(), relatedType: 'CLIENT', relatedId: client, action: 'billing.payment.registered' },
      { occurredAt: at(4), entityType: 'CLIENT', entityId: randomUUID(), staffId: null },
      { occurredAt: at(5), entityType: 'CLIENT', entityId: client, staffId: null, action: 'people.client.updated' },
    ]);
  });

  afterAll(async () => {
    await service.stop();
    await issuer.stop();
  });

  const get = async (query = '', headers: Record<string, string> = {}) =>
    fetch(`${base}${query}`, { headers: { authorization: `Bearer ${token}`, 'X-Virtue-Tenant-Id': gym, ...headers } });
  const items = async (query = '') => ((await (await get(query)).json()) as { items: Item[]; nextCursor: string | null });

  it('returns recent activity newest first', async () => {
    const page = await items();
    expect(page.items.map((i) => i.occurredAt)).toEqual([5, 4, 3, 2, 1].map((m) => at(m).toISOString()));
    expect(page.nextCursor).toBeNull();
    expect(page.items[0]).toEqual(expect.objectContaining({ actorType: 'SYSTEM', staffId: null, description: 'seeded' }));
  });

  it("one entity's history includes records where it is the related entity", async () => {
    const page = await items(`?entityType=CLIENT&entityId=${client}`);
    expect(page.items.map((i) => i.action)).toEqual(['people.client.updated', 'billing.payment.registered', 'people.client.registered']);
    expect(page.items[1]).toEqual(expect.objectContaining({ relatedType: 'CLIENT', relatedId: client }));
  });

  it("one staff member's actions", async () => {
    const page = await items(`?actorStaffId=${staff}`);
    expect(page.items.map((i) => i.action)).toEqual(['organization.branch.created', 'people.client.registered']);
  });

  it('a period, from inclusive and to exclusive, combined with an entity', async () => {
    const page = await items(`?from=${at(2).toISOString()}&to=${at(5).toISOString()}`);
    expect(page.items.map((i) => i.occurredAt)).toEqual([4, 3, 2].map((m) => at(m).toISOString()));
    const both = await items(`?entityType=CLIENT&entityId=${client}&from=${at(2).toISOString()}`);
    expect(both.items.map((i) => i.action)).toEqual(['people.client.updated', 'billing.payment.registered']);
  });

  it('pages with a cursor, and a page boundary does not shift when records arrive', async () => {
    const first = await items('?limit=2');
    expect(first.items.map((i) => i.occurredAt)).toEqual([5, 4].map((m) => at(m).toISOString()));
    expect(first.nextCursor).toEqual(expect.any(String));

    // A newer record lands between the two reads.
    await seed(gym, [{ occurredAt: at(6) }]);

    const second = await items(`?limit=2&cursor=${encodeURIComponent(first.nextCursor!)}`);
    expect(second.items.map((i) => i.occurredAt)).toEqual([3, 2].map((m) => at(m).toISOString()));
  });

  it.each([
    ['no gym', '', { 'X-Virtue-Tenant-Id': '' }],
    ['a malformed gym', '', { 'X-Virtue-Tenant-Id': 'gym-norte' }],
    ['entityType without entityId', '?entityType=CLIENT', {}],
    ['a malformed entityId', '?entityType=CLIENT&entityId=x', {}],
    ['a limit over 100', '?limit=101', {}],
    ['a malformed date', '?from=yesterday', {}],
    ['a forged cursor', '?cursor=not-a-cursor', {}],
    ['an unknown parameter', '?tenantId=x', {}],
  ])('%s is 400', async (_n, query, headers) => {
    expect((await get(query, headers as Record<string, string>)).status).toBe(400);
  });

  it('checks the gym and the query only after authentication', async () => {
    const res = await fetch(`${base}?limit=999`, { headers: { 'X-Virtue-Tenant-Id': 'gym-norte' } });
    expect(res.status).toBe(401);
  });
});
