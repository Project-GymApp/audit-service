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
      if (/^2[23]/.test((err as { code?: string }).code ?? '')) return this.setAside(delivery, 'store', env.eventId);
      this.log.warn('recording failed, will retry', { eventId: env.eventId, detail: errorCode(err) });
      return 'retry';
    }
  }

  private async setAside(delivery: Delivery, reason: SetAsideReason, eventId?: string): Promise<Verdict> {
    try {
      await this.broker.publishRaw(DEAD_LETTER_EXCHANGE, ACTIVITY_QUEUE, delivery.body, { 'x-audit-reason': reason });
    } catch (err) {
      this.log.warn('could not set an event aside, will retry', { reason, detail: errorCode(err) });
      return 'retry';
    }
    this.metrics.setAside(reason);
    this.log.warn('event set aside', { reason, eventId });
    return 'ack';
  }
}
