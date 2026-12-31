import React from 'react';
import { ExternalLink, Layers, MapPin } from 'lucide-react';
import { Ticket } from '../../types';
import { EquipmentPendingCrossItem } from './useEquipmentDetailData';

interface EquipmentPendingOrdersCardProps {
  luno: string;
  pendingOrders: EquipmentPendingCrossItem[];
  onSelectTicket?: (ticket: Ticket) => void;
}

export const EquipmentPendingOrdersCard: React.FC<EquipmentPendingOrdersCardProps> = ({
  luno,
  pendingOrders,
  onSelectTicket,
}) => {
  if (!luno || luno === '-' || pendingOrders.length === 0) return null;

  const siblingCount = pendingOrders.filter((p) => !p.isCurrentTicket).length;

  return (
    <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-teal-700" />
          Cruce de Pedidos Pendientes y Adicionales en Equipo ({luno})
        </h4>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] bg-white text-slate-800 px-2.5 py-0.5 rounded-full border border-slate-300 font-semibold">
            {pendingOrders.length} {pendingOrders.length === 1 ? 'pedido activo' : 'pedidos activos'}
          </span>
          {siblingCount > 0 && (
            <span className="text-[11px] bg-amber-50 text-amber-900 px-2.5 py-0.5 rounded-full border border-amber-300 font-bold flex items-center gap-1">
              <MapPin className="w-3 h-3 text-amber-700" />
              +{siblingCount} {siblingCount === 1 ? 'otro pendiente en sitio' : 'otros pendientes en sitio'}
            </span>
          )}
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 text-slate-600 uppercase text-[10px] font-semibold border-b border-slate-200">
              <th className="py-2 px-3">Pedido</th>
              <th className="py-2 px-3">Reporte Fuente</th>
              <th className="py-2 px-3">Concepto</th>
              <th className="py-2 px-3">Técnico / Coord.</th>
              <th className="py-2 px-3">Motivo / Falla</th>
              <th className="py-2 px-3 text-right">SLA / Acción</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {pendingOrders.map((item) => {
              const badgeTone =
                item.slaBucket === 'CRITICAL'
                  ? 'bg-rose-50 text-rose-800 border-rose-200'
                  : item.slaBucket === 'WARNING'
                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                  : item.slaBucket === 'OK'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200';

              return (
                <tr
                  key={item.pedido}
                  className={item.isCurrentTicket ? 'bg-teal-50/50' : 'hover:bg-slate-50 transition'}
                >
                  <td className="py-2.5 px-3 font-mono font-bold text-slate-900 whitespace-nowrap">
                    #{item.pedido}
                    {item.isCurrentTicket && (
                      <span className="ml-1.5 text-[10px] px-1.5 py-0.2 rounded bg-teal-600 text-white font-sans font-semibold">
                        Actual
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                      {item.reporteOrigen}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 font-semibold text-slate-700 whitespace-nowrap">
                    {item.concepto}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span className={`font-semibold block ${item.tecnico === 'SIN ASIGNAR' ? 'text-rose-700' : 'text-slate-800'}`}>
                      {item.tecnico}
                    </span>
                    <span className="text-[10px] text-slate-500 font-mono">{item.fechaCoordinada}</span>
                  </td>
                  <td className="py-2.5 px-3 text-slate-600 max-w-[210px] truncate" title={item.detalleFalla}>
                    {item.detalleFalla}
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <span className={`text-[10px] px-2 py-0.5 rounded border font-bold ${badgeTone}`}>
                        {item.slaLabel}
                      </span>
                      {!item.isCurrentTicket && item.sourceTicket && onSelectTicket && (
                        <button
                          type="button"
                          onClick={() => onSelectTicket(item.sourceTicket!)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white hover:bg-teal-600 hover:text-white text-teal-800 border border-teal-300 text-[11px] font-semibold transition cursor-pointer"
                          title={`Abrir detalle del pedido #${item.pedido}`}
                        >
                          <span>Abrir</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
