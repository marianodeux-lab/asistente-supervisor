import { findSupervisedTechnician, getActiveSupervisedZonas, isUnassignedTechLabel, normalizeTechName } from '../../core/supervisedTechnicians';
import { ControlInicioItem, Ticket, ZonaTecnicoRef } from '../../types';
import { formatTimeClean, ZONA_TECNICA_TO_LOCAL } from '../../utils/formatters';
import { isAssignedOutsideRoster, isTicketInSupervisedScope } from './agendaSlaAndScope';

export interface DynamicControlInicioRow extends ControlInicioItem {
  techAllTickets: Ticket[]; techTodayTickets: Ticket[]; techTomorrowTickets: Ticket[]; firstOrder: Ticket | null;
}

/** Resuelve únicamente Tec Asignado perteneciente a la nómina supervisada; prohibido caer en Tec Zona. */
export function resolveAssignedTechnicianName(rawTech?: string | null): string | null {
  if (isUnassignedTechLabel(rawTech)) return null;
  const matched = findSupervisedTechnician(rawTech);
  return matched?.nombre || null;
}

/** Verifica si un pedido está coordinado en la agenda personal de un técnico supervisado (Tec Asignado estricto). */
export function isTicketCoordinatedForTech(ticket: Ticket, techName?: string | null): boolean {
  if (!techName) return false;
  const assigned = resolveAssignedTechnicianName(ticket.tecnico);
  if (!assigned) return false;
  const targetCanonical = findSupervisedTechnician(techName)?.nombre || techName;
  return normalizeTechName(assigned) === normalizeTechName(targetCanonical);
}

/**
 * Sanitiza en vivo los pedidos de Agenda Diaria:
 * 1. Excluye estrictamente cualquier técnico fuera de la nómina supervisada o zonas ajenas a Patagonia / Suroeste Sur.
 * 2. Normaliza nombre canónico del técnico, región y zona local.
 * 3. Purga fantasmas heredados del snapshot estático (`asig_*`/`pend_*`) cuando ya existe carga web de `Asignados.xls`.
 */
