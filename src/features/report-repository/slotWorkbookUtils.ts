import * as XLSX from 'xlsx';
import {
  BaseInstaladaClienteRow,
  EquipoCronico,
  MpPendienteDetalle,
  SolicitudesStockState,
  StockAuditoriaState,
  StockFijoItem,
  StockRegionalItem,
  Ticket,
  ZonaTecnicoRef,
} from '../../types';
import { ReportSlotDefinition } from './reportCatalog';

export interface ReportSlotStatus {
  slotId: string;
  fileName: string;
  loadedAt: string;
  validRecords: number;
  totalRowsRead: number;
  sizeLabel: string;
  savedToCloud: boolean;
  detailNote: string;
}

export interface SlotProcessOutcome {
  status: ReportSlotStatus;
  confirmationMessage: string;
  updatedTickets?: Ticket[];
  updatedStockAuditoria?: StockAuditoriaState;
  updatedStockFijo?: StockFijoItem[];
  updatedMpPendientes?: MpPendienteDetalle[];
  updatedZonasRef?: ZonaTecnicoRef[];
  updatedCronicos?: EquipoCronico[];
  updatedBaseClientes?: BaseInstaladaClienteRow[];
  updatedStockRegional?: StockRegionalItem[];
  updatedSolicitudesStock?: SolicitudesStockState;
}

const SLOTS_STATUS_STORAGE_KEY = 'stp_report_slots_status_v1';

export function loadPersistedSlotStatuses(): Record<string, ReportSlotStatus> {
  try {
    const raw = localStorage.getItem(SLOTS_STATUS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function persistSlotStatus(status: ReportSlotStatus): Record<string, ReportSlotStatus> {
  const current = loadPersistedSlotStatuses();
  const next = { ...current, [status.slotId]: status };
  try {
    localStorage.setItem(SLOTS_STATUS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota issues on lightweight metadata
  }
  return next;
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function countTextHeaderCells(row: any[]): { nonEmpty: number; textCells: number } {
  let nonEmpty = 0;
  let textCells = 0;
  for (const cell of row || []) {
    const s = String(cell ?? '').trim();
    if (!s) continue;
    nonEmpty++;
    const normalizedNumeric = s.replace(/[%,$]/g, '').trim();
    if (typeof cell === 'string' && Number.isNaN(Number(normalizedNumeric))) {
      textCells++;
    }
  }
  return { nonEmpty, textCells };
}

export async function readWorkbookMatrix(
  file: File,
  maxRows?: number
): Promise<{ wb: XLSX.WorkBook; rows: any[][]; headers: string[]; dataStartIdx: number }> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(buffer), {
    type: 'array',
    ...(maxRows ? { sheetRows: maxRows } : {}),
  });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rows: any[][] = XLSX.utils.sheet_to_json(firstSheet, { header: 1, defval: '' });
  if (!rows || rows.length < 2) {
    throw new Error(`El archivo "${file.name}" está vacío o no contiene filas legibles.`);
  }

  // Detect true table header row (skips 2-5 cell summary headers like Reporte SLA rows 1-4)
  let headerIdx = 0;
  let bestTextCells = -1;
  const scanLimit = Math.min(15, rows.length);
  for (let i = 0; i < scanLimit; i++) {
    const { nonEmpty, textCells } = countTextHeaderCells(rows[i] || []);
    if (nonEmpty < 3) continue;
    if (bestTextCells === -1) {
      headerIdx = i;
      bestTextCells = textCells;
    } else if (textCells >= Math.max(6, bestTextCells + 3)) {
      headerIdx = i;
      bestTextCells = textCells;
    }
  }

  const headers = (rows[headerIdx] || []).map((h) => String(h ?? '').trim());
  return { wb, rows, headers, dataStartIdx: headerIdx + 1 };
}

export function assertHeadersMatch(
  slot: ReportSlotDefinition,
  fileName: string,
  headers: string[],
  sheetNames: string[]
): void {
  // For Stock Fijo Asignado, strictly inspect Columns A-D and ignore E+
  const scopedHeaders =
    slot.id === 'stock_fijo_asignado' ? headers.slice(0, 4) : headers;
  const cleanHeaders = scopedHeaders.map((h) => String(h ?? '').trim()).filter(Boolean);
  const cleanSheets = sheetNames.map((s) => String(s ?? '').trim()).filter(Boolean);
  const joined = `${cleanHeaders.join(' | ')} | ${cleanSheets.join(' | ')}`;

  const ok = slot.requiredHeaderPatterns.every(
    (rx) =>
      cleanHeaders.some((h) => rx.test(h)) ||
      cleanSheets.some((s) => rx.test(s)) ||
      rx.test(joined)
  );
  if (!ok) {
    throw new Error(
      `El archivo "${fileName}" no coincide con las columnas esperadas de "${slot.reportName}". Verifica haber seleccionado el reporte correcto.`
    );
  }
}
