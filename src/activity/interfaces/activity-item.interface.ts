export interface ActivityItem {
  readonly id: string;
  readonly action: string;
  readonly actorType: string;
  readonly staffId: string | null;
  readonly entityType: string;
  readonly entityId: string | null;
  readonly relatedType: string | null;
  readonly relatedId: string | null;
  readonly description: string;
  readonly occurredAt: string;
}
