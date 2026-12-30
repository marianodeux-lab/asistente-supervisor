# CONTEXT.md â€” Memoria Caliente del Proyecto (`< 8 KB` estricto)

> **Ãšltima sincronizaciÃ³n**: 2026-12-30 | **Fase**: OperaciÃ³n 100% Web Multi-PC (`IndexedDB` + `Supabase`), SLA TS/TR Oficial y Blindaje Anti-Blank-Screen | **PrÃ³xima Etapa**: `Etapa 3` en `Agent/PLAN_ACTIVO.md`

## 1. Resumen y Stack Vigente
Portal ejecutivo de supervisiÃ³n tÃ©cnica regional (**Flow Pro â€” Patagonia & Suroeste**) para monitoreo de SLA (TS y TR), agenda diaria, reincidencias de campo, preventivos (MP), call rate, carga laboral, base instalada y auditorÃ­a de stock.
- **Frontend**: React `19.2`, TypeScript `7.0`, Vite `8.2`, Tailwind CSS `4.3` (`@tailwindcss/vite`).
- **VisualizaciÃ³n**: `recharts` `3.10`, `leaflet` `1.9`, `lucide-react` `1.41`.
- **Datos / Cloud Multi-PC**:
  - **100% Web Multi-PC (`22/22 botones LIVE_PANEL`)**: Ingesta, cruce causal SLA, radar 30d y catÃ¡logos procesados en vivo en navegador desde cualquier PC, persistidos sin tope de 5 MB en **`IndexedDB`** (`browserDatasetStore.ts`) y sincronizados entre PCs (Oficina â†” Casa) vÃ­a **`Supabase`** (`operaciones_flowpro` con particionado automÃ¡tico de arrays `> 1.4 MB` + `historial_cargas`).
  - **ETL Offline Opcional**: `scripts/*.cjs` + `ACTUALIZAR_PORTAL.bat` para regenerar snapshots estÃ¡ticos base.
