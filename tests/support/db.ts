import { Client } from 'pg';

export const TEST_APP_PASSWORD = 'app_password_for_tests_only';

export function appUrlFrom(ownerUrl: string): string {
  const url = new URL(ownerUrl);
  url.username = 'audit_app';
  url.password = TEST_APP_PASSWORD;
  return url.toString();
}

export function ownerUrl(): string {
  const url = process.env.TEST_DB_URL;
  if (!url) throw new Error('TEST_DB_URL is not set - global setup did not run');
  return url;
}

export function appUrl(): string {
  return process.env.TEST_APP_DB_URL ?? appUrlFrom(ownerUrl());
}

export async function rawClient(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

export async function inTenant<T>(client: Client, tenantId: string | null, work: () => Promise<T>): Promise<T> {
  await client.query('BEGIN');
  try {
    if (tenantId) await client.query("SELECT set_config('virtue.tenant_id', $1, true)", [tenantId]);
    const result = await work();
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  }
}

export interface Row {
  id: string;
  tenant_id: string;
  event_id: string;
  producer: string;
  action: string;
  actor_type: string;
  staff_id: string | null;
  entity_type: string;
  entity_id: string | null;
  related_type: string | null;
  related_id: string | null;
  description: string;
  recognised: boolean;
  occurred_at: Date;
  recorded_at: Date;
}

export async function records(tenantId: string): Promise<Row[]> {
  const owner = await rawClient(ownerUrl());
  try {
    return await inTenant(owner, tenantId, async () =>
      (await owner.query<Row>('SELECT * FROM activity_logs WHERE tenant_id = $1 ORDER BY occurred_at, recorded_at', [tenantId])).rows,
    );
  } finally {
    await owner.end();
  }
}

export async function insertRecord(client: Client, tenantId: string, occurredAt: Date = new Date()): Promise<string> {
  const id = (await client.query<{ id: string }>('SELECT gen_random_uuid() AS id')).rows[0].id;
  await client.query(
    `INSERT INTO activity_logs (id, tenant_id, event_id, producer, action, actor_type, staff_id, entity_type,
       entity_id, description, recognised, occurred_at)
     VALUES ($1, $2, gen_random_uuid(), 'people', 'people.client.deactivated', 'SYSTEM', NULL, 'CLIENT',
       gen_random_uuid(), 'Cliente desactivado', true, $3)`,
    [id, tenantId, occurredAt],
  );
  return id;
}

export function partitionOf(when: Date): string {
  return `activity_logs_${when.toISOString().slice(0, 7).replace('-', '_')}`;
}

export interface Seed {
  occurredAt: Date;
  entityType?: string;
  entityId?: string | null;
  relatedType?: string | null;
  relatedId?: string | null;
  staffId?: string | null;
  action?: string;
}

export async function seed(tenantId: string, rows: Seed[]): Promise<string[]> {
  const app = await rawClient(appUrl());
  try {
    return await inTenant(app, tenantId, async () => {
      const ids: string[] = [];
      for (const r of rows) {
        const { rows: out } = await app.query<{ id: string }>(
          `INSERT INTO activity_logs (id, tenant_id, event_id, producer, action, actor_type, staff_id, entity_type,
             entity_id, related_type, related_id, description, recognised, occurred_at)
           VALUES (gen_random_uuid(), $1, gen_random_uuid(), split_part($2, '.', 1), $2, $3, $4, $5, $6, $7, $8, 'seeded', true, $9)
           RETURNING id`,
          [tenantId, r.action ?? 'people.client.updated', r.staffId ? 'STAFF' : 'SYSTEM', r.staffId ?? null,
            r.entityType ?? 'CLIENT', r.entityId ?? null, r.relatedType ?? null, r.relatedId ?? null, r.occurredAt],
        );
        ids.push(out[0].id);
      }
      return ids;
    });
  } finally {
    await app.end();
  }
}
