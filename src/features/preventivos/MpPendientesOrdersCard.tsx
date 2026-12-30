import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Download, Wrench } from 'lucide-react';
import { EmptyState, FilterToolbar, StatusBadge, SurfaceCard } from '../../components/ui';
import { MpPendienteDetalle, ZonaInfo } from '../../types';
import { exportPendientesMpCsv } from './preventivosUtils';

interface MpPendientesOrdersCardProps {
  filteredPendientes: MpPendienteDetalle[];
  zonas: ZonaInfo[];
  search: string;
  onChangeSearch: (v: string) => void;
  selectedZona: string;
  onChangeSelectedZona: (v: string) => void;
  selectedNegocio: string;
  onChangeSelectedNegocio: (v: string) => void;
}

export const MpPendientesOrdersCard: React.FC<MpPendientesOrdersCardProps> = ({
  filteredPendientes,
  zonas,
  search,
  onChangeSearch,
  selectedZona,
  onChangeSelectedZona,
  selectedNegocio,
  onChangeSelectedNegocio,
}) => {
  const [pageSizeMp, setPageSizeMp] = useState(40);
  const [currentPageMp, setCurrentPageMp] = useState(1);

  const totalPagesMp = Math.ceil(filteredPendientes.length / pageSizeMp) || 1;
  const safePage = Math.min(currentPageMp, totalPagesMp);
  const paginatedPendientes = useMemo(() => {
    const start = (safePage - 1) * pageSizeMp;
    return filteredPendientes.slice(start, start + pageSizeMp);
  }, [filteredPendientes, safePage, pageSizeMp]);

  const activeFiltersCount = (selectedZona !== 'ALL' ? 1 : 0) + (selectedNegocio !== 'ALL' ? 1 : 0);

  return (
    <SurfaceCard
      title={
        <span className="flex items-center gap-2 flex-wrap">
          <span>Detalle de Preventivos Pendientes (Órdenes)</span>
          <StatusBadge tone="neutral">{filteredPendientes.length} órdenes pendientes</StatusBadge>
        </span>
      }
      subtitle="Listado nominal de órdenes abiertas de mantenimiento preventivo filtradas por territorio y unidad de negocio."
      icon={<Wrench className="w-4 h-4 text-teal-700" />}
      padding="none"
    >
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/70">
        <FilterToolbar
          searchValue={search}
          onSearchChange={(v) => { onChangeSearch(v); setCurrentPageMp(1); }}
          searchPlaceholder="Buscar por pedido, equipo, cliente o localidad..."
          activeFiltersCount={activeFiltersCount}
          onResetFilters={() => {
            onChangeSelectedZona('ALL');
            onChangeSelectedNegocio('ALL');
            setCurrentPageMp(1);
          }}
          actions={
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 tabular-nums">
                {[20, 40, 100, 200].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => { setPageSizeMp(sz); setCurrentPageMp(1); }}
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded transition ${
                      pageSizeMp === sz ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => exportPendientesMpCsv(filteredPendientes)}
                className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 transition"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                <span>CSV</span>
              </button>
            </div>
          }
        >
          <select
            value={selectedZona}
            onChange={(e) => { onChangeSelectedZona(e.target.value); setCurrentPageMp(1); }}
            className="bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2.5 focus:outline-none focus:border-teal-600 cursor-pointer"
          >
            <option value="ALL">Todas las Zonas</option>
            {zonas.map((z) => (
              <option key={z.id} value={z.id}>{z.nombre}</option>
            ))}
          </select>

          <select
            value={selectedNegocio}
            onChange={(e) => { onChangeSelectedNegocio(e.target.value); setCurrentPageMp(1); }}
            className="bg-slate-50 border border-slate-300 rounded-lg text-xs text-slate-800 py-1.5 px-2.5 focus:outline-none focus:border-teal-600 cursor-pointer"
          >
            <option value="ALL">Todos los Negocios (ATM + Cash Today)</option>
            <option value="ATM">ATM (Bancarios & Red Orus)</option>
            <option value="Cash Today">Cash Today (CTD - Retail)</option>
          </select>
        </FilterToolbar>
      </div>

      {paginatedPendientes.length === 0 ? (
        <div className="p-6">
          <EmptyState title="Sin preventivos pendientes" description="No se encontraron órdenes con los criterios seleccionados." compact />
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[500px]">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200">
              <tr className="text-slate-700 uppercase tracking-wider font-semibold text-[11px]">
                <th className="py-2.5 px-4">Pedido / Equipo</th>
                <th className="py-2.5 px-4">Cliente</th>
                <th className="py-2.5 px-4">Localidad / Dirección</th>
                <th className="py-2.5 px-4">Técnico & Zona</th>
                <th className="py-2.5 px-4">Modelo / Fabricante</th>
                <th className="py-2.5 px-4">Negocio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {paginatedPendientes.map((p, idx) => (
                <tr key={`${p.pedido}-${p.luno}-${idx}`} className="hover:bg-slate-50 transition">
                  <td className="py-2.5 px-4 font-mono font-semibold text-teal-800">
                    #{p.pedido}
                    <span className="text-[11px] text-slate-500 block font-normal">Equipo: {p.luno}</span>
                  </td>
                  <td className="py-2.5 px-4 font-semibold text-slate-900">{p.cliente}</td>
                  <td className="py-2.5 px-4 text-slate-700">
                    <span className="block font-medium">{p.localidad}</span>
                    <span className="text-[11px] text-slate-500 truncate max-w-xs block">{p.direccion}</span>
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="text-slate-800 font-medium block">{p.tecnico}</span>
                    <span className="text-[11px] text-teal-700 font-mono">Zona {p.zona}</span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-700">
                    <span className="block font-medium">{p.modelo}</span>
                    <span className="text-[11px] text-slate-500">{p.fabricante}</span>
                  </td>
                  <td className="py-2.5 px-4">
                    <StatusBadge tone={p.negocio === 'ATM' ? 'info' : 'accent'}>{p.negocio}</StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs tabular-nums">
        <span className="text-slate-600">
          Mostrando <strong className="text-slate-900">{filteredPendientes.length === 0 ? 0 : (safePage - 1) * pageSizeMp + 1}</strong> a{' '}
          <strong className="text-slate-900">{Math.min(safePage * pageSizeMp, filteredPendientes.length)}</strong> de{' '}
          <strong className="text-slate-900">{filteredPendientes.length}</strong> preventivos
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setCurrentPageMp(1)} disabled={safePage === 1} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => setCurrentPageMp((p) => Math.max(p - 1, 1))} disabled={safePage === 1} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronLeft className="w-3.5 h-3.5" /></button>
          <span className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold">Página {safePage} de {totalPagesMp}</span>
          <button type="button" onClick={() => setCurrentPageMp((p) => Math.min(p + 1, totalPagesMp))} disabled={safePage === totalPagesMp} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronRight className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => setCurrentPageMp(totalPagesMp)} disabled={safePage === totalPagesMp} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronsRight className="w-3.5 h-3.5" /></button>
        </div>
      </div>
    </SurfaceCard>
  );
};
