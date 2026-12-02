import { Module, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/app-config';
import { Broker } from './broker';

/**
 * One broker connection for the process. Connects at bootstrap without ever
 * throwing (FR-025) and closes before the pool, so in-flight messages are
 * requeued rather than half-recorded.
 */
@Module({
  providers: [
    {
      provide: Broker,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) =>
        new Broker(config.get('BROKER_URL', { infer: true }), config.get('CONSUMER_PREFETCH', { infer: true })),
    },
  ],
  exports: [Broker],
})
export class BrokerModule implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(private readonly broker: Broker) {}

  onApplicationBootstrap(): Promise<void> {
    return this.broker.start();
  }

  onModuleDestroy(): Promise<void> {
    return this.broker.stop();
  }
}
