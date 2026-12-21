import { randomUUID } from 'node:crypto';
import { TestBroker, envelope, publishEvent } from '../support/broker';
import { records } from '../support/db';
import { RunningService } from '../support/service';
import { waitFor } from '../support/wait';

/** A record names a staff member exactly when the event's actor is staff. */
describe('actor', () => {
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

  const recorded = async (tenantId: string) => (await waitFor(async () => (await records(tenantId))[0])) ?? undefined;

  it('records the system, and no staff member, for a system action', async () => {
    const event = envelope('people.staff.registered', { staffId: randomUUID(), displayName: 'Ana' }, { staffId: null });
    await publishEvent(broker, event);
    const row = await recorded(event.tenantId);
    expect(row).toMatchObject({ actor_type: 'SYSTEM', staff_id: null });
  });

  it('records the client, and no staff member, for a change the client made to their own record (013)', async () => {
    const event = envelope('people.client.updated', { clientId: randomUUID(), changedFields: ['person'] }, { client: true });
    await publishEvent(broker, event);
    const row = await recorded(event.tenantId);
    expect(row).toMatchObject({ actor_type: 'CLIENT', staff_id: null, entity_type: 'CLIENT', entity_id: event.payload.clientId });
  });

  it('records the client for a place they booked (014)', async () => {
    const clientId = randomUUID();
    const event = envelope('scheduling.booking.made', { bookingId: randomUUID(), sessionId: randomUUID(), clientId }, { client: true });
    await publishEvent(broker, event);
    const row = await recorded(event.tenantId);
    expect(row).toMatchObject({ actor_type: 'CLIENT', staff_id: null, entity_type: 'BOOKING', related_type: 'CLIENT', related_id: clientId });
  });

  it('records Virtue, and no staff member, for a gym Virtue suspended (015)', async () => {
    const event = envelope('organization.tenant.suspended', {}, { staffId: null });
    await publishEvent(broker, { ...event, actorType: 'VIRTUE', payload: { tenantId: event.tenantId } });
    const row = await recorded(event.tenantId);
    expect(row).toMatchObject({ actor_type: 'VIRTUE', staff_id: null, description: 'Gimnasio suspendido' });
  });

  it('records the staff member for a staff action', async () => {
    const staffId = randomUUID();
    const event = envelope('organization.branch.created', { branchId: randomUUID(), name: 'Sur' }, { staffId });
    await publishEvent(broker, event);
    const row = await recorded(event.tenantId);
    expect(row).toMatchObject({ actor_type: 'STAFF', staff_id: staffId });
  });
});
