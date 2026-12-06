import { ValidationFailed, parseAs } from '../common/validation/parse-as';
import { ActivityEnvelopeDto } from './dto/activity-envelope.dto';
import type { Parsed, SetAsideReason } from './interfaces/envelope.interface';

/**
 * Which rule a failing field breaks, in the order the rules are checked: when
 * several break, the first one named here is the reason given.
 */
const RULES: ReadonlyArray<readonly [SetAsideReason, readonly string[]]> = [
  ['tenant', ['tenantId']],
  ['event-id', ['eventId']],
  ['occurred-at', ['occurredAt']],
  ['actor', ['actorType', 'actorStaffId']],
  ['event-type', ['eventType', 'producer']],
];

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * 001's envelope, checked at the trust boundary (contracts/consumed-events.md,
 * *Envelope rules*). A message breaking a rule is set aside with that rule's
 * code - never recorded, never guessed (FR-014). `producer` is the one the
 * message's exchange belongs to; the event type must carry it.
 */
export function parseEnvelope(body: Buffer, producer: string | undefined): Parsed {
  let raw: unknown;
  try {
    raw = JSON.parse(body.toString('utf8'));
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (!isObject(raw)) return { ok: false, reason: 'not-json' };

  let e: ActivityEnvelopeDto;
  try {
    e = parseAs(ActivityEnvelopeDto, { ...raw, producer });
  } catch (err) {
    if (!(err instanceof ValidationFailed)) throw err;
    const rule = RULES.find(([, fields]) => fields.some((f) => err.fields.includes(f)));
    // Every validated field belongs to a rule; a miss would be a field added without one.
    return { ok: false, reason: rule ? rule[0] : 'not-json' };
  }

  return {
    ok: true,
    envelope: {
      eventId: e.eventId.toLowerCase(),
      eventType: e.eventType,
      producer: e.producer,
      tenantId: e.tenantId.toLowerCase(),
      occurredAt: new Date(e.occurredAt),
      actorType: e.actorType,
      actorStaffId: typeof e.actorStaffId === 'string' ? e.actorStaffId.toLowerCase() : null,
      payload: isObject(e.payload) ? e.payload : {},
    },
  };
}
