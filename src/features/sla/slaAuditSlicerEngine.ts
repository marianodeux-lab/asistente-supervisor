import { useEffect, useMemo, useState } from 'react';
import { matchesSlaClosureMode, SlaClosureFilterMode } from '../../core/reportRules';
import { findSupervisedTechnician } from '../../core/supervisedTechnicians';
import { LIVE_DATASETS_CHANGED_EVENT } from '../../services/browserDatasetStore';
import { ReportSyncService } from '../../services/reportSyncService';
import {
  AnalisisRow,
  SlaCausalidadAuditItem,
  SlaCausalidadCategoria,
  SlaCausalidadesDataset,
  SlaCausalidadesResumen,
} from '../../types';
import { MONTH_NAMES_ES } from '../report-repository/baseInstaladaMonthParser';
import { combineSlaSummaries, SlaTsTrMetricSummary } from './slaMetricsEngine';
import {
  computeSummaryFromAnalisisRows,
  filterAnalisisRowsToSupervised,
  filterCausalidadesToSupervised,
} from './slaRowHelpers';

export interface SlaAuditGlobalSlicers {
  mes: string;
  semana: string;
  zonaLocal: string;
  tecnicoZona: string;
  closureMode: SlaClosureFilterMode;
}

export const DEFAULT_SLA_AUDIT_SLICERS: SlaAuditGlobalSlicers = {
  mes: 'ALL', semana: 'ALL', zonaLocal: 'ALL', tecnicoZona: 'ALL', closureMode: 'TODOS_SLA',
};

function normCleanPed(raw: unknown): string {
  return String(raw ?? '').trim().replace(/^#/, '').replace(/-\d+$/, '').split('-')[0].trim();
}

export function normalizeCanonicalZonaLocal(rawZona: unknown): string {
  const s = String(rawZona ?? '').trim();
  if (!s) return '';
  const key = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^zona\s+/, '').trim();
  if (key.includes('suroeste') || key.includes('centro-oeste') || key.includes('centro oeste')) return 'Suroeste';
  if (key === 'atlantica') return 'Atlántica';
  if (key === 'centro') return 'Centro';
  if (key === 'oeste') return 'Oeste';
  if (key === 'la pampa') return 'La Pampa';
  if (key === 'sur') return 'Sur';
  if (key === 'contratistas') return 'Contratistas';
  return s.replace(/^Zona\s+/i, '').trim();
}

function parseDateMesSemana(rawDate: unknown): { mes: number; semana: number } {
  const m = String(rawDate ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return { mes: 0, semana: 0 };
  const d = new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])));
  const mes = d.getUTCMonth() + 1;
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const semana = Math.max(1, Math.ceil(((d.getTime() - start.getTime()) / 86400000 + start.getUTCDay() + 1) / 7));
  return { mes, semana };
}

function resolveRowMeta(r: AnalisisRow) {
  const matchedZ = findSupervisedTechnician(String(r['TECNICO ZONA'] || r['Tecnico Zona'] || ''));
  const matchedA = findSupervisedTechnician(String(r['TECNICO ASISTIO'] || r['Tecnico Asig'] || ''));
  const tecnicoZona = matchedZ?.nombre || matchedA?.nombre || String(r['TECNICO ZONA'] || r['TECNICO ASISTIO'] || '').trim();
  const zonaLocal = normalizeCanonicalZonaLocal(
    matchedZ?.zonaLocal || matchedA?.zonaLocal || r['ZONA LOCAL'] || r.ZONA
  );
  const parsed = parseDateMesSemana(r['FECHA FIN'] || r['MARCA FIN'] || r['MARCA ALTA']);
  const mes = Number(r.Mes) || parsed.mes;
  const semana = Number(r.Semana) || parsed.semana;
  const codCierre = String(r['CODIGO CIERRE'] || (r as any)['Cod Cierre'] || '').trim().toUpperCase();
  return { tecnicoZona, zonaLocal, mes, semana, codCierre };
}

