import { resolveEquipmentTaxonomy } from '../../core/fuenteDeVerdad';
import { countsForRecurrence, countsForSla, isMtmConcept } from '../../core/orderClassification';
import { findSupervisedTechnician } from '../../core/supervisedTechnicians';
import { AnalisisRow, FabricanteCallRate, PlantaCallRate } from '../../types';
import {
  CompactBaseEquipoRow,
  MonthlyBaseCatalog,
  resolvePlantaCabecera,
} from '../report-repository/baseInstaladaMonthParser';
import { normalizeCanonicalZonaLocal } from '../sla/slaAuditSlicerEngine';
import { parseSlaComplianceFlag } from '../sla/slaMetricsEngine';
import {
  extractRowMonthNum,
  FAB_TYPE_LABEL,
  lookupEquipoByLuno,
  pickClosestSnapshot,
} from './callRateLookupUtils';

export type PlantaNegocioFilter = 'ALL' | 'ATM' | 'Cash Today';

function matchesNegocio(negocioRaw: string | undefined, filter: PlantaNegocioFilter): boolean {
  if (filter === 'ALL') return true;
  const upper = String(negocioRaw || '').toUpperCase();
  const isCtd = upper.includes('CASH') || upper === 'CTD';
  return filter === 'Cash Today' ? isCtd : !isCtd;
}

function getSnapsForPeriod(selectedMonth: string, monthlyCatalog: MonthlyBaseCatalog) {
  const isAll = selectedMonth === 'ALL';
  const targetMesNum = isAll ? 0 : Number(selectedMonth);
  const catalogSnapshots = Object.values(monthlyCatalog).sort((a, b) => a.mesNum - b.mesNum);
  const latestSnap = catalogSnapshots[catalogSnapshots.length - 1] || null;
  const chosenSnap = isAll ? latestSnap : pickClosestSnapshot(monthlyCatalog, targetMesNum);
  const snapsForBase =
    isAll && catalogSnapshots.length > 0 ? catalogSnapshots : chosenSnap ? [chosenSnap] : [];
  const filterByMonth = (rows: AnalisisRow[]) =>
    isAll ? rows : rows.filter((r) => extractRowMonthNum(r) === targetMesNum);
  return { snapsForBase, snapDivisor: Math.max(1, snapsForBase.length), filterByMonth };
}

