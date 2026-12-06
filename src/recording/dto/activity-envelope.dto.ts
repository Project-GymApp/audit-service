import { Allow, IsIn, IsString, IsUUID, Matches } from 'class-validator';
import { IsActorStaffId } from '../../common/validators/is-actor-staff-id';
import { IsEventTypeOf } from '../../common/validators/is-event-type-of';
import { IsNotFarFuture } from '../../common/validators/is-not-far-future';

const EVENT_TYPE = /^[a-z]+(\.[A-Za-z]+){1,4}$/;
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
/** An action dated further ahead than this is a broken clock, not an action (research R-205). */
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;

/** 001's envelope (contracts/consumed-events.md, *Envelope rules*). Other fields are ignored. */
export class ActivityEnvelopeDto {
  @IsUUID('loose') tenantId!: string;
  @IsUUID('loose') eventId!: string;
  @Matches(ISO_8601) @IsNotFarFuture(MAX_FUTURE_MS) occurredAt!: string;
  @IsIn(['STAFF', 'SYSTEM']) actorType!: 'STAFF' | 'SYSTEM';
  @IsActorStaffId('actorType') actorStaffId?: string | null;
  @Matches(EVENT_TYPE) @IsEventTypeOf('producer') eventType!: string;
  /** Not the body's own: the producer whose exchange delivered the message, set by the reader. */
  @IsString() producer!: string;
  @Allow() payload?: unknown;
}
