import React, { useState, useEffect, Suspense } from 'react';
import { Header, HeaderAgendaQuickFilter } from './components/Header';
import { SidebarNavigation } from './components/SidebarNavigation';
import { TabKey } from './components/TabNavigation';
import { TicketDetailModal } from './components/TicketDetailModal';
import { ChronicDetailModal } from './components/ChronicDetailModal';
import { AuthModal } from './components/AuthModal';
import { UserManagementModal } from './components/UserManagementModal';
import { HallAiAssistantModal } from './components/HallAiAssistantModal';
import { AuthService } from './services/authService';
import { ReportSyncService } from './services/reportSyncService';
import { setActiveSupervisedZonas } from './core/supervisedTechnicians';
import { sanitizeLiveAgendaTickets } from './features/agenda/controlInicioEngine';
import { syncStockProcessorQuotas, syncStockProcessorZonas } from './services/stockProcessor';
import { LIVE_SLA_UPDATED_EVENT } from './features/sla/liveSlaStore';
import type { ReportItem } from './components/ReportRepository';

// Lazy-loaded views: each tab loads its component + data on demand
const SlaMonitor = React.lazy(() => import('./components/SlaMonitor').then(m => ({ default: m.SlaMonitor })));
const RecurrenceRadar = React.lazy(() => import('./components/RecurrenceRadar').then(m => ({ default: m.RecurrenceRadar })));
const PreventivosManager = React.lazy(() => import('./components/PreventivosManager').then(m => ({ default: m.PreventivosManager })));
const CallRateAnalytics = React.lazy(() => import('./components/CallRateAnalytics').then(m => ({ default: m.CallRateAnalytics })));
const CargaLaboralView = React.lazy(() => import('./components/CargaLaboralView').then(m => ({ default: m.CargaLaboralView })));
const DespachosRepuestosView = React.lazy(() => import('./components/DespachosRepuestosView').then(m => ({ default: m.DespachosRepuestosView })));
const ReferenceTablesView = React.lazy(() => import('./components/ReferenceTablesView').then(m => ({ default: m.ReferenceTablesView })));
const BaseInstaladaView = React.lazy(() => import('./components/BaseInstaladaView').then(m => ({ default: m.BaseInstaladaView })));
const AnalisisPatagoniaView = React.lazy(() => import('./components/AnalisisPatagoniaView').then(m => ({ default: m.AnalisisPatagoniaView })));
const DashboardOperativoView = React.lazy(() => import('./components/DashboardOperativoView').then(m => ({ default: m.DashboardOperativoView })));
const ReportRepository = React.lazy(() => import('./components/ReportRepository').then(m => ({ default: m.ReportRepository })));
const SlaCausalidadesView = React.lazy(() => import('./components/SlaCausalidadesView').then(m => ({ default: m.SlaCausalidadesView })));

// Loading fallback component
const ViewLoadingFallback = () => (
  <div className="flex items-center justify-center h-96">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
      <p className="text-sm text-slate-500">Cargando vista...</p>
    </div>
  </div>
);

// Preloaded lightweight datasets
import initialTickets from './data/agendaData.json';
import initialPreventivos from './data/preventivosData.json';
import initialCallRate from './data/callRateData.json';
import initialDespachos from './data/despachosData.json';
import initialRepuestos from './data/repuestosData.json';
import tecnicosZonas from './data/tecnicosZonasData.json';

import stockFijoData from './data/stockFijoData.json';
import modelosMpcrData from './data/modelosMpcrData.json';
import zonasTecnicosRef from './data/zonasTecnicosReferencia.json';
import ctdDemoradosData from './data/ctdRadarDemoradosData.json';
import stockRegionalMdpData from './data/stockRegionalMdpData.json';
import solicitudesStockData from './data/solicitudesStockData.json';

