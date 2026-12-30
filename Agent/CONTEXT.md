# CONTEXT.md — Memoria Caliente del Proyecto (`< 8 KB` estricto)

> **Última sincronización**: 2026-12-30 | **Fase**: Operación 100% Web Multi-PC (`IndexedDB` + `Supabase`), Agenda estricta por `Tec Asignado` y Preventivos Calm UI | **Próxima Etapa**: `Etapa 3` en `Agent/PLAN_ACTIVO.md`

## 1. Resumen y Stack Vigente
Portal ejecutivo de supervisión técnica regional (**Flow Pro — Patagonia & Suroeste**) para monitoreo de SLA (TS y TR), agenda diaria, reincidencias de campo, preventivos (MP), call rate, carga laboral, base instalada y auditoría de stock.
- **Frontend**: React `19.2`, TypeScript `7.0`, Vite `8.2`, Tailwind CSS `4.3` (`@tailwindcss/vite`).
- **Visualización**: `recharts` `3.10`, `leaflet` `1.9`, `lucide-react` `1.41`.
- **Datos / Cloud Multi-PC**:
  - **100% Web Multi-PC (`22/22 botones LIVE_PANEL`)**: Ingesta, cruce causal SLA, radar 30d y catálogos procesados en vivo en navegador desde cualquier PC, persistidos sin tope de 5 MB en **`IndexedDB`** (`browserDatasetStore.ts`) y sincronizados entre PCs (Oficina ↔ Casa) vía **`Supabase`** (`operaciones_flowpro` con particionado automático de arrays `> 1.4 MB` + `historial_cargas`).
  - **ETL Offline Opcional**: `scripts/*.cjs` + `ACTUALIZAR_PORTAL.bat` para regenerar snapshots estáticos base.
