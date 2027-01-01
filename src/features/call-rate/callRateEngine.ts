import { resolveEquipmentTaxonomy } from '../../core/fuenteDeVerdad';
import { countsForRecurrence, countsForSla, isMtmConcept } from '../../core/orderClassification';
import { findSupervisedTechnician } from '../../core/supervisedTechnicians';
import { AnalisisRow, FabricanteCallRate, PlantaCallRate } from '../../types';
import {
  CompactBaseEquipoRow,
  MONTH_NAMES_ES,
  MonthlyBaseCatalog,
  resolvePlantaCabecera,
} from '../report-repository/baseInstaladaMonthParser';
import { parseSlaComplianceFlag } from '../sla/slaMetricsEngine';
import {
  buildLunoLookup,
  extractRowMonthNum,
  FAB_TYPE_LABEL,
  lookupEquipoByLuno,
  pickClosestSnapshot,
} from './callRateLookupUtils';

export { extractRowMonthNum, lookupEquipoByLuno } from './callRateLookupUtils';
export {
  computeFabricanteCallRateByScope,
  computePlantaCallRateByNegocio,
  type PlantaNegocioFilter,
} from './callRateSectionSlicers';

export interface MonthOptionItem {
  value: string;
  mesNum: number;
  label: string;
  hasBaseSnapshot: boolean;
}

export interface ComputedCallRateView {
  availableMonths: MonthOptionItem[];
  periodLabel: string;
  baseSourceLabel: string;
  activeMonthsCount: number;
  kpis: {
    totalBase: number;
    baseAtm: number;
    baseCtd: number;
    baseCrp: number;
    serviceCalls: number;
    avgMonthlySc: number;
    telcaCount: number;
    callRatePromedio: number;
    slaGlobalPct: number | null;
  };
  resumenPorPlanta: PlantaCallRate[];
  porFabricante: FabricanteCallRate[];
  activeEquipos: CompactBaseEquipoRow[];
  lunoLookup: Map<string, CompactBaseEquipoRow>;
}