export function sanitizeLiveAgendaTickets(tickets: Ticket[], customZonas?: ZonaTecnicoRef[]): Ticket[] {
  if (!Array.isArray(tickets) || tickets.length === 0) return [];
  const hasLiveBrowserAsignados = tickets.some(
    (t) =>
      (t.origenReporte === 'Asignados' || t.esAsignadoCOT) &&
      !String(t.id || '').startsWith('asig_') &&
      !String(t.id || '').startsWith('pend_')
  );

  const cleaned: Ticket[] = [];
  for (const raw of tickets) {
    if (!isTicketInSupervisedScope(raw, customZonas)) continue;
    const rawId = String(raw.id || '');
    if (hasLiveBrowserAsignados && rawId.startsWith('asig_')) continue;

    let t = raw;
    if (hasLiveBrowserAsignados && rawId.startsWith('pend_') && !isUnassignedTechLabel(t.tecnico)) {
      t = {
        ...t,
        tecnico: 'SIN ASIGNAR',
        esAsignadoCOT: false,
        notificadoMovil: false,
        m: 'N',
        alertaSinAsignar: true,
        origenFlujo: 'SC_PENDIENTE',
      };
    }

    const assignedMatch = isUnassignedTechLabel(t.tecnico) ? undefined : findSupervisedTechnician(t.tecnico, customZonas);
    const zonaMatch = isUnassignedTechLabel(t.tecnicoZona) ? undefined : findSupervisedTechnician(t.tecnicoZona, customZonas);
    const master = assignedMatch || zonaMatch;
    const canonicalTec = isUnassignedTechLabel(t.tecnico) ? 'SIN ASIGNAR' : (assignedMatch?.nombre || t.tecnico);
    const canonicalZonaTec = master?.zonaTecnica || t.zonaTecnica || t.zona;
    const canonicalZonaLocal = master?.zonaLocal || t.zonaLocal || ZONA_TECNICA_TO_LOCAL[canonicalZonaTec] || '';
    const canonicalRegion = master?.region || (String(t.region || '').toUpperCase() === 'SUROESTE' ? 'SUROESTE' : 'PATAGONIA');
    const cleanDate = t.fCoorDate === '07/09/2026' && isUnassignedTechLabel(canonicalTec) ? '' : t.fCoorDate;

    cleaned.push({
      ...t,
      tecnico: canonicalTec,
      tecnicoZona: zonaMatch?.nombre || (isUnassignedTechLabel(t.tecnicoZona) ? 'SIN ASIGNAR' : t.tecnicoZona),
      region: canonicalRegion,
      zonaTecnica: canonicalZonaTec,
      zonaLocal: canonicalZonaLocal,
      fCoorDate: cleanDate,
      alertaSinAsignar: isUnassignedTechLabel(canonicalTec),
      asignadoFueraNomina: isAssignedOutsideRoster(t, customZonas),
    });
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

/** Fusión determinística por slot de Agenda Diaria sin arrastrar asignaciones obsoletas ni perder origen Pendiente. */
export function mergeAgendaSlotTickets(params: {
  slotId: string;
  incomingTickets: Ticket[];
  currentTickets: Ticket[];
}): Ticket[] {
  const { slotId, incomingTickets, currentTickets } = params;
  const base = sanitizeLiveAgendaTickets(currentTickets);
  const incomingClean = sanitizeLiveAgendaTickets(incomingTickets);
  const incomingByPed = new Map<string, Ticket>();
  incomingClean.forEach((t) => {
    if (t.pedido) incomingByPed.set(t.pedido, t);
  });

  if (slotId === 'agenda_asignados') {
    const result = new Map<string, Ticket>();
    for (const prev of base) {
      const wasPendiente = Boolean((prev as any).esPendiente || prev.origenFlujo === 'SC_PENDIENTE');
      const isPureAsignado =
        prev.origenReporte === 'Asignados' ||
        String(prev.id || '').startsWith('asig_') ||
        (prev.origenFlujo === 'ASIGNADO_COT' && !wasPendiente && !prev.esAdicional);
      if (isPureAsignado) continue;

      if (incomingByPed.has(prev.pedido)) {
        const fresh = incomingByPed.get(prev.pedido)!;
        result.set(prev.pedido, {
          ...prev,
          ...fresh,
          esAsignadoCOT: true,
          alertaSinAsignar: false,
          ...(wasPendiente ? { esPendiente: true } : {}),
        } as Ticket);
      } else {
        result.set(prev.pedido, {
          ...prev,
          tecnico: 'SIN ASIGNAR',
          esAsignadoCOT: false,
          notificadoMovil: false,
          m: 'N',
          alertaSinAsignar: true,
          origenFlujo: prev.esAdicional ? 'ADICIONAL' : 'SC_PENDIENTE',
          ...(wasPendiente ? { esPendiente: true } : {}),
        } as Ticket);
      }
    }
    incomingByPed.forEach((fresh, ped) => {
      if (!result.has(ped)) {
        result.set(ped, { ...fresh, esAsignadoCOT: true, alertaSinAsignar: false });
      }
    });
    return sanitizeLiveAgendaTickets(Array.from(result.values()));
  }

  const originLabel = SLOT_ORIGIN_LABEL[slotId];
  const isPendientesSlot = slotId === 'agenda_pendientes_patagonia' || slotId === 'agenda_pendientes_suroeste';
  const result = new Map<string, Ticket>();
  for (const prev of base) {
    if (originLabel && prev.origenReporte === originLabel && !prev.esAsignadoCOT) continue;
    result.set(prev.pedido, prev);
  }

  incomingByPed.forEach((inc, ped) => {
    const existing = result.get(ped);
    const taggedInc = {
      ...inc,
      origenReporte: originLabel || inc.origenReporte,
      ...(isPendientesSlot ? { esPendiente: true } : {}),
    } as Ticket;

    if (existing && (existing.esAsignadoCOT || !isUnassignedTechLabel(existing.tecnico))) {
      result.set(ped, {
        ...taggedInc,
        ...existing,
        ...(isPendientesSlot ? { esPendiente: true } : {}),
        alertaSinAsignar: false,
        alertaMpPendiente: existing.alertaMpPendiente || inc.alertaMpPendiente,
        mpPendienteDetalle: existing.mpPendienteDetalle || inc.mpPendienteDetalle,
      } as Ticket);
    } else {
      result.set(ped, taggedInc);
    }
  });
  return sanitizeLiveAgendaTickets(Array.from(result.values()));
}

/** Construye en vivo el tablero de Control de Inicio de Jornada usando estrictamente `Tec Asignado`. */
export function buildDynamicControlInicioList(
  tickets: Ticket[],
  todayStr: string,
  tomorrowStr: string,
  zonas?: ZonaTecnicoRef[]
): DynamicControlInicioRow[] {
  const activeZonas = zonas && zonas.length > 0 ? zonas : getActiveSupervisedZonas();
  const cleanTickets = sanitizeLiveAgendaTickets(tickets, activeZonas);

  return activeZonas.map((z) => {
    const techName = z.nombre || z.tecnico || '';
    const techAllTickets = cleanTickets
      .filter((t) => isTicketCoordinatedForTech(t, techName))
      .sort((a, b) => {
        const dateA = a.fCoorDate || '99/99/9999';
        const dateB = b.fCoorDate || '99/99/9999';
        if (dateA !== dateB) return dateA.localeCompare(dateB);
        const timeA = a.hCoor || formatTimeClean(a.fechaCoordinada) || '99:99';
        const timeB = b.hCoor || formatTimeClean(b.fechaCoordinada) || '99:99';
        return timeA.localeCompare(timeB);
      });

    const techTodayTickets = techAllTickets.filter(
      (t) => Boolean(todayStr) && (t.fCoorDate === todayStr || (t.fechaCoordinada && t.fechaCoordinada.includes(todayStr)))
    );
    const techTomorrowTickets = techAllTickets.filter(
      (t) => Boolean(tomorrowStr) && (t.fCoorDate === tomorrowStr || (t.fechaCoordinada && t.fechaCoordinada.includes(tomorrowStr)))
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
            horaCoordinada: firstOrder.hCoor || formatTimeClean(firstOrder.fechaCoordinada) || '--:--',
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
