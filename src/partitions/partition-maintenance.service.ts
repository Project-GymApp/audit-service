import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/app-config';
import { Logger, errorCode } from '../observability/logging';
import { TenantTransaction } from '../database/tenant-transaction.service';

/** How many months beyond the current one always exist (research R-205). */
export const MONTHS_AHEAD = 2;

/**
 * Keeps this month's partition and the next two in existence, at start and on
 * an interval, through `ensure_activity_partition` (migration 002). It creates
 * and never detaches or drops: retention is undecided (Constitution open
 * decision 21), and the table refuses deletion anyway.
 *
 * A failed run is logged and retried on the next tick; readiness reports a
 * missing next month, so an operator sees it long before it matters.
 */
@Injectable()
export class PartitionMaintenance {
  private timer?: NodeJS.Timeout;
  private readonly log = new Logger('partitions');

  constructor(
    private readonly config: ConfigService<AppConfig, true>,
    private readonly transaction: TenantTransaction,
  ) {}

  /** Called by PartitionsModule's lifecycle, so a listener sharing this instance never re-runs it. */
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
          // A SECURITY DEFINER function creating a partition: DDL, which no entity can express.
          await em.query('SELECT ensure_activity_partition($1::date)', [monthStart(now, ahead)]);
        }
      });
    } catch (err) {
      this.log.warn('partition maintenance failed', { detail: errorCode(err) });
      throw err;
    }
  }

  /** True when next month's partition exists: what readiness asks. */
  async nextMonthExists(now: Date = new Date()): Promise<boolean> {
    const name = `activity_logs_${monthStart(now, 1).slice(0, 7).replace('-', '_')}`;
    // Asks the catalogue whether a table exists, which no entity can express.
    const rows: { ok: boolean }[] = await this.transaction.system((em) => em.query('SELECT to_regclass($1) IS NOT NULL AS ok', [name]));
    return rows[0].ok;
  }
}

/** First day of the month `ahead` months after `now`'s, in UTC, as YYYY-MM-DD. */
export function monthStart(now: Date, ahead: number): string {
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + ahead, 1));
  return d.toISOString().slice(0, 10);
}
