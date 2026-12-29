import { CargaLaboralSemanalItem } from '../../types';
import { findSupervisedTechnician, getActiveSupervisedZonas, normalizeTechName } from '../../core/supervisedTechnicians';

/** Zona local canónica de un técnico según la nómina supervisada (fuente única de verdad). */
export function zonaLocalDe(tecnico: string): string {
  return String(findSupervisedTechnician(tecnico)?.zonaLocal || '').trim();
}

/** Zonas disponibles derivadas de la nómina (incluye "Contratistas"). */
export function getZonasSupervisadas(): string[] {
  const set = new Set<string>();
  getActiveSupervisedZonas().forEach((z) => {
    const zl = String(z.zonaLocal || '').trim();
    if (zl && normalizeTechName(z.nombre || z.tecnico) !== 'total') set.add(zl);
  });
  return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
}

/** Técnicos de la nómina presentes en el set semanal, filtrados por zona (`ALL` = todas). */
export function getTecnicosSupervisados(items: CargaLaboralSemanalItem[], zona: string): string[] {
  const zNorm = normalizeTechName(zona);
  const out = new Map<string, string>();
  items.forEach((it) => {
    const ref = findSupervisedTechnician(it.tecnico);
    if (!ref) return;
    if (zona !== 'ALL' && normalizeTechName(ref.zonaLocal) !== zNorm) return;
    const key = normalizeTechName(it.tecnico);
    if (!out.has(key)) out.set(key, it.tecnico);
  });
  return Array.from(out.values()).sort((a, b) => a.localeCompare(b, 'es'));
}
