import { resolveEquipmentTaxonomy } from '../../core/fuenteDeVerdad';
import { countsForRecurrence, isMtmConcept } from '../../core/orderClassification';
import { findSupervisedTechnician } from '../../core/supervisedTechnicians';
import { AnalisisRow } from '../../types';
import { CompactBaseEquipoRow, normalizeCanonicalBrand } from '../report-repository/baseInstaladaMonthParser';
import { extractRowMonthNum, lookupEquipoByLuno } from './callRateLookupUtils';

export interface CargaOperativaFilters {
  negocio: string;
  zonaLocal: string;
  tecnicoZona: string;
  modeloEquipo: string;
  marca: string;
}

export const INITIAL_CARGA_FILTERS: CargaOperativaFilters = {
  negocio: 'ALL', zonaLocal: 'ALL', tecnicoZona: 'ALL', modeloEquipo: 'ALL', marca: 'ALL',
};

export type CargaGroupByKey = 'tecnicoZona' | 'zonaLocal' | 'modeloEquipo' | 'marca';

export interface CargaOperativaOptions {
  negocio: string[];
  zonaLocal: string[];
  tecnicoZona: string[];
  modeloEquipo: string[];
  marca: string[];
}

export interface CargaChartBarItem {
  label: string;
  shortLabel: string;
  correctivos: number;
  preventivos: number;
  otrosOperativos: number;
  totalIntervenciones: number;
  horasSitio: number;
  parqueEquipos: number;
}

export interface CargaOperativaComputed {
  options: CargaOperativaOptions;
  bars: CargaChartBarItem[];
  totals: {
    totalIntervenciones: number;
    correctivos: number;
    preventivos: number;
    otrosOperativos: number;
    horasSitio: number;
    parqueEquipos: number;
  };
}

interface UnifiedWorkloadFact {
  kind: 'VISIT' | 'BASE';
  visitCategory?: 'CORRECTIVO' | 'PREVENTIVO' | 'OTRO';
  minutesOnSite: number;
  atmKey: string;
  negocio: string;
  zonaLocal: string;
  tecnicoZona: string;
  modeloEquipo: string;
  marca: string;
}

function parseAsistenciaMinutes(raw: unknown): number {
  const s = String(raw ?? '').trim();
  if (!s || s === '-') return 0;
  const p = s.split(':').map(Number);
  if (p.length >= 2 && !Number.isNaN(p[0]) && !Number.isNaN(p[1])) {
    const mins = p[0] * 60 + p[1];
    return mins > 0 && mins <= 720 ? mins : 0;
  }
  return 0;
}

function matchesOtherFilters(
  fact: UnifiedWorkloadFact,
  filters: CargaOperativaFilters,
  omitKey?: keyof CargaOperativaFilters
): boolean {
  if (omitKey !== 'negocio' && filters.negocio !== 'ALL' && fact.negocio !== filters.negocio) return false;
  if (omitKey !== 'zonaLocal' && filters.zonaLocal !== 'ALL' && fact.zonaLocal !== filters.zonaLocal) return false;
  if (omitKey !== 'tecnicoZona' && filters.tecnicoZona !== 'ALL' && fact.tecnicoZona !== filters.tecnicoZona) return false;
  if (omitKey !== 'modeloEquipo' && filters.modeloEquipo !== 'ALL' && fact.modeloEquipo !== filters.modeloEquipo) return false;
  if (omitKey !== 'marca' && filters.marca !== 'ALL' && fact.marca !== filters.marca) return false;
  return true;
}

export function sanitizeInterdependentFilters(
  options: CargaOperativaOptions,
  current: CargaOperativaFilters
): CargaOperativaFilters {
  let changed = false;
  const next = { ...current };
  (Object.keys(INITIAL_CARGA_FILTERS) as Array<keyof CargaOperativaFilters>).forEach((k) => {
    if (next[k] !== 'ALL' && !options[k].includes(next[k])) { next[k] = 'ALL'; changed = true; }
  });
  return changed ? next : current;
}

