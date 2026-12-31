# CONTEXT.md — Memoria Caliente del Proyecto (`< 8 KB` estricto)

> **Última sincronización**: 2026-12-31 | **Fase**: Base Instalada multi-hoja (`Total`+`BASE` Ene–Nov 2026), Call Rate mensual (`Todos` + meses) y Carga Operativa con 5 segmentadores interdependientes | **Próxima Etapa**: `Etapa 3` en `Agent/PLAN_ACTIVO.md`

## 1. Resumen y Stack Vigente
Portal ejecutivo de supervisión técnica regional (**Flow Pro — Patagonia & Suroeste**) para monitoreo de SLA (TS y TR), agenda diaria, reincidencias de campo, preventivos (MP), call rate mensual, carga operativa/laboral, base instalada y auditoría de stock.
- **Frontend**: React `19.2`, TypeScript `7.0`, Vite `8.2`, Tailwind CSS `4.3` (`@tailwindcss/vite`).
- **Visualización**: `recharts` `3.10`, `leaflet` `1.9`, `lucide-react` `1.41`.
- **Datos / Cloud Multi-PC**:
  - **100% Web Multi-PC (`22/22 botones LIVE_PANEL`)**: Ingesta multi-hoja (`slotWorkbookUtils.ts` detecta hojas preferidas como `BASE` o `Master LP` aunque la pestaña 1 sea una tabla dinámica `Total`), cruce causal SLA, radar 30d y catálogos mensuales persistidos en **`IndexedDB`** (`browserDatasetStore.ts`) y **`Supabase`** (`operaciones_flowpro` con particionado `> 1.4 MB` + `historial_cargas`).
  - **ETL Offline Opcional**: `scripts/*.cjs` + `ACTUALIZAR_PORTAL.bat` (incluye `process_base_instalada_mensual.cjs` generando `public/data/baseInstaladaMensual2026.json` vía `fetch`).
