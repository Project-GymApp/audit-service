import { Controller, Get, Header, Injectable } from '@nestjs/common';
import { HealthCheck, HealthCheckService, HealthIndicatorService, type HealthCheckResult } from '@nestjs/terminus';
import { Partitions } from '../database/partitions';
import { Metrics } from '../observability/metrics';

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
    private readonly partitions: Partitions,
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

@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthIndicator,
    private readonly metrics: Metrics,
  ) {}

  @Get('health/live')
  @HealthCheck()
  live(): Promise<HealthCheckResult> {
    return this.health.check([]);
  }

  @Get('health/ready')
  @HealthCheck()
  ready(): Promise<HealthCheckResult> {
    return this.health.check([() => this.database.isHealthy('database')]);
  }

  @Get('metrics')
  @Header('Content-Type', 'text/plain; version=0.0.4')
  scrape(): Promise<string> {
    return this.metrics.scrape();
  }
}
