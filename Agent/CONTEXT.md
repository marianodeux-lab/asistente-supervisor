# CONTEXT.md — Memoria Caliente del Proyecto (`< 8 KB` estricto)

> **Última sincronización**: 2026-12-23 | **Fase**: Estabilización Arquitectónica y UI Sobria | **Próxima Etapa**: `Etapa 3` en `Agent/PLAN_ACTIVO.md`

## 1. Resumen y Stack Vigente
Portal ejecutivo de supervisión técnica regional (**Flow Pro — Patagonia & Suroeste**) para monitoreo de SLA, agenda diaria, reincidencias de campo, preventivos (MP), call rate, carga laboral, base instalada y auditoría de stock.
- **Frontend**: React `19.2`, TypeScript `7.0`, Vite `8.2`, Tailwind CSS `4.3` (`@tailwindcss/vite`).
- **Visualización**: `recharts` `3.10`, `leaflet` `1.9`, `lucide-react` `1.41`.
- **Datos / Cloud**: `@supabase/supabase-js` `2.116` (tablas `operaciones_flowpro`, `historial_cargas`) + ingesta validada en navegador por botón oficial (`22 reportes`) + pipeline ETL local en Node.js (`scripts/*.cjs` con `xlsx` `0.18.5`) vía `ACTUALIZAR_PORTAL.bat`.
- **Deploy**: GitHub (`main`) → Vercel estático.
- **Variables de Entorno** (`.env.local` / `.env.example`, **sin secretos en repo**):
  - `VITE_SUPABASE_URL` — Endpoint HTTPS del proyecto Supabase.
  - `VITE_SUPABASE_ANON_KEY` — Public anon key (con override opcional en `localStorage`: `stp_supabase_url_override` / `stp_supabase_anon_override`).

## 2. Mapa Vivo de Arquitectura y Módulos
```text
d:\Asistente Supervisor\
├── AGENTS.md                        # Constitución global (< 4 KB)
├── Agent/                           # Memoria Hot/Cold (CONTEXT, PLAN_ACTIVO, SESSIONS_LOG, archive/)
├── .agents/rules/                   # Reglas bajo demanda (< 2 KB c/u): ui-sobria, etl-datos, production-commands
├── ACTUALIZAR_PORTAL.bat            # Pipeline seguro: 5 ETL Node (%ERRORLEVEL%) -> build -> git add explícito
├── Reportes/                        # 22 insumos Excel oficiales locales (ignorados en Git; NO leer)
├── scripts/                         # ETL CommonJS (.cjs) que cruzan Excel pesados y emiten JSONs
├── public/data/                     # JSONs pesados servidos estáticamente (~45 MB total)
└── src/
    ├── App.tsx                      # [486L] Shell principal, estado raíz, lazy tabs y sincronización nube
    ├── index.css                    # [154L] Tokens WCAG AA Slate/Teal, tabular-nums global, cero glows
    ├── core/                        # Reglas canónicas de dominio
    │   ├── reportRules.ts           # [155L] SINGLE SOURCE OF TRUTH: cierres, zonas, reincidencias, MP
    │   ├── modelRules.ts            # [129L] Normalización de modelos ATM/terminales
    │   └── fuenteDeVerdad.ts        # [910L - MONOLITO] Catálogo maestro consolidado
    ├── types/index.ts               # [953L - MONOLITO] Contratos TS globales (a particionar en Etapa 7)
    ├── components/ui/               # Primitivos UI Sobria (< 150L c/u):
    │   └── SurfaceCard (65L), KpiStatCard (90L), StatusBadge (59L), FilterToolbar (76L), EmptyState (37L), index (10L)
    ├── features/
    │   └── report-repository/       # Catálogo e ingesta por botón de los 22 reportes (< 250L c/u):
    │       ├── reportCatalog.ts (106L)          # 22 reportes oficiales en 5 grupos operativos
    │       ├── slotWorkbookUtils.ts (90L)       # Lectura segura XLSX, validación de headers y estado local
    │       ├── reportSlotProcessor.ts (231L)    # Ingesta en vivo (Agenda/Stock/MP/Zonas) + auditoría histórica
    │       ├── ReportUploadGrid.tsx (228L)      # Grilla sobria de 22 botones con confirmación inmediata
    │       ├── RepositoryHistoryPanel.tsx (180L)# Versiones en sesión e historial auditado Supabase/local
    │       └── SupabaseConfigModal.tsx (126L)   # Modal sobrio de conexión a Supabase
    ├── services/                    # supabaseClient (109L), reportSyncService (224L), stockProcessor (277L),
    │                                # authService (295L), excelProcessor (410L), hallAiService (584L)
    ├── utils/                       # avatarUtils (78L), geoUtils (119L), formatters (360L)
    ├── data/                        # [DEUDA Etapa 3] ~58 MB JSONs aún importados en bundle Vite
    └── components/                  # ReportRepository.tsx (265L, refactorizado) + vistas legadas (>300L):
        ├── Header (269L), SidebarNavigation (319L), TabNavigation (150L), CallRateAnalytics (164L)
        ├── DespachosRepuestosView (410L), TechnicianDailyAgendaModal (456L), HallAiAssistantModal (473L)
        ├── AuthModal (509L), MapaAgendaDiaria (577L), RecurrenceRadar (610L), StockAuditoriaView (642L)
        ├── TicketDetailModal (725L), CargaLaboralView (865L), BaseInstaladaView (946L)
        ├── SlaCausalidadesView (1230L), PreventivosManager (1650L), DashboardOperativoView (1818L)
        └── SlaMonitor (2067L), AnalisisPatagoniaView (2217L), ReferenceTablesView (2655L)
```

