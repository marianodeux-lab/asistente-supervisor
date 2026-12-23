import * as XLSX from 'xlsx';
import {
  MpPendienteDetalle,
  StockAuditoriaState,
  StockFijoItem,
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

  let headerIdx = 0;
  for (let i = 0; i < Math.min(12, rows.length); i++) {
    const nonEmpty = (rows[i] || []).filter((c) => String(c).trim().length > 0);
    if (nonEmpty.length >= 3) {
      headerIdx = i;
      break;
    }
  }
  const headers = (rows[headerIdx] || []).map((h) => String(h || '').trim());
  return { wb, rows, headers, dataStartIdx: headerIdx + 1 };
}

export function assertHeadersMatch(
  slot: ReportSlotDefinition,
  fileName: string,
  headers: string[],
  sheetNames: string[]
): void {
  const joined = `${headers.join(' | ')} | ${sheetNames.join(' | ')}`;
  const ok = slot.requiredHeaderPatterns.every((rx) => rx.test(joined));
  if (!ok) {
    throw new Error(
      `El archivo "${fileName}" no coincide con las columnas esperadas de "${slot.reportName}". Verifica haber seleccionado el reporte correcto.`
    );
  }
}
