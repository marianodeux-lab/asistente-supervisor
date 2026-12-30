import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, Download, MapPin } from 'lucide-react';
import { EmptyState, FilterToolbar, StatusBadge, SurfaceCard } from '../../components/ui';
import { exportLocalidadesMpCsv, LocalidadMpSummary, LocSortField, normalizeMpText } from './preventivosUtils';

interface MpLocalidadesTableCardProps {
  resumenLocalidades: LocalidadMpSummary[];
  selectedZona: string;
  selectedNegocio: string;
}

export const MpLocalidadesTableCard: React.FC<MpLocalidadesTableCardProps> = ({
  resumenLocalidades,
  selectedZona,
  selectedNegocio,
}) => {
  const [searchLocalidad, setSearchLocalidad] = useState('');
  const [pageSizeLoc, setPageSizeLoc] = useState(20);
  const [currentPageLoc, setCurrentPageLoc] = useState(1);
  const [sortFieldLoc, setSortFieldLoc] = useState<LocSortField>('total');
  const [sortAscLoc, setSortAscLoc] = useState(false);

  const filteredLocalidades = useMemo(() => {
    const list = resumenLocalidades.filter((loc) => {
      if (searchLocalidad.trim()) {
        const q = normalizeMpText(searchLocalidad);
        const match =
          normalizeMpText(loc.localidad).includes(q) ||
          normalizeMpText(loc.zonaLocal).includes(q) ||
          normalizeMpText(loc.zonaTecnica).includes(q) ||
          normalizeMpText(loc.tecnicos).includes(q);
        if (!match) return false;
      }
      if (selectedZona !== 'ALL') {
        const selNorm = normalizeMpText(selectedZona);
        const zLocal = normalizeMpText(loc.zonaLocal);
        const zTec = normalizeMpText(loc.zonaTecnica);
        if (zLocal !== selNorm && zTec !== selNorm && `zona ${zLocal}` !== selNorm) return false;
      }
      if (selectedNegocio !== 'ALL') {
        const selNorm = selectedNegocio.toUpperCase();
        if (selNorm.includes('ATM') && loc.atm === 0) return false;
        if ((selNorm.includes('CASH') || selNorm.includes('CTD')) && loc.ctd === 0) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      const valA = a[sortFieldLoc];
      const valB = b[sortFieldLoc];
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortAscLoc ? valA - valB : valB - valA;
      }
      const strA = normalizeMpText(String(valA));
      const strB = normalizeMpText(String(valB));
      return sortAscLoc ? strA.localeCompare(strB) : strB.localeCompare(strA);
    });
  }, [resumenLocalidades, searchLocalidad, selectedZona, selectedNegocio, sortFieldLoc, sortAscLoc]);

  const totalPagesLoc = Math.ceil(filteredLocalidades.length / pageSizeLoc) || 1;
  const paginatedLocalidades = useMemo(() => {
    const start = (currentPageLoc - 1) * pageSizeLoc;
    return filteredLocalidades.slice(start, start + pageSizeLoc);
  }, [filteredLocalidades, currentPageLoc, pageSizeLoc]);

  const totals = useMemo(
    () =>
      filteredLocalidades.reduce(
        (acc, c) => ({ total: acc.total + c.total, atm: acc.atm + c.atm, ctd: acc.ctd + c.ctd }),
        { total: 0, atm: 0, ctd: 0 }
      ),
    [filteredLocalidades]
  );

  const handleSort = (field: LocSortField) => {
    if (sortFieldLoc === field) setSortAscLoc((prev) => !prev);
    else {
      setSortFieldLoc(field);
      setSortAscLoc(field === 'localidad' || field === 'zonaLocal');
    }
  };

  return (
    <SurfaceCard
      title={
        <span className="flex items-center gap-2 flex-wrap">
          <span>Detalle de MP por Localidad y Negocio</span>
          <StatusBadge tone="accent">
            {filteredLocalidades.length} localidades &bull; {totals.total} MP pendientes
          </StatusBadge>
        </span>
      }
      subtitle="Consolidado geográfico por localidad con desglose entre ATM y Cash Today y nómina de técnicos responsables."
      icon={<MapPin className="w-4 h-4 text-teal-700" />}
      padding="none"
    >
      <div className="p-3.5 border-b border-slate-200 bg-slate-50/70">
        <FilterToolbar
          searchValue={searchLocalidad}
          onSearchChange={(v) => { setSearchLocalidad(v); setCurrentPageLoc(1); }}
          searchPlaceholder="Buscar localidad, zona o técnico..."
          summaryText={
            <span>
              Total: <strong className="text-slate-900">{totals.total}</strong> ({totals.atm} ATM &bull; {totals.ctd} CTD)
            </span>
          }
          actions={
            <div className="flex items-center gap-2">
              <div className="flex items-center bg-slate-100 border border-slate-200 rounded-lg p-0.5 tabular-nums">
                {[10, 20, 50, 100].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => { setPageSizeLoc(sz); setCurrentPageLoc(1); }}
                    className={`px-2 py-0.5 text-[11px] font-semibold rounded transition ${
                      pageSizeLoc === sz ? 'bg-teal-700 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => exportLocalidadesMpCsv(filteredLocalidades)}
                className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-100 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-300 transition"
              >
                <Download className="w-3.5 h-3.5 text-teal-700" />
                <span>CSV Localidades</span>
              </button>
            </div>
          }
        />
      </div>

      {paginatedLocalidades.length === 0 ? (
        <div className="p-6">
          <EmptyState title="Sin localidades coincidentes" description="Ajusta la búsqueda o los filtros activos." compact />
        </div>
      ) : (
        <div className="overflow-x-auto max-h-[420px]">
          <table className="w-full text-left border-collapse text-xs tabular-nums">
            <thead className="sticky top-0 bg-slate-100 z-10 border-b border-slate-200">
              <tr className="text-slate-700 uppercase tracking-wider font-semibold text-[11px]">
                <th onClick={() => handleSort('localidad')} className="py-2.5 px-4 cursor-pointer hover:text-teal-800 select-none">
                  Localidad {sortFieldLoc === 'localidad' && (sortAscLoc ? '▲' : '▼')}
                </th>
                <th onClick={() => handleSort('zonaLocal')} className="py-2.5 px-4 cursor-pointer hover:text-teal-800 select-none">
                  Zona Local & Técnica {sortFieldLoc === 'zonaLocal' && (sortAscLoc ? '▲' : '▼')}
                </th>
                <th onClick={() => handleSort('atm')} className="py-2.5 px-4 text-center cursor-pointer hover:text-teal-800 select-none">
                  MP ATM {sortFieldLoc === 'atm' && (sortAscLoc ? '▲' : '▼')}
                </th>
                <th onClick={() => handleSort('ctd')} className="py-2.5 px-4 text-center cursor-pointer hover:text-teal-800 select-none">
                  MP Cash Today {sortFieldLoc === 'ctd' && (sortAscLoc ? '▲' : '▼')}
                </th>
                <th onClick={() => handleSort('total')} className="py-2.5 px-4 text-center cursor-pointer hover:text-teal-800 select-none">
                  Total MP Pendientes {sortFieldLoc === 'total' && (sortAscLoc ? '▲' : '▼')}
                </th>
                <th className="py-2.5 px-4">Técnicos Asignados en Zona</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70">
              {paginatedLocalidades.map((loc, idx) => (
                <tr key={`${loc.localidad}-${idx}`} className="hover:bg-slate-50 transition">
                  <td className="py-2.5 px-4 font-semibold text-slate-900">
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      <span>{loc.localidad}</span>
                    </div>
                  </td>
                  <td className="py-2.5 px-4">
                    <span className="text-slate-800 font-medium">{loc.zonaLocal}</span>
                    {loc.zonaTecnica && <span className="text-[11px] text-slate-500 block font-mono">({loc.zonaTecnica})</span>}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    {loc.atm > 0 ? <StatusBadge tone="info">{loc.atm}</StatusBadge> : <span className="text-slate-500">0</span>}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    {loc.ctd > 0 ? <StatusBadge tone="accent">{loc.ctd}</StatusBadge> : <span className="text-slate-500">0</span>}
                  </td>
                  <td className="py-2.5 px-4 text-center">
                    <span className="px-2.5 py-0.5 rounded-md font-mono font-bold bg-slate-100 text-slate-900 border border-slate-300">
                      {loc.total}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 text-[11px]">
                    <span className="truncate max-w-sm block" title={loc.tecnicos}>{loc.tecnicos}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs tabular-nums">
        <span className="text-slate-600">
          Mostrando <strong className="text-slate-900">{filteredLocalidades.length === 0 ? 0 : (currentPageLoc - 1) * pageSizeLoc + 1}</strong> a{' '}
          <strong className="text-slate-900">{Math.min(currentPageLoc * pageSizeLoc, filteredLocalidades.length)}</strong> de{' '}
          <strong className="text-slate-900">{filteredLocalidades.length}</strong> localidades
        </span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setCurrentPageLoc(1)} disabled={currentPageLoc === 1} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronsLeft className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => setCurrentPageLoc((p) => Math.max(p - 1, 1))} disabled={currentPageLoc === 1} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronLeft className="w-3.5 h-3.5" /></button>
          <span className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-slate-800 font-semibold">Página {currentPageLoc} de {totalPagesLoc}</span>
          <button type="button" onClick={() => setCurrentPageLoc((p) => Math.min(p + 1, totalPagesLoc))} disabled={currentPageLoc === totalPagesLoc} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronRight className="w-3.5 h-3.5" /></button>
          <button type="button" onClick={() => setCurrentPageLoc(totalPagesLoc)} disabled={currentPageLoc === totalPagesLoc} className="p-1.5 rounded-lg bg-white border border-slate-300 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronsRight className="w-3.5 h-3.5" /></button>
        </div>
      </div>
    </SurfaceCard>
  );
};
