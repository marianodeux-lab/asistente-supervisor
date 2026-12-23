import React, { useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, FileSpreadsheet, FolderOpen, RefreshCw, Upload, X } from 'lucide-react';
import { EmptyState, FilterToolbar, StatusBadge, SurfaceCard } from '../../components/ui';
import { OFFICIAL_REPORT_SLOTS, REPORT_GROUPS, ReportGroupKey, ReportSlotDefinition } from './reportCatalog';
import { ReportSlotStatus } from './slotWorkbookUtils';

export interface ReportUploadGridProps {
  slotStatuses: Record<string, ReportSlotStatus>;
  processingSlotId: string | null;
  feedback: { type: 'success' | 'error'; title: string; message: string; isAgenda?: boolean } | null;
  onDismissFeedback: () => void;
  onSelectFileForSlot: (slot: ReportSlotDefinition, file: File) => void;
  onNavigateToAgenda?: () => void;
}

export const ReportUploadGrid: React.FC<ReportUploadGridProps> = ({
  slotStatuses,
  processingSlotId,
  feedback,
  onDismissFeedback,
  onSelectFileForSlot,
  onNavigateToAgenda,
}) => {
  const [search, setSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState<'ALL' | ReportGroupKey>('ALL');
  const inputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const filteredGroups = useMemo(() => {
    const q = search.trim().toLowerCase();
    return REPORT_GROUPS.filter((g) => activeGroup === 'ALL' || g.key === activeGroup)
      .map((group) => {
        const slots = OFFICIAL_REPORT_SLOTS.filter((s) => {
          if (s.group !== group.key) return false;
          if (!q) return true;
          return (
            s.reportName.toLowerCase().includes(q) ||
            s.description.toLowerCase().includes(q) ||
            s.localPath.toLowerCase().includes(q)
          );
        });
        return { group, slots };
      })
      .filter((entry) => entry.slots.length > 0);
  }, [search, activeGroup]);

  const loadedTotal = Object.keys(slotStatuses).length;

  return (
    <div className="space-y-4">
      {/* Confirmation / Error Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3.5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
              : 'bg-rose-50 border-rose-300 text-rose-950'
          }`}
        >
          <div className="flex items-start gap-2.5 min-w-0">
            {feedback.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide">{feedback.title}</p>
              <p className="text-xs mt-0.5 leading-relaxed tabular-nums">{feedback.message}</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
            {feedback.type === 'success' && feedback.isAgenda && onNavigateToAgenda && (
              <button type="button" onClick={onNavigateToAgenda} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition-colors">
                <span>Ver en Control SLA</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
            <button type="button" onClick={onDismissFeedback} className="p-1 rounded-lg hover:bg-black/5 text-current" aria-label="Cerrar aviso">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Filter Toolbar */}
      <FilterToolbar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Filtrar reporte por nombre o función..."
        activeFiltersCount={(search ? 1 : 0) + (activeGroup !== 'ALL' ? 1 : 0)}
        onResetFilters={() => {
          setSearch('');
          setActiveGroup('ALL');
        }}
        summaryText={`${loadedTotal} de ${OFFICIAL_REPORT_SLOTS.length} reportes cargados`}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveGroup('ALL')}
            className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
              activeGroup === 'ALL'
                ? 'bg-teal-600 text-white border-teal-600'
                : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
            }`}
          >
            Todos ({OFFICIAL_REPORT_SLOTS.length})
          </button>
          {REPORT_GROUPS.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={() => setActiveGroup(g.key)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                activeGroup === g.key
                  ? 'bg-teal-600 text-white border-teal-600'
                  : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {g.title.split('.')[1]?.trim() || g.title}
            </button>
          ))}
        </div>
      </FilterToolbar>

      {/* Grouped Report Buttons */}
      {filteredGroups.length === 0 ? (
        <EmptyState
          title="Sin reportes coincidentes"
          description="Ajustá el texto de búsqueda o restablecé el filtro de categoría."
          compact
        />
      ) : (
        filteredGroups.map(({ group, slots }) => (
          <SurfaceCard
            key={group.key}
            title={group.title}
            subtitle={group.subtitle}
            icon={<FolderOpen className="w-4 h-4 text-teal-700" />}
            actions={
              <StatusBadge tone={group.key === 'AGENDA_DIARIA' ? 'accent' : 'neutral'}>
                {group.modeBadge}
              </StatusBadge>
            }
            padding="sm"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {slots.map((slot) => {
                const st = slotStatuses[slot.id];
                const isBusy = processingSlotId === slot.id;

                return (
                  <div
                    key={slot.id}
                    className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition-colors ${
                      st
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-slate-50/80 border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileSpreadsheet className="w-4 h-4 text-teal-700 shrink-0" />
                          <span className="text-xs font-semibold text-slate-500 truncate">
                            {slot.localPath}
                          </span>
                        </div>
                        {st ? (
                          <StatusBadge tone="success" dot>
                            Cargado
                          </StatusBadge>
                        ) : (
                          <StatusBadge tone={slot.syncMode === 'LIVE_PANEL' ? 'accent' : 'info'}>
                            {slot.syncMode === 'LIVE_PANEL' ? 'En Vivo' : 'Auditoría / ETL'}
                          </StatusBadge>
                        )}
                      </div>

                      <p className="text-xs text-slate-600 leading-snug">
                        {slot.description}
                      </p>

                      {st && (
                        <div className="pt-1 text-[11px] text-emerald-800 font-medium tabular-nums space-y-0.5">
                          <p>{st.detailNote}</p>
                          <p className="text-slate-500">
                            Archivo: <strong className="text-slate-700">{st.fileName}</strong> ({st.sizeLabel}) • {st.loadedAt}
                          </p>
                        </div>
                      )}
                    </div>

                    <div>
                      <input
                        ref={(el) => {
                          inputRefs.current[slot.id] = el;
                        }}
                        type="file"
                        accept={slot.accept}
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            onSelectFileForSlot(slot, f);
                          }
                          e.target.value = '';
                        }}
                      />
                      <button
                        type="button"
                        disabled={Boolean(processingSlotId)}
                        onClick={() => inputRefs.current[slot.id]?.click()}
                        className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                          st
                            ? 'bg-white hover:bg-emerald-50 text-slate-900 border-emerald-300'
                            : 'bg-teal-600 hover:bg-teal-700 text-white border-teal-600'
                        } disabled:opacity-50 disabled:cursor-not-allowed`}
                      >
                        {isBusy ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                        ) : (
                          <Upload className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="truncate" title={slot.reportName}>
                          {isBusy ? `Procesando ${slot.reportName}...` : slot.reportName}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </SurfaceCard>
        ))
      )}
    </div>
  );
};
