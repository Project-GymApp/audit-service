import { Module } from '@nestjs/common';
import { ActivityController } from './activity.controller';
import { ServiceTokenGuard } from '../common/guards/service-token.guard';
import { ActivityService } from './activity.service';

/** C17 - imported by the 8085 listener only. */
@Module({ controllers: [ActivityController], providers: [ActivityService, ServiceTokenGuard] })
export class ActivityModule {}
