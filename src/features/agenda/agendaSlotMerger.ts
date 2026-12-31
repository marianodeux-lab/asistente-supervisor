import { isUnassignedTechLabel } from '../../core/supervisedTechnicians';
import { Ticket } from '../../types';
import { isAiecTicket } from './agendaSlaAndScope';

export type AgendaReportOriginKey =
  | 'ALL'
  | 'PENDIENTES_PATAGONIA'
  | 'PENDIENTES_SUROESTE'
  | 'ADICIONALES_PATAGONIA'
  | 'ADICIONALES_SUROESTE'
  | 'ASIGNADOS_COT';

const SLOT_ORIGIN_LABEL: Record<string, string> = {
  agenda_asignados: 'Asignados',
  agenda_pendientes_patagonia: 'Pendientes Patagonia',
  agenda_pendientes_suroeste: 'Pendientes Suroeste',
  agenda_adicionales: 'Adicionales Patagonia',
  agenda_adicionales_suroeste: 'Adicionales Suroeste',
};

/** Clasifica de qué reporte fuente proviene cada pedido en Agenda Diaria. */
export function classifyTicketReportOrigin(t: Partial<Ticket>): {
  key: Exclude<AgendaReportOriginKey, 'ALL'>;
  label: string;
} {
  const orig = String(t.origenReporte || '').trim().toLowerCase();
  const reg = String(t.region || '').trim().toUpperCase();
  const isAdd = Boolean(t.esAdicional || isAiecTicket(t as Ticket) || orig.includes('adicional'));

  if (orig.includes('adicional') && (orig.includes('suroeste') || reg === 'SUROESTE')) {
    return { key: 'ADICIONALES_SUROESTE', label: 'Adicionales Suroeste' };
  }
  if (orig.includes('adicional') || (isAdd && orig !== 'asignados')) {
    return reg === 'SUROESTE'
      ? { key: 'ADICIONALES_SUROESTE', label: 'Adicionales Suroeste' }
      : { key: 'ADICIONALES_PATAGONIA', label: 'Adicionales Patagonia' };
  }
  if (orig === 'pendientes suroeste' || orig === 'suroeste' || ((t as any).esPendiente && reg === 'SUROESTE')) {
    return { key: 'PENDIENTES_SUROESTE', label: 'Pendientes Suroeste' };
  }
  if (orig === 'pendientes patagonia' || orig === 'patagonia' || (t as any).esPendiente || t.origenFlujo === 'SC_PENDIENTE') {
    return { key: 'PENDIENTES_PATAGONIA', label: 'Pendientes Patagonia' };
  }
  if (isAdd) {
    return reg === 'SUROESTE'
      ? { key: 'ADICIONALES_SUROESTE', label: 'Adicionales Suroeste' }
      : { key: 'ADICIONALES_PATAGONIA', label: 'Adicionales Patagonia' };
  }
  return { key: 'ASIGNADOS_COT', label: 'Asignados COT' };
}

function crossTagSiblingEquipmentAlerts(tickets: Ticket[]): Ticket[] {
  const aiecByLuno = new Map<string, Ticket>();
  for (const t of tickets) {
    const l = String(t.luno || t.equipo || '').trim().toUpperCase();
    if (l && l !== '-' && (t.esAdicional || isAiecTicket(t))) {
      if (!aiecByLuno.has(l)) aiecByLuno.set(l, t);
    }
  }
  return tickets.map((t) => {
    const l = String(t.luno || t.equipo || '').trim().toUpperCase();
    const sibAiec = l ? aiecByLuno.get(l) : undefined;
    if (sibAiec && sibAiec.pedido !== t.pedido && !t.esAdicional) {
      return {
        ...t,
        alertaAdicionalPendiente: true,
        adicionalDetalle: t.adicionalDetalle || {
          pedido: sibAiec.pedido,
          concepto: sibAiec.concepto || 'AIEC',
          detalleFalla: sibAiec.detalleFalla || '',
          estado: sibAiec.estado || 'AIEC Abierto',
        },
      };
    }
    return t;
  });
}

