import { type DynamicModule, type INestApplicationContext, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TenantTransaction } from './database/tenant-transaction.service';
import { Metrics } from './observability/metrics';
import { PartitionMaintenance } from './partitions/partition-maintenance.service';

/** What feature modules may inject from the core. */
const SHARED = [ConfigService, Metrics, PartitionMaintenance, TenantTransaction];

/** The core's instances, handed to a listener's container as values. */
@Module({})
export class SharedModule {
  static from(core: INestApplicationContext): DynamicModule {
    return {
      module: SharedModule,
      global: true,
      providers: SHARED.map((token) => ({ provide: token, useValue: core.get(token, { strict: false }) })),
      exports: SHARED,
    };
  }
}