export function recomputeCausalResumen(
  items: SlaCausalidadAuditItem[],
  baseFechaCorte: string,
  slaOficial: SlaCausalidadesResumen['slaOficial']
): SlaCausalidadesResumen {
  const catCounts: Record<SlaCausalidadCategoria, { count: number; horas: number; pct: number }> = {
    CAT_A_STOCK_CENTRAL: { count: 0, horas: 0, pct: 0 }, CAT_B_REPOSICION_SF: { count: 0, horas: 0, pct: 0 },
    CAT_C_DESVIO_OPERATIVO: { count: 0, horas: 0, pct: 0 }, CAT_D_COT_INCORRECTO: { count: 0, horas: 0, pct: 0 },
    CAT_E_CLIENTE_TERCEROS: { count: 0, horas: 0, pct: 0 }, CAT_F_SIN_REPUESTO_INFO: { count: 0, horas: 0, pct: 0 },
  };
  let totalHoras = 0, conRep = 0, incCot = 0, culpoTec = 0, invRep = 0;
  const pnMap = new Map<string, { pn: string; desc: string; pedidosCount: number; horasPerdidas: number; esSf: boolean; tecnicos: Set<string> }>();
  const tecMap = new Map<string, { tecnico: string; zona: string; vencidosCount: number; horasPerdidas: number; porCatA_B: number; porCatC: number }>();
  const entMap = new Map<string, { entidad: string; vencidosCount: number; horasPerdidas: number }>();
  const locMap = new Map<string, { localidad: string; vencidosCount: number; horasPerdidas: number }>();

  for (const i of items) {
    const hs = Number(i.horasExcedidas || 0);
    totalHoras += hs;
    catCounts[i.categoria].count += 1;
    catCounts[i.categoria].horas += hs;
    if (i.tieneRepuestoBuzon) conRep += 1;
    if (i.esInconsistenciaCot) incCot += 1;
    if (i.consistenciaCot === 'INCONSISTENTE_CULPO_AL_TECNICO') culpoTec += 1;
    if (i.consistenciaCot === 'INCONSISTENTE_REPUESTO_FICTICIO') invRep += 1;

    if (i.pnInstalado) {
      const pe = pnMap.get(i.pnInstalado) || { pn: i.pnInstalado, desc: i.descInstalado || '', pedidosCount: 0, horasPerdidas: 0, esSf: i.esStockFijo, tecnicos: new Set<string>() };
      pe.pedidosCount += 1; pe.horasPerdidas += hs; if (i.tecnicoAsig) pe.tecnicos.add(i.tecnicoAsig);
      pnMap.set(i.pnInstalado, pe);
    }
    const tec = i.tecnicoAsig || i.tecnicoZona || 'Técnico';
    const te = tecMap.get(tec) || { tecnico: tec, zona: i.zonaLocal || i.zona, vencidosCount: 0, horasPerdidas: 0, porCatA_B: 0, porCatC: 0 };
    te.vencidosCount += 1; te.horasPerdidas += hs;
    if (i.categoriaCodigo === 'A' || i.categoriaCodigo === 'B') te.porCatA_B += 1;
    if (i.categoriaCodigo === 'C') te.porCatC += 1;
    tecMap.set(tec, te);

    const ent = i.entidad || i.cliente || 'Otras';
    const ee = entMap.get(ent) || { entidad: ent, vencidosCount: 0, horasPerdidas: 0 };
    ee.vencidosCount += 1; ee.horasPerdidas += hs; entMap.set(ent, ee);

    const loc = i.localidad || 'General';
    const le = locMap.get(loc) || { localidad: loc, vencidosCount: 0, horasPerdidas: 0 };
    le.vencidosCount += 1; le.horasPerdidas += hs; locMap.set(loc, le);
  }

  const denom = items.length || 1;
  (Object.keys(catCounts) as SlaCausalidadCategoria[]).forEach((k) => {
    catCounts[k].pct = items.length > 0 ? Number(((catCounts[k].count / denom) * 100).toFixed(1)) : 0;
    catCounts[k].horas = Number(catCounts[k].horas.toFixed(1));
  });

  const logCount = catCounts.CAT_A_STOCK_CENTRAL.count + catCounts.CAT_B_REPOSICION_SF.count;
  return {
    fechaCorte: baseFechaCorte,
    totalVencidos: items.length,
    totalVencidosTr: slaOficial?.consolidado?.trVencidos,
    totalHorasSlaPerdidas: Number(totalHoras.toFixed(1)),
    promedioHorasPorVencido: items.length > 0 ? Number((totalHoras / denom).toFixed(1)) : 0,
    pedidosConRepuestoEnBuzon: conRep,
    porcentajeConRepuesto: items.length > 0 ? Number(((conRep / denom) * 100).toFixed(1)) : 0,
    slaOficial,
    porCategoria: {
      catA_stockCentral: catCounts.CAT_A_STOCK_CENTRAL, catB_reposicionSf: catCounts.CAT_B_REPOSICION_SF,
      catC_desvioOperativo: catCounts.CAT_C_DESVIO_OPERATIVO, catD_cotIncorrecto: catCounts.CAT_D_COT_INCORRECTO,
      catE_clienteTerceros: catCounts.CAT_E_CLIENTE_TERCEROS, catF_sinRepuestoInfo: catCounts.CAT_F_SIN_REPUESTO_INFO,
    },
    responsabilidad: {
      logisticaCentralHoras: Number((catCounts.CAT_A_STOCK_CENTRAL.horas + catCounts.CAT_B_REPOSICION_SF.horas).toFixed(1)),
      logisticaCentralCount: logCount,
      logisticaCentralPct: items.length > 0 ? Number(((logCount / denom) * 100).toFixed(1)) : 0,
      desvioTecnicoHoras: catCounts.CAT_C_DESVIO_OPERATIVO.horas,
      desvioTecnicoCount: catCounts.CAT_C_DESVIO_OPERATIVO.count,
      desvioTecnicoPct: catCounts.CAT_C_DESVIO_OPERATIVO.pct,
      cotInconsistenciasCount: incCot,
      cotInconsistenciasPct: items.length > 0 ? Number(((incCot / denom) * 100).toFixed(1)) : 0,
      cotCulpoTecnicoInjustamente: culpoTec, cotInventoRepuesto: invRep,
      clienteTercerosCount: catCounts.CAT_E_CLIENTE_TERCEROS.count,
    },
    topPnsCriticos: Array.from(pnMap.values()).sort((a, b) => b.pedidosCount - a.pedidosCount).slice(0, 15).map((p) => ({ pn: p.pn, desc: p.desc, pedidosCount: p.pedidosCount, horasPerdidas: Number(p.horasPerdidas.toFixed(1)), esSf: p.esSf, tecnicosAfectados: Array.from(p.tecnicos) })),
    topTecnicosAfectados: Array.from(tecMap.values()).sort((a, b) => b.vencidosCount - a.vencidosCount).slice(0, 20).map((t) => ({ ...t, horasPerdidas: Number(t.horasPerdidas.toFixed(1)) })),
    topEntidades: Array.from(entMap.values()).sort((a, b) => b.vencidosCount - a.vencidosCount).slice(0, 10).map((e) => ({ ...e, horasPerdidas: Number(e.horasPerdidas.toFixed(1)) })),
    topLocalidades: Array.from(locMap.values()).sort((a, b) => b.vencidosCount - a.vencidosCount).slice(0, 10).map((l) => ({ ...l, horasPerdidas: Number(l.horasPerdidas.toFixed(1)) })),
    inconsistenciasCotList: items.filter((i) => i.esInconsistenciaCot).slice(0, 50).map((i) => ({ pedido: i.pedido, tecnico: i.tecnicoAsig, cliente: i.cliente, motivoCot: i.motivoCot, categoria: i.categoriaTitulo, causaReal: i.causaRaizEstimada, tiempoExcedido: i.tiempoSlaExcedidoStr, detalleConsistencia: i.detalleConsistencia })),
  };
}

