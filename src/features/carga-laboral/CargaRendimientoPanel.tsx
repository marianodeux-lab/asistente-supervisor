import React, { useMemo, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, MapPin, Search } from 'lucide-react';
import { CargaLaboralSemanalItem, ZonaInfo } from '../../types';
import { CargaHorasTrabajoChart } from './CargaHorasTrabajoChart';
import { CARGA_PERIODOS, CargaPeriodoKey, getIsoWeekCalendarMeta, resolveActiveWeeksForFilters } from './cargaCalendarUtils';
import { computeCargaRendimiento, useCargaLiveSources } from './cargaRendimientoEngine';

function normalizeZonaLocalKey(val?: string): string {
  return String(val || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^zona\s+/, '').trim();
}

function formatTravelHours(h: number): string {
  return h.toLocaleString('es-AR', { minimumFractionDigits: Number.isInteger(h) ? 0 : 1, maximumFractionDigits: 1 });
}

interface CargaRendimientoPanelProps {
  resumenSemanas: CargaLaboralSemanalItem[];
  semanasDisponibles: number[];
  currentIsoWeek: number;
  zonas: ZonaInfo[];
  cityByTech: Map<string, string>;
}

export const CargaRendimientoPanel: React.FC<CargaRendimientoPanelProps> = ({
  resumenSemanas,
  semanasDisponibles,
  currentIsoWeek,
  zonas,
  cityByTech,
}) => {
  const currentWeekMeta = useMemo(() => getIsoWeekCalendarMeta(currentIsoWeek, 2026), [currentIsoWeek]);
  const [periodo, setPeriodo] = useState<CargaPeriodoKey>('ALL');
  const [selectedMes, setSelectedMes] = useState<number | 'ALL'>(currentWeekMeta.mesNum);
  const [selectedSemana, setSelectedSemana] = useState<number | 'ALL'>('ALL');
  const [selectedZona, setSelectedZona] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [pageSize, setPageSize] = useState<number>(20);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const { slaRows, liveSuspendidos } = useCargaLiveSources();

  const calendarScope = useMemo(
    () => resolveActiveWeeksForFilters({ allWeeks: semanasDisponibles, periodo, mes: selectedMes, semana: selectedSemana, currentWeek: currentIsoWeek, year: 2026 }),
    [semanasDisponibles, periodo, selectedMes, selectedSemana, currentIsoWeek]
  );

  const handlePeriodoChange = (nextPeriodo: CargaPeriodoKey) => {
    setPeriodo(nextPeriodo);
    const nextScope = resolveActiveWeeksForFilters({ allWeeks: semanasDisponibles, periodo: nextPeriodo, mes: 'ALL', semana: 'ALL', currentWeek: currentIsoWeek });
    const monthValid = selectedMes === 'ALL' || nextScope.monthsInPeriod.some((m) => m.num === selectedMes);
    const nextMes = nextPeriodo === 'ULT_4_SEM' ? 'ALL' : monthValid ? selectedMes : 'ALL';
    setSelectedMes(nextMes);
    if (selectedSemana !== 'ALL') {
      const validWeeks = nextMes === 'ALL' ? nextScope.weeksInScope : nextScope.weeksInScope.filter((w) => getIsoWeekCalendarMeta(w, 2026).mesNum === nextMes);
      if (!validWeeks.includes(selectedSemana)) setSelectedSemana('ALL');
    }
    setCurrentPage(1);
  };

  const handleMesChange = (val: string) => {
    const nextMes = val === 'ALL' ? 'ALL' : Number(val);
    setSelectedMes(nextMes);
    if (selectedSemana !== 'ALL' && nextMes !== 'ALL' && getIsoWeekCalendarMeta(selectedSemana, 2026).mesNum !== nextMes) {
      setSelectedSemana('ALL');
    }
    setCurrentPage(1);
  };

  const handleSemanaChange = (val: string) => {
    if (val === 'ALL') {
      setSelectedSemana('ALL');
    } else {
      const wk = Number(val);
      setSelectedSemana(wk);
      const wkMonth = getIsoWeekCalendarMeta(wk, 2026).mesNum;
      if (selectedMes !== 'ALL' && selectedMes !== wkMonth) setSelectedMes(wkMonth);
    }
    setCurrentPage(1);
  };

  const computed = useMemo(
    () => computeCargaRendimiento({ resumenSemanas, effectiveWeeks: calendarScope.effectiveWeeks, slaRows, liveSuspendidos, cityByTech }),
    [resumenSemanas, calendarScope.effectiveWeeks, slaRows, liveSuspendidos, cityByTech]
  );

  const filteredRows = useMemo(() => {
    return computed.rows.filter((t) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        if (!t.tecnico.toLowerCase().includes(q) && !t.ciudad.toLowerCase().includes(q) && !t.zona.toLowerCase().includes(q)) return false;
      }
      if (selectedZona !== 'ALL') {
        if (normalizeZonaLocalKey(t.zona) !== normalizeZonaLocalKey(selectedZona)) return false;
      }
      return true;
    });
  }, [computed.rows, search, selectedZona]);

  const activeKpis = useMemo(() => {
    if (selectedZona === 'ALL' && !search.trim()) return computed.kpis;
    let km = 0, labor = 0, viaje = 0, visitas = 0, dias = 0;
    for (const r of filteredRows) {
      km += r.kmTotal; labor += r.horasLabor; viaje += r.horasViaje; visitas += r.pedidosAtendidos; dias += r.diasActivos;
    }
    return {
      totalKmRecorridos: Math.round(km),
      horasLaborTotales: Math.round(labor),
      horasViajeTotales: Math.round(viaje * 10) / 10,
      totalVisitas: visitas,
      promedioAsistenciasPorTecnicoDia: dias > 0 ? Math.round((visitas / dias) * 10) / 10 : 0,
    };
  }, [computed.kpis, filteredRows, selectedZona, search]);

  const totalPages = Math.ceil(filteredRows.length / pageSize) || 1;
  const paginatedRows = useMemo(() => filteredRows.slice((currentPage - 1) * pageSize, currentPage * pageSize), [filteredRows, currentPage, pageSize]);

  return (
    <div className="space-y-5 tabular-nums">
      <CargaHorasTrabajoChart kpis={activeKpis} rows={filteredRows} scopeLabel={calendarScope.scopeLabel} />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-sm font-bold text-slate-900">Carga Laboral y Rendimiento Individual</h3>
            <span className="text-xs bg-slate-200/80 text-slate-800 px-2.5 py-0.5 rounded-full font-semibold">{filteredRows.length} técnicos</span>
            <span className="text-xs bg-teal-50 text-teal-800 border border-teal-200 px-2.5 py-0.5 rounded-full font-semibold">{calendarScope.scopeLabel}</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">1. Período</span>
              <select value={periodo} onChange={(e) => handlePeriodoChange(e.target.value as CargaPeriodoKey)} className="bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2.5 font-medium focus:outline-none focus:border-teal-600">
                {CARGA_PERIODOS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">2. Mes ({calendarScope.monthsInPeriod.length})</span>
              <select value={selectedMes} onChange={(e) => handleMesChange(e.target.value)} className={`bg-white border rounded-lg text-xs text-slate-900 py-1.5 px-2.5 focus:outline-none focus:border-teal-600 ${selectedMes !== 'ALL' ? 'border-teal-600 font-semibold bg-teal-50/40' : 'border-slate-300 font-medium'}`}>
                <option value="ALL">Todos los meses del período</option>
                {calendarScope.monthsInPeriod.map((m) => <option key={m.num} value={m.num}>{m.nombre} 2026</option>)}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1"><Calendar className="w-3 h-3 text-teal-700" /> 3. Semana ({calendarScope.weeksInScope.length})</span>
              <select value={selectedSemana} onChange={(e) => handleSemanaChange(e.target.value)} className={`bg-white border rounded-lg text-xs text-slate-900 py-1.5 px-2.5 focus:outline-none focus:border-teal-600 ${selectedSemana !== 'ALL' ? 'border-teal-600 font-semibold bg-teal-50/40' : 'border-slate-300 font-medium'}`}>
                <option value="ALL">{selectedMes === 'ALL' ? 'Todas las semanas' : 'Todo el mes seleccionado'}</option>
                {calendarScope.weeksInScope.map((w) => {
                  const meta = getIsoWeekCalendarMeta(w, 2026);
                  return <option key={w} value={w}>Sem {w} ({meta.rangeShort}){w === currentIsoWeek ? ' • Actual' : ''}</option>;
                })}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">4. Zona Local</span>
              <select value={selectedZona} onChange={(e) => { setSelectedZona(e.target.value); setCurrentPage(1); }} className="bg-white border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2.5 font-medium focus:outline-none focus:border-teal-600">
                <option value="ALL">Todas las Zonas</option>
                {zonas.map((z) => <option key={z.id} value={z.id}>{z.nombre}</option>)}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">5. Buscar Técnico</span>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setCurrentPage(1); }} placeholder="Técnico o ciudad..." className="w-full bg-white border border-slate-300 rounded-lg pl-8 pr-2.5 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-teal-600" />
              </div>
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-100 text-slate-600 uppercase font-semibold border-b border-slate-200">
                <th className="py-2.5 px-4">Técnico & Zona</th>
                <th className="py-2.5 px-4">Base / Ciudad</th>
                <th className="py-2.5 px-4 text-center">Visitas Atendidas</th>
                <th className="py-2.5 px-4 text-center">Días Activos</th>
                <th className="py-2.5 px-4 text-center">KM Recorridos</th>
                <th className="py-2.5 px-4 text-center">Labor / Viaje</th>
                <th className="py-2.5 px-4 text-center">Ratio Eficiencia</th>
                <th className="py-2.5 px-4 text-right">% SLA TS (Reporte SLA)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {paginatedRows.length === 0 ? (
                <tr><td colSpan={8} className="py-8 text-center text-slate-500">No se encontraron técnicos para los filtros seleccionados.</td></tr>
              ) : paginatedRows.map((t) => (
                <tr key={t.tecnico} className="hover:bg-slate-50 transition">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{t.tecnico}<span className="text-[11px] text-teal-700 font-medium block">Zona {t.zona} ({t.zonaTecnica})</span></td>
                  <td className="py-2.5 px-4 text-slate-600"><span className="flex items-center gap-1"><MapPin className="w-3 h-3 text-slate-400" />{t.ciudad}</span></td>
                  <td className="py-2.5 px-4 text-center font-bold text-slate-900">{t.pedidosAtendidos}</td>
                  <td className="py-2.5 px-4 text-center text-slate-600 font-medium">{t.diasActivos}</td>
                  <td className="py-2.5 px-4 text-center text-slate-800 font-mono font-semibold">{t.kmTotal.toLocaleString('es-AR')} km</td>
                  <td className="py-2.5 px-4 text-center"><span className="text-teal-800 font-semibold">{t.horasLabor}h</span> / <span className="text-sky-700 font-medium">{formatTravelHours(t.horasViaje)}h</span></td>
                  <td className="py-2.5 px-4 text-center"><span className="bg-slate-100 px-2 py-0.5 rounded text-[11px] font-mono font-semibold text-slate-800 border border-slate-200">{t.ratioEficiencia}</span></td>
                  <td className="py-2.5 px-4 text-right font-bold">
                    {t.slaEfectivo !== null ? (
                      <span className={t.slaEfectivo >= 90 ? 'text-emerald-700' : t.slaEfectivo >= 80 ? 'text-amber-700' : 'text-rose-700'}>
                        {t.slaEfectivo}% <span className="text-[10px] font-normal text-slate-500">({t.slaEvaluados})</span>
                      </span>
                    ) : <span className="text-slate-500 font-normal text-[11px]">Sin cierres SLA</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex items-center gap-2">
            <span>Por página:</span>
            <select value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setCurrentPage(1); }} className="bg-white border border-slate-300 rounded px-2 py-0.5 text-slate-800 text-xs">
              <option value={20}>20</option><option value={40}>40</option><option value={100}>100</option>
            </select>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => setCurrentPage(1)} disabled={currentPage === 1} className="p-1 rounded bg-white border border-slate-300 disabled:opacity-30"><ChevronsLeft className="w-3.5 h-3.5" /></button>
            <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} className="p-1 rounded bg-white border border-slate-300 disabled:opacity-30"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <span className="px-2 font-mono text-slate-800">{currentPage} / {totalPages}</span>
            <button onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages} className="p-1 rounded bg-white border border-slate-300 disabled:opacity-30"><ChevronRight className="w-3.5 h-3.5" /></button>
            <button onClick={() => setCurrentPage(totalPages)} disabled={currentPage === totalPages} className="p-1 rounded bg-white border border-slate-300 disabled:opacity-30"><ChevronsRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </div>
    </div>
  );
};
