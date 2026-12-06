import type { INestApplicationContext } from '@nestjs/common';
import { createCore, serve, shutdown } from '../../src/app';
import type { Listeners } from '../../src/common/interfaces/listeners.interface';
import { appUrl, ownerUrl } from './db';

/** The environment a test instance runs with. Overrides win. */
export function testEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    DATABASE_URL: appUrl(),
    MIGRATION_DATABASE_URL: ownerUrl(),
    BROKER_URL: process.env.TEST_AMQP_URL!,
    AUTH_JWKS_URL: process.env.TEST_JWKS_URL ?? 'http://127.0.0.1:1/jwks.json',
    CONSUMER_PREFETCH: '20',
    ...overrides,
  };
}

/** One running instance: core and both listeners on free ports. */
export class RunningService {
  private constructor(
    readonly core: INestApplicationContext,
    readonly listeners: Listeners,
  ) {}

  static async start(overrides: Record<string, string> = {}): Promise<RunningService> {
    const core = await createCore(testEnv(overrides));
    const listeners = await serve(core, { application: 0, management: 0 });
    return new RunningService(core, listeners);
  }

  async url(listener: keyof Listeners): Promise<string> {
    return (await this.listeners[listener].getUrl()).replace('[::1]', '127.0.0.1');
  }

  stop(): Promise<void> {
    return shutdown(this.core, this.listeners);
  }
}
