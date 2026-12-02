import { withTenant } from '../database/db';

/** One page of C17, read inside the gym's own scope (FR-018). */
export interface ActivityFilter {
  readonly entityType?: string;
  readonly entityId?: string;
  readonly actorStaffId?: string;
  readonly from?: Date;
  readonly to?: Date;
  readonly after?: Cursor;
  readonly limit: number;
}

export interface Cursor {
  readonly occurredAt: Date;
  readonly id: string;
}

export interface ActivityItem {
  readonly id: string;
  readonly action: string;
  readonly actorType: string;
  readonly staffId: string | null;
  readonly entityType: string;
  readonly entityId: string | null;
  readonly relatedType: string | null;
  readonly relatedId: string | null;
  readonly description: string;
  readonly occurredAt: string;
}

interface Row {
  id: string;
  action: string;
  actor_type: string;
  staff_id: string | null;
  entity_type: string;
  entity_id: string | null;
  related_type: string | null;
  related_id: string | null;
  description: string;
  occurred_at: Date;
}

/**
 * Newest first, keyset-paged on (occurred_at, id): a record inserted while a
 * reader pages never shifts a page. One more row than asked is read to know
 * whether another page exists. The entity filter also matches the related
 * entity, so a client's history includes their payments.
 */
export async function findActivity(tenantId: string, f: ActivityFilter): Promise<{ items: ActivityItem[]; next?: Cursor }> {
  const { rows } = await withTenant(tenantId, (tx) =>
    tx.query<Row>(
      `SELECT id, action, actor_type, staff_id, entity_type, entity_id, related_type, related_id, description, occurred_at
         FROM activity_logs
        WHERE tenant_id = $1
          AND ($2::text IS NULL OR (entity_type = $2 AND entity_id = $3::uuid) OR (related_type = $2 AND related_id = $3::uuid))
          AND ($4::uuid IS NULL OR staff_id = $4::uuid)
          AND ($5::timestamptz IS NULL OR occurred_at >= $5)
          AND ($6::timestamptz IS NULL OR occurred_at < $6)
          AND ($7::timestamptz IS NULL OR (occurred_at, id) < ($7, $8::uuid))
        ORDER BY occurred_at DESC, id DESC
        LIMIT $9`,
      [tenantId, f.entityType ?? null, f.entityId ?? null, f.actorStaffId ?? null, f.from ?? null, f.to ?? null,
        f.after?.occurredAt ?? null, f.after?.id ?? null, f.limit + 1],
    ),
  );
  const page = rows.slice(0, f.limit);
  const last = page[page.length - 1];
  return {
    items: page.map((r) => ({
      id: r.id,
      action: r.action,
      actorType: r.actor_type,
      staffId: r.staff_id,
      entityType: r.entity_type,
      entityId: r.entity_id,
      relatedType: r.related_type,
      relatedId: r.related_id,
      description: r.description,
      occurredAt: r.occurred_at.toISOString(),
    })),
    next: rows.length > f.limit && last ? { occurredAt: last.occurred_at, id: last.id } : undefined,
  };
}

/** Opaque to callers; carries no gym, so a cursor is useless outside its own scope. */
export function encodeCursor(c: Cursor): string {
  return Buffer.from(JSON.stringify([c.occurredAt.toISOString(), c.id])).toString('base64url');
}

export function decodeCursor(text: string): Cursor | undefined {
  try {
    const [at, id] = JSON.parse(Buffer.from(text, 'base64url').toString('utf8')) as [string, string];
    const occurredAt = new Date(at);
    if (Number.isNaN(occurredAt.getTime()) || !/^[0-9a-f-]{36}$/i.test(id)) return undefined;
    return { occurredAt, id };
  } catch {
    return undefined;
  }
}
