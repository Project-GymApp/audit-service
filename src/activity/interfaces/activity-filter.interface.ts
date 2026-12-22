import type { Cursor } from './cursor.interface';

export interface ActivityFilter {
  readonly entityType?: string;
  readonly entityId?: string;
  readonly actorStaffId?: string;
  readonly from?: Date;
  readonly to?: Date;
  readonly after?: Cursor;
  readonly limit: number;
}
