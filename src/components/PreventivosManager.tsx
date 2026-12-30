import React, { useMemo, useState } from 'react';
import { AlertCircle, Calendar, CheckCircle2, Clock, Radio, Target, Wrench, X } from 'lucide-react';
import { resolveEquipmentTaxonomy } from '../core/fuenteDeVerdad';
import { MpDeadlinesSettingsCard } from '../features/preventivos/MpDeadlinesSettingsCard';
import { MpLocalidadesTableCard } from '../features/preventivos/MpLocalidadesTableCard';
import { MpPendientesOrdersCard } from '../features/preventivos/MpPendientesOrdersCard';
import {
  buildResumenLocalidadesMp,
  calcularDiasHabiles,
  filterPendientesMpList,
} from '../features/preventivos/preventivosUtils';
import { MpZonalComplianceGrid } from '../features/preventivos/MpZonalComplianceGrid';
import { RadarCtdDemoradosPanel } from '../features/preventivos/RadarCtdDemoradosPanel';
import { CtdDemoradoItem, PreventivosState, ZonaInfo } from '../types';
import { KpiStatCard, StatusBadge } from './ui';

export { calcularDiasHabiles } from '../features/preventivos/preventivosUtils';

interface PreventivosManagerProps {
  preventivos: PreventivosState;
  zonas: ZonaInfo[];
  ctdDemorados?: CtdDemoradoItem[];
}

