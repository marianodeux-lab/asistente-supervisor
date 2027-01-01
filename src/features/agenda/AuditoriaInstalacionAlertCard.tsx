import React from 'react';
import { Filter, PhoneCall, X } from 'lucide-react';
import { Ticket } from '../../types';

function stripAccents(val?: string | null): string {
  return String(val ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

/**
 * Detecta pedidos abiertos como "AUDITORIA DE INSTALACION" (gestión telefónica
 * asignada al Supervisor Mariano o al Técnico Líder de Patagonia Marcos).
 */
export function isAuditoriaInstalacionTicket(ticket: Partial<Ticket> | null | undefined): boolean {
  if (!ticket) return false;
  const raw = [
    ticket.detalleFalla,
    (ticket as any).observaciones,
    ticket.concepto,
    (ticket as any).motivo,
  ]
    .map((s) => stripAccents(s))
    .join(' ');
  return /AUDITORIA\s+DE\s+INSTALACION/.test(raw);
}

interface AuditoriaInstalacionAlertCardProps {
  tickets: Ticket[];
  isActive: boolean;
  onToggleFilter: () => void;
  onSelectTicket: (ticket: Ticket) => void;
}

export const AuditoriaInstalacionAlertCard: React.FC<AuditoriaInstalacionAlertCardProps> = ({
  tickets,
  isActive,
  onToggleFilter,
  onSelectTicket,
}) => {
  if (!tickets || tickets.length === 0) return null;

  return (
    <div
      className={`rounded-xl border p-3.5 transition-colors tabular-nums ${
        isActive
          ? 'bg-teal-50/80 border-teal-600 ring-2 ring-teal-600/15'
          : 'bg-white border-teal-200 hover:border-teal-400 shadow-2xs'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 shrink-0 mt-0.5">
            <PhoneCall className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                Auditorías de Instalación Pendientes
              </h4>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-900 border border-teal-300">
                {tickets.length} {tickets.length === 1 ? 'pedido activo' : 'pedidos activos'}
              </span>
              <span className="text-[11px] text-slate-500">
                Gestión telefónica Supervisor / Líder Técnico Patagonia (Mariano • Marcos)
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 mt-2">
              {tickets.slice(0, 4).map((tk) => (
                <button
                  key={tk.id}
                  type="button"
                  onClick={() => onSelectTicket(tk)}
                  className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md bg-slate-50 hover:bg-teal-50 text-slate-800 border border-slate-200 hover:border-teal-300 transition-colors cursor-pointer"
                  title={`${tk.detalleFalla || 'AUDITORIA DE INSTALACION'} — Clic para abrir detalle`}
                >
                  <strong className="font-mono text-teal-800">#{tk.pedido}</strong>
                  <span className="text-slate-600 truncate max-w-[140px]">{tk.cliente}</span>
                  {tk.tecnico && tk.tecnico !== 'SIN ASIGNAR' && (
                    <span className="text-[10px] text-slate-500">• {tk.tecnico.split(',')[0]}</span>
                  )}
                </button>
              ))}
              {tickets.length > 4 && (
                <span className="text-[11px] text-slate-500 font-medium px-1">
                  +{tickets.length - 4} más
                </span>
              )}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleFilter}
          className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors shrink-0 cursor-pointer ${
            isActive
              ? 'bg-teal-700 text-white border-teal-800 hover:bg-teal-800'
              : 'bg-teal-50 text-teal-900 border-teal-300 hover:bg-teal-100'
          }`}
        >
          {isActive ? (
            <>
              <X className="w-3.5 h-3.5" />
              <span>Quitar filtro ({tickets.length})</span>
            </>
          ) : (
            <>
              <Filter className="w-3.5 h-3.5" />
              <span>Filtrar en Agenda ({tickets.length})</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
