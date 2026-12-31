import { useEffect, useMemo, useState } from 'react';
import { ReportSyncService } from '../../services/reportSyncService';
import {
  AnalisisRow,
  EquipoCronico,
  MovimientoStockItem,
  MpPendienteDetalle,
  RepuestoHistoricoItem,
  Ticket,
  VisitaHistoricaLuno,
} from '../../types';
import { resolveTicketSlaExpiration } from './agendaSlaAndScope';
import { classifyTicketReportOrigin } from './agendaSlotMerger';

export interface EquipmentPendingCrossItem {
  pedido: string;
  isCurrentTicket: boolean;
  reporteOrigen: string;
  concepto: string;
  estado: string;
  tecnico: string;
  fechaCoordinada: string;
  detalleFalla: string;
  slaLabel: string;
  slaBucket: 'CRITICAL' | 'WARNING' | 'OK' | 'SIN_SLA';
  sourceTicket?: Ticket;
}

export interface EquipmentHistoryEntry {
  key: string;
  pedido: string;
  fecha: string;
  sortIso: string;
  concepto: string;
  codCierre: string;
  esRemoto: boolean;
  tecnico: string;
  zona: string;
  tiempoAsistencia: string;
  detalleFalla: string;
  observaciones: string;
}

function normLuno(val?: string | null): string {
  const raw = String(val ?? '').trim().toUpperCase();
  return !raw || raw === '-' || raw === 'S/D' || raw === '0' ? '' : raw;
}

