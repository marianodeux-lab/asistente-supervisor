import * as XLSX from 'xlsx';
import { resolveEquipmentTaxonomy } from '../../core/fuenteDeVerdad';
import { isSuroesteZone } from '../../core/reportRules';
import {
  findSupervisedTechnician,
  getActiveSupervisedZonas,
  isUnassignedTechLabel,
} from '../../core/supervisedTechnicians';
import { ReportSyncService } from '../../services/reportSyncService';
import { BaseInstaladaClienteRow } from '../../types';
import { formatExcelDate } from '../../utils/formatters';

export interface CompactBaseEquipoRow {
  atm: string;
  cliente: string;
  negocio: string;
  zonaLocal: string;
  plantaCabecera: string;
  tecnicoZona: string;
  zonaTecnica: string;
  modelo: string;
  marca: string;
  fabricante: string;
}

export interface MonthlyBaseSnapshot {
  mesNum: number;
  mesNombre: string;
  updatedAt: string;
  sourceFile: string;
  totalEquipos: number;
  baseAtm: number;
  baseCtd: number;
  baseCrp: number;
  equipos: CompactBaseEquipoRow[];
}

export type MonthlyBaseCatalog = Record<string, MonthlyBaseSnapshot>;

export const MONTH_NAMES_ES: Record<number, string> = {
  1: 'Enero', 2: 'Febrero', 3: 'Marzo', 4: 'Abril', 5: 'Mayo', 6: 'Junio',
  7: 'Julio', 8: 'Agosto', 9: 'Septiembre', 10: 'Octubre', 11: 'Noviembre', 12: 'Diciembre',
};

const MONTH_TOKEN_MAP: Array<[RegExp, number]> = [
  [/enero|\bene\b|\bjan\b/i, 1], [/febrero|\bfeb\b/i, 2], [/marzo|\bmar\b/i, 3],
  [/abril|\babr\b|\bapr\b/i, 4], [/mayo|\bmay\b/i, 5], [/junio|\bjun\b/i, 6],
  [/julio|\bjul\b/i, 7], [/agosto|\bago\b|\baug\b/i, 8], [/septiembre|setiembre|\bsep\b|\bset\b/i, 9],
  [/octubre|\boct\b/i, 10], [/noviembre|\bnov\b/i, 11], [/diciembre|\bdic\b|\bdec\b/i, 12],
];

export function detectMonthFromCellOrFilename(rawCell: unknown, fileName: string): { mesNum: number; mesNombre: string } {
  if (typeof rawCell === 'number' && rawCell > 30000) {
    const parsed = XLSX.SSF.parse_date_code(rawCell);
    if (parsed && parsed.m >= 1 && parsed.m <= 12) return { mesNum: parsed.m, mesNombre: MONTH_NAMES_ES[parsed.m] };
  }
  for (const text of [String(rawCell ?? '').trim(), String(fileName ?? '').trim()]) {
    if (!text) continue;
    for (const [rx, num] of MONTH_TOKEN_MAP) {
      if (rx.test(text)) return { mesNum: num, mesNombre: MONTH_NAMES_ES[num] };
    }
    const m = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
    if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
      return { mesNum: Number(m[2]), mesNombre: MONTH_NAMES_ES[Number(m[2])] };
    }
  }
  const cur = new Date().getMonth() + 1;
  return { mesNum: cur, mesNombre: MONTH_NAMES_ES[cur] || 'Mes Actual' };
}

