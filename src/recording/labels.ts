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
  person: 'datos personales',
  profile: 'ficha',
  hireDate: 'fecha de ingreso',
  positionId: 'cargo',
  mainBranch: 'sede principal',
  basePrice: 'precio base',
  description: 'descripción',
  duration: 'duración',
  branches: 'sedes',
  durationDays: 'duración',
  includedActivities: 'actividades incluidas',
  kind: 'tipo',
  rule: 'repetición',
  localDate: 'fecha',
  firstDate: 'fecha inicial',
  lastDate: 'fecha final',
  startTime: 'hora de inicio',
  endTime: 'hora de fin',
  leaderStaffId: 'instructor',
  shownOnPage: 'visible en la página',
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
    SESSION_CANCELLED: 'aviso de clase cancelada',
    REGISTRATION_CONFIRMATION: 'confirmación de registro',
    REGISTRATION_ALREADY_CLIENT: 'aviso de registro a quien ya es cliente',
    REGISTRATION_CONTACT_GYM: 'aviso de registro para contactar al gimnasio',
  },
  published: { true: 'publicada', false: 'oculta' },
  endedAs: { CLIENT: 'por el cliente', GYM: 'por el gimnasio' },
  reason: {
    SIGNED_OUT: 'cierre de sesión',
    SECRET_SET: 'contraseña establecida',
    STAFF_DEACTIVATED: 'empleado desactivado',
    TENANT_SUSPENDED: 'gimnasio suspendido',
    PROVIDER_REJECTED_ADDRESS: 'dirección rechazada',
    PROVIDER_UNAVAILABLE: 'proveedor no disponible',
    CAPABILITY_EXPIRED: 'enlace vencido',
    'amount-mismatch': 'el valor no coincide',
    'already-sold': 'ya se había vendido',
    'sold-at-desk': 'se inscribió en recepción',
    'renewal-pending': 'tiene una renovación por pagar',
    'client-inactive': 'cliente desactivado',
    'order-closed': 'inscripción cancelada',
  },
};

export function fieldLabel(name: string): string {
  return FIELDS[name] ?? name;
}

export function codeLabel(field: string, code: string): string {
  return CODES[field]?.[code] ?? code;
}

export function isCoded(field: string): boolean {
  return field in CODES;
}
