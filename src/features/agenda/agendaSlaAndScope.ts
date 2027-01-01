import {
  findSupervisedTechnician,
  getActiveSupervisedZonas,
  isSupervisedTechnician,
  isUnassignedTechLabel,
  normalizeTechName,
} from '../../core/supervisedTechnicians';
import { Ticket, ZonaTecnicoRef } from '../../types';
import { ZONA_TECNICA_TO_LOCAL } from '../../utils/formatters';
import { isAuditoriaInstalacionTicket } from './AuditoriaInstalacionAlertCard';

export * from './ticketSlaResolver';

const SUROESTE_SUR_NORM_ZONES = new Set(['INBAR', 'INCIP', 'INNQN']);

export function normalizeZoneCode(zone?: string | null): string {
  return String(zone ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s*\([^)]*\)/g, '')
    .replace(/\s+/g, '')
    .toUpperCase()
    .trim();
}

export function isSuroesteSurZone(zone?: string | null): boolean {
  return SUROESTE_SUR_NORM_ZONES.has(normalizeZoneCode(zone));
}

function getSupervisedZoneSet(customZonas?: ZonaTecnicoRef[]): Set<string> {
  const zonas = customZonas && customZonas.length > 0 ? customZonas : getActiveSupervisedZonas();
  const set = new Set<string>();
  zonas.forEach((z) => {
    const code = normalizeZoneCode(z.zonaTecnica || z.codigoZona);
    if (code) set.add(code);
  });
  Object.keys(ZONA_TECNICA_TO_LOCAL).forEach((k) => set.add(normalizeZoneCode(k)));
  return set;
}

/**
 * ¿El pedido es de tu gestión?
 * 1. Técnico asignado de la nómina → SÍ (aunque el pedido sea de otra zona: posible desvío del COT).
 * 2. Técnico asignado fuera de la nómina pero Tec Zona de la nómina → SÍ, marcado como `asignadoFueraNomina`.
 * 3. Sin asignar → SÍ si la zona es de Patagonia supervisada o Suroeste Sur (IN BAR, IN CIP, IN NQN).
 * 4. Cualquier otro caso → NO.
 */
export function isTicketInSupervisedScope(
  ticket: Partial<Ticket> | null | undefined,
  customZonas?: ZonaTecnicoRef[]
): boolean {
  if (!ticket) return false;
  const zonaTechMine = !isUnassignedTechLabel(ticket.tecnicoZona) && isSupervisedTechnician(ticket.tecnicoZona, customZonas);

  const zNorm = normalizeZoneCode(ticket.zonaTecnica || ticket.zona);
  const inSupervisedZone = Boolean(
    zNorm &&
      (SUROESTE_SUR_NORM_ZONES.has(zNorm) ||
        (getSupervisedZoneSet(customZonas).has(zNorm) && !/^IN2|^C2D|^NORTE|^SUR\//.test(zNorm)))
  );

  if (isAuditoriaInstalacionTicket(ticket)) {
    const tecNorm = normalizeTechName(ticket.tecnico);
    if (inSupervisedZone || zonaTechMine || tecNorm.includes('deus') || tecNorm.includes('marcos')) {
      return true;
    }
  }

  if (!isUnassignedTechLabel(ticket.tecnico)) {
    return isSupervisedTechnician(ticket.tecnico, customZonas) || zonaTechMine;
  }
  if (zonaTechMine) return true;

  return inSupervisedZone;
}

/** Pedido asignado a técnico ajeno a la nómina dentro de una zona supervisada (posible mala asignación del COT). */
export function isAssignedOutsideRoster(
  ticket: Partial<Ticket> | null | undefined,
  customZonas?: ZonaTecnicoRef[]
): boolean {
  if (!ticket || isUnassignedTechLabel(ticket.tecnico)) return false;
  if (isAuditoriaInstalacionTicket(ticket)) return false;
  if (isSupervisedTechnician(ticket.tecnico, customZonas)) return false;
  return Boolean(findSupervisedTechnician(ticket.tecnicoZona, customZonas));
}
