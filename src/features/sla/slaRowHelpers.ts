import { countsForSla } from '../../core/orderClassification';
import { matchesSlaClosureMode, SlaClosureFilterMode } from '../../core/reportRules';
import { isSupervisedTechnician, isUnassignedTechLabel } from '../../core/supervisedTechnicians';
import { AnalisisRow, SlaCausalidadAuditItem } from '../../types';
import {
  computeSlaTsTrSummary,
  parseSlaComplianceFlag,
  parseTiempoSlaExcedido,
  SlaTsTrMetricSummary,
} from './slaMetricsEngine';

function hasSupervisedTechOnRow(r: AnalisisRow): boolean {
  const primary = String(r['TECNICO ASISTIO'] || r['Tecnico Asig'] || '').trim();
  const fallback = String(r['TECNICO ZONA'] || r['Tecnico Zona'] || '').trim();
  if (!isUnassignedTechLabel(primary)) {
    return isSupervisedTechnician(primary);
  }
  if (!isUnassignedTechLabel(fallback)) {
    return isSupervisedTechnician(fallback);
  }
  return false;
}

export function filterAnalisisRowsToSupervised(
  rows: AnalisisRow[],
  mode: 'FIELD_OR_SLA' | 'SLA' | 'TELCA' = 'FIELD_OR_SLA',
  slaClosureMode: SlaClosureFilterMode = 'TODOS_SLA'
): AnalisisRow[] {
  return rows.filter((r) => {
    if (mode === 'TELCA') {
      const tz = String(r['TECNICO ZONA'] || r['Tecnico Zona'] || '').trim();
      return isUnassignedTechLabel(tz) || isSupervisedTechnician(tz);
    }

    if (!hasSupervisedTechOnRow(r)) {
      return false;
    }

    if (mode === 'SLA') {
      const cod = r['CODIGO CIERRE'] ?? (r as any)['Cod Cierre'] ?? '';
      if (!matchesSlaClosureMode(cod, slaClosureMode)) {
        return false;
      }
      if (
        !countsForSla({
          cliente: r.CLIENTE || r.Cliente,
          concepto: r['CONCEPTO LLAMADA'] || (r as any).Tipo,
          creadoPor: (r as any)['CREADO POR'],
        })
      ) {
        return false;
      }
    }

    return true;
  });
}

export function filterCausalidadesToSupervised(
  items: SlaCausalidadAuditItem[],
  slaClosureMode: SlaClosureFilterMode = 'TODOS_SLA'
): SlaCausalidadAuditItem[] {
  return items.filter((it) => {
    const supervised = !isUnassignedTechLabel(it.tecnicoAsig)
      ? isSupervisedTechnician(it.tecnicoAsig)
      : isSupervisedTechnician(it.tecnicoZona);
    if (!supervised) return false;
    if (it.codCierre && !matchesSlaClosureMode(it.codCierre, slaClosureMode)) {
      return false;
    }
    return true;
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
