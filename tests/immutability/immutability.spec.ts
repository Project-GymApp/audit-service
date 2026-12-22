import { randomUUID } from 'node:crypto';
import type { Client } from 'pg';
import { appUrl, inTenant, insertRecord, ownerUrl, partitionOf, rawClient } from '../support/db';

describe('records are immutable (US2)', () => {
  let app: Client;
  let owner: Client;
  const tenantId = randomUUID();
  const now = new Date();
  const later = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 15));
  let recordId: string;
  let laterId: string;

  beforeAll(async () => {
    app = await rawClient(appUrl());
    owner = await rawClient(ownerUrl());
    await owner.query('SELECT ensure_activity_partition($1::date)', [later.toISOString().slice(0, 10)]);
    recordId = await inTenant(app, tenantId, () => insertRecord(app, tenantId, now));
    laterId = await inTenant(app, tenantId, () => insertRecord(app, tenantId, later));
  });

  afterAll(async () => {
    await app.end();
    await owner.end();
  });

  const snapshot = async () =>
    (await owner.query('SELECT * FROM activity_logs WHERE tenant_id = $1 ORDER BY id', [tenantId])).rows;

  const statements = (table: string, id: string) => [
    `UPDATE ${table} SET description = 'rewritten' WHERE id = '${id}'`,
    `DELETE FROM ${table} WHERE id = '${id}'`,
    `TRUNCATE ${table}`,
  ];

  it.each([
    ['the parent', () => 'activity_logs', () => recordId],
    ['this month', () => partitionOf(now), () => recordId],
    ['a partition created later', () => partitionOf(later), () => laterId],
  ])('the application role can change nothing on %s', async (_n, table, id) => {
    const before = await snapshot();
    for (const sql of statements(table(), id())) {
      await expect(inTenant(app, tenantId, () => app.query(sql))).rejects.toThrow(/permission denied/);
    }
    expect(await snapshot()).toEqual(before);
  });

  it.each([
    ['the parent', () => 'activity_logs', () => recordId],
    ['this month', () => partitionOf(now), () => recordId],
    ['a partition created later', () => partitionOf(later), () => laterId],
  ])('the owner can change nothing on %s', async (_n, table, id) => {
    const before = await snapshot();
    for (const sql of statements(table(), id())) {
      await expect(inTenant(owner, tenantId, () => owner.query(sql))).rejects.toThrow(/activity records are immutable/);
    }
    expect(await snapshot()).toEqual(before);
  });
});
