import * as XLSX from 'xlsx';
import { countsForSla } from '../../core/orderClassification';
import { isSlaValidClosure, isSuroesteZone } from '../../core/reportRules';
import { findSupervisedTechnician, isUnassignedTechLabel } from '../../core/supervisedTechnicians';
import { ReportSyncService } from '../../services/reportSyncService';
import { AnalisisRow } from '../../types';
import { formatExcelDate } from '../../utils/formatters';
import { buildCausalDataset, loadCausalCrossSources } from './causalDatasetBuilder';
import { LIVE_SLA_UPDATED_EVENT } from './liveSlaStore';
import {
  combineSlaSummaries,
  computeSlaTsTrSummary,
  parseSlaComplianceFlag,
  parseTiempoSlaExcedido,
  SlaTsTrMetricSummary,
} from './slaMetricsEngine';
import { computeSummaryFromAnalisisRows, filterAnalisisRowsToSupervised } from './slaRowHelpers';

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES: Record<number, string> = {
  1: 'Enero', 2: 'Febrero', 3: 'Marzo', 4: 'Abril', 5: 'Mayo', 6: 'Junio',
  7: 'Julio', 8: 'Agosto', 9: 'Septiembre', 10: 'Octubre', 11: 'Noviembre', 12: 'Diciembre',
};

function cleanOrderId(raw: unknown): string {
  return String(raw ?? '').trim().replace(/^#/, '').replace(/-\d+$/, '').split('-')[0].trim();
}

function inferNegocio(tipo: string, mod: string, marca: string): string {
  const u = `${tipo} ${mod} ${marca}`.toUpperCase();
  if (/SMART\s*BOX|GUNNEBO|CIMA|CTI|CTE|SDM|GLORY|P500|P1000|P1001|KISAN|INLANE/.test(u)) return 'Cash Today';
  if (u.includes('CRP')) return 'CRP';
  return tipo || 'ATM';
}

function parseCalendarInfo(rawVal: unknown) {
  const fechaStr = formatExcelDate(rawVal as any) || '';
  const m = fechaStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const d = m ? new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) : new Date();
  const dayIdx = d.getUTCDay();
  const mesNum = d.getUTCMonth() + 1;
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const semana = Math.max(1, Math.ceil(((d.getTime() - start.getTime()) / 86400000 + start.getUTCDay() + 1) / 7));
  return {
    fechaStr,
    dia: DIAS_SEMANA[dayIdx],
    semana,
    mesNum,
    mesNombre: MESES[mesNum] || 'Mes',
    finDeSemana: dayIdx === 0 || dayIdx === 6 ? 'Sí' : 'No',
  };
}

