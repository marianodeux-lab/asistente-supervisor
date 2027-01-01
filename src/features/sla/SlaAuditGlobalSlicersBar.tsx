import React from 'react';
import { Calendar, CheckCircle2, Filter, MapPin, RotateCcw, UserCheck } from 'lucide-react';
import { SlaClosureFilterMode } from '../../core/reportRules';
import { SlaAuditGlobalSlicers } from './slaAuditSlicerEngine';

interface SlaAuditGlobalSlicersBarProps {
  slicers: SlaAuditGlobalSlicers;
  options: {
    months: Array<{ value: string; label: string }>;
    weeks: Array<{ value: string; label: string }>;
    zonasLocales: string[];
    tecnicosZona: string[];
  };
  hasAnyActiveFilter: boolean;
  onChange: (next: SlaAuditGlobalSlicers) => void;
  onResetAll: () => void;
}

export const SlaAuditGlobalSlicersBar: React.FC<SlaAuditGlobalSlicersBarProps> = ({
  slicers,
  options,
  hasAnyActiveFilter,
  onChange,
  onResetAll,
}) => {
  const handleMesChange = (nextMes: string) => {
    onChange({
      ...slicers,
      mes: nextMes,
      semana: 'ALL',
    });
  };

  const handleZonaChange = (nextZona: string) => {
    onChange({
      ...slicers,
      zonaLocal: nextZona,
      tecnicoZona: 'ALL',
    });
  };

  const handleClosureMode = (mode: SlaClosureFilterMode) => {
    onChange({
      ...slicers,
      closureMode: mode,
    });
  };

  return (
    <div className="bg-white border border-slate-300 rounded-2xl p-4 shadow-xs space-y-3 tabular-nums">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-2.5 border-b border-slate-200">
        <div className="flex items-center gap-2 flex-wrap">
          <Filter className="w-4 h-4 text-teal-700" />
          <span className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Segmentadores Globales • Recálculo KPIs SLA &amp; Causalidades
          </span>
          <span className="text-[11px] text-slate-500">
            (Excluye TELCA* • Sólo nómina supervisada)
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Modo de Cierre: Todos SLA (CEF+CEFIC+COMPL) vs Sólo COMPL */}
          <div
            role="group"
            aria-label="Modo de código de cierre SLA"
            className="inline-flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-300"
          >
            <button
              type="button"
              onClick={() => handleClosureMode('TODOS_SLA')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition flex items-center gap-1.5 ${
                slicers.closureMode === 'TODOS_SLA'
                  ? 'bg-white text-teal-800 border border-teal-300 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
              <span>Todos SLA (CEF + CEFIC + COMPL)</span>
            </button>
            <button
              type="button"
              onClick={() => handleClosureMode('SOLO_COMPL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition ${
                slicers.closureMode === 'SOLO_COMPL'
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Sólo COMPL (Sin Facturables)
            </button>
          </div>

          {hasAnyActiveFilter && (
            <button
              type="button"
              onClick={onResetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 transition"
            >
              <RotateCcw className="w-3.5 h-3.5 text-teal-700" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>
      </div>

      {/* 4 Segmentadores Interdependientes: Mes, Semana, Zona Local, Técnico Zona */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-teal-700" />
            <span>Mes</span>
          </label>
          <select
            value={slicers.mes}
            onChange={(e) => handleMesChange(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-teal-600"
          >
            <option value="ALL">Todos los meses ({options.months.length})</option>
            {options.months.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center gap-1">
            <Calendar className="w-3 h-3 text-teal-700" />
            <span>Semana {slicers.mes !== 'ALL' ? '(del mes)' : ''}</span>
          </label>
          <select
            value={slicers.semana}
            onChange={(e) => onChange({ ...slicers, semana: e.target.value })}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-teal-600"
          >
            <option value="ALL">Todas las semanas ({options.weeks.length})</option>
            {options.weeks.map((w) => (
              <option key={w.value} value={w.value}>
                {w.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center gap-1">
            <MapPin className="w-3 h-3 text-teal-700" />
            <span>Zona Local</span>
          </label>
          <select
            value={slicers.zonaLocal}
            onChange={(e) => handleZonaChange(e.target.value)}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-teal-600"
          >
            <option value="ALL">Todas las zonas ({options.zonasLocales.length})</option>
            {options.zonasLocales.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-600 mb-1 flex items-center gap-1">
            <UserCheck className="w-3 h-3 text-teal-700" />
            <span>Técnico Zona ({options.tecnicosZona.length})</span>
          </label>
          <select
            value={slicers.tecnicoZona}
            onChange={(e) => onChange({ ...slicers, tecnicoZona: e.target.value })}
            className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-teal-600"
          >
            <option value="ALL">Todos los técnicos</option>
            {options.tecnicosZona.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
