import { randomUUID } from 'node:crypto';
import { TestBroker, envelope, publishEvent } from '../support/broker';
import { records } from '../support/db';
import { RunningService } from '../support/service';
import { settle, waitFor } from '../support/wait';

/** User Story 3, FR-012, SC-002: however often an event arrives, it is one record. */
describe('a duplicate delivery never becomes a duplicate record (US3)', () => {
  let broker: TestBroker;

  beforeAll(async () => {
    broker = await TestBroker.open();
  });

  afterAll(async () => {
    await broker.close();
  });

  const event = () => envelope('people.client.registered', { clientId: randomUUID(), displayName: 'Ana' });
  const duplicates = async (service: RunningService) => {
    const text = await (await fetch(`${await service.url('management')}/metrics`)).text();
    return Number(/audit_events_duplicate_total\{producer="people"\} (\d+)/.exec(text)?.[1] ?? 0);
  };

  it('records an event delivered five times once, and counts the extras', async () => {
    const service = await RunningService.start();
    try {
      const e = event();
      for (let i = 0; i < 5; i++) await publishEvent(broker, e);
      await waitFor(async () => (await duplicates(service)) >= 4);
      expect(await records(e.tenantId)).toHaveLength(1);
      expect(await duplicates(service)).toBe(4);
    } finally {
      await service.stop();
    }
  });

  it('records it once when two instances receive copies at the same time', async () => {
    const [a, b] = await Promise.all([RunningService.start(), RunningService.start()]);
    try {
      const e = event();
      await Promise.all(Array.from({ length: 6 }, () => publishEvent(broker, e)));
      await waitFor(async () => (await duplicates(a)) + (await duplicates(b)) >= 5);
      expect(await records(e.tenantId)).toHaveLength(1);
    } finally {
      await Promise.all([a.stop(), b.stop()]);
    }
  });

  it('records it once when a copy arrives after a restart', async () => {
    const e = event();
    const first = await RunningService.start();
    await publishEvent(broker, e);
    await waitFor(async () => (await records(e.tenantId)).length === 1);
    await first.stop();

    await publishEvent(broker, e);
    const second = await RunningService.start();
    try {
      await waitFor(async () => (await duplicates(second)) >= 1);
      await settle(500);
      expect(await records(e.tenantId)).toHaveLength(1);
    } finally {
      await second.stop();
    }
  });
});
