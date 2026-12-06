import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiError } from '../common/errors/api-error';
import { ServiceTokenGuard } from '../common/guards/service-token.guard';
import type { ScopedRequest } from '../common/interfaces/scoped-request.interface';
import { ActivityService } from './activity.service';
import { decodeCursor, encodeCursor } from './cursor';
import { ActivityQueryDto } from './dto/activity-query.dto';
import type { Cursor } from './interfaces/cursor.interface';

/**
 * C17 (contracts/activity-query.md) - Reporting's read of one gym's trail. The
 * guard runs before validation, so every 400 is given only to a verified caller.
 */
@Controller('internal/v1/activity')
@UseGuards(ServiceTokenGuard)
export class ActivityController {
  constructor(private readonly activity: ActivityService) {}

  @Get()
  async query(@Query() q: ActivityQueryDto, @Req() req: ScopedRequest): Promise<{ items: unknown[]; nextCursor: string | null }> {
    if ((q.entityType === undefined) !== (q.entityId === undefined)) throw ApiError.badRequest(['entityType', 'entityId']);
    let after: Cursor | undefined;
    if (q.cursor !== undefined) {
      after = decodeCursor(q.cursor);
      if (!after) throw ApiError.badRequest(['cursor']);
    }
    const page = await this.activity.find(req.tenantId!, {
      entityType: q.entityType,
      entityId: q.entityId?.toLowerCase(),
      actorStaffId: q.actorStaffId?.toLowerCase(),
      from: q.from ? new Date(q.from) : undefined,
      to: q.to ? new Date(q.to) : undefined,
      after,
      limit: q.limit ?? 50,
    });
    return { items: page.items, nextCursor: page.next ? encodeCursor(page.next) : null };
  }
}