function lunosMatch(a?: string | null, b?: string | null): boolean {
  const na = normLuno(a);
  const nb = normLuno(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const sA = na.replace(/^0+/, '');
  const sB = nb.replace(/^0+/, '');
  return Boolean(sA && sA.length >= 3 && sA === sB);
}

function parseDateToIso(fechaStr?: string | number): string {
  const s = String(fechaStr ?? '').trim();
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return s;
  const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${yr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}T${(m[4] || '00').padStart(2, '0')}:${(m[5] || '00').padStart(2, '0')}`;
}

let cachedHistoryPromise: Promise<{ susp: AnalisisRow[]; telca: AnalisisRow[] }> | null = null;

function loadHistoricalDatasetsOnce(): Promise<{ susp: AnalisisRow[]; telca: AnalisisRow[] }> {
  if (!cachedHistoryPromise) {
    cachedHistoryPromise = (async () => {
      const [sRes, tRes] = await Promise.all([
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_suspendidos_activo'),
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_telca_activo'),
      ]);
      let susp = sRes.data?.payload || [];
      let telca = tRes.data?.payload || [];
      if (!susp.length) {
        try { susp = ((await import('../../data/analisisSuspendidosData.json')).default as unknown as AnalisisRow[]) || []; } catch { susp = []; }
      }
      if (!telca.length) {
        try { telca = ((await import('../../data/analisisTelcaData.json')).default as unknown as AnalisisRow[]) || []; } catch { telca = []; }
      }
      return { susp, telca };
    })();
  }
  return cachedHistoryPromise;
}

export function useEquipmentDetailData(params: {
  ticket: Ticket | null;
  allTickets: Ticket[];
  mpPendientes?: MpPendienteDetalle[];
  cronicoMatch?: EquipoCronico;
}) {
  const { ticket, allTickets, mpPendientes = [], cronicoMatch } = params;
  const [histDatasets, setHistDatasets] = useState<{ susp: AnalisisRow[]; telca: AnalisisRow[] } | null>(null);

  useEffect(() => {
    if (!ticket) return;
    let active = true;
    loadHistoricalDatasetsOnce().then((res) => { if (active) setHistDatasets(res); });
    return () => { active = false; };
  }, [ticket?.luno, ticket?.pedido]);

  const pendingOrders = useMemo<EquipmentPendingCrossItem[]>(() => {
    if (!ticket || !normLuno(ticket.luno || ticket.equipo)) return [];
    const targetLuno = ticket.luno || ticket.equipo;
    const byPed = new Map<string, EquipmentPendingCrossItem>();
    const now = new Date();

    for (const t of allTickets) {
      if (!lunosMatch(t.luno || t.equipo, targetLuno)) continue;
      const sla = resolveTicketSlaExpiration(t, now);
      byPed.set(t.pedido, {
        pedido: t.pedido,
        isCurrentTicket: t.pedido === ticket.pedido,
        reporteOrigen: classifyTicketReportOrigin(t).label,
        concepto: t.concepto || (t.esAdicional ? 'AIEC' : 'SERVICE CALL'),
        estado: t.estado || 'SEG Registrado',
        tecnico: t.tecnico || 'SIN ASIGNAR',
        fechaCoordinada: t.fCoorDate ? `${t.fCoorDate}${t.hCoor ? ` ${t.hCoor}` : ''}` : 'Sin coordinar',
        detalleFalla: t.detalleFalla || '-',
        slaLabel: sla.remainingLabel || (sla.appliesSla ? 'En término' : 'Sin SLA'),
        slaBucket: sla.bucket,
        sourceTicket: t,
      });
    }

    for (const mp of mpPendientes) {
      if (!lunosMatch(mp.luno, targetLuno)) continue;
      const cleanPed = String(mp.pedido || '').split('-')[0].trim();
      if (!cleanPed || byPed.has(cleanPed)) continue;
      byPed.set(cleanPed, {
        pedido: cleanPed,
        isCurrentTicket: cleanPed === ticket.pedido,
        reporteOrigen: 'MP Pendientes',
        concepto: 'MTM (Preventivo)',
        estado: 'MP Pendiente',
        tecnico: mp.tecnico || 'SIN ASIGNAR',
        fechaCoordinada: 'Sin coordinar',
        detalleFalla: mp.modelo ? `Preventivo pendiente (${mp.modelo})` : 'Mantenimiento Preventivo Pendiente',
        slaLabel: 'Preventivo MTM',
        slaBucket: 'SIN_SLA',
      });
    }
    return Array.from(byPed.values()).sort((a, b) => Number(b.isCurrentTicket) - Number(a.isCurrentTicket));
  }, [ticket, allTickets, mpPendientes]);

  const { historyEntries, fieldVisitsCount, remoteCallsCount } = useMemo(() => {
    if (!ticket || !normLuno(ticket.luno || ticket.equipo)) {
      return { historyEntries: [], fieldVisitsCount: 0, remoteCallsCount: 0 };
    }
    const targetLuno = ticket.luno || ticket.equipo;
    const map = new Map<string, EquipmentHistoryEntry>();
    const addEntry = (e: EquipmentHistoryEntry) => {
      const k = e.pedido ? `${e.pedido}_${e.esRemoto ? 'R' : 'F'}` : e.key;
      if (!map.has(k)) map.set(k, e);
    };

    if (histDatasets) {
      for (const r of histDatasets.susp) {
        if (!lunosMatch(r.ATM, targetLuno)) continue;
        const ped = String(r.PEDIDO || '').split('-')[0].trim();
        const fecha = String(r['FECHA FIN'] || r['FECHA ALTA'] || '');
        addEntry({
          key: `s_${ped}_${fecha}`, pedido: ped, fecha, sortIso: parseDateToIso(fecha),
          concepto: String(r['CONCEPTO LLAMADA'] || 'SERVICE CALL'), codCierre: String(r['CODIGO CIERRE'] || 'COMPL'),
          esRemoto: false, tecnico: String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || 'Técnico'),
          zona: String(r['ZONA LOCAL'] || r.ZONA || ''), tiempoAsistencia: String(r['TIEMPO DE ASISTENCIA'] || '-'),
          detalleFalla: String(r['DETALLE FALLA'] || '-'), observaciones: String(r['OBSERVACIONES CONTROL'] || ''),
        });
      }
      for (const r of histDatasets.telca) {
        if (!lunosMatch(r.ATM, targetLuno)) continue;
        const ped = String(r.PEDIDO || '').split('-')[0].trim();
        const fecha = String(r['FECHA FIN'] || r['FECHA ALTA'] || '');
        addEntry({
          key: `t_${ped}_${fecha}`, pedido: ped, fecha, sortIso: parseDateToIso(fecha),
          concepto: String(r['CONCEPTO LLAMADA'] || 'TELCA'), codCierre: String(r['CODIGO CIERRE'] || 'TELCA'),
          esRemoto: true, tecnico: 'Mesa Remota / Monitoreo', zona: String(r['ZONA LOCAL'] || r.ZONA || ''),
          tiempoAsistencia: '-', detalleFalla: String(r['DETALLE FALLA'] || 'Soporte remoto'), observaciones: '',
        });
      }
    }

    (ticket.historialPrevioLuno || []).forEach((h: VisitaHistoricaLuno, idx) => {
      addEntry({
        key: `h_${h.pedido}_${idx}`, pedido: String(h.pedido || ''), fecha: String(h.fecha || ''),
        sortIso: (h as any).rawDateIso || parseDateToIso(h.fecha), concepto: String(h.concepto || 'SC'),
        codCierre: String(h.codCierre || 'COMPL'), esRemoto: Boolean(h.esSoporteRemoto),
        tecnico: String(h.tecnico || 'Técnico'), zona: String(h.zona || ''), tiempoAsistencia: '-',
        detalleFalla: String(h.observaciones || ''), observaciones: String(h.observaciones || ''),
      });
    });

    (cronicoMatch?.todasFallas || cronicoMatch?.ultimasFallas || []).forEach((f, idx) => {
      addEntry({
        key: `c_${f.pedido}_${idx}`, pedido: String(f.pedido || ''), fecha: String(f.fecha || ''),
        sortIso: f.rawDateIso || parseDateToIso(f.fecha), concepto: f.esRemotoTelca ? 'TELCA' : 'SERVICE CALL',
        codCierre: String(f.codCierre || f.causa || 'COMPL'), esRemoto: Boolean(f.esRemotoTelca),
        tecnico: String(f.tecnico || 'Técnico'), zona: cronicoMatch?.zona || '', tiempoAsistencia: '-',
        detalleFalla: String(f.falla || ''), observaciones: '',
      });
    });

    const sorted = Array.from(map.values()).sort((a, b) => b.sortIso.localeCompare(a.sortIso));
    return {
      historyEntries: sorted,
      fieldVisitsCount: sorted.filter((x) => !x.esRemoto).length,
      remoteCallsCount: sorted.filter((x) => x.esRemoto).length,
    };
  }, [ticket, histDatasets, cronicoMatch]);

  const repuestosHistory = useMemo(() => {
    if (!ticket) return [];
    const list: Array<RepuestoHistoricoItem | MovimientoStockItem> = [
      ...(ticket.repuestosHistoricos || []),
      ...(ticket.movimientosStock || []),
    ];
    const seen = new Set<string>();
    return list.filter((r) => {
      const k = `${r.pedido || ''}_${r.fecha || ''}_${r.instalaBase || (r as any).idInstala || ''}_${r.retiraBase || (r as any).idRetira || ''}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, [ticket]);

  return {
    pendingOrders,
    siblingPendingCount: Math.max(0, pendingOrders.filter((p) => !p.isCurrentTicket).length),
    historyEntries, fieldVisitsCount, remoteCallsCount, repuestosHistory, isLoadingHistory: !histDatasets,
  };
}