export function resolvePlantaCabecera(zonaRaw: string, localidadRaw: string): string {
  const z = String(zonaRaw || '').trim().toUpperCase();
  if (z.includes('MDP') || z.includes('COS')) return 'Mar del Plata / Costa';
  if (z.includes('BB2') || z.includes('BAHIA')) return 'Bahía Blanca';
  if (z.includes('TDL')) return 'Tandil';
  if (z.includes('OLA') || z.includes('CSZ')) return 'Olavarría';
  if (z.includes('TRQ')) return 'Trenque Lauquen';
  if (z.includes('SRO')) return 'Santa Rosa';
  if (z.includes('PCO')) return 'General Pico';
  if (z.includes('VIE')) return 'Viedma';
  if (z.includes('NQN') || z.includes('CIP')) return 'Neuquén / Alto Valle';
  if (z.includes('BAR')) return 'Bariloche';
  if (z.includes('TRE')) return 'Trelew / Madryn';
  if (z.includes('COM')) return 'Comodoro Rivadavia';
  if (z.includes('RGA') || z.includes('RIT')) return 'Río Gallegos / Santa Cruz';
  if (z.includes('TDF')) return 'Tierra del Fuego';
  return String(localidadRaw || zonaRaw || 'Patagonia').trim();
}

export function normalizeCanonicalBrand(marcaRaw: string, negocio: string, fabricante: string): string {
  const clean = String(marcaRaw || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (clean) return clean;
  if (negocio === 'Cash Today') return 'SMART BOX';
  if (negocio === 'CRP') return 'CRP';
  if (fabricante.toUpperCase().includes('GRG')) return 'GRG';
  if (fabricante.toUpperCase().includes('WINCOR')) return 'DIEBOLD NIXDORF';
  return 'OPTEVA';
}

function selectBaseWorksheet(wb: XLSX.WorkBook): XLSX.WorkSheet {
  const exact = wb.SheetNames.find((s) => s.trim().toUpperCase() === 'BASE');
  if (exact) return wb.Sheets[exact];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    const head: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, range: 0, defval: '' });
    const firstRow = (head[0] || []).map((c) => String(c ?? '').toUpperCase());
    if (firstRow.some((c) => c.includes('COD_EQUIPO') || c.includes('SERIE_ATM') || c.includes('CLIENTE_DESC'))) return ws;
  }
  return wb.Sheets[wb.SheetNames[0]];
}

