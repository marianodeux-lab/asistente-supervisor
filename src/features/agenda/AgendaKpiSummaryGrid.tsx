import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Flame, Smartphone, UserCheck } from 'lucide-react';

export interface AgendaReconciledStats {
  total: number;
  asignadosTotal: number;
  asignadosHoy: number;
  movilSCount: number;
  scSinAsignar: number;
  aiecSinAsignar: number;
  pendientesAsignadosCot: number;
  slaCritico: number;
  slaWarning: number;
  slaOk: number;
  sinSlaCount: number;
  mpDeficiente: number;
  supervisedTechCount: number;
}

interface AgendaKpiSummaryGridProps {
  stats: AgendaReconciledStats;
  todayStr: string;
  specialFilter: string;
  slaFilter: 'ALL' | 'CRITICAL' | 'WARNING' | 'OK';
  dateFilter: 'HOY' | 'MANANA' | 'HOY_Y_MANANA' | 'TODOS';
  onSelectTotal: () => void; onSelectAsignados: () => void; onSelectAsignadosHoy: () => void;
  onSelectMovilS: () => void; onSelectPendientesAsignados: () => void; onSelectScSinAsignar: () => void;
  onSelectAiec: () => void; onSelectSlaBucket: (bucket: 'CRITICAL' | 'WARNING' | 'OK') => void; onSelectMpDeficiente: () => void;
}

