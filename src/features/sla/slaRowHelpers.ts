import { isSupervisedTechnician, isUnassignedTechLabel } from '../../core/supervisedTechnicians';
import { AnalisisRow, SlaCausalidadAuditItem } from '../../types';
import {
  computeSlaTsTrSummary,
  parseSlaComplianceFlag,
  parseTiempoSlaExcedido,
  SlaTsTrMetricSummary,
} from './slaMetricsEngine';

export function filterAnalisisRowsToSupervised(
  rows: AnalisisRow[],
  mode: 'FIELD_OR_SLA' | 'TELCA' = 'FIELD_OR_SLA'
): AnalisisRow[] {
  return rows.filter((r) => {
    if (mode === 'TELCA') {
      const tz = String(r['TECNICO ZONA'] || r['Tecnico Zona'] || '').trim();
      return isUnassignedTechLabel(tz) || isSupervisedTechnician(tz);
    }
    const primary = String(r['TECNICO ASISTIO'] || r['Tecnico Asig'] || '').trim();
    const fallback = String(r['TECNICO ZONA'] || r['Tecnico Zona'] || '').trim();
    if (!isUnassignedTechLabel(primary)) {
      return isSupervisedTechnician(primary);
    }
    if (!isUnassignedTechLabel(fallback)) {
      return isSupervisedTechnician(fallback);
    }
    return false;
  });
}

export function filterCausalidadesToSupervised(
  items: SlaCausalidadAuditItem[]
): SlaCausalidadAuditItem[] {
  return items.filter((it) => {
    if (!isUnassignedTechLabel(it.tecnicoAsig)) {
      return isSupervisedTechnician(it.tecnicoAsig);
    }
    return isSupervisedTechnician(it.tecnicoZona);
  });
}

export function computeSummaryFromAnalisisRows(rows: AnalisisRow[]): SlaTsTrMetricSummary {
  const mapped = rows.map((r) => {
    const rawTs =
      r['Cumplio SLA TS'] !== undefined
        ? r['Cumplio SLA TS']
        : r['CUMPLIO SLA'] !== undefined
        ? r['CUMPLIO SLA']
        : (r as any).cumplioSla;
    const rawTr =
      r['Cumplio SLA TR'] !== undefined
        ? r['Cumplio SLA TR']
        : r['CUMPLIO SLA TR'] !== undefined
        ? r['CUMPLIO SLA TR']
        : rawTs;

    const cumplioTs = parseSlaComplianceFlag(rawTs);
    const cumplioTr = parseSlaComplianceFlag(rawTr);

    let exceededMinutes = 0;
    if (typeof r['MINUTOS SLA EXCEDIDO'] === 'number') {
      exceededMinutes = Math.max(0, r['MINUTOS SLA EXCEDIDO']);
    } else {
      const rawExc = r['Tiempo SLA Exededido'] ?? r['TIEMPO SLA EXCEDIDO'] ?? null;
      exceededMinutes = parseTiempoSlaExcedido(rawExc).exceededMinutes;
    }

    return { cumplioTs, cumplioTr, exceededMinutes };
  });

  return computeSlaTsTrSummary(mapped);
}
