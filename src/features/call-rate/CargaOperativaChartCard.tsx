import React, { useEffect, useMemo, useState } from 'react';
import { BarChart3, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { AnalisisRow } from '../../types';
import { CompactBaseEquipoRow } from '../report-repository/baseInstaladaMonthParser';
import {
  CargaGroupByKey,
  CargaOperativaFilters,
  computeCargaOperativaAnalytics,
  INITIAL_CARGA_FILTERS,
  sanitizeInterdependentFilters,
} from './cargaOperativaEngine';

interface CargaOperativaChartCardProps {
  selectedMonth: string;
  periodLabel: string;
  activeEquipos: CompactBaseEquipoRow[];
  lunoLookup: Map<string, CompactBaseEquipoRow>;
  suspendidosRows: AnalisisRow[];
}

const GROUP_BY_TABS: Array<{ key: CargaGroupByKey; label: string }> = [
  { key: 'tecnicoZona', label: 'Por Técnico' },
  { key: 'zonaLocal', label: 'Por Zona Local' },
  { key: 'modeloEquipo', label: 'Por Modelo' },
  { key: 'marca', label: 'Por Marca' },
];

export const CargaOperativaChartCard: React.FC<CargaOperativaChartCardProps> = ({
  selectedMonth,
  periodLabel,
  activeEquipos,
  lunoLookup,
  suspendidosRows,
}) => {
  const [filters, setFilters] = useState<CargaOperativaFilters>(INITIAL_CARGA_FILTERS);
  const [groupBy, setGroupBy] = useState<CargaGroupByKey>('tecnicoZona');

  const computed = useMemo(
    () => computeCargaOperativaAnalytics({ selectedMonth, filters, groupBy, activeEquipos, lunoLookup, suspendidosRows }),
    [selectedMonth, filters, groupBy, activeEquipos, lunoLookup, suspendidosRows]
  );

  useEffect(() => {
    const sanitized = sanitizeInterdependentFilters(computed.options, filters);
    if (sanitized !== filters) setFilters(sanitized);
  }, [computed.options, filters]);

  const activeFiltersCount = useMemo(
    () => Object.values(filters).filter((v) => v !== 'ALL').length,
    [filters]
  );

  const slicerDefs: Array<{ key: keyof CargaOperativaFilters; label: string; allLabel: string; options: string[] }> = [
    { key: 'negocio', label: 'Negocio', allLabel: 'Todos los negocios', options: computed.options.negocio },
    { key: 'zonaLocal', label: 'Zona Local', allLabel: 'Todas las zonas', options: computed.options.zonaLocal },
    { key: 'tecnicoZona', label: 'Técnico Zona', allLabel: 'Todos los técnicos', options: computed.options.tecnicoZona },
    { key: 'modeloEquipo', label: 'Modelo Equipo', allLabel: 'Todos los modelos', options: computed.options.modeloEquipo },
    { key: 'marca', label: 'Marca', allLabel: 'Todas las marcas', options: computed.options.marca },
  ];

  return (
    <SurfaceCard
      title="Carga Operativa de Campo"
      subtitle={`Intervenciones presenciales (Correctivos, Preventivos MP y Relevamientos/Internos) • ${periodLabel}`}
      icon={<BarChart3 className="w-4 h-4 text-teal-700" />}
      actions={
        <div className="flex items-center gap-1.5 flex-wrap">
          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5">
            {GROUP_BY_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setGroupBy(tab.key)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors ${
                  groupBy === tab.key
                    ? 'bg-white text-teal-800 shadow-2xs border border-slate-200/80'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {activeFiltersCount > 0 && (
            <button
              type="button"
              onClick={() => setFilters(INITIAL_CARGA_FILTERS)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors tabular-nums"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Limpiar ({activeFiltersCount})</span>
            </button>
          )}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 uppercase tracking-wide">
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-700" />
              Segmentadores Interdependientes
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {computed.totals.parqueEquipos.toLocaleString('es-AR')} equipos en segmento •{' '}
              {computed.totals.horasSitio.toLocaleString('es-AR')} hs en sitio
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {slicerDefs.map((s) => (
              <label key={s.key} className="flex flex-col gap-1 min-w-0">
                <span className="text-[11px] font-medium text-slate-600 flex items-center justify-between">
                  <span>{s.label}</span>
                  <span className="text-[10px] text-slate-500 tabular-nums">({s.options.length})</span>
                </span>
                <select
                  value={filters[s.key]}
                  onChange={(e) => setFilters((prev) => ({ ...prev, [s.key]: e.target.value }))}
                  className={`w-full px-2.5 py-1.5 text-xs rounded-lg border bg-white text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 ${
                    filters[s.key] !== 'ALL' ? 'border-teal-600 font-semibold bg-teal-50/30' : 'border-slate-300'
                  }`}
                >
                  <option value="ALL">{s.allLabel}</option>
                  {s.options.map((opt) => (
                    <option key={opt} value={opt}>{opt}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-[11px] text-slate-600 block">Total Intervenciones</span>
            <span className="text-lg font-bold text-slate-900">{computed.totals.totalIntervenciones.toLocaleString('es-AR')}</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-[11px] text-slate-600 block">Correctivos (Service Call)</span>
            <span className="text-lg font-bold text-rose-700">{computed.totals.correctivos.toLocaleString('es-AR')}</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-[11px] text-slate-600 block">Preventivos (MP)</span>
            <span className="text-lg font-bold text-emerald-700">{computed.totals.preventivos.toLocaleString('es-AR')}</span>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
            <span className="text-[11px] text-slate-600 block">Relevamientos / Internos</span>
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-lg font-bold text-slate-700">{computed.totals.otrosOperativos.toLocaleString('es-AR')}</span>
              <StatusBadge tone="neutral">{computed.totals.horasSitio} hs</StatusBadge>
            </div>
          </div>
        </div>

        {computed.bars.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
            No se registran intervenciones ni equipos para la combinación de filtros seleccionada.
          </div>
        ) : (
          <div className="h-84 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={computed.bars} margin={{ top: 10, right: 16, left: -6, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="shortLabel"
                  stroke="#475569"
                  angle={-25}
                  textAnchor="end"
                  interval={0}
                  height={68}
                  tickMargin={12}
                  tick={{ fontSize: 11, fill: '#334155', dy: 6 }}
                  tickLine={false}
                />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: '8px', color: '#0f172a', fontSize: '12px' }}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload;
                    return row ? `${row.label} • Parque: ${row.parqueEquipos} eq. • Sitio: ${row.horasSitio} hs` : '';
                  }}
                />
                <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: '11px', paddingBottom: '10px' }} />
                <Bar dataKey="correctivos" name="Correctivos (SC)" stackId="carga" fill="#e11d48" fillOpacity={0.62} />
                <Bar dataKey="preventivos" name="Preventivos (MP)" stackId="carga" fill="#059669" fillOpacity={0.65} />
                <Bar dataKey="otrosOperativos" name="Relevamientos / Internos" stackId="carga" fill="#94a3b8" fillOpacity={0.55} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </SurfaceCard>
  );
};
