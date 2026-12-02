/**
 * Spanish labels for the names and codes an event may carry (research R-208).
 * A name or code not listed is shown as it is: a plainly worded entry beats a
 * gap, and an unknown label is a missing row here, not a reason to refuse.
 */
const FIELDS: Record<string, string> = {
  name: 'nombre',
  address: 'dirección',
  city: 'ciudad',
  email: 'correo',
  phone: 'teléfono',
  capacity: 'capacidad',
  status: 'estado',
  manager: 'responsable',
  logoKey: 'logo',
  currency: 'moneda',
  timezone: 'zona horaria',
  enrollmentFee: 'cuota de inscripción',
  branding: 'marca',
  preferences: 'preferencias',
  firstName: 'nombre',
  lastName: 'apellido',
  documentType: 'tipo de documento',
  documentNumber: 'número de documento',
  birthDate: 'fecha de nacimiento',
  gender: 'género',
  emergencyContactName: 'contacto de emergencia',
  emergencyContactPhone: 'teléfono de emergencia',
  notes: 'observaciones',
  position: 'cargo',
  // People reports changes by group, not by field (003).
  person: 'datos personales',
  profile: 'ficha',
  hireDate: 'fecha de ingreso',
  positionId: 'cargo',
  mainBranch: 'sede principal',
  basePrice: 'precio base',
  // Catalog's change names (007 contracts/events.md).
  description: 'descripción',
  duration: 'duración',
  branches: 'sedes',
  durationDays: 'duración',
};

const CODES: Record<string, Record<string, string>> = {
  change: {
    CREATED: 'creado',
    RENAMED: 'renombrado',
    RECOMPOSED: 'permisos modificados',
    DEACTIVATED: 'desactivado',
    REACTIVATED: 'reactivado',
  },
  occasion: { ACTIVATION: 'activación', RECOVERY: 'recuperación', CHANGE: 'cambio' },
  messageType: {
    ACTIVATION: 'activación de cuenta',
    PASSWORD_RECOVERY: 'recuperación de contraseña',
    PASSWORD_CHANGED: 'aviso de cambio de contraseña',
  },
  reason: {
    SIGNED_OUT: 'cierre de sesión',
    SECRET_SET: 'contraseña establecida',
    STAFF_DEACTIVATED: 'empleado desactivado',
    TENANT_SUSPENDED: 'gimnasio suspendido',
    PROVIDER_REJECTED_ADDRESS: 'dirección rechazada',
    PROVIDER_UNAVAILABLE: 'proveedor no disponible',
    CAPABILITY_EXPIRED: 'enlace vencido',
  },
};

export function fieldLabel(name: string): string {
  return FIELDS[name] ?? name;
}

/** The label for a coded value of payload field `field`, or the code itself. */
export function codeLabel(field: string, code: string): string {
  return CODES[field]?.[code] ?? code;
}

/** Whether `field` holds a code rather than free text. */
export function isCoded(field: string): boolean {
  return field in CODES;
}
