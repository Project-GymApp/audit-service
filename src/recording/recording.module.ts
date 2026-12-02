import { Module } from '@nestjs/common';
import { BrokerModule } from '../broker/broker.module';
import { ObservabilityModule } from '../observability/observability.module';
import { ActivityConsumer } from './activity.consumer';

/** Recording: consumer, envelope rules, catalogue and the one write. Lives in the core, not a listener. */
@Module({
  imports: [BrokerModule, ObservabilityModule],
  providers: [ActivityConsumer],
})
export class RecordingModule {}
