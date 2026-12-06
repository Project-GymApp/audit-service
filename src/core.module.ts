import { type DynamicModule, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { loadConfig } from './config/app-config';
import { DatabaseModule } from './database/database.module';
import { MessagingModule } from './messaging/messaging.module';
import { ObservabilityModule } from './observability/observability.module';
import { PartitionsModule } from './partitions/partitions.module';
import { RecordingModule } from './recording/recording.module';

/**
 * Everything the two listeners share, built once (as 004's R-014): the
 * configuration, the pool and partition maintenance, the broker, the recorder
 * and the metrics registry exist exactly once, and their lifecycle hooks run
 * once. Recording lives here, not in a listener: it is not an HTTP concern.
 *
 * Configuration is validated from `env` alone and never written back into
 * process.env, so a test can run several instances with different settings.
 */
@Module({})
export class CoreModule {
  static forRoot(env: NodeJS.ProcessEnv = process.env): DynamicModule {
    return {
      module: CoreModule,
      imports: [
        ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true, skipProcessEnv: true, load: [() => ({ ...loadConfig(env) })] }),
        ObservabilityModule,
        DatabaseModule,
        PartitionsModule,
        MessagingModule,
        RecordingModule,
      ],
    };
  }
}
