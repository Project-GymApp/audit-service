import { randomUUID } from 'node:crypto';

const id = () => randomUUID();

export interface Case {
  type: string;
  payload: Record<string, unknown>;
  entity: [string, string | null];
  related?: [string, string];
  description: string;
}

export function cases(): Case[] {
  const c = (type: string, payload: Record<string, unknown>, entity: [string, string | null], description: string, related?: [string, string]): Case =>
    ({ type, payload, entity, related, description });
  const tenantId = id(), branchId = id(), clientId = id(), staffId = id(), roleId = id(), planId = id(), promotionId = id();
  const enrollmentId = id(), membershipId = id(), chargeId = id(), paymentId = id(), onlinePaymentId = id();
  const activityId = id(), seriesId = id(), sessionId = id(), bookingId = id();
  return [
    c('organization.tenant.provisioned', { tenantId, name: 'Gimnasio Norte' }, ['TENANT', tenantId], 'Gimnasio creado: Gimnasio Norte'),
    c('organization.tenant.updated', { tenantId, changedFields: ['name', 'phone'] }, ['TENANT', tenantId], 'Datos del gimnasio modificados (nombre, teléfono)'),
    c('organization.tenant.suspended', { tenantId }, ['TENANT', tenantId], 'Gimnasio suspendido'),
    c('organization.tenant.reactivated', { tenantId }, ['TENANT', tenantId], 'Gimnasio reactivado'),
    c('organization.branch.created', { branchId, name: 'Sede Norte' }, ['BRANCH', branchId], 'Sede creada: Sede Norte'),
    c('organization.branch.updated', { branchId, changedFields: ['city', 'manager'] }, ['BRANCH', branchId], 'Sede modificada (ciudad, responsable)'),
    c('organization.branch.deactivated', { branchId }, ['BRANCH', branchId], 'Sede cerrada'),
    c('organization.configuration.changed', { changedFields: ['enrollmentFee'] }, ['CONFIGURATION', null], 'Configuración modificada (cuota de inscripción)'),
    c('organization.page.changed', { tenantId, published: true }, ['TENANT', tenantId], 'Página del gimnasio publicada'),
    c('organization.page.changed', { tenantId, published: false }, ['TENANT', tenantId], 'Página del gimnasio oculta'),

    c('people.client.registered', { clientId, userId: id(), displayName: 'Bruno Díaz', mainBranchId: branchId }, ['CLIENT', clientId], 'Cliente registrado: Bruno Díaz'),
    c('people.client.updated', { clientId, changedFields: ['phone', 'email'] }, ['CLIENT', clientId], 'Cliente modificado (teléfono, correo)'),
    c('people.client.documentChecked', { clientId }, ['CLIENT', clientId], 'Documento del cliente revisado'),
    c('people.client.deactivated', { clientId }, ['CLIENT', clientId], 'Cliente desactivado'),
    c('people.client.branchChanged', { clientId, fromBranchId: id(), toBranchId: branchId }, ['CLIENT', clientId], 'Sede principal del cliente cambiada'),
    c('people.staff.registered', { staffId, userId: id(), displayName: 'Ana Ruiz' }, ['STAFF', staffId], 'Empleado registrado: Ana Ruiz'),
    c('people.staff.updated', { staffId, changedFields: ['lastName'] }, ['STAFF', staffId], 'Empleado modificado (apellido)'),
    c('people.staff.deactivated', { staffId }, ['STAFF', staffId], 'Empleado desactivado'),
    c('people.staff.branchChanged', { staffId, fromBranchId: null, toBranchId: branchId }, ['STAFF', staffId], 'Sede principal del empleado cambiada'),

    c('auth.role.changed', { roleId, roleName: 'Recepción', change: 'RENAMED' }, ['ROLE', roleId], 'Rol Recepción: renombrado'),
    c('auth.staffPermissions.changed', { staffId }, ['STAFF', staffId], 'Permisos de un empleado modificados'),
    c('auth.session.revoked', { staffId, reason: 'SIGNED_OUT' }, ['STAFF', staffId], 'Sesiones cerradas (cierre de sesión)'),
    c('auth.session.revoked', { staffId: null, reason: 'TENANT_SUSPENDED' }, ['STAFF', null], 'Sesiones cerradas (gimnasio suspendido)'),
    c('auth.credential.created', { staffId }, ['STAFF', staffId], 'Acceso creado para un empleado'),
    c('auth.credential.destroyed', { staffId }, ['STAFF', staffId], 'Acceso eliminado para un empleado'),
    c('auth.secret.changed', { staffId, occasion: 'ACTIVATION' }, ['STAFF', staffId], 'Contraseña establecida (activación)'),
    c('auth.clientAccess.given', { clientId }, ['CLIENT', clientId], 'Acceso al portal dado a un cliente'),
    c('auth.clientAccess.withdrawn', { clientId, reason: 'ACCESS_WITHDRAWN' }, ['CLIENT', clientId], 'Acceso al portal retirado a un cliente'),

    c('notification.message.delivered', { messageType: 'PASSWORD_RECOVERY' }, ['MESSAGE', null], 'Mensaje entregado: recuperación de contraseña'),
    c('notification.message.delivered', { messageType: 'REGISTRATION_CONFIRMATION' }, ['MESSAGE', null], 'Mensaje entregado: confirmación de registro'),
    c('notification.message.abandoned', { messageType: 'ACTIVATION', reason: 'PROVIDER_REJECTED_ADDRESS' }, ['MESSAGE', null], 'Mensaje no entregado: activación de cuenta (dirección rechazada)'),

    c('subscription.activated', { tenantId, planName: 'Básico' }, ['SUBSCRIPTION', null], 'Suscripción activada: Básico'),
    c('subscription.changed', { tenantId, fromPlan: 'Básico', toPlan: 'Pro' }, ['SUBSCRIPTION', null], 'Suscripción cambiada: Básico → Pro'),
    c('subscription.expired', { tenantId }, ['SUBSCRIPTION', null], 'Suscripción vencida'),
    c('subscription.cancelled', { tenantId }, ['SUBSCRIPTION', null], 'Suscripción cancelada'),
    c('catalog.plan.created', { planId, name: 'Mensual', basePrice: 90000 }, ['PLAN', planId], 'Plan creado: Mensual'),
    c('catalog.plan.updated', { planId, changedFields: ['basePrice'] }, ['PLAN', planId], 'Plan modificado (precio base)'),
    c('catalog.plan.archived', { planId }, ['PLAN', planId], 'Plan archivado'),
    c('catalog.plan.reactivated', { planId }, ['PLAN', planId], 'Plan reactivado'),
    c('catalog.promotion.started', { promotionId, name: 'Enero' }, ['PROMOTION', promotionId], 'Promoción iniciada: Enero'),
    c('catalog.promotion.ended', { promotionId }, ['PROMOTION', promotionId], 'Promoción finalizada'),
    c('billing.enrollment.completed', { enrollmentId, clientId, branchId, membershipId }, ['ENROLLMENT', enrollmentId], 'Inscripción completada', ['CLIENT', clientId]),
    c('billing.membership.created', { membershipId, clientId, planId, startsAt: '2026-12-01T05:00:00.000Z', endsAt: '2027-01-01T05:00:00.000Z', finalPrice: 90000 }, ['MEMBERSHIP', membershipId], 'Membresía creada', ['CLIENT', clientId]),
    c('billing.membership.renewed', { membershipId, previousMembershipId: id(), clientId, planId, startsAt: '2027-01-01T05:00:00.000Z', endsAt: '2027-02-01T05:00:00.000Z', finalPrice: 90000 }, ['MEMBERSHIP', membershipId], 'Membresía renovada', ['CLIENT', clientId]),
    c('billing.membership.expired', { membershipId, clientId }, ['MEMBERSHIP', membershipId], 'Membresía vencida', ['CLIENT', clientId]),
    c('billing.charge.created', { chargeId, clientId, amount: 90000, origin: 'RENEWAL', dueAt: '2027-01-01T05:00:00.000Z' }, ['CHARGE', chargeId], 'Cobro generado', ['CLIENT', clientId]),
    c('billing.charge.settled', { chargeId, paymentId, clientId }, ['CHARGE', chargeId], 'Cobro pagado'),
    c('billing.payment.registered', { paymentId, clientId, amount: 90000, paymentMethodName: 'Efectivo', receiptNumber: 7 }, ['PAYMENT', paymentId], 'Pago registrado (Efectivo)', ['CLIENT', clientId]),
    c('billing.membership.ended', { membershipId, clientId, reason: 'Se muda' }, ['MEMBERSHIP', membershipId], 'Membresía finalizada (Se muda)', ['CLIENT', clientId]),
    c('billing.charge.voided', { chargeId, clientId, reason: 'No volvió' }, ['CHARGE', chargeId], 'Cobro anulado (No volvió)', ['CLIENT', clientId]),
    c('billing.onlinePayment.unsold', { onlinePaymentId, clientId, amount: 130000, reason: 'sold-at-desk' }, ['ONLINE_PAYMENT', onlinePaymentId], 'Pago en línea sin inscripción (se inscribió en recepción)', ['CLIENT', clientId]),
    c('billing.onlinePayment.resolved', { onlinePaymentId, clientId }, ['ONLINE_PAYMENT', onlinePaymentId], 'Pago en línea sin inscripción resuelto', ['CLIENT', clientId]),

    c('scheduling.activity.created', { activityId, name: 'Yoga', kind: 'INCLUDED' }, ['ACTIVITY', activityId], 'Actividad creada: Yoga'),
    c('scheduling.activity.updated', { activityId, changedFields: ['name', 'kind'] }, ['ACTIVITY', activityId], 'Actividad modificada (nombre, tipo)'),
    c('scheduling.activity.archived', { activityId }, ['ACTIVITY', activityId], 'Actividad archivada'),
    c('scheduling.activity.reactivated', { activityId }, ['ACTIVITY', activityId], 'Actividad reactivada'),
    c('scheduling.series.created', { seriesId, activityId, branchId, firstDate: '2027-01-04', lastDate: null }, ['SERIES', seriesId], 'Serie de clases creada desde el 2027-01-04'),
    c('scheduling.series.changed', { seriesId, previousSeriesId: id(), fromDate: '2027-02-01', changedFields: ['startTime', 'leaderStaffId'] }, ['SERIES', seriesId], 'Serie de clases modificada desde el 2027-02-01 (hora de inicio, instructor)'),
    c('scheduling.series.ended', { seriesId, lastDate: '2027-03-01' }, ['SERIES', seriesId], 'Serie de clases terminada el 2027-03-01'),
    c('scheduling.session.scheduled', { sessionId, activityId, branchId, localDate: '2027-01-08', startTime: '18:00' }, ['SESSION', sessionId], 'Clase programada: 2027-01-08 18:00'),
    c('scheduling.session.changed', { sessionId, seriesId, changedFields: ['localDate', 'capacity'] }, ['SESSION', sessionId], 'Clase modificada (fecha, capacidad)'),
    c('scheduling.session.cancelled', { sessionId, seriesId, activityId, branchId, localDate: '2027-01-08', startTime: '18:00', cancelledBookings: 2 }, ['SESSION', sessionId], 'Clase cancelada: 2027-01-08 18:00'),
    c('scheduling.booking.made', { bookingId, sessionId, clientId }, ['BOOKING', bookingId], 'Reserva hecha', ['CLIENT', clientId]),
    c('scheduling.booking.cancelled', { bookingId, sessionId, clientId, endedAs: 'GYM' }, ['BOOKING', bookingId], 'Reserva cancelada (por el gimnasio)', ['CLIENT', clientId]),
  ];
}


export const FUTURE: string[] = [];
