import { TestBroker, envelope, publishEvent } from '../support/broker';
import { FUTURE, cases } from '../support/catalogue-cases';
import { records } from '../support/db';
import { RunningService } from '../support/service';
import { waitFor } from '../support/wait';

describe('every catalogued event becomes its record (US1)', () => {
  let service: RunningService;
  let broker: TestBroker;

  beforeAll(async () => {
    service = await RunningService.start();
    broker = await TestBroker.open();
  });

  afterAll(async () => {
    await broker.close();
    await service.stop();
  });

  it.each(cases().filter((k) => !FUTURE.includes(k.type.split('.')[0])).map((k) => [k.type, k] as const))('%s', async (_type, k) => {
    const occurredAt = new Date(Date.now() - 60_000).toISOString();
    const event = envelope(k.type, k.payload, { occurredAt });
    await publishEvent(broker, event);

    const [row] = await waitFor(async () => {
      const rows = await records(event.tenantId);
      return rows.length ? rows : undefined;
    }) ?? [];

    expect(row).toBeDefined();
    expect(row.event_id).toBe(event.eventId);
    expect(row.action).toBe(k.type);
    expect(row.producer).toBe(k.type.split('.')[0]);
    expect(row.actor_type).toBe('STAFF');
    expect(row.staff_id).toBe(event.actorStaffId);
    expect([row.entity_type, row.entity_id]).toEqual(k.entity);
    expect([row.related_type, row.related_id]).toEqual(k.related ?? [null, null]);
    expect(row.description).toBe(k.description);
    expect(row.recognised).toBe(true);
    expect(row.occurred_at.toISOString()).toBe(occurredAt);
  });
});
