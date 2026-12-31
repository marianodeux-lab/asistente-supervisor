import { AnalisisRow } from '../../types';
import {
  CompactBaseEquipoRow,
  MonthlyBaseCatalog,
  MonthlyBaseSnapshot,
} from '../report-repository/baseInstaladaMonthParser';

export const FAB_TYPE_LABEL: Record<string, string> = {
  SNBC: 'CTD (Cash Today)',
  'GRG Banking': 'ATM & Recicladores',
  'Diebold Nixdorf': 'ATM Opteva',
  CIMA: 'CTD (Buzoneras)',
  GLORY: 'CTD P500 / P1000',
  Wincor: 'ATM CS / TDE',
  Gunnebo: 'CTD Cash Today',
  'Prosegur CRP': 'Control Asistencia CRP',
};

export function normalizeLunoKey(raw: unknown): string {
  return String(raw ?? '').trim().toUpperCase();
}

export function stripLeadingZeros(key: string): string {
  return key.replace(/^0+/, '') || key;
}

export function extractRowMonthNum(row: AnalisisRow): number {
  const explicit = Number(row.Mes);
  if (explicit >= 1 && explicit <= 12) return explicit;
  const dateStr = String(
    row['FECHA FIN'] || row['MARCA FIN'] || row['MARCA ALTA'] || row['Fecha Alta'] || ''
  );
  const m = dateStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const mm = Number(m[2]);
    if (mm >= 1 && mm <= 12) return mm;
  }
  return 0;
}

export function buildLunoLookup(equipos: CompactBaseEquipoRow[]): Map<string, CompactBaseEquipoRow> {
  const map = new Map<string, CompactBaseEquipoRow>();
  for (const eq of equipos) {
    const k = normalizeLunoKey(eq.atm);
    if (!k) continue;
    map.set(k, eq);
    const stripped = stripLeadingZeros(k);
    if (stripped && !map.has(stripped)) map.set(stripped, eq);
  }
  return map;
}

export function lookupEquipoByLuno(
  map: Map<string, CompactBaseEquipoRow>,
  rawLuno: unknown
): CompactBaseEquipoRow | undefined {
  const k = normalizeLunoKey(rawLuno);
  if (!k) return undefined;
  return map.get(k) || map.get(stripLeadingZeros(k));
}

export function pickClosestSnapshot(
  catalog: MonthlyBaseCatalog,
  targetMonth: number
): MonthlyBaseSnapshot | null {
  const exact = catalog[String(targetMonth)];
  if (exact) return exact;
  const keys = Object.keys(catalog)
    .map(Number)
    .filter((n) => n >= 1 && n <= 12)
    .sort((a, b) => Math.abs(a - targetMonth) - Math.abs(b - targetMonth) || b - a);
  return keys.length > 0 ? catalog[String(keys[0])] : null;
}
