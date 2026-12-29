# CONTEXT.md — Memoria Caliente del Proyecto (`< 8 KB` estricto)

> **Última sincronización**: 2026-12-29 | **Fase**: Calibración Oficial SLA TS/TR, Stock Fijo A–D y Nómina Supervisada | **Próxima Etapa**: `Etapa 3` en `Agent/PLAN_ACTIVO.md`

## 1. Resumen y Stack Vigente
Portal ejecutivo de supervisión técnica regional (**Flow Pro — Patagonia & Suroeste**) para monitoreo de SLA (TS y TR), agenda diaria, reincidencias de campo, preventivos (MP), call rate, carga laboral, base instalada y auditoría de stock.
- **Frontend**: React `19.2`, TypeScript `7.0`, Vite `8.2`, Tailwind CSS `4.3` (`@tailwindcss/vite`).
- **Visualización**: `recharts` `3.10`, `leaflet` `1.9`, `lucide-react` `1.41`.
- **Datos / Cloud**: `@supabase/supabase-js` `2.116` (`operaciones_flowpro`, `historial_cargas`) + ingesta validada en navegador por botón oficial (`22 reportes`) + pipeline ETL local en Node.js (`scripts/*.cjs` con `xlsx` `0.18.5`) vía `ACTUALIZAR_PORTAL.bat`.
- **Deploy**: GitHub (`main`) → Vercel estático.
- **Variables de Entorno** (`.env.local` / `.env.example`, **sin secretos en repo**): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.

## 2. Mapa Vivo de Arquitectura y Módulos
```text
d:\Asistente Supervisor\
├── AGENTS.md                        # Constitución global (< 4 KB)
├── Agent/                           # Memoria Hot/Cold (CONTEXT, PLAN_ACTIVO, SESSIONS_LOG, archive/)
├── .agents/rules/                   # Reglas bajo demanda (< 2 KB c/u): ui-sobria, etl-datos, production-commands
├── ACTUALIZAR_PORTAL.bat            # Pipeline seguro: 5 ETL Node (%ERRORLEVEL%) -> build -> git add explícito
├── Reportes/                        # 22 insumos Excel oficiales locales (ignorados en Git; NO leer)
├── scripts/                         # ETL CommonJS (.cjs) que cruzan Excel pesados y emiten JSONs
├── public/data/                     # JSONs pesados servidos estáticamente
└── src/
    ├── App.tsx                      # [486L] Shell principal, estado raíz, lazy tabs y sincronización nube
    ├── index.css                    # [154L] Tokens WCAG AA Slate/Teal, tabular-nums global, cero glows
    ├── core/                        # Reglas canónicas de dominio
    │   ├── reportRules.ts           # [155L] SINGLE SOURCE OF TRUTH: cierres, zonas, reincidencias, MP
    │   ├── supervisedTechnicians.ts # [99L] Nómina estricta de técnicos supervisados (Zonas Técnicos)
    │   ├── modelRules.ts            # [129L] Normalización de modelos ATM/terminales
    │   └── fuenteDeVerdad.ts        # [910L - MONOLITO] Catálogo maestro consolidado
    ├── types/index.ts               # [988L - MONOLITO] Contratos TS globales (a particionar en Etapa 7)
    ├── components/ui/               # Primitivos UI Sobria (< 150L c/u): SurfaceCard, KpiStatCard, StatusBadge, FilterToolbar, EmptyState
    ├── features/
    │   ├── report-repository/       # Catálogo e ingesta por botón de los 22 reportes (< 220L c/u):
    │   │   └── reportCatalog (116L), slotWorkbookUtils (133L), reportSlotProcessor (206L), ReportUploadGrid (228L), RepositoryHistoryPanel (180L), SupabaseConfigModal (126L)
    │   └── sla/                     # Motor oficial SLA TS (Solución), TR (Respuesta) y Tiempo Excedido (< 210L c/u):
    │       └── slaMetricsEngine (190L), liveSlaStore (93L), slaRowHelpers (72L), SlaTsTrSummaryCards (209L)
    ├── services/                    # supabaseClient (109L), reportSyncService (224L), stockProcessor (302L),
    │                                # authService (295L), excelProcessor (405L), hallAiService (584L)
    ├── utils/                       # avatarUtils (78L), geoUtils (119L), formatters (360L)
    ├── data/                        # [DEUDA Etapa 3] JSONs estáticos generados por ETL
    └── components/                  # ReportRepository (265L), Header (269L), SidebarNavigation (317L) + vistas legadas (>300L):
        └── SlaCausalidadesView (1258L), DashboardOperativoView (1934L), SlaMonitor (2067L), AnalisisPatagoniaView (2290L), ReferenceTablesView (2655L)
```

## 3. Invariantes Críticas (PROHIBIDO ROMPER)
1. **Fronteras y Nómina Estricta (`reportRules.ts` + `supervisedTechnicians.ts`)**: Solo competen `PATAGONIA` y `SUROESTE` (`IN BAR`, `IN CIP`, `IN NQN`). En todos los reportes, selectores, rankings y tablas **solo deben figurar los técnicos a cargo del supervisor** (`Zonas Técnicos.xlsx` / `zonasTecnicosReferencia.json`, actualmente 20 técnicos; cero líderes/técnicos foráneos).
2. **Métricas Oficiales SLA TS, TR y Tiempo Excedido (`Reporte Sla Patagonia/Suroeste`)**:
   - **TS (Tiempo de Solución)** y **TR (Tiempo de Respuesta)** se determinan por `Cumplio SLA TS` y `Cumplio SLA TR` (`0` = no cumplido, `1` = cumplido), expresados con **2 decimales** (ej. Patagonia oficial: **`90,66%` TS** [`5.467/6.030`] y **`84,59%` TR** [`5.101/6.030`]).
   - **Tiempo Excedido**: determinado por `Tiempo SLA Exededido` (valores negativos como `-11:33:23` son margen a favor => `0` excedido; solo valores `> 0` suman tiempo SLA perdido).
   - El KPI regional oficial refleja el universo íntegro de la planilla (`slaOficial`), mientras las filas/tablas/selectores filtran estrictamente a los técnicos supervisados.
3. **Stock Fijo (`Stock Fijo Asignado.xls`)**: Leer **únicamente columnas A–D** (`PN`, `BASESTOCK`, `TIPO`, `CANTMINIMA`), desestimando columnas E+ (`UNIDADES`, `DIFERENCIA`, etc.) y filtrando estrictamente a los técnicos supervisados.
4. **Suspendidos, Reincidencias y MP**: Excluir `TELCA*`, `MONITOREO` y `DERIV` de Suspendidos/visitas de campo; Reincidencias 30d solo visitas presenciales (`>= 3` Crítico, `2` Advertencia); Desvíos MP `TASIS` (`< 60m` ATM/Glory/CIMA, `< 40m` SNBC).
5. **UX Sobria y Modularidad**: Consultar `.agents/rules/ui-sobria.md`. `tabular-nums` obligatorio y todo módulo nuevo `< 300 líneas` (`< 250` en `src/features/`).

## 4. Deuda Técnica Activa (`Agent/PLAN_ACTIVO.md`)
1. **Payload (Etapa 3)**: Desacoplar JSONs pesados de `src/data/` hacia `fetch('/data/<dataset>.json')` con caché en `src/services/datasetLoader.ts`.
2. **Monolitos UI (Etapas 4–7)**: Modularizar vistas de `1,250–2,655` líneas usando `src/components/ui/`.
3. **Seguridad (Etapa 8)**: Migrar `authService.ts` a Supabase Auth + RLS.
