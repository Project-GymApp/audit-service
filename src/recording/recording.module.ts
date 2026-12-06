import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MessagingModule } from '../messaging/messaging.module';
import { ObservabilityModule } from '../observability/observability.module';
import { ActivityConsumer } from './activity.consumer';
import { RecordingService } from './recording.service';

/** Recording: consumer, envelope rules, catalogue and the one write. Lives in the core, not a listener. */
@Module({
  imports: [DatabaseModule, MessagingModule, ObservabilityModule],
  providers: [ActivityConsumer, RecordingService],
})
export class RecordingModule {}
