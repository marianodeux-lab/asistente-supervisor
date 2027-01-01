import * as XLSX from 'xlsx';
import { isMpTimeDeviation, isSuroesteZone } from '../../core/reportRules';
import {
  findSupervisedTechnician,
  isSupervisedTechnician,
  isUnassignedTechLabel,
  normalizeTechName,
} from '../../core/supervisedTechnicians';
import { ReportSyncService } from '../../services/reportSyncService';
import {
  AnalisisRow,
  BaseInstaladaClienteRow,
  MpCerradoAuditRecord,
  SolicitudesStockState,
  SolicitudStockItem,
  StockFijoItem,
  StockRegionalItem,
} from '../../types';
import { formatExcelDate } from '../../utils/formatters';
import { rebuildLiveCausalidadesIfAvailable } from '../sla/browserSlaCausalProcessor';
import { processBaseInstaladaMonthlyWorkbook } from './baseInstaladaMonthParser';
import { invalidateActiveBuzonCache, normalizeOrderId } from './buzonCrossLookup';

function parsePartBase(rawCode: string): { pnBase: string; qr: string } {
  let s = String(rawCode || '').trim();
  if (!s) return { pnBase: '', qr: '-' };
  if (s.endsWith('-')) s = s.slice(0, -1);
  const parts = s.split('-');
  if (parts.length >= 4) return { pnBase: parts.slice(0, -1).join('-'), qr: parts[parts.length - 1] };
  if (parts.length === 3 && (/^[0-9]{4}$/i.test(parts[2]) || /^0GEN$/i.test(parts[2]))) {
    return { pnBase: parts.slice(0, 2).join('-'), qr: parts[2] };
  }
  return { pnBase: s.length > 5 ? s.slice(0, -5).trim() : s, qr: 'QR' };
}

