import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import { BrokerService } from '../messaging/broker.service';
import type { Delivery, Verdict } from '../messaging/interfaces/delivery.interface';
import { ACTIVITY_QUEUE, DEAD_LETTER_EXCHANGE, producerOf } from '../messaging/topology';
import { contextFrom, runWithContext, setContextTenant } from '../observability/correlation';
import { Logger, errorCode } from '../observability/logging';
import { Metrics } from '../observability/metrics';
import { toRecord } from './catalogue';
import { parseEnvelope } from './envelope';
import type { SetAsideReason } from './interfaces/envelope.interface';
import { RecordingService } from './recording.service';

/**
 * Turns each delivered event into a record (research R-207). Three outcomes:
 *
 * - **recorded** - or a duplicate of one already recorded - and acknowledged;
 * - **set aside** - the envelope broke a rule, or the store refused the row as
 *   malformed: republished byte-for-byte to the dead-letter exchange with the
 *   rule's code, then acknowledged. Never recorded, never guessed (FR-014);
 * - **retried** - the database is unavailable: back to the queue, and the
 *   broker pauses consumption. An outage never sets anything aside (FR-023).
 */
@Injectable()
export class ActivityConsumer implements OnApplicationBootstrap {
  private readonly log = new Logger('recording');

  constructor(
    private readonly broker: BrokerService,
    private readonly metrics: Metrics,
    private readonly recording: RecordingService,
  ) {}

  onApplicationBootstrap(): Promise<void> {
    return this.broker.consume(ACTIVITY_QUEUE, (delivery) => this.handle(delivery));
  }

  handle(delivery: Delivery): Promise<Verdict> {
    return runWithContext(contextFrom(undefined), () => this.process(delivery));
  }

  private async process(delivery: Delivery): Promise<Verdict> {
    const parsed = parseEnvelope(delivery.body, producerOf(delivery.exchange));
    if (!parsed.ok) return this.setAside(delivery, parsed.reason);

    const env = parsed.envelope;
    setContextTenant(env.tenantId);
    const mapped = toRecord(env);
    if (!mapped.ok) return this.setAside(delivery, mapped.reason, env.eventId);

    try {
      const outcome = await this.recording.record(mapped.row);
      if (outcome === 'duplicate') {
        this.metrics.duplicate(env.producer);
      } else {
        this.metrics.recorded(env.producer, env.eventType, env.occurredAt);
        if (!mapped.row.recognised) this.metrics.unrecognised(env.eventType);
      }
      return 'ack';
    } catch (err) {
      // Data the store refuses (SQLSTATE class 22 or 23) will be refused again:
      // set it aside. Anything else is this service being unwell: retry.
      if (/^2[23]/.test((err as { code?: string }).code ?? '')) return this.setAside(delivery, 'store', env.eventId);
      this.log.warn('recording failed, will retry', { eventId: env.eventId, detail: errorCode(err) });
      return 'retry';
    }
  }

  private async setAside(delivery: Delivery, reason: SetAsideReason, eventId?: string): Promise<Verdict> {
    try {
      await this.broker.publishRaw(DEAD_LETTER_EXCHANGE, ACTIVITY_QUEUE, delivery.body, { 'x-audit-reason': reason });
    } catch (err) {
      // Not yet set aside: keep it, and try again later.
      this.log.warn('could not set an event aside, will retry', { reason, detail: errorCode(err) });
      return 'retry';
    }
    this.metrics.setAside(reason);
    // The reason and, when readable, the event id - never the body (FR-016, FR-029).
    this.log.warn('event set aside', { reason, eventId });
    return 'ack';
  }
}
