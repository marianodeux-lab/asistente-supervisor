import React, { useMemo, useState } from 'react';
import {
  Activity, CheckCircle2, ChevronDown, ChevronUp, Clock,
  Compass, ExternalLink, LayoutGrid, MapPin, Table as TableIcon, UserX,
} from 'lucide-react';
import { StatusBadge } from '../../components/ui';
import { formatTimeClean } from '../../utils/formatters';
import { ControlInicioGridCards } from './ControlInicioGridCards';
import { DynamicControlInicioRow } from './controlInicioEngine';

interface ControlInicioJornadaPanelProps {
  rows: DynamicControlInicioRow[];
  onSelectTechAgenda: (techName: string) => void;
}

const SECTORS = ['ALL', 'Atlántica', 'La Pampa', 'Oeste', 'Centro', 'Sur', 'Suroeste', 'Contratistas'];

export const ControlInicioJornadaPanel: React.FC<ControlInicioJornadaPanelProps> = ({
  rows,
  onSelectTechAgenda,
}) => {
  const [showSection, setShowSection] = useState(true);
  const [viewMode, setViewMode] = useState<'TABLE' | 'GRID'>('TABLE');
  const [sectorFilter, setSectorFilter] = useState<string>('ALL');

  const okCount = useMemo(() => rows.filter((r) => r.estadoMarcaje === 'ASISTENCIA_OK').length, [rows]);
  const pendCount = useMemo(() => rows.filter((r) => r.estadoMarcaje === 'PENDIENTE_INICIO').length, [rows]);
  const sinPedidosCount = useMemo(() => rows.filter((r) => r.estadoMarcaje === 'SIN_PEDIDOS').length, [rows]);
  const filteredRows = useMemo(
    () => (sectorFilter === 'ALL' ? rows : rows.filter((r) => r.zonaLocal === sectorFilter)),
    [rows, sectorFilter]
  );

  return (
    <section className="bg-white border border-slate-200/90 rounded-xl p-5 shadow-xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 pb-3.5 border-b border-slate-200/80">
        <div className="flex items-start sm:items-center gap-2.5">
          <div className="p-2 bg-teal-50 border border-teal-200 rounded-lg text-teal-700 shrink-0">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-semibold text-slate-900">
                Control de Inicio de Jornada &bull; Marcaje de Asistencia
              </h3>
              <StatusBadge tone="accent">1° Pedido 07:00 a 10:00 hs</StatusBadge>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Agenda coordinada estrictamente por <strong className="text-slate-800">Tec Asignado</strong> y puntualidad en{' '}
              <strong className="text-teal-700 font-mono">SEG Asistencia</strong>.
            </p>
          </div>
        </div>

        <div className="flex items-center flex-wrap gap-2 tabular-nums">
          <StatusBadge tone="success" size="sm" icon={<CheckCircle2 className="w-3.5 h-3.5" />}>
            {okCount} Presentes en Horario
          </StatusBadge>
          <StatusBadge tone="warning" size="sm" icon={<Clock className="w-3.5 h-3.5" />}>
            {pendCount} Pendientes de Inicio
          </StatusBadge>
          <StatusBadge tone="neutral" size="sm" icon={<UserX className="w-3.5 h-3.5" />}>
            {sinPedidosCount} Sin Servicios Hoy
          </StatusBadge>

          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200 ml-1">
            {(['TABLE', 'GRID'] as const).map((mode) => (
              <button key={mode} type="button" onClick={() => setViewMode(mode)} className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold transition ${viewMode === mode ? 'bg-white text-teal-800 shadow-xs border border-slate-200/80' : 'text-slate-600 hover:text-slate-900'}`}>
                {mode === 'TABLE' ? <TableIcon className="w-3.5 h-3.5" /> : <LayoutGrid className="w-3.5 h-3.5" />}
                <span>{mode === 'TABLE' ? 'Tabla' : 'Cuadrícula'}</span>
              </button>
            ))}
          </div>

          <button type="button" onClick={() => setShowSection((prev) => !prev)} className="flex items-center gap-1 px-3 py-1.5 bg-slate-100 hover:bg-slate-200/80 border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition">
            <span>{showSection ? 'Ocultar Sección' : `Ver ${rows.length} Técnicos`}</span>
            {showSection ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {showSection && (
        <div className="flex items-center gap-1.5 flex-wrap tabular-nums">
          <span className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider mr-1 flex items-center gap-1">
            <Compass className="w-3.5 h-3.5 text-teal-600" /> Sector / Zona Local:
          </span>
          {SECTORS.map((sec) => {
            const count = sec === 'ALL' ? rows.length : rows.filter((i) => i.zonaLocal === sec).length;
            const isSelected = sectorFilter === sec;
            return (
              <button key={sec} type="button" onClick={() => setSectorFilter(sec)} className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${isSelected ? 'bg-teal-700 text-white shadow-xs' : 'bg-slate-100 border border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-200/70'}`}>
                <span>{sec === 'ALL' ? 'Todos los Sectores' : sec}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${isSelected ? 'bg-teal-900 text-teal-100' : 'bg-slate-200 text-slate-700'}`}>{count}</span>
              </button>
            );
          })}
        </div>
      )}

      {showSection && viewMode === 'TABLE' && (
        <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead>
                <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-semibold uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 px-3">Técnico / Contratista</th>
                  <th className="py-2.5 px-3">Marcaje (07-10 hs)</th>
                  <th className="py-2.5 px-3">1° Horario</th>
                  <th className="py-2.5 px-3">1° Pedido & Concepto</th>
                  <th className="py-2.5 px-3">Cliente & Luno (ATM)</th>
                  <th className="py-2.5 px-3">Dirección & Localidad</th>
                  <th className="py-2.5 px-3 min-w-[180px]">Detalle Falla / Motivo</th>
                  <th className="py-2.5 px-3">Estado & SLA</th>
                  <th className="py-2.5 px-3 text-center">Agenda Coordinada</th>
                  <th className="py-2.5 px-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {filteredRows.map((item, idx) => {
                  const { firstOrder, techAllTickets, techTodayTickets, techTomorrowTickets } = item;
                  const hasOrders = techAllTickets.length > 0;
                  const horaCoord = firstOrder ? firstOrder.hCoor || formatTimeClean(firstOrder.fechaCoordinada) : null;
                  const concepto = firstOrder ? firstOrder.concepto || (firstOrder.esAdicional ? 'AIEC' : 'SC') : 'SC';
                  const clienteReal = firstOrder?.clienteReal || firstOrder?.sucursalRelevamiento;
                  const isAiec = concepto === 'AIEC' || firstOrder?.esAdicional;
                  const isOk = item.estadoMarcaje === 'ASISTENCIA_OK';
                  const isPend = hasOrders && !isOk;
                  const agendaText = techTodayTickets.length > 0
                    ? `${techTodayTickets.length} hoy (${techAllTickets.length} tot.)`
                    : techTomorrowTickets.length > 0
                    ? `${techTomorrowTickets.length} mañ. (${techAllTickets.length} tot.)`
                    : hasOrders ? `${techAllTickets.length} en agenda` : '0 pedidos';

                  return (
                    <tr
                      key={`ci-row-${item.tecnico}-${idx}`}
                      className="hover:bg-slate-50 transition-colors group cursor-pointer text-slate-800"
                      onClick={() => onSelectTechAgenda(item.tecnico)}
                    >
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-teal-700 font-bold text-xs">
                            {item.tecnico.slice(0, 1)}
                          </div>
                          <div>
                            <div className="font-semibold text-slate-900 group-hover:text-teal-700 transition flex items-center gap-1.5">
                              <span>{item.tecnico}</span>
                              {item.zonaLocal === 'Contratistas' && <StatusBadge tone="neutral">Contratista</StatusBadge>}
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1">
                              <span className="text-teal-700 font-mono font-semibold">{item.zonaTecnica}</span>
                              <span>&bull;</span>
                              <span>{item.zonaLocal}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <StatusBadge tone={isOk ? 'success' : isPend ? 'warning' : 'neutral'} dot={isOk || isPend}>
                          {isOk ? 'OK 07-10hs' : isPend ? (techTodayTickets.length > 0 ? 'Pend. Hoy' : techTomorrowTickets.length > 0 ? 'Prog. Mañana' : 'En Agenda') : 'Sin Servicios'}
                        </StatusBadge>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {horaCoord ? (
                          <span className="inline-flex items-center gap-1 text-slate-800 font-mono font-semibold bg-slate-50 px-2 py-0.5 rounded border border-slate-200">
                            <Clock className="w-3 h-3 text-teal-600" />
                            {horaCoord} hs
                          </span>
                        ) : <span className="text-slate-500">--:--</span>}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {firstOrder ? (
                          <div className="flex items-center gap-1.5">
                            <StatusBadge tone={isAiec ? 'info' : 'accent'}>{concepto}</StatusBadge>
                            <span className="font-mono font-semibold text-slate-900">#{firstOrder.pedido}</span>
                          </div>
                        ) : <span className="text-slate-500">-</span>}
                      </td>
                      <td className="py-2.5 px-3 max-w-[175px]">
                        {firstOrder ? (
                          <div className="space-y-0.5 truncate">
                            <p className="font-semibold text-slate-900 truncate" title={firstOrder.cliente}>{firstOrder.cliente}</p>
                            <p className="text-[11px] text-teal-700 font-mono">ATM {firstOrder.luno}</p>
                            {clienteReal && <p className="text-[11px] text-slate-600 truncate" title={clienteReal}>{clienteReal}</p>}
                          </div>
                        ) : <span className="text-slate-500">Sin pedidos asignados</span>}
                      </td>
                      <td className="py-2.5 px-3 max-w-[180px]">
                        {firstOrder ? (
                          <div className="space-y-0.5 truncate">
                            <p className="font-medium truncate flex items-center gap-1 text-slate-800" title={firstOrder.localidad}>
                              <MapPin className="w-3 h-3 text-slate-500 shrink-0" />
                              <span>{firstOrder.localidad}</span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate" title={firstOrder.direccion}>{firstOrder.direccion}</p>
                          </div>
                        ) : <span className="text-slate-500">-</span>}
                      </td>
                      <td className="py-2.5 px-3 max-w-[210px]">
                        {firstOrder?.detalleFalla && firstOrder.detalleFalla !== '-' ? (
                          <div className="bg-slate-50 border border-slate-200 px-2 py-1 rounded text-slate-700 text-[11px] truncate" title={firstOrder.detalleFalla}>
                            {firstOrder.detalleFalla}
                          </div>
                        ) : <span className="text-slate-500 text-[11px]">-</span>}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {firstOrder ? (
                          <div className="space-y-0.5">
                            <StatusBadge tone="neutral">{firstOrder.estado}</StatusBadge>
                            {!isAiec && firstOrder.slaPorcentaje > 0 && (
                              <span className={`text-[11px] font-mono font-semibold block ${firstOrder.slaPorcentaje >= 85 ? 'text-rose-700' : 'text-slate-600'}`}>
                                SLA: {firstOrder.slaPorcentaje}% ({firstOrder.hsSla}h)
                              </span>
                            )}
                          </div>
                        ) : <span className="text-slate-500">-</span>}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <StatusBadge tone={techTodayTickets.length > 0 ? 'accent' : techTomorrowTickets.length > 0 ? 'info' : 'neutral'}>
                          {agendaText}
                        </StatusBadge>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <button type="button" onClick={(e) => { e.stopPropagation(); onSelectTechAgenda(item.tecnico); }} className="px-2.5 py-1 bg-white hover:bg-teal-700 hover:text-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition inline-flex items-center gap-1">
                          <span>Ver Agenda</span>
                          <ExternalLink className="w-3 h-3" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {showSection && viewMode === 'GRID' && (
        <ControlInicioGridCards rows={filteredRows} onSelectTechAgenda={onSelectTechAgenda} />
      )}
    </section>
  );
};
