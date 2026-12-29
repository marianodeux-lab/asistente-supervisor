import React, { useEffect, useState } from 'react';
import { CheckCircle2, Cloud, CloudOff, Database, FileCheck2, Layers, RotateCcw, Settings2 } from 'lucide-react';
import { KpiStatCard, StatusBadge, SurfaceCard } from './ui';
import { OFFICIAL_REPORT_SLOTS, ReportSlotDefinition } from '../features/report-repository/reportCatalog';
import { loadPersistedSlotStatuses, processReportSlotUpload, ReportSlotStatus } from '../features/report-repository/reportSlotProcessor';
import { ReportUploadGrid } from '../features/report-repository/ReportUploadGrid';
import { RepositoryHistoryPanel } from '../features/report-repository/RepositoryHistoryPanel';
import { SupabaseConfigModal } from '../features/report-repository/SupabaseConfigModal';
import { ReportSyncService, UploadHistoryItem } from '../services/reportSyncService';
import { clearRuntimeSupabaseConfig, getSupabaseConfig, saveRuntimeSupabaseConfig, testSupabaseConnection } from '../services/supabaseClient';
import { BaseInstaladaClienteRow, EquipoCronico, MpPendienteDetalle, SolicitudesStockState, StockAuditoriaState, StockFijoItem, StockRegionalItem, Ticket, UserAccount, ZonaTecnicoRef } from '../types';

export interface ReportItem {
  id: string;
  name: string;
  size: string;
  uploadDate: string;
  rowCount: number;
  isActive: boolean;
  ticketsCount: number;
  data: Ticket[];
  author?: string;
  isCloudSynced?: boolean;
}

interface ReportRepositoryProps {
  reports: ReportItem[];
  currentTickets: Ticket[];
  onUploadSuccess: (newReport: ReportItem, navigateToAgenda?: boolean) => void;
  onActivateReport: (reportId: string) => void;
  onDeleteReport: (reportId: string) => void;
  onRestoreDefaultAgenda?: () => void;
  onNavigateToAgenda?: () => void;
  activeReportName: string;
  currentUser?: UserAccount;
  onStockAuditSuccess?: (newStock: StockAuditoriaState) => void;
  onStockFijoSuccess?: (newStockFijo: StockFijoItem[]) => void;
  onMpPendientesSuccess?: (newMpPendientes: MpPendienteDetalle[]) => void;
  onZonasRefSuccess?: (newZonas: ZonaTecnicoRef[]) => void;
  onCronicosSuccess?: (newCronicos: EquipoCronico[]) => void;
  onBaseClientesSuccess?: (newBase: BaseInstaladaClienteRow[]) => void;
  onStockRegionalSuccess?: (newRegional: StockRegionalItem[]) => void;
  onSolicitudesStockSuccess?: (newSolicitudes: SolicitudesStockState) => void;
}

