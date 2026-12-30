import React from 'react';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock } from 'lucide-react';
import { Ticket } from '../../types';
import { ResolvedTicketSla } from './agendaSlaAndScope';

interface TicketSlaStatusBannerProps {
  ticket: Ticket;
  sla: ResolvedTicketSla;
}

export const TicketSlaStatusBanner: React.FC<TicketSlaStatusBannerProps> = ({ ticket, sla }) => {
  const toneClasses = !sla.appliesSla
    ? 'bg-slate-50 border-slate-300 text-slate-800'
    : sla.bucket === 'CRITICAL'
    ? 'bg-rose-50 border-rose-200 text-rose-900'
    : sla.bucket === 'WARNING'
    ? 'bg-amber-50 border-amber-200 text-amber-900'
    : 'bg-emerald-50 border-emerald-200 text-emerald-900';

  const IconComp = !sla.appliesSla
    ? Clock
    : sla.bucket === 'CRITICAL' || sla.bucket === 'WARNING'
    ? AlertTriangle
    : CheckCircle2;

  const iconColor = !sla.appliesSla
    ? 'text-teal-700'
    : sla.bucket === 'CRITICAL'
    ? 'text-rose-700'
    : sla.bucket === 'WARNING'
    ? 'text-amber-700'
    : 'text-emerald-700';

  return (
    <div className={`p-4 rounded-xl border ${toneClasses} space-y-3`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <IconComp className={`w-5 h-5 flex-shrink-0 mt-0.5 ${iconColor}`} />
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
              {!sla.appliesSla
                ? sla.sourceLabel
                : sla.isExpired
                ? 'Alerta de Incumplimiento de SLA'
                : 'Estado de SLA Operativo'}
            </p>
            <p className="text-sm font-bold text-slate-900 tabular-nums">{sla.badgeTitle}</p>
            <p className="text-xs font-medium text-slate-600 tabular-nums">{sla.badgeDesc}</p>
          </div>
        </div>

        <div className="sm:text-right flex sm:block items-center justify-between gap-2">
          <span className="text-xs block text-slate-500">Última atención</span>
          <span className="text-xs font-bold bg-white px-2.5 py-1 rounded-lg border border-slate-200 text-slate-800 inline-block mt-0.5 tabular-nums">
            {ticket.diasDesdeUltimaAtencion || ticket.diasUltimaAtencion || 'Sin dato previo'}
          </span>
        </div>
      </div>

      {/* Bloque explícito de Vencimiento SLA y Fuente (Detalle Falla BNA vs Fecha Vto) */}
      <div className="bg-white/90 border border-slate-200 rounded-lg px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-teal-700 flex-shrink-0" />
          <span className="text-slate-600 font-medium">Vencimiento SLA:</span>
          <strong
            className={`font-mono font-bold tabular-nums ${
              !sla.appliesSla
                ? 'text-slate-700'
                : sla.isExpired
                ? 'text-rose-700'
                : 'text-slate-900'
            }`}
          >
            {sla.formattedVto}
          </strong>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-semibold">
            Fuente: {sla.sourceLabel}
          </span>
          {sla.appliesSla && (
            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 text-[11px] font-mono font-bold tabular-nums">
              Reportado: {ticket.slaPorcentaje}%
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