export function computeCargaOperativaAnalytics(params: {
  selectedMonth: string;
  filters: CargaOperativaFilters;
  groupBy: CargaGroupByKey;
  activeEquipos: CompactBaseEquipoRow[];
  lunoLookup: Map<string, CompactBaseEquipoRow>;
  suspendidosRows: AnalisisRow[];
}): CargaOperativaComputed {
  const { selectedMonth, filters, groupBy, activeEquipos, lunoLookup, suspendidosRows } = params;
  const isAll = selectedMonth === 'ALL';
  const targetMonth = isAll ? 0 : Number(selectedMonth);
  const facts: UnifiedWorkloadFact[] = [];

  for (const eq of activeEquipos) {
    if (!eq.tecnicoZona || eq.tecnicoZona === 'SIN ASIGNAR') continue;
    facts.push({
      kind: 'BASE', minutesOnSite: 0, atmKey: eq.atm, negocio: eq.negocio || 'ATM',
      zonaLocal: eq.zonaLocal || 'Patagonia', tecnicoZona: eq.tecnicoZona,
      modeloEquipo: eq.modelo || 'ATM', marca: eq.marca || 'OPTEVA',
    });
  }

  for (const r of suspendidosRows) {
    if (!isAll && extractRowMonthNum(r) !== targetMonth) continue;
    const rawTech = String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || '').trim();
    const effectiveTech = findSupervisedTechnician(rawTech) || findSupervisedTechnician(String(r['TECNICO ZONA'] || '').trim());
    if (!effectiveTech) continue;

    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    const rawModelo = String(eq?.modelo || r.MODELO || r.MPCR || 'ATM').trim();
    const tax = resolveEquipmentTaxonomy(eq?.marca || '', rawModelo);
    const negocio = eq?.negocio || String(r.NEGOCIO || tax.negocio || 'ATM').trim();
    const concepto = r['CONCEPTO LLAMADA'] || '';
    const detalle = r['DETALLE FALLA'] || '';

    let visitCategory: 'CORRECTIVO' | 'PREVENTIVO' | 'OTRO' = 'CORRECTIVO';
    if (isMtmConcept(concepto) || /mantenimiento\s+preventivo/i.test(String(detalle))) visitCategory = 'PREVENTIVO';
    else if (!countsForRecurrence({ cliente: r.CLIENTE || r.Cliente, concepto, creadoPor: (r as any)['CREADO POR'], detalle })) visitCategory = 'OTRO';

    facts.push({
      kind: 'VISIT', visitCategory, minutesOnSite: parseAsistenciaMinutes(r['TIEMPO DE ASISTENCIA']),
      atmKey: String(eq?.atm || r.ATM || '').trim(), negocio,
      zonaLocal: effectiveTech.zonaLocal || eq?.zonaLocal || String(r['ZONA LOCAL'] || 'Patagonia').trim(),
      tecnicoZona: effectiveTech.nombre || effectiveTech.tecnico || rawTech,
      modeloEquipo: rawModelo || tax.modeloEstandar || 'ATM',
      marca: eq?.marca || normalizeCanonicalBrand('', negocio, tax.fabricante),
    });
  }

  const collectOptions = (dim: keyof CargaOperativaFilters): string[] => {
    const set = new Set<string>();
    for (const f of facts) {
      if (matchesOtherFilters(f, filters, dim) && f[dim]) set.add(f[dim]);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  };

  const options: CargaOperativaOptions = {
    negocio: collectOptions('negocio'), zonaLocal: collectOptions('zonaLocal'),
    tecnicoZona: collectOptions('tecnicoZona'), modeloEquipo: collectOptions('modeloEquipo'),
    marca: collectOptions('marca'),
  };

  const grouped = new Map<string, { correctivos: number; preventivos: number; otros: number; mins: number; eqs: Set<string> }>();
  let totalCorrectivos = 0, totalPreventivos = 0, totalOtros = 0, totalMins = 0;
  const globalEquipos = new Set<string>();

  for (const f of facts) {
    if (!matchesOtherFilters(f, filters)) continue;
    const key = f[groupBy] || 'Sin Clasificar';
    if (!grouped.has(key)) grouped.set(key, { correctivos: 0, preventivos: 0, otros: 0, mins: 0, eqs: new Set() });
    const b = grouped.get(key)!;
    if (f.kind === 'BASE') {
      if (f.atmKey) { b.eqs.add(f.atmKey); globalEquipos.add(f.atmKey); }
      continue;
    }
    if (f.visitCategory === 'PREVENTIVO') { b.preventivos++; totalPreventivos++; }
    else if (f.visitCategory === 'OTRO') { b.otros++; totalOtros++; }
    else { b.correctivos++; totalCorrectivos++; }
    b.mins += f.minutesOnSite; totalMins += f.minutesOnSite;
  }

  const maxLen = groupBy === 'modeloEquipo' ? 18 : 20;
  const bars: CargaChartBarItem[] = Array.from(grouped.entries())
    .map(([label, b]) => ({
      label, shortLabel: label.length <= maxLen ? label : `${label.slice(0, maxLen - 1)}…`,
      correctivos: b.correctivos, preventivos: b.preventivos, otrosOperativos: b.otros,
      totalIntervenciones: b.correctivos + b.preventivos + b.otros,
      horasSitio: Number((b.mins / 60).toFixed(1)), parqueEquipos: b.eqs.size,
    }))
    .filter((it) => it.totalIntervenciones > 0 || it.parqueEquipos > 0)
    .sort((a, b) => b.totalIntervenciones - a.totalIntervenciones || b.parqueEquipos - a.parqueEquipos)
    .slice(0, 22);

  return {
    options, bars,
    totals: {
      totalIntervenciones: totalCorrectivos + totalPreventivos + totalOtros,
      correctivos: totalCorrectivos, preventivos: totalPreventivos, otrosOperativos: totalOtros,
      horasSitio: Number((totalMins / 60).toFixed(1)), parqueEquipos: globalEquipos.size,
    },
  };
}
