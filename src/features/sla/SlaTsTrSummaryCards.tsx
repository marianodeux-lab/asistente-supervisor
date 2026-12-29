import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, Clock, ShieldAlert } from 'lucide-react';
import {
  combineSlaSummaries,
  formatSlaPct,
  SlaTsTrMetricSummary,
} from './slaMetricsEngine';
import {
  LIVE_SLA_UPDATED_EVENT,
  loadLiveSlaBundle,
  RegionalSlaOfficialBundle,
} from './liveSlaStore';

interface SlaTsTrSummaryCardsProps {
  etlBundle?: {
    patagonia?: SlaTsTrMetricSummary;
    suroeste?: SlaTsTrMetricSummary;
    consolidado?: SlaTsTrMetricSummary;
    fechaCorte?: string;
  };
  filteredSummary?: SlaTsTrMetricSummary | null;
  filteredLabel?: string;
  defaultScope?: 'PATAGONIA' | 'SUROESTE' | 'CONSOLIDADO';
}

export const SlaTsTrSummaryCards: React.FC<SlaTsTrSummaryCardsProps> = ({
  etlBundle,
  filteredSummary,
  filteredLabel,
  defaultScope = 'PATAGONIA',
}) => {
  const [liveBundle, setLiveBundle] = useState<RegionalSlaOfficialBundle | null>(() =>
    loadLiveSlaBundle()
  );
  const [scope, setScope] = useState<'PATAGONIA' | 'SUROESTE' | 'CONSOLIDADO'>(defaultScope);

  useEffect(() => {
    const onUpdate = () => setLiveBundle(loadLiveSlaBundle());
    window.addEventListener(LIVE_SLA_UPDATED_EVENT, onUpdate);
    return () => window.removeEventListener(LIVE_SLA_UPDATED_EVENT, onUpdate);
  }, []);

  const patagonia = liveBundle?.patagonia || etlBundle?.patagonia;
  const suroeste = liveBundle?.suroeste || etlBundle?.suroeste;
  const consolidado =
    combineSlaSummaries(patagonia, suroeste) ||
    liveBundle?.consolidado ||
    etlBundle?.consolidado;

  const activeOfficial =
    scope === 'PATAGONIA'
      ? patagonia
      : scope === 'SUROESTE'
      ? suroeste
      : consolidado;

  const active = filteredSummary || activeOfficial;
  if (!active) return null;

  const isFiltered = Boolean(filteredSummary);
  const tsTone = active.pctTs >= 90 ? 'emerald' : 'amber';
  const trTone = active.pctTr >= 85 ? 'emerald' : 'amber';

  return (
    <div className="bg-slate-50 border border-slate-300 rounded-2xl p-4 space-y-3 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Cumplimiento Oficial SLA • TS (Solución) y TR (Respuesta)
          </span>
          {isFiltered ? (
            <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-teal-50 text-teal-800 border border-teal-200">
              Filtro activo: {filteredLabel || 'Selección actual'}
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
              {liveBundle ? `Repositorio en Vivo (${liveBundle.updatedAt})` : `Planilla Oficial (${etlBundle?.fechaCorte || 'Corte vigente'})`}
            </span>
          )}
        </div>

        {!isFiltered && (
          <div className="inline-flex items-center gap-1 bg-slate-200/80 p-1 rounded-xl border border-slate-300 self-start sm:self-auto">
            {patagonia && (
              <button
                type="button"
                onClick={() => setScope('PATAGONIA')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition tabular-nums ${
                  scope === 'PATAGONIA'
                    ? 'bg-white text-teal-800 border border-teal-300 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Patagonia ({formatSlaPct(patagonia.pctTs)})
              </button>
            )}
            {suroeste && suroeste.total > 0 && (
              <button
                type="button"
                onClick={() => setScope('SUROESTE')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition tabular-nums ${
                  scope === 'SUROESTE'
                    ? 'bg-white text-teal-800 border border-teal-300 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Suroeste BAR/CIP/NQN ({formatSlaPct(suroeste.pctTs)})
              </button>
            )}
            {patagonia && suroeste && suroeste.total > 0 && (
              <button
                type="button"
                onClick={() => setScope('CONSOLIDADO')}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition tabular-nums ${
                  scope === 'CONSOLIDADO'
                    ? 'bg-white text-teal-800 border border-teal-300 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Consolidado
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* 1. SLA TS - Tiempo de Solución */}
        <div
          className={`rounded-xl p-3.5 border ${
            tsTone === 'emerald'
              ? 'bg-emerald-50/60 border-emerald-200'
              : 'bg-amber-50/60 border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-700">
            <span>SLA TS • Tiempo Solución</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-black text-slate-900">{formatSlaPct(active.pctTs)}</span>
            <span className="text-xs font-semibold text-rose-700">
              ({formatSlaPct(active.pctTsFuera)} fuera)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600 tabular-nums">
            En tiempo (1): <strong className="text-slate-800">{active.tsCumplidos.toLocaleString('es-AR')}</strong> • Fuera (0):{' '}
            <strong className="text-rose-700">{active.tsVencidos.toLocaleString('es-AR')}</strong>
          </div>
        </div>

        {/* 2. SLA TR - Tiempo de Respuesta */}
        <div
          className={`rounded-xl p-3.5 border ${
            trTone === 'emerald'
              ? 'bg-emerald-50/40 border-emerald-200'
              : 'bg-amber-50/60 border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-700">
            <span>SLA TR • Tiempo Respuesta</span>
            <Activity className="w-3.5 h-3.5 text-teal-700" />
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="text-2xl font-black text-slate-900">{formatSlaPct(active.pctTr)}</span>
            <span className="text-xs font-semibold text-rose-700">
              ({formatSlaPct(active.pctTrFuera)} fuera)
            </span>
          </div>
          <div className="mt-1 text-[11px] text-slate-600 tabular-nums">
            En tiempo (1): <strong className="text-slate-800">{active.trCumplidos.toLocaleString('es-AR')}</strong> • Fuera (0):{' '}
            <strong className="text-rose-700">{active.trVencidos.toLocaleString('es-AR')}</strong>
          </div>
        </div>

        {/* 3. Tiempo SLA Excedido */}
        <div className="rounded-xl p-3.5 border bg-rose-50/50 border-rose-200">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-rose-800">
            <span>Tiempo SLA Excedido</span>
            <Clock className="w-3.5 h-3.5 text-rose-600" />
          </div>
          <div className="mt-1 text-2xl font-black text-rose-800 tabular-nums">
            {active.totalHorasExcedidas.toLocaleString('es-AR')} hs
          </div>
          <div className="mt-1 text-[11px] text-rose-700 tabular-nums">
            Col. Tiempo SLA Exededido (&gt;0) • Prom. {active.promedioHorasPorVencidoTs.toLocaleString('es-AR')} hs/vencido TS
          </div>
        </div>

        {/* 4. Universo Evaluado */}
        <div className="rounded-xl p-3.5 border bg-white border-slate-200">
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-600">
            <span>Total Pedidos SLA</span>
            <ShieldAlert className="w-3.5 h-3.5 text-slate-500" />
          </div>
          <div className="mt-1 text-2xl font-black text-slate-900 tabular-nums">
            {active.total.toLocaleString('es-AR')}
          </div>
          <div className="mt-1 text-[11px] text-slate-600">
            Columnas <code className="text-[10px] bg-slate-100 px-1 rounded">Cumplio SLA TS</code> y{' '}
            <code className="text-[10px] bg-slate-100 px-1 rounded">Cumplio SLA TR</code>
          </div>
        </div>
      </div>
    </div>
  );
};
