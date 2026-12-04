import type { Channel } from 'amqplib';

/**
 * Research R-206; contracts/consumed-events.md, *Subscription*.
 *
 * One durable queue bound to each producer's topic exchange by that producer's
 * own prefix - so a new event type a producer ships reaches the trail with no
 * change here (FR-011).
 *
 * The `notification` binding is deliberately narrow. That exchange also
 * carries Auth's delivery requests (`message.send`), the only messages in the
 * platform holding a capability. `notification.message.#` matches the two
 * delivery notices and nothing else; tests/contract/bindings.spec.ts fails on
 * anything wider.
 */
export const ACTIVITY_QUEUE = 'audit.activity';
export const DEAD_LETTER_EXCHANGE = 'audit.dlx';
export const DEAD_LETTER_QUEUE = 'audit.activity.dlq';

export interface Binding {
  readonly exchange: string;
  readonly key: string;
  /** The event-type prefix every message on this exchange must carry. */
  readonly producer: string;
}

export const BINDINGS: readonly Binding[] = [
  { exchange: 'virtue.organization', key: 'organization.#', producer: 'organization' },
  { exchange: 'virtue.people', key: 'people.#', producer: 'people' },
  { exchange: 'auth', key: 'auth.#', producer: 'auth' },
  { exchange: 'notification', key: 'notification.message.#', producer: 'notification' },
  { exchange: 'virtue.catalog', key: 'catalog.#', producer: 'catalog' },
  { exchange: 'virtue.billing', key: 'billing.#', producer: 'billing' },
  { exchange: 'subscription', key: 'subscription.#', producer: 'subscription' },
];

/** The producer an exchange belongs to, or undefined for an exchange we do not bind. */
export function producerOf(exchange: string): string | undefined {
  return BINDINGS.find((b) => b.exchange === exchange)?.producer;
}

/**
 * Asserting a producer's exchange with the arguments it declares is idempotent,
 * and lets this service start before its producers have.
 */
export async function declareTopology(channel: Channel): Promise<void> {
  await channel.assertExchange(DEAD_LETTER_EXCHANGE, 'direct', { durable: true });
  await channel.assertQueue(DEAD_LETTER_QUEUE, { durable: true });
  await channel.bindQueue(DEAD_LETTER_QUEUE, DEAD_LETTER_EXCHANGE, ACTIVITY_QUEUE);

  await channel.assertQueue(ACTIVITY_QUEUE, { durable: true });
  for (const b of BINDINGS) {
    await channel.assertExchange(b.exchange, 'topic', { durable: true });
    await channel.bindQueue(ACTIVITY_QUEUE, b.exchange, b.key);
  }
}