## 3. Invariantes Críticas (PROHIBIDO ROMPER)
1. **Fronteras Regionales (`reportRules.ts`)**: Solo competen `PATAGONIA` y `SUROESTE`. En Suroeste **solo** entran `IN BAR` (Bariloche), `IN CIP` (Cipolletti) e `IN NQN` (Neuquén).
2. **Códigos de Cierre**:
   - **SLA válido**: únicamente `CEF`, `CEFIC`, `COMPL`.
   - **Remotos (`TELCA`, `TELCA2`, `TELCA3`, `TELFA`, `MONITOREO`)** y **Derivaciones (`DERIV`)**: excluidos de Suspendidos y de métricas de visitas presenciales de campo.
3. **Radar de Reincidencias (30 días)**: Exclusivamente visitas presenciales con técnico asignado (`>= 3` Crítico, `2` Advertencia).
4. **Desvíos MP (`TASIS`)**: `< 60 min` para `ATM`/`GLORY`/`CIMA`, y `< 40 min` para `SNBC`.
5. **Stock Fijo (`Stock Fijo Asignado.xls`)**: Procesar únicamente columnas A–D (`PN`, `BASESTOCK`, `TIPO`, `CANTMINIMA`) para los 19 técnicos supervisados.
6. **UX Sobria y Modularidad**: Consultar `.agents/rules/ui-sobria.md`. Reutilizar `src/components/ui/`, `tabular-nums` obligatorio y todo módulo nuevo `< 300 líneas` (`< 250` en `src/features/`).

## 4. Arquitectura de Carga de los 22 Reportes Oficiales (`ReportRepository`)
- **Impacto en Vivo (`LIVE_PANEL`, 12 botones)**: Agenda Diaria (`Asignados.xls`, `Pendientes Patagonia.xls`, `Pendientes Suroeste.xls`, `Adicionales.xls`, `Adicionales Suroeste.xls`), Stock (`Stock Deuda.xls`, `Stock Tecnico.xls`, `Stock Fijo Asignado.xls`), Preventivos abiertos (`MP Pendientes Patagonia/Suroeste/Bariloche.xls`) y `Zonas Técnicos.xlsx` actualizan el estado en memoria de `App.tsx` y sincronizan en Supabase.
- **Auditoría Estructural + Cruce ETL (`AUDIT_AND_ETL`, 10 botones)**: `MP Cerrados` (Patagonia/Suroeste), `Reporte Sla` (Patagonia/Suroeste), `Reporte Suspendidos` (Patagonia/Suroeste), `Informe Stock Semanal`, `Reporte Buzon Movimientos`, `Base Instalada Mensual` y `Master LP` validan columnas e invariantes de `reportRules.ts` en navegador con confirmación e historial sin desbordar `localStorage` (`5 MB`); los cruces profundos (~45 MB en `public/data/`) se regeneran localmente con `ACTUALIZAR_PORTAL.bat`.

## 5. Deuda Técnica Activa (`Agent/PLAN_ACTIVO.md`)
1. **Payload (Etapa 3)**: Desacoplar ~58 MB de JSONs pesados de `src/data/` hacia `fetch('/data/<dataset>.json')` con caché en `src/services/datasetLoader.ts`.
2. **Monolitos UI (Etapas 4–7)**: Modularizar vistas de `1,230–2,655` líneas usando `src/components/ui/`.
3. **Seguridad (Etapa 8)**: Migrar `authService.ts` a Supabase Auth + RLS.
