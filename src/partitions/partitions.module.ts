import { Module, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { PartitionMaintenance } from './partition-maintenance.service';

@Module({ imports: [DatabaseModule], providers: [PartitionMaintenance], exports: [PartitionMaintenance] })
export class PartitionsModule implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(private readonly maintenance: PartitionMaintenance) {}

  onApplicationBootstrap(): Promise<void> {
    return this.maintenance.start();
  }

  onModuleDestroy(): void {
    this.maintenance.stop();
  }
}
