import React from 'react';
import { Building2, Cpu } from 'lucide-react';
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
import { SurfaceCard } from '../../components/ui/SurfaceCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { FabricanteCallRate, PlantaCallRate } from '../../types';

interface CallRatePlantaAndFabSectionProps {
  periodLabel: string;
  baseSourceLabel: string;
  resumenPorPlanta: PlantaCallRate[];
  porFabricante: FabricanteCallRate[];
}

function getSlaTone(pct: number): 'success' | 'warning' | 'critical' {
  if (pct >= 90) return 'success';
  if (pct >= 85) return 'warning';
  return 'critical';
}

function getCallRateTone(cr: number): 'success' | 'warning' | 'critical' {
  if (cr <= 0.35) return 'success';
  if (cr <= 0.5) return 'warning';
  return 'critical';
}

export const CallRatePlantaAndFabSection: React.FC<CallRatePlantaAndFabSectionProps> = ({
  periodLabel,
  baseSourceLabel,
  resumenPorPlanta,
  porFabricante,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Tabla: Desglose por Planta Cabecera */}
      <SurfaceCard
        title="Desglose por Planta Cabecera"
        subtitle={`${periodLabel} • ${baseSourceLabel}`}
        icon={<Building2 className="w-4 h-4 text-teal-700" />}
        actions={<StatusBadge tone="neutral">Base vs Call Rate</StatusBadge>}
        padding="none"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px] font-semibold">
                <th className="py-2.5 px-4">Planta / Cabecera</th>
                <th className="py-2.5 px-3 text-right">Base (ATM / CTD)</th>
                <th className="py-2.5 px-2.5 text-right">SC</th>
                <th className="py-2.5 px-2.5 text-right">TELCA</th>
                <th className="py-2.5 px-3 text-right">Call Rate</th>
                <th className="py-2.5 px-4 text-right">SLA TS %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/80 tabular-nums">
              {resumenPorPlanta.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    Sin registros para el período seleccionado.
                  </td>
                </tr>
              ) : (
                resumenPorPlanta.map((p) => (
                  <tr key={p.planta} className="hover:bg-slate-50/90 transition-colors">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">{p.planta}</td>
                    <td className="py-2.5 px-3 text-right text-slate-700">
                      <span className="font-semibold text-slate-900">{p.totalBase.toLocaleString('es-AR')}</span>{' '}
                      <span className="text-[11px] text-slate-500">
                        ({p.baseAtm} / {p.baseCtd})
                      </span>
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-semibold text-slate-800">
                      {p.serviceCalls.toLocaleString('es-AR')}
                    </td>
                    <td className="py-2.5 px-2.5 text-right text-slate-600">
                      {p.telca.toLocaleString('es-AR')}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <StatusBadge tone={getCallRateTone(p.callRate)}>
                        {p.callRate.toFixed(3)}
                      </StatusBadge>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <StatusBadge tone={getSlaTone(p.slaCumplimiento)}>
                        {p.slaCumplimiento.toFixed(1)}%
                      </StatusBadge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SurfaceCard>

      {/* Gráfico + Tarjetas: Call Rate y Fallas por Fabricante */}
      <SurfaceCard
        title="Call Rate y Fallas por Fabricante"
        subtitle={`Comparativa técnica • ${periodLabel}`}
        icon={<Cpu className="w-4 h-4 text-teal-700" />}
        actions={<StatusBadge tone="accent">Fallas / Equipo / Mes</StatusBadge>}
      >
        <div className="space-y-4">
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={porFabricante}
                margin={{ top: 8, right: 12, left: -8, bottom: 22 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="fabricante"
                  stroke="#475569"
                  fontSize={11}
                  angle={-15}
                  textAnchor="end"
                  tickLine={false}
                />
                <YAxis stroke="#64748b" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#ffffff',
                    borderColor: '#cbd5e1',
                    borderRadius: '8px',
                    color: '#0f172a',
                    fontSize: '12px',
                    boxShadow: '0 4px 12px rgba(15, 23, 42, 0.08)',
                  }}
                  formatter={(value: any, name: any) => [
                    Number(value).toLocaleString('es-AR'),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '8px' }} />
                <Bar dataKey="base" name="Base Instalada" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="fallas" name="Service Calls" fill="#0d9488" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
            {porFabricante.map((f) => (
              <div
                key={f.fabricante}
                className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 text-xs tabular-nums"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold text-slate-900 truncate">{f.fabricante}</span>
                  <span className="text-[11px] text-slate-500">{f.base} eq.</span>
                </div>
                <span className="text-[11px] text-slate-500 block truncate">{f.tipo}</span>
                <div className="flex items-center justify-between mt-1.5 pt-1.5 border-t border-slate-200/80 text-[11px]">
                  <span className="text-slate-600">SC: {f.fallas}</span>
                  <span className="font-semibold text-teal-700">CR {f.callRate.toFixed(3)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </SurfaceCard>
    </div>
  );
};
