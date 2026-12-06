import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { PartitionMaintenance } from '../partitions/partition-maintenance.service';

/**
 * Ready when this service's own database answers and next month's partition
 * exists (research R-205, R-210). The broker is not part of readiness: C17
 * needs only the database, and recording resumes on reconnection. A failure
 * carries no detail - a driver error can name hosts and roles.
 */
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
