import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Search, X } from 'lucide-react';
import { matchesSlaClosureMode, SlaClosureFilterMode } from '../../core/reportRules';
import { LIVE_DATASETS_CHANGED_EVENT } from '../../services/browserDatasetStore';
import { ReportSyncService } from '../../services/reportSyncService';
import { AnalisisRow } from '../../types';
import { computeClosureDuration, matchesDedicatedAtmSearch } from '../analisis-atenciones/atencionesDurationAndAtm';
import { formatSlaPct, parseSlaComplianceFlag } from './slaMetricsEngine';
import { computeSummaryFromAnalisisRows, filterAnalisisRowsToSupervised } from './slaRowHelpers';

interface SlaPlanillaOficialPanelProps {
  externalRows?: AnalisisRow[];
  externalClosureMode?: SlaClosureFilterMode;
}

export const SlaPlanillaOficialPanel: React.FC<SlaPlanillaOficialPanelProps> = ({ externalRows, externalClosureMode }) => {
  const [internalRows, setInternalRows] = useState<AnalisisRow[]>([]);
  const [loading, setLoading] = useState<boolean>(!externalRows);
  const [atmSearch, setAtmSearch] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [slaFilter, setSlaFilter] = useState<'ALL' | '1' | '0'>('ALL');
  const [regionFilter, setRegionFilter] = useState<'ALL' | 'PATAGONIA' | 'SUROESTE'>('ALL');
  const [tecnicoFilter, setTecnicoFilter] = useState<string>('ALL');
  const [localClosureMode, setLocalClosureMode] = useState<SlaClosureFilterMode>('TODOS_SLA');
  const [page, setPage] = useState<number>(1);
  const pageSize = 50;

  useEffect(() => {
    if (externalRows) {
      setLoading(false);
      return;
    }
    let mounted = true;
    const loadSlaRows = async () => {
      setLoading(true);
      try {
        const live = await ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_sla_activo');
        if (mounted && live.data?.payload?.length) {
          setInternalRows(filterAnalisisRowsToSupervised(live.data.payload, 'SLA'));
        } else {
          const mod = await import('../../data/analisisSlaData.json');
          if (mounted) {
            setInternalRows(filterAnalisisRowsToSupervised(mod.default as unknown as AnalisisRow[], 'SLA'));
          }
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadSlaRows();
    const onChanged = (ev: Event) => {
      const id = (ev as CustomEvent)?.detail?.datasetId;
      if (!id || id === 'analisis_sla_activo') loadSlaRows();
    };
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, onChanged);
    return () => {
      mounted = false;
      window.removeEventListener(LIVE_DATASETS_CHANGED_EVENT, onChanged);
    };
  }, [externalRows]);

  const rows = externalRows ?? internalRows;
  const activeClosureMode = externalClosureMode ?? localClosureMode;

  const tecnicosList = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      const t = String(r['TECNICO ASISTIO'] || r['Tecnico Asig'] || r['TECNICO ZONA'] || '').trim();
      if (t) set.add(t);
    });
    return Array.from(set).sort();
  }, [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const cod = String(r['CODIGO CIERRE'] || (r as any)['Cod Cierre'] || '').trim().toUpperCase();
      if (!matchesSlaClosureMode(cod, activeClosureMode)) return false;

      const atm = r.ATM || r['ATM ID'] || '';
      if (atmSearch.trim() && !matchesDedicatedAtmSearch(atm, atmSearch)) return false;

      if (regionFilter !== 'ALL') {
        const reg = String(r.REGION || 'PATAGONIA').toUpperCase();
        if (reg !== regionFilter) return false;
      }

      if (tecnicoFilter !== 'ALL') {
        const t = String(r['TECNICO ASISTIO'] || r['Tecnico Asig'] || r['TECNICO ZONA'] || '').trim();
        if (t !== tecnicoFilter) return false;
      }

      const rawTs = r['Cumplio SLA TS'] ?? r['CUMPLIO SLA'];
      const tsOk = parseSlaComplianceFlag(rawTs) === 1;
      if (slaFilter === '1' && !tsOk) return false;
      if (slaFilter === '0' && tsOk) return false;

      if (search.trim()) {
        const q = search.toLowerCase().trim();
        const hay = [
          r.PEDIDO || r.Pedido, r.CLIENTE || r.Cliente, r.LOCALIDAD || r.Localidad,
          r['DETALLE FALLA'] || r['Falla Informada'], r['TECNICO ASISTIO'] || r['Tecnico Asig'],
        ].map((v) => String(v || '').toLowerCase()).some((v) => v.includes(q));
        if (!hay) return false;
      }
      return true;
    });
  }, [rows, activeClosureMode, atmSearch, regionFilter, tecnicoFilter, slaFilter, search]);

  const summary = useMemo(() => computeSummaryFromAnalisisRows(filtered), [filtered]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page]);

  return (
    <div className="bg-[#f1f5f9] border border-slate-300 rounded-3xl p-5 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Planilla Oficial • Reporte SLA ({activeClosureMode === 'SOLO_COMPL' ? 'Sólo COMPL' : 'CEF + CEFIC + COMPL'})
          </h3>
          <p className="text-xs text-slate-600">
            Fuente depurada sin TELCA y exclusivamente técnicos a cargo del supervisor.
          </p>
        </div>
        <div className="flex items-center gap-2.5 text-xs tabular-nums flex-wrap">
          {!externalClosureMode && (
            <select
              value={localClosureMode}
              onChange={(e) => { setLocalClosureMode(e.target.value as SlaClosureFilterMode); setPage(1); }}
              className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-semibold text-slate-800"
            >
              <option value="TODOS_SLA">CEF + CEFIC + COMPL</option>
              <option value="SOLO_COMPL">Sólo COMPL</option>
            </select>
          )}
          <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-semibold text-slate-800">
            Evaluados: <strong>{summary.total.toLocaleString('es-AR')}</strong>
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-bold text-emerald-800">
            SLA TS: {formatSlaPct(summary.pctTs)} ({summary.tsCumplidos})
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 font-bold text-sky-800">
            SLA TR: {formatSlaPct(summary.pctTr)} ({summary.trCumplidos})
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 font-bold text-rose-800">
            Fuera TS: {summary.tsVencidos}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-teal-700 mb-1 block">N° de ATM (Sólo Equipo)</label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-teal-600 absolute left-3 top-1/2 -translate-y-1/2" />
            <input type="text" value={atmSearch} onChange={(e) => { setAtmSearch(e.target.value); setPage(1); }} placeholder="Ej: 3028, 11210..."
              className="w-full bg-white border border-teal-300 rounded-xl pl-8 pr-7 py-2 text-xs font-mono text-slate-900 focus:outline-none focus:border-teal-600" />
            {atmSearch && <button onClick={() => { setAtmSearch(''); setPage(1); }} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400"><X className="w-3.5 h-3.5" /></button>}
          </div>
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 block">Búsqueda Libre</label>
          <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Pedido, cliente, ciudad, falla..."
            className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-teal-500" />
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 block">Cumplió SLA (TS)</label>
          <select value={slaFilter} onChange={(e: any) => { setSlaFilter(e.target.value); setPage(1); }} className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800">
            <option value="ALL">Todos (Cumple y No Cumple)</option>
            <option value="1">1 • Cumplió SLA</option>
            <option value="0">0 • No Cumplió SLA</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 block">Región Reporte SLA</label>
          <select value={regionFilter} onChange={(e: any) => { setRegionFilter(e.target.value); setPage(1); }} className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800">
            <option value="ALL">Patagonia + Suroeste</option>
            <option value="PATAGONIA">Patagonia</option>
            <option value="SUROESTE">Suroeste (BAR / CIP / NQN)</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1 block">Técnico ({tecnicosList.length})</label>
          <div className="flex items-center gap-1.5">
            <select value={tecnicoFilter} onChange={(e) => { setTecnicoFilter(e.target.value); setPage(1); }} className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-800">
              <option value="ALL">Todos los Técnicos</option>
              {tecnicosList.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            {(atmSearch || search || slaFilter !== 'ALL' || regionFilter !== 'ALL' || tecnicoFilter !== 'ALL') && (
              <button onClick={() => { setAtmSearch(''); setSearch(''); setSlaFilter('ALL'); setRegionFilter('ALL'); setTecnicoFilter('ALL'); setPage(1); }}
                title="Limpiar filtros" className="p-2 rounded-xl bg-white border border-slate-300 text-slate-600 hover:text-slate-900"><RotateCcw className="w-3.5 h-3.5" /></button>
            )}
          </div>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs tabular-nums">
          <thead>
            <tr className="bg-slate-100 text-slate-700 uppercase tracking-wider text-[10px] font-bold border-b border-slate-200">
              <th className="py-2.5 px-3">Pedido</th><th className="py-2.5 px-3">Cierre</th><th className="py-2.5 px-3">Cliente</th>
              <th className="py-2.5 px-3">ATM (Luno)</th><th className="py-2.5 px-3">Localidad</th><th className="py-2.5 px-3">Técnico</th>
              <th className="py-2.5 px-3">Fecha Alta</th><th className="py-2.5 px-3">Fecha Fin</th><th className="py-2.5 px-3">Tiempo Cierre</th>
              <th className="py-2.5 px-3 text-center">Cumplió SLA (TS / TR)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {loading ? (
              <tr><td colSpan={10} className="py-8 text-center text-slate-500">Cargando Reporte SLA...</td></tr>
            ) : paginated.length === 0 ? (
              <tr><td colSpan={10} className="py-8 text-center text-slate-500">Sin registros para los filtros seleccionados.</td></tr>
            ) : (
              paginated.map((r, i) => {
                const fAlta = r['FECHA ALTA'] || r['MARCA ALTA'] || r['Fecha Alta'] || '-';
                const fFin = r['FECHA FIN'] || r['MARCA FIN'] || r['Fecha Fin'] || '-';
                const dur = computeClosureDuration(fAlta, fFin);
                const tsOk = parseSlaComplianceFlag(r['Cumplio SLA TS'] ?? r['CUMPLIO SLA']) === 1;
                const trOk = parseSlaComplianceFlag(r['Cumplio SLA TR'] ?? r['CUMPLIO SLA TR'] ?? (tsOk ? 1 : 0)) === 1;
                const exc = r['TIEMPO SLA EXCEDIDO'] || r['Tiempo SLA Exededido'] || '';
                const cod = String(r['CODIGO CIERRE'] || 'COMPL').toUpperCase();
                return (
                  <tr key={r.id || `${r.PEDIDO}_${i}`} className="hover:bg-slate-50">
                    <td className="py-2 px-3 font-mono font-bold text-teal-800">#{r.PEDIDO || r.Pedido}</td>
                    <td className="py-2 px-3">
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${cod === 'COMPL' ? 'bg-slate-100 text-slate-700 border-slate-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>{cod}</span>
                    </td>
                    <td className="py-2 px-3 font-semibold text-slate-900 max-w-[150px] truncate">{r.CLIENTE || r.Cliente}</td>
                    <td className="py-2 px-3 font-mono text-slate-800">{r.ATM || r['ATM ID'] || '-'}</td>
                    <td className="py-2 px-3 text-slate-600">{r.LOCALIDAD || r.Localidad || '-'}</td>
                    <td className="py-2 px-3 text-slate-800">{r['TECNICO ASISTIO'] || r['Tecnico Asig'] || r['TECNICO ZONA'] || '-'}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-600">{fAlta}</td>
                    <td className="py-2 px-3 font-mono text-[11px] text-slate-600">{fFin}</td>
                    <td className="py-2 px-3 font-mono text-[11px] font-bold text-slate-800">{dur.label}</td>
                    <td className="py-2 px-3 text-center">
                      <div className="inline-flex items-center gap-1 flex-wrap justify-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${tsOk ? 'bg-emerald-50 text-emerald-800 border-emerald-200' : 'bg-rose-50 text-rose-800 border-rose-200'}`}>
                          {tsOk ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                          {tsOk ? 'Cumple (TS:1)' : 'No Cumple (TS:0)'}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-100 text-slate-700 border border-slate-200">TR:{trOk ? '1' : '0'}</span>
                        {!tsOk && exc && <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold bg-rose-50 text-rose-700 border border-rose-200">+{exc}</span>}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-xs text-slate-600 tabular-nums">
        <span>Mostrando {paginated.length} de {filtered.length.toLocaleString('es-AR')} pedidos en Reporte SLA</span>
        <div className="flex items-center gap-2">
          <button disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-2.5 py-1 rounded bg-white border border-slate-300 disabled:opacity-40">Anterior</button>
          <span className="font-mono">Pág. {page} / {totalPages}</span>
          <button disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-2.5 py-1 rounded bg-white border border-slate-300 disabled:opacity-40">Siguiente</button>
        </div>
      </div>
    </div>
  );
};
