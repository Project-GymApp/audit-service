import { randomUUID } from 'node:crypto';
import { DEAD_LETTER_QUEUE } from '../../src/messaging/topology';
import { TestBroker, envelope, publishEvent } from '../support/broker';
import { FUTURE, cases } from '../support/catalogue-cases';
import { appUrl, records } from '../support/db';
import { Proxy } from '../support/proxy';
import { RunningService } from '../support/service';
import { settle, waitFor } from '../support/wait';

/**
 * User Story 4, FR-023-FR-025, SC-004: nothing in the platform waits for this
 * service, and no outage - of the service, its database or the broker - loses
 * or sets aside an event.
 */
describe('business never waits for the trail (US4)', () => {
  let broker: TestBroker;

  beforeAll(async () => {
    broker = await TestBroker.open();
    await broker.purge(DEAD_LETTER_QUEUE);
  });

  afterAll(async () => {
    await broker.close();
  });

  it('records a backlog published while it was stopped, once each, with its original times', async () => {
    // The queue exists from earlier suites; producers publish into it with nobody consuming.
    const live = cases().filter((k) => !FUTURE.includes(k.type.split('.')[0]));
    const tenantId = randomUUID();
    const events = Array.from({ length: 500 }, (_, i) => {
      const k = live[i % live.length];
      return envelope(k.type, k.payload, { tenantId, occurredAt: new Date(Date.now() - (500 - i) * 1000).toISOString() });
    });
    for (const e of events) await publishEvent(broker, e);

    const started = Date.now();
    const service = await RunningService.start();
    try {
      const rows = await waitFor(async () => {
        const found = await records(tenantId);
        return found.length === events.length ? found : undefined;
      }, 120_000, 500);
      expect(rows).toHaveLength(500);
      expect(Date.now() - started).toBeLessThan(10 * 60_000);
      const byEvent = new Map(rows!.map((r) => [r.event_id, r.occurred_at.toISOString()]));
      for (const e of events) expect(byEvent.get(e.eventId)).toBe(e.occurredAt);
    } finally {
      await service.stop();
    }
  });

  it('pauses during a database outage, sets nothing aside, and records everything once it returns', async () => {
    const db = Proxy.for(appUrl());
    await db.up();
    const service = await RunningService.start({ DATABASE_URL: db.rewrite(appUrl()) });
    try {
      await db.down();
      const tenantId = randomUUID();
      const events = Array.from({ length: 20 }, () =>
        envelope('people.client.registered', { clientId: randomUUID(), displayName: 'Ana' }, { tenantId }));
      for (const e of events) await publishEvent(broker, e);

      await settle(3000);
      expect(await broker.drain(DEAD_LETTER_QUEUE)).toEqual([]);
      expect(await records(tenantId)).toEqual([]);

      await db.up();
      const rows = await waitFor(async () => {
        const found = await records(tenantId);
        return found.length === events.length ? found : undefined;
      }, 60_000, 250);
      expect(rows).toHaveLength(20);
      expect(await broker.drain(DEAD_LETTER_QUEUE)).toEqual([]);
    } finally {
      await service.stop();
      await db.down();
    }
  });

  it('starts and reports ready with the broker unreachable, and records once it appears (FR-025)', async () => {
    // A port that refuses at start, through which the broker later appears.
    const mq = Proxy.for(process.env.TEST_AMQP_URL!);
    await mq.up();
    await mq.down();
    const url = new URL(process.env.TEST_AMQP_URL!);
    url.hostname = '127.0.0.1';
    url.port = String(mq.port);
    const degraded = await RunningService.start({ BROKER_URL: url.toString() });
    try {
      const ready = await fetch(`${await degraded.url('management')}/health/ready`);
      expect(ready.status).toBe(200);

      await mq.up(); // same port again
      const e = envelope('organization.branch.created', { branchId: randomUUID(), name: 'Centro' });
      // The service declares its queue on connecting; republishing until then is
      // harmless - copies of one event are one record.
      const row = await waitFor(async () => {
        await publishEvent(broker, e);
        return (await records(e.tenantId))[0];
      }, 30_000, 1000);
      expect(row).toBeDefined();
    } finally {
      await degraded.stop();
      await mq.down();
    }
  });
});
