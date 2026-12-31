import React, { useMemo, useState } from 'react';
import { Headphones, History, Package, Wrench } from 'lucide-react';
import { MovimientoStockItem, RepuestoHistoricoItem, Ticket } from '../../types';
import { EquipmentHistoryEntry } from './useEquipmentDetailData';

interface EquipmentHistoryTabPanelProps {
  ticket: Ticket;
  historyEntries: EquipmentHistoryEntry[];
  fieldVisitsCount: number;
  remoteCallsCount: number;
  repuestosHistory: Array<RepuestoHistoricoItem | MovimientoStockItem>;
  isLoading: boolean;
}

export const EquipmentHistoryTabPanel: React.FC<EquipmentHistoryTabPanelProps> = ({
  ticket,
  historyEntries,
  fieldVisitsCount,
  remoteCallsCount,
  repuestosHistory,
  isLoading,
}) => {
  const [subTab, setSubTab] = useState<'ALL' | 'CAMPO' | 'REMOTO' | 'REPUESTOS'>('ALL');

  const visibleEntries = useMemo(() => {
    if (subTab === 'CAMPO') return historyEntries.filter((e) => !e.esRemoto);
    if (subTab === 'REMOTO') return historyEntries.filter((e) => e.esRemoto);
    return historyEntries;
  }, [historyEntries, subTab]);

  return (
    <div className="space-y-4 tabular-nums">
      {/* Sub-navigation & Summary Chips */}
      <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('ALL')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              subTab === 'ALL'
                ? 'bg-teal-600 text-white shadow-2xs'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Todo el Historial ({historyEntries.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('CAMPO')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              subTab === 'CAMPO'
                ? 'bg-teal-600 text-white shadow-2xs'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Visitas a Campo ({fieldVisitsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('REMOTO')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              subTab === 'REMOTO'
                ? 'bg-teal-600 text-white shadow-2xs'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Headphones className="w-3.5 h-3.5" />
            <span>Soporte Remoto ({remoteCallsCount})</span>
          </button>

          <button
            type="button"
            onClick={() => setSubTab('REPUESTOS')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
              subTab === 'REPUESTOS'
                ? 'bg-teal-600 text-white shadow-2xs'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-100'
            }`}
          >
            <Package className="w-3.5 h-3.5" />
            <span>Repuestos ({repuestosHistory.length})</span>
          </button>
        </div>

        {ticket.ultimoMpFecha && (
          <span className="text-xs bg-white border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg font-medium">
            Último MP: <strong className="font-mono text-teal-800">{ticket.ultimoMpFecha}</strong>
            {ticket.tecnicoUltimoMp ? ` (${ticket.tecnicoUltimoMp})` : ''}
          </span>
        )}
      </div>

      {subTab === 'REPUESTOS' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {repuestosHistory.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No se registran movimientos de repuestos históricos para el equipo {ticket.luno || '-'}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase text-[10px] font-semibold border-b border-slate-200">
                    <th className="py-2.5 px-3">Fecha</th>
                    <th className="py-2.5 px-3">Pedido</th>
                    <th className="py-2.5 px-3">Técnico</th>
                    <th className="py-2.5 px-3">Instalado en Equipo</th>
                    <th className="py-2.5 px-3">Retirado</th>
                    <th className="py-2.5 px-3">Origen</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {repuestosHistory.map((rep: any, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                        {rep.fecha || '-'} {rep.hora ? <span className="text-[10px] text-slate-400">{rep.hora}</span> : null}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-teal-800">#{rep.pedido || ticket.pedido}</td>
                      <td className="py-2.5 px-3 text-slate-700">{rep.tecnico || ticket.tecnico}</td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono font-bold text-emerald-800 block">{rep.instalaBase || rep.idInstala || rep.instala || '-'}</span>
                        {rep.instalaDesc && <span className="text-[11px] text-slate-500">{rep.instalaDesc}</span>}
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="font-mono font-bold text-amber-800 block">{rep.retiraBase || rep.idRetira || rep.retira || '-'}</span>
                        {rep.retiraDesc && <span className="text-[11px] text-slate-500">{rep.retiraDesc}</span>}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                          {rep.origenStock || (rep.esStockFijo ? 'Stock Fijo' : 'Stock Central')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : isLoading ? (
        <div className="py-10 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
          Consultando historial consolidado del equipo {ticket.luno}...
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="py-10 text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200">
          No se registran intervenciones previas para el equipo <strong>{ticket.luno || '-'}</strong> en este filtro.
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleEntries.map((item) => (
            <div
              key={item.key}
              className={`bg-white border p-3.5 rounded-xl text-xs space-y-1.5 shadow-2xs ${
                item.esRemoto ? 'border-sky-200' : 'border-slate-200'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono font-bold text-teal-800">#{item.pedido || 'S/N'}</span>
                  <span className="text-[10px] bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded font-semibold">
                    {item.concepto}
                  </span>
                  <span
                    className={`text-[10px] px-2 py-0.5 rounded font-bold uppercase border ${
                      item.esRemoto
                        ? 'bg-sky-50 text-sky-800 border-sky-200'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    }`}
                  >
                    {item.esRemoto ? `Remoto (${item.codCierre})` : `Campo • ${item.codCierre}`}
                  </span>
                </div>
                <span className="font-mono text-slate-600 font-semibold">{item.fecha}</span>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  Intervino: <strong className="text-slate-900">{item.tecnico}</strong>
                  {item.zona ? ` (${item.zona})` : ''}
                </span>
                {item.tiempoAsistencia && item.tiempoAsistencia !== '-' && (
                  <span className="font-mono text-slate-700">
                    T. Asistencia: <strong>{item.tiempoAsistencia}</strong>
                  </span>
                )}
              </div>

              {item.detalleFalla && item.detalleFalla !== '-' && (
                <p className="text-slate-700 bg-slate-50 p-2 rounded border border-slate-200">
                  <strong className="text-slate-600">Falla:</strong> {item.detalleFalla}
                </p>
              )}
              {item.observaciones && item.observaciones !== '-' && item.observaciones !== item.detalleFalla && (
                <p className="text-slate-600 border-l-2 border-teal-500 pl-2.5 italic">
                  "{item.observaciones}"
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
