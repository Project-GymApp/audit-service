import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TenantTransaction } from '../database/tenant-transaction.service';
import { ActivityLog } from './entities/activity-log.entity';
import type { NewRecord } from './interfaces/new-record.interface';

/**
 * The only write this service ever makes (research R-204).
 *
 * Inside the event's own gym scope, so the policy's WITH CHECK refuses a row
 * for any other gym. The insert ignores a conflict, which makes the record its
 * own idempotency marker: a redelivery hits `activity_logs_once`, inserts
 * nothing, returns no row and is reported as a duplicate. (The other key, the
 * id, is fresh on every attempt and cannot be the one that conflicts.)
 */
@Injectable()
export class RecordingService {
  constructor(private readonly transaction: TenantTransaction) {}

  async record(row: NewRecord): Promise<'recorded' | 'duplicate'> {
    return this.transaction.run(row.tenantId, async (em) => {
      const { raw } = await em
        .createQueryBuilder()
        .insert()
        .into(ActivityLog)
        .values({ id: randomUUID(), ...row })
        .orIgnore()
        .returning('id')
        .execute();
      return (raw as unknown[]).length === 1 ? 'recorded' : 'duplicate';
    });
  }
}
