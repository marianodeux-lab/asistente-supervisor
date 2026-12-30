import { isInternalTask, isMtmConcept, isRelevamientoCashToday } from '../../core/orderClassification';
import { Ticket } from '../../types';
import { parseExcelDateTime } from '../../utils/formatters';

/**
 * Regla canónica del vencimiento SLA (definida por el supervisor):
 * - Service Call de Banco Nación → fecha dentro de la columna `Detalle Falla` ("SLA Vence ..." / "Fecha de vencimiento: ...").
 *   Si ahí no hay fecha, se muestra el valor de `Fecha Vto`.
 * - MTM (preventivos) → columna `Fecha Tope` (fecha sin hora: vence al cierre del día).
 * - Resto → columna `Fecha Vto`.
 * - AIEC, Relevamientos Cash Today y tareas internas TAD/PROSEGUR → sin SLA.
 * Crítico = VENCIDO. "Por vencer" = faltan <= 4 h (para anticipar al técnico).
 */
export type SlaExpirationSource =
  | 'DETALLE_FALLA_BNA'
  | 'FECHA_TOPE_MTM'
  | 'FECHA_VTO'
  | 'FECHA_VTO_FALLBACK_BNA'
  | 'SIN_FECHA'
  | 'SIN_SLA';

export type TicketSlaBucket = 'CRITICAL' | 'WARNING' | 'OK' | 'SIN_SLA';

export const SLA_WARNING_HOURS = 4;

export interface ResolvedTicketSla {
  appliesSla: boolean;
  source: SlaExpirationSource;
  sourceLabel: string;
  vtoDate: Date | null;
  formattedVto: string;
  isExpired: boolean;
  diffHours: number | null;
  /** Texto corto para el semáforo: "Vence en 2h 15m" / "Vencido hace 3h". */
  remainingLabel: string;
  badgeTitle: string;
  badgeDesc: string;
  bucket: TicketSlaBucket;
}

const FABRICATED_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

const SPANISH_MONTHS: Record<string, number> = {
  ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4,
  may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8,
  sep: 9, sept: 9, set: 9, septiembre: 9, setiembre: 9,
  oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12,
};

export function isAiecTicket(ticket: Pick<Ticket, 'concepto' | 'esAdicional'>): boolean {
  const cpto = String(ticket.concepto || '').trim().toUpperCase();
  return Boolean(ticket.esAdicional) || cpto === 'AIEC' || cpto.includes('AIEC');
}

