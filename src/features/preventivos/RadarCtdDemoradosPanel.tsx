import React, { useMemo, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
  Download, Layers, MapPin, Radio, ShieldAlert, Wrench,
} from 'lucide-react';
import { EmptyState, FilterToolbar, KpiStatCard, StatusBadge, SurfaceCard } from '../../components/ui';
import { CtdDemoradoItem, ZonaInfo } from '../../types';
import { ForzarPreventivoCtdModal } from './ForzarPreventivoCtdModal';
import { exportRadarCtdCsv, ForzarPrioridad, normalizeMpText } from './preventivosUtils';

interface RadarCtdDemoradosPanelProps {
  ctdDemorados: CtdDemoradoItem[];
  zonas: ZonaInfo[];
  forzadosList: Set<string>;
  onConfirmForzar: (item: CtdDemoradoItem, prioridad: ForzarPrioridad, nota: string) => void;
}

export const RadarCtdDemoradosPanel: React.FC<RadarCtdDemoradosPanelProps> = ({
  ctdDemorados,
  zonas,
  forzadosList,
  onConfirmForzar,
}) => {
  const [searchCtd, setSearchCtd] = useState('');
  const [selectedZonaCtd, setSelectedZonaCtd] = useState<string>('ALL');
  const [criticidadCtd, setCriticidadCtd] = useState<'ALL' | 'CRÍTICO' | 'ADVERTENCIA'>('ALL');
  const [pageSizeCtd, setPageSizeCtd] = useState(40);
  const [currentPageCtd, setCurrentPageCtd] = useState(1);

  const [selectedForzarCtd, setSelectedForzarCtd] = useState<CtdDemoradoItem | null>(null);
  const [notaForzar, setNotaForzar] = useState('');
  const [prioridadForzar, setPrioridadForzar] = useState<ForzarPrioridad>('ALTA');

  const totalCtdCriticos = useMemo(() => ctdDemorados.filter((c) => c.criticidad === 'CRÍTICO').length, [ctdDemorados]);
  const totalCtdAdvertencia = useMemo(() => ctdDemorados.filter((c) => c.criticidad === 'ADVERTENCIA').length, [ctdDemorados]);

  const filteredCtdDemorados = useMemo(() => {
    return ctdDemorados.filter((c) => {
      if (searchCtd.trim()) {
        const q = normalizeMpText(searchCtd);
        if (![c.luno, c.cliente, c.localidad, c.tecnico, c.modelo, c.zona].some((f) => normalizeMpText(f).includes(q))) return false;
      }
      if (selectedZonaCtd !== 'ALL') {
        const [selNorm, cZona] = [normalizeMpText(selectedZonaCtd), normalizeMpText(c.zona)];
        if (cZona !== selNorm && `zona ${cZona}` !== selNorm) return false;
      }
      return criticidadCtd === 'ALL' || c.criticidad === criticidadCtd;
    });
  }, [ctdDemorados, searchCtd, selectedZonaCtd, criticidadCtd]);

  const totalPagesCtd = Math.ceil(filteredCtdDemorados.length / pageSizeCtd) || 1;
  const safePage = Math.min(currentPageCtd, totalPagesCtd);
  const paginatedCtd = useMemo(() => {
    const start = (safePage - 1) * pageSizeCtd;
    return filteredCtdDemorados.slice(start, start + pageSizeCtd);
  }, [filteredCtdDemorados, safePage, pageSizeCtd]);

  const activeFiltersCount = (selectedZonaCtd !== 'ALL' ? 1 : 0) + (criticidadCtd !== 'ALL' ? 1 : 0);

  const handleConfirm = () => {
    if (!selectedForzarCtd) return;
    onConfirmForzar(selectedForzarCtd, prioridadForzar, notaForzar);
    setSelectedForzarCtd(null);
    setNotaForzar('');
  };

  return (
    <div className="space-y-5">
      <SurfaceCard
        title={
          <span className="flex items-center gap-2 flex-wrap">
            <span>Radar de Cobertura Crítica Cash Today (&gt;5 Meses sin MP)</span>
            <StatusBadge tone="critical">Alerta de Cobertura</StatusBadge>
          </span>
        }
        subtitle="En Cash Today (CTD) los preventivos se abren trimestralmente por volumen transaccional. Equipos con 150+ días sin rutina preventiva se priorizan aquí para forzar visita antes de sufrir atascos de efectivo."
        icon={<Radio className="w-4 h-4 text-rose-700" />}
        actions={
          <button
            type="button"
            onClick={() => exportRadarCtdCsv(filteredCtdDemorados)}
            className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 px-3 py-1.5 rounded-lg text-xs font-semibold transition"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            <span>Exportar Radar CTD</span>
          </button>
        }
        padding="none"
      >
        <div />
      </SurfaceCard>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiStatCard label="Equipos CTD Críticos (>6m)" value={totalCtdCriticos} helper="Más de 180 días sin MP" tone="critical" icon={<ShieldAlert className="w-4 h-4" />} />
        <KpiStatCard label="En Advertencia (5 a 6m)" value={totalCtdAdvertencia} helper="150 a 180 días sin visita" tone="warning" icon={<AlertTriangle className="w-4 h-4" />} />
        <KpiStatCard label="Total en Radar CTD" value={ctdDemorados.length} helper="Equipos con cobertura vencida" tone="neutral" icon={<Layers className="w-4 h-4" />} />
        <KpiStatCard label="MP Forzados en Sesión" value={forzadosList.size} helper="Órdenes prioritarias enviadas" tone="success" icon={<CheckCircle2 className="w-4 h-4" />} />
      </div>

      <SurfaceCard
        title={
          <span className="flex items-center gap-2 flex-wrap">
            <span>Listado de Equipos Cash Today con Demora Severa de MP</span>
            <StatusBadge tone="neutral">{filteredCtdDemorados.length} equipos en radar</StatusBadge>
          </span>
        }
        padding="none"
      >
        <div className="p-3.5 border-b border-slate-200 bg-slate-50/70">
          <FilterToolbar
            searchValue={searchCtd}
            onSearchChange={(v) => { setSearchCtd(v); setCurrentPageCtd(1); }}
            searchPlaceholder="Buscar por equipo, cliente, modelo o técnico..."
            activeFiltersCount={activeFiltersCount}
            onResetFilters={() => { setSelectedZonaCtd('ALL'); setCriticidadCtd('ALL'); setCurrentPageCtd(1); }}
        actions={
          <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 tabular-nums">
            {[20, 40, 100, 200].map((sz) => (
              <button key={sz} type="button" onClick={() => { setPageSizeCtd(sz); setCurrentPageCtd(1); }} className={`px-2 py-0.5 text-[11px] font-semibold rounded transition ${pageSizeCtd === sz ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'}`}>
                {sz}
              </button>
            ))}
          </div>
        }
          >
            <select
              value={selectedZonaCtd}
              onChange={(e) => { setSelectedZonaCtd(e.target.value); setCurrentPageCtd(1); }}
              className="bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2.5 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="ALL">Todas las Zonas</option>
              {zonas.map((z) => <option key={z.id} value={z.id}>{z.nombre}</option>)}
            </select>

            <select
              value={criticidadCtd}
              onChange={(e) => { setCriticidadCtd(e.target.value as any); setCurrentPageCtd(1); }}
              className="bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2.5 focus:outline-none focus:border-teal-600 cursor-pointer"
            >
              <option value="ALL">Todos los Niveles</option>
              <option value="CRÍTICO">Solo Críticos (&gt;6 meses)</option>
              <option value="ADVERTENCIA">Solo Advertencia (5 a 6 meses)</option>
            </select>
          </FilterToolbar>
        </div>

        {paginatedCtd.length === 0 ? (
          <div className="p-6">
            <EmptyState title="Sin equipos CTD en demora" description="No hay equipos que coincidan con los filtros seleccionados." compact />
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[520px]">
            <table className="w-full text-left border-collapse text-xs tabular-nums">
              <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200">
                <tr className="text-slate-700 uppercase tracking-wider font-semibold text-[11px]">
                  <th className="py-2.5 px-4">Equipo / Modelo</th>
                  <th className="py-2.5 px-4">Cliente / Ubicación</th>
                  <th className="py-2.5 px-4">Técnico & Zona</th>
                  <th className="py-2.5 px-4 text-center">Último MP</th>
                  <th className="py-2.5 px-4 text-center">Tiempo sin MP</th>
                  <th className="py-2.5 px-4 text-center">Estado</th>
                  <th className="py-2.5 px-4 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70">
                {paginatedCtd.map((c) => {
                  const isForzado = forzadosList.has(c.luno);
                  const isCritico = c.criticidad === 'CRÍTICO';
                  return (
                    <tr key={c.luno} className="hover:bg-slate-50 transition">
                      <td className="py-2.5 px-4">
                        <span className="font-mono font-semibold text-teal-800 block">Equipo {c.luno}</span>
                        <span className="text-[11px] bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded text-slate-700 inline-block mt-0.5">{c.modelo}</span>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="font-semibold text-slate-900 block">{c.cliente}</span>
                        <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3 h-3 text-slate-400" />
                          {c.localidad} {c.direccion ? `• ${c.direccion}` : ''}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="text-slate-800 font-medium block">{c.tecnico}</span>
                        <span className="text-[11px] text-teal-700 font-mono">Zona {c.zona}</span>
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono text-slate-700">{c.ultimoMtmFecha || 'Sin registro'}</td>
                      <td className="py-2.5 px-4 text-center">
                        <StatusBadge tone={isCritico ? 'critical' : 'warning'}>{c.mesesSinMtm} meses ({c.diasSinMtm} días)</StatusBadge>
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        {isForzado ? (
                          <StatusBadge tone="success" icon={<CheckCircle2 className="w-3 h-3" />}>FORZADO</StatusBadge>
                        ) : (
                          <StatusBadge tone={isCritico ? 'critical' : 'warning'} dot>{c.criticidad}</StatusBadge>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedForzarCtd(c)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                            isForzado
                              ? 'bg-slate-100 text-slate-700 border border-slate-300 hover:bg-slate-200'
                              : 'bg-teal-700 hover:bg-teal-800 text-white shadow-xs'
                          }`}
                        >
                          <Wrench className="w-3.5 h-3.5" />
                          <span>{isForzado ? 'Re-programar MP' : 'Forzar Visita MP'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs tabular-nums">
          <span className="text-slate-600">
            Mostrando <strong className="text-slate-900">{filteredCtdDemorados.length === 0 ? 0 : (safePage - 1) * pageSizeCtd + 1}</strong> a{' '}
            <strong className="text-slate-900">{Math.min(safePage * pageSizeCtd, filteredCtdDemorados.length)}</strong> de{' '}
            <strong className="text-slate-900">{filteredCtdDemorados.length}</strong> equipos en radar
          </span>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setCurrentPageCtd(1)} disabled={safePage === 1} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => setCurrentPageCtd((p) => Math.max(p - 1, 1))} disabled={safePage === 1} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronLeft className="w-3.5 h-3.5" /></button>
            <span className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold">Página {safePage} de {totalPagesCtd}</span>
            <button type="button" onClick={() => setCurrentPageCtd((p) => Math.min(p + 1, totalPagesCtd))} disabled={safePage === totalPagesCtd} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronRight className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={() => setCurrentPageCtd(totalPagesCtd)} disabled={safePage === totalPagesCtd} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronsRight className="w-3.5 h-3.5" /></button>
          </div>
        </div>
      </SurfaceCard>

      <ForzarPreventivoCtdModal
        item={selectedForzarCtd}
        prioridad={prioridadForzar}
        onChangePrioridad={setPrioridadForzar}
        nota={notaForzar}
        onChangeNota={setNotaForzar}
        onClose={() => setSelectedForzarCtd(null)}
        onConfirm={handleConfirm}
      />
    </div>
  );
};
