import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiError } from '../common/error.filter';
import { ActivityQueryDto } from './activity-query.dto';
import { type Cursor, decodeCursor, encodeCursor, findActivity } from './activity.query';
import { type ScopedRequest, ServiceTokenGuard } from './service-token.guard';

/**
 * C17 (contracts/activity-query.md) - Reporting's read of one gym's trail. The
 * guard runs before validation, so every 400 is given only to a verified caller.
 */
@Controller('internal/v1/activity')
@UseGuards(ServiceTokenGuard)
export class ActivityController {
  @Get()
  async query(@Query() q: ActivityQueryDto, @Req() req: ScopedRequest): Promise<{ items: unknown[]; nextCursor: string | null }> {
    if ((q.entityType === undefined) !== (q.entityId === undefined)) throw ApiError.badRequest(['entityType', 'entityId']);
    let after: Cursor | undefined;
    if (q.cursor !== undefined) {
      after = decodeCursor(q.cursor);
      if (!after) throw ApiError.badRequest(['cursor']);
    }
    const page = await findActivity(req.tenantId!, {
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