import { 
  Ticket, 
  EquipoCronico, 
  MpPendienteDetalle,
  PreventivosState, 
  CtdDemoradoItem,
  CallRateState, 
  CargaLaboralState, 
  DespachoItem, 
  RepuestosState, 
  TecnicoInfo, 
  ZonaInfo,
  StockFijoItem,
  ModeloMpcrItem,
  CallRateBenchmark,
  ZonaTecnicoRef,
  BaseInstaladaClienteRow,
  UserAccount,
  StockAuditoriaState,
  StockRegionalItem,
  SolicitudesStockState
} from './types';

export function App() {
  // User Authentication & Session State
  const [currentUser, setCurrentUser] = useState<UserAccount>(() => AuthService.getCurrentUser());
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<'LOGIN' | 'FIRST_LOGIN' | 'FORGOT_PASSWORD'>('LOGIN');
  const [isUserManagementOpen, setIsUserManagementOpen] = useState<boolean>(false);
  const [isHallModalOpen, setIsHallModalOpen] = useState<boolean>(false);

  const [activeTab, setActiveTab] = useState<TabKey>('sla_agenda');
  const [agendaQuickLink, setAgendaQuickLink] = useState<{ type: HeaderAgendaQuickFilter; nonce: number } | null>(null);

  // Application Data State (Heavy datasets loaded asynchronously)
  const [tickets, setTickets] = useState<Ticket[]>(() =>
    sanitizeLiveAgendaTickets(initialTickets as unknown as Ticket[])
  );
  const [cronicos, setCronicos] = useState<EquipoCronico[]>([]);
  const [preventivos, setPreventivos] = useState<PreventivosState>(initialPreventivos as PreventivosState);
  const [callRate, setCallRate] = useState<CallRateState>(initialCallRate as CallRateState);
  const [cargaLaboral, setCargaLaboral] = useState<CargaLaboralState>({} as CargaLaboralState);
  const [despachos, setDespachos] = useState<DespachoItem[]>(initialDespachos as DespachoItem[]);
  const [repuestos, setRepuestos] = useState<RepuestosState>(initialRepuestos as RepuestosState);
  const [stockAuditoria, setStockAuditoria] = useState<StockAuditoriaState>({} as StockAuditoriaState);
  
  // Reference Tables State
  const [stockFijo, setStockFijo] = useState<StockFijoItem[]>(stockFijoData as StockFijoItem[]);
  const [modelosMpcr, setModelosMpcr] = useState<ModeloMpcrItem[]>(modelosMpcrData.modelos as ModeloMpcrItem[]);
  const [benchmarks, setBenchmarks] = useState<CallRateBenchmark[]>(modelosMpcrData.benchmarks as CallRateBenchmark[]);
  const [zonasRef, setZonasRef] = useState<ZonaTecnicoRef[]>(zonasTecnicosRef as unknown as ZonaTecnicoRef[]);
  const [baseClientes, setBaseClientes] = useState<BaseInstaladaClienteRow[]>([]);
  const [stockRegional, setStockRegional] = useState<StockRegionalItem[]>(stockRegionalMdpData as StockRegionalItem[]);
  const [solicitudesStock, setSolicitudesStock] = useState<SolicitudesStockState>(solicitudesStockData as unknown as SolicitudesStockState);

  // Async load static fallback datasets (only applied if not already superseded by Cloud/IndexedDB)
  useEffect(() => {
    import('./data/reincidenciasData.json').then(m => {
      setCronicos(prev => prev.length > 0 ? prev : (m.default as unknown as EquipoCronico[]));
    }).catch(console.warn);

    import('./data/baseInstaladaClientesData.json').then(m => {
      setBaseClientes(prev => prev.length > 0 ? prev : (m.default as BaseInstaladaClienteRow[]));
    }).catch(console.warn);

    import('./data/cargaLaboralData.json').then(m => {
      setCargaLaboral(m.default as CargaLaboralState);
    }).catch(console.warn);

    import('./data/stockAuditoriaData.json').then(m => {
      setStockAuditoria(prev => prev.tecnicos ? prev : (m.default as unknown as StockAuditoriaState));
    }).catch(console.warn);
  }, []);

  const tecnicos: TecnicoInfo[] = tecnicosZonas.tecnicos;
  const zonas: ZonaInfo[] = tecnicosZonas.zonas;

  // Selected modals
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [selectedCronico, setSelectedCronico] = useState<EquipoCronico | null>(null);

  // In-App Report Repository State
  const [reports, setReports] = useState<ReportItem[]>([
    {
      id: 'rep_base_1',
      name: 'Agenda_Diaria_Patagonia_Oficial.xlsx',
      size: '13.2 MB',
      uploadDate: '06/09/2026 21:00',
      rowCount: initialTickets.length,
      isActive: true,
      ticketsCount: initialTickets.length,
      data: initialTickets as unknown as Ticket[]
    },
    {
      id: 'rep_base_2',
      name: 'Reporte_Suspendidos_Patagonia.xls',
      size: '11.4 MB',
      uploadDate: '06/09/2026 22:30',
      rowCount: 9470,
      isActive: false,
      ticketsCount: 9470,
      data: []
    },
    {
      id: 'rep_base_3',
      name: 'Reporte_Suspendidos_Suroeste.xls',
      size: '15.1 MB',
      uploadDate: '06/09/2026 22:35',
      rowCount: 12275,
      isActive: false,
      ticketsCount: 12275,
      data: []
    }
  ]);

  const activeReportName = reports.find(r => r.isActive)?.name || 'Agenda_Diaria_Patagonia_Oficial.xlsx';

  // Handler for uploading new report
  const handleUploadSuccess = (newReport: ReportItem, navigateToAgenda = false) => {
    setReports(prev => [
      newReport,
      ...prev.map(r => ({ ...r, isActive: false }))
    ]);

    if (newReport.data && newReport.data.length > 0) {
      setTickets(sanitizeLiveAgendaTickets(newReport.data));
    }
    if (navigateToAgenda) {
      setActiveTab('sla_agenda');
    }
  };

  // Handler for activating previous report
  const handleActivateReport = (reportId: string) => {
    setReports(prev => prev.map(r => ({
      ...r,
      isActive: r.id === reportId
    })));

    const target = reports.find(r => r.id === reportId);
    if (target && target.data && target.data.length > 0) {
      setTickets(sanitizeLiveAgendaTickets(target.data));
    }
  };

  // Handler for restoring default unified agenda
  const handleRestoreDefaultAgenda = () => {
    setTickets(sanitizeLiveAgendaTickets(initialTickets as unknown as Ticket[]));
    setReports(prev => prev.map(r => ({
      ...r,
      isActive: r.name.includes('Agenda_Diaria_Patagonia_Oficial') || r.id === 'rep_base_1'
    })));
    setActiveTab('sla_agenda');
  };

  // Handler for deleting report
  const handleDeleteReport = (reportId: string) => {
    setReports(prev => prev.filter(r => r.id !== reportId));
  };

  // Handler for updating a single ticket
  const handleUpdateTicket = (updated: Ticket) => {
    setTickets(prev => prev.map(t => t.id === updated.id ? updated : t));
    setSelectedTicket(updated);
  };

  // Multi-PC Cloud & IndexedDB Sync on Mount & Refresh (all 22 reports)
  const fetchCloudData = async () => {
    try {
      const [
        zonasRes,
        sfRes,
        agendaRes,
        stockRes,
        mpRes,
        reincRes,
        baseRes,
        regRes,
        solRes,
        slaOfRes,
      ] = await Promise.all([
        ReportSyncService.fetchActiveDataset<ZonaTecnicoRef[]>('zonas_tecnicos_activo'),
        ReportSyncService.fetchActiveDataset<StockFijoItem[]>('stock_fijo_activo'),
        ReportSyncService.fetchActiveDataset<Ticket[]>('agenda_activa'),
        ReportSyncService.fetchActiveDataset<StockAuditoriaState>('stock_repuestos_activo'),
        ReportSyncService.fetchActiveDataset<MpPendienteDetalle[]>('mp_pendientes_activo'),
        ReportSyncService.fetchActiveDataset<EquipoCronico[]>('reincidencias_activo'),
        ReportSyncService.fetchActiveDataset<BaseInstaladaClienteRow[]>('base_instalada_activo'),
        ReportSyncService.fetchActiveDataset<StockRegionalItem[]>('stock_regional_activo'),
        ReportSyncService.fetchActiveDataset<SolicitudesStockState>('solicitudes_stock_activo'),
        ReportSyncService.fetchActiveDataset<any>('sla_oficial_activo'),
      ]);

      if (zonasRes.data?.payload && Array.isArray(zonasRes.data.payload) && zonasRes.data.payload.length > 0) {
        setZonasRef(zonasRes.data.payload);
        setActiveSupervisedZonas(zonasRes.data.payload);
        syncStockProcessorZonas(zonasRes.data.payload);
      }

      if (sfRes.data?.payload && Array.isArray(sfRes.data.payload) && sfRes.data.payload.length > 0) {
        setStockFijo(sfRes.data.payload);
        syncStockProcessorQuotas(sfRes.data.payload);
      }

      if (agendaRes.data?.payload && Array.isArray(agendaRes.data.payload) && agendaRes.data.payload.length > 0) {
        const cloudTickets = agendaRes.data.payload;
        // Permite hasta 2.500 pedidos activos (Asignados + Pendientes + Adicionales Patagonia/Suroeste ~570 pedidos)
        const isValid =
          cloudTickets.length <= 2500 &&
          cloudTickets[0] &&
          typeof cloudTickets[0] === 'object' &&
          ('id' in cloudTickets[0] || 'pedido' in cloudTickets[0]);

        if (isValid) {
          const cleanCloudTickets = sanitizeLiveAgendaTickets(cloudTickets);
          setTickets(cleanCloudTickets);
          const cloudReportItem: ReportItem = {
            id: 'rep_cloud_active',
            name: agendaRes.data.archivos_origen.length > 0 ? agendaRes.data.archivos_origen.join(' + ') : 'Agenda Nube Supabase',
            size: `${(JSON.stringify(cleanCloudTickets).length / (1024 * 1024)).toFixed(2)} MB`,
            uploadDate: new Date(agendaRes.data.updated_at).toLocaleString('es-AR'),
            rowCount: agendaRes.data.total_registros,
            isActive: true,
            ticketsCount: cleanCloudTickets.length,
            data: cleanCloudTickets,
            author: agendaRes.data.updated_by,
            isCloudSynced: agendaRes.source === 'supabase',
          };
          setReports((prev) => [
            cloudReportItem,
            ...prev.filter((r) => r.id !== 'rep_cloud_active').map((r) => ({ ...r, isActive: false })),
          ]);
        }
      }

      if (stockRes.data?.payload?.tecnicos) setStockAuditoria(stockRes.data.payload);
      if (mpRes.data?.payload && Array.isArray(mpRes.data.payload)) {
        setPreventivos((prev) => ({
          ...prev,
          totalPendientes: mpRes.data!.payload.length,
          pendientesDetalle: mpRes.data!.payload,
        }));
      }
      if (reincRes.data?.payload && Array.isArray(reincRes.data.payload)) setCronicos(reincRes.data.payload);
      if (baseRes.data?.payload && Array.isArray(baseRes.data.payload) && baseRes.data.payload.length > 0) setBaseClientes(baseRes.data.payload);
      if (regRes.data?.payload && Array.isArray(regRes.data.payload)) setStockRegional(regRes.data.payload);
      if (solRes.data?.payload?.metricas) setSolicitudesStock(solRes.data.payload);

      if (slaOfRes.data?.payload) {
        try {
          localStorage.setItem(
            'stp_live_sla_metrics_v1',
            JSON.stringify({
              updatedAt: new Date(slaOfRes.data.updated_at).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' }),
              source: 'LIVE_UPLOAD',
              ...slaOfRes.data.payload,
            })
          );
          window.dispatchEvent(new Event(LIVE_SLA_UPDATED_EVENT));
        } catch {
          // Ignore quota error
        }
      }
    } catch (e) {
      console.warn('Error fetching cloud data on mount:', e);
    }
  };

  useEffect(() => {
    fetchCloudData();
  }, []);

  // Refresh handler
  const handleRefresh = () => {
    fetchCloudData();
  };

  const handleExport = () => {
    setActiveTab('sla_agenda');
  };

  const handleOpenAuthModal = (mode: 'LOGIN' | 'FIRST_LOGIN' | 'FORGOT_PASSWORD' = 'LOGIN') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  return (
    <div className="h-screen w-screen bg-[#cbd5e1] text-[#0f172a] flex flex-row overflow-hidden selection:bg-teal-500 selection:text-white">
      
      {/* Auto-Hiding Left Rail Sidebar with Hover Expansion */}
      <SidebarNavigation
        activeTab={activeTab}
        onTabChange={setActiveTab}
        ticketCount={tickets.length}
        cronicosCount={cronicos.filter(c => c.estadoSalud === 'CRÍTICO').length}
        mpPendingCount={preventivos.totalPendientes}
        baseEquiposCount={baseClientes.length}
        onOpenHallAi={() => setIsHallModalOpen(true)}
      />

      {/* Main Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0 h-screen overflow-hidden">
        
        {/* Ultra-compact Top Header */}
        <Header
          currentUser={currentUser}
          onOpenAuthModal={handleOpenAuthModal}
          onOpenUserManagement={() => setIsUserManagementOpen(true)}
          onOpenHallAi={() => setIsHallModalOpen(true)}
          onQuickFilterAgenda={(type) => {
            setActiveTab('sla_agenda');
            setAgendaQuickLink({ type, nonce: Date.now() });
          }}
          tickets={tickets}
          cronicos={cronicos}
          onRefresh={handleRefresh}
          onExport={handleExport}
          activeTab={activeTab}
        />

        {/* High Availability Scrollable Data Canvas */}
        <main className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 space-y-5 bg-[#cbd5e1]">
          <Suspense fallback={<ViewLoadingFallback />}>
          
          {/* Tab 1: Control SLA & Agenda Diaria */}
          {activeTab === 'sla_agenda' && (
            <SlaMonitor
              tickets={tickets}
              tecnicos={tecnicos}
              zonas={zonas}
              cronicos={cronicos}
              quickLinkFilter={agendaQuickLink}
              onSelectTicket={setSelectedTicket}
              onOpenCronicoDetail={setSelectedCronico}
            />
          )}

          {/* Tab: Auditoría Causal de SLA & Causa Raíz */}
          {activeTab === 'sla_causalidades' && (
            <SlaCausalidadesView />
          )}

          {/* Tab 2: Radar de Reincidencias */}
          {activeTab === 'reincidencias' && (
            <RecurrenceRadar
              cronicos={cronicos}
              zonas={zonas}
              onSelectCronico={setSelectedCronico}
            />
          )}

          {/* Tab 3: Plan de Preventivos (MP) */}
          {activeTab === 'preventivos' && (
            <PreventivosManager
              preventivos={preventivos}
              zonas={zonas}
              ctdDemorados={ctdDemoradosData as CtdDemoradoItem[]}
            />
          )}

          {/* Tab: Dashboard Operativo & KPIs */}
          {activeTab === 'dashboard_operativo' && (
            <DashboardOperativoView />
          )}

          {/* Tab: Base Instalada Detalle Clientes */}
          {activeTab === 'base_instalada' && (
            <BaseInstaladaView
              data={baseClientes}
            />
          )}

          {/* Tab: Análisis Atenciones (Suspendidos, SLA, TELCA) */}
          {activeTab === 'analisis_patagonia' && (
            <AnalisisPatagoniaView />
          )}

          {/* Tab 4: Tablas de Referencia & Stock Fijo */}
          {activeTab === 'tablas_ref' && (
            <ReferenceTablesView
              stockFijo={stockFijo}
              modelosMpcr={modelosMpcr}
              benchmarks={benchmarks}
              zonasTecnicos={zonasRef}
              stockRegional={stockRegional}
              solicitudesStock={solicitudesStock}
            />
          )}

          {/* Tab 5: Call Rate & Fabricantes */}
          {activeTab === 'call_rate' && (
            <CallRateAnalytics
              data={callRate}
            />
          )}

          {/* Tab 6: Carga Laboral & KM */}
          {activeTab === 'carga_laboral' && (
            <CargaLaboralView
              data={cargaLaboral}
              zonas={zonas}
            />
          )}

          {/* Tab 7: Repuestos & Despachos */}
          {activeTab === 'repuestos' && (
            <DespachosRepuestosView
              despachos={despachos}
              repuestos={repuestos}
              stockAuditoria={stockAuditoria}
              onRefreshAuditoria={handleRefresh}
            />
          )}

          {/* Tab 8: Repositorio Interno de Reportes */}
          {activeTab === 'importador' && (
            <ReportRepository
              reports={reports}
              currentTickets={tickets}
              onUploadSuccess={handleUploadSuccess}
              onActivateReport={handleActivateReport}
              onDeleteReport={handleDeleteReport}
              onRestoreDefaultAgenda={handleRestoreDefaultAgenda}
              onNavigateToAgenda={() => setActiveTab('sla_agenda')}
              activeReportName={activeReportName}
              currentUser={currentUser}
              onStockAuditSuccess={(newStock) => setStockAuditoria(newStock)}
              onStockFijoSuccess={(newStockFijo) => setStockFijo(newStockFijo)}
              onMpPendientesSuccess={(newMp) =>
                setPreventivos((prev) => ({
                  ...prev,
                  totalPendientes: newMp.length,
                  pendientesDetalle: newMp,
                }))
              }
              onZonasRefSuccess={(newZonas) => setZonasRef(newZonas)}
              onCronicosSuccess={(newCronicos) => setCronicos(newCronicos)}
              onBaseClientesSuccess={(newBase) => setBaseClientes(newBase)}
              onStockRegionalSuccess={(newReg) => setStockRegional(newReg)}
              onSolicitudesStockSuccess={(newSol) => setSolicitudesStock(newSol)}
            />
          )}

          </Suspense>

          {/* Footer inside data scroll */}
          <footer className="border-t border-slate-200 py-4 text-center text-xs text-slate-500 mt-8">
            <p>Portal Asistente Supervisor • Servicio Técnico Patagonia & Suroeste (IN BAR, IN CIP, IN NQN) • Operaciones Flow Pro</p>
          </footer>

        </main>
      </div>

      {/* Modals */}
      <TicketDetailModal
        ticket={selectedTicket}
        onClose={() => setSelectedTicket(null)}
        tecnicos={tecnicos}
        cronicos={cronicos}
        allTickets={tickets}
        mpPendientes={preventivos.pendientesDetalle}
        onSelectTicket={setSelectedTicket}
        onOpenCronicoDetail={setSelectedCronico}
        onUpdateTicket={handleUpdateTicket}
      />

      <ChronicDetailModal
        cronico={selectedCronico}
        onClose={() => setSelectedCronico(null)}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        currentUser={currentUser}
        onUserAuthenticated={(u) => setCurrentUser(u)}
        initialMode={authModalMode}
      />

      <UserManagementModal
        isOpen={isUserManagementOpen}
        onClose={() => setIsUserManagementOpen(false)}
        currentUser={currentUser}
        onSwitchUser={(u) => setCurrentUser(u)}
      />

      <HallAiAssistantModal
        isOpen={isHallModalOpen}
        onClose={() => setIsHallModalOpen(false)}
        tickets={tickets}
        cronicos={cronicos}
        stockAuditoria={stockAuditoria}
        tecnicos={tecnicos}
        zonas={zonas}
      />

    </div>
  );
}

export default App;
