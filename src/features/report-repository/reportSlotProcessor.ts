import {
  isMpTimeDeviation,
  isSlaValidClosure,
  isSuroesteZone,
  isSuspendidosExcluded,
} from '../../core/reportRules';
import zonasReferencia from '../../data/zonasTecnicosReferencia.json';
import { parseExcelFile } from '../../services/excelProcessor';
import { ReportSyncService } from '../../services/reportSyncService';
import { processStockFiles } from '../../services/stockProcessor';
import { MpPendienteDetalle, StockFijoItem, Ticket, ZonaTecnicoRef } from '../../types';
import { ReportSlotDefinition } from './reportCatalog';
import {
  assertHeadersMatch,
  formatBytes,
  persistSlotStatus,
  readWorkbookMatrix,
  ReportSlotStatus,
  SlotProcessOutcome,
} from './slotWorkbookUtils';

export type { ReportSlotStatus, SlotProcessOutcome } from './slotWorkbookUtils';
export { loadPersistedSlotStatuses } from './slotWorkbookUtils';

const sessionStockFiles = new Map<string, File>();
const sessionAgendaBySlot = new Map<string, Ticket[]>();
const sessionMpBySlot = new Map<string, MpPendienteDetalle[]>();
const supervisedTechSet = new Set(zonasReferencia.map((z) => z.nombre.toLowerCase().trim()));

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

  // 1. AGENDA DIARIA (Live merge per slot)
  if (slot.group === 'AGENDA_DIARIA') {
    const normalizedFile = new File([file], slot.canonicalFileHint, { type: file.type });
    const parsed = await parseExcelFile(normalizedFile);
    sessionAgendaBySlot.set(slot.id, parsed.tickets);

    const mergedMap = new Map<string, Ticket>();
    currentTickets.forEach((t) => mergedMap.set(t.pedido, t));
    sessionAgendaBySlot.forEach((slotTickets) => {
      slotTickets.forEach((t) => {
        const prev = mergedMap.get(t.pedido);
        mergedMap.set(t.pedido, prev ? { ...prev, ...t } : t);
      });
    });

    const unified = Array.from(mergedMap.values());
    const sync = await ReportSyncService.upsertReportDataset('agenda_activa', unified, {
      updated_by: authorName,
      archivos_origen: [slot.reportName],
      total_registros: unified.length,
      tamaño_kb: sizeKb,
    });
    const status = finalize(parsed.tickets.length, parsed.rowCount, sync.savedToCloud, `${parsed.tickets.length} pedidos válidos (${unified.length} activos en Agenda).`);
    return {
      status,
      updatedTickets: unified,
      confirmationMessage: `Confirmado: "${slot.reportName}" cargado con éxito (${parsed.tickets.length} pedidos válidos integrados; ${unified.length} activos en Agenda).`,
    };
  }

  // 2. STOCK DEUDA & STOCK TECNICO (Live StockAuditoriaState)
  if (slot.id === 'stock_deuda' || slot.id === 'stock_tecnico') {
    sessionStockFiles.set(slot.id, new File([file], slot.canonicalFileHint, { type: file.type }));
    const { result } = await processStockFiles(Array.from(sessionStockFiles.values()));
    const metric = slot.id === 'stock_deuda'
      ? result.totalAdeudadoRegion
      : result.tecnicos.reduce((acc, t) => acc + t.stockTecnicoTotalCount, 0);

    const sync = await ReportSyncService.upsertReportDataset('stock_repuestos_activo', result, {
      updated_by: authorName,
      archivos_origen: [slot.reportName],
      total_registros: metric,
      tamaño_kb: sizeKb,
    });
    const note = slot.id === 'stock_deuda' ? `${metric} piezas adeudadas auditadas.` : `${metric} piezas en stock móvil auditadas.`;
    const status = finalize(metric, metric, sync.savedToCloud, note);
    return {
      status,
      updatedStockAuditoria: result,
      confirmationMessage: `Confirmado: "${slot.reportName}" procesado en vivo (${note})`,
    };
  }

  // 3. STOCK FIJO ASIGNADO (Cols A-D: PN, BASESTOCK, TIPO, CANTMINIMA)
  if (slot.id === 'stock_fijo_asignado') {
    const { rows, headers, dataStartIdx } = await readWorkbookMatrix(file);
    const [pnIdx, baseIdx, tipoIdx, minIdx] = [
      headers.findIndex((h) => /^pn$/i.test(h)),
      headers.findIndex((h) => /basestock/i.test(h)),
      headers.findIndex((h) => /^tipo$/i.test(h)),
      headers.findIndex((h) => /cantminima/i.test(h)),
    ];
    const items: StockFijoItem[] = [];
    for (let i = dataStartIdx; i < rows.length; i++) {
      const r = rows[i];
      const tec = String(r[baseIdx] ?? '').trim();
      const pn = String(r[pnIdx] ?? '').trim().toUpperCase();
      if (!pn || !tec || !supervisedTechSet.has(tec.toLowerCase())) continue;
      const cantMinima = Number(r[minIdx]) || 0;
      items.push({ pn, tecnico: tec, tipo: String(r[tipoIdx] || 'STOCK FIJO').trim(), cantMinima, unidades: cantMinima, diferencia: 0 });
    }
    const sync = await ReportSyncService.upsertReportDataset('stock_fijo_activo', items, {
      updated_by: authorName,
      archivos_origen: [slot.reportName],
      total_registros: items.length,
      tamaño_kb: sizeKb,
    });
    const status = finalize(items.length, rows.length - dataStartIdx, sync.savedToCloud, `${items.length} cupos (cols. A–D) aplicados.`);
    return {
      status,
      updatedStockFijo: items,
      confirmationMessage: `Confirmado: "${slot.reportName}" cargado (${items.length} cupos de Stock Fijo actualizados en Tablas de Referencia).`,
    };
  }

  // 4. MP PENDIENTES (Live Preventivos)
  if (slot.id.startsWith('mp_pendientes_')) {
    const { rows, headers, dataStartIdx } = await readWorkbookMatrix(file);
    const pedIdx = headers.findIndex((h) => /pedido/i.test(h));
    const lunoIdx = headers.findIndex((h) => /luno|atm|equipo/i.test(h));
    const cliIdx = headers.findIndex((h) => /cliente/i.test(h));
    const dirIdx = headers.findIndex((h) => /direccion/i.test(h));
    const locIdx = headers.findIndex((h) => /localidad/i.test(h));
    const tecIdx = headers.findIndex((h) => /tec|asistio/i.test(h));
    const modIdx = headers.findIndex((h) => /modelo/i.test(h));
    const zonaIdx = headers.findIndex((h) => /^zona$/i.test(h));

    const mpList: MpPendienteDetalle[] = [];
    for (let i = dataStartIdx; i < rows.length; i++) {
      const r = rows[i];
      const pedido = String(r[pedIdx] ?? '').trim();
      const luno = String(r[lunoIdx] ?? '').trim();
      if (!pedido && !luno) continue;
      const rawZona = zonaIdx !== -1 ? String(r[zonaIdx] ?? '').trim() : '';
      const rawLoc = locIdx !== -1 ? String(r[locIdx] ?? '').trim() : '';
      if (slot.id === 'mp_pendientes_suroeste' && !isSuroesteZone(rawZona) && !isSuroesteZone(rawLoc)) continue;
      const tecnico = tecIdx !== -1 ? String(r[tecIdx] || 'SIN ASIGNAR').trim() : 'SIN ASIGNAR';
      const modelo = modIdx !== -1 ? String(r[modIdx] || 'ATM').trim() : 'ATM';
      mpList.push({
        pedido, luno,
        cliente: cliIdx !== -1 ? String(r[cliIdx] || 'Cliente').trim() : 'Cliente',
        direccion: dirIdx !== -1 ? String(r[dirIdx] || '').trim() : '',
        localidad: rawLoc || 'Región Supervisada',
        tecnico, modelo,
        zona: rawZona || (slot.id === 'mp_pendientes_bariloche' ? 'IN BAR' : 'Patagonia'),
        negocio: /smart|gunnebo|inlane|cs\s*10|snbc|glory/i.test(modelo) ? 'Cash Today' : 'ATM',
        fabricante: modelo.split(' ')[0] || 'NCR',
        esSinAsignar: /sin\s*asignar/i.test(tecnico),
      });
    }
    sessionMpBySlot.set(slot.id, mpList);
    const mergedMp = Array.from(sessionMpBySlot.values()).flat();
    const sync = await ReportSyncService.upsertReportDataset(`meta_${slot.id}`, { count: mpList.length }, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: mpList.length, tamaño_kb: sizeKb,
    });
    const status = finalize(mpList.length, rows.length - dataStartIdx, sync.savedToCloud, `${mpList.length} MP pendientes validados.`);
    return {
      status,
      updatedMpPendientes: mergedMp,
      confirmationMessage: `Confirmado: "${slot.reportName}" cargado (${mpList.length} preventivos pendientes integrados al Plan de MP).`,
    };
  }

  // 5. ZONAS TÉCNICOS (Live Reference)
  if (slot.id === 'zonas_tecnicos') {
    const { rows, headers, dataStartIdx } = await readWorkbookMatrix(file);
    const [nomIdx, zonaIdx, regIdx] = [
      headers.findIndex((h) => /nombre|tecnico/i.test(h)),
      headers.findIndex((h) => /zona/i.test(h)),
      headers.findIndex((h) => /region/i.test(h)),
    ];
    const parsedZonas: ZonaTecnicoRef[] = [];
    for (let i = dataStartIdx; i < rows.length; i++) {
      const r = rows[i];
      const nombre = nomIdx !== -1 ? String(r[nomIdx] ?? '').trim() : '';
      if (!nombre) continue;
      const zt = zonaIdx !== -1 ? String(r[zonaIdx] ?? '').trim() : '';
      parsedZonas.push({ nombre, tecnico: nombre, zonaTecnica: zt, codigoZona: zt, region: regIdx !== -1 ? String(r[regIdx] || 'PATAGONIA').trim() : 'PATAGONIA', zonaLocal: zt, subTotal: 0 });
    }
    const sync = await ReportSyncService.upsertReportDataset('meta_zonas_tecnicos', { count: parsedZonas.length }, {
      updated_by: authorName, archivos_origen: [slot.reportName], total_registros: parsedZonas.length, tamaño_kb: sizeKb,
    });
    const status = finalize(parsedZonas.length, rows.length - dataStartIdx, sync.savedToCloud, `${parsedZonas.length} técnicos/zonas verificados.`);
    return {
      status,
      updatedZonasRef: parsedZonas.length > 0 ? parsedZonas : undefined,
      confirmationMessage: `Confirmado: "${slot.reportName}" validado y aplicado (${parsedZonas.length} técnicos supervisados).`,
    };
  }

  // 6. REPORTES HISTÓRICOS / AUDITORÍA / MAESTROS PESADOS
  const full = await readWorkbookMatrix(file);
  const totalDataRows = Math.max(0, full.rows.length - full.dataStartIdx);
  const cierreIdx = full.headers.findIndex((h) => /cod.*cierre|cierre|resolucion/i.test(h));
  const zonaIdx = full.headers.findIndex((h) => /^zona$/i.test(h));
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
    if (slot.id.startsWith('sla_') && cierre && !isSlaValidClosure(cierre)) continue;
    if (slot.id.startsWith('suspendidos_') && cierre && isSuspendidosExcluded(cierre)) { extraAuditCount++; continue; }
    if (slot.id.startsWith('mp_cerrados_') && tasisIdx !== -1) {
      const mins = Number(r[tasisIdx]);
      if (!Number.isNaN(mins) && mins > 0 && isMpTimeDeviation(mins, modIdx !== -1 ? String(r[modIdx] ?? '') : '')) extraAuditCount++;
    }
    validCount++;
  }

  const detailNote = slot.id.startsWith('suspendidos_') && extraAuditCount > 0
    ? `${validCount.toLocaleString('es-AR')} visitas válidas (${extraAuditCount.toLocaleString('es-AR')} TELCA/MONITOREO/DERIV excluidos).`
    : slot.id.startsWith('mp_cerrados_')
    ? `${validCount.toLocaleString('es-AR')} MP cerrados (${extraAuditCount} desvíos TASIS).`
    : `${validCount.toLocaleString('es-AR')} registros válidos auditados.`;

  const sync = await ReportSyncService.upsertReportDataset(`audit_${slot.id}`, { slotId: slot.id, validRecords: validCount, detailNote }, {
    updated_by: authorName, archivos_origen: [slot.reportName], total_registros: validCount, tamaño_kb: sizeKb,
  });
  const status = finalize(validCount, totalDataRows, sync.savedToCloud, detailNote);
  return {
    status,
    confirmationMessage: `Confirmado: "${slot.reportName}" verificado con éxito (${detailNote}) Para regenerar los JSONs estáticos pesados, guardalo en "${slot.localPath}" y ejecutá ACTUALIZAR_PORTAL.bat.`,
  };
}
