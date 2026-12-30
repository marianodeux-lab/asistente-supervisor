import {
  findSupervisedTechnician,
  getActiveSupervisedZonas,
  isUnassignedTechLabel,
  normalizeTechName,
} from '../../core/supervisedTechnicians';
import { ControlInicioItem, Ticket, ZonaTecnicoRef } from '../../types';
import { formatTimeClean } from '../../utils/formatters';

export interface DynamicControlInicioRow extends ControlInicioItem {
  techAllTickets: Ticket[];
  techTodayTickets: Ticket[];
  techTomorrowTickets: Ticket[];
  firstOrder: Ticket | null;
}

/** Resuelve únicamente Tec Asignado; prohibido caer en Tec Zona. */
export function resolveAssignedTechnicianName(rawTech?: string | null): string | null {
  if (isUnassignedTechLabel(rawTech)) return null;
  const matched = findSupervisedTechnician(rawTech);
  if (matched?.nombre) return matched.nombre;
  const trimmed = String(rawTech ?? '').trim();
  return trimmed || null;
}

/** Verifica si un pedido está coordinado en la agenda personal de un técnico (Tec Asignado estricto). */
export function isTicketCoordinatedForTech(ticket: Ticket, techName?: string | null): boolean {
  if (!techName) return false;
  const assigned = resolveAssignedTechnicianName(ticket.tecnico);
  if (!assigned) return false;
  const targetCanonical = findSupervisedTechnician(techName)?.nombre || techName;
  return normalizeTechName(assigned) === normalizeTechName(targetCanonical);
}

/** Purga fantasmas heredados del snapshot estático (`asig_*`/`pend_*`) cuando ya existe carga web de `Asignados.xls`. */
export function sanitizeLiveAgendaTickets(tickets: Ticket[]): Ticket[] {
  if (!Array.isArray(tickets) || tickets.length === 0) return [];
  const hasLiveBrowserAsignados = tickets.some(
    (t) =>
      (t.origenReporte === 'Asignados' || t.esAsignadoCOT) &&
      !String(t.id || '').startsWith('asig_') &&
      !String(t.id || '').startsWith('pend_')
  );
  if (!hasLiveBrowserAsignados) return tickets;

  const cleaned: Ticket[] = [];
  for (const t of tickets) {
    const rawId = String(t.id || '');
    if (rawId.startsWith('asig_')) continue;
    if (rawId.startsWith('pend_') && !isUnassignedTechLabel(t.tecnico)) {
      cleaned.push({
        ...t,
        tecnico: 'SIN ASIGNAR',
        esAsignadoCOT: false,
        notificadoMovil: false,
        m: 'N',
        alertaSinAsignar: true,
        origenFlujo: 'SC_PENDIENTE',
      });
      continue;
    }
    cleaned.push(t);
  }
  return cleaned;
}

const SLOT_ORIGIN_LABEL: Record<string, string> = {
  agenda_asignados: 'Asignados',
  agenda_pendientes_patagonia: 'Patagonia',
  agenda_pendientes_suroeste: 'Suroeste',
  agenda_adicionales: 'Adicionales',
  agenda_adicionales_suroeste: 'Adicionales Suroeste',
};

/** Fusión determinística por slot de Agenda Diaria sin arrastrar asignaciones obsoletas. */
export function mergeAgendaSlotTickets(params: {
  slotId: string;
  incomingTickets: Ticket[];
  currentTickets: Ticket[];
}): Ticket[] {
  const { slotId, incomingTickets, currentTickets } = params;
  const base = sanitizeLiveAgendaTickets(currentTickets);
  const incomingByPed = new Map<string, Ticket>();
  incomingTickets.forEach((t) => {
    if (t.pedido) incomingByPed.set(t.pedido, t);
  });

  if (slotId === 'agenda_asignados') {
    const result = new Map<string, Ticket>();
    for (const prev of base) {
      const isPureAsignado =
        prev.origenReporte === 'Asignados' ||
        String(prev.id || '').startsWith('asig_') ||
        (prev.origenFlujo === 'ASIGNADO_COT' && !(prev as any).esPendiente && !prev.esAdicional);
      if (isPureAsignado) continue;

      if (incomingByPed.has(prev.pedido)) {
        const fresh = incomingByPed.get(prev.pedido)!;
        result.set(prev.pedido, { ...prev, ...fresh, esAsignadoCOT: true, alertaSinAsignar: false });
      } else {
        result.set(prev.pedido, {
          ...prev,
          tecnico: 'SIN ASIGNAR',
          esAsignadoCOT: false,
          notificadoMovil: false,
          m: 'N',
          alertaSinAsignar: true,
          origenFlujo: prev.esAdicional ? 'ADICIONAL' : 'SC_PENDIENTE',
        });
      }
    }
    incomingByPed.forEach((fresh, ped) => {
      if (!result.has(ped)) {
        result.set(ped, { ...fresh, esAsignadoCOT: true, alertaSinAsignar: false });
      }
    });
    return Array.from(result.values());
  }

  const originLabel = SLOT_ORIGIN_LABEL[slotId];
  const result = new Map<string, Ticket>();
  for (const prev of base) {
    if (originLabel && prev.origenReporte === originLabel && !prev.esAsignadoCOT) continue;
    result.set(prev.pedido, prev);
  }

  incomingByPed.forEach((inc, ped) => {
    const existing = result.get(ped);
    if (existing && (existing.esAsignadoCOT || !isUnassignedTechLabel(existing.tecnico))) {
      result.set(ped, {
        ...inc,
        ...existing,
        alertaMpPendiente: existing.alertaMpPendiente || inc.alertaMpPendiente,
        mpPendienteDetalle: existing.mpPendienteDetalle || inc.mpPendienteDetalle,
      });
    } else {
      result.set(ped, { ...inc, origenReporte: originLabel || inc.origenReporte });
    }
  });
  return Array.from(result.values());
}

