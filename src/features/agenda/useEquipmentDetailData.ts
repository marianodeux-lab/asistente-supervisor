import { useEffect, useMemo, useState } from 'react';
import { LIVE_DATASETS_CHANGED_EVENT } from '../../services/browserDatasetStore';
import { ReportSyncService } from '../../services/reportSyncService';
import {
  AnalisisRow,
  EquipoCronico,
  MpPendienteDetalle,
  RepuestoHistoricoItem,
  Ticket,
  VisitaHistoricaLuno,
} from '../../types';
import {
  loadActiveBuzonIndex,
  lunosMatchCanonical,
  normalizeOrderId,
  resolveEquipmentRepuestosFromBuzon,
} from '../report-repository/buzonCrossLookup';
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

function parseDateToIso(fechaStr?: string | number): string {
  const s = String(fechaStr ?? '').trim();
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (!m) return s;
  const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
  return `${yr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}T${(m[4] || '00').padStart(2, '0')}:${(m[5] || '00').padStart(2, '0')}`;
}

interface HistoricalCrossDatasets {
  susp: AnalisisRow[];
  telca: AnalisisRow[];
  sla: AnalisisRow[];
  buzonByPed: Map<string, RepuestoHistoricoItem[]>;
}

let cachedHistoryPromise: Promise<HistoricalCrossDatasets> | null = null;
let histListenerBound = false;

function loadHistoricalDatasetsOnce(): Promise<HistoricalCrossDatasets> {
  if (!histListenerBound && typeof window !== 'undefined') {
    histListenerBound = true;
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, () => {
      cachedHistoryPromise = null;
    });
  }
  if (!cachedHistoryPromise) {
    cachedHistoryPromise = (async () => {
      const [sRes, tRes, slaRes, buzonIdx] = await Promise.all([
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_suspendidos_activo'),
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_telca_activo'),
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_sla_activo'),
        loadActiveBuzonIndex(),
      ]);
      let susp = sRes.data?.payload || [];
      let telca = tRes.data?.payload || [];
      let sla = slaRes.data?.payload || [];
      if (!susp.length) {
        try { susp = ((await import('../../data/analisisSuspendidosData.json')).default as unknown as AnalisisRow[]) || []; } catch { susp = []; }
      }
      if (!telca.length) {
        try { telca = ((await import('../../data/analisisTelcaData.json')).default as unknown as AnalisisRow[]) || []; } catch { telca = []; }
      }
      if (!sla.length) {
        try { sla = ((await import('../../data/analisisSlaData.json')).default as unknown as AnalisisRow[]) || []; } catch { sla = []; }
      }
      return { susp, telca, sla, buzonByPed: buzonIdx.byCleanPed };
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
  const [histDatasets, setHistDatasets] = useState<HistoricalCrossDatasets | null>(null);

  useEffect(() => {
    if (!ticket) return;
    let active = true;
    const reload = () => {
      loadHistoricalDatasetsOnce().then((res) => {
        if (active) setHistDatasets(res);
      });
    };
    reload();
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, reload);
    return () => {
      active = false;
      window.removeEventListener(LIVE_DATASETS_CHANGED_EVENT, reload);
    };
  }, [ticket?.luno, ticket?.pedido]);

  const pendingOrders = useMemo<EquipmentPendingCrossItem[]>(() => {
    if (!ticket || !normLuno(ticket.luno || ticket.equipo)) return [];
    const targetLuno = ticket.luno || ticket.equipo;
    const byPed = new Map<string, EquipmentPendingCrossItem>();
    const now = new Date();

    for (const t of allTickets) {
      if (!lunosMatchCanonical(t.luno || t.equipo, targetLuno)) continue;
      const sla = resolveTicketSlaExpiration(t, now);
      const cleanPed = normalizeOrderId(t.pedido);
      byPed.set(cleanPed, {
        pedido: cleanPed,
        isCurrentTicket: cleanPed === normalizeOrderId(ticket.pedido),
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
      if (!lunosMatchCanonical(mp.luno, targetLuno)) continue;
      const cleanPed = normalizeOrderId(mp.pedido);
      if (!cleanPed || byPed.has(cleanPed)) continue;
      byPed.set(cleanPed, {
        pedido: cleanPed,
        isCurrentTicket: cleanPed === normalizeOrderId(ticket.pedido),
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
        if (!lunosMatchCanonical(r.ATM, targetLuno)) continue;
        const ped = normalizeOrderId(r.PEDIDO);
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
        if (!lunosMatchCanonical(r.ATM, targetLuno)) continue;
        const ped = normalizeOrderId(r.PEDIDO);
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
      const ped = normalizeOrderId(h.pedido);
      addEntry({
        key: `h_${ped}_${idx}`, pedido: ped, fecha: String(h.fecha || ''),
        sortIso: (h as any).rawDateIso || parseDateToIso(h.fecha), concepto: String(h.concepto || 'SC'),
        codCierre: String(h.codCierre || 'COMPL'), esRemoto: Boolean(h.esSoporteRemoto),
        tecnico: String(h.tecnico || 'Técnico'), zona: String(h.zona || ''), tiempoAsistencia: '-',
        detalleFalla: String(h.observaciones || ''), observaciones: String(h.observaciones || ''),
      });
    });

    (cronicoMatch?.todasFallas || cronicoMatch?.ultimasFallas || []).forEach((f, idx) => {
      const ped = normalizeOrderId(f.pedido);
      addEntry({
        key: `c_${ped}_${idx}`, pedido: ped, fecha: String(f.fecha || ''),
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
    const targetLuno = ticket.luno || ticket.equipo || '';
    const knownOrders = [
      ticket.pedido,
      ticket.pedidoFull || '',
      ...pendingOrders.map((p) => p.pedido),
      ...historyEntries.map((h) => h.pedido),
    ];
    return resolveEquipmentRepuestosFromBuzon({
      targetLuno,
      knownOrderIds: knownOrders,
      byCleanPed: histDatasets?.buzonByPed || new Map(),
      existingRepuestos: [...(ticket.repuestosHistoricos || []), ...(ticket.movimientosStock || [])],
      suspendidosRows: histDatasets?.susp,
      slaRows: histDatasets?.sla,
    });
  }, [ticket, pendingOrders, historyEntries, histDatasets]);

  return {
    pendingOrders,
    siblingPendingCount: Math.max(0, pendingOrders.filter((p) => !p.isCurrentTicket).length),
    historyEntries, fieldVisitsCount, remoteCallsCount, repuestosHistory, isLoadingHistory: !histDatasets,
  };
}
