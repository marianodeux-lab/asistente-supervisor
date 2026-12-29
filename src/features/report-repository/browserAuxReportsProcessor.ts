import * as XLSX from 'xlsx';
import { isMpTimeDeviation, isSuroesteZone } from '../../core/reportRules';
import { findSupervisedTechnician, isSupervisedTechnician, isUnassignedTechLabel } from '../../core/supervisedTechnicians';
import { ReportSyncService } from '../../services/reportSyncService';
import { BaseInstaladaClienteRow, SolicitudesStockState, SolicitudStockItem, StockRegionalItem } from '../../types';
import { formatExcelDate } from '../../utils/formatters';
import { rebuildLiveCausalidadesIfAvailable } from '../sla/browserSlaCausalProcessor';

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

  const note = `${all.length} solicitudes de técnicos a cargo y ${stockRegional.length} ítems en Planta Mar del Plata.`;
  return { stockRegional, solicitudesStock, savedToCloud: s1.savedToCloud && s2.savedToCloud, note };
}

export async function processBuzonMovimientosInBrowser(params: {
  wb: XLSX.WorkBook;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ count: number; savedToCloud: boolean }> {
  const { wb, authorName, fileName, sizeKb } = params;
  const mlpRes = await ReportSyncService.fetchActiveDataset<Record<string, string>>('master_lp_activo');
  const masterLp = mlpRes.data?.payload || ((await import('../../data/masterLpMap.json')).default as Record<string, string>);
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });

  const items: any[] = [];
  for (const r of raw) {
    const rawPed = String(r['PEDIDO'] || '').trim();
    const matched = findSupervisedTechnician(String(r['TECNICO'] || ''));
    if (!rawPed || !matched) continue;
    const inst = parsePartBase(String(r['IDUNICOINSTALA'] || ''));
    const ret = parsePartBase(String(r['IDUNICORETIRA'] || ''));
    items.push({
      pedido: rawPed, cleanPed: rawPed.split('-')[0].trim(), fecha: formatExcelDate(r['FECHA']), hora: String(r['HORA'] || ''),
      idInstala: String(r['IDUNICOINSTALA'] || ''), idRetira: String(r['IDUNICORETIRA'] || ''),
      instalaBase: inst.pnBase, instalaDesc: masterLp[inst.pnBase.toUpperCase()] || '', instalaQr: inst.qr,
      retiraBase: ret.pnBase, retiraDesc: masterLp[ret.pnBase.toUpperCase()] || '', retiraQr: ret.qr,
      tecnico: matched.nombre, obs: String(r['OBSPROCESO'] || ''),
    });
  }

  const sync = await ReportSyncService.upsertReportDataset('buzon_movimientos_activo', items, { updated_by: authorName, archivos_origen: [fileName], total_registros: items.length, tamaño_kb: sizeKb });
  await rebuildLiveCausalidadesIfAvailable(authorName);
  return { count: items.length, savedToCloud: sync.savedToCloud };
}