export async function processBaseInstaladaMonthlyWorkbook(params: {
  wb: XLSX.WorkBook;
  authorName: string;
  slotReportName: string;
  uploadedFileName: string;
  sizeKb: number;
}): Promise<{ rows: BaseInstaladaClienteRow[]; mesNum: number; mesNombre: string; savedToCloud: boolean }> {
  const { wb, authorName, slotReportName, uploadedFileName, sizeKb } = params;
  const raw: Record<string, any>[] = XLSX.utils.sheet_to_json(selectBaseWorksheet(wb), { defval: '' });
  const supervisedZoneCodes = new Set(
    getActiveSupervisedZonas().map((z) => String(z.zonaTecnica || z.codigoZona || '').trim().toUpperCase()).filter(Boolean)
  );

  const sampleMes = raw.find((r) => r['Mes'] !== undefined && r['Mes'] !== '')?.['Mes'];
  const { mesNum, mesNombre } = detectMonthFromCellOrFilename(sampleMes, uploadedFileName);
  const rows: BaseInstaladaClienteRow[] = [];
  const compactEquipos: CompactBaseEquipoRow[] = [];

  for (const r of raw) {
    if (String(r['H'] ?? 'S').trim().toUpperCase() === 'N') continue;
    const rawZona = String(r['ZONA_DESC'] || r['ZONA'] || '').trim();
    const rawTec = String(r['TECNICO_ZONA'] || r['TECNICO ZONA'] || '').trim();
    const matched = findSupervisedTechnician(rawTec);
    const isSupZone = supervisedZoneCodes.has(rawZona.toUpperCase()) || isSuroesteZone(rawZona);
    if (!matched && !(isUnassignedTechLabel(rawTec) && isSupZone)) continue;

    const rawReg = String(matched?.region || r['REGIONTECNICO'] || 'PATAGONIA').trim().toUpperCase();
    const region = rawReg.includes('CENTRO') || rawReg === 'SUROESTE' || isSuroesteZone(rawZona) ? 'SUROESTE' : 'PATAGONIA';
    const marcaRaw = String(r['MARCA_DESC'] || r['MARCA'] || '').trim();
    const modeloRaw = String(r['MODELO_DESC'] || r['MODELO'] || '').trim();
    const tax = resolveEquipmentTaxonomy(marcaRaw, modeloRaw);
    const marca = normalizeCanonicalBrand(marcaRaw, tax.negocio, tax.fabricante);
    const zonaLocal = matched?.zonaLocal || (region === 'SUROESTE' ? 'Suroeste' : 'Patagonia');
    const plantaCabecera = resolvePlantaCabecera(rawZona || matched?.zonaTecnica || '', String(r['LOCALIDAD'] || ''));
    const atm = String(r['COD_EQUIPO'] || r['ATM'] || r['LUNO'] || '').trim();
    const cliente = String(r['CLIENTE_DESC'] || r['CLIENTE'] || '').trim();
    const tecnicoZona = matched?.nombre || rawTec || 'SIN ASIGNAR';
    const zonaTecnica = rawZona || matched?.zonaTecnica || '';

    rows.push({
      cliente, atm, serie: String(r['SERIE_ATM'] || r['SERIE'] || '').trim(),
      direccion: String(r['DENOMINACION'] || r['UBICACION'] || r['DIRECCION'] || '').trim(),
      localidad: String(r['LOCALIDAD'] || '').trim(), provincia: String(r['PROVINCIA'] || '').trim(),
      distancia: String(r['KM'] || '0').trim(), mpcr: tax.mpcr, red: String(r['RED'] || '').trim(),
      sla: r['SLA_R'] ? `${r['SLA_R']}h` : r['SLA_S'] ? `${r['SLA_S']}h` : '-',
      tecnicoZona, zonaLocal, zonaTecnica, antiguedad: '-',
      fechaHabilitacion: formatExcelDate(r['FECHAHABILITACION']),
      fabricante: tax.fabricante, modelo: tax.modeloEstandar || modeloRaw || 'ATM',
      modeloBase: tax.modeloBase, modeloOriginal: modeloRaw, marcaOriginal: marca,
      region, plantaCabecera, negocio: tax.negocio, esCashToday: tax.negocio === 'Cash Today',
      recaudador: String(r['RECAUDADOR'] || '').trim(), callRateTarget: tax.callRateTarget,
      mesNum, mesNombre,
    });

    compactEquipos.push({
      atm, cliente, negocio: tax.negocio, zonaLocal, plantaCabecera, tecnicoZona,
      zonaTecnica, modelo: modeloRaw || tax.modeloEstandar || 'ATM', marca, fabricante: tax.fabricante,
    });
  }

  const prevRes = await ReportSyncService.fetchActiveDataset<MonthlyBaseCatalog>('base_instalada_mensual_2026');
  const nextCatalog: MonthlyBaseCatalog = {
    ...(prevRes.data?.payload || {}),
    [String(mesNum)]: {
      mesNum, mesNombre, updatedAt: new Date().toISOString(), sourceFile: uploadedFileName,
      totalEquipos: compactEquipos.length,
      baseAtm: compactEquipos.filter((e) => e.negocio === 'ATM').length,
      baseCtd: compactEquipos.filter((e) => e.negocio === 'Cash Today').length,
      baseCrp: compactEquipos.filter((e) => e.negocio === 'CRP').length,
      equipos: compactEquipos,
    },
  };

  const [s1, s2] = await Promise.all([
    ReportSyncService.upsertReportDataset('base_instalada_activo', rows, {
      updated_by: authorName, archivos_origen: [`${slotReportName} (${mesNombre})`], total_registros: rows.length, tamaño_kb: sizeKb,
    }),
    ReportSyncService.upsertReportDataset('base_instalada_mensual_2026', nextCatalog, {
      updated_by: authorName, archivos_origen: [`${uploadedFileName} (${mesNombre})`], total_registros: Object.keys(nextCatalog).length, tamaño_kb: sizeKb,
    }),
  ]);

  return { rows, mesNum, mesNombre, savedToCloud: s1.savedToCloud && s2.savedToCloud };
}
