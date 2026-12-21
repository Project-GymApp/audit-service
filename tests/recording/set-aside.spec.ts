import { randomUUID } from 'node:crypto';
import { DEAD_LETTER_QUEUE } from '../../src/messaging/topology';
import { TestBroker, envelope, publishEvent } from '../support/broker';
import { records } from '../support/db';
import { RunningService } from '../support/service';
import { waitFor } from '../support/wait';

/**
 * Every envelope rule of the event contract sets an event aside - unrecorded, body
 * byte-identical, with its reason - and the trail carries on.
 */
const valid = () => envelope('people.client.registered', { clientId: randomUUID(), displayName: 'Ana' });
const without = (key: string) => {
  const e: Record<string, unknown> = { ...valid() };
  delete e[key];
  return e;
};

const CASES: Array<[string, string, string, unknown]> = [
  ['not-json', 'virtue.people', 'people.client.registered', 'this is not json {'],
  ['not-json', 'virtue.people', 'people.client.registered', '[1, 2, 3]'],
  ['tenant', 'virtue.people', 'people.client.registered', without('tenantId')],
  ['tenant', 'virtue.people', 'people.client.registered', { ...valid(), tenantId: 'gym-norte' }],
  ['event-id', 'virtue.people', 'people.client.registered', without('eventId')],
  ['occurred-at', 'virtue.people', 'people.client.registered', without('occurredAt')],
  ['occurred-at', 'virtue.people', 'people.client.registered', { ...valid(), occurredAt: new Date(Date.now() + 25 * 3600_000).toISOString() }],
  ['actor', 'virtue.people', 'people.client.registered', { ...valid(), actorType: 'STAFF', actorStaffId: null }],
  ['actor', 'virtue.people', 'people.client.registered', { ...valid(), actorType: 'STAFF', actorStaffId: '' }],
  ['actor', 'virtue.people', 'people.client.registered', { ...valid(), actorType: 'SYSTEM', actorStaffId: randomUUID() }],
  ['actor', 'virtue.organization', 'organization.tenant.suspended', { ...valid(), actorType: 'VIRTUE', actorStaffId: randomUUID() }],
  ['actor', 'virtue.people', 'people.client.registered', { ...valid(), actorType: 'ADMIN' }],
  ['event-type', 'virtue.people', 'people.client.registered', { ...valid(), eventType: 'organization.branch.created' }],
  ['event-type', 'virtue.people', 'people.client.registered', without('eventType')],
  ['entity-id', 'virtue.people', 'people.client.registered', { ...valid(), payload: { displayName: 'Ana' } }],
];

describe('an unattributable event is set aside, never guessed (US6)', () => {
  let service: RunningService;
  let broker: TestBroker;

  beforeAll(async () => {
    service = await RunningService.start();
    broker = await TestBroker.open();
    await broker.purge(DEAD_LETTER_QUEUE);
  });

  afterAll(async () => {
    await broker.close();
    await service.stop();
  });

  const setAsideCount = async (reason: string) => {
    const text = await (await fetch(`${await service.url('management')}/metrics`)).text();
    return Number(new RegExp(`audit_events_set_aside_total\\{reason="${reason}"\\} (\\d+)`).exec(text)?.[1] ?? 0);
  };

  it.each(CASES.map((c, i) => [`${c[0]} #${i}`, ...c] as const))('%s', async (_n, reason, exchange, key, body) => {
    const before = await setAsideCount(reason);
    const bytes = Buffer.from(typeof body === 'string' ? body : JSON.stringify(body));
    await broker.publish(exchange, key, bytes);

    // A valid event right behind it is still recorded: one bad event stops nothing.
    const next = valid();
    await publishEvent(broker, next);
    expect(await waitFor(async () => (await records(next.tenantId)).length === 1)).toBe(true);

    const aside = await waitFor(async () => {
      const found = await broker.drain(DEAD_LETTER_QUEUE);
      return found.length ? found : undefined;
    });
    expect(aside).toHaveLength(1);
    expect(aside![0].body.equals(bytes)).toBe(true);
    expect(aside![0].headers['x-audit-reason']).toBe(reason);
    expect(await setAsideCount(reason)).toBe(before + 1);

    const tenant = (body as { tenantId?: string })?.tenantId;
    if (typeof tenant === 'string' && /^[0-9a-f-]{36}$/.test(tenant)) expect(await records(tenant)).toEqual([]);
  });
});
