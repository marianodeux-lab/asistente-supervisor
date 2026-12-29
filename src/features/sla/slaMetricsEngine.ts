export interface SlaTsTrMetricSummary {
  total: number;
  tsCumplidos: number;
  tsVencidos: number;
  pctTs: number;
  pctTsFuera: number;
  trCumplidos: number;
  trVencidos: number;
  pctTr: number;
  pctTrFuera: number;
  pedidosConExceso: number;
  totalMinutosExcedidos: number;
  totalHorasExcedidas: number;
  promedioHorasPorVencidoTs: number;
}

export interface ParsedExceededSlaTime {
  rawDisplay: string;
  isExceeded: boolean;
  exceededMinutes: number;
  exceededHours: number;
}

export function formatSlaPct(value: number): string {
  return `${(Number(value) || 0).toLocaleString('es-AR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

export function parseSlaComplianceFlag(val: unknown): 0 | 1 | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') {
    if (val === 0) return 0;
    if (val === 1) return 1;
  }
  const norm = String(val).trim().toLowerCase();
  if (!norm) return null;
  if (norm === '0' || norm === 'n' || norm === 'no' || norm === 'false') return 0;
  if (norm === '1' || norm === 's' || norm === 'si' || norm === 'sí' || norm === 'true') return 1;
  const num = Number(norm);
  if (!Number.isNaN(num)) return num === 0 ? 0 : 1;
  return null;
}

export function parseTiempoSlaExcedido(raw: unknown): ParsedExceededSlaTime {
  if (raw === null || raw === undefined || raw === '' || raw === '-') {
    return { rawDisplay: '00:00', isExceeded: false, exceededMinutes: 0, exceededHours: 0 };
  }

  if (typeof raw === 'number') {
    if (raw <= 0) {
      const absSec = Math.round(Math.abs(raw) * 86400);
      const h = String(Math.floor(absSec / 3600)).padStart(2, '0');
      const m = String(Math.floor((absSec % 3600) / 60)).padStart(2, '0');
      const s = String(absSec % 60).padStart(2, '0');
      return {
        rawDisplay: raw === 0 ? '00:00' : `-${h}:${m}:${s}`,
        isExceeded: false,
        exceededMinutes: 0,
        exceededHours: 0,
      };
    }
    const totalSec = Math.round(raw * 86400);
    const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    const mins = totalSec / 60;
    return {
      rawDisplay: `${h}:${m}:${s}`,
      isExceeded: mins > 0,
      exceededMinutes: Number(mins.toFixed(2)),
      exceededHours: Number((mins / 60).toFixed(2)),
    };
  }

  const text = String(raw).trim();
  const isNegative = text.startsWith('-');
  const clean = text.replace(/^[+-]/, '').trim();
  const parts = clean.split(':').map((p) => Number(p));

  if (parts.length >= 2 && parts.every((n) => !Number.isNaN(n))) {
    const h = Math.abs(parts[0] || 0);
    const m = Math.abs(parts[1] || 0);
    const sec = parts.length >= 3 ? Math.abs(parts[2] || 0) : 0;
    const mins = h * 60 + m + sec / 60;
    if (isNegative || mins <= 0) {
      return { rawDisplay: text, isExceeded: false, exceededMinutes: 0, exceededHours: 0 };
    }
    return {
      rawDisplay: text,
      isExceeded: true,
      exceededMinutes: Number(mins.toFixed(2)),
      exceededHours: Number((mins / 60).toFixed(2)),
    };
  }

  return { rawDisplay: text, isExceeded: false, exceededMinutes: 0, exceededHours: 0 };
}

export function computeSlaTsTrSummary(
  items: Array<{
    cumplioTs: 0 | 1 | null;
    cumplioTr: 0 | 1 | null;
    exceededMinutes: number;
  }>
): SlaTsTrMetricSummary {
  let total = 0;
  let tsCumplidos = 0;
  let tsVencidos = 0;
  let trCumplidos = 0;
  let trVencidos = 0;
  let pedidosConExceso = 0;
  let totalMinutosExcedidos = 0;

  for (const it of items) {
    if (it.cumplioTs === null && it.cumplioTr === null) continue;
    total++;
    const ts = it.cumplioTs ?? 1;
    const tr = it.cumplioTr ?? ts;
    if (ts === 1) tsCumplidos++;
    else tsVencidos++;
    if (tr === 1) trCumplidos++;
    else trVencidos++;
    if (it.exceededMinutes > 0 && (ts === 0 || tr === 0)) {
      pedidosConExceso++;
      totalMinutosExcedidos += it.exceededMinutes;
    }
  }

  const pctTs = total > 0 ? Number(((tsCumplidos / total) * 100).toFixed(2)) : 0;
  const pctTsFuera = total > 0 ? Number(((tsVencidos / total) * 100).toFixed(2)) : 0;
  const pctTr = total > 0 ? Number(((trCumplidos / total) * 100).toFixed(2)) : 0;
  const pctTrFuera = total > 0 ? Number(((trVencidos / total) * 100).toFixed(2)) : 0;
  const totalHorasExcedidas = Number((totalMinutosExcedidos / 60).toFixed(1));
  const promedioHorasPorVencidoTs =
    tsVencidos > 0 ? Number((totalHorasExcedidas / tsVencidos).toFixed(1)) : 0;

  return {
    total,
    tsCumplidos,
    tsVencidos,
    pctTs,
    pctTsFuera,
    trCumplidos,
    trVencidos,
    pctTr,
    pctTrFuera,
    pedidosConExceso,
    totalMinutosExcedidos: Math.round(totalMinutosExcedidos),
    totalHorasExcedidas,
    promedioHorasPorVencidoTs,
  };
}

export function combineSlaSummaries(
  a?: SlaTsTrMetricSummary,
  b?: SlaTsTrMetricSummary
): SlaTsTrMetricSummary | undefined {
  if (!a && !b) return undefined;
  if (a && !b) return a;
  if (!a && b) return b;
  const p = a!;
  const s = b!;
  const total = p.total + s.total;
  const tsCumplidos = p.tsCumplidos + s.tsCumplidos;
  const tsVencidos = p.tsVencidos + s.tsVencidos;
  const trCumplidos = p.trCumplidos + s.trCumplidos;
  const trVencidos = p.trVencidos + s.trVencidos;
  const totalMinutosExcedidos = p.totalMinutosExcedidos + s.totalMinutosExcedidos;
  const totalHorasExcedidas = Number((totalMinutosExcedidos / 60).toFixed(1));
  return {
    total,
    tsCumplidos,
    tsVencidos,
    pctTs: total > 0 ? Number(((tsCumplidos / total) * 100).toFixed(2)) : 0,
    pctTsFuera: total > 0 ? Number(((tsVencidos / total) * 100).toFixed(2)) : 0,
    trCumplidos,
    trVencidos,
    pctTr: total > 0 ? Number(((trCumplidos / total) * 100).toFixed(2)) : 0,
    pctTrFuera: total > 0 ? Number(((trVencidos / total) * 100).toFixed(2)) : 0,
    pedidosConExceso: p.pedidosConExceso + s.pedidosConExceso,
    totalMinutosExcedidos,
    totalHorasExcedidas,
    promedioHorasPorVencidoTs:
      tsVencidos > 0 ? Number((totalHorasExcedidas / tsVencidos).toFixed(1)) : 0,
  };
}