- **Deploy**: GitHub (`main`) → Vercel estático (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` o configuración runtime en modal de nube).

## 2. Mapa Vivo de Arquitectura y Módulos
```text
d:\Asistente Supervisor\
├── AGENTS.md                        # Constitución global (< 4 KB)
├── Agent/                           # Memoria Hot/Cold (CONTEXT, PLAN_ACTIVO, SESSIONS_LOG, archive/)
├── .agents/rules/                   # Reglas bajo demanda (< 2 KB c/u): ui-sobria, etl-datos, production-commands
├── ACTUALIZAR_PORTAL.bat            # Pipeline ETL offline opcional (7 pasos con control %ERRORLEVEL%)
├── scripts/                         # ETL CommonJS (.cjs) incl. process_base_instalada_mensual.cjs
└── src/
    ├── main.tsx                     # [16L] Bootstrap raíz con AppErrorBoundary + auto-recovery vite:preloadError
    ├── App.tsx                      # [548L] Shell raíz e hidratación multi-PC de los datasets activos
    ├── index.css                    # [154L] Tokens WCAG AA Slate/Teal, tabular-nums global, cero glows
    ├── core/                        # Reglas canónicas de dominio
    │   ├── reportRules.ts           # [157L] SINGLE SOURCE OF TRUTH: cierres, zonas, reincidencias, MP
    │   ├── supervisedTechnicians.ts # [113L] Nómina estricta + TECH_ALIASES inicializado antes de buildTechMap
    │   ├── orderClassification.ts   # [60L] Clasificación Relevamientos / Instalación / TAD-PROSEGUR
    │   ├── modelRules.ts            # [129L] Normalización de modelos ATM/terminales
    │   └── fuenteDeVerdad.ts        # [910L - MONOLITO] Catálogo maestro consolidado
    ├── types/index.ts               # [1005L - MONOLITO] Contratos TS globales (a particionar en Etapa 7)
    ├── components/ui/               # Primitivos UI Sobria (< 150L c/u): SurfaceCard, KpiStatCard, StatusBadge, FilterToolbar, EmptyState, AppErrorBoundary
    ├── features/
    │   ├── agenda/                  # Alcance supervisado, KPIs reconciliados, regla <15h/≥15h y SLA BNA/MTM/Vto (< 245L c/u)
    │   ├── analisis-atenciones/     # Buscador exclusivo N° ATM y Tiempo Cierre Alta->Fin (< 180L)
    │   ├── call-rate/               # Call Rate mensual ('ALL' + meses) y Carga Operativa 5-way slicers (< 245L c/u):
    │   │   └── useCallRateLiveDatasets, callRateLookupUtils, callRateEngine, cargaOperativaEngine, CallRatePlantaAndFabSection, CargaOperativaChartCard
    │   ├── preventivos/             # Plan de Preventivos y Radar CTD 100% Calm UI Sobria (< 248L c/u)
    │   ├── report-repository/       # Ingesta multi-hoja 100% web de los 22 reportes (< 250L c/u):
    │   │   └── reportCatalog, slotWorkbookUtils, baseInstaladaMonthParser, reportSlotProcessor, browserSuspendidosProcessor, browserAuxReportsProcessor, ReportUploadGrid, RepositoryHistoryPanel, SupabaseConfigModal
    │   └── sla/                     # Motor oficial SLA TS, TR, Tiempo Excedido, Planilla SLA y Causalidades Web (< 248L c/u)
    ├── services/                    # browserDatasetStore, supabaseClient, reportSyncService, authService, stockProcessor, excelProcessor, hallAiService
    └── components/                  # CallRateAnalytics (167L), PreventivosManager (176L), ReportRepository (303L), Header (269L), SidebarNavigation (317L) + vistas legadas (>300L)
```

## 3. Invariantes Críticas (PROHIBIDO ROMPER)
1. **Fronteras y Nómina Estricta (`reportRules.ts` + `supervisedTechnicians.ts`)**: Solo `PATAGONIA` y `SUROESTE` (`IN BAR`, `IN CIP`, `IN NQN`; en Base Instalada `REGIONTECNICO = CENTRO-OESTE` en esas zonas se normaliza a `SUROESTE`). Todos los módulos filtran **exclusivamente a los técnicos a cargo del supervisor**.
2. **Frontera de Reportes (Suspendidos vs SLA)**:
   - **`Análisis Atenciones` y `Carga Operativa / Service Calls`** surgen de `Reporte Suspendidos` (`COMPL`/`PPR`/`PCSI`/`PCCV`) + `TELCA`.
   - **`Auditoría SLA & Causalidades` y `% SLA TS`** consultan **exclusivamente** `Reporte SLA` (`Cumplio SLA TS`, `Cumplio SLA TR`, `Tiempo SLA Exededido`).
3. **Stock Fijo (`Stock Fijo Asignado.xls`)**: Procesar **únicamente columnas A–D** (`PN`, `BASESTOCK`, `TIPO`, `CANTMINIMA`), desestimando E+ y técnicos foráneos.
4. **Agenda Diaria y Vencimiento SLA**: `< 15:00 hs` = `Hoy`, `>= 15:00 hs` = `Hoy + Mañana`. Mantiene `PPR` (`M='N'`) y alerta técnicos foráneos (`asignadoFueraNomina`). Vto SLA: **BNA SC** → `Detalle Falla` (fallback `Fecha Vto`); **MTM** → `Fecha Tope`; resto → `Fecha Vto`.
5. **Clasificación de pedidos (`orderClassification.ts`)**: RELEVAMIENTOS CASH TODAY, Instalación/Capacitación/Config. cerradura y TAD/PROSEGUR (salvo MTM) suman en **Carga Operativa**, pero **NO** cuentan como falla para Call Rate, Reincidencias ni SLA.
6. **UX Sobria y Modularidad**: `.agents/rules/ui-sobria.md`, `tabular-nums` obligatorio y módulos nuevos `< 300L` (`< 250L` en `src/features/`).

## 4. Deuda Técnica Activa (`Agent/PLAN_ACTIVO.md`)
1. **Payload Inicial (Etapa 3)**: Migrar restantes JSON pesados de `src/data/` hacia `fetch('/data/<dataset>.json')`.
2. **Monolitos UI (Etapas 4–7)** y **Supabase Auth + RLS (Etapa 8)**.
