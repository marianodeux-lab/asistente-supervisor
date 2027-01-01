# CONTEXT.md — Memoria Caliente del Proyecto (`< 8 KB` estricto)

> **Última sincronización**: 2027-01-01 | **Fase**: Fase 0 completada (`11/11` puntos Word: Lotes 0A, 0B y 0C — SLA `CEF/CEFIC/COMPL` + `Sólo COMPL`, segmentadores SLA/Call Rate, cruce `Buzón -1` e Historial Clínico × `MP Cerrados`) | **Próxima Etapa**: `Etapa 3` en `Agent/PLAN_ACTIVO.md`

## 1. Resumen y Stack Vigente
Portal ejecutivo de supervisión técnica regional (**Flow Pro — Patagonia & Suroeste**) para monitoreo de SLA (TS y TR), agenda diaria, reincidencias de campo, preventivos (MP), call rate mensual, carga operativa/laboral, base instalada y auditoría de stock.
- **Frontend**: React `19.2`, TypeScript `7.0`, Vite `8.2`, Tailwind CSS `4.3` (`@tailwindcss/vite`).
- **Visualización**: `recharts` `3.10`, `leaflet` `1.9`, `lucide-react` `1.41`.
- **Datos / Cloud Multi-PC**:
  - **100% Web Multi-PC (`22/22 botones LIVE_PANEL`)**: Ingesta multi-hoja (`slotWorkbookUtils.ts`), cruce causal SLA depurado, `buzon_movimientos_activo` sin sufijo `-1`, `mp_cerrados_activo`, radar 30d y catálogos mensuales persistidos en **`IndexedDB`** (`browserDatasetStore.ts`) y **`Supabase`** (`operaciones_flowpro` con particionado `> 1.4 MB` + `historial_cargas`).
  - **ETL Offline Opcional**: `scripts/*.cjs` + `ACTUALIZAR_PORTAL.bat` (`public/data/baseInstaladaMensual2026.json` vía `fetch`).
