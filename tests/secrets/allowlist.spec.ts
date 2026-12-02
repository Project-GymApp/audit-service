import { TestBroker, envelope, publishEvent } from '../support/broker';
import { FUTURE, cases } from '../support/catalogue-cases';
import { records } from '../support/db';
import { RunningService } from '../support/service';
import { waitFor } from '../support/wait';

/**
 * FR-009, SC-009: only a type's allowlisted fields reach the trail. Every
 * catalogued type is published with its payload salted by values that must
 * never be recorded, and none may appear in a record, a log line or a metric.
 */
const SALT = {
  email: 'leak.salt@example.test',
  phone: '+57 300 000 0000',
  documentNumber: 'DOC-SALT-123456',
  accessToken: 'eyJsalt.token.value',
  capability: 'cap-salt-ABCDEF0123456789',
  oldValue: 'old-value-salt',
  newValue: 'new-value-salt',
};
const NEEDLES = Object.values(SALT);

describe('nothing outside an allowlist reaches the trail (FR-009, SC-009)', () => {
  let service: RunningService;
  let broker: TestBroker;
  let output = '';
  const spies: jest.SpyInstance[] = [];

  beforeAll(async () => {
    for (const stream of [process.stdout, process.stderr]) {
      const original = stream.write.bind(stream);
      spies.push(jest.spyOn(stream, 'write').mockImplementation(((chunk: string | Uint8Array, ...rest: unknown[]) => {
        output += chunk.toString();
        return (original as (...a: unknown[]) => boolean)(chunk, ...rest);
      }) as typeof stream.write));
    }
    service = await RunningService.start();
    broker = await TestBroker.open();
  });

  afterAll(async () => {
    spies.forEach((s) => s.mockRestore());
    await broker.close();
    await service.stop();
  });

  it('records every live type without one salted value', async () => {
    const live = cases().filter((k) => !FUTURE.includes(k.type.split('.')[0]));
    const events = live.map((k) => envelope(k.type, { ...k.payload, ...SALT }));
    for (const event of events) await publishEvent(broker, event);

    for (const event of events) {
      const rows = await waitFor(async () => {
        const found = await records(event.tenantId);
        return found.length ? found : undefined;
      });
      expect(rows).toHaveLength(1);
      const text = JSON.stringify(rows);
      for (const needle of NEEDLES) expect(text).not.toContain(needle);
    }

    const metrics = await (await fetch(`${await service.url('management')}/metrics`)).text();
    for (const needle of NEEDLES) {
      expect(output).not.toContain(needle);
      expect(metrics).not.toContain(needle);
    }
  });
});
