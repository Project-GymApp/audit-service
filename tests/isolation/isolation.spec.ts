import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { appUrl, inTenant, insertRecord, ownerUrl, rawClient } from '../support/db';

/**
 * User Story 5, FR-026, SC-006: 002's isolation guarantees, ported by name
 * (database role, RLS direct, tenant variable required, RLS write guard,
 * schema audit), proven as audit_app through a raw client - so they cannot
 * depend on application code.
 */
describe('two gyms never meet (US5)', () => {
  let app: Client;
  let owner: Client;
  const gymA = randomUUID();
  const gymB = randomUUID();

  beforeAll(async () => {
    app = await rawClient(appUrl());
    owner = await rawClient(ownerUrl());
    await inTenant(app, gymA, () => insertRecord(app, gymA));
    await inTenant(app, gymB, () => insertRecord(app, gymB));
  });

  afterAll(async () => {
    await app.end();
    await owner.end();
  });

  const tenantsSeen = async (tenant: string | null) =>
    inTenant(app, tenant, async () =>
      (await app.query<{ tenant_id: string }>('SELECT DISTINCT tenant_id FROM activity_logs WHERE tenant_id = ANY($1)', [[gymA, gymB]]))
        .rows.map((r) => r.tenant_id));

  describe('database role', () => {
    it('audit_app is neither superuser nor BYPASSRLS, and owns nothing', async () => {
      const { rows } = await owner.query("SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = 'audit_app'");
      expect(rows[0]).toEqual({ rolsuper: false, rolbypassrls: false });
      const owned = await owner.query(
        "SELECT c.relname FROM pg_class c JOIN pg_roles r ON r.oid = c.relowner WHERE r.rolname = 'audit_app'");
      expect(owned.rows).toEqual([]);
    });

    it('audit_app holds exactly SELECT and INSERT on activity_logs, and nothing on any partition', async () => {
      const grants = await owner.query<{ table_name: string; privilege_type: string }>(
        "SELECT table_name, privilege_type FROM information_schema.role_table_grants WHERE grantee = 'audit_app' ORDER BY 1, 2");
      expect(grants.rows).toEqual([
        { table_name: 'activity_logs', privilege_type: 'INSERT' },
        { table_name: 'activity_logs', privilege_type: 'SELECT' },
      ]);
    });
  });

  describe('RLS direct / tenant variable required', () => {
    it('with no gym in scope, nothing is visible', async () => {
      expect(await tenantsSeen(null)).toEqual([]);
    });

    it('with gym A in scope, only gym A is visible', async () => {
      expect(await tenantsSeen(gymA)).toEqual([gymA]);
    });
  });

  describe('RLS write guard', () => {
    it('refuses a record for gym B written under gym A', async () => {
      await expect(inTenant(app, gymA, () => insertRecord(app, gymB))).rejects.toThrow(/row-level security/);
    });

    it('refuses a record written with no gym in scope', async () => {
      await expect(inTenant(app, null, () => insertRecord(app, gymA))).rejects.toThrow(/row-level security/);
    });
  });

  describe('schema audit', () => {
    it('every table but schema_migrations is a forced-RLS table or a partition of one', async () => {
      const { rows } = await owner.query<{ relname: string; rls: boolean; forced: boolean; partition: boolean }>(
        `SELECT c.relname, c.relrowsecurity AS rls, c.relforcerowsecurity AS forced, c.relispartition AS partition
           FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND c.relname <> 'schema_migrations'`);
      const parents = rows.filter((r) => !r.partition);
      expect(parents.map((r) => r.relname)).toEqual(['activity_logs']);
      expect(parents.every((r) => r.rls && r.forced)).toBe(true);
      // Partitions carry no policy of their own; the grant test shows audit_app cannot reach them.
      expect(rows.filter((r) => r.partition).every((r) => r.relname.startsWith('activity_logs_'))).toBe(true);
    });
  });
});
