import { randomUUID } from 'node:crypto';
import { BINDINGS, DEAD_LETTER_QUEUE } from '../../src/messaging/topology';
import { TestBroker, envelope, publishEvent } from '../support/broker';
import { records } from '../support/db';
import { RunningService } from '../support/service';
import { settle, waitFor } from '../support/wait';

/**
 * Research R-206, contracts/consumed-events.md *Subscription*: the queue's
 * bindings are exactly the contract's, and Auth's delivery requests - which
 * carry capabilities - never reach this service.
 */
describe('broker bindings', () => {
  it('match the contract exactly', () => {
    expect(BINDINGS.map((b) => [b.exchange, b.key])).toEqual([
      ['virtue.organization', 'organization.#'],
      ['virtue.people', 'people.#'],
      ['auth', 'auth.#'],
      ['notification', 'notification.message.#'],
      ['virtue.catalog', 'catalog.#'],
      ['virtue.billing', 'billing.#'],
      ['subscription', 'subscription.#'],
    ]);
  });

  describe('against the broker', () => {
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

    it('never receives a delivery request on the notification exchange', async () => {
      const tenantId = randomUUID();
      // Shaped like an envelope on purpose: if it arrived, it would be recordable.
      const request = { ...envelope('notification.message.send', { capability: 'cap-must-never-arrive' }, { tenantId, staffId: null }) };
      await broker.publish('notification', 'message.send', request);

      const notice = envelope('notification.message.delivered', { messageType: 'ACTIVATION' }, { tenantId, staffId: null });
      await publishEvent(broker, notice);
      await waitFor(async () => (await records(tenantId)).length >= 1);
      await settle(1000);

      expect((await records(tenantId)).map((r) => r.action)).toEqual(['notification.message.delivered']);
      expect(await broker.drain(DEAD_LETTER_QUEUE)).toEqual([]);
    });
  });
});