- **Deploy**: GitHub (`main`) → Vercel estático (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` o configuración runtime en modal de nube).

## 2. Mapa Vivo de Arquitectura y Módulos
```text
d:\Asistente Supervisor\
├── AGENTS.md                        # Constitución global (< 4 KB)
├── Agent/                           # Memoria Hot/Cold (CONTEXT, PLAN_ACTIVO, SESSIONS_LOG, archive/)
├── .agents/rules/                   # Reglas bajo demanda (< 2 KB c/u): ui-sobria, etl-datos, production-commands
├── ACTUALIZAR_PORTAL.bat            # Pipeline ETL offline opcional (7 pasos con control %ERRORLEVEL%)
├── scripts/                         # ETL CommonJS (.cjs) sincronizados con reglas SLA, Buzón -1 y MP Cerrados
└── src/
    ├── main.tsx                     # [16L] Bootstrap raíz con AppErrorBoundary + auto-recovery vite:preloadError
    ├── App.tsx                      # [557L] Shell raíz, enlaces rápidos Header->Agenda e hidratación multi-PC
    ├── index.css                    # [154L] Tokens WCAG AA Slate/Teal, tabular-nums global, cero glows
    ├── core/                        # Reglas canónicas de dominio
    │   ├── reportRules.ts           # [146L] SINGLE SOURCE OF TRUTH: cierres SLA (TODOS_SLA/SOLO_COMPL), zonas, MP
    │   ├── supervisedTechnicians.ts # [113L] Nómina estricta + TECH_ALIASES inicializado antes de buildTechMap
    │   ├── orderClassification.ts   # [60L] Clasificación Relevamientos / Instalación / TAD-PROSEGUR
    │   ├── modelRules.ts            # [129L] Normalización de modelos ATM/terminales
    │   └── fuenteDeVerdad.ts        # [910L - MONOLITO] Catálogo maestro consolidado
    ├── types/index.ts               # [1028L - MONOLITO] Contratos TS globales (a particionar en Etapa 7)
    ├── components/ui/               # Primitivos UI Sobria (< 150L c/u): SurfaceCard, KpiStatCard, StatusBadge, FilterToolbar, EmptyState, AppErrorBoundary
    ├── features/
    │   ├── agenda/                  # Alcance supervisado, fusión 4 reportes + Asignados, Auditoría Instalación y cruce Buzón (< 248L c/u)
    │   ├── analisis-atenciones/     # Buscador exclusivo N° ATM y Tiempo Cierre Alta->Fin (< 180L)
    │   ├── call-rate/               # Call Rate mensual, segmentador Negocio en Planta, Zona/Técnico en Fabricante y Carga Operativa (< 246L c/u)
    │   ├── carga-laboral/           # Semana ISO real, viaje km*0.0118, Zona Local exacta y UI Sobria (< 225L c/u)
    │   ├── preventivos/             # Plan de Preventivos, Radar CTD y cruce Historial Clínico × MP Cerrados (< 248L c/u)
    │   ├── report-repository/       # Ingesta multi-hoja 22 slots, buzonCrossLookup (-1) y mp_cerrados_activo (< 247L c/u)
    │   └── sla/                     # Motor SLA depurado (CEF/CEFIC/COMPL + Sólo COMPL), segmentadores globales y KPIs dinámicos (< 245L c/u)
    ├── services/                    # browserDatasetStore, supabaseClient, reportSyncService, authService, stockProcessor, excelProcessor, hallAiService
    └── components/                  # CargaLaboralView (88L), CallRateAnalytics (163L), PreventivosManager (176L), ChronicDetailModal (281L), Header (295L), ReportRepository (303L) + vistas legadas (>300L)
```

## 3. Invariantes Críticas (PROHIBIDO ROMPER)
1. **Fronteras y Nómina Estricta (`reportRules.ts` + `supervisedTechnicians.ts`)**: Solo `PATAGONIA` y `SUROESTE` (`IN BAR`, `IN CIP`, `IN NQN`). Todos los módulos filtran **exclusivamente a los técnicos a cargo del supervisor**.
2. **Frontera y Depuración de Reportes (Suspendidos vs SLA)**:
   - **`Análisis Atenciones` y `Carga Operativa / Service Calls`** surgen de `Reporte Suspendidos` (`COMPL`/`PPR`/`PCSI`/`PCCV`) + `TELCA`.
   - **`Auditoría SLA & Causalidades` y `% SLA TS/TR`** consultan **exclusivamente** `Reporte SLA` descartando `TELCA*` y todo cierre fuera de `['CEF','CEFIC','COMPL']`, exigiendo técnico supervisado (modo default `CEF+CEFIC+COMPL` y modo `Sólo COMPL`).
3. **Trazabilidad Cruzada (`buzonCrossLookup.ts` + `useChronicClinicalCrossData.ts`)**:
   - **Buzón de Movimientos**: normalizar `pedido.replace(/-\d+$/, '').split('-')[0].trim()` (`101243432-1 -> 101243432`) impactando en Historial del Equipo (`Repuestos`), Suspendidos (`Utiliza Repuesto`) y SLA.
   - **MP Cerrados & MTM**: persistir en `mp_cerrados_activo` y cruzar por `lunosMatchCanonical` (sin ceros iniciales: `004925000970` ≡ `4925000970`) + pedidos `MTM` cerrados en Suspendidos.
4. **Stock Fijo (`Stock Fijo Asignado.xls`)**: Procesar **únicamente columnas A–D** (`PN`, `BASESTOCK`, `TIPO`, `CANTMINIMA`).
5. **Clasificación de pedidos (`orderClassification.ts`)**: RELEVAMIENTOS CASH TODAY, Instalación/Capacitación/Config. cerradura y TAD/PROSEGUR (salvo MTM) suman en **Carga Operativa**, pero **NO** cuentan como falla para Call Rate, Reincidencias ni SLA.
6. **UX Sobria y Modularidad**: `.agents/rules/ui-sobria.md`, `tabular-nums` obligatorio y módulos nuevos `< 300L` (`< 250L` en `src/features/`).

## 4. Prioridad Activa (`Agent/PLAN_ACTIVO.md`)
1. **Fase 0 Completada (`11/11` correcciones operativas Word cerradas)**.
2. **Fase 1 Saneamiento (Etapas 3–8)**:
   - **Etapa 3 (Próxima)**: Desacople de JSONs pesados (`src/data/` → `fetch('/data/<dataset>.json')` con caché en `datasetLoader.ts`).
   - **Etapas 4–7**: Refactor modular + UI Sobria de vistas legadas (`DashboardOperativoView`, `SlaMonitor`/`SlaCausalidadesView`, `AnalisisPatagoniaView`, `ReferenceTablesView` y `src/types/`).
   - **Etapa 8**: Supabase Auth + RLS en `operaciones_flowpro`.
