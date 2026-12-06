import { Injectable } from '@nestjs/common';
import { TenantTransaction } from '../database/tenant-transaction.service';
import type { ActivityFilter } from './interfaces/activity-filter.interface';
import type { ActivityItem } from './interfaces/activity-item.interface';
import type { Cursor } from './interfaces/cursor.interface';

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

@Injectable()
export class ActivityService {
  constructor(private readonly transaction: TenantTransaction) {}

  /**
   * Newest first, keyset-paged on (occurred_at, id): a record inserted while a
   * reader pages never shifts a page. One more row than asked is read to know
   * whether another page exists. The entity filter also matches the related
   * entity, so a client's history includes their payments.
   */
  async find(tenantId: string, f: ActivityFilter): Promise<{ items: ActivityItem[]; next?: Cursor }> {
    const rows: Row[] = await this.transaction.run(tenantId, (em) =>
      em.query(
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
}
