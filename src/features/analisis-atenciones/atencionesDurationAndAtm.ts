/**
 * Utilidades modulares para Análisis de Atenciones (Reporte Suspendidos y TELCA)
 * y búsqueda dedicada exclusivamente por N° de ATM (Luno).
 */

/**
 * Filtra exclusivamente por la columna N° de ATM / Luno.
 * Evita falsos positivos con números de calle, N° de Pedido, repuestos u observaciones.
 */
export function matchesDedicatedAtmSearch(atmValue: unknown, atmQuery: string): boolean {
  const rawQuery = String(atmQuery ?? '')
    .trim()
    .replace(/^(#|eq:?|atm:?)\s*/i, '')
    .toLowerCase();
  if (!rawQuery) return true;

  const rawAtm = String(atmValue ?? '').trim().toLowerCase();
  if (!rawAtm || rawAtm === '-') return false;

  const cleanAtmNoZeros = rawAtm.replace(/^0+/, '') || '0';
  const cleanQueryNoZeros = rawQuery.replace(/^0+/, '') || '0';

  if (rawAtm === rawQuery || cleanAtmNoZeros === cleanQueryNoZeros) {
    return true;
  }

  return rawAtm.includes(rawQuery);
}

/**
 * Parsea una cadena de fecha ("DD/MM/YYYY", "DD/MM/YYYY HH:mm(:ss)" o ISO)
 * indicando si incluye horario explícito para cálculo preciso en horas vs días.
 */
export function parseAtencionDateTime(raw: unknown): { date: Date; hasTime: boolean } | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s || s === '-') return null;

  const dmyMatch = s.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/
  );
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]);
    const rawYear = dmyMatch[3];
    const year = rawYear.length === 2 ? Number(`20${rawYear}`) : Number(rawYear);
    const hasTime = dmyMatch[4] !== undefined && dmyMatch[5] !== undefined;
    const hour = hasTime ? Number(dmyMatch[4]) : 0;
    const min = hasTime ? Number(dmyMatch[5]) : 0;
    const sec = dmyMatch[6] ? Number(dmyMatch[6]) : 0;

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31 && year >= 2000) {
      const d = new Date(year, month - 1, day, hour, min, sec);
      if (!Number.isNaN(d.getTime())) return { date: d, hasTime };
    }
  }

  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2}))?)?/);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const hasTime = isoMatch[4] !== undefined && isoMatch[5] !== undefined;
    const hour = hasTime ? Number(isoMatch[4]) : 0;
    const min = hasTime ? Number(isoMatch[5]) : 0;
    const sec = isoMatch[6] ? Number(isoMatch[6]) : 0;
    const d = new Date(year, month - 1, day, hour, min, sec);
    if (!Number.isNaN(d.getTime())) return { date: d, hasTime };
  }

  return null;
}

export interface ClosureDurationResult {
  label: string;
  hours: number | null;
  days: number | null;
  tone: 'fast' | 'normal' | 'slow' | 'none';
}

/**
 * Calcula cuánto tardó en cerrarse (o suspenderse) el pedido desde Fecha Alta hasta Fecha Fin.
 * - Si hay hora en Fecha Alta y Fecha Fin: muestra horas/minutos exactos ("3h 40m", "1d 6h").
 * - Si el reporte histórico solo trae fecha sin hora: muestra días corridos ("< 24 hs", "1 día", "4 días").
 */
export function computeClosureDuration(
  fechaAltaRaw: unknown,
  fechaFinRaw: unknown
): ClosureDurationResult {
  const alta = parseAtencionDateTime(fechaAltaRaw);
  const fin = parseAtencionDateTime(fechaFinRaw);

  if (!alta || !fin) {
    return { label: '-', hours: null, days: null, tone: 'none' };
  }

  if (alta.hasTime && fin.hasTime) {
    const diffMs = fin.date.getTime() - alta.date.getTime();
    if (diffMs < 0) return { label: '-', hours: null, days: null, tone: 'none' };
    const totalMins = Math.round(diffMs / 60000);
    const totalHours = Number((diffMs / 3600000).toFixed(2));
    const days = Math.floor(totalMins / 1440);
    const remHours = Math.floor((totalMins % 1440) / 60);
    const remMins = totalMins % 60;

    let label = '';
    if (days >= 1) {
      label = remHours > 0 ? `${days}d ${remHours}h` : `${days} ${days === 1 ? 'día' : 'días'}`;
    } else if (remHours >= 1) {
      label = remMins > 0 ? `${remHours}h ${String(remMins).padStart(2, '0')}m` : `${remHours} hs`;
    } else {
      label = `${Math.max(1, remMins)} min`;
    }

    const tone = totalHours <= 24 ? 'fast' : totalHours <= 72 ? 'normal' : 'slow';
    return { label, hours: totalHours, days: Number((totalHours / 24).toFixed(1)), tone };
  }

  const altaUtc = Date.UTC(alta.date.getFullYear(), alta.date.getMonth(), alta.date.getDate());
  const finUtc = Date.UTC(fin.date.getFullYear(), fin.date.getMonth(), fin.date.getDate());
  const diffDays = Math.round((finUtc - altaUtc) / 86400000);

  if (diffDays < 0) {
    return { label: '-', hours: null, days: null, tone: 'none' };
  }
  if (diffDays === 0) {
    return { label: '< 24 hs', hours: 12, days: 0, tone: 'fast' };
  }
  if (diffDays === 1) {
    return { label: '1 día (24h)', hours: 24, days: 1, tone: 'fast' };
  }
  const tone = diffDays <= 3 ? 'normal' : 'slow';
  return { label: `${diffDays} días`, hours: diffDays * 24, days: diffDays, tone };
}

/** Calcula resumen de tiempos de cierre y desglose COMPL vs Suspensiones (PPR/PCSI/PCCV). */
export function computeSuspendidosClosureKpi(rows: Record<string, any>[]): {
  avgLabel: string;
  complCount: number;
  suspCount: number;
} {
  let totalDays = 0;
  let validCount = 0;
  let complCount = 0;
  let suspCount = 0;

  for (const r of rows) {
    const cod = String(r['CODIGO CIERRE'] || r['Cod Cierre'] || r.CODIGOCIERRE || '').trim().toUpperCase();
    if (cod === 'COMPL') complCount++;
    else if (cod) suspCount++;

    const alta = r['FECHA ALTA'] || r['MARCA ALTA'] || r['Fecha Alta'] || r.FECHAALTA;
    const fin = r['FECHA FIN'] || r['MARCA FIN'] || r['Fecha Fin'] || r.FECHAFIN;
    const dur = computeClosureDuration(alta, fin);
    if (dur.days !== null) {
      totalDays += dur.days;
      validCount++;
    }
  }

  if (validCount === 0) {
    return { avgLabel: 'S/D', complCount, suspCount };
  }
  const avgDays = totalDays / validCount;
  const avgLabel =
    avgDays < 1
      ? `${Math.max(1, Math.round(avgDays * 24))} hs prom.`
      : `${avgDays.toFixed(1).replace('.', ',')} días`;
  return { avgLabel, complCount, suspCount };
}

/** Renombra claves heredadas "MARCA *" por "FECHA *" para modales y exportación CSV. */
export function formatAtencionFieldLabel(key: string): string {
  if (key === 'MARCA ALTA') return 'FECHA ALTA';
  if (key === 'MARCA INICIO') return 'FECHA INICIO';
  if (key === 'MARCA FIN') return 'FECHA FIN';
  return key;
}
