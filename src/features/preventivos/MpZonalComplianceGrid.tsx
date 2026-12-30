import React from 'react';
import { Wrench } from 'lucide-react';
import { StatusBadge, SurfaceCard } from '../../components/ui';
import { PreventivosState } from '../../types';

interface MpZonalComplianceGridProps {
  porZona: PreventivosState['porZona'];
  diasHabilesAtm: number;
  diasHabilesCtd: number;
}

export const MpZonalComplianceGrid: React.FC<MpZonalComplianceGridProps> = ({
  porZona,
  diasHabilesAtm,
  diasHabilesCtd,
}) => {
  const maxDias = Math.max(1, Math.min(diasHabilesAtm, diasHabilesCtd));

  return (
    <SurfaceCard
      title="Matriz de Cumplimiento de Preventivos por Zona"
      subtitle="Progreso frente a meta zonal y ritmo hábil diario requerido"
      icon={<Wrench className="w-4 h-4 text-teal-700" />}
    >
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 tabular-nums">
        {porZona.map((z) => {
          const isCritical = z.cumplimiento < 60;
          const isWarning = !isCritical && z.cumplimiento < 75;
          const badgeTone = isCritical ? 'critical' : isWarning ? 'warning' : 'success';
          const barColor = isCritical ? 'bg-rose-600' : isWarning ? 'bg-amber-500' : 'bg-teal-600';
          const ritmoZonalDinamico = (z.pendientes / maxDias).toFixed(1);

          return (
            <div
              key={z.zona}
              className="bg-slate-50/80 p-4 rounded-xl border border-slate-200 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-sm font-semibold text-slate-900">Zona {z.zona}</h4>
                <StatusBadge tone={badgeTone}>{z.cumplimiento}%</StatusBadge>
              </div>

              <div className="w-full h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barColor}`}
                  style={{ width: `${Math.min(z.cumplimiento, 100)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs pt-0.5">
                <div>
                  <span className="text-slate-500 block">Realizados:</span>
                  <strong className="text-emerald-700 font-semibold">{z.realizados}</strong>{' '}
                  <span className="text-slate-500">/ {z.meta}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Pendientes:</span>
                  <strong className="text-slate-900 font-semibold">{z.pendientes}</strong>
                </div>
                <div>
                  <span className="text-slate-500 block">Base ATM / CTD:</span>
                  <span className="text-slate-700 font-medium">
                    {z.baseAtm} ATM / {z.baseCtd} CTD
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Ritmo Calculado:</span>
                  <strong className="text-teal-700 font-semibold">{ritmoZonalDinamico} / día</strong>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </SurfaceCard>
  );
};
