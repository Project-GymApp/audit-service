import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { TenantTransaction } from '../database/tenant-transaction.service';
import { ActivityLog } from './entities/activity-log.entity';
import type { NewRecord } from './interfaces/new-record.interface';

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
