/**
 * Clasificación canónica de pedidos (Flow) para reincidencias, SLA y carga operativa.
 * Fuente única de estas reglas; HAL (hallAiService) las replica en su prompt.
 *
 * - RELEVAMIENTOS CASH TODAY: cliente administrativo (no es un equipo/equipo real). Cuenta en carga
 *   operativa, NO en reincidencias, SLA ni métricas atribuidas a ese "equipo".
 * - Pedidos iniciales (Capacitación / Configuración de cerradura / Instalación): NO son fallas.
 * - Tareas internas (CREADOPOR / CONCEPTOLLAMADA = TAD o PROSEGUR): carga laboral sí; SLA y
 *   reincidencias no, salvo MTM (Mantenimiento Preventivo).
 */

export const RELEVAMIENTOS_CLIENT_PATTERN = /RELEVAMIENTOS?\s+CASH\s+TODAY/i;
export const INTERNAL_CREATORS = ['TAD', 'PROSEGUR'] as const;
export const MTM_CONCEPT = 'MTM';
export const INITIAL_SETUP_DETAIL_PATTERN =
  /^\W*(capacitaci[oó]n|configuraci[oó]n\s+de\s+cerradura|instalaci[oó]n)/i;
export const INITIAL_SETUP_CONCEPTS = ['INST'] as const;

const norm = (v: unknown): string => String(v ?? '').toUpperCase().trim();

export function isRelevamientoCashToday(cliente: unknown): boolean {
  return RELEVAMIENTOS_CLIENT_PATTERN.test(String(cliente ?? ''));
}

export function isMtmConcept(concepto: unknown): boolean {
  return norm(concepto) === MTM_CONCEPT;
}

/** Capacitación, Configuración de cerradura e Instalación: instancias iniciales, no son fallas. */
export function isInitialSetupOrder(concepto: unknown, detalle: unknown): boolean {
  return (
    (INITIAL_SETUP_CONCEPTS as readonly string[]).includes(norm(concepto)) ||
    INITIAL_SETUP_DETAIL_PATTERN.test(String(detalle ?? ''))
  );
}

/** Tarea interna TAD/PROSEGUR (en CREADOPOR o CONCEPTOLLAMADA). Los MTM nunca son internos. */
export function isInternalTask(concepto: unknown, creadoPor: unknown): boolean {
  if (isMtmConcept(concepto)) return false;
  const internal = INTERNAL_CREATORS as readonly string[];
  return internal.includes(norm(creadoPor)) || internal.includes(norm(concepto));
}

/** ¿El pedido puede contarse como reincidencia (visita de falla)? */
export function countsForRecurrence(p: {
  cliente?: unknown; concepto?: unknown; creadoPor?: unknown; detalle?: unknown;
}): boolean {
  if (isRelevamientoCashToday(p.cliente)) return false;
  if (isInitialSetupOrder(p.concepto, p.detalle)) return false;
  if (isInternalTask(p.concepto, p.creadoPor)) return false;
  return true;
}

/** ¿El pedido puede contarse para SLA (TS/TR)? Carga laboral no pasa por aquí. */
export function countsForSla(p: {
  cliente?: unknown; concepto?: unknown; creadoPor?: unknown;
}): boolean {
  if (isRelevamientoCashToday(p.cliente)) return false;
  return !isInternalTask(p.concepto, p.creadoPor);
}
