/**
 * 001's envelope, checked at the trust boundary (contracts/consumed-events.md,
 * *Envelope rules*). A message breaking a rule is set aside with that rule's
 * code - never recorded, never guessed (FR-014).
 */
export type SetAsideReason = 'not-json' | 'tenant' | 'event-id' | 'occurred-at' | 'actor' | 'event-type' | 'entity-id' | 'store';

export interface Envelope {
  readonly eventId: string;
  readonly eventType: string;
  readonly producer: string;
  readonly tenantId: string;
  readonly occurredAt: Date;
  readonly actorType: 'STAFF' | 'SYSTEM';
  readonly actorStaffId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
}

export type Parsed = { ok: true; envelope: Envelope } | { ok: false; reason: SetAsideReason };

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EVENT_TYPE = /^[a-z]+(\.[A-Za-z]+){1,4}$/;
const ISO_8601 = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
/** An action dated further ahead than this is a broken clock, not an action (research R-205). */
const MAX_FUTURE_MS = 24 * 60 * 60 * 1000;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** `producer` is the one the message's exchange belongs to; the event type must carry it. */
export function parseEnvelope(body: Buffer, producer: string | undefined, now: Date = new Date()): Parsed {
  let raw: unknown;
  try {
    raw = JSON.parse(body.toString('utf8'));
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (!isObject(raw)) return { ok: false, reason: 'not-json' };

  const { tenantId, eventId, occurredAt, actorType, actorStaffId, eventType, payload } = raw;

  if (typeof tenantId !== 'string' || !UUID.test(tenantId)) return { ok: false, reason: 'tenant' };
  if (typeof eventId !== 'string' || !UUID.test(eventId)) return { ok: false, reason: 'event-id' };

  const when = typeof occurredAt === 'string' && ISO_8601.test(occurredAt) ? new Date(occurredAt) : undefined;
  if (!when || Number.isNaN(when.getTime()) || when.getTime() - now.getTime() > MAX_FUTURE_MS) {
    return { ok: false, reason: 'occurred-at' };
  }

  const staff = actorStaffId ?? null;
  const actorOk =
    (actorType === 'STAFF' && typeof staff === 'string' && UUID.test(staff)) || (actorType === 'SYSTEM' && staff === null);
  if (!actorOk) return { ok: false, reason: 'actor' };

  if (typeof eventType !== 'string' || !EVENT_TYPE.test(eventType) || !producer || eventType.split('.')[0] !== producer) {
    return { ok: false, reason: 'event-type' };
  }

  return {
    ok: true,
    envelope: {
      eventId: eventId.toLowerCase(),
      eventType,
      producer,
      tenantId: tenantId.toLowerCase(),
      occurredAt: when,
      actorType,
      actorStaffId: typeof staff === 'string' ? staff.toLowerCase() : null,
      payload: isObject(payload) ? payload : {},
    },
  };
}
