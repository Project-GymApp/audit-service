import { type DynamicModule, type INestApplicationContext, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BrokerModule } from './broker/broker.module';
import { loadConfig } from './config/app-config';
import { DatabaseModule } from './database/database.module';
import { Partitions } from './database/partitions';
import { Metrics } from './observability/metrics';
import { ObservabilityModule } from './observability/observability.module';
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
        BrokerModule,
        RecordingModule,
      ],
    };
  }
}

/** What feature modules may inject from the core. */
const SHARED = [ConfigService, Metrics, Partitions];

/** The core's instances, handed to a listener's container as values. */
@Module({})
export class SharedModule {
  static from(core: INestApplicationContext): DynamicModule {
    return {
      module: SharedModule,
      global: true,
      providers: SHARED.map((token) => ({ provide: token, useValue: core.get(token, { strict: false }) })),
      exports: SHARED,
    };
  }
}