- **Deploy**: GitHub (`main`) â†’ Vercel estÃ¡tico (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` o configuraciÃ³n runtime en modal de nube).

## 2. Mapa Vivo de Arquitectura y MÃ³dulos
```text
d:\Asistente Supervisor\
â”œâ”€â”€ AGENTS.md                        # ConstituciÃ³n global (< 4 KB)
â”œâ”€â”€ Agent/                           # Memoria Hot/Cold (CONTEXT, PLAN_ACTIVO, SESSIONS_LOG, archive/)
â”œâ”€â”€ .agents/rules/                   # Reglas bajo demanda (< 2 KB c/u): ui-sobria, etl-datos, production-commands
â”œâ”€â”€ ACTUALIZAR_PORTAL.bat            # Pipeline ETL offline opcional (sin bloques else con %ERRORLEVEL%)
â”œâ”€â”€ scripts/                         # ETL CommonJS (.cjs) para snapshots estÃ¡ticos iniciales
â””â”€â”€ src/
    â”œâ”€â”€ main.tsx                     # [16L] Bootstrap raÃ­z con AppErrorBoundary + auto-recovery vite:preloadError
    â”œâ”€â”€ App.tsx                      # [544L] Shell raÃ­z e hidrataciÃ³n multi-PC de los 22 datasets activos
    â”œâ”€â”€ index.css                    # [154L] Tokens WCAG AA Slate/Teal, tabular-nums global, cero glows
    â”œâ”€â”€ core/                        # Reglas canÃ³nicas de dominio
    â”‚   â”œâ”€â”€ reportRules.ts           # [155L] SINGLE SOURCE OF TRUTH: cierres, zonas, reincidencias, MP
    â”‚   â”œâ”€â”€ supervisedTechnicians.ts # [113L] NÃ³mina estricta + TECH_ALIASES inicializado antes de buildTechMap
    â”‚   â”œâ”€â”€ modelRules.ts            # [129L] NormalizaciÃ³n de modelos ATM/terminales
    â”‚   â””â”€â”€ fuenteDeVerdad.ts        # [910L - MONOLITO] CatÃ¡logo maestro consolidado
    â”œâ”€â”€ types/index.ts               # [988L - MONOLITO] Contratos TS globales (a particionar en Etapa 7)
    â”œâ”€â”€ components/ui/               # Primitivos UI Sobria (< 150L c/u): SurfaceCard, KpiStatCard, StatusBadge, FilterToolbar, EmptyState, AppErrorBoundary
    â”œâ”€â”€ features/
    â”‚   â”œâ”€â”€ report-repository/       # Ingesta 100% web de los 22 reportes (< 235L c/u):
    â”‚   â”‚   â””â”€â”€ reportCatalog (116L), slotWorkbookUtils (141L), reportSlotProcessor (216L), browserSuspendidosProcessor (198L), browserAuxReportsProcessor (196L), ReportUploadGrid (228L), RepositoryHistoryPanel (180L), SupabaseConfigModal (186L)
    â”‚   â””â”€â”€ sla/                     # Motor oficial SLA TS, TR, Tiempo Excedido y Causalidades Web (< 245L c/u):
    â”‚       â””â”€â”€ slaMetricsEngine (188L), liveSlaStore (93L), slaRowHelpers (72L), SlaTsTrSummaryCards (207L), browserSlaCausalProcessor (243L)
    â”œâ”€â”€ services/                    # browserDatasetStore (104L), supabaseClient (109L), reportSyncService (237L),
    â”‚                                # authService (295L), stockProcessor (302L), excelProcessor (405L), hallAiService (584L)
    â””â”€â”€ components/                  # ReportRepository (303L), Header (269L), SidebarNavigation (317L) + vistas legadas (>300L):
        â””â”€â”€ SlaCausalidadesView, DashboardOperativoView, SlaMonitor, AnalisisPatagoniaView, ReferenceTablesView
```

## 3. Invariantes CrÃ­ticas (PROHIBIDO ROMPER)
1. **Fronteras y NÃ³mina Estricta (`reportRules.ts` + `supervisedTechnicians.ts`)**: Solo `PATAGONIA` y `SUROESTE` (`IN BAR`, `IN CIP`, `IN NQN`). Todos los reportes, selectores, rankings y tablas filtran **exclusivamente a los tÃ©cnicos a cargo del supervisor** (`Zonas TÃ©cnicos.xlsx`).
2. **MÃ©tricas Oficiales SLA TS, TR y Tiempo Excedido**:
   - `Cumplio SLA TS` (SoluciÃ³n) y `Cumplio SLA TR` (Respuesta): `0` = incumplido, `1` = cumplido, con **2 decimales** (Patagonia actual: **`90,66%` TS** [`5.467/6.030`] y **`84,59%` TR** [`5.101/6.030`]).
   - `Tiempo SLA Exededido`: valores `<= 0` son margen a favor (`0` excedido); solo valores `> 0` suman horas perdidas.
3. **Stock Fijo (`Stock Fijo Asignado.xls`)**: Procesar **Ãºnicamente columnas Aâ€“D** (`PN`, `BASESTOCK`, `TIPO`, `CANTMINIMA`), desestimando E+ y tÃ©cnicos forÃ¡neos.
4. **Persistencia Multi-PC**: Prohibido guardar datasets pesados en `localStorage` (`5 MB`); usar siempre `ReportSyncService` (`IndexedDB` + chunks en `operaciones_flowpro` de Supabase). Agenda soporta hasta `2.500` pedidos activos.
5. **Clasificación de pedidos (`src/core/orderClassification.ts`)**: RELEVAMIENTOS CASH TODAY = carga sí, reincidencia/SLA no. Capacitación/Config. cerradura/Instalación/INST = no es falla. TAD/PROSEGUR (CREADOPOR o CONCEPTOLLAMADA) = carga sí, SLA/reincidencia no, salvo MTM. Replicado en prompt HAL (reglas 11/11b/11c). Pendiente: scripts `.cjs` ETL y carga laboral.
6. **UX Sobria y Modularidad**: `.agents/rules/ui-sobria.md`, `tabular-nums` obligatorio y mÃ³dulos nuevos `< 300L` (`< 250L` en `src/features/`).

## 4. Deuda TÃ©cnica Activa (`Agent/PLAN_ACTIVO.md`)
1. **Payload Inicial (Etapa 3)**: Desacoplar fallbacks estÃ¡ticos de `src/data/` hacia `fetch('/data/<dataset>.json')`.
2. **Monolitos UI (Etapas 4â€“7)** y **Supabase Auth + RLS (Etapa 8)**.