export function computePlantaCallRateByNegocio(params: {
  negocioFilter: PlantaNegocioFilter;
  defaultPlanta: PlantaCallRate[];
  selectedMonth: string;
  activeMonthsCount: number;
  monthlyCatalog: MonthlyBaseCatalog;
  lunoLookup: Map<string, CompactBaseEquipoRow>;
  suspendidosRows: AnalisisRow[];
  telcaRows: AnalisisRow[];
  slaRows: AnalisisRow[];
}): PlantaCallRate[] {
  const {
    negocioFilter, defaultPlanta, selectedMonth, activeMonthsCount,
    monthlyCatalog, lunoLookup, suspendidosRows, telcaRows, slaRows,
  } = params;
  if (negocioFilter === 'ALL') return defaultPlanta;

  const { snapsForBase, snapDivisor, filterByMonth } = getSnapsForPeriod(selectedMonth, monthlyCatalog);
  const monthSusp = filterByMonth(suspendidosRows);
  const monthTelca = filterByMonth(telcaRows);
  const monthSla = filterByMonth(slaRows);

  const seenSc = new Set<string>();
  const plantaSc = new Map<string, number>();
  for (const r of monthSusp) {
    const concepto = r['CONCEPTO LLAMADA'] || (r as any).Tipo || '';
    const cliente = r.CLIENTE || r.Cliente || '';
    if (isMtmConcept(concepto)) continue;
    if (!countsForRecurrence({ cliente, concepto, creadoPor: (r as any)['CREADO POR'], detalle: r['DETALLE FALLA'] })) continue;
    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    if (!matchesNegocio(eq?.negocio || r.NEGOCIO, negocioFilter)) continue;

    const m = extractRowMonthNum(r);
    const ped = String(r.PEDIDO || r.Pedido || '').trim();
    const dedupKey = `${m}::${ped || r.id}`;
    if (seenSc.has(dedupKey)) continue;
    seenSc.add(dedupKey);

    const matchedTech = findSupervisedTechnician(String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || ''));
    const planta = eq?.plantaCabecera || resolvePlantaCabecera(String(r.ZONA || matchedTech?.zonaTecnica || ''), String(r.LOCALIDAD || ''));
    plantaSc.set(planta, (plantaSc.get(planta) || 0) + 1);
  }

  const seenTelca = new Set<string>();
  const plantaTelca = new Map<string, number>();
  for (const r of monthTelca) {
    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    if (!matchesNegocio(eq?.negocio || r.NEGOCIO || 'Cash Today', negocioFilter)) continue;
    const ped = String(r.PEDIDO || r.Pedido || r.id || '').trim();
    if (ped && seenTelca.has(ped)) continue;
    if (ped) seenTelca.add(ped);
    const matchedTech = findSupervisedTechnician(String(r['TECNICO ZONA'] || ''));
    const planta = eq?.plantaCabecera || resolvePlantaCabecera(String(r.ZONA || matchedTech?.zonaTecnica || ''), String(r.LOCALIDAD || ''));
    plantaTelca.set(planta, (plantaTelca.get(planta) || 0) + 1);
  }

  const plantaSla = new Map<string, { total: number; ok: number }>();
  for (const r of monthSla) {
    const concepto = r['CONCEPTO LLAMADA'] || (r as any).Tipo || '';
    if (!countsForSla({ cliente: r.CLIENTE || r.Cliente, concepto, creadoPor: (r as any)['CREADO POR'] })) continue;
    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    if (!matchesNegocio(eq?.negocio || r.NEGOCIO, negocioFilter)) continue;
    const flag = parseSlaComplianceFlag((r as any)['Cumplio SLA TS'] ?? r['CUMPLIO SLA']);
    if (flag === null) continue;
    const matchedTech = findSupervisedTechnician(String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || ''));
    const planta = eq?.plantaCabecera || resolvePlantaCabecera(String(r.ZONA || matchedTech?.zonaTecnica || ''), String(r.LOCALIDAD || ''));
    const cur = plantaSla.get(planta) || { total: 0, ok: 0 };
    cur.total += 1; if (flag === 1) cur.ok += 1;
    plantaSla.set(planta, cur);
  }

  const plantaBaseAcc = new Map<string, { atm: number; ctd: number; total: number }>();
  for (const snap of snapsForBase) {
    for (const eq of snap.equipos) {
      if (!matchesNegocio(eq.negocio, negocioFilter)) continue;
      const p = plantaBaseAcc.get(eq.plantaCabecera) || { atm: 0, ctd: 0, total: 0 };
      p.total += 1;
      if (eq.negocio === 'Cash Today') p.ctd += 1; else p.atm += 1;
      plantaBaseAcc.set(eq.plantaCabecera, p);
    }
  }

  return Array.from(plantaBaseAcc.entries())
    .map(([planta, b]) => {
      const avgBase = Math.round(b.total / snapDivisor);
      if (avgBase <= 0) return null;
      const sc = plantaSc.get(planta) || 0;
      const sla = plantaSla.get(planta);
      return {
        planta, baseAtm: Math.round(b.atm / snapDivisor), baseCtd: Math.round(b.ctd / snapDivisor),
        totalBase: avgBase, serviceCalls: sc, vencidos: sla ? sla.total - sla.ok : 0,
        callRate: Number((sc / (avgBase * activeMonthsCount)).toFixed(3)),
        slaCumplimiento: sla && sla.total > 0 ? Number(((sla.ok / sla.total) * 100).toFixed(1)) : 100,
        telca: plantaTelca.get(planta) || 0,
      };
    })
    .filter((x): x is PlantaCallRate => x !== null)
    .sort((a, b) => b.totalBase - a.totalBase);
}

