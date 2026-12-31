import { isSuroesteZone } from '../../core/reportRules';
import { findSupervisedTechnician, isSupervisedTechnician, isUnassignedTechLabel, setActiveSupervisedZonas } from '../../core/supervisedTechnicians';
import { parseExcelFile } from '../../services/excelProcessor';
import { ReportSyncService } from '../../services/reportSyncService';
import { processStockFiles, syncStockProcessorQuotas, syncStockProcessorZonas } from '../../services/stockProcessor';
import { MpPendienteDetalle, StockFijoItem, Ticket, ZonaTecnicoRef } from '../../types';
import { mergeAgendaSlotTickets } from '../agenda/controlInicioEngine';
import { processSlaWorkbookFullInBrowser, rebuildLiveCausalidadesIfAvailable } from '../sla/browserSlaCausalProcessor';
import { formatSlaPct } from '../sla/slaMetricsEngine';
import {
  processBaseInstaladaInBrowser,
  processBuzonMovimientosInBrowser,
  processInformeStockSemanalInBrowser,
  processMasterLpInBrowser,
  processMpCerradosInBrowser,
} from './browserAuxReportsProcessor';
import { processSuspendidosWorkbookInBrowser } from './browserSuspendidosProcessor';
import { ReportSlotDefinition } from './reportCatalog';
import { assertHeadersMatch, formatBytes, persistSlotStatus, readWorkbookMatrix, ReportSlotStatus, SlotProcessOutcome } from './slotWorkbookUtils';

export type { ReportSlotStatus, SlotProcessOutcome } from './slotWorkbookUtils';
export { loadPersistedSlotStatuses } from './slotWorkbookUtils';

const sessionStockFiles = new Map<string, File>();
const sessionMpBySlot = new Map<string, MpPendienteDetalle[]>();

