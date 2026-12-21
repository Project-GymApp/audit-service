import { isUUID } from 'class-validator';
import type { Envelope } from './interfaces/envelope.interface';
import type { Mapped } from './interfaces/new-record.interface';
import { codeLabel, fieldLabel, isCoded } from './labels';

/**
 * From event to record, for every event type the platform routes here.
 * For each type: what the record is about, what else it
 * concerns, the payload fields it may read (the allowlist), and the Spanish
 * description. **No payload field outside a type's allowlist is ever read**
 * - which is what keeps a field a producer adds tomorrow out of the
 * trail.
 *
 * The description is rendered here, at write time, and stored: a record says
 * what was true when it happened, and a later wording change must not rewrite
 * it.
 */
interface Entry {
  /** The kind of thing acted on. */
  readonly entity: string;
  /** The payload field holding its identifier; absent for kinds that have none. */
  readonly entityField?: string;
  /** The identifier may be null (auth.session.revoked for a whole gym). */
  readonly entityNullable?: boolean;
  readonly related?: { readonly type: string; readonly field: string };
  /** `{field}` is an allowlisted payload field. */
  readonly template: string;
}

const e = (entity: string, entityField: string | undefined, template: string, extra: Partial<Entry> = {}): Entry => ({
  entity,
  entityField,
  template,
  ...extra,
});
const client = { related: { type: 'CLIENT', field: 'clientId' } };

export const CATALOGUE: Readonly<Record<string, Entry>> = {
  // Organization (002)
  'organization.tenant.provisioned': e('TENANT', 'tenantId', 'Gimnasio creado: {name}'),
  'organization.tenant.updated': e('TENANT', 'tenantId', 'Datos del gimnasio modificados ({changedFields})'),
  'organization.tenant.suspended': e('TENANT', 'tenantId', 'Gimnasio suspendido'),
  'organization.tenant.reactivated': e('TENANT', 'tenantId', 'Gimnasio reactivado'),
  'organization.branch.created': e('BRANCH', 'branchId', 'Sede creada: {name}'),
  'organization.branch.updated': e('BRANCH', 'branchId', 'Sede modificada ({changedFields})'),
  'organization.branch.deactivated': e('BRANCH', 'branchId', 'Sede cerrada'),
  'organization.configuration.changed': e('CONFIGURATION', undefined, 'Configuración modificada ({changedFields})'),

  // People (003)
  'people.client.registered': e('CLIENT', 'clientId', 'Cliente registrado: {displayName}'),
  'people.client.updated': e('CLIENT', 'clientId', 'Cliente modificado ({changedFields})'),
  'people.client.deactivated': e('CLIENT', 'clientId', 'Cliente desactivado'),
  'people.client.branchChanged': e('CLIENT', 'clientId', 'Sede principal del cliente cambiada'),
  'people.staff.registered': e('STAFF', 'staffId', 'Empleado registrado: {displayName}'),
  'people.staff.updated': e('STAFF', 'staffId', 'Empleado modificado ({changedFields})'),
  'people.staff.deactivated': e('STAFF', 'staffId', 'Empleado desactivado'),
  'people.staff.branchChanged': e('STAFF', 'staffId', 'Sede principal del empleado cambiada'),

  // Auth (004)
  'auth.role.changed': e('ROLE', 'roleId', 'Rol {roleName}: {change}'),
  'auth.staffPermissions.changed': e('STAFF', 'staffId', 'Permisos de un empleado modificados'),
  'auth.session.revoked': e('STAFF', 'staffId', 'Sesiones cerradas ({reason})', { entityNullable: true }),
  'auth.credential.created': e('STAFF', 'staffId', 'Acceso creado para un empleado'),
  'auth.credential.destroyed': e('STAFF', 'staffId', 'Acceso eliminado para un empleado'),
  'auth.secret.changed': e('STAFF', 'staffId', 'Contraseña establecida ({occasion})'),
  // Client portal (013): given on enrollment (SYSTEM) or by staff; withdrawn by staff or on deactivation.
  'auth.clientAccess.given': e('CLIENT', 'clientId', 'Acceso al portal dado a un cliente'),
  'auth.clientAccess.withdrawn': e('CLIENT', 'clientId', 'Acceso al portal retirado a un cliente'),

  // Notification (005)
  'notification.message.delivered': e('MESSAGE', undefined, 'Mensaje entregado: {messageType}'),
  'notification.message.abandoned': e('MESSAGE', undefined, 'Mensaje no entregado: {messageType} ({reason})'),

  // Platform Subscription (010), Catalog (007), Membership & Billing (008)
  'subscription.activated': e('SUBSCRIPTION', undefined, 'Suscripción activada: {planName}'),
  'subscription.changed': e('SUBSCRIPTION', undefined, 'Suscripción cambiada: {fromPlan} → {toPlan}'),
  'subscription.expired': e('SUBSCRIPTION', undefined, 'Suscripción vencida'),
  'subscription.cancelled': e('SUBSCRIPTION', undefined, 'Suscripción cancelada'),
  'catalog.plan.created': e('PLAN', 'planId', 'Plan creado: {name}'),
  'catalog.plan.updated': e('PLAN', 'planId', 'Plan modificado ({changedFields})'),
  'catalog.plan.archived': e('PLAN', 'planId', 'Plan archivado'),
  'catalog.plan.reactivated': e('PLAN', 'planId', 'Plan reactivado'),
  'catalog.promotion.started': e('PROMOTION', 'promotionId', 'Promoción iniciada: {name}'),
  'catalog.promotion.ended': e('PROMOTION', 'promotionId', 'Promoción finalizada'),
  'billing.enrollment.completed': e('ENROLLMENT', 'enrollmentId', 'Inscripción completada', client),
  'billing.membership.created': e('MEMBERSHIP', 'membershipId', 'Membresía creada', client),
  'billing.membership.renewed': e('MEMBERSHIP', 'membershipId', 'Membresía renovada', client),
  'billing.membership.expired': e('MEMBERSHIP', 'membershipId', 'Membresía vencida', client),
  'billing.charge.created': e('CHARGE', 'chargeId', 'Cobro generado', client),
  'billing.charge.settled': e('CHARGE', 'chargeId', 'Cobro pagado'),
  'billing.payment.registered': e('PAYMENT', 'paymentId', 'Pago registrado ({paymentMethodName})', client),
  'billing.membership.ended': e('MEMBERSHIP', 'membershipId', 'Membresía finalizada ({reason})', client),
  'billing.charge.voided': e('CHARGE', 'chargeId', 'Cobro anulado ({reason})', client),

  // Scheduling (014). A client's own booking and cancellation carry the client as actor.
  'scheduling.activity.created': e('ACTIVITY', 'activityId', 'Actividad creada: {name}'),
  'scheduling.activity.updated': e('ACTIVITY', 'activityId', 'Actividad modificada ({changedFields})'),
  'scheduling.activity.archived': e('ACTIVITY', 'activityId', 'Actividad archivada'),
  'scheduling.activity.reactivated': e('ACTIVITY', 'activityId', 'Actividad reactivada'),
  'scheduling.series.created': e('SERIES', 'seriesId', 'Serie de clases creada desde el {firstDate}'),
  'scheduling.series.changed': e('SERIES', 'seriesId', 'Serie de clases modificada desde el {fromDate} ({changedFields})'),
  'scheduling.series.ended': e('SERIES', 'seriesId', 'Serie de clases terminada el {lastDate}'),
  'scheduling.session.scheduled': e('SESSION', 'sessionId', 'Clase programada: {localDate} {startTime}'),
  'scheduling.session.changed': e('SESSION', 'sessionId', 'Clase modificada ({changedFields})'),
  'scheduling.session.cancelled': e('SESSION', 'sessionId', 'Clase cancelada: {localDate} {startTime}'),
  'scheduling.booking.made': e('BOOKING', 'bookingId', 'Reserva hecha', client),
  'scheduling.booking.cancelled': e('BOOKING', 'bookingId', 'Reserva cancelada ({endedAs})', client),
};

