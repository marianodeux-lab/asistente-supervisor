import zonasReferenciaRaw from '../data/zonasTecnicosReferencia.json';
import { ZonaTecnicoRef } from '../types';

/**
 * Fuente Única de Verdad en Frontend para la nómina de técnicos a cargo del Supervisor.
 * Excluye estrictamente técnicos de otras regiones, líderes foráneos o ex-técnicos fuera de nómina.
 */

export function normalizeTechName(name?: string | null): string {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

const UNASSIGNED_TOKENS = new Set([
  '',
  '-',
  '0',
  'null',
  'undefined',
  'sin asignar',
  'tecnico de zona',
  'tecnico',
  'monitoreo / mesa de servicios',
  'mesa soporte remoto',
]);

export function isUnassignedTechLabel(name?: string | null): boolean {
  const norm = normalizeTechName(name);
  return UNASSIGNED_TOKENS.has(norm) || norm.includes('sin asignar');
}

/**
 * Alias históricos: técnico que ya no está → titular actual de la zona.
 * Conserva el historial de atenciones del anterior, atribuido a la zona del actual.
 * IMPORTANTE: debe declararse ANTES de invocar buildTechMap() en top-level para evitar
 * TDZ / undefined cuando Vite 8 (Rolldown) transpila el módulo de producción.
 */
const TECH_ALIASES: Record<string, string> = {
  'torres, florencia': 'de simone, federico',
};

function buildTechMap(list: ZonaTecnicoRef[]): Map<string, ZonaTecnicoRef> {
  const map = new Map<string, ZonaTecnicoRef>();
  (Array.isArray(list) ? list : []).forEach((z) => {
    const rawName = z.nombre || z.tecnico || '';
    const norm = normalizeTechName(rawName);
    if (norm && norm !== 'total') {
      map.set(norm, z);
    }
  });
  Object.entries(TECH_ALIASES || {}).forEach(([old, current]) => {
    const target = map.get(normalizeTechName(current));
    if (target && !map.has(normalizeTechName(old))) map.set(normalizeTechName(old), target);
  });
  return map;
}

let activeZonasList: ZonaTecnicoRef[] = zonasReferenciaRaw as unknown as ZonaTecnicoRef[];
let activeTechMap = buildTechMap(activeZonasList);

export function setActiveSupervisedZonas(zonas: ZonaTecnicoRef[]): void {
  if (!Array.isArray(zonas) || zonas.length === 0) return;
  activeZonasList = zonas;
  activeTechMap = buildTechMap(zonas);
}

export function getActiveSupervisedZonas(): ZonaTecnicoRef[] {
  return activeZonasList;
}

export function isSupervisedTechnician(
  name?: string | null,
  customZonas?: ZonaTecnicoRef[]
): boolean {
  const norm = normalizeTechName(name);
  if (!norm || UNASSIGNED_TOKENS.has(norm)) return false;
  const map = customZonas ? buildTechMap(customZonas) : activeTechMap;
  return map.has(norm);
}

export function findSupervisedTechnician(
  name?: string | null,
  customZonas?: ZonaTecnicoRef[]
): ZonaTecnicoRef | undefined {
  const norm = normalizeTechName(name);
  if (!norm || UNASSIGNED_TOKENS.has(norm)) return undefined;
  const map = customZonas ? buildTechMap(customZonas) : activeTechMap;
  return map.get(norm);
}

/**
 * Resuelve el técnico supervisado titular de un registro operativo:
 * - Si el técnico primario (ej. Tecnico Asig / Asistió) está asignado, DEBE pertenecer a la nómina supervisada.
 * - Si el técnico primario está vacío / SIN ASIGNAR, permite respaldarse en Tecnico Zona sólo si pertenece a la nómina.
 * - Si fue atendido por un técnico foráneo (fuera de nómina), retorna null para excluirlo de vistas de técnicos.
 */
export function resolveSupervisedRecordTech(
  primaryTech?: string | null,
  fallbackZoneTech?: string | null,
  customZonas?: ZonaTecnicoRef[]
): ZonaTecnicoRef | null {
  if (!isUnassignedTechLabel(primaryTech)) {
    return findSupervisedTechnician(primaryTech, customZonas) ?? null;
  }
  if (!isUnassignedTechLabel(fallbackZoneTech)) {
    return findSupervisedTechnician(fallbackZoneTech, customZonas) ?? null;
  }
  return null;
}
