import { Module, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../config/app-config';
import { BrokerService } from './broker.service';

/**
 * One broker connection for the process. Connects at bootstrap without ever
 * throwing (FR-025) and closes before the pool, so in-flight messages are
 * requeued rather than half-recorded.
 */
@Module({
  providers: [
    {
      provide: BrokerService,
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) =>
        new BrokerService(config.get('BROKER_URL', { infer: true }), config.get('CONSUMER_PREFETCH', { infer: true })),
    },
  ],
  exports: [BrokerService],
})
export class MessagingModule implements OnApplicationBootstrap, OnModuleDestroy {
  constructor(private readonly broker: BrokerService) {}

  onApplicationBootstrap(): Promise<void> {
    return this.broker.start();
  }

  onModuleDestroy(): Promise<void> {
    return this.broker.stop();
  }
}