export const ReportRepository: React.FC<ReportRepositoryProps> = ({
  reports,
  currentTickets,
  onUploadSuccess,
  onActivateReport,
  onDeleteReport,
  onRestoreDefaultAgenda,
  onNavigateToAgenda,
  currentUser,
  onStockAuditSuccess,
  onStockFijoSuccess,
  onMpPendientesSuccess,
  onZonasRefSuccess,
  onCronicosSuccess,
  onBaseClientesSuccess,
  onStockRegionalSuccess,
  onSolicitudesStockSuccess,
}) => {
  const [slotStatuses, setSlotStatuses] = useState<Record<string, ReportSlotStatus>>(() =>
    loadPersistedSlotStatuses()
  );
  const [processingSlotId, setProcessingSlotId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    title: string;
    message: string;
    isAgenda?: boolean;
  } | null>(null);

  // Supabase Configuration State
  const [supabaseConfig, setSupabaseConfig] = useState(getSupabaseConfig());
  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [inputUrl, setInputUrl] = useState('');
  const [inputKey, setInputKey] = useState('');
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [isTesting, setIsTesting] = useState(false);

  // Cloud / Local History State
  const [cloudHistory, setCloudHistory] = useState<UploadHistoryItem[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const hist = await ReportSyncService.fetchUploadHistory();
      setCloudHistory(hist);
    } catch (e) {
      console.warn('Could not load upload history', e);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  useEffect(() => {
    setSupabaseConfig(getSupabaseConfig());
    loadHistory();
    ReportSyncService.fetchActiveDataset<Record<string, ReportSlotStatus>>('slot_statuses_activo')
      .then((res) => {
        if (res.data?.payload && typeof res.data.payload === 'object') {
          setSlotStatuses((prev) => ({ ...prev, ...res.data!.payload }));
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectFileForSlot = async (slot: ReportSlotDefinition, file: File) => {
    setProcessingSlotId(slot.id);
    setFeedback(null);

    try {
      const authorName = currentUser?.nombre || 'Mariano Deux';
      const outcome = await processReportSlotUpload({
        slot,
        file,
        authorName,
        currentTickets,
      });

      setSlotStatuses((prev) => ({ ...prev, [slot.id]: outcome.status }));

      if (outcome.updatedTickets) {
        onUploadSuccess(
          {
            id: `rep_${slot.id}_${Date.now()}`,
            name: `${slot.reportName} (${file.name})`,
            size: outcome.status.sizeLabel,
            uploadDate: outcome.status.loadedAt,
            rowCount: outcome.status.totalRowsRead,
            isActive: true,
            ticketsCount: outcome.updatedTickets.length,
            data: outcome.updatedTickets,
            author: authorName,
            isCloudSynced: outcome.status.savedToCloud,
          },
          false
        );
      }

      if (outcome.updatedStockAuditoria && onStockAuditSuccess) onStockAuditSuccess(outcome.updatedStockAuditoria);
      if (outcome.updatedStockFijo && onStockFijoSuccess) onStockFijoSuccess(outcome.updatedStockFijo);
      if (outcome.updatedMpPendientes && onMpPendientesSuccess) onMpPendientesSuccess(outcome.updatedMpPendientes);
      if (outcome.updatedZonasRef && onZonasRefSuccess) onZonasRefSuccess(outcome.updatedZonasRef);
      if (outcome.updatedCronicos && onCronicosSuccess) onCronicosSuccess(outcome.updatedCronicos);
      if (outcome.updatedBaseClientes && onBaseClientesSuccess) onBaseClientesSuccess(outcome.updatedBaseClientes);
      if (outcome.updatedStockRegional && onStockRegionalSuccess) onStockRegionalSuccess(outcome.updatedStockRegional);
      if (outcome.updatedSolicitudesStock && onSolicitudesStockSuccess) onSolicitudesStockSuccess(outcome.updatedSolicitudesStock);

      setFeedback({
        type: 'success',
        title: `Reporte cargado: ${slot.reportName}`,
        message: outcome.confirmationMessage,
        isAgenda: slot.group === 'AGENDA_DIARIA',
      });
      loadHistory();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        title: `Error al cargar ${slot.reportName}`,
        message: err?.message || 'Verifica que el archivo Excel corresponda al formato oficial de Flow Pro.',
      });
    } finally {
      setProcessingSlotId(null);
    }
  };

  const handleTestAndSaveConfig = async () => {
    if (!inputUrl || !inputKey) {
      setTestResult({ success: false, message: 'Ingresá tanto la URL como la Anon Key.' });
      return;
    }
    setIsTesting(true);
    setTestResult(null);
    try {
      saveRuntimeSupabaseConfig(inputUrl, inputKey);
      const res = await testSupabaseConnection();
      setTestResult(res);
      setSupabaseConfig(getSupabaseConfig());
      if (res.success) {
        setTimeout(() => {
          setIsConfigModalOpen(false);
          loadHistory();
        }, 1200);
      }
    } catch (e: any) {
      setTestResult({ success: false, message: e.message || 'Error al conectar' });
    } finally {
      setIsTesting(false);
    }
  };

  const loadedCount = Object.keys(slotStatuses).length;
  const liveSlotsCount = OFFICIAL_REPORT_SLOTS.filter((s) => s.syncMode === 'LIVE_PANEL').length;

  return (
    <div className="space-y-5">
      {/* Executive Sober Header */}
      <SurfaceCard
        title={
          <span className="flex items-center gap-2 flex-wrap">
            <span>Repositorio Oficial de Reportes — Fuente de Verdad Flow Pro</span>
            {supabaseConfig.isConfigured ? (
              <StatusBadge tone="success" icon={<CheckCircle2 className="w-3 h-3" />}>
                Supabase Conectado
              </StatusBadge>
            ) : (
              <StatusBadge tone="warning" dot>
                Modo Local (Pendiente Supabase)
              </StatusBadge>
            )}
          </span>
        }
        subtitle="Seleccioná cada reporte mediante su botón específico para validar estructura, actualizar los paneles en vivo y recibir confirmación inmediata."
        icon={
          supabaseConfig.isConfigured ? (
            <Cloud className="w-4 h-4 text-teal-700" />
          ) : (
            <CloudOff className="w-4 h-4 text-amber-700" />
          )
        }
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                const cfg = getSupabaseConfig();
                setInputUrl(cfg.url);
                setInputKey(cfg.anonKey);
                setTestResult(null);
                setIsConfigModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold border border-slate-300 transition-colors"
            >
              <Settings2 className="w-3.5 h-3.5 text-teal-700" />
              <span>Configurar Supabase</span>
            </button>
            {onRestoreDefaultAgenda && (
              <button
                type="button"
                onClick={onRestoreDefaultAgenda}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restablecer Agenda Oficial</span>
              </button>
            )}
          </>
        }
        padding="none"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 p-4 bg-slate-50/70 rounded-b-xl">
          <KpiStatCard label="Reportes Oficiales Cargados" value={`${loadedCount} / ${OFFICIAL_REPORT_SLOTS.length}`} helper="Cobertura sobre catálogo maestro" icon={<FileCheck2 className="w-4 h-4" />} tone={loadedCount > 0 ? 'success' : 'neutral'} />
          <KpiStatCard label="Pedidos en Agenda Activa" value={currentTickets.length} helper="Patagonia & Suroeste (IN BAR/CIP/NQN)" icon={<Database className="w-4 h-4" />} tone="accent" />
          <KpiStatCard label="Botones de Impacto en Vivo" value={liveSlotsCount} helper="Agenda, Stock Móvil/Deuda/Fijo, MP y Zonas" icon={<Layers className="w-4 h-4" />} tone="info" />
          <KpiStatCard label="Auditorías Registradas" value={cloudHistory.length} helper={supabaseConfig.isConfigured ? 'Sincronizado con Supabase' : 'Persistido en caché local'} icon={<Cloud className="w-4 h-4" />} tone={supabaseConfig.isConfigured ? 'success' : 'warning'} />
        </div>
      </SurfaceCard>

      {/* 22 Named Report Upload Buttons */}
      <ReportUploadGrid
        slotStatuses={slotStatuses}
        processingSlotId={processingSlotId}
        feedback={feedback}
        onDismissFeedback={() => setFeedback(null)}
        onSelectFileForSlot={handleSelectFileForSlot}
        onNavigateToAgenda={onNavigateToAgenda}
      />

      {/* Active Versions & Cloud Audit History */}
      <RepositoryHistoryPanel
        reports={reports}
        onActivateReport={onActivateReport}
        onDeleteReport={onDeleteReport}
        cloudHistory={cloudHistory}
        isLoadingHistory={isLoadingHistory}
        onRefreshHistory={loadHistory}
      />

      <SupabaseConfigModal
        isOpen={isConfigModalOpen}
        onClose={() => setIsConfigModalOpen(false)}
        inputUrl={inputUrl}
        onChangeUrl={setInputUrl}
        inputKey={inputKey}
        onChangeKey={setInputKey}
        isTesting={isTesting}
        testResult={testResult}
        onTestAndSave={handleTestAndSaveConfig}
        onClearConfig={() => {
          clearRuntimeSupabaseConfig();
          setSupabaseConfig(getSupabaseConfig());
          setInputUrl('');
          setInputKey('');
          setTestResult(null);
        }}
      />
    </div>
  );
};