export const AgendaKpiSummaryGrid: React.FC<AgendaKpiSummaryGridProps> = ({
  stats, todayStr, specialFilter, slaFilter, dateFilter,
  onSelectTotal, onSelectAsignados, onSelectAsignadosHoy, onSelectMovilS,
  onSelectPendientesAsignados, onSelectScSinAsignar, onSelectAiec, onSelectSlaBucket, onSelectMpDeficiente,
}) => {
  const isTotalActive = specialFilter === 'ALL' && slaFilter === 'ALL' && dateFilter === 'TODOS';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 tabular-nums">
      {/* CARD 1: TOTAL EN AGENDA SUPERVISADA */}
      <div
        role="button"
        tabIndex={0}
        onClick={onSelectTotal}
        onKeyDown={(e) => e.key === 'Enter' && onSelectTotal()}
        className={`p-4 rounded-xl text-left border transition-colors cursor-pointer ${
          isTotalActive
            ? 'bg-white border-teal-600 ring-2 ring-teal-600/15'
            : 'bg-slate-50 border-slate-300 hover:border-slate-400'
        }`}
        title="Total unificado exclusivamente de técnicos y zonas bajo tu supervisión (Patagonia + Suroeste Sur)"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Total en Agenda</span>
          <Clock className="w-4 h-4 text-teal-700" />
        </div>
        <div className="flex items-baseline gap-2 mt-1">
          <p className="text-2xl font-bold text-slate-900">{stats.total}</p>
          <span className="text-[11px] text-teal-800 font-semibold bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
            {stats.asignadosTotal} coordinados
          </span>
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-200 text-[11px] space-y-1">
          <div
            onClick={(e) => { e.stopPropagation(); onSelectScSinAsignar(); }}
            className={`flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer border ${
              specialFilter === 'SC_SIN_ASIGNAR'
                ? 'bg-rose-100 text-rose-900 font-bold border-rose-300'
                : 'bg-rose-50/80 text-rose-800 hover:bg-rose-100/70 border-rose-200'
            }`}
            title="Pedidos Service Call / MP sin técnico asignado en tus zonas supervisadas"
          >
            <span>SC/MP Sin Asignar:</span>
            <strong className="font-mono font-bold">{stats.scSinAsignar}</strong>
          </div>

          <div
            onClick={(e) => { e.stopPropagation(); onSelectPendientesAsignados(); }}
            className={`flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer border ${
              specialFilter === 'SC_PENDIENTES_ASIGNADOS'
                ? 'bg-emerald-100 text-emerald-900 font-bold border-emerald-300'
                : 'bg-emerald-50/80 text-emerald-800 hover:bg-emerald-100/70 border-emerald-200'
            }`}
            title="Pedidos de reportes Pendientes que ya tienen técnico supervisado asignado"
          >
            <span>Pend. ya Asignados:</span>
            <strong className="font-mono font-bold">{stats.pendientesAsignadosCot}</strong>
          </div>

          {stats.aiecSinAsignar > 0 && (
            <div
              onClick={(e) => { e.stopPropagation(); onSelectAiec(); }}
              className="flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer bg-slate-100 hover:bg-slate-200/80 text-slate-700 border border-slate-200"
              title="Adicionales AIEC sin asignar en tus zonas (no computan para SLA)"
            >
              <span>AIEC Sin Asignar:</span>
              <strong className="font-mono font-bold">{stats.aiecSinAsignar}</strong>
            </div>
          )}
        </div>
      </div>

      {/* CARD 2: COORDINADOS EN MIS TÉCNICOS (CONCILIA CON CONTROL DE INICIO) */}
      <div
        role="button"
        tabIndex={0}
        onClick={onSelectAsignados}
        onKeyDown={(e) => e.key === 'Enter' && onSelectAsignados()}
        className={`p-4 rounded-xl text-left border transition-colors cursor-pointer ${
          specialFilter === 'ASIGNADO_COT'
            ? 'bg-white border-teal-600 ring-2 ring-teal-600/15'
            : 'bg-slate-50 border-slate-300 hover:border-slate-400'
        }`}
        title="Pedidos asignados estrictamente por Tec Asignado a tus técnicos supervisados"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Asignados Equipo</span>
          <UserCheck className="w-4 h-4 text-teal-700" />
        </div>
        <div className="flex items-baseline gap-2 mt-1">
          <p className="text-2xl font-bold text-slate-900">{stats.asignadosTotal}</p>
          <span className="text-[11px] text-slate-600 font-medium">{stats.supervisedTechCount} técnicos a cargo</span>
        </div>

        <div className="mt-2.5 pt-2 border-t border-slate-200 text-[11px] space-y-1 text-slate-700">
          <div
            onClick={(e) => { e.stopPropagation(); onSelectAsignadosHoy(); }}
            className={`flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer border ${
              dateFilter === 'HOY' && specialFilter === 'ASIGNADO_COT'
                ? 'bg-teal-100 text-teal-900 font-bold border-teal-300'
                : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
            title={`Pedidos coordinados para hoy (${todayStr}) en tus ${stats.supervisedTechCount} técnicos (coincide con Control de Inicio)`}
          >
            <span>Coordinados Hoy:</span>
            <strong className="font-mono font-bold text-teal-800">{stats.asignadosHoy}</strong>
          </div>
          <div
            onClick={(e) => { e.stopPropagation(); onSelectMovilS(); }}
            className={`flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer border ${
              specialFilter === 'MOVIL_S'
                ? 'bg-teal-100 text-teal-900 font-bold border-teal-300'
                : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
          >
            <span className="flex items-center gap-1">
              <Smartphone className="w-3 h-3 text-teal-700" /> Móvil (M = S):
            </span>
            <strong className="font-mono font-bold text-slate-800">{stats.movilSCount}</strong>
          </div>
        </div>
      </div>

      {/* CARD 3: SLA VENCIDO (CRÍTICO) */}
      <button
        type="button"
        onClick={() => onSelectSlaBucket('CRITICAL')}
        className={`p-4 rounded-xl text-left border transition-colors cursor-pointer ${
          slaFilter === 'CRITICAL'
            ? 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/15'
            : 'bg-slate-50 border-slate-300 hover:border-rose-300'
        }`}
        title="Pedidos cuyo vencimiento SLA ya expiró (Detalle Falla BNA, Fecha Tope MTM o Fecha Vto)"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-rose-800 uppercase tracking-wider">SLA Vencido</span>
          <Flame className="w-4 h-4 text-rose-700" />
        </div>
        <p className="text-2xl font-bold text-rose-800 mt-1">{stats.slaCritico}</p>
        <span className="text-[11px] text-slate-600 block mt-1.5">Vencimiento expirado (excluye Sin SLA)</span>
      </button>

      {/* CARD 4: MP DEFICIENTE (<=30D) */}
      <button
        type="button"
        onClick={onSelectMpDeficiente}
        className={`p-4 rounded-xl text-left border transition-colors cursor-pointer ${
          specialFilter === 'MP_DEFICIENTE'
            ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/15'
            : 'bg-slate-50 border-slate-300 hover:border-amber-300'
        }`}
        title="Service Call registrado dentro de los 30 días corridos posteriores al último MTM del equipo"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-amber-800 uppercase tracking-wider">MP Deficiente</span>
          <AlertTriangle className="w-4 h-4 text-amber-700" />
        </div>
        <p className="text-2xl font-bold text-amber-800 mt-1">{stats.mpDeficiente}</p>
        <span className="text-[11px] text-slate-600 block mt-1.5">SC &le; 30 días corridos post-MTM</span>
      </button>

      {/* CARD 5: EN TÉRMINO + POR VENCER (<=4H) Y SIN SLA */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelectSlaBucket('OK')}
        onKeyDown={(e) => e.key === 'Enter' && onSelectSlaBucket('OK')}
        className={`p-4 rounded-xl text-left border transition-colors cursor-pointer ${
          slaFilter === 'OK'
            ? 'bg-emerald-50 border-emerald-600 ring-2 ring-emerald-600/15'
            : 'bg-slate-50 border-slate-300 hover:border-emerald-300'
        }`}
        title="Pedidos con SLA vigente y más de 4 horas de margen operativo"
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-emerald-800 uppercase tracking-wider">En Término (&gt; 4 hs)</span>
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
        </div>
        <p className="text-2xl font-bold text-emerald-800 mt-1">{stats.slaOk}</p>

        <div className="mt-2.5 pt-2 border-t border-slate-200 text-[11px] space-y-1">
          <div
            onClick={(e) => { e.stopPropagation(); onSelectSlaBucket('WARNING'); }}
            className={`flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer border ${
              slaFilter === 'WARNING'
                ? 'bg-amber-100 text-amber-900 font-bold border-amber-300'
                : 'bg-amber-50/80 text-amber-800 hover:bg-amber-100/70 border-amber-200'
            }`}
            title="Anticipación operativa: pedidos que vencen en 4 horas o menos para advertir al técnico"
          >
            <span>Por Vencer (&le; 4 hs):</span>
            <strong className="font-mono font-bold">{stats.slaWarning}</strong>
          </div>
          <div
            onClick={(e) => { e.stopPropagation(); onSelectAiec(); }}
            className={`flex items-center justify-between px-1.5 py-0.5 rounded cursor-pointer border ${
              specialFilter === 'AIEC'
                ? 'bg-sky-100 text-sky-900 font-bold border-sky-300'
                : 'bg-white text-slate-600 hover:bg-slate-100 border-slate-200'
            }`}
          >
            <span>Sin SLA (AIEC / Relev.):</span>
            <strong className="font-mono font-bold text-slate-800">{stats.sinSlaCount}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};
