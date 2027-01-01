import { useEffect, useState } from 'react';
import { isSlaValidClosure } from '../../core/reportRules';
import {
  findSupervisedTechnician,
  getActiveSupervisedZonas,
  normalizeTechName,
} from '../../core/supervisedTechnicians';
import { ReportSyncService } from '../../services/reportSyncService';
import { AnalisisRow, CargaLaboralSemanalItem } from '../../types';

export interface RendimientoTecnicoRow {
  tecnico: string;
  shortName: string;
  zona: string;
  zonaTecnica: string;
  region: string;
  ciudad: string;
  pedidosAtendidos: number;
  diasActivos: number;
  kmTotal: number;
  horasLabor: number;
  horasViaje: number;
  horasTotales: number;
  ratioEficiencia: string;
  slaEfectivo: number | null;
  slaEvaluados: number;
}

export interface RendimientoResumenResult {
  kpis: {
    totalKmRecorridos: number;
    horasLaborTotales: number;
    horasViajeTotales: number;
    totalVisitas: number;
    promedioAsistenciasPorTecnicoDia: number;
  };
  rows: RendimientoTecnicoRow[];
}

/** Coeficiente oficial horas de viaje por km recorrido (ej. 220 km * 0.0118 = 2.6 hs) */
export const TRAVEL_HOURS_PER_KM = 0.0118;

function round1Dec(val: number): number {
  return Math.round(val * 10) / 10;
}

function parseLaborMinutes(str?: string): number {
  if (!str) return 0;
  let mins = 0;
  const hMatch = str.match(/(\d+)\s*h/i);
  const mMatch = str.match(/(\d+)\s*m/i);
  if (hMatch) mins += Number(hMatch[1]) * 60;
  if (mMatch) mins += Number(mMatch[1]);
  if (!hMatch && !mMatch && str.includes(':')) {
    const [hh, mm] = str.split(':').map(Number);
    if (!Number.isNaN(hh)) mins += hh * 60 + (Number.isNaN(mm) ? 0 : mm);
  }
  return mins;
}

function parseSlaRowWeek(rawFecha: unknown): number | null {
  const m = String(rawFecha ?? '').trim().match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (!m) return null;
  const yr = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  if (yr !== 2026) return null;
  const d = new Date(Date.UTC(yr, Number(m[2]) - 1, Number(m[1])));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}

export function useCargaLiveSources() {
  const [slaRows, setSlaRows] = useState<Record<string, any>[]>([]);
  const [liveSuspendidos, setLiveSuspendidos] = useState<AnalisisRow[] | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      const [slaCloud, suspCloud] = await Promise.all([
        ReportSyncService.fetchActiveDataset<Record<string, any>[]>('sla_historico_activo'),
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_suspendidos_activo'),
      ]);
      if (!active) return;
      if (suspCloud.data?.payload?.length) setLiveSuspendidos(suspCloud.data.payload);
      if (slaCloud.data?.payload?.length) {
        setSlaRows(slaCloud.data.payload);
      } else {
        try {
          const mod = await import('../../data/analisisSlaData.json');
          if (active && Array.isArray(mod.default)) setSlaRows(mod.default as Record<string, any>[]);
        } catch { /* fallback vacío */ }
      }
    })();
    return () => { active = false; };
  }, []);

  return { slaRows, liveSuspendidos };
}