function dateStrToIso(fechaStr: string): string {
  const m = String(fechaStr || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return '';
  const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${yr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

export function buildMpQualityAlert(mins: number, rawModelo: string): MpCerradoAuditRecord['alertaTiempoMp'] {
  if (mins <= 0 || !isMpTimeDeviation(mins, rawModelo)) return null;
  const upper = String(rawModelo || '').toUpperCase();
  if (upper.includes('SNBC') || upper.includes('CTE') || upper.includes('CTI') || upper.includes('DI90S')) {
    return {
      tieneAlerta: true, tipoEquipo: 'CASH_TODAY', tipoEquipoLabel: 'SNBC', umbralMinutos: 40,
      mensaje: `Tiempo MP insuficiente en SNBC (${mins} min vs mínimo requerido 40 min)`,
    };
  }
  if (upper.includes('GLORY') || upper.includes('CIMA') || upper.includes('SDM') || upper.includes('INLANE')) {
    return {
      tieneAlerta: true, tipoEquipo: 'GLORY_CIMA', tipoEquipoLabel: 'Glory/CIMA', umbralMinutos: 60,
      mensaje: `Tiempo MP insuficiente en Glory/CIMA (${mins} min vs mínimo requerido 60 min)`,
    };
  }
  return {
    tieneAlerta: true, tipoEquipo: 'ATM', tipoEquipoLabel: 'ATM', umbralMinutos: 60,
    mensaje: `Tiempo MP insuficiente en ATM (${mins} min vs estándar 60 min)`,
  };
}

export async function processInformeStockSemanalInBrowser(params: {
  wb: XLSX.WorkBook;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ stockRegional: StockRegionalItem[]; solicitudesStock: SolicitudesStockState; savedToCloud: boolean; note: string }> {
  const { wb, authorName, fileName, sizeKb } = params;
  const mlpRes = await ReportSyncService.fetchActiveDataset<Record<string, string>>('master_lp_activo');
  const masterLp = mlpRes.data?.payload || ((await import('../../data/masterLpMap.json')).default as Record<string, string>);

  const stockRegional: StockRegionalItem[] = [];
  if (wb.Sheets['Stock Mar del Plata']) {
    const rawMdp: Record<string, any>[] = XLSX.utils.sheet_to_json(wb.Sheets['Stock Mar del Plata'], { defval: '' });
    rawMdp.forEach((r) => {
      const pn = String(r['PN'] || '').trim().toUpperCase();
      if (!pn || pn.length < 3) return;
      const cantMin = Number(r['CANTMINIMA']) || 0;
      const unidades = Number(r['UNIDADES']) || 0;
      stockRegional.push({
        pn, descripcion: masterLp[pn] || `Repuesto ${pn}`, baseStock: String(r['BASESTOCK'] || 'Stock Mar Del Plata').trim(),
        tipo: String(r['TIPO'] || 'STOCK REGIONAL').trim(), cantMinima: cantMin, unidades, diferencia: Math.max(0, cantMin - unidades),
        estado: unidades === 0 ? 'SIN_STOCK' : unidades < cantMin ? 'BAJO_MINIMO' : 'DISPONIBLE',
        planta: 'Planta Mar del Plata', subzonaAsignada: 'Atlántica',
      });
    });
  }

  const mapSheet = (sheetName: string, defConcepto: string): SolicitudStockItem[] => {
    const ws = wb.Sheets[sheetName];
    if (!ws) return [];
    const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
    const out: SolicitudStockItem[] = [];
    for (const r of raw) {
      const matched = findSupervisedTechnician(String(r['TECNICONOMBRE'] || ''));
      const pn = String(r['PN'] || '').trim().toUpperCase();
      if (!matched || !pn) continue;
      const rawCentral = String(r['CANTSTKCENTRAL'] ?? '').trim();
      const cantCentral = rawCentral !== '' && !Number.isNaN(Number(rawCentral)) ? Number(rawCentral) : null;
      const tieneCentral = cantCentral !== null && cantCentral > 0;
      out.push({
        solicitud: String(r['SOLICITUD'] || '').trim(), pn,
        descripcion: masterLp[pn] || String(r['DESCRIPCION'] || `Repuesto ${pn}`).trim(),
        fecha: formatExcelDate(r['FECHA']), cantidad: Number(r['CANTIDAD']) || 1,
        cantStkCentral: cantCentral, tieneStockCentral: tieneCentral,
        estadoCentral: tieneCentral ? 'DISPONIBLE_CENTRAL' : 'SIN_STOCK_CENTRAL',
        tipoParte: String(r['TIPOPARTE'] || '').trim(), concepto: String(r['CONCEPTOLLAMADA'] || defConcepto).trim(),
        tecnico: matched.nombre || '', tecnicoZona: matched.zonaTecnica, region: matched.region, zonaLocal: matched.zonaLocal,
      });
    }
    return out;
  };

  const sf = mapSheet('Stock fijo', 'STOCK FIJO');
  const cons = mapSheet('Consumibles', 'SOLICITUD DE CONSUMIBLES');
  const herr = mapSheet('Herramientas y Stock regional', 'HERRAMIENTAS');
  const all = [...sf, ...cons, ...herr];

  const solicitudesStock: SolicitudesStockState = {
    fechaCorte: new Date().toLocaleDateString('es-AR'),
    metricas: {
      totalSolicitudes: all.length, totalStockFijo: sf.length, totalConsumibles: cons.length, totalHerramientas: herr.length,
      conStockCentral: all.filter((s) => s.tieneStockCentral).length, sinStockCentral: all.filter((s) => !s.tieneStockCentral).length,
      tecnicosInvolucrados: new Set(all.map((s) => s.tecnico)).size,
    },
    tecnicosAtlanticaHabilitados: [], stockFijo: sf, consumibles: cons, herramientas: herr,
  };

  const [s1, s2] = await Promise.all([
    ReportSyncService.upsertReportDataset('stock_regional_activo', stockRegional, { updated_by: authorName, archivos_origen: [fileName], total_registros: stockRegional.length, tamaño_kb: sizeKb }),
    ReportSyncService.upsertReportDataset('solicitudes_stock_activo', solicitudesStock, { updated_by: authorName, archivos_origen: [fileName], total_registros: all.length, tamaño_kb: sizeKb }),
  ]);
  await rebuildLiveCausalidadesIfAvailable(authorName);
  return { stockRegional, solicitudesStock, savedToCloud: s1.savedToCloud && s2.savedToCloud, note: `${all.length} solicitudes de técnicos a cargo y ${stockRegional.length} ítems en Planta Mar del Plata.` };
}

export async function processBuzonMovimientosInBrowser(params: {
  wb: XLSX.WorkBook;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ count: number; savedToCloud: boolean }> {
  const { wb, authorName, fileName, sizeKb } = params;
  const [mlpRes, sfRes, suspRes] = await Promise.all([
    ReportSyncService.fetchActiveDataset<Record<string, string>>('master_lp_activo'),
    ReportSyncService.fetchActiveDataset<StockFijoItem[]>('stock_fijo_activo'),
    ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_suspendidos_activo'),
  ]);
  const masterLp = mlpRes.data?.payload || ((await import('../../data/masterLpMap.json')).default as Record<string, string>);
  const sfList = sfRes.data?.payload || ((await import('../../data/stockFijoData.json')).default as StockFijoItem[]);
  const sfSet = new Set(sfList.map((s) => `${normalizeTechName(s.tecnico)}|${String(s.pn || '').trim().toUpperCase()}`));
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });

  const items: any[] = [];
  const cleanPedSet = new Set<string>();
  for (const r of raw) {
    const rawPed = String(r['PEDIDO'] || r['Pedido'] || '').trim();
    const cleanPed = normalizeOrderId(rawPed);
    const matched = findSupervisedTechnician(String(r['TECNICO'] || r['Tecnico'] || ''));
    if (!cleanPed || !matched) continue;
    cleanPedSet.add(cleanPed);
    const inst = parsePartBase(String(r['IDUNICOINSTALA'] || ''));
    const ret = parsePartBase(String(r['IDUNICORETIRA'] || ''));
    const instUpper = inst.pnBase.toUpperCase();
    const retUpper = ret.pnBase.toUpperCase();
    const esSf = Boolean(instUpper && sfSet.has(`${normalizeTechName(matched.nombre)}|${instUpper}`));
    items.push({
      pedido: rawPed, cleanPed, fecha: formatExcelDate(r['FECHA']), hora: String(r['HORA'] || ''),
      idInstala: String(r['IDUNICOINSTALA'] || ''), idRetira: String(r['IDUNICORETIRA'] || ''),
      instalaBase: instUpper, instalaDesc: masterLp[instUpper] || '', instalaQr: inst.qr,
      retiraBase: retUpper, retiraDesc: masterLp[retUpper] || '', retiraQr: ret.qr,
      esStockFijo: esSf, origenStock: esSf ? 'Stock Fijo Técnico' : 'Stock Central',
      tecnico: matched.nombre, obs: String(r['OBSPROCESO'] || ''),
    });
  }

  invalidateActiveBuzonCache();
  const sync = await ReportSyncService.upsertReportDataset('buzon_movimientos_activo', items, { updated_by: authorName, archivos_origen: [fileName], total_registros: items.length, tamaño_kb: sizeKb });

  if (suspRes.data?.payload?.length) {
    const enrichedSusp = suspRes.data.payload.map((row) =>
      cleanPedSet.has(normalizeOrderId(row.PEDIDO || row.Pedido)) ? { ...row, 'Utiliza Repuesto': 'Sí' } : row
    );
    await ReportSyncService.upsertReportDataset('analisis_suspendidos_activo', enrichedSusp, {
      updated_by: authorName, archivos_origen: [`Recruce Buzón (${fileName})`], total_registros: enrichedSusp.length,
    });
  }
  await rebuildLiveCausalidadesIfAvailable(authorName);
  return { count: items.length, savedToCloud: sync.savedToCloud };
}

export async function processMasterLpInBrowser(params: { wb: XLSX.WorkBook; authorName: string; fileName: string; sizeKb: number }): Promise<{ count: number; savedToCloud: boolean }> {
  const { wb, authorName, fileName, sizeKb } = params;
  const ws = wb.Sheets['Master LP'] || wb.Sheets[wb.SheetNames[0]];
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const dict: Record<string, string> = {};
  raw.forEach((r) => {
    const pn = String(r['PN'] || '').trim().toUpperCase();
    const desc = String(r['DESCRIPCION'] || '').trim();
    if (pn && desc) dict[pn] = desc;
  });
  invalidateActiveBuzonCache();
  const count = Object.keys(dict).length;
  const sync = await ReportSyncService.upsertReportDataset('master_lp_activo', dict, { updated_by: authorName, archivos_origen: [fileName], total_registros: count, tamaño_kb: sizeKb });
  return { count, savedToCloud: sync.savedToCloud };
}

export async function processBaseInstaladaInBrowser(params: { wb: XLSX.WorkBook; authorName: string; fileName: string; uploadedFileName?: string; sizeKb: number }): Promise<{ rows: BaseInstaladaClienteRow[]; mesNum: number; mesNombre: string; savedToCloud: boolean }> {
  return processBaseInstaladaMonthlyWorkbook({
    wb: params.wb, authorName: params.authorName, slotReportName: params.fileName,
    uploadedFileName: params.uploadedFileName || params.fileName, sizeKb: params.sizeKb,
  });
}

export async function processMpCerradosInBrowser(params: {
  slotId: string; wb: XLSX.WorkBook; dataStartIdx: number; authorName: string; fileName: string; sizeKb: number;
}): Promise<{ validCount: number; deviationsCount: number; savedToCloud: boolean }> {
  const { slotId, wb, dataStartIdx, authorName, fileName, sizeKb } = params;
  const isSuroeste = slotId.endsWith('_suroeste');
  const region: 'PATAGONIA' | 'SUROESTE' = isSuroeste ? 'SUROESTE' : 'PATAGONIA';
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { range: Math.max(0, dataStartIdx - 1), defval: '' });
  let validCount = 0, deviationsCount = 0;
  const mpRows: MpCerradoAuditRecord[] = [];

  for (const r of raw) {
    const rawZona = String(r['Zona'] || r['ZONA'] || '').trim();
    if (isSuroeste && rawZona && !isSuroesteZone(rawZona)) continue;
    const rawTec = String(r['Tec Asignado'] || r['Tec Zona'] || r['TECNICO'] || '').trim();
    if (!isUnassignedTechLabel(rawTec) && !isSupervisedTechnician(rawTec)) continue;
    validCount++;
    const rawT = r['T Asis'];
    let mins = 0;
    if (typeof rawT === 'number') mins = Math.round(rawT * 1440);
    else if (rawT) {
      const p = String(rawT).split(':');
      if (p.length >= 2) mins = (Number(p[0]) || 0) * 60 + (Number(p[1]) || 0);
    }
    const modelo = String(r['Modelo'] || '').trim();
    const alerta = buildMpQualityAlert(mins, modelo);
    if (alerta) deviationsCount++;

    const luno = String(r['Luno'] || r['LUNO'] || r['ATM'] || r['ATM ID'] || '').trim();
    const pedido = normalizeOrderId(r['Pedido'] || r['PEDIDO']);
    const fechaFin = formatExcelDate(r['F Fin'] || r['Fecha'] || r['MARCA FIN'] || r['F Alta']) || '';
    const h = Math.floor(mins / 60), m = mins % 60;
    const displayTAsis = mins > 0 ? (h > 0 ? `${h}h ${m}m` : `${m}m`) : 'No registrado';
    if (luno || pedido) {
      mpRows.push({
        pedido, luno, region, fechaFin, rawDateIso: dateStrToIso(fechaFin),
        tecnico: findSupervisedTechnician(rawTec)?.nombre || rawTec, modelo,
        obs: String(r['Obs Control'] || r['Observaciones'] || r['DETALLEFALLA'] || '').trim(),
        tiempoAsistencia: displayTAsis, tiempoAsistenciaMinutos: mins, alertaTiempoMp: alerta,
      });
    }
  }

  const prevMpRes = await ReportSyncService.fetchActiveDataset<MpCerradoAuditRecord[]>('mp_cerrados_activo');
  const mergedMp = [...(prevMpRes.data?.payload || []).filter((x) => x.region !== region), ...mpRows];
  const [s1, s2] = await Promise.all([
    ReportSyncService.upsertReportDataset(`audit_${slotId}`, { validCount, deviationsCount }, { updated_by: authorName, archivos_origen: [fileName], total_registros: validCount, tamaño_kb: sizeKb }),
    ReportSyncService.upsertReportDataset('mp_cerrados_activo', mergedMp, { updated_by: authorName, archivos_origen: [fileName], total_registros: mergedMp.length, tamaño_kb: sizeKb }),
  ]);
  return { validCount, deviationsCount, savedToCloud: s1.savedToCloud && s2.savedToCloud };
}
