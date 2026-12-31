import React, { useState, useMemo } from 'react';
import { 
  X, 
  User, 
  Calendar, 
  Clock, 
  MapPin, 
  Store, 
  AlertTriangle, 
  CheckCircle2, 
  ExternalLink,
  Flame,
  Wrench,
  Sparkles,
  FileText,
  Navigation,
  Maximize2,
  Minimize2,
  Layers
} from 'lucide-react';
import { Ticket } from '../types';
import zonasReferencia from '../data/zonasTecnicosReferencia.json';
import { formatTimeClean } from '../utils/formatters';
import { isTicketCoordinatedForTech } from '../features/agenda/controlInicioEngine';

interface TechnicianDailyAgendaModalProps {
  isOpen: boolean;
  onClose: () => void;
  tecnicoNombre: string | null;
  activeDateStr: string;
  tomorrowDateStr: string;
  tickets: Ticket[];
  onSelectTicket: (ticket: Ticket) => void;
}

export const TechnicianDailyAgendaModal: React.FC<TechnicianDailyAgendaModalProps> = ({
  isOpen,
  onClose,
  tecnicoNombre,
  activeDateStr,
  tomorrowDateStr,
  tickets,
  onSelectTicket
}) => {
  // Day Filter within Modal: 'HOY', 'MANANA', 'TODOS'
  const [modalDateFilter, setModalDateFilter] = useState<'HOY' | 'MANANA' | 'TODOS'>('HOY');
  const [isMaximized, setIsMaximized] = useState(false);

  const openOrdersByLuno = useMemo(() => {
    const map = new Map<string, number>();
    for (const tk of tickets) {
      const l = String(tk.luno || tk.equipo || '').trim().toUpperCase();
      if (l && l !== '-' && l !== '0') map.set(l, (map.get(l) || 0) + 1);
    }
    return map;
  }, [tickets]);

  // Technician Master Metadata
  const techInfo = useMemo(() => {
    if (!tecnicoNombre) return null;
    const found = zonasReferencia.find(z => z.nombre.toLowerCase() === tecnicoNombre.toLowerCase());
    return found || {
      nombre: tecnicoNombre,
      zonaTecnica: 'IN SUR',
      zonaLocal: 'General',
      region: 'PATAGONIA',
      atm: 0,
      cashToday: 0,
      subTotal: 0
    };
  }, [tecnicoNombre]);

  const isContractor = techInfo?.zonaLocal === 'Contratistas';

  // All tickets strictly assigned/coordinated to this technician (Tec Asignado only)
  const techAllTickets = useMemo(() => {
    if (!tecnicoNombre) return [];
    return tickets.filter((t) => isTicketCoordinatedForTech(t, tecnicoNombre));
  }, [tickets, tecnicoNombre]);

  // Counts for Day Tabs
  const countHoy = useMemo(() => {
    return techAllTickets.filter(t => t.fCoorDate === activeDateStr || (t.fechaCoordinada && t.fechaCoordinada.includes(activeDateStr))).length;
  }, [techAllTickets, activeDateStr]);

  const countManana = useMemo(() => {
    return techAllTickets.filter(t => t.fCoorDate === tomorrowDateStr || (t.fechaCoordinada && t.fechaCoordinada.includes(tomorrowDateStr))).length;
  }, [techAllTickets, tomorrowDateStr]);

  const countTodos = techAllTickets.length;

  // Auto-select tab with orders
  React.useEffect(() => {
    if (techAllTickets.length > 0) {
      const hasHoy = techAllTickets.some(t => t.fCoorDate === activeDateStr || (t.fechaCoordinada && t.fechaCoordinada.includes(activeDateStr)));
      const hasManana = techAllTickets.some(t => t.fCoorDate === tomorrowDateStr || (t.fechaCoordinada && t.fechaCoordinada.includes(tomorrowDateStr)));
      if (hasHoy) {
        setModalDateFilter('HOY');
      } else if (hasManana) {
        setModalDateFilter('MANANA');
      } else {
        setModalDateFilter('TODOS');
      }
    } else {
      setModalDateFilter('TODOS');
    }
  }, [tecnicoNombre, techAllTickets, activeDateStr, tomorrowDateStr]);

  // Filtered tickets based on selected day
  const filteredTickets = useMemo(() => {
    let list = techAllTickets;
    if (modalDateFilter === 'HOY') {
      list = list.filter(t => t.fCoorDate === activeDateStr || (t.fechaCoordinada && t.fechaCoordinada.includes(activeDateStr)));
    } else if (modalDateFilter === 'MANANA') {
      list = list.filter(t => t.fCoorDate === tomorrowDateStr || (t.fechaCoordinada && t.fechaCoordinada.includes(tomorrowDateStr)));
    }

    // Sort chronologically by coordinated hour / time
    return [...list].sort((a, b) => {
      const timeA = a.hCoor || a.fechaCoordinada || '99:99';
      const timeB = b.hCoor || b.fechaCoordinada || '99:99';
      return timeA.localeCompare(timeB);
    });
  }, [techAllTickets, modalDateFilter, activeDateStr, tomorrowDateStr]);

  // Day KPIs Breakdown
  const kpis = useMemo(() => {
    const scCount = filteredTickets.filter(t => t.concepto === 'SC' || t.esScVigente).length;
    const mpCount = filteredTickets.filter(t => t.concepto === 'MP' || t.concepto === 'MTM').length;
    const aiecCount = filteredTickets.filter(t => t.concepto === 'AIEC' || t.esAdicional).length;
    const criticalSla = filteredTickets.filter(t => t.slaPorcentaje >= 85 || t.hsSla <= 2).length;

    const firstTime = filteredTickets[0]?.hCoor || filteredTickets[0]?.fechaCoordinada;
    const lastTime = filteredTickets[filteredTickets.length - 1]?.hCoor || filteredTickets[filteredTickets.length - 1]?.fechaCoordinada;

    const localities = Array.from(new Set(filteredTickets.map(t => t.localidad).filter(Boolean)));

    return {
      total: filteredTickets.length,
      scCount,
      mpCount,
      aiecCount,
      criticalSla,
      firstTime: firstTime ? formatTimeClean(firstTime) : '--:--',
      lastTime: lastTime ? formatTimeClean(lastTime) : '--:--',
      localities
    };
  }, [filteredTickets]);

  if (!isOpen || !tecnicoNombre) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4 animate-fadeIn">
      <div 
        className={`bg-[#f1f5f9] border border-slate-300 rounded-2xl flex flex-col shadow-2xl overflow-hidden transition-all duration-150 ${
          isMaximized ? 'w-[98vw] max-w-none h-[96vh]' : 'w-full max-w-4xl max-h-[92vh]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* MODAL HEADER */}
        <div className="p-5 border-b border-slate-300 bg-slate-200/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-700 font-bold text-lg">
              <User className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900 tracking-wide">
                  {tecnicoNombre}
                </h2>
                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                  isContractor 
                    ? 'bg-purple-50 text-purple-700 border border-purple-200' 
                    : 'bg-teal-50 text-teal-800 border border-teal-200'
                }`}>
                  {isContractor ? 'Contratista de Zona' : 'Técnico Flow Patagonia'}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-mono text-xs border border-slate-200 font-medium">
                  {techInfo?.zonaTecnica} • {techInfo?.zonaLocal}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Itinerario cronológico de visitas coordinadas en agenda de campo
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMaximized((v) => !v)}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-300/70 transition cursor-pointer"
              title={isMaximized ? 'Restaurar ventana' : 'Maximizar ventana'}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-300/70 transition cursor-pointer"
              title="Cerrar ventana"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* DAY SELECTOR TABS & SUMMARY KPI BAR */}
        <div className="p-4 bg-slate-50/70 border-b border-slate-100 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            {/* Day Selector Buttons */}
            <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200">
              <button
                onClick={() => setModalDateFilter('HOY')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  modalDateFilter === 'HOY'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Hoy ({activeDateStr})</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  modalDateFilter === 'HOY' ? 'bg-teal-900 text-teal-100' : 'bg-slate-200 text-slate-600'
                }`}>
                  {countHoy}
                </span>
              </button>

              <button
                onClick={() => setModalDateFilter('MANANA')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  modalDateFilter === 'MANANA'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>Mañana ({tomorrowDateStr})</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  modalDateFilter === 'MANANA' ? 'bg-teal-900 text-teal-100' : 'bg-slate-200 text-slate-600'
                }`}>
                  {countManana}
                </span>
              </button>

              <button
                onClick={() => setModalDateFilter('TODOS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                  modalDateFilter === 'TODOS'
                    ? 'bg-teal-700 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200'
                }`}
              >
                <span>Todos los Pedidos</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                  modalDateFilter === 'TODOS' ? 'bg-teal-900 text-teal-100' : 'bg-slate-200 text-slate-600'
                }`}>
                  {countTodos}
                </span>
              </button>
            </div>

            {/* Quick Time Window Span */}
            <div className="flex items-center gap-3 text-xs">
              <div className="flex items-center gap-1 text-slate-600">
                <Clock className="w-3.5 h-3.5 text-teal-600" />
                <span>Jornada: </span>
                <span className="font-mono font-bold text-slate-900">{kpis.firstTime}</span>
                <span className="text-slate-400">➜</span>
                <span className="font-mono font-bold text-slate-900">{kpis.lastTime}</span>
              </div>
            </div>
          </div>

          {/* Quick Metrics Chips */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
            <div className="p-2 bg-slate-200/80 border border-slate-300 rounded-xl flex items-center justify-between shadow-xs">
              <span className="text-[11px] text-slate-600 font-medium">Total Coordinados:</span>
              <span className="text-sm font-black text-slate-900 font-mono">{kpis.total}</span>
            </div>
            <div className="p-2 bg-slate-200/80 border border-slate-300 rounded-xl flex items-center justify-between shadow-xs">
              <span className="text-[11px] text-teal-800 font-medium">Service Calls (SC):</span>
              <span className="text-sm font-black text-teal-800 font-mono">{kpis.scCount}</span>
            </div>
            <div className="p-2 bg-slate-200/80 border border-slate-300 rounded-xl flex items-center justify-between shadow-xs">
              <span className="text-[11px] text-purple-800 font-medium">Preventivos (MP):</span>
              <span className="text-sm font-black text-purple-900 font-mono">{kpis.mpCount}</span>
            </div>
            <div className="p-2 bg-slate-200/80 border border-slate-300 rounded-xl flex items-center justify-between shadow-xs">
              <span className="text-[11px] text-sky-800 font-medium">Adicionales (AIEC):</span>
              <span className="text-sm font-black text-sky-900 font-mono">{kpis.aiecCount}</span>
            </div>
          </div>

          {kpis.localities.length > 0 && (
            <div className="flex items-center gap-1.5 text-xs text-slate-500 overflow-x-auto pb-0.5">
              <Navigation className="w-3.5 h-3.5 text-teal-600 flex-shrink-0" />
              <span className="font-semibold text-slate-700">Localidades:</span>
              <span className="text-slate-500 truncate">{kpis.localities.join(' • ')}</span>
            </div>
          )}
        </div>

        {/* CHRONOLOGICAL VISITS LIST */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {filteredTickets.length === 0 ? (
            <div className="text-center py-12 text-slate-400 space-y-3">
              <Calendar className="w-12 h-12 mx-auto opacity-30 text-teal-600" />
              <p className="text-base font-bold text-slate-800">
                No se registran visitas coordinadas para {modalDateFilter === 'HOY' ? `Hoy (${activeDateStr})` : modalDateFilter === 'MANANA' ? `Mañana (${tomorrowDateStr})` : 'el filtro seleccionado'}.
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Este técnico cuenta con un total de <strong className="text-teal-800 font-mono">{techAllTickets.length} pedidos asignados</strong> en su agenda activa de campo.
              </p>
              {techAllTickets.length > 0 && (
                <div className="pt-2">
                  <button
                    onClick={() => setModalDateFilter('TODOS')}
                    className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs rounded-xl shadow-xs transition inline-flex items-center gap-2"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>Ver todos los {techAllTickets.length} pedidos asignados</span>
                  </button>
                </div>
              )}
            </div>
          ) : (
            filteredTickets.map((t, idx) => {
              const hora = t.hCoor || formatTimeClean(t.fechaCoordinada);
              const isFirst = idx === 0;
              const isSc = t.concepto === 'SC' || t.esScVigente;
              const isMp = t.concepto === 'MP' || t.concepto === 'MTM';
              const isAiec = t.concepto === 'AIEC' || t.esAdicional;
              const isCriticalSla = t.slaPorcentaje >= 85 || t.hsSla <= 2;

              return (
                <div 
                  key={t.id || `visit-${idx}`}
                  className={`p-4 rounded-xl border bg-[#f1f5f9] transition-all relative group text-slate-800 shadow-xs ${
                    isFirst 
                      ? 'border-emerald-400 ring-1 ring-emerald-300/40' 
                      : 'border-slate-300 hover:border-slate-400'
                  }`}
                >
                  {/* Visita Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="flex items-center gap-1 px-2.5 py-1 bg-teal-50 border border-teal-200 text-teal-800 font-mono font-bold text-xs rounded-lg">
                        <Clock className="w-3.5 h-3.5 text-teal-600" />
                        <span>{hora} hs</span>
                      </div>

                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        isAiec ? 'bg-sky-50 text-sky-800 border border-sky-200' :
                        isMp ? 'bg-purple-50 text-purple-800 border border-purple-200' :
                        'bg-teal-50 text-teal-800 border border-teal-200'
                      }`}>
                        {isAiec ? '📌 AIEC' : isMp ? '🔄 Preventivo' : '🛠️ Service Call'}
                      </span>

                      <span className="font-mono font-bold text-slate-900 text-xs">
                        #{t.pedido}
                      </span>

                      {t.esPedidoSuspendidoPrevio && (
                        (t.suspensionPrevia?.codigoCierre === 'DERIV' || t.suspensionPrevia?.codCierre === 'DERIV' || t.suspensionPrevia?.esDerivacionMonitoreo) ? (
                          <span className="px-2 py-0.5 bg-cyan-50 border border-cyan-200 text-cyan-800 text-[10px] font-bold rounded-full">
                            🔄 Derivado Monitoreo
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold rounded-full">
                            ⏸️ Reanudado ({t.suspensionPrevia?.codigoCierre || t.suspensionPrevia?.codCierre || 'PPR'})
                          </span>
                        )
                      )}

                      {isFirst && (
                        <span className="px-2 py-0.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold rounded-full uppercase">
                          1° Pedido de la Jornada
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">Estado:</span>
                      <span className="text-xs font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                        {t.estado}
                      </span>
                    </div>
                  </div>

                  {/* Visita Body */}
                  <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="space-y-1.5">
                      <div className="flex items-baseline gap-1.5 flex-wrap">
                        <span className="text-slate-500 font-medium">Cliente:</span>
                        <span className="font-bold text-slate-900">{t.cliente}</span>
                        <span className="font-mono text-teal-700 font-semibold">(ATM {t.luno})</span>
                        {(() => {
                          const lKey = String(t.luno || t.equipo || '').trim().toUpperCase();
                          const others = (openOrdersByLuno.get(lKey) || 0) - 1;
                          return others > 0 ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-300 text-amber-900 text-[10px] font-bold">
                              <Layers className="w-2.5 h-2.5 text-amber-700" />
                              +{others} pend. en equipo
                            </span>
                          ) : null;
                        })()}
                      </div>

                      {(t.clienteReal || t.sucursalRelevamiento) && (
                        <div className="text-[11px] text-teal-800 flex items-center gap-1 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 font-semibold">
                          <Store className="w-3 h-3 text-teal-600 flex-shrink-0" />
                          <span>Sitio Real: <strong>{t.clienteReal || 'Sucursal'}</strong></span>
                          {t.sucursalRelevamiento && (
                            <span className="text-slate-500 font-normal">({t.sucursalRelevamiento})</span>
                          )}
                        </div>
                      )}

                      <div className="flex items-start gap-1.5 text-slate-600">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                        <span>{t.direccion}, {t.localidad}</span>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {t.detalleFalla ? (
                        <div className="bg-slate-50 border border-slate-200 p-2 rounded-lg text-slate-700 text-[11px] italic">
                          "{t.detalleFalla}"
                        </div>
                      ) : (
                        <p className="text-slate-400 italic text-[11px]">Sin detalle de falla registrado</p>
                      )}

                      <div className="flex items-center justify-between pt-1">
                        {!isAiec && (
                          <div className={`flex items-center gap-1.5 text-xs font-mono font-bold ${
                            isCriticalSla ? 'text-rose-700' : 'text-slate-600'
                          }`}>
                            {isCriticalSla && <Flame className="w-3.5 h-3.5 text-rose-600" />}
                            <span>SLA: {t.slaPorcentaje}% ({t.hsSla}h rest.)</span>
                          </div>
                        )}

                        <button
                          onClick={() => {
                            onClose();
                            onSelectTicket(t);
                          }}
                          className="ml-auto flex items-center gap-1 px-3 py-1 bg-slate-100 hover:bg-teal-700 hover:text-white border border-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition shadow-xs"
                        >
                          <span>Ver Ficha Ticket</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {t.esMpDeficiente && (
                    <div className="mt-2.5 px-2.5 py-1 bg-rose-50 border border-rose-200 rounded-lg text-rose-800 text-[11px] font-bold flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
                      <span>Alerta Operativa: MP preventivo realizado hace {t.diasDesdeUltimoMp} días</span>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="p-3 border-t border-slate-100 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <div>
            <span className="font-semibold text-slate-900">{filteredTickets.length}</span> pedidos en vista &bull; <span className="font-mono font-bold text-teal-800">{techAllTickets.length}</span> pedidos asignados a <strong className="text-slate-900">{tecnicoNombre}</strong>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 font-semibold transition"
          >
            Cerrar Agenda
          </button>
        </div>
      </div>
    </div>
  );
};