/** A descriptor is text, bounded and on one line. */
const MAX_DESCRIPTOR = 120;
const PLACEHOLDER = /\{([A-Za-z]+)\}/g;

export function toRecord(env: Envelope): Mapped {
  const base = {
    tenantId: env.tenantId,
    eventId: env.eventId,
    producer: env.producer,
    action: env.eventType,
    actorType: env.actorType,
    staffId: env.actorStaffId,
  };
  const entry = CATALOGUE[env.eventType];

  if (!entry) {
    // A type not catalogued yet: recorded, generically, with nothing read from the payload.
    const kind = (env.eventType.split('.')[1] ?? 'unknown').toUpperCase().replace(/[^A-Z_]/g, '').slice(0, 30) || 'UNKNOWN';
    return {
      ok: true,
      row: { ...base, entityType: kind, entityId: null, relatedType: null, relatedId: null,
        description: `Actividad registrada: ${env.eventType}`, recognised: false, occurredAt: env.occurredAt },
    };
  }

  let entityId: string | null = null;
  if (entry.entityField) {
    const value = env.payload[entry.entityField];
    if (value === null && entry.entityNullable) entityId = null;
    else if (typeof value === 'string' && isUUID(value, 'loose')) entityId = value.toLowerCase();
    else return { ok: false, reason: 'entity-id' };
  }

  let relatedId: string | null = null;
  if (entry.related) {
    const value = env.payload[entry.related.field];
    if (typeof value !== 'string' || !isUUID(value, 'loose')) return { ok: false, reason: 'entity-id' };
    relatedId = value.toLowerCase();
  }

  return {
    ok: true,
    row: {
      ...base,
      entityType: entry.entity,
      entityId,
      relatedType: entry.related?.type ?? null,
      relatedId,
      description: render(entry.template, env.payload),
      recognised: true,
      occurredAt: env.occurredAt,
    },
  };
}

/**
 * Fills each `{field}` from the payload. Only fields named in the template are
 * read - the template IS the allowlist. A missing one drops its segment, so the
 * description says less rather than showing a hole.
 */
function render(template: string, payload: Readonly<Record<string, unknown>>): string {
  const values = new Map<string, string>();
  for (const [, field] of template.matchAll(PLACEHOLDER)) {
    const value = describe(field, payload[field]);
    if (value) values.set(field, value);
  }
  return template
    .replace(/: \{([A-Za-z]+)\}/g, (_seg, f: string) => (values.has(f) ? `: ${values.get(f)}` : ''))
    .replace(/ \(\{([A-Za-z]+)\}\)/g, (_seg, f: string) => (values.has(f) ? ` (${values.get(f)})` : ''))
    .replace(PLACEHOLDER, (_m, f: string) => values.get(f) ?? '—');
}

function describe(field: string, value: unknown): string | undefined {
  if (field === 'changedFields') {
    if (!Array.isArray(value)) return undefined;
    const names = value.filter((v): v is string => typeof v === 'string').map((v) => clean(fieldLabel(v)));
    return names.length ? names.join(', ') : undefined;
  }
  if (typeof value !== 'string' || !value.trim()) return undefined;
  return clean(isCoded(field) ? codeLabel(field, value) : value);
}

function clean(text: string): string {
  const oneLine = text.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim();
  return oneLine.length > MAX_DESCRIPTOR ? `${oneLine.slice(0, MAX_DESCRIPTOR - 1)}…` : oneLine;
}
