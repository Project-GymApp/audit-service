import { Injectable } from '@nestjs/common';
import { Brackets } from 'typeorm';
import { TenantTransaction } from '../database/tenant-transaction.service';
import type { ActivityFilter } from './interfaces/activity-filter.interface';
import type { ActivityItem } from './interfaces/activity-item.interface';
import type { Cursor } from './interfaces/cursor.interface';
import { ActivityLog } from '../recording/entities/activity-log.entity';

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
    const rows = await this.transaction.run(tenantId, (em) => {
      const q = em
        .createQueryBuilder(ActivityLog, 'a')
        .where('a.tenantId = :tenantId', { tenantId })
        .orderBy('a.occurredAt', 'DESC')
        .addOrderBy('a.id', 'DESC')
        .limit(f.limit + 1);
      if (f.entityType !== undefined) {
        q.andWhere(
          new Brackets((w) =>
            w.where('a.entityType = :type AND a.entityId = :entity').orWhere('a.relatedType = :type AND a.relatedId = :entity'),
          ),
          { type: f.entityType, entity: f.entityId },
        );
      }
      if (f.actorStaffId !== undefined) q.andWhere('a.staffId = :staff', { staff: f.actorStaffId });
      if (f.from !== undefined) q.andWhere('a.occurredAt >= :from', { from: f.from });
      if (f.to !== undefined) q.andWhere('a.occurredAt < :to', { to: f.to });
      if (f.after !== undefined) {
        q.andWhere('(a.occurredAt, a.id) < (:afterAt, CAST(:afterId AS uuid))', { afterAt: f.after.occurredAt, afterId: f.after.id });
      }
      return q.getMany();
    });
    const page = rows.slice(0, f.limit);
    const last = page[page.length - 1];
    return {
      items: page.map((r) => ({
        id: r.id,
        action: r.action,
        actorType: r.actorType,
        staffId: r.staffId,
        entityType: r.entityType,
        entityId: r.entityId,
        relatedType: r.relatedType,
        relatedId: r.relatedId,
        description: r.description,
        occurredAt: r.occurredAt.toISOString(),
      })),
      next: rows.length > f.limit && last ? { occurredAt: last.occurredAt, id: last.id } : undefined,
    };
  }
}
