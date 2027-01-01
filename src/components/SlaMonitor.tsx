import React, { useState, useMemo, useEffect } from 'react';
import { 
  Search, 
  Flame, 
  Clock, 
  AlertTriangle, 
  CheckCircle2, 
  MapPin, 
  Download, 
  ArrowUpDown,
  ChevronRight,
  Radio,
  Wrench,
  Pin,
  ChevronLeft,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  Layers,
  Sparkles,
  Smartphone,
  Calendar,
  UserCheck,
  UserX,
  ChevronDown,
  ChevronUp,
  Activity,
  Compass,
  History,
  Play,
  RotateCcw,
  Store,
  Building2,
  Table as TableIcon,
  LayoutGrid,
  CalendarDays,
  ExternalLink
} from 'lucide-react';
import { Ticket, TecnicoInfo, ZonaInfo, EquipoCronico } from '../types';
import zonasReferencia from '../data/zonasTecnicosReferencia.json';
import agendaDataRaw from '../data/agendaData.json';
import { formatTimeClean, ZONA_TECNICA_TO_LOCAL, getZonaLabelWithLocal } from '../utils/formatters';
import {
  getActiveSupervisedZonas,
  isSupervisedTechnician,
  isUnassignedTechLabel,
  normalizeTechName,
} from '../core/supervisedTechnicians';
import { TechnicianDailyAgendaModal } from './TechnicianDailyAgendaModal';
import { MapaAgendaDiaria } from './MapaAgendaDiaria';
import { ControlInicioJornadaPanel } from '../features/agenda/ControlInicioJornadaPanel';
import { AgendaKpiSummaryGrid, AgendaReconciledStats } from '../features/agenda/AgendaKpiSummaryGrid';
import {
  AuditoriaInstalacionAlertCard,
  isAuditoriaInstalacionTicket,
} from '../features/agenda/AuditoriaInstalacionAlertCard';
import {
  isAiecTicket,
  ResolvedTicketSla,
  resolveTicketSlaExpiration,
} from '../features/agenda/agendaSlaAndScope';
import { buildDynamicControlInicioList, sanitizeLiveAgendaTickets } from '../features/agenda/controlInicioEngine';
import { AgendaReportOriginBar } from '../features/agenda/AgendaReportOriginBar';
import { AgendaReportOriginKey, classifyTicketReportOrigin } from '../features/agenda/agendaSlotMerger';
import type { HeaderAgendaQuickFilter } from './Header';
import { matchesDedicatedAtmSearch } from '../features/analisis-atenciones/atencionesDurationAndAtm';

interface SlaMonitorProps {
  tickets: Ticket[];
  tecnicos: TecnicoInfo[];
  zonas: ZonaInfo[];
  cronicos: EquipoCronico[];
  quickLinkFilter?: { type: HeaderAgendaQuickFilter; nonce: number } | null;
  onSelectTicket: (ticket: Ticket) => void;
  onOpenCronicoDetail: (cronico: EquipoCronico) => void;
}

