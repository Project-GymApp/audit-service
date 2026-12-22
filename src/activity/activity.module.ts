import { Module } from '@nestjs/common';
import { ActivityController } from './activity.controller';
import { ServiceTokenGuard } from '../common/guards/service-token.guard';
import { ActivityService } from './activity.service';

@Module({ controllers: [ActivityController], providers: [ActivityService, ServiceTokenGuard] })
export class ActivityModule {}
