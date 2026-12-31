export type CargaPeriodoKey = 'ALL' | 'ULT_4_SEM' | 'S1' | 'S2' | 'T1' | 'T2' | 'T3' | 'T4';

export interface PeriodoOption {
  key: CargaPeriodoKey;
  label: string;
  months: number[];
}

export const MESES_2026: ReadonlyArray<{ num: number; nombre: string; corto: string }> = [
  { num: 1, nombre: 'Enero', corto: 'Ene' },
  { num: 2, nombre: 'Febrero', corto: 'Feb' },
  { num: 3, nombre: 'Marzo', corto: 'Mar' },
  { num: 4, nombre: 'Abril', corto: 'Abr' },
  { num: 5, nombre: 'Mayo', corto: 'May' },
  { num: 6, nombre: 'Junio', corto: 'Jun' },
  { num: 7, nombre: 'Julio', corto: 'Jul' },
  { num: 8, nombre: 'Agosto', corto: 'Ago' },
  { num: 9, nombre: 'Septiembre', corto: 'Sep' },
  { num: 10, nombre: 'Octubre', corto: 'Oct' },
  { num: 11, nombre: 'Noviembre', corto: 'Nov' },
  { num: 12, nombre: 'Diciembre', corto: 'Dic' },
];

export const CARGA_PERIODOS: ReadonlyArray<PeriodoOption> = [
  { key: 'ALL', label: 'Anual 2026', months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { key: 'ULT_4_SEM', label: 'Últimas 4 Semanas', months: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
  { key: 'S1', label: '1° Semestre (Ene–Jun)', months: [1, 2, 3, 4, 5, 6] },
  { key: 'S2', label: '2° Semestre (Jul–Dic)', months: [7, 8, 9, 10, 11, 12] },
  { key: 'T1', label: '1° Trimestre (Ene–Mar)', months: [1, 2, 3] },
  { key: 'T2', label: '2° Trimestre (Abr–Jun)', months: [4, 5, 6] },
  { key: 'T3', label: '3° Trimestre (Jul–Sep)', months: [7, 8, 9] },
  { key: 'T4', label: '4° Trimestre (Oct–Dic)', months: [10, 11, 12] },
];

/** Calcula semana ISO-8601 real para cualquier fecha (ej. 31/12/2026 -> Semana 53 de 2026). */
export function getISOWeekInfo(date: Date = new Date()): { week: number; isoYear: number; formattedDate: string } {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const isoYear = d.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  const pad = (n: number) => String(n).padStart(2, '0');
  const formattedDate = `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${date.getFullYear()}`;
  return { week, isoYear, formattedDate };
}

/** Obtiene rango Lunes–Domingo y mes ISO principal (por el jueves ISO) de una semana del año. */
export function getIsoWeekCalendarMeta(week: number, year = 2026): {
  week: number;
  mesNum: number;
  mesNombre: string;
  rangeShort: string;
} {
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() || 7;
  const week1Monday = new Date(jan4);
  week1Monday.setUTCDate(jan4.getUTCDate() - jan4Day + 1);

  const monday = new Date(week1Monday);
  monday.setUTCDate(week1Monday.getUTCDate() + (week - 1) * 7);

  const thursday = new Date(monday);
  thursday.setUTCDate(monday.getUTCDate() + 3);

  const sunday = new Date(monday);
  sunday.setUTCDate(monday.getUTCDate() + 6);

  const thursdayYear = thursday.getUTCFullYear();
  const mesNum = thursdayYear < year ? 1 : thursdayYear > year ? 12 : thursday.getUTCMonth() + 1;
  const mesNombre = MESES_2026.find((m) => m.num === mesNum)?.nombre || 'Diciembre';

  const pad = (n: number) => String(n).padStart(2, '0');
  const rangeShort = `${pad(monday.getUTCDate())}/${pad(monday.getUTCMonth() + 1)}–${pad(sunday.getUTCDate())}/${pad(sunday.getUTCMonth() + 1)}`;

  return { week, mesNum, mesNombre, rangeShort };
}

/** Resuelve las semanas válidas según la jerarquía interdependiente Período -> Mes -> Semana. */
export function resolveActiveWeeksForFilters(params: {
  allWeeks: number[];
  periodo: CargaPeriodoKey;
  mes: number | 'ALL';
  semana: number | 'ALL';
  currentWeek: number;
  year?: number;
}): {
  monthsInPeriod: ReadonlyArray<{ num: number; nombre: string; corto: string }>;
  weeksInScope: number[];
  effectiveWeeks: number[];
  scopeLabel: string;
} {
  const { allWeeks, periodo, mes, semana, currentWeek, year = 2026 } = params;
  const sortedDesc = [...allWeeks].sort((a, b) => b - a);
  const anchorWeek = sortedDesc.includes(currentWeek) ? currentWeek : (sortedDesc[0] || 53);

  let periodWeeks: number[];
  if (periodo === 'ULT_4_SEM') {
    periodWeeks = sortedDesc.filter((w) => w <= anchorWeek).slice(0, 4);
  } else {
    const pObj = CARGA_PERIODOS.find((p) => p.key === periodo) || CARGA_PERIODOS[0];
    const allowedMonths = new Set(pObj.months);
    periodWeeks = sortedDesc.filter((w) => allowedMonths.has(getIsoWeekCalendarMeta(w, year).mesNum));
  }

  const monthSetInPeriod = new Set(periodWeeks.map((w) => getIsoWeekCalendarMeta(w, year).mesNum));
  const monthsInPeriod = MESES_2026.filter((m) => monthSetInPeriod.has(m.num));

  const weeksInScope =
    mes === 'ALL'
      ? periodWeeks
      : periodWeeks.filter((w) => getIsoWeekCalendarMeta(w, year).mesNum === mes);

  const effectiveWeeks =
    semana !== 'ALL' && weeksInScope.includes(semana)
      ? [semana]
      : weeksInScope;

  let scopeLabel = CARGA_PERIODOS.find((p) => p.key === periodo)?.label || 'Anual 2026';
  if (semana !== 'ALL' && effectiveWeeks.length === 1) {
    const meta = getIsoWeekCalendarMeta(semana, year);
    scopeLabel = `Semana ${semana} (${meta.rangeShort} • ${meta.mesNombre})`;
  } else if (mes !== 'ALL') {
    const mName = MESES_2026.find((m) => m.num === mes)?.nombre || '';
    scopeLabel = `${mName} ${year} (${effectiveWeeks.length} sem.)`;
  }

  return { monthsInPeriod, weeksInScope, effectiveWeeks, scopeLabel };
}