export function computeFabricanteCallRateByScope(params: {
  zonaLocalFilter: string;
  tecnicoFilter: string;
  defaultFabricante: FabricanteCallRate[];
  selectedMonth: string;
  activeMonthsCount: number;
  monthlyCatalog: MonthlyBaseCatalog;
  lunoLookup: Map<string, CompactBaseEquipoRow>;
  suspendidosRows: AnalisisRow[];
  telcaRows: AnalisisRow[];
}): { zonasOptions: string[]; tecnicosOptions: string[]; items: FabricanteCallRate[] } {
  const {
    zonaLocalFilter, tecnicoFilter, defaultFabricante, selectedMonth,
    activeMonthsCount, monthlyCatalog, lunoLookup, suspendidosRows, telcaRows,
  } = params;

  const { snapsForBase, snapDivisor, filterByMonth } = getSnapsForPeriod(selectedMonth, monthlyCatalog);
  const zonasSet = new Set<string>();
  const tecnicosSet = new Set<string>();

  for (const snap of snapsForBase) {
    for (const eq of snap.equipos) {
      const matched = findSupervisedTechnician(eq.tecnicoZona);
      const z = normalizeCanonicalZonaLocal(matched?.zonaLocal || eq.zonaLocal);
      const t = matched?.nombre || '';
      if (z) zonasSet.add(z);
      if (t && (zonaLocalFilter === 'ALL' || z === zonaLocalFilter)) tecnicosSet.add(t);
    }
  }

  const zonasOptions = Array.from(zonasSet).sort((a, b) => a.localeCompare(b, 'es'));
  const tecnicosOptions = Array.from(tecnicosSet).sort((a, b) => a.localeCompare(b, 'es'));

  if (zonaLocalFilter === 'ALL' && tecnicoFilter === 'ALL') {
    return { zonasOptions, tecnicosOptions, items: defaultFabricante };
  }

  const fabBaseAcc = new Map<string, number>();
  for (const snap of snapsForBase) {
    for (const eq of snap.equipos) {
      const matched = findSupervisedTechnician(eq.tecnicoZona);
      const z = normalizeCanonicalZonaLocal(matched?.zonaLocal || eq.zonaLocal);
      const t = matched?.nombre || eq.tecnicoZona;
      if (zonaLocalFilter !== 'ALL' && z !== zonaLocalFilter) continue;
      if (tecnicoFilter !== 'ALL' && t !== tecnicoFilter) continue;
      fabBaseAcc.set(eq.fabricante, (fabBaseAcc.get(eq.fabricante) || 0) + 1);
    }
  }

  const monthSusp = filterByMonth(suspendidosRows);
  const seenSc = new Set<string>();
  const fabSc = new Map<string, number>();
  for (const r of monthSusp) {
    const concepto = r['CONCEPTO LLAMADA'] || (r as any).Tipo || '';
    const cliente = r.CLIENTE || r.Cliente || '';
    if (isMtmConcept(concepto)) continue;
    if (!countsForRecurrence({ cliente, concepto, creadoPor: (r as any)['CREADO POR'], detalle: r['DETALLE FALLA'] })) continue;
    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    const matchedA = findSupervisedTechnician(String(r['TECNICO ASISTIO'] || ''));
    const matchedZ = findSupervisedTechnician(String(r['TECNICO ZONA'] || '')) || findSupervisedTechnician(eq?.tecnicoZona || '');
    const z = normalizeCanonicalZonaLocal(matchedZ?.zonaLocal || matchedA?.zonaLocal || eq?.zonaLocal || r['ZONA LOCAL']);
    if (zonaLocalFilter !== 'ALL' && z !== zonaLocalFilter) continue;
    if (tecnicoFilter !== 'ALL' && matchedA?.nombre !== tecnicoFilter && matchedZ?.nombre !== tecnicoFilter) continue;

    const m = extractRowMonthNum(r);
    const ped = String(r.PEDIDO || r.Pedido || '').trim();
    const dedupKey = `${m}::${ped || r.id}`;
    if (seenSc.has(dedupKey)) continue;
    seenSc.add(dedupKey);
    const fab = eq?.fabricante || resolveEquipmentTaxonomy('', String(r.MODELO || r.MPCR || '')).fabricante;
    fabSc.set(fab, (fabSc.get(fab) || 0) + 1);
  }

  const monthTelca = filterByMonth(telcaRows);
  const seenTelca = new Set<string>();
  const fabTelca = new Map<string, number>();
  for (const r of monthTelca) {
    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    const matchedZ = findSupervisedTechnician(String(r['TECNICO ZONA'] || '')) || findSupervisedTechnician(eq?.tecnicoZona || '');
    const z = normalizeCanonicalZonaLocal(matchedZ?.zonaLocal || eq?.zonaLocal || r['ZONA LOCAL']);
    if (zonaLocalFilter !== 'ALL' && z !== zonaLocalFilter) continue;
    if (tecnicoFilter !== 'ALL' && matchedZ?.nombre !== tecnicoFilter) continue;
    const ped = String(r.PEDIDO || r.Pedido || r.id || '').trim();
    if (ped && seenTelca.has(ped)) continue;
    if (ped) seenTelca.add(ped);
    const fab = eq?.fabricante || resolveEquipmentTaxonomy('', String(r.MODELO || 'SNBC')).fabricante;
    fabTelca.set(fab, (fabTelca.get(fab) || 0) + 1);
  }

  const allFabs = new Set<string>([...fabBaseAcc.keys(), ...fabSc.keys()]);
  const items: FabricanteCallRate[] = Array.from(allFabs)
    .map((fabricante) => {
      const base = Math.round((fabBaseAcc.get(fabricante) || 0) / snapDivisor);
      const fallas = fabSc.get(fabricante) || 0;
      if (base <= 0 && fallas <= 0) return null;
      const denomBase = Math.max(1, base);
      return {
        fabricante, base, fallas,
        callRate: base > 0 ? Number((fallas / (denomBase * activeMonthsCount)).toFixed(3)) : 0,
        telca: fabTelca.get(fabricante) || 0,
        tipo: FAB_TYPE_LABEL[fabricante] || 'Parque Supervisado',
      };
    })
    .filter((x): x is FabricanteCallRate => x !== null)
    .sort((a, b) => b.base - a.base || b.fallas - a.fallas);

  return { zonasOptions, tecnicosOptions, items };
}