- **Deploy**: GitHub (`main`) → Vercel estático (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` o configuración runtime en modal de nube).

## 2. Mapa Vivo de Arquitectura y Módulos
```text
d:\Asistente Supervisor\
├── AGENTS.md                        # Constitución global (< 4 KB)
├── Agent/                           # Memoria Hot/Cold (CONTEXT, PLAN_ACTIVO, SESSIONS_LOG, archive/)
├── .agents/rules/                   # Reglas bajo demanda (< 2 KB c/u): ui-sobria, etl-datos, production-commands
├── ACTUALIZAR_PORTAL.bat            # Pipeline ETL offline opcional (sin bloques else con %ERRORLEVEL%)
├── scripts/                         # ETL CommonJS (.cjs) para snapshots estáticos iniciales
└── src/
    ├── main.tsx                     # [16L] Bootstrap raíz con AppErrorBoundary + auto-recovery vite:preloadError
    ├── App.tsx                      # [546L] Shell raíz e hidratación multi-PC de los 22 datasets activos
    ├── index.css                    # [154L] Tokens WCAG AA Slate/Teal, tabular-nums global, cero glows
    ├── core/                        # Reglas canónicas de dominio
    │   ├── reportRules.ts           # [155L] SINGLE SOURCE OF TRUTH: cierres, zonas, reincidencias, MP
    │   ├── supervisedTechnicians.ts # [113L] Nómina estricta + TECH_ALIASES inicializado antes de buildTechMap
    │   ├── orderClassification.ts   # Clasificación Relevamientos / Instalación / TAD-PROSEGUR
    │   ├── modelRules.ts            # [129L] Normalización de modelos ATM/terminales
    │   └── fuenteDeVerdad.ts        # [910L - MONOLITO] Catálogo maestro consolidado
    ├── types/index.ts               # [988L - MONOLITO] Contratos TS globales (a particionar en Etapa 7)
    ├── components/ui/               # Primitivos UI Sobria (< 150L c/u): SurfaceCard, KpiStatCard, StatusBadge, FilterToolbar, EmptyState, AppErrorBoundary
    ├── features/
    │   ├── agenda/                  # Control de Inicio en vivo + fusión por Tec Asignado (< 245L c/u):
    │   │   └── controlInicioEngine (212L), ControlInicioJornadaPanel (243L), ControlInicioGridCards (84L)
    │   ├── preventivos/             # Plan de Preventivos y Radar CTD 100% Calm UI Sobria (< 248L c/u):
    │   │   └── preventivosUtils (198L), MpDeadlinesSettingsCard (165L), MpZonalComplianceGrid (77L), MpLocalidadesTableCard (213L), MpPendientesOrdersCard (176L), ForzarPreventivoCtdModal (137L), RadarCtdDemoradosPanel (246L)
    │   ├── report-repository/       # Ingesta 100% web de los 22 reportes (< 235L c/u):
    │   │   └── reportCatalog (116L), slotWorkbookUtils (141L), reportSlotProcessor (215L), browserSuspendidosProcessor (198L), browserAuxReportsProcessor (196L), ReportUploadGrid (228L), RepositoryHistoryPanel (180L), SupabaseConfigModal (186L)
    │   └── sla/                     # Motor oficial SLA TS, TR, Tiempo Excedido y Causalidades Web (< 245L c/u):
    │       └── slaMetricsEngine (188L), liveSlaStore (93L), slaRowHelpers (72L), SlaTsTrSummaryCards (207L), browserSlaCausalProcessor (243L)
    ├── services/                    # browserDatasetStore (104L), supabaseClient (109L), reportSyncService (237L),
    │                                # authService (295L), stockProcessor (302L), excelProcessor (409L), hallAiService (584L)
    └── components/                  # PreventivosManager (176L), ReportRepository (303L), Header (269L), SidebarNavigation (317L) + vistas legadas (>300L):
        └── SlaCausalidadesView, DashboardOperativoView, SlaMonitor (1566L), AnalisisPatagoniaView, ReferenceTablesView
```

## 3. Invariantes Críticas (PROHIBIDO ROMPER)
1. **Fronteras y Nómina Estricta (`reportRules.ts` + `supervisedTechnicians.ts`)**: Solo `PATAGONIA` y `SUROESTE` (`IN BAR`, `IN CIP`, `IN NQN`). Todos los reportes, selectores, rankings y tablas filtran **exclusivamente a los técnicos a cargo del supervisor** (`Zonas Técnicos.xlsx`).
2. **Métricas Oficiales SLA TS, TR y Tiempo Excedido**:
   - `Cumplio SLA TS` (Solución) y `Cumplio SLA TR` (Respuesta): `0` = incumplido, `1` = cumplido, con **2 decimales** (Patagonia actual: **`90,66%` TS** [`5.467/6.030`] y **`84,59%` TR** [`5.101/6.030`]).
   - `Tiempo SLA Exededido`: valores `<= 0` son margen a favor (`0` excedido); solo valores `> 0` suman horas perdidas.
3. **Stock Fijo (`Stock Fijo Asignado.xls`)**: Procesar **únicamente columnas A–D** (`PN`, `BASESTOCK`, `TIPO`, `CANTMINIMA`), desestimando E+ y técnicos foráneos.
4. **Persistencia Multi-PC y Agenda por `Tec Asignado`**: Prohibido guardar datasets pesados en `localStorage` (`5 MB`); usar siempre `ReportSyncService` (`IndexedDB` + chunks en `operaciones_flowpro` de Supabase). Agenda soporta hasta `2.500` pedidos activos; la atribución de pedidos coordinados (`Control de Inicio` y `Ver Agenda`) es **estrictamente por `Tec Asignado` (`ticket.tecnico`)** — prohibido cruzar con `Tec Zona` (`ticket.tecnicoZona`) o incluir `SIN ASIGNAR`.
5. **Clasificación de pedidos (`src/core/orderClassification.ts`)**: RELEVAMIENTOS CASH TODAY = carga sí, reincidencia/SLA no. Capacitación/Config. cerradura/Instalación/INST = no es falla. TAD/PROSEGUR (`CREADOPOR` o `CONCEPTOLLAMADA`) = carga sí, SLA/reincidencia no, salvo MTM. Replicado en prompt HAL (reglas 11/11b/11c). Pendiente: scripts `.cjs` ETL y carga laboral.
6. **UX Sobria y Modularidad**: `.agents/rules/ui-sobria.md`, `tabular-nums` obligatorio y módulos nuevos `< 300L` (`< 250L` en `src/features/`).

## 4. Deuda Técnica Activa (`Agent/PLAN_ACTIVO.md`)
1. **Payload Inicial (Etapa 3)**: Desacoplar fallbacks estáticos de `src/data/` hacia `fetch('/data/<dataset>.json')`.
2. **Monolitos UI (Etapas 4–7)** y **Supabase Auth + RLS (Etapa 8)**.
