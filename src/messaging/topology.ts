import type { Channel } from 'amqplib';
import type { Binding } from './interfaces/binding.interface';

export const ACTIVITY_QUEUE = 'audit.activity';
export const DEAD_LETTER_EXCHANGE = 'audit.dlx';
export const DEAD_LETTER_QUEUE = 'audit.activity.dlq';

export const BINDINGS: readonly Binding[] = [
  { exchange: 'virtue.organization', key: 'organization.#', producer: 'organization' },
  { exchange: 'virtue.people', key: 'people.#', producer: 'people' },
  { exchange: 'auth', key: 'auth.#', producer: 'auth' },
  { exchange: 'notification', key: 'notification.message.#', producer: 'notification' },
  { exchange: 'virtue.catalog', key: 'catalog.#', producer: 'catalog' },
  { exchange: 'virtue.billing', key: 'billing.#', producer: 'billing' },
  { exchange: 'virtue.scheduling', key: 'scheduling.#', producer: 'scheduling' },
  { exchange: 'subscription', key: 'subscription.#', producer: 'subscription' },
];

export function producerOf(exchange: string): string | undefined {
  return BINDINGS.find((b) => b.exchange === exchange)?.producer;
}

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
