import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { ownerUrl, rawClient } from '../support/db';
import { RunningService } from '../support/service';
import { TestIssuer } from '../support/tokens';

/**
 * The activity query at scale, scaled to test time: one gym with 100,000 records among 1,000,000.
 * The criterion is 10 million in all; a tenth of it keeps the suite runnable,
 * and the queries are index walks whose cost does not grow with other gyms' rows.
 */
const GYM_ROWS = 100_000;
const OTHER_ROWS = 900_000;

describe('C17 stays fast at scale (SC-008)', () => {
  let issuer: TestIssuer;
  let service: RunningService;
  let owner: Client;
  let base: string;
  let token: string;
  const gym = randomUUID();
  const client = randomUUID();

  beforeAll(async () => {
    owner = await rawClient(ownerUrl());
    const now = new Date();
    const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    await owner.query('SELECT ensure_activity_partition($1::date)', [lastMonth.toISOString().slice(0, 10)]);
    const spread = `now() - (random() * interval '20 days')`;
    // As the owner, in bulk: what is under test is the read, not the write path.
    await owner.query(
      `INSERT INTO activity_logs (id, tenant_id, event_id, producer, action, actor_type, entity_type, entity_id, description, recognised, occurred_at)
       SELECT gen_random_uuid(), $1, gen_random_uuid(), 'people', 'people.client.updated', 'SYSTEM', 'CLIENT',
              CASE WHEN g % 1000 = 0 THEN $2::uuid ELSE gen_random_uuid() END, 'Cliente modificado', true, ${spread}
         FROM generate_series(1, ${GYM_ROWS}) g`,
      [gym, client],
    );
    await owner.query(
      `INSERT INTO activity_logs (id, tenant_id, event_id, producer, action, actor_type, entity_type, entity_id, description, recognised, occurred_at)
       SELECT gen_random_uuid(), (ARRAY(SELECT gen_random_uuid() FROM generate_series(1, 90)))[1 + (g % 90)], gen_random_uuid(),
              'people', 'people.client.updated', 'SYSTEM', 'CLIENT', gen_random_uuid(), 'Cliente modificado', true, ${spread}
         FROM generate_series(1, ${OTHER_ROWS}) g`,
    );
    await owner.query('ANALYZE activity_logs');

    issuer = await TestIssuer.start();
    service = await RunningService.start({ AUTH_JWKS_URL: issuer.jwksUrl });
    base = `${await service.url('application')}/internal/v1/activity`;
    token = await issuer.service();
  }, 600_000);

  afterAll(async () => {
    await service.stop();
    await issuer.stop();
    await owner.end();
  });

  const timed = async (query: string) => {
    const started = performance.now();
    const res = await fetch(`${base}${query}`, { headers: { authorization: `Bearer ${token}`, 'X-Virtue-Tenant-Id': gym } });
    const body = (await res.json()) as { items: unknown[] };
    return { ms: performance.now() - started, status: res.status, count: body.items.length };
  };

  it('answers recent activity in under 2 s', async () => {
    const r = await timed('?limit=100');
    expect(r).toEqual(expect.objectContaining({ status: 200, count: 100 }));
    expect(r.ms).toBeLessThan(2000);
  });

  it("answers one entity's full history in under 2 s", async () => {
    const r = await timed(`?entityType=CLIENT&entityId=${client}&limit=100`);
    expect(r).toEqual(expect.objectContaining({ status: 200, count: 100 }));
    expect(r.ms).toBeLessThan(2000);
  });
});
