import { isSuroesteZone } from '../../core/reportRules';
import { isSupervisedTechnician, isUnassignedTechLabel } from '../../core/supervisedTechnicians';
import {
  combineSlaSummaries,
  computeSlaTsTrSummary,
  parseSlaComplianceFlag,
  parseTiempoSlaExcedido,
  SlaTsTrMetricSummary,
} from './slaMetricsEngine';

export interface RegionalSlaOfficialBundle {
  updatedAt: string;
  source: 'ETL' | 'LIVE_UPLOAD';
  patagonia?: SlaTsTrMetricSummary;
  suroeste?: SlaTsTrMetricSummary;
  consolidado?: SlaTsTrMetricSummary;
}

const LIVE_SLA_STORAGE_KEY = 'stp_live_sla_metrics_v1';
export const LIVE_SLA_UPDATED_EVENT = 'stp-live-sla-updated';

export function loadLiveSlaBundle(): RegionalSlaOfficialBundle | null {
  try {
    const raw = localStorage.getItem(LIVE_SLA_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as RegionalSlaOfficialBundle) : null;
  } catch {
    return null;
  }
}

export function parseAndPersistLiveSlaUpload(params: {
  slotId: 'sla_patagonia' | 'sla_suroeste';
  rows: any[][];
  headers: string[];
  dataStartIdx: number;
}): { summary: SlaTsTrMetricSummary; supervisedRowsCount: number } {
  const { slotId, rows, headers, dataStartIdx } = params;
  const isSuroeste = slotId === 'sla_suroeste';
  const pedIdx = headers.findIndex((h) => /^pedido$/i.test(h) || /pedido/i.test(h));
  const tsIdx = headers.findIndex((h) => /cumplio\s*sla\s*ts/i.test(h));
  const trIdx = headers.findIndex((h) => /cumplio\s*sla\s*tr/i.test(h));
  const excIdx = headers.findIndex((h) => /tiempo\s*sla\s*ex/i.test(h));
  const zonaIdx = headers.findIndex((h) => /^zona$/i.test(h));
  const tecAsigIdx = headers.findIndex((h) => /tecnico\s*asig/i.test(h));
  const tecZonaIdx = headers.findIndex((h) => /tecnico\s*zona/i.test(h));

  const metricRows: Array<{ cumplioTs: 0 | 1 | null; cumplioTr: 0 | 1 | null; exceededMinutes: number }> = [];
  let supervisedRowsCount = 0;

  for (let i = dataStartIdx; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const ped = pedIdx !== -1 ? String(r[pedIdx] ?? '').trim() : '';
    if (!ped || ped.toLowerCase().includes('total')) continue;

    const zona = zonaIdx !== -1 ? String(r[zonaIdx] ?? '').trim() : '';
    if (isSuroeste && !isSuroesteZone(zona)) continue;

    const cumplioTs = tsIdx !== -1 ? parseSlaComplianceFlag(r[tsIdx]) : null;
    const cumplioTr = trIdx !== -1 ? parseSlaComplianceFlag(r[trIdx]) : null;
    if (cumplioTs === null && cumplioTr === null) continue;

    const parsedExc = excIdx !== -1 ? parseTiempoSlaExcedido(r[excIdx]) : parseTiempoSlaExcedido(null);
    metricRows.push({ cumplioTs, cumplioTr, exceededMinutes: parsedExc.exceededMinutes });

    const tecA = tecAsigIdx !== -1 ? String(r[tecAsigIdx] ?? '').trim() : '';
    const tecZ = tecZonaIdx !== -1 ? String(r[tecZonaIdx] ?? '').trim() : '';
    const isSup = !isUnassignedTechLabel(tecA)
      ? isSupervisedTechnician(tecA)
      : isSupervisedTechnician(tecZ);
    if (isSup) supervisedRowsCount++;
  }

  const summary = computeSlaTsTrSummary(metricRows);
  const nowStr = new Date().toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
  const current = loadLiveSlaBundle() || { updatedAt: nowStr, source: 'LIVE_UPLOAD' as const };
  const next: RegionalSlaOfficialBundle = {
    ...current,
    updatedAt: nowStr,
    source: 'LIVE_UPLOAD',
    ...(isSuroeste ? { suroeste: summary } : { patagonia: summary }),
  };
  next.consolidado = combineSlaSummaries(next.patagonia, next.suroeste);

  try {
    localStorage.setItem(LIVE_SLA_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(LIVE_SLA_UPDATED_EVENT));
  } catch {
    // Ignore storage quota issues
  }

  return { summary, supervisedRowsCount };
}