export async function processReportSlotUpload(params: {
  slot: ReportSlotDefinition;
  file: File;
  authorName: string;
  currentTickets: Ticket[];
}): Promise<SlotProcessOutcome> {
  const { slot, file, authorName, currentTickets } = params;
  const sizeLabel = formatBytes(file.size);
  const sizeKb = Math.max(1, Math.round(file.size / 1024));
  const nowStr = new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });

  const preview = await readWorkbookMatrix(file, file.size > 4 * 1024 * 1024 ? 25 : undefined, slot);
  assertHeadersMatch(slot, file.name, preview.headers, preview.wb.SheetNames);

  const finalize = async (validRecords: number, totalRowsRead: number, savedToCloud: boolean, detailNote: string): Promise<ReportSlotStatus> => {
    const st: ReportSlotStatus = { slotId: slot.id, fileName: file.name, loadedAt: nowStr, validRecords, totalRowsRead, sizeLabel, savedToCloud, detailNote };
    const allStatuses = persistSlotStatus(st);
    await ReportSyncService.upsertReportDataset('slot_statuses_activo', allStatuses, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: Object.keys(allStatuses).length,
    });
    return st;
  };

  // 1. AGENDA DIARIA (Deterministic Slot Replacement + Multi-PC Sync)
  if (slot.group === 'AGENDA_DIARIA') {
    const parsed = await parseExcelFile(new File([file], slot.canonicalFileHint, { type: file.type }));
    const unified = mergeAgendaSlotTickets({
      slotId: slot.id,
      incomingTickets: parsed.tickets,
      currentTickets,
    });
    const sync = await ReportSyncService.upsertReportDataset('agenda_activa', unified, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: unified.length, tamaño_kb: sizeKb,
    });
    const status = await finalize(parsed.tickets.length, parsed.rowCount, sync.savedToCloud, `${parsed.tickets.length} pedidos válidos (${unified.length} activos en Agenda).`);
    return { status, updatedTickets: unified, confirmationMessage: `Confirmado: "${slot.reportName}" sincronizado (${parsed.tickets.length} pedidos de técnicos supervisados; ${unified.length} activos en Agenda).` };
  }

  // 2. STOCK DEUDA & STOCK TECNICO
  if (slot.id === 'stock_deuda' || slot.id === 'stock_tecnico') {
    sessionStockFiles.set(slot.id, new File([file], slot.canonicalFileHint, { type: file.type }));
    const { result } = await processStockFiles(Array.from(sessionStockFiles.values()));
    const metric = slot.id === 'stock_deuda' ? result.totalAdeudadoRegion : result.tecnicos.reduce((acc, t) => acc + t.stockTecnicoTotalCount, 0);
    const sync = await ReportSyncService.upsertReportDataset('stock_repuestos_activo', result, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: metric, tamaño_kb: sizeKb,
    });
    const note = slot.id === 'stock_deuda' ? `${metric} piezas adeudadas (técnicos a cargo).` : `${metric} piezas en stock móvil (técnicos a cargo).`;
    return { status: await finalize(metric, metric, sync.savedToCloud, note), updatedStockAuditoria: result, confirmationMessage: `Confirmado: "${slot.reportName}" actualizado en vivo (${note})` };
  }

  // 3. STOCK FIJO ASIGNADO (Strictly Columns A-D + Live Causalidades Recross)
  if (slot.id === 'stock_fijo_asignado') {
    const { rows, headers, dataStartIdx } = await readWorkbookMatrix(file);
    const colsAD = headers.slice(0, 4);
    const cPn = Math.max(0, colsAD.findIndex((h) => /^pn$/i.test(h)));
    const idxB = colsAD.findIndex((h) => /base\s*stock/i.test(h));
    const idxT = colsAD.findIndex((h) => /^tipo$/i.test(h));
    const idxM = colsAD.findIndex((h) => /cant\s*minima/i.test(h));
    const [cBase, cTipo, cMin] = [idxB !== -1 ? idxB : 1, idxT !== -1 ? idxT : 2, idxM !== -1 ? idxM : 3];

    const items: StockFijoItem[] = [];
    for (let i = dataStartIdx; i < rows.length; i++) {
      const cols = (rows[i] || []).slice(0, 4);
      const pn = String(cols[cPn] ?? '').trim().toUpperCase();
      const matchedTech = findSupervisedTechnician(String(cols[cBase] ?? '').trim());
      if (!pn || !matchedTech) continue;
      const cantMinima = Number(cols[cMin]) || 0;
      items.push({ pn, tecnico: matchedTech.nombre || '', tipo: String(cols[cTipo] || 'STOCK FIJO').trim(), cantMinima, unidades: cantMinima, diferencia: 0 });
    }
    syncStockProcessorQuotas(items);
    const refreshedAuditoria = sessionStockFiles.size > 0 ? (await processStockFiles(Array.from(sessionStockFiles.values()))).result : undefined;
    const sync = await ReportSyncService.upsertReportDataset('stock_fijo_activo', items, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: items.length, tamaño_kb: sizeKb,
    });
    await rebuildLiveCausalidadesIfAvailable(authorName);
    const techCount = new Set(items.map((it) => it.tecnico)).size;
    const status = await finalize(items.length, rows.length - dataStartIdx, sync.savedToCloud, `${items.length} cupos cols. A–D (${techCount} técnicos a cargo).`);
    return { status, updatedStockFijo: items, updatedStockAuditoria: refreshedAuditoria, confirmationMessage: `Confirmado: "${slot.reportName}" sincronizado usando columnas A–D (${items.length} asignaciones para ${techCount} técnicos a cargo).` };
  }

  // 4. MP PENDIENTES
  if (slot.id.startsWith('mp_pendientes_')) {
    const { rows, headers, dataStartIdx } = await readWorkbookMatrix(file);
    const [pedIdx, lunoIdx, cliIdx, dirIdx, locIdx, tecIdx, modIdx, zonaIdx] = [
      headers.findIndex((h) => /pedido/i.test(h)), headers.findIndex((h) => /luno|atm|equipo/i.test(h)),
      headers.findIndex((h) => /cliente/i.test(h)), headers.findIndex((h) => /direccion/i.test(h)),
      headers.findIndex((h) => /localidad/i.test(h)), headers.findIndex((h) => /tec|asistio/i.test(h)),
      headers.findIndex((h) => /modelo/i.test(h)), headers.findIndex((h) => /^zona$/i.test(h)),
    ];
    const mpList: MpPendienteDetalle[] = [];
    for (let i = dataStartIdx; i < rows.length; i++) {
      const r = rows[i];
      const pedido = String(r[pedIdx] ?? '').trim();
      const luno = String(r[lunoIdx] ?? '').trim();
      if (!pedido && !luno) continue;
      const rawZona = zonaIdx !== -1 ? String(r[zonaIdx] ?? '').trim() : '';
      const rawLoc = locIdx !== -1 ? String(r[locIdx] ?? '').trim() : '';
      if (slot.id === 'mp_pendientes_suroeste' && !isSuroesteZone(rawZona) && !isSuroesteZone(rawLoc)) continue;
      const rawTec = tecIdx !== -1 ? String(r[tecIdx] || 'SIN ASIGNAR').trim() : 'SIN ASIGNAR';
      const esSinAsignar = isUnassignedTechLabel(rawTec);
      if (!esSinAsignar && !isSupervisedTechnician(rawTec)) continue;
      const matchedTech = findSupervisedTechnician(rawTec);
      const modelo = modIdx !== -1 ? String(r[modIdx] || 'ATM').trim() : 'ATM';
      mpList.push({
        pedido, luno, cliente: cliIdx !== -1 ? String(r[cliIdx] || 'Cliente').trim() : 'Cliente',
        direccion: dirIdx !== -1 ? String(r[dirIdx] || '').trim() : '', localidad: rawLoc || 'Región Supervisada',
        tecnico: matchedTech?.nombre || 'SIN ASIGNAR', modelo,
        zona: rawZona || (slot.id === 'mp_pendientes_bariloche' ? 'IN BAR' : 'Patagonia'),
        negocio: /smart|gunnebo|inlane|cs\s*10|snbc|glory/i.test(modelo) ? 'Cash Today' : 'ATM',
        fabricante: modelo.split(' ')[0] || 'NCR', esSinAsignar,
      });
    }
    sessionMpBySlot.set(slot.id, mpList);
    const mergedMp = Array.from(sessionMpBySlot.values()).flat();
    const sync = await ReportSyncService.upsertReportDataset('mp_pendientes_activo', mergedMp, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: mergedMp.length, tamaño_kb: sizeKb,
    });
    return { status: await finalize(mpList.length, rows.length - dataStartIdx, sync.savedToCloud, `${mpList.length} MP pendientes (técnicos a cargo).`), updatedMpPendientes: mergedMp, confirmationMessage: `Confirmado: "${slot.reportName}" sincronizado (${mpList.length} preventivos pendientes).` };
  }

  // 5. ZONAS TÉCNICOS
  if (slot.id === 'zonas_tecnicos') {
    const { rows, headers, dataStartIdx } = await readWorkbookMatrix(file);
    const [nomIdx, zonaIdx, regIdx] = [headers.findIndex((h) => /nombre|tecnico/i.test(h)), headers.findIndex((h) => /zona/i.test(h)), headers.findIndex((h) => /region/i.test(h))];
    const parsedZonas: ZonaTecnicoRef[] = [];
    for (let i = dataStartIdx; i < rows.length; i++) {
      const r = rows[i];
      const nombre = nomIdx !== -1 ? String(r[nomIdx] ?? '').trim() : '';
      if (!nombre || nombre.toLowerCase() === 'total') continue;
      const zt = zonaIdx !== -1 ? String(r[zonaIdx] ?? '').trim() : '';
      parsedZonas.push({ nombre, tecnico: nombre, zonaTecnica: zt, codigoZona: zt, region: regIdx !== -1 ? String(r[regIdx] || 'PATAGONIA').trim() : 'PATAGONIA', zonaLocal: zt, subTotal: 0 });
    }
    if (parsedZonas.length > 0) { setActiveSupervisedZonas(parsedZonas); syncStockProcessorZonas(parsedZonas); }
    const sync = await ReportSyncService.upsertReportDataset('zonas_tecnicos_activo', parsedZonas, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: parsedZonas.length, tamaño_kb: sizeKb,
    });
    return { status: await finalize(parsedZonas.length, rows.length - dataStartIdx, sync.savedToCloud, `${parsedZonas.length} técnicos supervisados activos.`), updatedZonasRef: parsedZonas.length > 0 ? parsedZonas : undefined, confirmationMessage: `Confirmado: "${slot.reportName}" sincronizado (${parsedZonas.length} técnicos a cargo).` };
  }

  // 6. FULL WORKBOOK READ FOR LIVE BROWSER CROSS-ENGINES
  const full = await readWorkbookMatrix(file, undefined, slot);
  const totalDataRows = Math.max(0, full.rows.length - full.dataStartIdx);

  if (slot.id === 'sla_patagonia' || slot.id === 'sla_suroeste') {
    const res = await processSlaWorkbookFullInBrowser({ slotId: slot.id, wb: full.wb, dataStartIdx: full.dataStartIdx, authorName, fileName: slot.reportName, sizeKb });
    const note = `TS ${formatSlaPct(res.summary.pctTs)} (${res.summary.tsCumplidos}/${res.summary.total}) • TR ${formatSlaPct(res.summary.pctTr)} • ${res.causalVencidosCount} vencidos cruzados en Causalidades.`;
    return { status: await finalize(res.summary.total, totalDataRows, res.savedToCloud, note), confirmationMessage: `Confirmado en vivo: "${slot.reportName}" → ${note}` };
  }

  if (slot.id === 'suspendidos_patagonia' || slot.id === 'suspendidos_suroeste') {
    const res = await processSuspendidosWorkbookInBrowser({ slotId: slot.id, wb: full.wb, dataStartIdx: full.dataStartIdx, authorName, fileName: slot.reportName, sizeKb });
    const note = `${res.validFieldVisits.toLocaleString('es-AR')} visitas de técnicos a cargo • ${res.updatedCronicos.length} equipos en Radar Reincidencias 30d.`;
    return { status: await finalize(res.validFieldVisits, totalDataRows, res.savedToCloud, note), updatedCronicos: res.updatedCronicos, confirmationMessage: `Confirmado en vivo: "${slot.reportName}" → ${note}` };
  }

  if (slot.id === 'informe_stock_semanal') {
    const res = await processInformeStockSemanalInBrowser({ wb: full.wb, authorName, fileName: slot.reportName, sizeKb });
    return { status: await finalize(res.solicitudesStock.metricas.totalSolicitudes, totalDataRows, res.savedToCloud, res.note), updatedStockRegional: res.stockRegional, updatedSolicitudesStock: res.solicitudesStock, confirmationMessage: `Confirmado en vivo: "${slot.reportName}" → ${res.note}` };
  }

  if (slot.id === 'buzon_movimientos') {
    const res = await processBuzonMovimientosInBrowser({ wb: full.wb, authorName, fileName: slot.reportName, sizeKb });
    const note = `${res.count.toLocaleString('es-AR')} movimientos de técnicos a cargo indexados y recruzados con Causalidades SLA.`;
    return { status: await finalize(res.count, totalDataRows, res.savedToCloud, note), confirmationMessage: `Confirmado en vivo: "${slot.reportName}" → ${note}` };
  }

  if (slot.id === 'master_lp') {
    const res = await processMasterLpInBrowser({ wb: full.wb, authorName, fileName: slot.reportName, sizeKb });
    const note = `${res.count.toLocaleString('es-AR')} Part Numbers actualizados en catálogo maestro.`;
    return { status: await finalize(res.count, totalDataRows, res.savedToCloud, note), confirmationMessage: `Confirmado en vivo: "${slot.reportName}" → ${note}` };
  }

  if (slot.id === 'base_instalada_mensual') {
    const res = await processBaseInstaladaInBrowser({
      wb: full.wb,
      authorName,
      fileName: slot.reportName,
      uploadedFileName: file.name,
      sizeKb,
    });
    const note = `${res.mesNombre}: ${res.rows.length.toLocaleString('es-AR')} equipos supervisados actualizados en Base Instalada y Call Rate.`;
    return {
      status: await finalize(res.rows.length, totalDataRows, res.savedToCloud, note),
      updatedBaseClientes: res.rows,
      confirmationMessage: `Confirmado en vivo: "${file.name}" (${res.mesNombre}) → ${res.rows.length.toLocaleString('es-AR')} equipos activos en Patagonia y Suroeste.`,
    };
  }

  const res = await processMpCerradosInBrowser({ slotId: slot.id, wb: full.wb, dataStartIdx: full.dataStartIdx, authorName, fileName: slot.reportName, sizeKb });
  const note = `${res.validCount.toLocaleString('es-AR')} MP cerrados (${res.deviationsCount} desvíos TASIS).`;
  return { status: await finalize(res.validCount, totalDataRows, res.savedToCloud, note), confirmationMessage: `Confirmado en vivo: "${slot.reportName}" → ${note}` };
}