export const SlaMonitor: React.FC<SlaMonitorProps> = ({
  tickets: propTickets,
  tecnicos,
  zonas,
  cronicos,
  quickLinkFilter,
  onSelectTicket,
  onOpenCronicoDetail
}) => {
  // Dataset activo de Agenda Diaria: prioriza siempre la carga web/Supabase (`propTickets`, hasta 2.500 pedidos)
  // y purga automáticamente fantasmas heredados del snapshot estático cuando se subió un nuevo `Asignados.xls`.
  const tickets = useMemo(() => {
    const raw =
      propTickets && propTickets.length > 0 && propTickets.length <= 2500
        ? propTickets
        : (agendaDataRaw as unknown as Ticket[]);
    return sanitizeLiveAgendaTickets(raw);
  }, [propTickets]);
  // Dynamic Current Dates (Hoy y Día Posterior) + Regla horaria (<15 hs = Hoy | >=15 hs = Hoy + Mañana)
  const { todayStr, tomorrowStr, isAfter15Hs } = useMemo(() => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const today = `${pad(now.getDate())}/${pad(now.getMonth() + 1)}/${now.getFullYear()}`;
    const tmrw = new Date(now);
    tmrw.setDate(tmrw.getDate() + 1);
    const tomorrow = `${pad(tmrw.getDate())}/${pad(tmrw.getMonth() + 1)}/${tmrw.getFullYear()}`;
    return { todayStr: today, tomorrowStr: tomorrow, isAfter15Hs: now.getHours() >= 15 };
  }, []);

  const [search, setSearch] = useState('');
  const [atmSearch, setAtmSearch] = useState('');
  const [dateFilter, setDateFilter] = useState<'HOY' | 'MANANA' | 'HOY_Y_MANANA' | 'TODOS'>('TODOS');
  const [reportOriginFilter, setReportOriginFilter] = useState<AgendaReportOriginKey>('ALL');
  
  const [selectedRegion, setSelectedRegion] = useState<string>('ALL');
  const [selectedZonaLocal, setSelectedZonaLocal] = useState<string>('ALL');
  const [selectedZona, setSelectedZona] = useState<string>('ALL');
  const [selectedTecnico, setSelectedTecnico] = useState<string>('ALL');
  const [selectedCliente, setSelectedCliente] = useState<string>('ALL');
  const [selectedEstado, setSelectedEstado] = useState<string>('ALL');
  const [selectedYear, setSelectedYear] = useState<string>('ALL');
  const [specialFilter, setSpecialFilter] = useState<'ALL' | 'SC_PENDIENTES' | 'SC_SIN_ASIGNAR' | 'SC_PENDIENTES_ASIGNADOS' | 'MP_DEFICIENTE' | 'REINCIDENTE' | 'ASIGNADO_COT' | 'MOVIL_S' | 'MP_PENDIENTE' | 'ADICIONAL_PENDIENTE' | 'AIEC' | 'PPR_SUSPENDIDOS' | 'DESVIO_COT' | 'AUDITORIA_INSTALACION'>('ALL');
  const [slaFilter, setSlaFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'OK'>('ALL');
  const [sortBy, setSortBy] = useState<'sla_desc' | 'sla_asc' | 'pedido' | 'cliente' | 'fecha'>('sla_desc');
  const [agendaDisplayMode, setAgendaDisplayMode] = useState<'TABLA' | 'MAPA'>('TABLA');

  // Floating Agenda Modal & Dynamic Control de Inicio Rows (strictly by Tec Asignado)
  const [selectedTechAgenda, setSelectedTechAgenda] = useState<string | null>(null);
  const controlInicioRows = useMemo(
    () => buildDynamicControlInicioList(tickets, todayStr, tomorrowStr),
    [tickets, todayStr, tomorrowStr]
  );

  // Pagination state (20, 40, 100, 200)
  const [pageSize, setPageSize] = useState<number>(40);
  const [currentPage, setCurrentPage] = useState<number>(1);

  // Active Supervised Roster & Reference Map
  const activeZonasRef = useMemo(() => {
    const live = getActiveSupervisedZonas();
    return live && live.length > 0 ? live : zonasReferencia;
  }, [tickets]);

  const masterTecMap = useMemo(() => {
    const map = new Map<string, typeof zonasReferencia[0]>();
    activeZonasRef.forEach(z => {
      const name = z.nombre || (z as any).tecnico || '';
      if (name) {
        map.set(name.toLowerCase(), z as any);
        map.set(normalizeTechName(name), z as any);
      }
    });
    return map;
  }, [activeZonasRef]);

  // Regions list: Strictly PATAGONIA and SUROESTE
  const regionsList = useMemo(() => {
    return ['PATAGONIA', 'SUROESTE'];
  }, []);

  // Available Zonas Locales based on Selected Region
  const availableZonasLocales = useMemo(() => {
    const set = new Set<string>();
    activeZonasRef.forEach(z => {
      if (selectedRegion === 'ALL' || z.region === selectedRegion) {
        if (z.zonaLocal) set.add(z.zonaLocal);
      }
    });
    return Array.from(set).sort();
  }, [activeZonasRef, selectedRegion]);

  // Dependent Zonas list strictly from Supervised Roster
  const availableZonas = useMemo(() => {
    const set = new Set<string>();
    activeZonasRef.forEach(z => {
      const matchRegion = selectedRegion === 'ALL' || z.region === selectedRegion;
      const matchZonaLocal = selectedZonaLocal === 'ALL' || z.zonaLocal === selectedZonaLocal;
      if (matchRegion && matchZonaLocal && z.zonaTecnica) {
        set.add(z.zonaTecnica);
      }
    });
    return Array.from(set).sort();
  }, [activeZonasRef, selectedRegion, selectedZonaLocal]);

  // Dependent Tecnicos list STRICTLY from Supervised Technicians Roster (never foreign techs)
  const availableTecnicos = useMemo(() => {
    const set = new Set<string>();
    activeZonasRef.forEach(z => {
      const name = z.nombre || (z as any).tecnico || '';
      if (!name) return;
      const matchRegion = selectedRegion === 'ALL' || z.region === selectedRegion;
      const matchZonaLocal = selectedZonaLocal === 'ALL' || z.zonaLocal === selectedZonaLocal;
      const matchZona = selectedZona === 'ALL' || z.zonaTecnica === selectedZona;
      if (matchRegion && matchZonaLocal && matchZona) {
        set.add(name);
      }
    });
    tickets.forEach(t => {
      if (isUnassignedTechLabel(t.tecnico) || !isSupervisedTechnician(t.tecnico)) return;
      const master = masterTecMap.get(normalizeTechName(t.tecnico));
      if (!master) return;
      const matchRegion = selectedRegion === 'ALL' || master.region === selectedRegion;
      const matchZonaLocal = selectedZonaLocal === 'ALL' || master.zonaLocal === selectedZonaLocal;
      const matchZona = selectedZona === 'ALL' || master.zonaTecnica === selectedZona;
      if (matchRegion && matchZonaLocal && matchZona) {
        set.add(master.nombre || t.tecnico);
      }
    });
    return Array.from(set).sort();
  }, [activeZonasRef, tickets, selectedRegion, selectedZonaLocal, selectedZona, masterTecMap]);

  // Handle Region Change: reset dependent filters
  const handleRegionChange = (newRegion: string) => {
    setSelectedRegion(newRegion);
    setSelectedZonaLocal('ALL');
    setSelectedZona('ALL');
    setSelectedTecnico('ALL');
    setCurrentPage(1);
  };

  // Handle Zona Local Change: reset zone and technician
  const handleZonaLocalChange = (newLocal: string) => {
    setSelectedZonaLocal(newLocal);
    setSelectedZona('ALL');
    setSelectedTecnico('ALL');
    setCurrentPage(1);
  };

  // Handle Zona Change: reset technician if not in zona
  const handleZonaChange = (newZona: string) => {
    setSelectedZona(newZona);
    setSelectedTecnico('ALL');
    setCurrentPage(1);
  };

  // Handle Tecnico Change: auto-synchronize Region, Zona Local & Zona Técnica
  const handleTecnicoChange = (newTec: string) => {
    setSelectedTecnico(newTec);
    if (newTec !== 'ALL') {
      setSpecialFilter('ALL');
      const masterInfo = masterTecMap.get(newTec.toLowerCase());
      if (masterInfo) {
        if (masterInfo.region) {
          setSelectedRegion(masterInfo.region);
        }
        if (masterInfo.zonaLocal) {
          setSelectedZonaLocal(masterInfo.zonaLocal);
        }
        if (masterInfo.zonaTecnica) {
          setSelectedZona(masterInfo.zonaTecnica);
        }
      }
    }
    setCurrentPage(1);
  };

  // Dedicated selection from technician card in Control de Inicio
  const handleSelectTecnicoFromCard = (newTec: string) => {
    setSelectedTecnico(newTec);
    setSpecialFilter('ALL');
    setDateFilter('TODOS');
    setSearch('');
    const masterInfo = masterTecMap.get(newTec.toLowerCase());
    if (masterInfo) {
      if (masterInfo.region) setSelectedRegion(masterInfo.region);
      if (masterInfo.zonaLocal) setSelectedZonaLocal(masterInfo.zonaLocal);
      if (masterInfo.zonaTecnica) setSelectedZona(masterInfo.zonaTecnica);
    }
    setCurrentPage(1);
    const el = document.getElementById('agenda-table-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  // Unique clients
  const clientesList = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach(t => { if (t.cliente) set.add(t.cliente); });
    return Array.from(set).sort();
  }, [tickets]);

  // Unique states
  const estadosList = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach(t => { if (t.estado) set.add(t.estado); });
    return Array.from(set).sort();
  }, [tickets]);

  // Available Years
  const availableYears = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach(t => {
      const dStr = String(t.fCoorDate || t.fechaCoordinada || (t as any).fechaFin || (t as any).fecha || '');
      const m = dStr.match(/\b(202[0-9])\b/);
      if (m) set.add(m[1]);
      else {
        const m2 = dStr.match(/\/(2[0-9])\b/);
        if (m2) set.add('20' + m2[1]);
      }
    });
    return Array.from(set).sort().reverse();
  }, [tickets]);

  // Chronic map for quick badge check
  const cronicoMap = useMemo(() => {
    const map = new Map<string, EquipoCronico>();
    cronicos.forEach(c => map.set(c.luno, c));
    return map;
  }, [cronicos]);

  // Fast counts based on dynamic today and tomorrow
  const hoyCount = useMemo(() => {
    return tickets.filter(t => t.fCoorDate === todayStr || (t.fechaCoordinada && t.fechaCoordinada.includes(todayStr))).length;
  }, [tickets, todayStr]);

  const mananaCount = useMemo(() => {
    return tickets.filter(t => t.fCoorDate === tomorrowStr || (t.fechaCoordinada && t.fechaCoordinada.includes(tomorrowStr))).length;
  }, [tickets, tomorrowStr]);

  const hoyYMananaCount = useMemo(() => {
    return tickets.filter(t => 
      t.fCoorDate === todayStr || t.fCoorDate === tomorrowStr ||
      (t.fechaCoordinada && (t.fechaCoordinada.includes(todayStr) || t.fechaCoordinada.includes(tomorrowStr)))
    ).length;
  }, [tickets, todayStr, tomorrowStr]);

  // Resolved SLA map (evaluates BNA Detalle Falla vs Fecha Vto against live clock)
  const resolvedSlaById = useMemo(() => {
    const map = new Map<string, ResolvedTicketSla>();
    const now = new Date();
    tickets.forEach((t) => {
      map.set(t.id, resolveTicketSlaExpiration(t, now));
    });
    return map;
  }, [tickets]);

  // Set of addresses of all currently coordinated orders (to match AIEC at same address)
  const coordinatedAddresses = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach((t) => {
      if (!isUnassignedTechLabel(t.tecnico) && t.direccion) {
        set.add(`${(t.cliente || '').trim().toLowerCase()}|${(t.direccion || '').trim().toLowerCase()}`);
      }
    });
    return set;
  }, [tickets]);

  // Reconciled KPI stats (100% consistent across KPI cards, Control de Inicio, and Table)
  const agendaStats = useMemo<AgendaReconciledStats>(() => {
    let asignadosTotal = 0;
    let asignadosHoy = 0;
    let movilSCount = 0;
    let scSinAsignar = 0;
    let aiecSinAsignar = 0;
    let pendientesAsignadosCot = 0;
    let slaCritico = 0;
    let slaWarning = 0;
    let slaOk = 0;
    let sinSlaCount = 0;
    let mpDeficiente = 0;

    for (const t of tickets) {
      const isAssigned = !isUnassignedTechLabel(t.tecnico);
      const isToday =
        Boolean(todayStr) &&
        (t.fCoorDate === todayStr || Boolean(t.fechaCoordinada && t.fechaCoordinada.includes(todayStr)));
      const isPendOrigin = Boolean((t as any).esPendiente || t.origenFlujo === 'SC_PENDIENTE');
      const aiec = isAiecTicket(t);

      if (isAssigned) {
        asignadosTotal++;
        if (isToday) asignadosHoy++;
        if (t.notificadoMovil || t.m === 'S') movilSCount++;
        if (isPendOrigin) pendientesAsignadosCot++;
      } else if (aiec) {
        aiecSinAsignar++;
      } else {
        scSinAsignar++;
      }

      if (t.esMpDeficiente) mpDeficiente++;

      const sla = resolvedSlaById.get(t.id) || resolveTicketSlaExpiration(t);
      if (sla.bucket === 'CRITICAL') slaCritico++;
      else if (sla.bucket === 'WARNING') slaWarning++;
      else if (sla.bucket === 'OK') slaOk++;
      else sinSlaCount++;
    }

    return {
      total: tickets.length,
      asignadosTotal,
      asignadosHoy,
      movilSCount,
      scSinAsignar,
      aiecSinAsignar,
      pendientesAsignadosCot,
      slaCritico,
      slaWarning,
      slaOk,
      sinSlaCount,
      mpDeficiente,
      supervisedTechCount: activeZonasRef.length,
    };
  }, [tickets, todayStr, resolvedSlaById, activeZonasRef.length]);

  const movilSCount = agendaStats.movilSCount;
  const totalAsignadosCOT = agendaStats.asignadosTotal;
  const scPendientesTotal = agendaStats.pendientesAsignadosCot + agendaStats.scSinAsignar;
  const scSinAsignar = agendaStats.scSinAsignar;
  const mpDeficienteTotal = agendaStats.mpDeficiente;
  const pprSuspendidosCount = useMemo(
    () =>
      tickets.filter(
        (t) =>
          t.cierre === 'PPR' ||
          t.suspensionPrevia?.codigoCierre === 'PPR' ||
          t.suspensionPrevia?.codCierre === 'PPR'
      ).length,
    [tickets]
  );
  const desvioCotCount = useMemo(
    () => tickets.filter((t) => Boolean(t.asignadoFueraNomina)).length,
    [tickets]
  );
  const auditoriaInstalacionTickets = useMemo(
    () => tickets.filter((t) => isAuditoriaInstalacionTicket(t)),
    [tickets]
  );

  // Count open orders per equipment (luno) to cross-reference sibling pending orders directly in Agenda
  const openOrdersByLuno = useMemo(() => {
    const map = new Map<string, number>();
    for (const tk of tickets) {
      const l = String(tk.luno || tk.equipo || '').trim().toUpperCase();
      if (l && l !== '-' && l !== '0') map.set(l, (map.get(l) || 0) + 1);
    }
    return map;
  }, [tickets]);

  // React to Header KPI Pill clicks (SLA Vencido, Reincidentes, Por Vencer <= 4h)
  useEffect(() => {
    if (!quickLinkFilter) return;
    setSearch('');
    setAtmSearch('');
    setDateFilter('TODOS');
    setReportOriginFilter('ALL');
    setSelectedRegion('ALL');
    setSelectedZonaLocal('ALL');
    setSelectedZona('ALL');
    setSelectedTecnico('ALL');
    setSelectedCliente('ALL');
    setSelectedEstado('ALL');
    setSelectedYear('ALL');
    setAgendaDisplayMode('TABLA');
    setCurrentPage(1);

    if (quickLinkFilter.type === 'CRITICAL') {
      setSlaFilter('CRITICAL');
      setSpecialFilter('ALL');
    } else if (quickLinkFilter.type === 'WARNING') {
      setSlaFilter('WARNING');
      setSpecialFilter('ALL');
    } else if (quickLinkFilter.type === 'REINCIDENTE') {
      setSlaFilter('ALL');
      setSpecialFilter('REINCIDENTE');
    }

    setTimeout(() => {
      document.getElementById('agenda-table-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, [quickLinkFilter?.nonce]);

  // Filtered & Sorted Tickets
  const filteredTickets = useMemo(() => {
    return tickets.filter(t => {
      if (reportOriginFilter !== 'ALL' && classifyTicketReportOrigin(t).key !== reportOriginFilter) {
        return false;
      }
      // Dedicated ATM / Luno search (strictly matches ATM column only)
      if (atmSearch.trim() && !matchesDedicatedAtmSearch(t.luno || t.equipo, atmSearch)) {
        return false;
      }

      // Date Filter (Agenda de Hoy, Mañana, Hoy + Mañana vs Todos)
      if (dateFilter === 'HOY') {
        const isToday = t.fCoorDate === todayStr || (t.fechaCoordinada && t.fechaCoordinada.includes(todayStr));
        if (!isToday) return false;
      } else if (dateFilter === 'MANANA') {
        const isTomorrow = t.fCoorDate === tomorrowStr || (t.fechaCoordinada && t.fechaCoordinada.includes(tomorrowStr));
        if (!isTomorrow) return false;
      } else if (dateFilter === 'HOY_Y_MANANA') {
        const isTodayOrTomorrow = t.fCoorDate === todayStr || t.fCoorDate === tomorrowStr ||
          (t.fechaCoordinada && (t.fechaCoordinada.includes(todayStr) || t.fechaCoordinada.includes(tomorrowStr)));
        if (!isTodayOrTomorrow) return false;
      }

      // Search
      if (search.trim()) {
        const query = search.toLowerCase();
        const match = 
          t.pedido.toLowerCase().includes(query) ||
          t.cliente.toLowerCase().includes(query) ||
          (t.clienteReal && t.clienteReal.toLowerCase().includes(query)) ||
          (t.sucursalRelevamiento && t.sucursalRelevamiento.toLowerCase().includes(query)) ||
          t.luno.toLowerCase().includes(query) ||
          t.tecnico.toLowerCase().includes(query) ||
          t.localidad.toLowerCase().includes(query) ||
          t.direccion.toLowerCase().includes(query) ||
          (t.detalleFalla && t.detalleFalla.toLowerCase().includes(query));
        if (!match) return false;
      }

      const master = masterTecMap.get(t.tecnico?.toLowerCase());
      const ticketRegion = master?.region || t.region || 'PATAGONIA';
      const ticketZonaLocal = master?.zonaLocal || t.zonaLocal || ZONA_TECNICA_TO_LOCAL[t.zonaTecnica || t.zona] || 'General';
      const ticketZona = master?.zonaTecnica || t.zonaTecnica || t.zona;

      // Strict regional boundary: ONLY PATAGONIA and SUROESTE
      const isAllowedRegion = (ticketRegion === 'PATAGONIA' || ticketRegion === 'SUROESTE' || t.region === 'PATAGONIA' || t.region === 'SUROESTE');
      if (!isAllowedRegion) return false;

      // Year Filter
      if (selectedYear !== 'ALL') {
        const dStr = String(t.fCoorDate || t.fechaCoordinada || (t as any).fechaFin || (t as any).fecha || '');
        const m = dStr.match(/\b(202[0-9])\b/);
        const y = m ? m[1] : (dStr.match(/\/(2[0-9])\b/) ? '20' + dStr.match(/\/(2[0-9])\b/)![1] : '2026');
        if (y !== selectedYear) return false;
      }

      // Region Filter
      if (selectedRegion !== 'ALL') {
        if (ticketRegion !== selectedRegion && t.region !== selectedRegion) return false;
      }

      // Zona Local Filter
      if (selectedZonaLocal !== 'ALL') {
        if (ticketZonaLocal !== selectedZonaLocal) return false;
      }

      // Zona Filter (Cleaned to avoid string suffix mismatches like "(Oeste)")
      if (selectedZona !== 'ALL') {
        const cleanSelectedZona = selectedZona.replace(/\s*\([^)]*\)/g, '').trim();
        const tZona = (t.zonaTecnica || t.zona || '').trim();
        const match = tZona === selectedZona || tZona === cleanSelectedZona || ticketZona === selectedZona || ticketZona === cleanSelectedZona;
        if (!match) {
          const isMyTech = selectedTecnico !== 'ALL' && t.tecnico && t.tecnico.toLowerCase() === selectedTecnico.toLowerCase();
          if (!isMyTech) return false;
        }
      }

      // Tecnico Filter: includes tickets assigned to the technician AND pending SCs in the technician's zone
      if (selectedTecnico !== 'ALL') {
        const isAssignedToThisTech = t.tecnico && t.tecnico.toLowerCase() === selectedTecnico.toLowerCase();
        
        const master = masterTecMap.get(selectedTecnico.toLowerCase());
        const techZonaTecnica = (master?.zonaTecnica || '').trim();
        const techZonaLocal = (master?.zonaLocal || '').trim();
        
        const isPendingScInZone = (t.esScVigente || t.concepto === 'SC') && 
          (t.alertaSinAsignar || !t.tecnico || t.tecnico.toLowerCase() === 'sin asignar') &&
          (
            (techZonaTecnica && (t.zonaTecnica === techZonaTecnica || t.zona === techZonaTecnica)) ||
            (techZonaLocal && (t.zonaLocal === techZonaLocal || ZONA_TECNICA_TO_LOCAL[t.zonaTecnica || t.zona] === techZonaLocal))
          );

        if (!isAssignedToThisTech && !isPendingScInZone) {
          return false;
        }
      }

      // Cliente Filter
      if (selectedCliente !== 'ALL' && t.cliente !== selectedCliente) return false;

      // Estado Filter
      if (selectedEstado !== 'ALL' && t.estado !== selectedEstado) return false;

      // Special Filter (100% aligned with AgendaKpiSummaryGrid buckets)
      const ticketSla = resolvedSlaById.get(t.id) || resolveTicketSlaExpiration(t);
      const isAssigned = !isUnassignedTechLabel(t.tecnico);
      const isPendOrigin = Boolean((t as any).esPendiente || t.origenFlujo === 'SC_PENDIENTE');

      if (specialFilter === 'SC_PENDIENTES') {
        if (!isPendOrigin && !(!isAssigned && !isAiecTicket(t))) return false;
      }
      if (specialFilter === 'SC_SIN_ASIGNAR') {
        if (isAssigned || isAiecTicket(t)) return false;
      }
      if (specialFilter === 'SC_PENDIENTES_ASIGNADOS') {
        if (!isPendOrigin || !isAssigned) return false;
      }
      if (specialFilter === 'ASIGNADO_COT') {
        if (!isAssigned) return false;
      }
      if (specialFilter === 'MP_DEFICIENTE' && !t.esMpDeficiente) return false;
      if (specialFilter === 'MOVIL_S' && (!isAssigned || (!t.notificadoMovil && t.m !== 'S'))) return false;
      if (specialFilter === 'MP_PENDIENTE' && !t.alertaMpPendiente) return false;
      if (specialFilter === 'ADICIONAL_PENDIENTE' && !t.alertaAdicionalPendiente) return false;
      if (specialFilter === 'REINCIDENTE' && (!t.reincidenciaCount || t.reincidenciaCount <= 0) && !cronicoMap.has(t.luno)) return false;
      if (specialFilter === 'AIEC' && ticketSla.bucket !== 'SIN_SLA') return false;
      if (
        specialFilter === 'PPR_SUSPENDIDOS' &&
        t.cierre !== 'PPR' &&
        t.suspensionPrevia?.codigoCierre !== 'PPR' &&
        t.suspensionPrevia?.codCierre !== 'PPR'
      ) {
        return false;
      }
      if (specialFilter === 'DESVIO_COT' && !t.asignadoFueraNomina) return false;
      if (specialFilter === 'AUDITORIA_INSTALACION' && !isAuditoriaInstalacionTicket(t)) return false;

      // SLA Filter (excludes AIEC / Sin SLA from CRITICAL, WARNING and OK)
      if (slaFilter === 'CRITICAL' && ticketSla.bucket !== 'CRITICAL') return false;
      if (slaFilter === 'WARNING' && ticketSla.bucket !== 'WARNING') return false;
      if (slaFilter === 'OK' && ticketSla.bucket !== 'OK') return false;

      return true;
    }).sort((a, b) => {
      if (sortBy === 'sla_desc') return b.slaPorcentaje - a.slaPorcentaje;
      if (sortBy === 'sla_asc') return a.slaPorcentaje - b.slaPorcentaje;
      if (sortBy === 'pedido') return a.pedido.localeCompare(b.pedido);
      if (sortBy === 'cliente') return a.cliente.localeCompare(b.cliente);
      return 0;
    });
  }, [tickets, reportOriginFilter, search, atmSearch, dateFilter, selectedYear, selectedRegion, selectedZonaLocal, selectedZona, selectedTecnico, selectedCliente, selectedEstado, specialFilter, slaFilter, sortBy, cronicoMap, masterTecMap, resolvedSlaById]);

  // Reset page to 1 when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [reportOriginFilter, search, atmSearch, dateFilter, selectedYear, selectedRegion, selectedZonaLocal, selectedZona, selectedTecnico, selectedCliente, selectedEstado, specialFilter, slaFilter, sortBy, pageSize]);

  // Pagination calculations
  const totalPages = Math.ceil(filteredTickets.length / pageSize) || 1;
  const paginatedTickets = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTickets.slice(start, start + pageSize);
  }, [filteredTickets, currentPage, pageSize]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = ["Pedido", "Cliente", "Equipo", "Región", "Zona Local", "Zona Técnica", "Localidad", "Técnico", "Detalle Falla", "Estado", "Móvil (M)", "SLA%", "Hs Restantes", "Fecha Coordinada", "Alerta MP", "Alerta AIEC"];
    const rows = filteredTickets.map(t => [
      t.pedido,
      `"${t.cliente}"`,
      t.luno,
      t.region || 'Patagonia',
      ZONA_TECNICA_TO_LOCAL[t.zonaTecnica || t.zona] || 'General',
      t.zonaTecnica || t.zona,
      `"${t.localidad}"`,
      `"${t.tecnico}"`,
      `"${(t.detalleFalla || '').replace(/"/g, '""')}"`,
      t.estado,
      t.notificadoMovil || t.m === 'S' ? 'S' : 'N',
      t.slaPorcentaje,
      t.hsSla,
      formatTimeClean(t.fechaCoordinada),
      t.alertaMpSinAsignar ? 'MP PENDIENTE SIN ASIGNAR' : (t.alertaMpPendiente ? 'MP PENDIENTE' : 'NO'),
      t.alertaAdicionalPendiente ? 'ADICIONAL AIEC' : 'NO'
    ]);
    const csvContent = "data:text/csv;charset=utf-8," + [headers.join(","), ...rows.map(e => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `control_sla_agenda_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const scrollToAgendaTable = () => {
    setTimeout(() => {
      document.getElementById('agenda-table-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const activeFilterName = useMemo(() => {
    if (slaFilter === 'CRITICAL') return 'SLA Crítico / >85%';
    if (slaFilter === 'OK') return 'En Término <65%';
    if (slaFilter === 'WARNING') return 'SLA Advertencia 65-85%';
    if (specialFilter === 'ASIGNADO_COT') return 'Asignados COT';
    if (specialFilter === 'MP_DEFICIENTE') return 'MP Deficiente <30d';
    if (specialFilter === 'SC_PENDIENTES_ASIGNADOS') return 'Pendientes Asignados COT';
    if (specialFilter === 'SC_SIN_ASIGNAR') return 'Sin Asignar (Pat/Sur)';
    if (specialFilter === 'MOVIL_S') return 'Informados al Móvil (M=S)';
    if (specialFilter === 'SC_PENDIENTES') return 'SC Pendientes Región';
    if (specialFilter === 'REINCIDENTE') return 'Reincidentes (R > 0)';
    if (specialFilter === 'MP_PENDIENTE') return 'Con MP Pendiente';
    if (specialFilter === 'ADICIONAL_PENDIENTE') return 'Con Adicional AIEC';
    if (specialFilter === 'AIEC') return 'AIEC (Sin SLA)';
    if (specialFilter === 'AUDITORIA_INSTALACION') return 'Auditorías de Instalación';
    if (reportOriginFilter === 'PENDIENTES_PATAGONIA') return 'Reporte: Pendientes Patagonia';
    if (reportOriginFilter === 'PENDIENTES_SUROESTE') return 'Reporte: Pendientes Suroeste';
    if (reportOriginFilter === 'ADICIONALES_PATAGONIA') return 'Reporte: Adicionales Patagonia';
    if (reportOriginFilter === 'ADICIONALES_SUROESTE') return 'Reporte: Adicionales Suroeste';
    if (reportOriginFilter === 'ASIGNADOS_COT') return 'Reporte: Asignados COT';
    return null;
  }, [slaFilter, specialFilter, reportOriginFilter]);

  return (
    <div className="space-y-6">
      
      {/* Top Reconciled KPI Summary Grid (Supervised Scope Only) */}
      <AgendaKpiSummaryGrid
        stats={agendaStats}
        todayStr={todayStr}
        specialFilter={specialFilter}
        slaFilter={slaFilter}
        dateFilter={dateFilter}
        onSelectTotal={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter('ALL');
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
        onSelectAsignados={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter((prev) => (prev === 'ASIGNADO_COT' && dateFilter === 'TODOS' ? 'ALL' : 'ASIGNADO_COT'));
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
        onSelectAsignadosHoy={() => {
          setCurrentPage(1);
          setDateFilter('HOY');
          setSpecialFilter('ASIGNADO_COT');
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
        onSelectMovilS={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter((prev) => (prev === 'MOVIL_S' ? 'ALL' : 'MOVIL_S'));
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
        onSelectPendientesAsignados={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter((prev) => (prev === 'SC_PENDIENTES_ASIGNADOS' ? 'ALL' : 'SC_PENDIENTES_ASIGNADOS'));
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
        onSelectScSinAsignar={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter((prev) => (prev === 'SC_SIN_ASIGNAR' ? 'ALL' : 'SC_SIN_ASIGNAR'));
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
        onSelectAiec={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter((prev) => (prev === 'AIEC' ? 'ALL' : 'AIEC'));
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
        onSelectSlaBucket={(bucket) => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter('ALL');
          setSlaFilter((prev) => (prev === bucket ? 'ALL' : bucket));
          scrollToAgendaTable();
        }}
        onSelectMpDeficiente={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setSpecialFilter((prev) => (prev === 'MP_DEFICIENTE' ? 'ALL' : 'MP_DEFICIENTE'));
          setSlaFilter('ALL');
          scrollToAgendaTable();
        }}
      />

      {/* Tarjeta condicional exclusiva para pedidos abiertos como "AUDITORIA DE INSTALACION" (Mariano / Marcos) */}
      <AuditoriaInstalacionAlertCard
        tickets={auditoriaInstalacionTickets}
        isActive={specialFilter === 'AUDITORIA_INSTALACION'}
        onToggleFilter={() => {
          setCurrentPage(1);
          setDateFilter('TODOS');
          setReportOriginFilter('ALL');
          setSelectedRegion('ALL');
          setSelectedZonaLocal('ALL');
          setSelectedZona('ALL');
          setSelectedTecnico('ALL');
          setSlaFilter('ALL');
          setSpecialFilter((prev) => (prev === 'AUDITORIA_INSTALACION' ? 'ALL' : 'AUDITORIA_INSTALACION'));
          scrollToAgendaTable();
        }}
        onSelectTicket={onSelectTicket}
      />

      {/* CONTROL DE INICIO DE JORNADA (MARCAJE DE ASISTENCIA 07:00 - 10:00 HS) */}
      <ControlInicioJornadaPanel rows={controlInicioRows} onSelectTechAgenda={setSelectedTechAgenda} />

      {/* Filter Toolbar */}
      <div className="bg-[#f1f5f9] border border-slate-300 p-4 rounded-xl space-y-4 shadow-xs">
        
        {/* Date Selector Switcher Bar & Quick Filters */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
          
          {/* Date Selector Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 mr-1">
              <Calendar className="w-3.5 h-3.5 text-teal-600" /> Fecha Coord.:
            </span>
            <div className="flex flex-wrap items-center bg-slate-200/80 border border-slate-300 rounded-xl p-1 gap-1">
              <button
                onClick={() => { setDateFilter('HOY'); setCurrentPage(1); }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  dateFilter === 'HOY'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-300/80'
                }`}
                title={`Pedidos con Fecha de Coordinación hoy (${todayStr}) — vista por defecto antes de las 15:00 hs`}
              >
                <span>🕒 Hoy ({todayStr})</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  dateFilter === 'HOY' ? 'bg-teal-900 text-teal-100' : 'bg-slate-300 text-slate-700'
                }`}>
                  {hoyCount}
                </span>
              </button>

              <button
                onClick={() => { setDateFilter('HOY_Y_MANANA'); setCurrentPage(1); }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  dateFilter === 'HOY_Y_MANANA'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-300/80'
                }`}
                title={`Pedidos con Fecha de Coordinación hoy (${todayStr}) o mañana (${tomorrowStr}) — vista por defecto desde las 15:00 hs`}
              >
                <span>📅 Hoy + Mañana ({todayStr.slice(0, 5)} y {tomorrowStr.slice(0, 5)})</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  dateFilter === 'HOY_Y_MANANA' ? 'bg-teal-900 text-teal-100' : 'bg-slate-300 text-slate-700'
                }`}>
                  {hoyYMananaCount}
                </span>
              </button>

              <button
                onClick={() => { setDateFilter('MANANA'); setCurrentPage(1); }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  dateFilter === 'MANANA'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-300/80'
                }`}
                title={`Ver pedidos coordinados para el día siguiente (${tomorrowStr})`}
              >
                <span>☀️ Mañana ({tomorrowStr})</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  dateFilter === 'MANANA' ? 'bg-teal-900 text-teal-100' : 'bg-slate-300 text-slate-700'
                }`}>
                  {mananaCount}
                </span>
              </button>

              <button
                onClick={() => { setDateFilter('TODOS'); setCurrentPage(1); }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition ${
                  dateFilter === 'TODOS'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-slate-300/80'
                }`}
                title="Ver todos los pedidos sin filtro de fecha (incluye sin coordinar y pendientes)"
              >
                <span>📋 Todos</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  dateFilter === 'TODOS' ? 'bg-teal-900 text-teal-100' : 'bg-slate-300 text-slate-700'
                }`}>
                  {tickets.length}
                </span>
              </button>
            </div>
            <span className="text-[11px] text-slate-600 bg-white border border-slate-300 px-2.5 py-1 rounded-lg font-medium tabular-nums">
              {dateFilter === 'TODOS'
                ? 'Vista unificada: Todos los Pendientes + Adicionales (Patagonia y Suroeste)'
                : isAfter15Hs
                ? `Corte ≥15 hs: Coord. Hoy (${todayStr}) + Mañana (${tomorrowStr})`
                : `Corte <15 hs: Coord. Hoy (${todayStr})`}
            </span>
          </div>

          {/* Quick Mobile S Toggle */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSpecialFilter(prev => prev === 'MOVIL_S' ? 'ALL' : 'MOVIL_S')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition ${
                specialFilter === 'MOVIL_S'
                  ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                  : 'bg-slate-200/80 border-slate-300 text-slate-800 hover:border-teal-400'
              }`}
              title="Filtrar pedidos donde Columna H ('M') = 'S' (Informado a móvil del técnico)"
            >
              <Smartphone className={`w-3.5 h-3.5 ${specialFilter === 'MOVIL_S' ? 'text-white' : 'text-teal-600'}`} />
              <span>📱 Informados al Móvil (M = S)</span>
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                specialFilter === 'MOVIL_S' ? 'bg-teal-900 text-teal-100' : 'bg-slate-300 text-slate-700'
              }`}>
                {movilSCount}
              </span>
            </button>
          </div>

        </div>

        {/* Search (Dedicated N° ATM + Free Search) & Sort & Export */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative sm:w-56 shrink-0">
            <Search className="w-4 h-4 text-teal-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={atmSearch}
              onChange={(e) => { setAtmSearch(e.target.value); setCurrentPage(1); }}
              placeholder="N° de ATM (ej: 11210, 52)"
              aria-label="Buscar sólo por número de ATM"
              className="w-full bg-white border border-teal-300 rounded-lg pl-9 pr-3 py-2 text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 shadow-xs"
            />
          </div>

          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }}
              placeholder="Buscar por N° Pedido, Cliente, Técnico, Detalle de Falla o Ciudad..."
              className="w-full bg-white border border-slate-300 rounded-lg pl-9 pr-4 py-2 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-500 shadow-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-600 flex items-center gap-1">
              <ArrowUpDown className="w-3.5 h-3.5 text-teal-600" /> Ordenar:
            </span>
            <select
              value={sortBy}
              onChange={(e: any) => setSortBy(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-2 px-2.5 focus:outline-none focus:border-teal-500 cursor-pointer shadow-xs font-medium"
            >
              <option value="sla_desc">Mayor % SLA (Más Urgentes)</option>
              <option value="sla_asc">Menor % SLA</option>
              <option value="pedido">N° de Pedido</option>
              <option value="cliente">Cliente (A-Z)</option>
            </select>

            <div className="flex items-center bg-slate-200/80 p-1 rounded-xl border border-slate-300">
              <button
                onClick={() => setAgendaDisplayMode('TABLA')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  agendaDisplayMode === 'TABLA'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
                title="Vista Tabla de Pedidos"
              >
                <TableIcon className="w-3.5 h-3.5" />
                <span>Tabla</span>
              </button>
              <button
                onClick={() => setAgendaDisplayMode('MAPA')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  agendaDisplayMode === 'MAPA'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
                title="Vista Mapa Geográfico & Recorridos"
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Mapa & Rutas</span>
              </button>
            </div>

            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 bg-slate-200/80 hover:bg-slate-300/80 text-slate-800 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 transition shadow-xs"
              title="Descargar lista filtrada en formato CSV"
            >
              <Download className="w-3.5 h-3.5 text-teal-600" />
              <span>CSV</span>
            </button>
          </div>

        </div>

        {/* Strictly Cascading / Dependent Dropdown Filters */}
        <div className={`grid grid-cols-2 sm:grid-cols-3 ${availableYears.length > 1 ? 'lg:grid-cols-7' : 'lg:grid-cols-6'} gap-2.5 pt-3 border-t border-slate-200`}>
          
          {/* 0. Año */}
          {availableYears.length > 1 && (
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
                Año
              </label>
              <select
                value={selectedYear}
                onChange={(e) => { setSelectedYear(e.target.value); setCurrentPage(1); }}
                className="w-full bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2 focus:outline-none focus:border-teal-500 font-medium shadow-xs"
              >
                <option value="ALL">Todos ({availableYears.length})</option>
                {availableYears.map(yr => (
                  <option key={yr} value={yr}>Año {yr}</option>
                ))}
              </select>
            </div>
          )}

          {/* 1. Región */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              1. Región Operativa
            </label>
            <select
              value={selectedRegion}
              onChange={(e) => handleRegionChange(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2 focus:outline-none focus:border-teal-500 font-medium shadow-xs"
            >
              <option value="ALL">Todas las Regiones</option>
              {regionsList.map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </div>

          {/* 2. Zona Local (Sector) */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              2. Zona Local
            </label>
            <select
              value={selectedZonaLocal}
              onChange={(e) => handleZonaLocalChange(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2 focus:outline-none focus:border-teal-500 font-medium shadow-xs"
            >
              <option value="ALL">Todas ({availableZonasLocales.length})</option>
              {availableZonasLocales.map(zl => (
                <option key={zl} value={zl}>{zl}</option>
              ))}
            </select>
          </div>

          {/* 3. Zona Técnica (Dependiente de Región & Zona Local con Formato ZT + Local) */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              3. Zona Técnica
            </label>
            <select
              value={selectedZona}
              onChange={(e) => handleZonaChange(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2 focus:outline-none focus:border-teal-500 font-medium shadow-xs"
            >
              <option value="ALL">Todas ({availableZonas.length})</option>
              {availableZonas.map(z => (
                <option key={z} value={z}>{getZonaLabelWithLocal(z)}</option>
              ))}
            </select>
          </div>

          {/* 4. Técnico Asignado (STRICTLY Dependent on Región + Zona Local + Zona Técnica) */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              4. Técnico ({availableTecnicos.length})
            </label>
            <select
              value={selectedTecnico}
              onChange={(e) => handleTecnicoChange(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2 focus:outline-none focus:border-teal-500 font-medium shadow-xs"
            >
              <option value="ALL">Todos los Técnicos ({availableTecnicos.length})</option>
              {availableTecnicos.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </div>

          {/* 5. Filtro de Alertas / Llamadas Especiales */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">
              5. Filtro Especial
            </label>
            <select
              value={specialFilter}
              onChange={(e: any) => setSpecialFilter(e.target.value)}
              className="w-full bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2 focus:outline-none focus:border-teal-500 font-semibold shadow-xs"
            >
              <option value="ALL">Sin Filtro Especial</option>
              <option value="SC_PENDIENTES">🚨 SC Pendientes Región ({scPendientesTotal})</option>
              <option value="SC_SIN_ASIGNAR">⚠️ SC Sin Asignar / Riesgo SLA ({scSinAsignar})</option>
              <option value="MP_DEFICIENTE">🚨 Riesgo MP Deficiente &lt;30d ({mpDeficienteTotal})</option>
              <option value="ASIGNADO_COT">📅 Asignados Flow COT ({totalAsignadosCOT})</option>
              <option value="REINCIDENTE">🔁 Reincidentes (R &gt; 0)</option>
              <option value="MOVIL_S">📱 Informado Móvil (M=S)</option>
              <option value="MP_PENDIENTE">⚠️ Con MP Pendiente</option>
              <option value="PPR_SUSPENDIDOS">⏸️ Suspendidos PPR / Repuesto ({pprSuspendidosCount})</option>
              {desvioCotCount > 0 && (
                <option value="DESVIO_COT">⚠️ Desvío COT • Fuera de nómina ({desvioCotCount})</option>
              )}
              <option value="ADICIONAL_PENDIENTE">📌 Con Adicional AIEC</option>
              <option value="AIEC">Sin SLA (AIEC / Relev.)</option>
            </select>
          </div>

          {/* 6. Cliente */}
          <div>
            <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 block mb-1">6. Cliente</label>
            <select
              value={selectedCliente}
              onChange={(e) => { setSelectedCliente(e.target.value); setCurrentPage(1); }}
              className="w-full bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2 focus:outline-none focus:border-teal-500 shadow-xs"
            >
              <option value="ALL">Todos ({clientesList.length})</option>
              {clientesList.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

        </div>

      </div>

      {/* Agenda Content: Map View vs Table View */}
      {agendaDisplayMode === 'MAPA' ? (
        <MapaAgendaDiaria
          tickets={filteredTickets}
          zonas={zonas}
          onSelectTicket={onSelectTicket}
          selectedTechName={selectedTecnico}
          onSelectTech={(tech) => setSelectedTecnico(tech)}
        />
      ) : (
        <div id="agenda-table-section" className="bg-[#f1f5f9] border border-slate-300 rounded-xl overflow-hidden shadow-xs">
        
        {/* Table Header with Pagination size selector */}
        <div className="px-5 py-3.5 bg-slate-200/80 border-b border-slate-300 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-sm font-bold text-slate-900">Pedidos en Agenda Diaria</h3>
            <span className="text-xs bg-slate-300/80 text-slate-800 px-2.5 py-0.5 rounded-full font-semibold">
              {filteredTickets.length} pedidos encontrados
            </span>
            {activeFilterName && (
              <div className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-teal-100 text-teal-900 border border-teal-300 shadow-xs">
                <span>Filtrando: <strong>{activeFilterName}</strong></span>
                <button
                  onClick={() => { setSpecialFilter('ALL'); setSlaFilter('ALL'); setReportOriginFilter('ALL'); }}
                  className="hover:bg-teal-200 text-teal-900 rounded-full w-4 h-4 flex items-center justify-center font-black ml-1 cursor-pointer transition"
                  title="Quitar filtro y ver todos"
                >
                  ✕
                </button>
              </div>
            )}
          </div>

          {/* Page size selector */}
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span>Mostrar por página:</span>
            <div className="flex items-center bg-slate-200 border border-slate-300 rounded-lg overflow-hidden p-0.5">
              {[20, 40, 100, 200].map(sz => (
                <button
                  key={sz}
                  onClick={() => setPageSize(sz)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded transition ${
                    pageSize === sz
                      ? 'bg-teal-700 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900 hover:bg-slate-300/80'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Source Reports Bar (Pendientes Patagonia/Suroeste + Adicionales Patagonia/Suroeste) */}
        <AgendaReportOriginBar
          tickets={tickets}
          selectedOrigin={reportOriginFilter}
          onSelectOrigin={setReportOriginFilter}
        />

        {/* Table Body */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-600 text-[#FFD300] uppercase tracking-wider font-bold text-[10px] border-b border-slate-500">
                <th className="py-3 px-4 text-[#FFD300]">Días última atención & R</th>
                <th className="py-3 px-4 text-[#FFD300]">Pedido / Equipo & MP</th>
                <th className="py-3 px-4 text-[#FFD300]">Cliente & Ubicación</th>
                <th className="py-3 px-4 text-[#FFD300]">Técnico & Coordinación</th>
                <th className="py-3 px-4 text-[#FFD300]">Detalle Falla & Alertas</th>
                <th className="py-3 px-4 text-[#FFD300]">Estado / Móvil & Horario</th>
                <th className="py-3 px-4 text-[#FFD300]">Stock / Repuesto</th>
                <th className="py-3 px-4 text-right text-[#FFD300]">Semáforo SLA</th>
                <th className="py-3 px-3 text-center text-[#FFD300]">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-sans">
              {paginatedTickets.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-500 space-y-2">
                    <p className="text-sm font-semibold text-slate-700">
                      No se encontraron pedidos para los filtros activos
                      {dateFilter !== 'TODOS'
                        ? ` (Fecha coordinación: ${
                            dateFilter === 'HOY'
                              ? todayStr
                              : dateFilter === 'MANANA'
                              ? tomorrowStr
                              : `${todayStr} / ${tomorrowStr}`
                          })`
                        : ''}
                    </p>
                    {dateFilter !== 'TODOS' && tickets.length > 0 && (
                      <button
                        type="button"
                        onClick={() => { setDateFilter('TODOS'); setCurrentPage(1); }}
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition"
                      >
                        <span>Ver todos los pedidos en agenda ({tickets.length})</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                paginatedTickets.map((t) => {
                  const cronico = cronicoMap.get(t.luno);
                  const resolvedSla = resolvedSlaById.get(t.id) || resolveTicketSlaExpiration(t);
                  const isCritical = resolvedSla.bucket === 'CRITICAL';
                  const isWarning = resolvedSla.bucket === 'WARNING';
                  const isAIEC = !resolvedSla.appliesSla;
                  const isMovil = t.notificadoMovil || t.m === 'S';
                  const localZone = ZONA_TECNICA_TO_LOCAL[t.zonaTecnica || t.zona] || t.zonaLocal || '';
                  const isSinAsignar = isUnassignedTechLabel(t.tecnico);
                  const sharesAddressWithCoordinated = isAIEC && t.direccion && coordinatedAddresses.has(`${(t.cliente || '').trim().toLowerCase()}|${(t.direccion || '').trim().toLowerCase()}`);

                  return (
                    <tr
                      key={t.id}
                      onClick={() => onSelectTicket(t)}
                      className="hover:bg-slate-200/60 transition cursor-pointer group text-slate-800"
                    >
                      {/* 1. Días última atención & R */}
                      <td className="py-3 px-4 font-medium whitespace-nowrap">
                        <div className="space-y-1">
                          <span className="text-xs font-semibold text-slate-800 block">
                            {t.diasDesdeUltimaAtencion || t.diasUltimaAtencion || '1 día'}
                          </span>
                          {((t.reincidenciaCount && t.reincidenciaCount > 0) || cronico) && (
                            <span 
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-purple-50 border border-purple-200 text-purple-700 font-bold text-[10px]"
                              title={`Reincidencias registradas en equipo (R = ${t.reincidenciaCount || (cronico ? cronico.totalFallas : 1)})`}
                            >
                              <RotateCcw className="w-2.5 h-2.5 text-purple-600" />
                              R: {t.reincidenciaCount || (cronico ? cronico.totalFallas : 1)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 2. Pedido / Equipo & MP */}
                      <td className="py-3 px-4 font-medium">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-mono text-teal-700 font-bold group-hover:underline">
                            #{t.pedido}
                          </span>
                          {t.esPedidoSuspendidoPrevio && (
                            (() => {
                              const isDeriv = 
                                t.suspensionPrevia?.codigoCierre === 'DERIV' || 
                                t.suspensionPrevia?.codCierre === 'DERIV' ||
                                t.suspensionPrevia?.esDerivacionMonitoreo;
                              
                              if (isDeriv) {
                                return (
                                  <span 
                                    className="px-1.5 py-0.2 rounded bg-cyan-50 border border-cyan-200 text-cyan-800 font-bold text-[10px]"
                                    title={`Derivado por Monitoreo al Servicio Técnico (visita presencial): ${t.suspensionPrevia?.observaciones || t.suspensionPrevia?.obs || ''}`}
                                  >
                                    🔄 Derivado Monitoreo
                                  </span>
                                );
                              }

                              return (
                                <span 
                                  className="px-1.5 py-0.2 rounded bg-amber-50 border border-amber-200 text-amber-800 font-bold text-[10px]"
                                  title={`Pedido reanudado: suspendido previamente por ${t.suspensionPrevia?.codigoCierre || t.suspensionPrevia?.codCierre || 'cierre'}: ${t.suspensionPrevia?.descCierre || t.suspensionPrevia?.desc || ''}`}
                                >
                                  ⏸️ Reanudado ({t.suspensionPrevia?.codigoCierre || t.suspensionPrevia?.codCierre || 'PPR'})
                                </span>
                              );
                            })()
                          )}
                          {isAIEC && (
                            <span className="px-1.5 py-0.2 rounded bg-sky-50 border border-sky-200 text-sky-800 font-bold text-[10px]">
                              AIEC
                            </span>
                          )}
                          {cronico && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenCronicoDetail(cronico);
                              }}
                              title={`¡Equipo Crónico! ${cronico.totalFallas} fallas repetidas en SLA (60 días)`}
                              className="px-1.5 py-0.2 rounded bg-purple-50 border border-purple-200 text-purple-700 font-bold text-[10px] flex items-center gap-1 hover:bg-purple-100"
                            >
                              <Radio className="w-2.5 h-2.5 text-purple-600" />
                              CRÓNICO
                            </button>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 font-mono mt-0.5 flex-wrap">
                          <span>Eq: <strong className="text-slate-800">{t.luno || '-'}</strong></span>
                          {(() => {
                            const lKey = String(t.luno || t.equipo || '').trim().toUpperCase();
                            const others = (openOrdersByLuno.get(lKey) || 0) - 1;
                            return others > 0 ? (
                              <span
                                className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-50 border border-amber-300 text-amber-900 font-sans font-bold text-[10px]"
                                title={`Este equipo tiene ${others + 1} pedidos abiertos en Agenda Diaria (Pendientes / Adicionales). Haz clic para ver el cruce completo.`}
                              >
                                <Layers className="w-2.5 h-2.5 text-amber-700" />
                                +{others} pend.
                              </span>
                            ) : null;
                          })()}
                        </div>
                        {/* MP Cerrados Detection: Alerta de MP Deficiente (<30d) vs MP OK (>30d) */}
                        {t.esMpDeficiente ? (
                          <div 
                            className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 text-[10px] font-bold shadow-xs"
                            title={`¡Alerta de Calidad! Este equipo tuvo un Mantenimiento Preventivo cerrado hace solo ${t.diasDesdeUltimoMp ?? '<30'} días (${t.ultimoMpFecha || ''}${t.tecnicoUltimoMp ? ` por ${t.tecnicoUltimoMp}` : ''}). Falla prematura post-MP.`}
                          >
                            <AlertTriangle className="w-3 h-3 text-rose-600 flex-shrink-0" />
                            <span>🚨 MP Deficiente ({t.diasDesdeUltimoMp ?? '<30'}d)</span>
                          </div>
                        ) : t.ultimoMpFecha ? (
                          <div 
                            className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-medium"
                            title={`Último MP cerrado el ${t.ultimoMpFecha}${t.diasDesdeUltimoMp ? ` (hace ${t.diasDesdeUltimoMp} días)` : ''}${t.tecnicoUltimoMp ? ` por ${t.tecnicoUltimoMp}` : ''}`}
                          >
                            <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600 flex-shrink-0" />
                            <span>MP {t.ultimoMpFecha}</span>
                          </div>
                        ) : null}

                        {t.tiempoAsistenciaMp && (
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className={`text-[10px] font-mono ${t.alertaTiempoMp?.tieneAlerta ? 'text-amber-700 font-bold' : 'text-slate-500'}`}>
                              T Asis: {t.tiempoAsistenciaMp}
                            </span>
                            {t.alertaTiempoMp?.tieneAlerta && (
                              <span className="text-[10px] text-amber-600" title={t.alertaTiempoMp.mensaje}>⚠️</span>
                            )}
                          </div>
                        )}
                      </td>

                      {/* 3. Cliente & Ubicación */}
                      <td className="py-3 px-4">
                        <span className="font-bold text-slate-900 block">{t.cliente}</span>
                        {t.clienteReal && (
                          <div 
                            className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-semibold"
                            title={`Relevamiento Cash Today: El cliente comercial y sucursal a relevar es ${t.clienteReal}${t.sucursalRelevamiento ? ` (${t.sucursalRelevamiento})` : ''}`}
                          >
                            <Store className="w-3 h-3 text-teal-600 flex-shrink-0" />
                            <span className="truncate max-w-[180px]">Sitio Real: {t.clienteReal}</span>
                            {t.sucursalRelevamiento && <span className="text-teal-700 font-normal">({t.sucursalRelevamiento})</span>}
                          </div>
                        )}
                        <span className="text-[11px] text-slate-500 flex items-center gap-1 truncate max-w-[200px]" title={`${t.localidad} - ${t.direccion}`}>
                          <MapPin className="w-3 h-3 text-slate-400 flex-shrink-0" />
                          {t.localidad} {t.direccion ? `(${t.direccion})` : ''}
                        </span>
                      </td>

                      {/* 4. Técnico & Coordinación */}
                      <td className="py-3 px-4">
                        {isSinAsignar ? (
                          <div>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-800 font-bold text-[11px] shadow-xs">
                              <AlertTriangle className="w-3 h-3 text-rose-600 flex-shrink-0" />
                              🚨 SIN COORDINAR / Riesgo SLA
                            </span>
                            <span className="text-[10px] text-slate-500 block mt-0.5">
                              Reporte: <strong className="text-teal-700">{classifyTicketReportOrigin(t).label}</strong> • Zona {t.zonaTecnica || t.zona}
                            </span>
                          </div>
                        ) : (
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-semibold text-slate-900">{t.tecnico}</span>
                              {t.asignadoFueraNomina ? (
                                <span
                                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-bold"
                                  title={`Posible desvío del COT: asignado a ${t.tecnico} en zona supervisada de ${t.tecnicoZona}`}
                                >
                                  ⚠️ Desvío COT (Zona {t.tecnicoZona})
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.2 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[9px] font-bold">
                                  ✓ Coordinado
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1 text-[11px] text-teal-700 font-medium flex-wrap mt-0.5">
                              <span>{t.zonaTecnica || t.zona}</span>
                              {localZone && (
                                <span className="text-[10px] text-slate-600 bg-slate-100 px-1 rounded border border-slate-200">
                                  {localZone}
                                </span>
                              )}
                              {t.region && (
                                <span className="text-[10px] text-slate-500 bg-slate-100 px-1 rounded border border-slate-200">
                                  {t.region}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </td>

                      {/* 5. Detalle Falla & Alertas */}
                      <td className="py-3 px-4 max-w-[280px]">
                        <p className="text-xs text-slate-700 font-medium truncate" title={t.detalleFalla}>
                          {t.detalleFalla || '-'}
                        </p>

                        {/* CALLOUT: AIEC comparte mismo domicilio con pedido coordinado */}
                        {sharesAddressWithCoordinated && (
                          <div 
                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold shadow-xs"
                            title="Existe otro pedido coordinado en este mismo domicilio. Se recomienda aprovechar la visita del técnico para realizar el AIEC sin incurrir en traslados adicionales."
                          >
                            <MapPin className="w-3 h-3 text-emerald-600 flex-shrink-0" />
                            <span>📍 Mismo dom. coordinado (Aprovechar visita)</span>
                          </div>
                        )}

                        {/* CALLOUT: MP PENDIENTE SIN ASIGNAR */}
                        {t.alertaMpSinAsignar && (
                          <div 
                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold shadow-xs"
                            title={`Mantenimiento Preventivo pendiente en este equipo (Pedido MP #${t.mpPendienteDetalle?.pedido || '-'}). No fue asignado en la agenda.`}
                          >
                            <Wrench className="w-3 h-3 text-amber-600 flex-shrink-0" />
                            <span>⚠️ MP Pendiente sin asignar</span>
                          </div>
                        )}

                        {/* CALLOUT: ADICIONAL AIEC PENDIENTE EN ESTE EQUIPO */}
                        {t.alertaAdicionalPendiente && (
                          <div 
                            className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-50 border border-sky-200 text-sky-800 text-[10px] font-bold shadow-xs ml-1"
                            title={`Este equipo tiene un llamado Adicional AIEC registrado (Pedido #${t.adicionalDetalle?.pedido || '-'}: ${t.adicionalDetalle?.detalleFalla || ''}).`}
                          >
                            <Pin className="w-3 h-3 text-sky-600 flex-shrink-0" />
                            <span>📌 Adicional AIEC en equipo</span>
                          </div>
                        )}
                      </td>

                      {/* 6. Estado / Móvil & Horario (Without seconds) */}
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                            isAIEC ? 'bg-sky-50 text-sky-800 border border-sky-200' :
                            t.estado === 'SEG Asistencia' ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' :
                            t.estado === 'SEG Control Final' || t.estado === 'SEG Fin Asistencia' ? 'bg-teal-50 text-teal-800 border border-teal-200' :
                            t.estado === 'SEG Espera' || t.estado === 'SEG Espera Llegada' ? 'bg-purple-50 text-purple-800 border border-purple-200' :
                            t.estado === 'SEG Registrado' ? 'bg-amber-50 text-amber-800 border border-amber-200' :
                            'bg-slate-100 text-slate-700 border border-slate-200'
                          }`}>
                            {t.estado}
                          </span>

                          {/* Móvil S badge */}
                          {isMovil && (
                            <span 
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[10px] font-bold"
                              title="Pedido informado al móvil correspondiente del técnico (Columna H = 'S')"
                            >
                              <Smartphone className="w-2.5 h-2.5 text-teal-600" />
                              <span>Móvil S</span>
                            </span>
                          )}
                        </div>

                        {/* Explicit Coordination Date & Time */}
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span className="text-[11px] text-slate-700 font-mono tabular-nums font-medium">
                            {t.fCoorDate
                              ? `Coord: ${t.fCoorDate}${
                                  t.hCoor && t.hCoor !== '22:22'
                                    ? ` ${formatTimeClean(t.hCoor)}`
                                    : ' (sin hora)'
                                }`
                              : 'Sin fecha coord.'}
                          </span>
                          {t.fCoorDate === todayStr && (
                            <span className="px-1.5 py-0.2 rounded bg-teal-50 border border-teal-200 text-teal-800 text-[9px] font-bold">
                              HOY
                            </span>
                          )}
                          {t.fCoorDate === tomorrowStr && (
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 border border-slate-300 text-slate-700 text-[9px] font-bold">
                              MAÑANA
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 7. Stock / Repuesto */}
                      <td className="py-3 px-4">
                        <span className="text-slate-700 font-medium block truncate max-w-[130px]" title={t.repuestos}>
                          {t.repuestos}
                        </span>
                        {t.stock && t.stock !== '-' && t.stock !== '0' && (
                          <span className="text-[10px] text-teal-700 font-mono font-bold">
                            Stock #{t.stock}
                          </span>
                        )}
                      </td>

                      {/* 8. Semáforo SLA (Anticipación en horas/minutos) */}
                      <td className="py-3 px-4 text-right tabular-nums">
                        <div className="inline-block text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <span className={`text-xs ${
                              isAIEC ? 'text-slate-600 font-semibold' :
                              isCritical ? 'text-rose-700 font-extrabold' :
                              isWarning ? 'text-amber-800 font-bold' :
                              'text-teal-700 font-bold'
                            }`}>
                              {isAIEC ? 'Sin SLA' : resolvedSla.remainingLabel}
                            </span>
                          </div>
                          {!isAIEC && resolvedSla.vtoDate && (
                            <span className="text-[10px] text-slate-600 font-mono block mt-0.5">
                              Vto: {resolvedSla.formattedVto.replace(' hs', '')}
                            </span>
                          )}
                          {!isAIEC && (
                            <div className="w-24 h-1.5 bg-slate-100 border border-slate-200 rounded-full overflow-hidden mt-1 ml-auto">
                              <div
                                className={`h-full rounded-full ${
                                  isCritical ? 'bg-rose-500' :
                                  isWarning ? 'bg-amber-500' :
                                  'bg-teal-600'
                                }`}
                                style={{ width: `${Math.min(resolvedSla.isExpired ? 100 : t.slaPorcentaje, 100)}%` }}
                              />
                            </div>
                          )}
                        </div>
                      </td>

                      {/* 9. Action */}
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onSelectTicket(t);
                          }}
                          className="p-1.5 rounded-lg bg-slate-100 hover:bg-teal-700 hover:text-white text-slate-600 transition shadow-xs"
                          title="Ver detalle de pedido e historial"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </td>

                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION FOOTER */}
        <div className="px-5 py-3.5 bg-slate-200/70 border-t border-slate-300 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-700">
          
          <div>
            Mostrando <strong className="text-slate-900 font-mono">{filteredTickets.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}</strong> a <strong className="text-slate-900 font-mono">{Math.min(currentPage * pageSize, filteredTickets.length)}</strong> de <strong className="text-teal-800 font-mono font-bold">{filteredTickets.length}</strong> pedidos
          </div>

          {/* Page Controls */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage(1)}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-200 disabled:opacity-30 disabled:pointer-events-none transition shadow-xs"
              title="Primera página"
            >
              <ChevronsLeft className="w-4 h-4" />
            </button>

            <button
              onClick={() => setCurrentPage(prev => Math.max(prev - 1, 1))}
              disabled={currentPage === 1}
              className="p-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-200 disabled:opacity-30 disabled:pointer-events-none transition shadow-xs"
              title="Página anterior"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="px-3 py-1 bg-slate-100 border border-slate-300 rounded-lg text-slate-800 font-mono font-semibold shadow-xs">
              Página {currentPage} de {totalPages}
            </span>

            <button
              onClick={() => setCurrentPage(prev => Math.min(prev + 1, totalPages))}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-200 disabled:opacity-30 disabled:pointer-events-none transition shadow-xs"
              title="Página siguiente"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              onClick={() => setCurrentPage(totalPages)}
              disabled={currentPage === totalPages}
              className="p-1.5 rounded-lg bg-slate-100 border border-slate-300 text-slate-700 hover:text-slate-900 hover:bg-slate-200 disabled:opacity-30 disabled:pointer-events-none transition shadow-xs"
              title="Última página"
            >
              <ChevronsRight className="w-4 h-4" />
            </button>
          </div>

        </div>

      </div>
      )}

      {/* Floating Modal: Agenda Diaria del Técnico */}
      <TechnicianDailyAgendaModal
        isOpen={!!selectedTechAgenda}
        onClose={() => setSelectedTechAgenda(null)}
        tecnicoNombre={selectedTechAgenda}
        activeDateStr={todayStr}
        tomorrowDateStr={tomorrowStr}
        tickets={tickets}
        onSelectTicket={onSelectTicket}
      />

    </div>
  );
};
