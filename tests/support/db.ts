import { Client } from 'pg';

/** Password migration 001 gives `audit_app` in tests. Never a real one. */
export const TEST_APP_PASSWORD = 'app_password_for_tests_only';

/** The owner URL with the restricted application role swapped in. */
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

/** A raw client, bypassing src/database entirely - isolation tests use it on purpose. */
export async function rawClient(url: string): Promise<Client> {
  const client = new Client({ connectionString: url });
  await client.connect();
  return client;
}

/** Runs `work` in a transaction with `virtue.tenant_id` set, as the app would. */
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

/**
 * Every record for `tenantId`, read as the owner. Filtered explicitly: the
 * test database's owner may be a superuser, which row-level security never
 * binds - isolation itself is proven as audit_app, in tests/isolation.
 */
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
