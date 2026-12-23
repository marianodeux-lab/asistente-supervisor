import React from 'react';
import {
  CheckCircle2,
  Cloud,
  Database,
  FileSpreadsheet,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { EmptyState, StatusBadge, SurfaceCard } from '../../components/ui';
import type { ReportItem } from '../../components/ReportRepository';
import { UploadHistoryItem } from '../../services/reportSyncService';

export interface RepositoryHistoryPanelProps {
  reports: ReportItem[];
  onActivateReport: (reportId: string) => void;
  onDeleteReport: (reportId: string) => void;
  cloudHistory: UploadHistoryItem[];
  isLoadingHistory: boolean;
  onRefreshHistory: () => void;
}

export const RepositoryHistoryPanel: React.FC<RepositoryHistoryPanelProps> = ({
  reports,
  onActivateReport,
  onDeleteReport,
  cloudHistory,
  isLoadingHistory,
  onRefreshHistory,
}) => {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Active & Local Session Snapshots */}
      <SurfaceCard
        className="lg:col-span-2"
        title="Versiones de Agenda Disponibles en el Panel"
        subtitle="Instantáneas de Agenda Diaria listas para activar en Control SLA."
        icon={<Database className="w-4 h-4 text-teal-700" />}
        actions={
          <StatusBadge tone="neutral">
            {reports.length} en sesión
          </StatusBadge>
        }
      >
        <div className="space-y-2.5">
          {reports.map((rep) => (
            <div
              key={rep.id}
              className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                rep.isActive
                  ? 'bg-teal-50/50 border-teal-300'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                <div
                  className={`p-2 rounded-lg border shrink-0 ${
                    rep.isActive
                      ? 'bg-teal-600 text-white border-teal-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  <FileSpreadsheet className="w-4 h-4" />
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-slate-900 truncate">
                      {rep.name}
                    </span>
                    {rep.isActive && (
                      <StatusBadge tone="success" icon={<CheckCircle2 className="w-3 h-3" />}>
                        ACTIVO
                      </StatusBadge>
                    )}
                    {rep.isCloudSynced && (
                      <StatusBadge tone="info" icon={<Cloud className="w-3 h-3" />}>
                        NUBE
                      </StatusBadge>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 mt-1 tabular-nums">
                    <span>Subido: <strong>{rep.uploadDate}</strong></span>
                    <span>•</span>
                    <span>Tamaño: {rep.size}</span>
                    <span>•</span>
                    <span>
                      Registros: <strong className="text-teal-800">{(rep.ticketsCount || rep.rowCount).toLocaleString('es-AR')}</strong>
                    </span>
                    {rep.author && (
                      <>
                        <span>•</span>
                        <span>Por: <strong>{rep.author}</strong></span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                {!rep.isActive && rep.data.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onActivateReport(rep.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-teal-700" />
                    <span>Activar</span>
                  </button>
                )}

                {reports.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteReport(rep.id)}
                    className="p-1.5 text-slate-500 hover:text-rose-700 hover:bg-rose-50 rounded-lg transition-colors"
                    title="Eliminar versión de sesión"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </SurfaceCard>

      {/* Cloud / Local Audit Trail */}
      <SurfaceCard
        title="Historial de Cargas Auditadas"
        subtitle="Últimas sincronizaciones registradas en Supabase o caché local."
        icon={<Cloud className="w-4 h-4 text-teal-700" />}
        actions={
          <button
            type="button"
            onClick={onRefreshHistory}
            disabled={isLoadingHistory}
            className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 border border-slate-200 transition-colors"
            title="Refrescar historial"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoadingHistory ? 'animate-spin' : ''}`} />
          </button>
        }
      >
        {cloudHistory.length === 0 ? (
          <EmptyState
            title="Sin cargas registradas"
            description="Cada vez que cargues un reporte mediante su botón aparecerá aquí con su conteo validado."
            compact
          />
        ) : (
          <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
            {cloudHistory.map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-semibold text-slate-900 truncate"
                    title={item.nombre_archivo}
                  >
                    {item.nombre_archivo}
                  </span>
                  <StatusBadge tone="success">
                    {item.total_registros.toLocaleString('es-AR')} reg
                  </StatusBadge>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-600 tabular-nums">
                  <span>{item.subido_por}</span>
                  <span>
                    {new Date(item.created_at).toLocaleString('es-AR', {
                      dateStyle: 'short',
                      timeStyle: 'short',
                    })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </SurfaceCard>
    </div>
  );
};
