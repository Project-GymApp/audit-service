export type SetAsideReason = 'not-json' | 'tenant' | 'event-id' | 'occurred-at' | 'actor' | 'event-type' | 'entity-id' | 'store';

export interface Envelope {
  readonly eventId: string;
  readonly eventType: string;
  readonly producer: string;
  readonly tenantId: string;
  readonly occurredAt: Date;
  readonly actorType: 'STAFF' | 'SYSTEM' | 'CLIENT' | 'VIRTUE';
  readonly actorStaffId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
}

export type Parsed = { ok: true; envelope: Envelope } | { ok: false; reason: SetAsideReason };