export const PreventivosManager: React.FC<PreventivosManagerProps> = ({
  preventivos,
  zonas,
  ctdDemorados = [],
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'matriz_preventivos' | 'radar_ctd_demorados'>('matriz_preventivos');

  const fechaOperativaHoy = '2026-09-07';
  const [deadlineAtm, setDeadlineAtm] = useState<string>('2026-09-30');
  const [deadlineCtd, setDeadlineCtd] = useState<string>('2026-09-30');
  const [incluirSabados, setIncluirSabados] = useState<boolean>(false);

  const [search, setSearch] = useState('');
  const [selectedZona, setSelectedZona] = useState<string>('ALL');
  const [selectedNegocio, setSelectedNegocio] = useState<string>('ALL');

  const [forzadosList, setForzadosList] = useState<Set<string>>(new Set());
  const [notifSuccess, setNotifSuccess] = useState<string | null>(null);

  const diasHabilesAtm = useMemo(() => calcularDiasHabiles(fechaOperativaHoy, deadlineAtm, incluirSabados), [fechaOperativaHoy, deadlineAtm, incluirSabados]);
  const diasHabilesCtd = useMemo(() => calcularDiasHabiles(fechaOperativaHoy, deadlineCtd, incluirSabados), [fechaOperativaHoy, deadlineCtd, incluirSabados]);

  const normalizedPendientes = useMemo(() => {
    return (preventivos.pendientesDetalle || []).map((p) => {
      const tax = resolveEquipmentTaxonomy(p.negocio || '', p.modelo || '');
      const fabOk = p.fabricante && p.fabricante !== 'Fabricante' && p.fabricante !== 'Submarca' ? p.fabricante : tax.fabricante;
      return { ...p, negocio: tax.negocio, fabricante: fabOk, modelo: p.modelo || tax.modeloBase };
    });
  }, [preventivos.pendientesDetalle]);

  const totalPendientesAtm = useMemo(() => normalizedPendientes.filter((p) => (p.negocio || '').toUpperCase().includes('ATM')).length, [normalizedPendientes]);
  const totalPendientesCtd = useMemo(() => normalizedPendientes.filter((p) => !(p.negocio || '').toUpperCase().includes('ATM')).length, [normalizedPendientes]);

  const ritmoDiarioAtm = useMemo(() => (diasHabilesAtm <= 0 ? 0 : parseFloat((totalPendientesAtm / diasHabilesAtm).toFixed(1))), [totalPendientesAtm, diasHabilesAtm]);
  const ritmoDiarioCtd = useMemo(() => (diasHabilesCtd <= 0 ? 0 : parseFloat((totalPendientesCtd / diasHabilesCtd).toFixed(1))), [totalPendientesCtd, diasHabilesCtd]);
  const ritmoDiarioGlobal = useMemo(() => parseFloat((ritmoDiarioAtm + ritmoDiarioCtd).toFixed(1)), [ritmoDiarioAtm, ritmoDiarioCtd]);

  const filteredPendientes = useMemo(
    () => filterPendientesMpList(normalizedPendientes, search, selectedZona, selectedNegocio),
    [normalizedPendientes, search, selectedZona, selectedNegocio]
  );
  const resumenLocalidades = useMemo(() => buildResumenLocalidadesMp(normalizedPendientes), [normalizedPendientes]);

  const cumplimientoGlobal = Math.round(
    (preventivos.totalRealizados / Math.max(1, preventivos.totalRealizados + preventivos.totalPendientes)) * 100
  );

  return (
    <div className="space-y-5 tabular-nums">
      <div className="bg-white border border-slate-200/90 rounded-xl px-4 py-3 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('matriz_preventivos')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
              activeSubTab === 'matriz_preventivos'
                ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Control de Preventivos & Ritmo Diario</span>
            <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold ${activeSubTab === 'matriz_preventivos' ? 'bg-teal-900 text-teal-100' : 'bg-slate-200 text-slate-700'}`}>
              {preventivos.totalPendientes}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('radar_ctd_demorados')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border transition ${
              activeSubTab === 'radar_ctd_demorados'
                ? 'bg-teal-700 text-white border-teal-700 shadow-xs'
                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>Radar Crítico CTD (&gt;5 Meses sin MP)</span>
            <StatusBadge tone="critical">{ctdDemorados.length} en riesgo</StatusBadge>
          </button>
        </div>

        <div className="text-xs text-slate-600 flex items-center gap-1.5 font-medium">
          <Clock className="w-3.5 h-3.5 text-teal-700" />
          <span>Fecha base de cálculo: <strong className="text-slate-900">7 de Septiembre 2026</strong></span>
        </div>
      </div>

      {notifSuccess && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span className="font-medium leading-relaxed">{notifSuccess}</span>
          </div>
          <button type="button" onClick={() => setNotifSuccess(null)} className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {activeSubTab === 'matriz_preventivos' ? (
        <div className="space-y-5">
          <MpDeadlinesSettingsCard
            deadlineAtm={deadlineAtm}
            onChangeDeadlineAtm={setDeadlineAtm}
            deadlineCtd={deadlineCtd}
            onChangeDeadlineCtd={setDeadlineCtd}
            incluirSabados={incluirSabados}
            onChangeIncluirSabados={setIncluirSabados}
            diasHabilesAtm={diasHabilesAtm}
            diasHabilesCtd={diasHabilesCtd}
            totalPendientesAtm={totalPendientesAtm}
            totalPendientesCtd={totalPendientesCtd}
            ritmoDiarioAtm={ritmoDiarioAtm}
            ritmoDiarioCtd={ritmoDiarioCtd}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiStatCard label="MP Pendientes Totales" value={preventivos.totalPendientes} helper={`${totalPendientesAtm} ATM • ${totalPendientesCtd} CTD`} tone="warning" icon={<AlertCircle className="w-4 h-4" />} />
            <KpiStatCard label="MP Completados" value={preventivos.totalRealizados} helper={`Avance global ${cumplimientoGlobal}%`} tone="success" icon={<CheckCircle2 className="w-4 h-4" />} />
            <KpiStatCard label="Ventana Hábil" value={`${Math.min(diasHabilesAtm, diasHabilesCtd)} días`} helper={incluirSabados ? 'Lu a Sá incluido' : 'Lunes a Viernes estricto'} tone="neutral" icon={<Calendar className="w-4 h-4" />} />
            <KpiStatCard label="Ritmo Global Requerido" value={`${ritmoDiarioGlobal} / día`} helper={`(${ritmoDiarioAtm} ATM + ${ritmoDiarioCtd} CTD diarios)`} tone="accent" icon={<Target className="w-4 h-4" />} />
          </div>

          <MpZonalComplianceGrid porZona={preventivos.porZona} diasHabilesAtm={diasHabilesAtm} diasHabilesCtd={diasHabilesCtd} />
          <MpLocalidadesTableCard resumenLocalidades={resumenLocalidades} selectedZona={selectedZona} selectedNegocio={selectedNegocio} />
          <MpPendientesOrdersCard
            filteredPendientes={filteredPendientes}
            zonas={zonas}
            search={search}
            onChangeSearch={setSearch}
            selectedZona={selectedZona}
            onChangeSelectedZona={setSelectedZona}
            selectedNegocio={selectedNegocio}
            onChangeSelectedNegocio={setSelectedNegocio}
          />
        </div>
      ) : (
        <RadarCtdDemoradosPanel
          ctdDemorados={ctdDemorados}
          zonas={zonas}
          forzadosList={forzadosList}
          onConfirmForzar={(item) => {
            setForzadosList((prev) => new Set(prev).add(item.luno));
            setNotifSuccess(`Orden de Preventivo Forzada generada para el Equipo ${item.luno} (${item.cliente}). Se envió instrucción prioritaria al ruteo de ${item.tecnico}.`);
            setTimeout(() => setNotifSuccess(null), 6000);
          }}
        />
      )}
    </div>
  );
};
