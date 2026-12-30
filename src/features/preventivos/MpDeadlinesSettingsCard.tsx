import React from 'react';
import { Info, Sliders } from 'lucide-react';
import { StatusBadge, SurfaceCard } from '../../components/ui';

interface MpDeadlinesSettingsCardProps {
  deadlineAtm: string;
  onChangeDeadlineAtm: (val: string) => void;
  deadlineCtd: string;
  onChangeDeadlineCtd: (val: string) => void;
  incluirSabados: boolean;
  onChangeIncluirSabados: (val: boolean) => void;
  diasHabilesAtm: number;
  diasHabilesCtd: number;
  totalPendientesAtm: number;
  totalPendientesCtd: number;
  ritmoDiarioAtm: number;
  ritmoDiarioCtd: number;
}

const ATM_PRESETS = [
  { value: '2026-09-30', label: '30/09 (Fin Q3)' },
  { value: '2026-10-31', label: '31/10 (Mes Prox)' },
  { value: '2026-12-31', label: '31/12 (Fin Semestre)' },
];

const CTD_PRESETS = [
  { value: '2026-09-30', label: '30/09 (Fin Trimestre)' },
  { value: '2026-10-31', label: '31/10 (Extensión +1m)' },
  { value: '2026-11-30', label: '30/11 (Cierre Ciclo)' },
];

export const MpDeadlinesSettingsCard: React.FC<MpDeadlinesSettingsCardProps> = ({
  deadlineAtm,
  onChangeDeadlineAtm,
  deadlineCtd,
  onChangeDeadlineCtd,
  incluirSabados,
  onChangeIncluirSabados,
  diasHabilesAtm,
  diasHabilesCtd,
  totalPendientesAtm,
  totalPendientesCtd,
  ritmoDiarioAtm,
  ritmoDiarioCtd,
}) => {
  return (
    <SurfaceCard
      title="Panel de Seteos Dinámicos: Fechas Límite & Ritmo Hábil de Preventivos"
      subtitle="Configura la fecha límite para el ciclo de ATM (Semestral) y Cash Today (Trimestral) para recalcular días hábiles y ritmo diario."
      icon={<Sliders className="w-4 h-4 text-teal-700" />}
      actions={
        <label className="inline-flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 transition cursor-pointer text-xs">
          <input
            type="checkbox"
            checked={incluirSabados}
            onChange={(e) => onChangeIncluirSabados(e.target.checked)}
            className="w-3.5 h-3.5 accent-teal-700 rounded border-slate-300"
          />
          <span className="text-slate-700 font-medium">Incluir Sábados de guardia en el cálculo</span>
        </label>
      }
    >
      <div className="space-y-4 tabular-nums">
        {/* Regla de Supervisión */}
        <div className="px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start gap-2.5 text-xs text-slate-700">
          <Info className="w-4 h-4 text-teal-700 shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong className="text-slate-900">Regla de Supervisión:</strong> Los técnicos trabajan de{' '}
            <strong className="text-slate-900">Lunes a Viernes</strong>. Las zonas{' '}
            <em>Atlántica, Centro, La Pampa y Suroeste</em> disponen de guardias los sábados para emergencias de SLA, pero por política se evita coordinar rutinas de MP los fines de semana salvo contingencia.
          </p>
        </div>

        {/* Selectores ATM vs CTD */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* ATM Setting */}
          <div className="bg-slate-50/90 p-4 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-sky-600" />
                <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                  Fecha Límite ATM (Ciclo Semestral)
                </span>
              </div>
              <StatusBadge tone="info">{diasHabilesAtm} días hábiles</StatusBadge>
            </div>

            <input
              type="date"
              value={deadlineAtm}
              onChange={(e) => onChangeDeadlineAtm(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg text-xs text-slate-900 py-1.5 px-3 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 w-full font-mono cursor-pointer"
            />

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500 font-medium">Presets:</span>
              {ATM_PRESETS.map((pr) => (
                <button
                  key={pr.value}
                  type="button"
                  onClick={() => onChangeDeadlineAtm(pr.value)}
                  className={`px-2 py-0.5 rounded-md border font-medium transition ${
                    deadlineAtm === pr.value
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>

            <p className="text-xs text-slate-600 pt-0.5">
              Pendientes ATM: <strong className="text-slate-900 font-mono">{totalPendientesAtm}</strong> &bull; Ritmo necesario:{' '}
              <strong className="text-teal-700 font-mono">{ritmoDiarioAtm} / día</strong>
            </p>
          </div>

          {/* Cash Today Setting */}
          <div className="bg-slate-50/90 p-4 rounded-xl border border-slate-200 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-teal-600" />
                <span className="text-xs font-semibold text-slate-800 uppercase tracking-wider">
                  Fecha Límite Cash Today (Ciclo Trimestral)
                </span>
              </div>
              <StatusBadge tone="accent">{diasHabilesCtd} días hábiles</StatusBadge>
            </div>

            <input
              type="date"
              value={deadlineCtd}
              onChange={(e) => onChangeDeadlineCtd(e.target.value)}
              className="bg-white border border-slate-300 rounded-lg text-xs text-slate-900 py-1.5 px-3 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 w-full font-mono cursor-pointer"
            />

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-slate-500 font-medium">Presets:</span>
              {CTD_PRESETS.map((pr) => (
                <button
                  key={pr.value}
                  type="button"
                  onClick={() => onChangeDeadlineCtd(pr.value)}
                  className={`px-2 py-0.5 rounded-md border font-medium transition ${
                    deadlineCtd === pr.value
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>

            <p className="text-xs text-slate-600 pt-0.5">
              Pendientes CTD: <strong className="text-slate-900 font-mono">{totalPendientesCtd}</strong> &bull; Ritmo necesario:{' '}
              <strong className="text-teal-700 font-mono">{ritmoDiarioCtd} / día</strong>
            </p>
          </div>
        </div>
      </div>
    </SurfaceCard>
  );
};
