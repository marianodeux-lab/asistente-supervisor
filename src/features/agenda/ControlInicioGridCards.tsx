import React from 'react';
import { ChevronRight, Clock, MapPin, Store } from 'lucide-react';
import { StatusBadge } from '../../components/ui';
import { formatTimeClean } from '../../utils/formatters';
import { DynamicControlInicioRow } from './controlInicioEngine';

interface ControlInicioGridCardsProps {
  rows: DynamicControlInicioRow[];
  onSelectTechAgenda: (techName: string) => void;
}

export const ControlInicioGridCards: React.FC<ControlInicioGridCardsProps> = ({
  rows,
  onSelectTechAgenda,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 pt-1 tabular-nums">
    {rows.map((item, idx) => {
      const isOk = item.estadoMarcaje === 'ASISTENCIA_OK';
      const isPend = item.estadoMarcaje === 'PENDIENTE_INICIO';
      const first = item.firstOrder;
      const concept = first?.concepto || (first?.esAdicional ? 'AIEC' : 'SC');

      return (
        <div
          key={`${item.tecnico}-${idx}`}
          onClick={() => onSelectTechAgenda(item.tecnico)}
          className={`p-3.5 rounded-xl border bg-slate-50/80 hover:bg-white transition-colors cursor-pointer group shadow-xs ${
            isOk ? 'border-emerald-300' : isPend ? 'border-amber-300' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start justify-between gap-2 mb-2">
            <div className="min-w-0">
              <h4 className="text-xs font-semibold text-slate-900 group-hover:text-teal-700 truncate">
                {item.tecnico}
              </h4>
              <div className="flex items-center gap-1 text-[11px] text-slate-500">
                <span className="text-teal-700 font-mono font-semibold">{item.zonaTecnica}</span>
                <span>&bull;</span>
                <span>{item.zonaLocal}</span>
              </div>
            </div>
            <StatusBadge tone={isOk ? 'success' : isPend ? 'warning' : 'neutral'} dot={isOk || isPend}>
              {isOk ? 'OK 07-10hs' : isPend ? `${item.techAllTickets.length} asig.` : 'Sin Agenda'}
            </StatusBadge>
          </div>

          {first ? (
            <div className="space-y-1 text-[11px] bg-white p-2.5 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between text-slate-700">
                <span className="font-semibold flex items-center gap-1 text-teal-800">
                  <Clock className="w-3 h-3 text-teal-600" />
                  {first.hCoor || formatTimeClean(first.fechaCoordinada)} ({concept})
                </span>
                <span className="font-mono text-[10px] text-slate-600">#{first.pedido}</span>
              </div>
              <p className="font-medium text-slate-900 truncate">
                {first.cliente} <span className="text-slate-500 font-mono">({first.luno})</span>
              </p>
              {first.clienteReal && (
                <p className="text-[11px] text-teal-800 font-medium truncate flex items-center gap-1">
                  <Store className="w-3 h-3 text-teal-600 shrink-0" />
                  <span>{first.clienteReal}</span>
                </p>
              )}
              <p className="text-[11px] text-slate-500 truncate flex items-center gap-1">
                <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                {first.localidad} - {first.direccion}
              </p>
            </div>
          ) : (
            <div className="py-2.5 text-center text-[11px] text-slate-500 bg-white rounded-lg border border-slate-200">
              Sin pedidos asignados en móvil
            </div>
          )}

          <div className="mt-2 text-[11px] text-slate-600 group-hover:text-teal-700 flex items-center justify-end gap-0.5">
            <span>Ver agenda ({item.techAllTickets.length})</span>
            <ChevronRight className="w-3 h-3" />
          </div>
        </div>
      );
    })}
  </div>
);