export function useSlaAuditDynamicEngine(activeDataset: SlaCausalidadesDataset, slicers: SlaAuditGlobalSlicers) {
  const [baseSlaRows, setBaseSlaRows] = useState<AnalisisRow[]>([]);

  useEffect(() => {
    let mounted = true;
    const loadSla = async () => {
      const live = await ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_sla_activo');
      const raw = live.data?.payload?.length
        ? live.data.payload
        : (((await import('../../data/analisisSlaData.json')).default as unknown as AnalisisRow[]) || []);
      if (mounted) setBaseSlaRows(filterAnalisisRowsToSupervised(raw, 'SLA', 'TODOS_SLA'));
    };
    loadSla();
    const onChanged = (ev: Event) => {
      const id = (ev as CustomEvent)?.detail?.datasetId;
      if (!id || id === 'analisis_sla_activo') loadSla();
    };
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, onChanged);
    return () => { mounted = false; window.removeEventListener(LIVE_DATASETS_CHANGED_EVENT, onChanged); };
  }, []);

  return useMemo(() => {
    const rowIndex = new Map<string, ReturnType<typeof resolveRowMeta>>();
    const monthsSet = new Set<number>();
    const weeksSet = new Set<number>();
    const zonasSet = new Set<string>();
    const tecnicosSet = new Set<string>();

    for (const r of baseSlaRows) {
      const meta = resolveRowMeta(r);
      rowIndex.set(normCleanPed(r.PEDIDO || r.Pedido), meta);
      if (meta.mes >= 1 && meta.mes <= 12) monthsSet.add(meta.mes);
      if (slicers.mes === 'ALL' || String(meta.mes) === slicers.mes) {
        if (meta.semana >= 1) weeksSet.add(meta.semana);
      }
      if (meta.zonaLocal) zonasSet.add(meta.zonaLocal);
      if (slicers.zonaLocal === 'ALL' || meta.zonaLocal === slicers.zonaLocal) {
        if (meta.tecnicoZona) tecnicosSet.add(meta.tecnicoZona);
      }
    }

    const hasGlobalFilter =
      slicers.mes !== 'ALL' || slicers.semana !== 'ALL' || slicers.zonaLocal !== 'ALL' ||
      slicers.tecnicoZona !== 'ALL' || slicers.closureMode !== 'TODOS_SLA';

    const filteredSlaRows = baseSlaRows.filter((r) => {
      const meta = resolveRowMeta(r);
      if (!matchesSlaClosureMode(meta.codCierre, slicers.closureMode)) return false;
      if (slicers.mes !== 'ALL' && String(meta.mes) !== slicers.mes) return false;
      if (slicers.semana !== 'ALL' && String(meta.semana) !== slicers.semana) return false;
      if (slicers.zonaLocal !== 'ALL' && meta.zonaLocal !== slicers.zonaLocal) return false;
      if (slicers.tecnicoZona !== 'ALL' && meta.tecnicoZona !== slicers.tecnicoZona) return false;
      return true;
    });

    const enrichedAuditItems = filterCausalidadesToSupervised(activeDataset.items, 'TODOS_SLA').filter((it) => {
      const fromRow = rowIndex.get(normCleanPed(it.pedido));
      const cod = it.codCierre || fromRow?.codCierre || 'COMPL';
      if (!matchesSlaClosureMode(cod, slicers.closureMode)) return false;
      const parsed = parseDateMesSemana(it.fechaFin || it.fechaAlta);
      const mes = it.mes || fromRow?.mes || parsed.mes;
      const semana = it.semana || fromRow?.semana || parsed.semana;
      const matchedZ = findSupervisedTechnician(it.tecnicoZona) || findSupervisedTechnician(it.tecnicoAsig);
      const zonaLocal = fromRow?.zonaLocal || normalizeCanonicalZonaLocal(matchedZ?.zonaLocal || it.zonaLocal);
      const tecnicoZona = fromRow?.tecnicoZona || matchedZ?.nombre || it.tecnicoZona;

      if (slicers.mes !== 'ALL' && String(mes) !== slicers.mes) return false;
      if (slicers.semana !== 'ALL' && String(semana) !== slicers.semana) return false;
      if (slicers.zonaLocal !== 'ALL' && zonaLocal !== slicers.zonaLocal) return false;
      if (slicers.tecnicoZona !== 'ALL' && tecnicoZona !== slicers.tecnicoZona) return false;
      return true;
    });

    const patRows = filteredSlaRows.filter((r) => String(r.REGION || 'PATAGONIA').toUpperCase() !== 'SUROESTE');
    const surRows = filteredSlaRows.filter((r) => String(r.REGION || '').toUpperCase() === 'SUROESTE');
    const patSum: SlaTsTrMetricSummary | undefined = baseSlaRows.length > 0 ? computeSummaryFromAnalisisRows(patRows) : activeDataset.resumen.slaOficial?.patagonia;
    const surSum: SlaTsTrMetricSummary | undefined = baseSlaRows.length > 0 ? computeSummaryFromAnalisisRows(surRows) : activeDataset.resumen.slaOficial?.suroeste;
    const consSum = combineSlaSummaries(patSum, surSum);
    const filteredSummary = hasGlobalFilter && baseSlaRows.length > 0 ? computeSummaryFromAnalisisRows(filteredSlaRows) : null;

    const labelParts: string[] = [];
    if (slicers.closureMode === 'SOLO_COMPL') labelParts.push('Sólo COMPL');
    if (slicers.mes !== 'ALL') labelParts.push(MONTH_NAMES_ES[Number(slicers.mes)] || `Mes ${slicers.mes}`);
    if (slicers.semana !== 'ALL') labelParts.push(`Sem. ${slicers.semana}`);
    if (slicers.zonaLocal !== 'ALL') labelParts.push(slicers.zonaLocal);
    if (slicers.tecnicoZona !== 'ALL') labelParts.push(slicers.tecnicoZona);

    const dynamicOficial = { patagonia: patSum, suroeste: surSum, consolidado: consSum };
    const dynamicResumen = recomputeCausalResumen(enrichedAuditItems, activeDataset.resumen.fechaCorte, dynamicOficial);

    return {
      slicerOptions: {
        months: Array.from(monthsSet).sort((a, b) => a - b).map((m) => ({ value: String(m), label: MONTH_NAMES_ES[m] || `Mes ${m}` })),
        weeks: Array.from(weeksSet).sort((a, b) => a - b).map((w) => ({ value: String(w), label: `Semana ${w}` })),
        zonasLocales: Array.from(zonasSet).sort((a, b) => a.localeCompare(b, 'es')),
        tecnicosZona: Array.from(tecnicosSet).sort((a, b) => a.localeCompare(b, 'es')),
      },
      hasGlobalFilter,
      filteredLabel: labelParts.join(' • '),
      filteredSummary,
      dynamicOficial,
      dynamicResumen,
      filteredSlaRows,
      globallyFilteredItems: enrichedAuditItems,
    };
  }, [baseSlaRows, activeDataset, slicers]);
}
