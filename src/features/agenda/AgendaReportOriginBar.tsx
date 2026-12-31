import React from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { Ticket } from '../../types';
import { AgendaReportOriginKey, classifyTicketReportOrigin } from './agendaSlotMerger';

interface AgendaReportOriginBarProps {
  tickets: Ticket[];
  selectedOrigin: AgendaReportOriginKey;
  onSelectOrigin: (origin: AgendaReportOriginKey) => void;
}

export const AgendaReportOriginBar: React.FC<AgendaReportOriginBarProps> = ({
  tickets,
  selectedOrigin,
  onSelectOrigin,
}) => {
  const counts = React.useMemo(() => {
    const acc: Record<AgendaReportOriginKey, number> = {
      ALL: tickets.length,
      PENDIENTES_PATAGONIA: 0,
      PENDIENTES_SUROESTE: 0,
      ADICIONALES_PATAGONIA: 0,
      ADICIONALES_SUROESTE: 0,
      ASIGNADOS_COT: 0,
    };
    for (const t of tickets) {
      const k = classifyTicketReportOrigin(t).key;
      acc[k] = (acc[k] || 0) + 1;
    }
    return acc;
  }, [tickets]);

  const items: Array<{ key: AgendaReportOriginKey; label: string; count: number }> = [
    { key: 'ALL', label: 'Todos', count: counts.ALL },
    { key: 'PENDIENTES_PATAGONIA', label: 'Pendientes Patagonia', count: counts.PENDIENTES_PATAGONIA },
    { key: 'PENDIENTES_SUROESTE', label: 'Pendientes Suroeste', count: counts.PENDIENTES_SUROESTE },
    { key: 'ADICIONALES_PATAGONIA', label: 'Adicionales Patagonia', count: counts.ADICIONALES_PATAGONIA },
    { key: 'ADICIONALES_SUROESTE', label: 'Adicionales Suroeste', count: counts.ADICIONALES_SUROESTE },
  ];

  if (counts.ASIGNADOS_COT > 0) {
    items.push({ key: 'ASIGNADOS_COT', label: 'Asignados COT (Directos)', count: counts.ASIGNADOS_COT });
  }

  return (
    <div className="px-5 py-2.5 bg-slate-100/90 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 tabular-nums">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1 mr-1">
          <FileSpreadsheet className="w-3.5 h-3.5 text-teal-700" /> Reportes Fuente:
        </span>
        {items.map((it) => {
          const active = selectedOrigin === it.key;
          return (
            <button
              key={it.key}
              type="button"
              onClick={() => onSelectOrigin(active && it.key !== 'ALL' ? 'ALL' : it.key)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                active
                  ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                  : 'bg-white text-slate-700 border-slate-300 hover:border-teal-500 hover:text-slate-900'
              }`}
            >
              <span>{it.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold font-mono ${
                  active ? 'bg-teal-900 text-teal-100' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {it.count}
              </span>
            </button>
          );
        })}
      </div>
      <span className="text-[11px] text-slate-500">
        Unifica Pendientes + Adicionales (Patagonia y Suroeste) cruzados con Asignados COT
      </span>
    </div>
  );
};
