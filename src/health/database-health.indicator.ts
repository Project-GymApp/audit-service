import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { PartitionMaintenance } from '../partitions/partition-maintenance.service';

@Injectable()
export class DatabaseHealthIndicator {
  constructor(
    private readonly indicator: HealthIndicatorService,
    private readonly partitions: PartitionMaintenance,
  ) {}

  async isHealthy(key: string) {
    const check = this.indicator.check(key);
    try {
      return (await this.partitions.nextMonthExists()) ? check.up() : check.down();
    } catch {
      return check.down();
    }
  }
}
