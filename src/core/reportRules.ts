/**
 * Centralized Business Rules for the Asistente Supervisor Application
 * 
 * This module is the SINGLE SOURCE OF TRUTH for all closure code filtering,
 * regional boundaries, and quality thresholds. Both the frontend (excelProcessor.ts)
 * and the backend scripts (process_all_reports_deep.cjs) must reference these constants.
 * 
 * DO NOT duplicate these values elsewhere in the codebase.
 */

// ═══════════════════════════════════════════════════════════════
// CLOSURE CODES (Códigos de Cierre)
// ═══════════════════════════════════════════════════════════════

/** Cierres exitosos que se reportan en el Reporte SLA */
export const SLA_VALID_CLOSURES = ['CEF', 'CEFIC', 'COMPL'] as const;

/** Cierres de asistencia remota (TELCA) — tab exclusiva */
export const TELCA_CLOSURES = ['TELCA', 'TELCA2', 'TELCA3', 'TELFA', 'MONITOREO'] as const;

/** Cierres que NO deben aparecer en el Reporte de Suspendidos */
export const SUSPENDIDOS_EXCLUDED_CLOSURES = [...TELCA_CLOSURES, 'DERIV'] as const;

/** Cierres de derivación (no son visitas de campo) */
export const DERIVACION_CLOSURES = ['DERIV'] as const;

/** 
 * Regla canónica para cierres DERIV:
 * Si el pedido inmediatamente anterior tuvo un cierre DERIV es porque fue atendido
 * por Monitoreo y derivado al Servicio Técnico (visita presencial).
 */
export const DERIV_CLOSURE_INFO = {
  codigo: 'DERIV',
  descripcion: 'Atendido por Monitoreo y Derivado a Servicio Técnico (Visita Presencial)',
  canal: 'Monitoreo / Mesa de Servicios',
  destino: 'Servicio Técnico (Visita Presencial en Sitio)',
  significado: 'Atención previa realizada por Monitoreo que requirió derivación al Servicio Técnico para asistencia presencial.'
} as const;

// ═══════════════════════════════════════════════════════════════
// REGIONAL BOUNDARIES (Zonas y Regiones)
// ═══════════════════════════════════════════════════════════════

/** Las dos regiones que competen al Supervisor */
export const VALID_REGIONS = ['PATAGONIA', 'SUROESTE'] as const;

/** Zonas técnicas del Suroeste bajo supervisión (IN BAR, IN CIP, IN NQN) */
export const SUROESTE_ZONES = ['IN BAR', 'IN CIP', 'IN NQN'] as const;

/** Zonas expandidas del Suroeste Sur supervisadas (prohibido incluir genérico 'Suroeste') */
export const SUROESTE_ZONES_EXPANDED = [
  ...SUROESTE_ZONES,
  'INBAR',
  'INCIP',
  'INNQN',
  'Bariloche',
  'Cipolletti',
  'Neuquen',
  'Neuquén'
] as const;

// ═══════════════════════════════════════════════════════════════
// REINCIDENCIAS & FIELD TECHNICAL SUPERVISION RULES
// ═══════════════════════════════════════════════════════════════

/** Reglas de cálculo del Radar de Reincidencias */
export const REINCIDENCIAS_RULES = {
  /** Período por defecto de análisis: últimos 30 días */
  DEFAULT_PERIOD_DAYS: 30,
  /** La reincidencia de campo SE BASA EXCLUSIVAMENTE EN VISITAS PRESENCIALES DE TÉCNICOS */
  FIELD_VISITS_ONLY: true,
  /** Los cierres remotos (TELCA, TELCA2, TELFA) APLICAN SÓLO A CASH TODAY y son dato informativo complementario */
  REMOTE_CLOSURES_APPLY_ONLY_TO_CASH_TODAY: true,
  /** Umbral de criticidad en 30 días */
  CRITICO_FIELD_VISITS_THRESHOLD: 3, // 3 o más visitas presenciales a campo
  ADVERTENCIA_FIELD_VISITS_THRESHOLD: 2 // 2 visitas presenciales a campo
} as const;

