import React, { useMemo, useState } from 'react';
import { Activity, Calendar } from 'lucide-react';
import { normalizeTechName } from '../core/supervisedTechnicians';
import cargaLaboralSemanalRaw from '../data/cargaLaboralSemanalData.json';
import { CargaRendimientoPanel } from '../features/carga-laboral/CargaRendimientoPanel';
import { CargaSemanalPlanillaPanel } from '../features/carga-laboral/CargaSemanalPlanillaPanel';
import { getISOWeekInfo } from '../features/carga-laboral/cargaCalendarUtils';
import { CargaLaboralSemanalPayload, CargaLaboralState, ZonaInfo } from '../types';

const cargaSemanalData = cargaLaboralSemanalRaw as unknown as CargaLaboralSemanalPayload;

interface CargaLaboralViewProps {
  data: CargaLaboralState;
  zonas: ZonaInfo[];
}

export const CargaLaboralView: React.FC<CargaLaboralViewProps> = ({ data, zonas }) => {
  const [activeMode, setActiveMode] = useState<'SEMANAL_EXCEL' | 'CONSOLIDADO_MENSUAL'>('CONSOLIDADO_MENSUAL');

  const liveWeekInfo = useMemo(() => getISOWeekInfo(new Date()), []);

  const cityByTech = useMemo(() => {
    const map = new Map<string, string>();
    (data?.porTecnico || []).forEach((t) => {
      if (t.tecnico && t.ciudad) {
        map.set(normalizeTechName(t.tecnico), t.ciudad);
      }
    });
    return map;
  }, [data]);

  return (
    <div className="space-y-5">
      {/* Mode Navigation Toggle + Live ISO Week Badge */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 flex items-center justify-between flex-wrap gap-2 shadow-xs">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setActiveMode('CONSOLIDADO_MENSUAL')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
              activeMode === 'CONSOLIDADO_MENSUAL'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Activity className="w-4 h-4" />
            <span>Rendimiento por Período, Mes y Semana (Gráfico & Ranking)</span>
          </button>

          <button
            onClick={() => setActiveMode('SEMANAL_EXCEL')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition ${
              activeMode === 'SEMANAL_EXCEL'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Planilla Semanal & Rutas Diarias (Modelo Excel)</span>
          </button>
        </div>

        <div className="text-xs text-slate-700 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg font-mono tabular-nums flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-teal-600"></span>
          <span>
            Semana Actual: <strong className="text-teal-800">{liveWeekInfo.week}</strong>{' '}
            <span className="text-slate-500">({liveWeekInfo.formattedDate})</span>
          </span>
        </div>
      </div>

      {activeMode === 'CONSOLIDADO_MENSUAL' ? (
        <CargaRendimientoPanel
          resumenSemanas={cargaSemanalData.resumenSemanas}
          semanasDisponibles={cargaSemanalData.semanasDisponibles}
          currentIsoWeek={liveWeekInfo.week}
          zonas={zonas}
          cityByTech={cityByTech}
        />
      ) : (
        <CargaSemanalPlanillaPanel
          resumenSemanas={cargaSemanalData.resumenSemanas}
          semanasDisponibles={cargaSemanalData.semanasDisponibles}
          currentIsoWeek={liveWeekInfo.week}
        />
      )}
    </div>
  );
};
