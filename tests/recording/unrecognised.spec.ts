import { randomUUID } from 'node:crypto';
import { TestBroker, envelope, publishEvent } from '../support/broker';
import { records } from '../support/db';
import { RunningService } from '../support/service';
import { waitFor } from '../support/wait';

/** FR-011: a new event type a producer ships is recorded, generically, not set aside. */
describe('an unrecognised event type', () => {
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

  it('is recorded with a generic description and nothing from its payload, and counted', async () => {
    const event = envelope('organization.locker.assigned', { lockerId: randomUUID(), email: 'locker.salt@example.test' });
    await publishEvent(broker, event);

    const row = await waitFor(async () => (await records(event.tenantId))[0]);
    expect(row).toMatchObject({
      action: 'organization.locker.assigned',
      entity_type: 'LOCKER',
      entity_id: null,
      description: 'Actividad registrada: organization.locker.assigned',
      recognised: false,
    });
    expect(JSON.stringify(row)).not.toContain('locker.salt@example.test');

    const metrics = await (await fetch(`${await service.url('management')}/metrics`)).text();
    expect(metrics).toMatch(/audit_events_unrecognised_total\{type="organization\.locker\.assigned"\} 1/);
  });
});