/** Regla de asignación para análisis técnico */
export const ASSIGNED_TECHNICIANS_RULE = {
  /** Para analizar el rendimiento del servicio técnico propio, sólo computan registros con técnico asignado / presencial */
  REQUIRE_ASSIGNED_TECHNICIAN_FOR_TECH_METRICS: true,
  EXCLUDE_UNASSIGNED_FROM_FIELD_METRICS: true
} as const;

// ═══════════════════════════════════════════════════════════════
// MP (MANTENIMIENTO PREVENTIVO) THRESHOLDS
// ═══════════════════════════════════════════════════════════════

/**
 * Umbrales de desvío por tiempo insuficiente en sitio para Mantenimiento Preventivo:
 * - < 60 minutos para ATM, Glory y CIMA
 * - < 40 minutos para SNBC
 */
export const MP_TASIS_THRESHOLDS = {
  ATM: 60,
  GLORY: 60,
  CIMA: 60,
  SNBC: 40,
  DEFAULT: 60
} as const;

/** Helper para evaluar si la duración en sitio de un MP fue insuficiente (alerta de desvío) */
export function isMpTimeDeviation(tiempoMinutos: number, fabricanteOrTipo: string): boolean {
  const norm = (fabricanteOrTipo || '').toUpperCase();
  if (norm.includes('SNBC')) {
    return tiempoMinutos < 40;
  }
  return tiempoMinutos < 60; // ATM, Glory, CIMA, Default
}

/** Días para considerar un MP como "deficiente" (si falla dentro de este rango post-MP) */
export const MP_DEFICIENTE_DAYS = 30;

// ═══════════════════════════════════════════════════════════════
// HELPERS
// ═══════════════════════════════════════════════════════════════

export type SlaClosureFilterMode = 'TODOS_SLA' | 'SOLO_COMPL';

export function isSlaValidClosure(code: string): boolean {
  return SLA_VALID_CLOSURES.includes(String(code || '').toUpperCase().trim() as any);
}

export function matchesSlaClosureMode(
  code: unknown,
  mode: SlaClosureFilterMode = 'TODOS_SLA'
): boolean {
  const norm = String(code ?? '').toUpperCase().trim();
  if (!norm || isTelcaClosure(norm) || norm.startsWith('TELCA') || norm === 'DERIV') {
    return false;
  }
  if (mode === 'SOLO_COMPL') {
    return norm === 'COMPL';
  }
  return isSlaValidClosure(norm);
}

export function isTelcaClosure(code: string): boolean {
  return TELCA_CLOSURES.includes(code.toUpperCase().trim() as any);
}

export function isSuspendidosExcluded(code: string): boolean {
  const normalized = code.toUpperCase().trim();
  return SUSPENDIDOS_EXCLUDED_CLOSURES.includes(normalized as any);
}

export function isValidRegion(region: string): boolean {
  return VALID_REGIONS.includes(region.toUpperCase().trim() as any);
}

export function isSuroesteZone(zona: string): boolean {
  const upper = zona.toUpperCase().trim();
  return SUROESTE_ZONES_EXPANDED.some(z => upper.includes(z.toUpperCase()));
}

// ═══════════════════════════════════════════════════════════════
// JSON-EXPORTABLE CONSTANTS (for CJS scripts)
// ═══════════════════════════════════════════════════════════════

export const REPORT_RULES = {
  slaValidClosures: [...SLA_VALID_CLOSURES],
  telcaClosures: [...TELCA_CLOSURES],
  suspendidosExcludedClosures: [...SUSPENDIDOS_EXCLUDED_CLOSURES],
  derivacionClosures: [...DERIVACION_CLOSURES],
  validRegions: [...VALID_REGIONS],
  suroesteZones: [...SUROESTE_ZONES],
  suroesteZonesExpanded: [...SUROESTE_ZONES_EXPANDED],
  mpTasisThresholds: { ...MP_TASIS_THRESHOLDS },
  mpDeficienteDays: MP_DEFICIENTE_DAYS,
  reincidenciasRules: { ...REINCIDENCIAS_RULES },
  assignedTechniciansRule: { ...ASSIGNED_TECHNICIANS_RULE }
} as const;
