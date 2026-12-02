import { Module } from '@nestjs/common';
import { ActivityController } from './activity.controller';
import { ServiceTokenGuard } from './service-token.guard';

/** C17 - imported by the 8085 listener only. */
@Module({ controllers: [ActivityController], providers: [ServiceTokenGuard] })
export class ActivityModule {}
