import amqplib, { type Channel, type ChannelModel, type ConfirmChannel, type ConsumeMessage } from 'amqplib';
import { Logger, errorCode } from '../observability/logging';
import { declareTopology } from './topology';

/**
 * Owns the broker connection and keeps it alive (FR-023-FR-025).
 *
 * `start()` never throws: the service starts, and serves C17, with the broker
 * unreachable. A drop schedules a reconnect, and the consumer is re-attached
 * after every one, so a broker outage delays recording and loses nothing -
 * events wait in the durable queue.
 *
 * A handler answers one of two verdicts:
 * - `ack`: the message is dealt with - recorded, a duplicate, or set aside.
 * - `retry`: this service is unwell (its database is down). The message goes
 *   back to the queue and consumption pauses, with backoff, until a later
 *   attempt succeeds - so an outage never spins through the backlog or
 *   dead-letters it (research R-207).
 */
export type Verdict = 'ack' | 'retry';

export interface Delivery {
  readonly body: Buffer;
  readonly exchange: string;
  readonly routingKey: string;
}

export type MessageHandler = (delivery: Delivery) => Promise<Verdict>;

const MAX_PAUSE_MS = 30_000;

export class Broker {
  private connection?: ChannelModel;
  private publishChannel?: ConfirmChannel;
  private consumeChannel?: Channel;
  private consumer?: { queue: string; handler: MessageHandler; tag?: string };
  private stopped = false;
  private reconnectTimer?: NodeJS.Timeout;
  private resumeTimer?: NodeJS.Timeout;
  private pauseMs = 0;
  private readonly log = new Logger('broker');

  constructor(
    private readonly url: string,
    private readonly prefetch: number,
    private readonly reconnectDelayMs = 2000,
    private readonly firstPauseMs = 1000,
  ) {}

  get isConnected(): boolean {
    return this.publishChannel !== undefined;
  }

  async start(): Promise<void> {
    this.stopped = false;
    await this.connect();
  }

  private async connect(): Promise<void> {
    if (this.stopped) return;
    try {
      const connection = await amqplib.connect(this.url);
      connection.on('close', () => this.handleDrop('connection closed'));
      connection.on('error', () => undefined); // 'close' always follows
      const publishChannel = await connection.createConfirmChannel();
      publishChannel.on('error', () => undefined);
      await declareTopology(publishChannel);
      const consumeChannel = await connection.createChannel();
      consumeChannel.on('error', () => undefined);
      await consumeChannel.prefetch(this.prefetch);
      this.connection = connection;
      this.publishChannel = publishChannel;
      this.consumeChannel = consumeChannel;
      if (this.consumer) await this.attach();
      this.log.info('connected to broker');
    } catch (err) {
      this.handleDrop(`connect failed: ${errorCode(err)}`);
    }
  }

  private handleDrop(reason: string): void {
    this.publishChannel = undefined;
    this.consumeChannel = undefined;
    this.connection = undefined;
    if (this.consumer) this.consumer.tag = undefined;
    if (this.stopped) return;
    this.log.warn('broker unavailable, will retry', { detail: reason });
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => void this.connect(), this.reconnectDelayMs);
    this.reconnectTimer.unref?.();
  }

  /** Registers the one consumer; attaches now if connected, and after every reconnect. */
  async consume(queue: string, handler: MessageHandler): Promise<void> {
    this.consumer = { queue, handler };
    if (this.consumeChannel) await this.attach();
  }

  private async attach(): Promise<void> {
    const ch = this.consumeChannel;
    const consumer = this.consumer;
    if (!ch || !consumer || consumer.tag || this.resumeTimer) return;
    const { consumerTag } = await ch.consume(consumer.queue, (msg) => msg && this.deliver(ch, msg), { noAck: false });
    consumer.tag = consumerTag;
  }

  private deliver(ch: Channel, msg: ConsumeMessage): void {
    const delivery: Delivery = { body: msg.content, exchange: msg.fields.exchange, routingKey: msg.fields.routingKey };
    this.consumer!.handler(delivery).then(
      (verdict) => {
        if (verdict === 'ack') {
          this.pauseMs = 0;
          ch.ack(msg);
        } else {
          ch.nack(msg, false, true);
          void this.pause();
        }
      },
      // A handler that throws has not decided: treat it as unwell, never as bad input.
      () => {
        ch.nack(msg, false, true);
        void this.pause();
      },
    ).catch(() => undefined); // channel closed under us; redelivery follows
  }

  /** Stops consuming for a while; in-flight messages already nacked are redelivered on resume. */
  private async pause(): Promise<void> {
    if (this.resumeTimer || !this.consumer) return;
    this.pauseMs = Math.min(this.pauseMs ? this.pauseMs * 2 : this.firstPauseMs, MAX_PAUSE_MS);
    const tag = this.consumer.tag;
    this.consumer.tag = undefined;
    this.resumeTimer = setTimeout(() => {
      this.resumeTimer = undefined;
      void this.attach().catch(() => undefined);
    }, this.pauseMs);
    this.resumeTimer.unref?.();
    this.log.warn('recording paused', { detail: `${this.pauseMs} ms` });
    if (tag) await this.consumeChannel?.cancel(tag).catch(() => undefined);
  }

  /**
   * Publishes `body` byte-for-byte, with `headers`, and resolves on the broker's
   * confirm. Used to set an event aside without altering it (research R-207).
   */
  publishRaw(exchange: string, routingKey: string, body: Buffer, headers: Record<string, string>): Promise<void> {
    const channel = this.publishChannel;
    if (!channel) return Promise.reject(new Error('broker not connected'));
    return new Promise((resolve, reject) => {
      try {
        channel.publish(exchange, routingKey, body, { persistent: true, headers }, (err) =>
          err ? reject(new Error('broker refused the message')) : resolve(),
        );
      } catch {
        reject(new Error('broker channel closed'));
      }
    });
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.reconnectTimer);
    clearTimeout(this.resumeTimer);
    try {
      await this.consumeChannel?.close();
      await this.publishChannel?.close();
      await this.connection?.close();
    } catch {
      // Closing a broken connection is not an error worth reporting.
    }
    this.publishChannel = undefined;
    this.consumeChannel = undefined;
    this.connection = undefined;
  }
}
