import { randomUUID } from 'node:crypto';
import { seed } from '../support/db';
import { RunningService } from '../support/service';
import { TestIssuer } from '../support/tokens';

/**
 * FR-019, SC-006: as gym A, gym B's entity, staff member and period read
 * exactly like identifiers that never existed.
 */
describe('C17 never crosses gyms', () => {
  let issuer: TestIssuer;
  let service: RunningService;
  let base: string;
  let token: string;
  const gymA = randomUUID();
  const gymB = randomUUID();
  const clientOfB = randomUUID();
  const staffOfB = randomUUID();

  beforeAll(async () => {
    issuer = await TestIssuer.start();
    service = await RunningService.start({ AUTH_JWKS_URL: issuer.jwksUrl });
    base = `${await service.url('application')}/internal/v1/activity`;
    token = await issuer.service();
    await seed(gymB, [{ occurredAt: new Date(Date.now() - 60_000), entityType: 'CLIENT', entityId: clientOfB, staffId: staffOfB }]);
  });

  afterAll(async () => {
    await service.stop();
    await issuer.stop();
  });

  const asA = async (query: string) => {
    const res = await fetch(`${base}${query}`, { headers: { authorization: `Bearer ${token}`, 'X-Virtue-Tenant-Id': gymA } });
    return { status: res.status, body: await res.text() };
  };

  it.each([
    ["gym B's client", () => `?entityType=CLIENT&entityId=${clientOfB}`, () => `?entityType=CLIENT&entityId=${randomUUID()}`],
    ["gym B's staff member", () => `?actorStaffId=${staffOfB}`, () => `?actorStaffId=${randomUUID()}`],
    ["gym B's recent activity", () => '', () => ''],
  ])('%s reads as unknown', async (_n, theirs, unknown) => {
    const a = await asA(theirs());
    const b = await asA(unknown());
    expect(a).toEqual({ status: 200, body: '{"items":[],"nextCursor":null}' });
    expect(a).toEqual(b);
  });
});