export function computeMonthlyCallRateAnalytics(params: {
  selectedMonth: string;
  monthlyCatalog: MonthlyBaseCatalog;
  suspendidosRows: AnalisisRow[];
  telcaRows: AnalisisRow[];
  slaRows: AnalisisRow[];
}): ComputedCallRateView {
  const { selectedMonth, monthlyCatalog, suspendidosRows, telcaRows, slaRows } = params;

  const monthsSet = new Set<number>();
  Object.keys(monthlyCatalog).forEach((k) => {
    const n = Number(k);
    if (n >= 1 && n <= 12) monthsSet.add(n);
  });
  [suspendidosRows, telcaRows, slaRows].forEach((arr) =>
    arr.forEach((r) => {
      const m = extractRowMonthNum(r);
      if (m >= 1 && m <= 12) monthsSet.add(m);
    })
  );

  const availableMonths: MonthOptionItem[] = Array.from(monthsSet)
    .sort((a, b) => a - b)
    .map((m) => ({
      value: String(m),
      mesNum: m,
      label: MONTH_NAMES_ES[m] || `Mes ${m}`,
      hasBaseSnapshot: Boolean(monthlyCatalog[String(m)]),
    }));

  const isAll = selectedMonth === 'ALL';
  const targetMesNum = isAll ? 0 : Number(selectedMonth);
  const catalogSnapshots = Object.values(monthlyCatalog).sort((a, b) => a.mesNum - b.mesNum);
  const latestSnap = catalogSnapshots[catalogSnapshots.length - 1] || null;
  const chosenSnap = isAll ? latestSnap : pickClosestSnapshot(monthlyCatalog, targetMesNum);
  const activeEquipos = chosenSnap?.equipos || [];

  const allEquiposForLookup: CompactBaseEquipoRow[] = [...activeEquipos];
  if (isAll) {
    for (let i = catalogSnapshots.length - 2; i >= 0; i--) {
      allEquiposForLookup.push(...catalogSnapshots[i].equipos);
    }
  }
  const lunoLookup = buildLunoLookup(allEquiposForLookup);

  const filterByMonth = (rows: AnalisisRow[]) =>
    isAll ? rows : rows.filter((r) => extractRowMonthNum(r) === targetMesNum);

  const monthSusp = filterByMonth(suspendidosRows);
  const monthTelca = filterByMonth(telcaRows);
  const monthSla = filterByMonth(slaRows);

  const scMonthsActive = new Set<number>();
  const seenScOrderMonth = new Set<string>();
  const plantaSc = new Map<string, number>();
  const fabSc = new Map<string, number>();

  for (const r of monthSusp) {
    const concepto = r['CONCEPTO LLAMADA'] || (r as any).Tipo || '';
    const cliente = r.CLIENTE || r.Cliente || '';
    if (isMtmConcept(concepto)) continue;
    if (!countsForRecurrence({ cliente, concepto, creadoPor: (r as any)['CREADO POR'], detalle: r['DETALLE FALLA'] })) continue;

    const m = extractRowMonthNum(r);
    const ped = String(r.PEDIDO || r.Pedido || '').trim();
    const dedupKey = `${m}::${ped || r.id || Math.random()}`;
    if (seenScOrderMonth.has(dedupKey)) continue;
    seenScOrderMonth.add(dedupKey);
    if (m >= 1 && m <= 12) scMonthsActive.add(m);

    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    const matchedTech = findSupervisedTechnician(String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || ''));
    const planta = eq?.plantaCabecera || resolvePlantaCabecera(String(r.ZONA || matchedTech?.zonaTecnica || ''), String(r.LOCALIDAD || ''));
    const fab = eq?.fabricante || resolveEquipmentTaxonomy('', String(r.MODELO || r.MPCR || '')).fabricante;
    plantaSc.set(planta, (plantaSc.get(planta) || 0) + 1);
    fabSc.set(fab, (fabSc.get(fab) || 0) + 1);
  }

  const seenTelca = new Set<string>();
  const plantaTelca = new Map<string, number>();
  const fabTelca = new Map<string, number>();
  for (const r of monthTelca) {
    const ped = String(r.PEDIDO || r.Pedido || r.id || '').trim();
    if (ped && seenTelca.has(ped)) continue;
    if (ped) seenTelca.add(ped);
    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    const matchedTech = findSupervisedTechnician(String(r['TECNICO ZONA'] || ''));
    const planta = eq?.plantaCabecera || resolvePlantaCabecera(String(r.ZONA || matchedTech?.zonaTecnica || ''), String(r.LOCALIDAD || ''));
    const fab = eq?.fabricante || resolveEquipmentTaxonomy('', String(r.MODELO || 'SNBC')).fabricante;
    plantaTelca.set(planta, (plantaTelca.get(planta) || 0) + 1);
    fabTelca.set(fab, (fabTelca.get(fab) || 0) + 1);
  }

  const plantaSlaStats = new Map<string, { total: number; ok: number }>();
  let globalSlaTotal = 0, globalSlaOk = 0;
  for (const r of monthSla) {
    const concepto = r['CONCEPTO LLAMADA'] || (r as any).Tipo || '';
    if (!countsForSla({ cliente: r.CLIENTE || r.Cliente, concepto, creadoPor: (r as any)['CREADO POR'] })) continue;
    const flag = parseSlaComplianceFlag((r as any)['Cumplio SLA TS'] ?? r['CUMPLIO SLA']);
    if (flag === null) continue;
    const eq = lookupEquipoByLuno(lunoLookup, r.ATM || r['ATM ID']);
    const matchedTech = findSupervisedTechnician(String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || ''));
    const planta = eq?.plantaCabecera || resolvePlantaCabecera(String(r.ZONA || matchedTech?.zonaTecnica || ''), String(r.LOCALIDAD || ''));
    const cur = plantaSlaStats.get(planta) || { total: 0, ok: 0 };
    cur.total += 1;
    if (flag === 1) cur.ok += 1;
    plantaSlaStats.set(planta, cur);
    globalSlaTotal += 1;
    if (flag === 1) globalSlaOk += 1;
  }

  const snapsForBase = isAll && catalogSnapshots.length > 0 ? catalogSnapshots : chosenSnap ? [chosenSnap] : [];
  const snapDivisor = Math.max(1, snapsForBase.length);
  const activeMonthsCount = isAll ? Math.max(1, scMonthsActive.size || snapsForBase.length) : 1;

  const plantaBaseAcc = new Map<string, { atm: number; ctd: number; total: number }>();
  const fabBaseAcc = new Map<string, number>();
  let sumTotalBase = 0, sumAtm = 0, sumCtd = 0, sumCrp = 0;

  for (const snap of snapsForBase) {
    sumTotalBase += snap.totalEquipos; sumAtm += snap.baseAtm; sumCtd += snap.baseCtd; sumCrp += snap.baseCrp;
    for (const eq of snap.equipos) {
      const p = plantaBaseAcc.get(eq.plantaCabecera) || { atm: 0, ctd: 0, total: 0 };
      p.total += 1;
      if (eq.negocio === 'Cash Today') p.ctd += 1; else p.atm += 1;
      plantaBaseAcc.set(eq.plantaCabecera, p);
      fabBaseAcc.set(eq.fabricante, (fabBaseAcc.get(eq.fabricante) || 0) + 1);
    }
  }

  const totalBase = Math.round(sumTotalBase / snapDivisor);
  const totalSc = seenScOrderMonth.size;

  const resumenPorPlanta: PlantaCallRate[] = Array.from(plantaBaseAcc.entries())
    .map(([planta, b]) => {
      const avgBase = Math.max(1, Math.round(b.total / snapDivisor));
      const sc = plantaSc.get(planta) || 0;
      const sla = plantaSlaStats.get(planta);
      return {
        planta, baseAtm: Math.round(b.atm / snapDivisor), baseCtd: Math.round(b.ctd / snapDivisor),
        totalBase: avgBase, serviceCalls: sc, vencidos: sla ? sla.total - sla.ok : 0,
        callRate: Number((sc / (avgBase * activeMonthsCount)).toFixed(3)),
        slaCumplimiento: sla && sla.total > 0 ? Number(((sla.ok / sla.total) * 100).toFixed(1)) : 100,
        telca: plantaTelca.get(planta) || 0,
      };
    })
    .sort((a, b) => b.totalBase - a.totalBase);

  const porFabricante: FabricanteCallRate[] = Array.from(fabBaseAcc.entries())
    .map(([fabricante, rawCount]) => {
      const base = Math.max(1, Math.round(rawCount / snapDivisor));
      const fallas = fabSc.get(fabricante) || 0;
      return {
        fabricante, base, fallas,
        callRate: Number((fallas / (base * activeMonthsCount)).toFixed(3)),
        telca: fabTelca.get(fabricante) || 0,
        tipo: FAB_TYPE_LABEL[fabricante] || 'Parque Supervisado',
      };
    })
    .sort((a, b) => b.base - a.base);

  return {
    availableMonths,
    periodLabel: isAll ? `Todos (${activeMonthsCount} meses activos)` : MONTH_NAMES_ES[targetMesNum] || `Mes ${selectedMonth}`,
    baseSourceLabel: isAll
      ? `Promedio mensual (${catalogSnapshots.length} cortes)`
      : chosenSnap
      ? chosenSnap.mesNum === targetMesNum ? `Corte ${chosenSnap.mesNombre}` : `Ref. ${chosenSnap.mesNombre}`
      : 'Parque supervisado',
    activeMonthsCount,
    kpis: {
      totalBase, baseAtm: Math.round(sumAtm / snapDivisor), baseCtd: Math.round(sumCtd / snapDivisor),
      baseCrp: Math.round(sumCrp / snapDivisor), serviceCalls: totalSc,
      avgMonthlySc: Math.round(totalSc / activeMonthsCount), telcaCount: seenTelca.size,
      callRatePromedio: totalBase > 0 ? Number((totalSc / (totalBase * activeMonthsCount)).toFixed(3)) : 0,
      slaGlobalPct: globalSlaTotal > 0 ? Number(((globalSlaOk / globalSlaTotal) * 100).toFixed(1)) : null,
    },
    resumenPorPlanta, porFabricante, activeEquipos, lunoLookup,
  };
}