export async function processSlaWorkbookFullInBrowser(params: {
  slotId: 'sla_patagonia' | 'sla_suroeste';
  wb: XLSX.WorkBook;
  dataStartIdx: number;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ summary: SlaTsTrMetricSummary; savedToCloud: boolean; causalVencidosCount: number }> {
  const { slotId, wb, dataStartIdx, authorName, fileName, sizeKb } = params;
  const isSuroeste = slotId === 'sla_suroeste';
  const regionKey = isSuroeste ? 'SUROESTE' : 'PATAGONIA';
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawObjs: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, {
    range: Math.max(0, dataStartIdx - 1),
    defval: '',
  });

  const sources = await loadCausalCrossSources();
  const officialInputs: Array<{ cumplioTs: 0 | 1 | null; cumplioTr: 0 | 1 | null; exceededMinutes: number }> = [];
  const supervisedRows: AnalisisRow[] = [];

  for (const r of rawObjs) {
    const ped = String(r['Pedido'] || r['PEDIDO'] || '').trim();
    if (!ped || ped.toLowerCase().includes('total')) continue;
    const rawZona = String(r['Zona'] || r['ZONA'] || '').trim();
    if (isSuroeste && !isSuroesteZone(rawZona)) continue;

    // 1. Excluir TELCA/TELCA2 y cualquier cierre fuera de ['CEF','CEFIC','COMPL']
    const codCierre = String(r['Cod Cierre'] || r['CODIGOCIERRE'] || '').trim().toUpperCase();
    if (!isSlaValidClosure(codCierre)) continue;

    // 2. Excluir relevamientos y órdenes internas que no computan SLA
    if (!countsForSla({ cliente: r['Cliente'], concepto: r['Tipo'], creadoPor: r['Creado Por'] ?? r['CREADOPOR'] })) {
      continue;
    }

    // 3. Exigir estrictamente técnico supervisado
    const rawTecA = String(r['Tecnico Asig'] || '').trim();
    const rawTecZ = String(r['Tecnico Zona'] || '').trim();
    const matched = !isUnassignedTechLabel(rawTecA)
      ? findSupervisedTechnician(rawTecA)
      : findSupervisedTechnician(rawTecZ);
    if (!matched) continue;

    const tsFlag = parseSlaComplianceFlag(r['Cumplio SLA TS']);
    const trFlag = parseSlaComplianceFlag(r['Cumplio SLA TR']);
    if (tsFlag === null && trFlag === null) continue;
    const tsVal = tsFlag ?? 1;
    const trVal = trFlag ?? tsVal;
    const rawExc =
      r['Tiempo SLA Exededido'] !== undefined && r['Tiempo SLA Exededido'] !== ''
        ? r['Tiempo SLA Exededido']
        : r['Tiempo SLA Excedido'];
    const exc = parseTiempoSlaExcedido(rawExc);

    officialInputs.push({ cumplioTs: tsVal, cumplioTr: trVal, exceededMinutes: exc.exceededMinutes });

    const cal = parseCalendarInfo(r['Fecha Fin'] || r['FECHA FIN'] || r['Fecha Alta']);
    const hasStockFlow = Boolean(r['Stock'] && r['Stock'] !== 0 && r['Stock'] !== '0');
    const hasBuzonPart = (sources.buzonByPed.get(cleanOrderId(ped)) || []).length > 0;
    const usesPart = hasStockFlow || hasBuzonPart;

    supervisedRows.push({
      id: `sla_${ped}`, PEDIDO: ped, REGION: regionKey, CLIENTE: String(r['Cliente'] || '').trim(),
      ATM: String(r['ATM ID'] || r['ATM'] || '').trim(), DIRECCION: String(r['Direccion'] || '').trim(),
      LOCALIDAD: String(r['Localidad'] || '').trim(), PROVINCIA: String(r['Provincia'] || '').trim(),
      ZONA: rawZona, 'ZONA LOCAL': matched.zonaLocal || rawZona, 'TECNICO ASISTIO': matched.nombre || rawTecA,
      'TECNICO ZONA': findSupervisedTechnician(rawTecZ)?.nombre || matched.nombre || rawTecZ,
      'MARCA ALTA': formatExcelDate(r['Fecha Alta']) || cal.fechaStr,
      'MARCA INICIO': formatExcelDate(r['Fecha Arribo'] || r['Fecha Inicio']) || '-',
      'FECHA FIN': cal.fechaStr, 'MARCA FIN': cal.fechaStr,
      'TIEMPO DE ASISTENCIA': String(r['Tiempo Labor'] || '-').trim(),
      'Tiempo SLA Exededido': exc.rawDisplay, 'TIEMPO SLA EXCEDIDO': exc.rawDisplay,
      'MINUTOS SLA EXCEDIDO': Math.round(exc.exceededMinutes), 'HORAS SLA EXCEDIDAS': exc.exceededHours,
      'DETALLE FALLA': String(r['Falla Informada'] || r['Falla Encontrada'] || 'Service Call').trim(),
      MODELO: String(r['Modelo'] || 'ATM').trim(), MPCR: String(r['Modelo'] || 'ATM').trim(),
      'OBSERVACIONES CONTROL': String(r['Observaciones'] || '-').trim(),
      'CODIGO CIERRE': codCierre,
      'CUMPLIO SLA': tsVal, 'Cumplio SLA TS': tsVal, 'CUMPLIO SLA TR': trVal, 'Cumplio SLA TR': trVal,
      'FALLA RECURRENTE': String(r['Falla Recurrente'] || 'N').trim().toUpperCase() === 'S' ? 'S' : 'N',
      NEGOCIO: inferNegocio(String(r['Tipo Seg'] || ''), String(r['Modelo'] || ''), String(r['Marca'] || '')),
      'CONCEPTO LLAMADA': String(r['Tipo'] || 'SERVICE CALL').trim(),
      'Utiliza Repuesto': usesPart ? 'Sí' : 'No', Stock: hasStockFlow ? String(r['Stock']).trim() : 0,
      MOTIVO_COT: String(r['Motivo Fuera Sla'] || 'Sin motivo informado').trim(),
      MOTIVO_COT_DET: String(r['Motivo Fuera Sla Det'] || '').trim(),
      'Fin de semana': cal.finDeSemana, Semana: cal.semana, Mes: cal.mesNum,
      'Nombre del mes': cal.mesNombre, Día: cal.dia,
    });
  }

  const summary = computeSlaTsTrSummary(officialInputs);
  const prevSlaRes = await ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_sla_activo');
  const baseSlaRows = filterAnalisisRowsToSupervised(
    prevSlaRes.data?.payload ||
      ((await import('../../data/analisisSlaData.json')).default as unknown as AnalisisRow[]),
    'SLA'
  );
  const otherRegionRows = baseSlaRows.filter((row) => (row.REGION || 'PATAGONIA') !== regionKey);
  const otherSummary = otherRegionRows.length > 0 ? computeSummaryFromAnalisisRows(otherRegionRows) : undefined;
  const mergedSlaRows = [...otherRegionRows, ...supervisedRows];

  const nextOficial = {
    patagonia: isSuroeste ? otherSummary : summary,
    suroeste: isSuroeste ? summary : otherSummary,
    consolidado: undefined as SlaTsTrMetricSummary | undefined,
  };
  nextOficial.consolidado = combineSlaSummaries(nextOficial.patagonia, nextOficial.suroeste);

  const causalDataset = buildCausalDataset(mergedSlaRows, nextOficial, sources);

  try {
    localStorage.setItem(
      'stp_live_sla_metrics_v1',
      JSON.stringify({
        updatedAt: new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
        source: 'LIVE_UPLOAD',
        ...nextOficial,
      })
    );
    window.dispatchEvent(new Event(LIVE_SLA_UPDATED_EVENT));
  } catch {
    // Ignore
  }

  const [syncOf, syncRows, syncCausal] = await Promise.all([
    ReportSyncService.upsertReportDataset('sla_oficial_activo', nextOficial, {
      updated_by: authorName, archivos_origen: [fileName], total_registros: summary.total, tamaño_kb: sizeKb,
    }),
    ReportSyncService.upsertReportDataset('analisis_sla_activo', mergedSlaRows, {
      updated_by: authorName, archivos_origen: [fileName], total_registros: mergedSlaRows.length, tamaño_kb: sizeKb,
    }),
    ReportSyncService.upsertReportDataset('sla_causalidades_activo', causalDataset, {
      updated_by: authorName, archivos_origen: [fileName], total_registros: causalDataset.items.length, tamaño_kb: sizeKb,
    }),
  ]);

  return {
    summary,
    savedToCloud: syncOf.savedToCloud && syncRows.savedToCloud && syncCausal.savedToCloud,
    causalVencidosCount: causalDataset.items.length,
  };
}

export async function rebuildLiveCausalidadesIfAvailable(authorName: string): Promise<void> {
  const [slaRes, ofRes] = await Promise.all([
    ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_sla_activo'),
    ReportSyncService.fetchActiveDataset<any>('sla_oficial_activo'),
  ]);
  if (!slaRes.data?.payload) return;
  const cleanRows = filterAnalisisRowsToSupervised(slaRes.data.payload, 'SLA');
  const sources = await loadCausalCrossSources();
  const causal = buildCausalDataset(cleanRows, ofRes.data?.payload || {}, sources);
  await ReportSyncService.upsertReportDataset('sla_causalidades_activo', causal, {
    updated_by: authorName, archivos_origen: ['Recruce automático'], total_registros: causal.items.length,
  });
}