export function computeCargaRendimiento(params: {
  resumenSemanas: CargaLaboralSemanalItem[];
  effectiveWeeks: number[];
  slaRows: Record<string, any>[];
  liveSuspendidos?: AnalisisRow[] | null;
  cityByTech: Map<string, string>;
}): RendimientoResumenResult {
  const { resumenSemanas, effectiveWeeks, slaRows, cityByTech } = params;
  const weekSet = new Set(effectiveWeeks);
  const accByTech = new Map<string, {
    tecnico: string; zona: string; zonaTecnica: string; region: string; ciudad: string;
    pedidos: number; diasActivos: number; kmTotal: number; laborMins: number; viajeMins: number; slaOk: number; slaTotal: number;
  }>();

  getActiveSupervisedZonas().forEach((z) => {
    const nombre = z.nombre || z.tecnico || '';
    const key = normalizeTechName(nombre);
    if (!key) return;
    accByTech.set(key, {
      tecnico: nombre, zona: z.zonaLocal || 'General', zonaTecnica: z.zonaTecnica || z.codigoZona || '',
      region: z.region || 'PATAGONIA', ciudad: cityByTech.get(key) || (z as any).localidad || z.zonaLocal || 'Patagonia',
      pedidos: 0, diasActivos: 0, kmTotal: 0, laborMins: 0, viajeMins: 0, slaOk: 0, slaTotal: 0,
    });
  });

  for (const item of resumenSemanas) {
    if (!weekSet.has(item.semana)) continue;
    const matched = findSupervisedTechnician(item.tecnico);
    if (!matched) continue;
    const entry = accByTech.get(normalizeTechName(matched.nombre || item.tecnico));
    if (!entry) continue;

    entry.pedidos += item.totalPedidosSemana || 0;
    entry.diasActivos += item.diasConActividad || 0;
    entry.kmTotal += item.totalKmSemana || 0;

    for (const d of item.dias || []) {
      if (!d.tieneActividad) continue;
      let dayPedMins = 0;
      for (const p of d.pedidos || []) dayPedMins += parseLaborMinutes(p.tiempoLaboral);
      const dayKm =
        Number((d as any).kmRecorridosDia ?? ((d.primerPedido?.distanciaKm || 0) + (d.ultimoPedido?.distanciaKm || 0))) || 0;
      const travelMins = dayKm * TRAVEL_HOURS_PER_KM * 60;
      entry.laborMins += dayPedMins > 0 ? dayPedMins : Math.max(0, (d.horasLaboralesDiaMinutos || 0) - travelMins);
      entry.viajeMins += travelMins;
    }
  }

  for (const r of slaRows) {
    const rawClose = String(r['CODIGO CIERRE'] || r['CODIGOCIERRE'] || r['Cod Cierre'] || '').trim().toUpperCase();
    if (rawClose && !isSlaValidClosure(rawClose)) continue;
    const rawWeek = Number(r['Semana'] || r['SEMANA']) || parseSlaRowWeek(r['FECHA FIN'] || r['FECHAFIN'] || r['Fecha Fin']);
    if (!rawWeek || !weekSet.has(rawWeek)) continue;
    const matched = findSupervisedTechnician(String(r['TECNICO ASISTIO'] || r['TECNICOASISTIO'] || r['TECNICO'] || '').trim());
    if (!matched) continue;
    const entry = accByTech.get(normalizeTechName(matched.nombre));
    if (!entry) continue;

    const rawCumplio = r['Cumplio SLA TS'] ?? r['CUMPLIOSLASOLUCION'] ?? r['CUMPLIO SLA'];
    entry.slaTotal += 1;
    if (String(rawCumplio).trim().toUpperCase() === 'S' || Number(rawCumplio) === 1) entry.slaOk += 1;
  }

  let totalKm = 0, totalLaborH = 0, totalViajeH = 0, totalVisitas = 0, totalTechDays = 0;
  const rows: RendimientoTecnicoRow[] = [];

  accByTech.forEach((e) => {
    const hLabor = round1Dec(e.laborMins / 60);
    const hViaje = round1Dec(e.kmTotal * TRAVEL_HOURS_PER_KM);
    const hTot = round1Dec(hLabor + hViaje);
    totalKm += e.kmTotal; totalLaborH += hLabor; totalViajeH += hViaje; totalVisitas += e.pedidos; totalTechDays += e.diasActivos;
    const apellido = e.tecnico.split(',')[0]?.trim() || e.tecnico;
    const inicial = e.tecnico.split(',')[1]?.trim()?.[0] || '';
    rows.push({
      tecnico: e.tecnico, shortName: inicial ? `${apellido}, ${inicial}.` : apellido,
      zona: e.zona, zonaTecnica: e.zonaTecnica, region: e.region, ciudad: e.ciudad,
      pedidosAtendidos: e.pedidos, diasActivos: e.diasActivos, kmTotal: Math.round(e.kmTotal),
      horasLabor: Math.round(hLabor), horasViaje: hViaje, horasTotales: round1Dec(Math.round(hLabor) + hViaje),
      ratioEficiencia: hTot > 0 ? (hLabor / hTot).toFixed(2) : '0.00',
      slaEfectivo: e.slaTotal > 0 ? Math.round((e.slaOk / e.slaTotal) * 1000) / 10 : null,
      slaEvaluados: e.slaTotal,
    });
  });

  rows.sort((a, b) => b.pedidosAtendidos - a.pedidosAtendidos || a.tecnico.localeCompare(b.tecnico));
  return {
    kpis: {
      totalKmRecorridos: Math.round(totalKm), horasLaborTotales: Math.round(totalLaborH),
      horasViajeTotales: round1Dec(totalViajeH), totalVisitas,
      promedioAsistenciasPorTecnicoDia: totalTechDays > 0 ? Math.round((totalVisitas / totalTechDays) * 10) / 10 : 0,
    },
    rows,
  };
}
