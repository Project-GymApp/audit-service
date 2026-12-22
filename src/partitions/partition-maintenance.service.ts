import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/app-config';
import { Logger, errorCode } from '../observability/logging';
import { TenantTransaction } from '../database/tenant-transaction.service';

export const MONTHS_AHEAD = 2;

@Injectable()
export class PartitionMaintenance {
  private timer?: NodeJS.Timeout;
  private readonly log = new Logger('partitions');

  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly transaction: TenantTransaction,
  ) {}

  async start(): Promise<void> {
    await this.ensure().catch(() => undefined);
    this.timer = setInterval(() => void this.ensure().catch(() => undefined),
      this.config.get('PARTITION_MAINTENANCE_INTERVAL_MS', { infer: true }));
    this.timer.unref?.();
  }

  stop(): void {
    clearInterval(this.timer);
  }

  async ensure(now: Date = new Date()): Promise<void> {
    try {
      await this.transaction.system(async (em) => {
        for (let ahead = 0; ahead <= MONTHS_AHEAD; ahead++) {
          await em.query('SELECT ensure_activity_partition($1::date)', [monthStart(now, ahead)]);
        }
      });
    } catch (err) {
      this.log.warn('partition maintenance failed', { detail: errorCode(err) });
      throw err;
    }
  }

  async nextMonthExists(now: Date = new Date()): Promise<boolean> {
    const name = `activity_logs_${monthStart(now, 1).slice(0, 7).replace('-', '_')}`;
    const rows: { ok: boolean }[] = await this.transaction.system((em) => em.query('SELECT to_regclass($1) IS NOT NULL AS ok', [name]));
    return rows[0].ok;
  }
}

export function monthStart(now: Date, ahead: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + ahead, 1));
  return d.toISOString().slice(0, 10);
}
