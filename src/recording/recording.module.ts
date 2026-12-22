import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { MessagingModule } from '../messaging/messaging.module';
import { ObservabilityModule } from '../observability/observability.module';
import { ActivityConsumer } from './activity.consumer';
import { RecordingService } from './recording.service';

@Module({
  imports: [DatabaseModule, MessagingModule, ObservabilityModule],
  providers: [ActivityConsumer, RecordingService],
})
export class RecordingModule {}