export function isBancoNacionClient(cliente?: string | null): boolean {
  const norm = String(cliente ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
  return /\bBANCO\s+(DE\s+LA\s+)?NACION\b|\bBNA\b/.test(norm);
}

/** Service Call (no MTM, no AIEC) de Banco Nación. */
export function isBancoNacionServiceCall(ticket: Pick<Ticket, 'cliente' | 'concepto' | 'esAdicional'>): boolean {
  if (!isBancoNacionClient(ticket.cliente) || isAiecTicket(ticket) || isMtmConcept(ticket.concepto)) return false;
  return !/^(MPR|MP|PREVENTIVO)\b/.test(String(ticket.concepto || '').trim().toUpperCase());
}

function resolveRefYearMonth(refInput?: Date | string | null, fallbackNow: Date = new Date()) {
  if (refInput instanceof Date && !Number.isNaN(refInput.getTime())) {
    return { refYear: refInput.getFullYear(), refMonth: refInput.getMonth() + 1 };
  }
  if (typeof refInput === 'string') {
    const m = refInput.match(/(\d{1,2})\/(\d{1,2})\/(202[4-9]|203[0-9])/);
    if (m) return { refYear: Number(m[3]), refMonth: Number(m[2]) };
  }
  return { refYear: fallbackNow.getFullYear(), refMonth: fallbackNow.getMonth() + 1 };
}

/** Extrae el vencimiento SLA real desde `Detalle Falla` (Banco Nación). */
export function extractBancoNacionSlaFromDetalle(
  detalleFalla?: string | null,
  refDateInput?: Date | string | null,
  now: Date = new Date()
): { date: Date; formatted: string } | null {
  if (!detalleFalla) return null;
  const text = String(detalleFalla).replace(/\u00a0/g, ' ');
  const pad = (n: number) => String(n).padStart(2, '0');

  const longMatch = text.match(
    /fecha\s+de\s+vencimiento\s*:\s*(?:[a-záéíóúüñ]+\.?,?\s*)?(\d{1,2})\s+de\s+([a-záéíóú]+)\.?\s+de\s+(\d{4})\s+(\d{1,2})[:.](\d{2})(?::(\d{2}))?/i
  );
  if (longMatch) {
    const [day, year, hour, min, sec] = [Number(longMatch[1]), Number(longMatch[3]), Number(longMatch[4]), Number(longMatch[5]), Number(longMatch[6] || 0)];
    const monKey = longMatch[2].normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const month = SPANISH_MONTHS[monKey] || SPANISH_MONTHS[monKey.slice(0, 3)];
    if (month && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day, hour, min, sec);
      if (!Number.isNaN(d.getTime())) return { date: d, formatted: `${pad(day)}/${pad(month)}/${year} ${pad(hour)}:${pad(min)}` };
    }
  }

  const shortMatch = text.match(
    /sla(?:\s+vence|\s+vto\.?)?\s*:?\s*(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\s*(?:a\s+las\s+)?(\d{1,2})[:.](\d{2})(?::(\d{2}))?\s*(?:hs\.?)?/i
  );
  if (shortMatch) {
    const [day, month, hour, min, sec] = [Number(shortMatch[1]), Number(shortMatch[2]), Number(shortMatch[4]), Number(shortMatch[5]), Number(shortMatch[6] || 0)];
    const rawYear = shortMatch[3];
    const { refYear, refMonth } = resolveRefYearMonth(refDateInput, now);
    let year = rawYear ? (rawYear.length === 2 ? Number(`20${rawYear}`) : Number(rawYear)) : refYear;
    if (!rawYear) {
      if (refMonth >= 11 && month <= 2) year = refYear + 1;
      else if (refMonth <= 2 && month >= 11) year = refYear - 1;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(year, month - 1, day, hour, min, sec);
      if (!Number.isNaN(d.getTime())) return { date: d, formatted: `${pad(day)}/${pad(month)}/${year} ${pad(hour)}:${pad(min)}` };
    }
  }
  return null;
}

/** `Fecha Tope` (DD/MM/YYYY) → vence al cierre de ese día (23:59). */
function parseFechaTope(raw?: string | null): Date | null {
  const m = String(raw ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 23, 59, 0);
}

function formatDurationDelta(diffMs: number): string {
  const totalMins = Math.max(0, Math.round(Math.abs(diffMs) / 60000));
  const [days, hours, mins] = [Math.floor(totalMins / 1440), Math.floor((totalMins % 1440) / 60), totalMins % 60];
  if (days >= 1) return `${days}d ${hours}h`;
  if (hours >= 1) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins}m`;
}

const SOURCE_LABELS: Record<SlaExpirationSource, string> = {
  DETALLE_FALLA_BNA: 'Columna Detalle Falla (Banco Nación)',
  FECHA_TOPE_MTM: 'Columna Fecha Tope (MTM)',
  FECHA_VTO: 'Columna Fecha Vto',
  FECHA_VTO_FALLBACK_BNA: 'Fecha Vto (Detalle Falla sin fecha SLA)',
  SIN_FECHA: 'Sin fecha de vencimiento',
  SIN_SLA: 'Sin SLA',
};

export function resolveTicketSlaExpiration(ticket: Ticket, now: Date = new Date()): ResolvedTicketSla {
  const noSlaReason = isAiecTicket(ticket)
    ? 'AIEC (contrato, sin SLA)'
    : isRelevamientoCashToday(ticket.cliente)
    ? 'Relevamiento (sin SLA)'
    : isInternalTask(ticket.concepto, ticket.creadoPor)
    ? 'Tarea interna TAD/PROSEGUR (sin SLA)'
    : '';

  if (noSlaReason) {
    return {
      appliesSla: false, source: 'SIN_SLA', sourceLabel: noSlaReason, vtoDate: null,
      formattedVto: 'No aplica', isExpired: false, diffHours: null, remainingLabel: 'Sin SLA',
      badgeTitle: 'No computa para SLA', badgeDesc: 'Orden excluida de penalización SLA', bucket: 'SIN_SLA',
    };
  }

  const rawVto = String(ticket.fechaVencimiento ?? '').trim();
  const vtoFromColumn = rawVto && !FABRICATED_ISO_RE.test(rawVto) ? parseExcelDateTime(rawVto) : null;

  let vtoDate: Date | null = null;
  let source: SlaExpirationSource = 'SIN_FECHA';

  if (isMtmConcept(ticket.concepto)) {
    vtoDate = parseFechaTope(ticket.fechaTope);
    if (vtoDate) source = 'FECHA_TOPE_MTM';
  } else if (isBancoNacionServiceCall(ticket)) {
    const bna = extractBancoNacionSlaFromDetalle(ticket.detalleFalla, ticket.fCoorDate, now);
    if (bna) { vtoDate = bna.date; source = 'DETALLE_FALLA_BNA'; }
    else if (vtoFromColumn) { vtoDate = vtoFromColumn; source = 'FECHA_VTO_FALLBACK_BNA'; }
  }
  if (!vtoDate && vtoFromColumn) { vtoDate = vtoFromColumn; source = 'FECHA_VTO'; }

  const pct = Number(ticket.slaPorcentaje) || 0;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (!vtoDate || Number.isNaN(vtoDate.getTime())) {
    const isExpired = pct >= 100;
    return {
      appliesSla: true, source: 'SIN_FECHA', sourceLabel: SOURCE_LABELS.SIN_FECHA, vtoDate: null,
      formattedVto: 'Sin fecha informada', isExpired, diffHours: null,
      remainingLabel: isExpired ? 'Vencido' : `${pct}% consumido`,
      badgeTitle: isExpired ? 'SLA Vencido (100%)' : `${pct}% SLA consumido`,
      badgeDesc: 'El reporte no trae fecha de vencimiento para este pedido',
      bucket: isExpired ? 'CRITICAL' : pct >= 85 ? 'WARNING' : 'OK',
    };
  }

  const isMtmTope = source === 'FECHA_TOPE_MTM';
  const formattedVto = isMtmTope
    ? `${pad(vtoDate.getDate())}/${pad(vtoDate.getMonth() + 1)}/${vtoDate.getFullYear()} (fin del día)`
    : `${pad(vtoDate.getDate())}/${pad(vtoDate.getMonth() + 1)}/${vtoDate.getFullYear()} ${pad(vtoDate.getHours())}:${pad(vtoDate.getMinutes())} hs`;
  const diffMs = vtoDate.getTime() - now.getTime();
  const diffHours = Number((diffMs / 3600000).toFixed(2));
  const isExpired = diffMs <= 0;
  const delta = formatDurationDelta(diffMs);
  const bucket: TicketSlaBucket = isExpired ? 'CRITICAL' : diffHours <= SLA_WARNING_HOURS ? 'WARNING' : 'OK';

  return {
    appliesSla: true, source, sourceLabel: SOURCE_LABELS[source], vtoDate, formattedVto, isExpired, diffHours,
    remainingLabel: isExpired ? `Vencido hace ${delta}` : `Vence en ${delta}`,
    badgeTitle: isExpired ? `SLA Vencido hace ${delta}` : `Vence en ${delta}`,
    badgeDesc: isExpired ? `Venció el ${formattedVto}` : `Vence el ${formattedVto}`,
    bucket,
  };
}
