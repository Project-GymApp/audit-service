import amqplib, { type ChannelModel, type ConfirmChannel } from 'amqplib';
import { randomUUID } from 'node:crypto';

/** Publishes as a producer would, and reads what this service set aside. */
export class TestBroker {
  private constructor(
    private readonly connection: ChannelModel,
    private readonly channel: ConfirmChannel,
  ) {}

  static async open(): Promise<TestBroker> {
    const url = process.env.TEST_AMQP_URL;
    if (!url) throw new Error('TEST_AMQP_URL is not set - global setup did not run');
    const connection = await amqplib.connect(url);
    const channel = await connection.createConfirmChannel();
    return new TestBroker(connection, channel);
  }

  /** Publishes `body` (an object is JSON-encoded; a string or Buffer goes as is) and waits for the confirm. */
  async publish(exchange: string, routingKey: string, body: unknown): Promise<void> {
    await this.channel.assertExchange(exchange, 'topic', { durable: true });
    const bytes = Buffer.isBuffer(body) ? body : Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    this.channel.publish(exchange, routingKey, bytes, { persistent: true, contentType: 'application/json' });
    await this.channel.waitForConfirms();
  }

  /** Drains a queue, returning each message's body and headers. */
  async drain(queue: string): Promise<Array<{ body: Buffer; headers: Record<string, unknown> }>> {
    const found: Array<{ body: Buffer; headers: Record<string, unknown> }> = [];
    for (;;) {
      const msg = await this.channel.get(queue, { noAck: true });
      if (!msg) return found;
      found.push({ body: msg.content, headers: (msg.properties.headers ?? {}) as Record<string, unknown> });
    }
  }

  async purge(queue: string): Promise<void> {
    await this.channel.purgeQueue(queue).catch(() => undefined);
  }

  async close(): Promise<void> {
    await this.channel.close().catch(() => undefined);
    await this.connection.close().catch(() => undefined);
  }
}

/** The exchange each producer publishes to. */
export const EXCHANGE: Record<string, string> = {
  organization: 'virtue.organization',
  people: 'virtue.people',
  auth: 'auth',
  notification: 'notification',
  catalog: 'virtue.catalog',
  billing: 'virtue.billing',
  subscription: 'subscription',
};

export interface EnvelopeOptions {
  tenantId?: string;
  eventId?: string;
  occurredAt?: string;
  staffId?: string | null;
  /** A client acting on their own record (013): no staff member. */
  client?: boolean;
}

/** The platform's event envelope for `eventType`; a staff actor unless `staffId` is null. */
export function envelope(eventType: string, payload: Record<string, unknown>, options: EnvelopeOptions = {}) {
  const staffId = options.staffId === undefined ? randomUUID() : options.staffId;
  return {
    eventId: options.eventId ?? randomUUID(),
    eventType,
    eventVersion: 1,
    tenantId: options.tenantId ?? randomUUID(),
    occurredAt: options.occurredAt ?? new Date().toISOString(),
    actorType: options.client ? 'CLIENT' : staffId ? 'STAFF' : 'SYSTEM',
    actorStaffId: options.client ? null : staffId,
    traceparent: null,
    payload,
  };
}

/** Publishes an envelope to its producer's exchange, keyed by its event type. */
export async function publishEvent(broker: TestBroker, event: ReturnType<typeof envelope>): Promise<void> {
  const producer = event.eventType.split('.')[0];
  await broker.publish(EXCHANGE[producer] ?? `virtue.${producer}`, event.eventType, event);
}
