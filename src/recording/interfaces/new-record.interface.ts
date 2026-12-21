export interface NewRecord {
  readonly tenantId: string;
  readonly eventId: string;
  readonly producer: string;
  readonly action: string;
  readonly actorType: 'STAFF' | 'SYSTEM' | 'CLIENT' | 'VIRTUE';
  readonly staffId: string | null;
  readonly entityType: string;
  readonly entityId: string | null;
  readonly relatedType: string | null;
  readonly relatedId: string | null;
  readonly description: string;
  readonly recognised: boolean;
  readonly occurredAt: Date;
}

export type Mapped = { ok: true; row: NewRecord } | { ok: false; reason: 'entity-id' };
