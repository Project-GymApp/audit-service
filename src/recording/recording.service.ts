import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { withTenant } from '../database/db';
import type { NewRecord } from './interfaces/new-record.interface';

/**
 * The only write this service ever makes (research R-204).
 *
 * Inside the event's own gym scope, so the policy's WITH CHECK refuses a row
 * for any other gym. `ON CONFLICT DO NOTHING` makes the record its own
 * idempotency marker: a redelivery inserts nothing and is reported as such.
 */
@Injectable()
export class RecordingService {
  async record(row: NewRecord): Promise<'recorded' | 'duplicate'> {
    return withTenant(row.tenantId, async (tx) => {
      const { rowCount } = await tx.query(
        `INSERT INTO activity_logs (id, tenant_id, event_id, producer, action, actor_type, staff_id,
           entity_type, entity_id, related_type, related_id, description, recognised, occurred_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         ON CONFLICT (tenant_id, event_id, occurred_at) DO NOTHING`,
        [randomUUID(), row.tenantId, row.eventId, row.producer, row.action, row.actorType, row.staffId,
          row.entityType, row.entityId, row.relatedType, row.relatedId, row.description, row.recognised, row.occurredAt],
      );
      return rowCount === 1 ? 'recorded' : 'duplicate';
    });
  }
}
