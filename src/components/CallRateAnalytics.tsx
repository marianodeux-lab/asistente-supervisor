import React, { useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Calendar,
  CheckCircle2,
  PhoneCall,
  Wrench,
} from 'lucide-react';
import { KpiStatCard } from './ui/KpiStatCard';
import { StatusBadge } from './ui/StatusBadge';
import { CallRatePlantaAndFabSection } from '../features/call-rate/CallRatePlantaAndFabSection';
import { CargaOperativaChartCard } from '../features/call-rate/CargaOperativaChartCard';
import { computeMonthlyCallRateAnalytics } from '../features/call-rate/callRateEngine';
import { useCallRateLiveDatasets } from '../features/call-rate/useCallRateLiveDatasets';
import { CallRateState } from '../types';

interface CallRateAnalyticsProps {
  data?: CallRateState;
}

export const CallRateAnalytics: React.FC<CallRateAnalyticsProps> = () => {
  const { isLoading, monthlyCatalog, suspendidosRows, telcaRows, slaRows } =
    useCallRateLiveDatasets();
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');

  const analytics = useMemo(
    () =>
      computeMonthlyCallRateAnalytics({
        selectedMonth,
        monthlyCatalog,
        suspendidosRows,
        telcaRows,
        slaRows,
      }),
    [selectedMonth, monthlyCatalog, suspendidosRows, telcaRows, slaRows]
  );

  const crTone =
    analytics.kpis.callRatePromedio <= 0.35
      ? 'success'
      : analytics.kpis.callRatePromedio <= 0.5
      ? 'warning'
      : 'critical';

  return (
    <div className="space-y-5">
      {/* Barra General de Período / Selector Mensual */}
      <div className="bg-white border border-slate-200 rounded-xl px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-2.5 min-w-0">
          <div className="p-2 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 shrink-0">
            <Activity className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm font-semibold text-slate-900">
                Call Rate, Fabricantes & Carga Operativa
              </h2>
              <StatusBadge tone="accent" dot>
                {analytics.periodLabel}
              </StatusBadge>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Alcance supervisado Patagonia & Suroeste (IN BAR, IN CIP, IN NQN) • {analytics.baseSourceLabel}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <label
            htmlFor="call-rate-month-select"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700"
          >
            <Calendar className="w-3.5 h-3.5 text-teal-700" />
            <span>Mes de análisis:</span>
          </label>
          <select
            id="call-rate-month-select"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 tabular-nums"
          >
            <option value="ALL">Todos (Promedio mensual)</option>
            {analytics.availableMonths.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 flex items-center justify-center gap-3 text-xs text-slate-600">
          <div className="w-5 h-5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
          <span>Calculando indicadores mensuales de Call Rate y Carga Operativa...</span>
        </div>
      ) : (
        <>
          {/* 4 KPIs Superiores */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiStatCard
              label="Base Total Instalada"
              value={analytics.kpis.totalBase.toLocaleString('es-AR')}
              tone="neutral"
              icon={<Building2 className="w-4 h-4" />}
              helper={`${analytics.kpis.baseAtm} ATM • ${analytics.kpis.baseCtd} CTD${
                analytics.kpis.baseCrp > 0 ? ` • ${analytics.kpis.baseCrp} CRP` : ''
              }`}
            />

            <KpiStatCard
              label={selectedMonth === 'ALL' ? 'Service Calls (Acumulado)' : 'Service Calls del Mes'}
              value={analytics.kpis.serviceCalls.toLocaleString('es-AR')}
              tone="accent"
              icon={<Wrench className="w-4 h-4" />}
              helper={
                selectedMonth === 'ALL'
                  ? `Promedio: ${analytics.kpis.avgMonthlySc.toLocaleString('es-AR')} correctivos / mes`
                  : 'Reclamos correctivos reales en campo'
              }
            />

            <KpiStatCard
              label="Asistencias TELCA"
              value={analytics.kpis.telcaCount.toLocaleString('es-AR')}
              tone="info"
              icon={<PhoneCall className="w-4 h-4" />}
              helper="Soporte remoto / telefónico Cash Today"
            />

            <KpiStatCard
              label="Call Rate Promedio"
              value={analytics.kpis.callRatePromedio.toFixed(3)}
              tone={crTone}
              icon={<CheckCircle2 className="w-4 h-4" />}
              badge={
                analytics.kpis.slaGlobalPct !== null ? (
                  <StatusBadge tone={analytics.kpis.slaGlobalPct >= 90 ? 'success' : 'warning'}>
                    SLA TS {analytics.kpis.slaGlobalPct}%
                  </StatusBadge>
                ) : undefined
              }
              helper="Fallas correctivas / equipo / mes"
            />
          </div>

          {/* Tabla por Planta Cabecera + Gráfico por Fabricante */}
          <CallRatePlantaAndFabSection
            selectedMonth={selectedMonth}
            activeMonthsCount={analytics.activeMonthsCount}
            periodLabel={analytics.periodLabel}
            baseSourceLabel={analytics.baseSourceLabel}
            resumenPorPlanta={analytics.resumenPorPlanta}
            porFabricante={analytics.porFabricante}
            monthlyCatalog={monthlyCatalog}
            lunoLookup={analytics.lunoLookup}
            suspendidosRows={suspendidosRows}
            telcaRows={telcaRows}
            slaRows={slaRows}
          />

          {/* Nuevo Gráfico de Carga Operativa con 5 Segmentadores Interdependientes */}
          <CargaOperativaChartCard
            selectedMonth={selectedMonth}
            periodLabel={analytics.periodLabel}
            activeEquipos={analytics.activeEquipos}
            lunoLookup={analytics.lunoLookup}
            suspendidosRows={suspendidosRows}
          />
        </>
      )}
    </div>
  );
};
