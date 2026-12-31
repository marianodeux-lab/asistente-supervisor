2026-12-31 | Fix ingesta multi-hoja Base Instalada (`Total`+`BASE`, Ene–Nov 2026), Call Rate mensual (`Todos` + meses) en UI Sobria y Gráfico Carga Operativa con 5 segmentadores interdependientes (Negocio, Zona Local, Técnico Zona, Modelo Equipo, Marca) | src/features/report-repository/slotWorkbookUtils.ts, src/features/report-repository/baseInstaladaMonthParser.ts, src/features/call-rate/*, src/components/CallRateAnalytics.tsx, scripts/process_base_instalada_mensual.cjs, public/data/baseInstaladaMensual2026.json | npm run build OK, módulos nuevos < 250L, CONTEXT < 8 KB
2026-12-30 | Calibración integral reglas de negocio: SLA BNA/MTM(Fecha Tope)/Vto con anticipación h/m, Agenda default <15h Hoy / >=15h Hoy+Mañana, PPR/Desvío COT, buscador exclusivo N° ATM, Análisis Atenciones=Reporte Suspendidos (Fecha Alta/Fin + Tiempo Cierre) y Auditoría SLA=Reporte SLA completo | src/services/excelProcessor.ts, src/features/agenda/ticketSlaResolver.ts, src/features/analisis-atenciones/atencionesDurationAndAtm.ts, src/features/sla/SlaPlanillaOficialPanel.tsx, src/components/SlaMonitor.tsx, src/components/AnalisisPatagoniaView.tsx, src/components/SlaCausalidadesView.tsx, src/components/RecurrenceRadar.tsx | npm run build OK, módulos nuevos < 250L, CONTEXT < 8 KB
2026-12-30 | Agenda Diaria: filtro estricto Patagonia/Suroeste Sur (purga técnicos foráneos en vivo e ingesta), KPIs reconciliados con Control de Inicio y Vencimiento SLA BNA (Detalle Falla vs Fecha Vto) | src/features/agenda/agendaSlaAndScope.ts, src/features/agenda/AgendaKpiSummaryGrid.tsx, src/features/agenda/TicketSlaStatusBanner.tsx, src/features/agenda/controlInicioEngine.ts, src/services/excelProcessor.ts, src/components/SlaMonitor.tsx, src/components/TicketDetailModal.tsx, src/components/Header.tsx, src/core/reportRules.ts | npm run build OK, módulos nuevos < 235L, CONTEXT.md < 8 KB
2026-12-30 | Fix Asignados (atribución estricta por Tec Asignado sin cruce Tec Zona + reemplazo limpio de slot) y refactor Calm UI modular de Plan de Preventivos | src/features/agenda/*, src/features/preventivos/*, src/components/PreventivosManager.tsx, src/components/SlaMonitor.tsx, src/components/TechnicianDailyAgendaModal.tsx, src/services/excelProcessor.ts, src/features/report-repository/reportSlotProcessor.ts | npm run build OK, módulos nuevos < 250L, PreventivosManager 1650L -> 221L
2026-12-30 | Hotfix pantalla oscura en producción (TDZ TECH_ALIASES en Vite 8/Rolldown + auto-recovery de chunks obsoletos post-deploy) | src/core/supervisedTechnicians.ts, src/components/ui/AppErrorBoundary.tsx, src/main.tsx, index.html, vite.config.ts | npm run build OK + 41/41 chunks evaluados sin errores
2026-12-29 | Carga Laboral: filtro Técnico dependiente de Zona + solo nómina supervisada | src/components/CargaLaboralView.tsx, src/features/carga-laboral/supervisedWeeklyFilter.ts | tsc --noEmit OK
2026-12-29 | Reglas Relevamientos/Instalación/TAD-PROSEGUR | orderClassification.ts, browserSuspendidosProcessor.ts, browserSlaCausalProcessor.ts, hallAiService.ts | tsc --noEmit OK
2026-12-29 | HAL IA lee reportes vivos | src/features/hall-ai/hallLiveReports.ts, src/services/hallAiService.ts | build vite
# SESSIONS_LOG.md â€” BitÃ¡cora Compacta de Sesiones (`< 12 KB` mÃ¡x.)
<!-- Protocolo: Prepend de MÃXIMO 6 lÃ­neas por sesiÃ³n debajo de esta cabecera. Si supera 12 KB (12288 bytes), rotar entradas antiguas por consola a Agent/archive/SESSIONS_YYYY_MM.md sin releerlas. -->

## 2026-12-29 | OperaciÃ³n 100% Web Multi-PC (IndexedDB + Supabase), SLA TS/TR (90,66% / 84,59%) y Stock Fijo Aâ€“D
- **Objetivo**: Habilitar actualizaciÃ³n 100% web desde cualquier PC (22 botones en vivo con IndexedDB + chunks Supabase), calibrar SLA TS/TR + `Tiempo SLA Exededido`, leer cols. Aâ€“D en Stock Fijo y excluir tÃ©cnicos forÃ¡neos.
- **Archivos**: `src/services/browserDatasetStore.ts`, `src/services/reportSyncService.ts`, `src/core/supervisedTechnicians.ts`, `src/features/sla/*`, `src/features/report-repository/*`, `src/App.tsx`, `ACTUALIZAR_PORTAL.bat`.
- **ValidaciÃ³n**: `npm run build` OK; 22/22 slots `LIVE_PANEL`, Patagonia `90,66% TS` / `84,59% TR`, tope agenda `2.500`, mÃ³dulos nuevos `< 245L` y `CONTEXT.md < 8 KB`.

## 2026-12-23 | Etapa 2: Sistema de DiseÃ±o AtÃ³mico (UI Sobria) y Carga Individual de 22 Reportes
- **Objetivo**: Limpiar CSS global, crear primitivos UI sobrios y refactorizar `ReportRepository` con botÃ³n individual + confirmaciÃ³n para los 22 reportes de la Fuente de Verdad.
- **Archivos**: `src/index.css`, `src/components/ui/*` (6 archivos), `src/features/report-repository/*` (6 archivos), `src/components/ReportRepository.tsx`, `src/App.tsx`.
- **ValidaciÃ³n**: `npm run build` (`tsc && vite build`) OK; primitivos `< 100L`, mÃ³dulos feature `< 235L`, `ReportRepository.tsx` `614L -> 265L`, `CONTEXT.md < 8 KB`.

## 2026-12-23 | Etapa 1: Higiene de Repositorio, Pipeline Seguro y Reglas Bajo Demanda
- **Objetivo**: Blindar Git frente a binarios Excel nuevos, asegurar `ACTUALIZAR_PORTAL.bat`, optimizar assets/dependencias y crear reglas modulares.
- **Archivos**: `.gitignore`, `ACTUALIZAR_PORTAL.bat`, `package.json`, `public/avatars/PABLO FERNANDO IBAÃ‘EZ.png`, `.agents/rules/ui-sobria.md`, `.agents/rules/etl-datos.md`.
- **ValidaciÃ³n**: `npm run build` OK (`tsc && vite build`), avatar `4.02 MB -> ~217 KB`, `canvas-confetti` eliminado, reglas `< 2 KB` y `CONTEXT.md < 8 KB`.

## 2026-12-23 | Etapa 0: Arquitectura de Memoria Hot/Cold y AuditorÃ­a Inicial
- **Objetivo**: Configurar memoria persistente anti-inflaciÃ³n y evaluar deuda arquitectÃ³nica, seguridad y UX.
- **Archivos**: `AGENTS.md`, `Agent/CONTEXT.md`, `Agent/PLAN_ACTIVO.md`, `Agent/SESSIONS_LOG.md`, `Agent/archive/`.
- **Hallazgos**: Detectados 6 monolitos UI (1.2kâ€“2.6k lÃ­neas), ~58 MB JSON en `src/data/` duplicados con `public/data/`, y auth en `localStorage`.
- **ValidaciÃ³n**: TamaÃ±os en bytes verificados bajo lÃ­mites estrictos (`AGENTS < 4KB`, `CONTEXT < 8KB`, `PLAN < 6KB`, `LOG < 12KB`); sin tocar cÃ³digo de negocio.

