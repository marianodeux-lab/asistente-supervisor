import React from 'react';
import { Activity, Clock, TrendingUp, Truck, User } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RendimientoResumenResult, RendimientoTecnicoRow } from './cargaRendimientoEngine';

interface CargaHorasTrabajoChartProps {
  kpis: RendimientoResumenResult['kpis'];
  rows: RendimientoTecnicoRow[];
  scopeLabel: string;
}

export const CargaHorasTrabajoChart: React.FC<CargaHorasTrabajoChartProps> = ({
  kpis,
  rows,
  scopeLabel,
}) => {
  return (
    <div className="space-y-5 tabular-nums">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Total KM Recorridos</span>
            <Truck className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{kpis.totalKmRecorridos.toLocaleString('es-AR')} km</p>
          <span className="text-[11px] text-slate-500">{scopeLabel}</span>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Horas de Labor en Sitio</span>
            <Clock className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="text-2xl font-bold text-emerald-800 mt-1">{kpis.horasLaborTotales.toLocaleString('es-AR')} hs</p>
          <span className="text-[11px] text-slate-500">{kpis.totalVisitas.toLocaleString('es-AR')} asistencias registradas</span>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Horas de Traslado / Viaje</span>
            <Activity className="w-4 h-4 text-sky-700" />
          </div>
          <p className="text-2xl font-bold text-sky-800 mt-1">
            {kpis.horasViajeTotales.toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(kpis.horasViajeTotales) ? 0 : 1, maximumFractionDigits: 1 })} hs
          </p>
          <span className="text-[11px] text-slate-500">Coeficiente distancia (km × 0,0118)</span>
        </div>

        <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">Promedio Diario</span>
            <TrendingUp className="w-4 h-4 text-teal-700" />
          </div>
          <p className="text-2xl font-bold text-slate-900 mt-1">{kpis.promedioAsistenciasPorTecnicoDia} visitas</p>
          <span className="text-[11px] text-slate-500">Por técnico / jornada activa</span>
        </div>
      </div>

      {/* Gráfico con etiquetas XAxis desplazadas hacia abajo (sin superponerse a los datos) */}
      <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">Horas de Trabajo (Labor vs Traslado)</h3>
          </div>
          <span className="text-xs text-slate-500 font-medium">Alcance: {scopeLabel}</span>
        </div>

        <div className="h-80 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows.slice(0, 14)} margin={{ top: 8, right: 14, left: -8, bottom: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="shortName"
                stroke="#64748b"
                interval={0}
                angle={-28}
                textAnchor="end"
                height={76}
                tickMargin={14}
                tickLine={false}
                tick={{ fontSize: 11, fill: '#334155', dy: 6 }}
              />
              <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#ffffff', borderColor: '#cbd5e1', borderRadius: '8px', color: '#0f172a', fontSize: '12px' }}
                labelFormatter={(_, payload) => payload?.[0]?.payload?.tecnico || ''}
              />
              <Legend verticalAlign="top" align="right" wrapperStyle={{ fontSize: '11px', paddingBottom: '12px' }} />
              <Bar dataKey="horasLabor" name="Horas en Cliente (Labor)" fill="#0d9488" stackId="a" />
              <Bar dataKey="horasViaje" name="Horas en Ruta (Viaje)" fill="#0284c7" stackId="a" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
