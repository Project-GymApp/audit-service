import { randomUUID } from 'node:crypto';
import { toRecord } from '../../src/recording/catalogue';
import { parseEnvelope } from '../../src/recording/envelope';
import { envelope } from '../support/broker';
import { cases } from '../support/catalogue-cases';

function map(type: string, payload: Record<string, unknown>, staffId?: string | null) {
  const parsed = parseEnvelope(Buffer.from(JSON.stringify(envelope(type, payload, { staffId }))), type.split('.')[0]);
  if (!parsed.ok) throw new Error(`envelope refused: ${parsed.reason}`);
  return toRecord(parsed.envelope);
}

describe('catalogue (FR-005, FR-008-FR-011)', () => {
  it.each(cases().map((k) => [`${k.type} ${k.entity[1] === null ? '(no id)' : ''}`, k] as const))('%s', (_n, k) => {
    const mapped = map(k.type, k.payload);
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    expect([mapped.row.entityType, mapped.row.entityId]).toEqual(k.entity);
    expect([mapped.row.relatedType, mapped.row.relatedId]).toEqual(k.related ?? [null, null]);
    expect(mapped.row.description).toBe(k.description);
    expect(mapped.row.recognised).toBe(true);
  });

  it('records a system action with no staff member (FR-007)', () => {
    const mapped = map('auth.credential.created', { staffId: randomUUID() }, null);
    expect(mapped.ok && [mapped.row.actorType, mapped.row.staffId]).toEqual(['SYSTEM', null]);
  });

  it.each([
    ['people.client.registered', { clientId: randomUUID(), displayName: 'Laura Gómez', registeredBy: 'SELF' }, 'Cliente registrado: Laura Gómez'],
    ['billing.enrollment.completed', { enrollmentId: randomUUID(), clientId: randomUUID() }, 'Inscripción completada'],
    ['billing.payment.registered', { paymentId: randomUUID(), clientId: randomUUID(), paymentMethodName: 'Pago en línea' }, 'Pago registrado (Pago en línea)'],
  ])('records %s done by the client from the web (017)', (type, payload, description) => {
    const parsed = parseEnvelope(Buffer.from(JSON.stringify(envelope(type, payload, { client: true }))), type.split('.')[0]);
    const mapped = parsed.ok ? toRecord(parsed.envelope) : undefined;
    expect(mapped).toMatchObject({ ok: true, row: { actorType: 'CLIENT', staffId: null, description, recognised: true } });
  });

  it('says less, rather than refusing, when a descriptor is missing', () => {
    const mapped = map('people.client.registered', { clientId: randomUUID() });
    expect(mapped.ok && mapped.row.description).toBe('Cliente registrado');
    const updated = map('organization.branch.updated', { branchId: randomUUID() });
    expect(updated.ok && updated.row.description).toBe('Sede modificada');
  });

  it("labels People's change groups", () => {
    const mapped = map('people.client.updated', { clientId: randomUUID(), changedFields: ['person', 'profile'] });
    expect(mapped.ok && mapped.row.description).toBe('Cliente modificado (datos personales, ficha)');
    const staff = map('people.staff.updated', { staffId: randomUUID(), changedFields: ['position', 'hireDate'] });
    expect(staff.ok && staff.row.description).toBe('Empleado modificado (cargo, fecha de ingreso)');
  });

  it("labels Catalog's change names", () => {
    const mapped = map('catalog.plan.updated', { planId: randomUUID(), changedFields: ['description', 'duration', 'basePrice', 'branches', 'shownOnPage'] });
    expect(mapped.ok && mapped.row.description).toBe('Plan modificado (descripción, duración, precio base, sedes, visible en la página)');
  });

  it('shows an unknown changed field and an unknown code as they are', () => {
    const mapped = map('people.client.updated', { clientId: randomUUID(), changedFields: ['locker'] });
    expect(mapped.ok && mapped.row.description).toBe('Cliente modificado (locker)');
    const role = map('auth.role.changed', { roleId: randomUUID(), roleName: 'Caja', change: 'MERGED' });
    expect(role.ok && role.row.description).toBe('Rol Caja: MERGED');
  });

  it('strips control characters and bounds a descriptor', () => {
    const mapped = map('people.client.registered', { clientId: randomUUID(), displayName: `Ana\r\n${'x'.repeat(500)}` });
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    expect(mapped.row.description).not.toMatch(/[\r\n]/);
    expect(mapped.row.description.length).toBeLessThanOrEqual(240);
  });

  it('refuses a recognised type whose identifier is missing or not a UUID (entity-id)', () => {
    expect(map('people.client.registered', { displayName: 'Ana' })).toEqual({ ok: false, reason: 'entity-id' });
    expect(map('billing.payment.registered', { paymentId: randomUUID(), clientId: 'nope' })).toEqual({ ok: false, reason: 'entity-id' });
  });

  it('records an unrecognised type generically, reading nothing from its payload (FR-011)', () => {
    const mapped = map('organization.locker.assigned', { lockerId: randomUUID(), email: 'ana@example.test' });
    expect(mapped.ok).toBe(true);
    if (!mapped.ok) return;
    expect(mapped.row).toMatchObject({
      entityType: 'LOCKER',
      entityId: null,
      relatedType: null,
      relatedId: null,
      description: 'Actividad registrada: organization.locker.assigned',
      recognised: false,
    });
  });
});