export async function processMasterLpInBrowser(params: {
  wb: XLSX.WorkBook;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ count: number; savedToCloud: boolean }> {
  const { wb, authorName, fileName, sizeKb } = params;
  const ws = wb.Sheets['Master LP'] || wb.Sheets[wb.SheetNames[0]];
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const dict: Record<string, string> = {};
  raw.forEach((r) => {
    const pn = String(r['PN'] || '').trim().toUpperCase();
    const desc = String(r['DESCRIPCION'] || '').trim();
    if (pn && desc) dict[pn] = desc;
  });
  const count = Object.keys(dict).length;
  const sync = await ReportSyncService.upsertReportDataset('master_lp_activo', dict, { updated_by: authorName, archivos_origen: [fileName], total_registros: count, tamaño_kb: sizeKb });
  return { count, savedToCloud: sync.savedToCloud };
}

export async function processBaseInstaladaInBrowser(params: {
  wb: XLSX.WorkBook;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ rows: BaseInstaladaClienteRow[]; savedToCloud: boolean }> {
  const { wb, authorName, fileName, sizeKb } = params;
  const ws = wb.Sheets['BASE'] || wb.Sheets[wb.SheetNames[0]];
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, { defval: '' });
  const rows: BaseInstaladaClienteRow[] = [];

  for (const r of raw) {
    const rawTec = String(r['TECNICO_ZONA'] || r['TECNICO ZONA'] || '').trim();
    const matched = findSupervisedTechnician(rawTec);
    if (!isUnassignedTechLabel(rawTec) && !matched) continue;
    const region = matched?.region || String(r['REGIONTECNICO'] || 'PATAGONIA').trim().toUpperCase();
    if (region !== 'PATAGONIA' && region !== 'SUROESTE') continue;
    if (region === 'SUROESTE' && !matched && !isSuroesteZone(String(r['ZONA_DESC'] || r['LOCALIDAD'] || ''))) continue;

    const marca = String(r['MARCA_DESC'] || r['MARCA'] || '').trim();
    const modelo = String(r['MODELO_DESC'] || r['MODELO'] || '').trim();
    const u = `${marca} ${modelo}`.toUpperCase();
    const esCtd = /SMART\s*BOX|GUNNEBO|SNBC|GLORY|CIMA|CTI|CTE|KISAN/.test(u);
    const negocio = u.includes('CRP') ? 'CRP' : esCtd ? 'Cash Today' : 'ATM';

    rows.push({
      cliente: String(r['CLIENTE_DESC'] || r['CLIENTE'] || '').trim(),
      atm: String(r['COD_EQUIPO'] || r['ATM'] || r['LUNO'] || '').trim(),
      serie: String(r['SERIE_ATM'] || r['SERIE'] || '').trim(),
      direccion: String(r['DENOMINACION'] || r['UBICACION'] || r['DIRECCION'] || '').trim(),
      localidad: String(r['LOCALIDAD'] || '').trim(), provincia: String(r['PROVINCIA'] || '').trim(),
      distancia: String(r['KM'] || '0').trim(), mpcr: modelo || marca || 'ATM', red: String(r['RED'] || '').trim(),
      sla: r['SLA_R'] ? `${r['SLA_R']}h` : r['SLA_S'] ? `${r['SLA_S']}h` : '-',
      tecnicoZona: matched?.nombre || rawTec, antiguedad: '-', fechaHabilitacion: formatExcelDate(r['FECHAHABILITACION']),
      fabricante: esCtd ? 'SNBC/Glory' : 'Diebold Nixdorf',
      modelo,
      region,
      plantaCabecera: matched?.zonaLocal || String(r['LOCALIDAD'] || ''),
      negocio,
      esCashToday: esCtd,
      recaudador: String(r['RECAUDADOR'] || '').trim(),
    });
  }

  const sync = await ReportSyncService.upsertReportDataset('base_instalada_activo', rows, { updated_by: authorName, archivos_origen: [fileName], total_registros: rows.length, tamaño_kb: sizeKb });
  return { rows, savedToCloud: sync.savedToCloud };
}

export async function processMpCerradosInBrowser(params: {
  slotId: string;
  wb: XLSX.WorkBook;
  dataStartIdx: number;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ validCount: number; deviationsCount: number; savedToCloud: boolean }> {
  const { slotId, wb, dataStartIdx, authorName, fileName, sizeKb } = params;
  const isSuroeste = slotId.endsWith('_suroeste');
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { range: Math.max(0, dataStartIdx - 1), defval: '' });
  let validCount = 0, deviationsCount = 0;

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
    if (mins > 0 && isMpTimeDeviation(mins, String(r['Modelo'] || ''))) deviationsCount++;
  }

  const sync = await ReportSyncService.upsertReportDataset(`audit_${slotId}`, { validCount, deviationsCount }, { updated_by: authorName, archivos_origen: [fileName], total_registros: validCount, tamaño_kb: sizeKb });
  return { validCount, deviationsCount, savedToCloud: sync.savedToCloud };
}
