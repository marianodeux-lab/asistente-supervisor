import { isMpTimeDeviation, isSuroesteZone, isSuspendidosExcluded } from '../../core/reportRules';
import { findSupervisedTechnician, isSupervisedTechnician, isUnassignedTechLabel, setActiveSupervisedZonas } from '../../core/supervisedTechnicians';
import { parseExcelFile } from '../../services/excelProcessor';
import { ReportSyncService } from '../../services/reportSyncService';
import { processStockFiles, syncStockProcessorQuotas, syncStockProcessorZonas } from '../../services/stockProcessor';
import { MpPendienteDetalle, StockFijoItem, Ticket, ZonaTecnicoRef } from '../../types';
import { parseAndPersistLiveSlaUpload } from '../sla/liveSlaStore';
import { formatSlaPct } from '../sla/slaMetricsEngine';
import { ReportSlotDefinition } from './reportCatalog';
import { assertHeadersMatch, formatBytes, persistSlotStatus, readWorkbookMatrix, ReportSlotStatus, SlotProcessOutcome } from './slotWorkbookUtils';

export type { ReportSlotStatus, SlotProcessOutcome } from './slotWorkbookUtils';
export { loadPersistedSlotStatuses } from './slotWorkbookUtils';

const sessionStockFiles = new Map<string, File>();
const sessionAgendaBySlot = new Map<string, Ticket[]>();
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

  const preview = await readWorkbookMatrix(file, file.size > 4 * 1024 * 1024 ? 25 : undefined);
  assertHeadersMatch(slot, file.name, preview.headers, preview.wb.SheetNames);

  const finalize = (validRecords: number, totalRowsRead: number, savedToCloud: boolean, detailNote: string): ReportSlotStatus => {
    const st: ReportSlotStatus = { slotId: slot.id, fileName: file.name, loadedAt: nowStr, validRecords, totalRowsRead, sizeLabel, savedToCloud, detailNote };
    persistSlotStatus(st);
    return st;
  };

  // 1. AGENDA DIARIA (Live merge per slot, strictly supervised technicians)
  if (slot.group === 'AGENDA_DIARIA') {
    const parsed = await parseExcelFile(new File([file], slot.canonicalFileHint, { type: file.type }));
    sessionAgendaBySlot.set(slot.id, parsed.tickets);
    const mergedMap = new Map<string, Ticket>();
    currentTickets.forEach((t) => mergedMap.set(t.pedido, t));
    sessionAgendaBySlot.forEach((list) => list.forEach((t) => mergedMap.set(t.pedido, mergedMap.has(t.pedido) ? { ...mergedMap.get(t.pedido)!, ...t } : t)));

    const unified = Array.from(mergedMap.values());
    const sync = await ReportSyncService.upsertReportDataset('agenda_activa', unified, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: unified.length, tamaño_kb: sizeKb,
    });
    const status = finalize(parsed.tickets.length, parsed.rowCount, sync.savedToCloud, `${parsed.tickets.length} pedidos válidos (${unified.length} activos en Agenda).`);
    return { status, updatedTickets: unified, confirmationMessage: `Confirmado: "${slot.reportName}" cargado (${parsed.tickets.length} pedidos de técnicos supervisados; ${unified.length} activos en Agenda).` };
  }

  // 2. STOCK DEUDA & STOCK TECNICO (Live StockAuditoriaState)
  if (slot.id === 'stock_deuda' || slot.id === 'stock_tecnico') {
    sessionStockFiles.set(slot.id, new File([file], slot.canonicalFileHint, { type: file.type }));
    const { result } = await processStockFiles(Array.from(sessionStockFiles.values()));
    const metric = slot.id === 'stock_deuda' ? result.totalAdeudadoRegion : result.tecnicos.reduce((acc, t) => acc + t.stockTecnicoTotalCount, 0);
    const sync = await ReportSyncService.upsertReportDataset('stock_repuestos_activo', result, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: metric, tamaño_kb: sizeKb,
    });
    const note = slot.id === 'stock_deuda' ? `${metric} piezas adeudadas (técnicos a cargo).` : `${metric} piezas en stock móvil (técnicos a cargo).`;
    return { status: finalize(metric, metric, sync.savedToCloud, note), updatedStockAuditoria: result, confirmationMessage: `Confirmado: "${slot.reportName}" procesado en vivo (${note})` };
  }

  // 3. STOCK FIJO ASIGNADO (Strictly Columns A-D: PN, BASESTOCK, TIPO, CANTMINIMA; ignore E+ & foreign techs)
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
      const cols = (rows[i] || []).slice(0, 4); // Desestimar columnas E en adelante
      const pn = String(cols[cPn] ?? '').trim().toUpperCase();
      const matchedTech = findSupervisedTechnician(String(cols[cBase] ?? '').trim());
      if (!pn || !matchedTech) continue;
      const cantMinima = Number(cols[cMin]) || 0;
      items.push({ pn, tecnico: matchedTech.nombre, tipo: String(cols[cTipo] || 'STOCK FIJO').trim(), cantMinima, unidades: cantMinima, diferencia: 0 });
    }
    syncStockProcessorQuotas(items);
    const refreshedAuditoria = sessionStockFiles.size > 0 ? (await processStockFiles(Array.from(sessionStockFiles.values()))).result : undefined;
    const sync = await ReportSyncService.upsertReportDataset('stock_fijo_activo', items, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: items.length, tamaño_kb: sizeKb,
    });
    const techCount = new Set(items.map((it) => it.tecnico)).size;
    const status = finalize(items.length, rows.length - dataStartIdx, sync.savedToCloud, `${items.length} cupos cols. A–D (${techCount} técnicos a cargo).`);
    return { status, updatedStockFijo: items, updatedStockAuditoria: refreshedAuditoria, confirmationMessage: `Confirmado: "${slot.reportName}" cargado usando exclusivamente columnas A–D (${items.length} asignaciones para ${techCount} técnicos a tu cargo).` };
  }

  // 4. MP PENDIENTES (Live Preventivos, strictly supervised technicians)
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
        tecnico: matchedTech ? matchedTech.nombre : 'SIN ASIGNAR', modelo,
        zona: rawZona || (slot.id === 'mp_pendientes_bariloche' ? 'IN BAR' : 'Patagonia'),
        negocio: /smart|gunnebo|inlane|cs\s*10|snbc|glory/i.test(modelo) ? 'Cash Today' : 'ATM',
        fabricante: modelo.split(' ')[0] || 'NCR', esSinAsignar,
      });
    }
    sessionMpBySlot.set(slot.id, mpList);
    const sync = await ReportSyncService.upsertReportDataset(`meta_${slot.id}`, { count: mpList.length }, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: mpList.length, tamaño_kb: sizeKb,
    });
    return { status: finalize(mpList.length, rows.length - dataStartIdx, sync.savedToCloud, `${mpList.length} MP pendientes (técnicos a cargo).`), updatedMpPendientes: Array.from(sessionMpBySlot.values()).flat(), confirmationMessage: `Confirmado: "${slot.reportName}" cargado (${mpList.length} preventivos pendientes de tu supervisión).` };
  }

  // 5. ZONAS TÉCNICOS (Live Master Roster)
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
    const sync = await ReportSyncService.upsertReportDataset('meta_zonas_tecnicos', { count: parsedZonas.length }, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: parsedZonas.length, tamaño_kb: sizeKb,
    });
    return { status: finalize(parsedZonas.length, rows.length - dataStartIdx, sync.savedToCloud, `${parsedZonas.length} técnicos supervisados activos.`), updatedZonasRef: parsedZonas.length > 0 ? parsedZonas : undefined, confirmationMessage: `Confirmado: "${slot.reportName}" aplicado (${parsedZonas.length} técnicos a cargo).` };
  }

  // 6. REPORTE SLA PATAGONIA / SUROESTE (Cálculo en vivo TS, TR y Tiempo SLA Exededido)
  const full = await readWorkbookMatrix(file);
  const totalDataRows = Math.max(0, full.rows.length - full.dataStartIdx);
  if (slot.id === 'sla_patagonia' || slot.id === 'sla_suroeste') {
    const { summary } = parseAndPersistLiveSlaUpload({ slotId: slot.id, rows: full.rows, headers: full.headers, dataStartIdx: full.dataStartIdx });
    const detailNote = `TS ${formatSlaPct(summary.pctTs)} (${summary.tsCumplidos}/${summary.total}) • TR ${formatSlaPct(summary.pctTr)} • Excedido ${summary.totalHorasExcedidas.toLocaleString('es-AR')} hs.`;
    const sync = await ReportSyncService.upsertReportDataset(`audit_${slot.id}`, { slotId: slot.id, summary }, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: summary.total, tamaño_kb: sizeKb,
    });
    return { status: finalize(summary.total, totalDataRows, sync.savedToCloud, detailNote), confirmationMessage: `Confirmado: "${slot.reportName}" procesado → ${detailNote}` };
  }

  // 7. OTROS REPORTES HISTÓRICOS / AUDITORÍA
  const cierreIdx = full.headers.findIndex((h) => /cod.*cierre|cierre|resolucion/i.test(h));
  const zonaIdx = full.headers.findIndex((h) => /^zona$/i.test(h));
  const tecIdx = full.headers.findIndex((h) => /tecnico\s*asist|tecnico\s*asig|tec\s*asignado|tecniconombre|^tecnico$/i.test(h));
  const tasisIdx = full.headers.findIndex((h) => /t\s*asis|duracion|minutos/i.test(h));
  const modIdx = full.headers.findIndex((h) => /modelo|marca/i.test(h));
  const isSuroeste = slot.id.endsWith('_suroeste');

  let validCount = 0;
  let extraAuditCount = 0;
  for (let i = full.dataStartIdx; i < full.rows.length; i++) {
    const r = full.rows[i];
    if (!r || r.every((c) => String(c).trim() === '')) continue;
    if (isSuroeste && zonaIdx !== -1 && r[zonaIdx] && !isSuroesteZone(String(r[zonaIdx]))) continue;
    const cierre = cierreIdx !== -1 ? String(r[cierreIdx] ?? '').trim().toUpperCase() : '';
    if (slot.id.startsWith('suspendidos_') && cierre && isSuspendidosExcluded(cierre)) { extraAuditCount++; continue; }
    if (tecIdx !== -1 && slot.id !== 'master_lp' && slot.id !== 'base_instalada_mensual') {
      const rawTec = String(r[tecIdx] ?? '').trim();
      if (!isUnassignedTechLabel(rawTec) && !isSupervisedTechnician(rawTec)) continue;
    }
    if (slot.id.startsWith('mp_cerrados_') && tasisIdx !== -1) {
      const mins = Number(r[tasisIdx]);
      if (!Number.isNaN(mins) && mins > 0 && isMpTimeDeviation(mins, modIdx !== -1 ? String(r[modIdx] ?? '') : '')) extraAuditCount++;
    }
    validCount++;
  }

  const detailNote = slot.id.startsWith('suspendidos_') && extraAuditCount > 0
    ? `${validCount.toLocaleString('es-AR')} visitas de técnicos a cargo (${extraAuditCount.toLocaleString('es-AR')} TELCA/MONITOREO/DERIV excluidos).`
    : slot.id.startsWith('mp_cerrados_')
    ? `${validCount.toLocaleString('es-AR')} MP cerrados (${extraAuditCount} desvíos TASIS).`
    : `${validCount.toLocaleString('es-AR')} registros válidos auditados.`;
  const sync = await ReportSyncService.upsertReportDataset(`audit_${slot.id}`, { slotId: slot.id, validRecords: validCount, detailNote }, {
    updated_by: authorName, archivos_origen: [slot.reportName], total_registros: validCount, tamaño_kb: sizeKb,
  });
  return { status: finalize(validCount, totalDataRows, sync.savedToCloud, detailNote), confirmationMessage: `Confirmado: "${slot.reportName}" verificado (${detailNote})` };
}