/**
 * Fusión determinística de los 5 slots de Agenda Diaria:
 * - Preserva siempre el origen real de Pendientes (Patagonia/Suroeste) y Adicionales (Patagonia/Suroeste).
 * - Cruza coordinación activa de Asignados.xls sin borrar ni ocultar la pertenencia al reporte Pendientes/Adicionales.
 */
export function mergeAgendaSlotWithSanitizer(
  params: {
    slotId: string;
    incomingTickets: Ticket[];
    currentTickets: Ticket[];
  },
  sanitizeFn: (list: Ticket[]) => Ticket[]
): Ticket[] {
  const { slotId, incomingTickets, currentTickets } = params;
  const base = sanitizeFn(currentTickets);
  const incomingClean = sanitizeFn(incomingTickets);
  const incomingByPed = new Map<string, Ticket>();
  incomingClean.forEach((t) => {
    if (t.pedido) incomingByPed.set(t.pedido, t);
  });

  if (slotId === 'agenda_asignados') {
    const result = new Map<string, Ticket>();
    for (const prev of base) {
      const originMeta = classifyTicketReportOrigin(prev);
      const fromFourBaseReports = originMeta.key !== 'ASIGNADOS_COT';
      if (!fromFourBaseReports) continue;

      if (incomingByPed.has(prev.pedido)) {
        const fresh = incomingByPed.get(prev.pedido)!;
        result.set(prev.pedido, {
          ...prev,
          ...fresh,
          origenReporte: originMeta.label,
          esAdicional: prev.esAdicional || fresh.esAdicional,
          esAsignadoCOT: true,
          alertaSinAsignar: false,
          ...((prev as any).esPendiente ? { esPendiente: true } : {}),
        } as Ticket);
      } else {
        result.set(prev.pedido, {
          ...prev,
          esAsignadoCOT: false,
          alertaSinAsignar: isUnassignedTechLabel(prev.tecnico),
        } as Ticket);
      }
    }

    incomingByPed.forEach((fresh, ped) => {
      if (!result.has(ped)) {
        result.set(ped, { ...fresh, esAsignadoCOT: true, alertaSinAsignar: false });
      }
    });

    return crossTagSiblingEquipmentAlerts(sanitizeFn(Array.from(result.values())));
  }

  const targetOriginLabel = SLOT_ORIGIN_LABEL[slotId];
  const isPendientesSlot = slotId === 'agenda_pendientes_patagonia' || slotId === 'agenda_pendientes_suroeste';
  const targetKey = classifyTicketReportOrigin({
    origenReporte: targetOriginLabel,
    esAdicional: slotId.includes('adicional'),
    region: slotId.includes('suroeste') ? 'SUROESTE' : 'PATAGONIA',
  }).key;

  const prevCotByPed = new Map<string, Ticket>();
  const result = new Map<string, Ticket>();

  for (const prev of base) {
    const prevKey = classifyTicketReportOrigin(prev).key;
    if (prev.esAsignadoCOT) prevCotByPed.set(prev.pedido, prev);
    if (prevKey === targetKey) continue;
    result.set(prev.pedido, prev);
  }

  incomingByPed.forEach((inc, ped) => {
    const prevCot = prevCotByPed.get(ped) || (result.get(ped)?.esAsignadoCOT ? result.get(ped) : undefined);
    const taggedInc: Ticket = {
      ...inc,
      origenReporte: targetOriginLabel || inc.origenReporte,
      ...(isPendientesSlot ? { esPendiente: true } : {}),
    };

    if (prevCot && !isUnassignedTechLabel(prevCot.tecnico)) {
      result.set(ped, {
        ...taggedInc,
        tecnico: isUnassignedTechLabel(inc.tecnico) ? prevCot.tecnico : inc.tecnico,
        fCoorDate: inc.fCoorDate || prevCot.fCoorDate,
        hCoor: inc.hCoor || prevCot.hCoor,
        fechaCoordinada: inc.fCoorDate ? inc.fechaCoordinada : prevCot.fechaCoordinada,
        notificadoMovil: inc.notificadoMovil || prevCot.notificadoMovil,
        m: inc.m || prevCot.m,
        esAsignadoCOT: true,
        alertaSinAsignar: false,
      });
    } else {
      result.set(ped, taggedInc);
    }
  });

  return crossTagSiblingEquipmentAlerts(sanitizeFn(Array.from(result.values())));
}
