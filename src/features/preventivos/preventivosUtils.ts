import { CtdDemoradoItem, MpPendienteDetalle } from '../../types';

export type LocSortField = 'total' | 'localidad' | 'atm' | 'ctd' | 'zonaLocal';
export type ForzarPrioridad = 'ALTA' | 'URGENTE_24H' | 'RUTEO_SEMANAL';

export interface LocalidadMpSummary {
  localidad: string;
  zonaLocal: string;
  zonaTecnica: string;
  atm: number;
  ctd: number;
  total: number;
  tecnicos: string;
}

export function normalizeMpText(str: string = ''): string {
  return str.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

export function filterPendientesMpList(
  list: MpPendienteDetalle[],
  search: string,
  selectedZona: string,
  selectedNegocio: string
): MpPendienteDetalle[] {
  return list.filter((p) => {
    if (search.trim()) {
      const q = normalizeMpText(search);
      const fields = [p.pedido, p.cliente, p.luno, p.localidad, p.direccion, p.tecnico, p.modelo, p.fabricante, p.zona, p.zonaLocal, p.zonaTecnica];
      if (!fields.some((f) => normalizeMpText(f).includes(q))) return false;
    }
    if (selectedZona !== 'ALL') {
      const sel = normalizeMpText(selectedZona);
      const [pZ, pL, pT] = [normalizeMpText(p.zona), normalizeMpText(p.zonaLocal), normalizeMpText(p.zonaTecnica)];
      if (pZ !== sel && pL !== sel && pT !== sel && `zona ${pZ}` !== sel && `zona ${pL}` !== sel) return false;
    }
    if (selectedNegocio !== 'ALL') {
      const neg = (p.negocio || '').trim().toUpperCase();
      const sel = selectedNegocio.trim().toUpperCase();
      if (sel.includes('ATM') && !neg.includes('ATM')) return false;
      if ((sel.includes('CASH') || sel.includes('CTD')) && !neg.includes('CASH') && !neg.includes('CTD')) return false;
    }
    return true;
  });
}

export function buildResumenLocalidadesMp(list: MpPendienteDetalle[]): LocalidadMpSummary[] {
  const map = new Map<string, { localidad: string; zonaLocal: string; zonaTecnica: string; atm: number; ctd: number; total: number; tecnicosSet: Set<string> }>();
  list.forEach((p) => {
    const loc = (p.localidad || 'Sin Localidad').trim();
    if (!map.has(loc)) {
      map.set(loc, { localidad: loc, zonaLocal: p.zonaLocal || p.zona || 'General', zonaTecnica: p.zonaTecnica || '', atm: 0, ctd: 0, total: 0, tecnicosSet: new Set<string>() });
    }
    const item = map.get(loc)!;
    if ((p.negocio || '').toUpperCase().includes('ATM')) item.atm++;
    else item.ctd++;
    item.total++;
    if (p.tecnico && p.tecnico.toLowerCase() !== 'sin asignar') item.tecnicosSet.add(p.tecnico);
  });
  return Array.from(map.values()).map((e) => ({
    localidad: e.localidad, zonaLocal: e.zonaLocal, zonaTecnica: e.zonaTecnica,
    atm: e.atm, ctd: e.ctd, total: e.total, tecnicos: Array.from(e.tecnicosSet).join(', ') || 'Sin asignar',
  }));
}

export function calcularDiasHabiles(
  fechaInicioStr: string,
  fechaFinStr: string,
  incluirSabados: boolean = false
): number {
  const inicio = new Date(fechaInicioStr + 'T00:00:00');
  const fin = new Date(fechaFinStr + 'T00:00:00');
  if (isNaN(inicio.getTime()) || isNaN(fin.getTime()) || fin < inicio) return 0;

  let count = 0;
  const cur = new Date(inicio);
  while (cur <= fin) {
    const dayOfWeek = cur.getDay();
    if (dayOfWeek >= 1 && dayOfWeek <= 5) {
      count++;
    } else if (dayOfWeek === 6 && incluirSabados) {
      count++;
    }
    cur.setDate(cur.getDate() + 1);
  }
  return count;
}

function triggerCsvDownload(filename: string, headers: string[], rows: (string | number)[][]): void {
  const csvContent =
    'data:text/csv;charset=utf-8,' +
    [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export function exportLocalidadesMpCsv(rows: LocalidadMpSummary[]): void {
  const headers = [
    'Localidad',
    'Zona Local',
    'Zona Tecnica',
    'MP Pendientes ATM',
    'MP Pendientes Cash Today',
    'Total MP Pendientes',
    'Tecnicos Asignados',
  ];
  const matrix = rows.map((l) => [
    `"${l.localidad}"`,
    `"${l.zonaLocal}"`,
    `"${l.zonaTecnica}"`,
    l.atm,
    l.ctd,
    l.total,
    `"${l.tecnicos}"`,
  ]);
  triggerCsvDownload(
    `mp_detalle_por_localidad_negocio_${new Date().toISOString().slice(0, 10)}.csv`,
    headers,
    matrix
  );
}

export function exportPendientesMpCsv(rows: MpPendienteDetalle[]): void {
  const headers = [
    'Pedido',
    'Cliente',
    'Equipo',
    'Zona',
    'Zona Local',
    'Zona Tecnica',
    'Localidad',
    'Direccion',
    'Tecnico',
    'Modelo',
    'Negocio',
    'Fabricante',
  ];
  const matrix = rows.map((p) => [
    p.pedido,
    `"${p.cliente}"`,
    p.luno,
    p.zona,
    `"${p.zonaLocal || p.zona}"`,
    `"${p.zonaTecnica || ''}"`,
    `"${p.localidad}"`,
    `"${p.direccion}"`,
    `"${p.tecnico}"`,
    `"${p.modelo}"`,
    p.negocio,
    p.fabricante,
  ]);
  triggerCsvDownload(
    `mp_pendientes_patagonia_${new Date().toISOString().slice(0, 10)}.csv`,
    headers,
    matrix
  );
}

export function exportRadarCtdCsv(rows: CtdDemoradoItem[]): void {
  const headers = [
    'Equipo',
    'Cliente',
    'Localidad',
    'Direccion',
    'Zona',
    'Tecnico',
    'Modelo CTD',
    'Ultimo MP',
    'Dias Sin MP',
    'Meses Sin MP',
    'Criticidad',
    'Motivo',
  ];
  const matrix = rows.map((c) => [
    c.luno,
    `"${c.cliente}"`,
    `"${c.localidad}"`,
    `"${c.direccion}"`,
    c.zona,
    `"${c.tecnico}"`,
    `"${c.modelo}"`,
    c.ultimoMtmFecha,
    c.diasSinMtm,
    c.mesesSinMtm,
    c.criticidad,
    `"${c.motivo}"`,
  ]);
  triggerCsvDownload(
    `radar_ctd_demorados_mas_5_meses_${new Date().toISOString().slice(0, 10)}.csv`,
    headers,
    matrix
  );
}