/** Construye en vivo el tablero de Control de Inicio de Jornada usando estrictamente `Tec Asignado`. */
export function buildDynamicControlInicioList(
  tickets: Ticket[],
  todayStr: string,
  tomorrowStr: string,
  zonas?: ZonaTecnicoRef[]
): DynamicControlInicioRow[] {
  const activeZonas = zonas && zonas.length > 0 ? zonas : getActiveSupervisedZonas();

  return activeZonas.map((z) => {
    const techName = z.nombre || z.tecnico || '';
    const techAllTickets = tickets
      .filter((t) => isTicketCoordinatedForTech(t, techName))
      .sort((a, b) => {
        const dateA = a.fCoorDate || '';
        const dateB = b.fCoorDate || '';
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        const timeA = a.hCoor || formatTimeClean(a.fechaCoordinada) || '99:99';
        const timeB = b.hCoor || formatTimeClean(b.fechaCoordinada) || '99:99';
        return timeA.localeCompare(timeB);
      });

    const techTodayTickets = techAllTickets.filter(
      (t) => t.fCoorDate === todayStr || (t.fechaCoordinada && t.fechaCoordinada.includes(todayStr))
    );
    const techTomorrowTickets = techAllTickets.filter(
      (t) => t.fCoorDate === tomorrowStr || (t.fechaCoordinada && t.fechaCoordinada.includes(tomorrowStr))
    );

    const firstOrder = techTodayTickets[0] || techTomorrowTickets[0] || techAllTickets[0] || null;
    const estadoUpper = (firstOrder?.estado || '').toUpperCase();
    const isAsistenciaActive =
      Boolean(firstOrder) && (estadoUpper.includes('ASISTENCIA') || estadoUpper.includes('CONTROL FINAL'));

    const estadoMarcaje: ControlInicioItem['estadoMarcaje'] = !firstOrder
      ? 'SIN_PEDIDOS'
      : isAsistenciaActive
      ? 'ASISTENCIA_OK'
      : 'PENDIENTE_INICIO';

    return {
      tecnico: techName,
      zonaLocal: z.zonaLocal || 'General',
      zonaTecnica: z.zonaTecnica || z.codigoZona || '',
      region: z.region || 'PATAGONIA',
      tienePedidos: techAllTickets.length > 0,
      primerPedido: firstOrder
        ? {
            pedido: firstOrder.pedido,
            concepto: firstOrder.concepto || (firstOrder.esAdicional ? 'AIEC' : 'SERVICE CALL'),
            cliente: firstOrder.cliente,
            clienteReal: firstOrder.clienteReal,
            sucursalRelevamiento: firstOrder.sucursalRelevamiento,
            luno: firstOrder.luno,
            direccion: firstOrder.direccion,
            localidad: firstOrder.localidad,
            horaCoordinada: firstOrder.hCoor || formatTimeClean(firstOrder.fechaCoordinada) || '09:00',
            fechaVto: firstOrder.fechaVencimiento,
            estado: firstOrder.estado,
            cumplePrimerHorario: isAsistenciaActive,
          }
        : null,
      estadoMarcaje,
      techAllTickets,
      techTodayTickets,
      techTomorrowTickets,
      firstOrder,
    };
  });
}
