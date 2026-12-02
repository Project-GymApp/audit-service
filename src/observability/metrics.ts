import { Injectable } from '@nestjs/common';
import { Counter, Gauge, Registry } from 'prom-client';

/**
 * Research R-210. No tenant label: tenant identity is in logs and traces
 * (Constitution X), without a series per gym. No label carries an identifier
 * or a payload value; `type` is an event type, `reason` a closed set of codes.
 */
@Injectable()
export class Metrics {
  readonly registry = new Registry();

  private readonly recordedTotal = new Counter({
    name: 'audit_events_recorded_total',
    help: 'Events that became a new record',
    labelNames: ['producer', 'type'] as const,
    registers: [this.registry],
  });

  private readonly duplicateTotal = new Counter({
    name: 'audit_events_duplicate_total',
    help: 'Redeliveries of an event already recorded',
    labelNames: ['producer'] as const,
    registers: [this.registry],
  });

  private readonly setAsideTotal = new Counter({
    name: 'audit_events_set_aside_total',
    help: 'Events set aside unrecorded, by the rule they broke',
    labelNames: ['reason'] as const,
    registers: [this.registry],
  });

  private readonly unrecognisedTotal = new Counter({
    name: 'audit_events_unrecognised_total',
    help: 'Events of a type not in the catalogue, recorded generically',
    labelNames: ['type'] as const,
    registers: [this.registry],
  });

  private readonly lag = new Gauge({
    name: 'audit_recording_lag_seconds',
    help: 'recorded_at minus occurred_at of the latest record, per producer',
    labelNames: ['producer'] as const,
    registers: [this.registry],
  });

  recorded(producer: string, type: string, occurredAt: Date): void {
    this.recordedTotal.inc({ producer, type });
    this.lag.set({ producer }, Math.max(0, (Date.now() - occurredAt.getTime()) / 1000));
  }

  duplicate(producer: string): void {
    this.duplicateTotal.inc({ producer });
  }

  setAside(reason: string): void {
    this.setAsideTotal.inc({ reason });
  }

  unrecognised(type: string): void {
    this.unrecognisedTotal.inc({ type });
  }

  scrape(): Promise<string> {
    return this.registry.metrics();
  }
}
