# CONTEXT.md — Memoria Caliente del Proyecto (`< 8 KB` estricto)

> **Última sincronización**: 2026-12-23 | **Fase**: Estabilización Arquitectónica y UI Sobria | **Próxima Etapa**: `Etapa 2` en `Agent/PLAN_ACTIVO.md`

## 1. Resumen y Stack Vigente
Portal ejecutivo de supervisión técnica regional (**Flow Pro — Patagonia & Suroeste**) para monitoreo de SLA, agenda diaria, reincidencias de campo, preventivos (MP), call rate, carga laboral, base instalada y auditoría de stock.
- **Frontend**: React `19.2`, TypeScript `7.0`, Vite `8.2`, Tailwind CSS `4.3` (`@tailwindcss/vite`).
- **Visualización**: `recharts` `3.10`, `leaflet` `1.9`, `lucide-react` `1.41` (`canvas-confetti` eliminado por UI sobria).
- **Datos / Cloud**: `@supabase/supabase-js` `2.116` (tabla `operaciones_flowpro`) + pipeline ETL local offline en Node.js (`scripts/*.cjs` con `xlsx` `0.18.5`) orquestado por `ACTUALIZAR_PORTAL.bat` con control `%ERRORLEVEL%` y staging explícito.
- **Deploy**: GitHub (`main`) → Vercel estático.
- **Variables de Entorno** (`.env.local` / `.env.example`, **sin secretos en repo**):
  - `VITE_SUPABASE_URL` — Endpoint HTTPS del proyecto Supabase.
  - `VITE_SUPABASE_ANON_KEY` — Public anon key (con override opcional en `localStorage`: `stp_supabase_url_override` / `stp_supabase_anon_override`).

## 2. Mapa Vivo de Arquitectura y Módulos
```text
d:\Asistente Supervisor\
├── AGENTS.md                        # Constitución global (< 4 KB)
├── Agent/                           # Memoria Hot/Cold (CONTEXT, PLAN_ACTIVO, SESSIONS_LOG, archive/)
├── .agents/rules/                   # Reglas bajo demanda (< 2 KB c/u):
│   ├── ui-sobria.md                 # Paleta Slate/Teal, WCAG AA, tabular-nums, divulgación progresiva
│   ├── etl-datos.md                 # Invariantes reportRules, higiene Excel/JSON y pipeline seguro
│   └── always-provide-production-commands.md
├── ACTUALIZAR_PORTAL.bat            # Pipeline seguro: 5 ETL Node (%ERRORLEVEL%) -> build -> git add explícito
├── Reportes/                        # Inputs Excel crudos locales (ignorados en .gitignore; NO leer)
├── scripts/                         # ETL CommonJS (.cjs) que cruzan Excel y emiten JSONs
│   ├── process_all_reports_deep.cjs       # [MONOLITO 1274L] Cruce maestro diario
│   ├── process_sla_causalidades.cjs       # [669L] Auditoría causalidades SLA
│   ├── regenerate_agenda_control_inicio.cjs # [582L] Agenda diaria y control inicio
│   ├── process_analisis_patagonia.cjs     # [552L] Maestro Patagonia 2026
│   └── process_informe_stock_semanal.cjs  # [200L] Stock fijo, consumibles y regional
├── public/data/                     # JSONs pesados servidos estáticamente (~45 MB total)
└── src/
    ├── App.tsx                      # [479L] Shell principal, estado raíz, lazy tabs y modales
    ├── index.css                    # [194L] Tokens CSS Slate/Teal y utilidades base (a pulir en Etapa 2)
    ├── core/                        # Reglas canónicas de dominio
    │   ├── reportRules.ts           # [155L] SINGLE SOURCE OF TRUTH: cierres, zonas, reincidencias, MP
    │   ├── modelRules.ts            # [129L] Normalización de modelos ATM/terminales
    │   └── fuenteDeVerdad.ts        # [910L - MONOLITO] Catálogo maestro consolidado
    ├── types/index.ts               # [953L - MONOLITO] Contratos TS globales (Ticket, Cronico, SLA, Stock, Auth)
    ├── services/
    │   ├── supabaseClient.ts        # [109L] Singleton Supabase + test conexión
    │   ├── reportSyncService.ts     # [224L] Sincronización con tabla operaciones_flowpro
    │   ├── stockProcessor.ts        # [277L] Procesador de stock en cliente
    │   ├── authService.ts           # [295L] Auth local (localStorage SHA-256 — deuda seguridad)
    │   ├── excelProcessor.ts        # [410L] Ingesta Excel en navegador
    │   └── hallAiService.ts         # [584L] Asistente consultivo local HAL/Hall
    ├── utils/                       # avatarUtils.ts (78L), geoUtils.ts (119L), formatters.ts (360L)
    ├── data/                        # [DEUDA] ~58 MB de JSONs empacados/importados por Vite
    └── components/                  # Vistas y modales (ALERTA MONOLITOS > 300L):
        ├── Header.tsx (269L), SidebarNavigation.tsx (319L), TabNavigation.tsx (150L), CallRateAnalytics.tsx (164L)
        ├── DespachosRepuestosView.tsx (410L), TechnicianDailyAgendaModal.tsx (456L), HallAiAssistantModal.tsx (473L)
        ├── AuthModal.tsx (509L), MapaAgendaDiaria.tsx (577L), RecurrenceRadar.tsx (610L), ReportRepository.tsx (614L)
        ├── StockAuditoriaView.tsx (642L), TicketDetailModal.tsx (725L), CargaLaboralView.tsx (865L), BaseInstaladaView.tsx (946L)
        ├── SlaCausalidadesView.tsx (1230L), PreventivosManager.tsx (1650L), DashboardOperativoView.tsx (1818L)
        └── SlaMonitor.tsx (2067L), AnalisisPatagoniaView.tsx (2217L), ReferenceTablesView.tsx (2655L)
```

## 3. Modelos de Datos Clave (`src/types/index.ts`)
- **Operación Diaria**: `Ticket` (agenda/SLA activo), `CtdDemoradoItem`, `CargaLaboralState`, `TecnicoInfo`, `ZonaInfo`.
- **Calidad y Campo**: `EquipoCronico` (reincidencias LUNO 30d), `PreventivosState` (`TASIS`), `CallRateState` + `CallRateBenchmark`.
- **Logística y Parque**: `DespachoItem`, `RepuestosState`, `StockFijoItem`, `StockRegionalItem`, `SolicitudesStockState`, `StockAuditoriaState`, `BaseInstaladaClienteRow`, `ModeloMpcrItem`.
- **Acceso**: `UserAccount` (roles: `ADMIN`, `SUPERVISOR_LIDER`, etc.).

## 4. Invariantes Críticas (PROHIBIDO ROMPER)
1. **Fronteras Regionales (`reportRules.ts`)**: Solo competen `PATAGONIA` y `SUROESTE`. En Suroeste **solo** entran las zonas `IN BAR` (Bariloche), `IN CIP` (Cipolletti) e `IN NQN` (Neuquén).
2. **Semántica de Códigos de Cierre**:
   - **SLA válido**: únicamente `CEF`, `CEFIC`, `COMPL`.
   - **Remotos (`TELCA`, `TELCA2`, `TELCA3`, `TELFA`, `MONITOREO`)**: tab exclusiva; **excluidos** de Suspendidos y de métricas de visitas técnicas presenciales (aplican solo a Cash Today como dato complementario).
   - **Derivaciones (`DERIV`)**: atención de Monitoreo derivada a visita presencial; **excluida** de Suspendidos.
3. **Radar de Reincidencias (30 días)**: Cuenta **exclusivamente visitas presenciales de campo con técnico asignado** (`>= 3` Crítico, `2` Advertencia).
4. **Desvíos MP (`TASIS`)**: Tiempo insuficiente en sitio `< 60 min` para `ATM`/`GLORY`/`CIMA`, y `< 40 min` para `SNBC`.
5. **UX Sobria Sin Estrés Visual**: Consultar `.agents/rules/ui-sobria.md`. Prohibido colores estridentes, glows, confetti o tarjetas sobrecargadas; obligatorio `tabular-nums` y divulgación progresiva.
6. **Higiene de Contexto y Código**: Ningún archivo nuevo `>= 300 líneas`. Prohibido leer JSONs de `src/data/` o `public/data/`. Respetar `.agents/rules/always-provide-production-commands.md`.

## 5. Estado Actual y Deuda Técnica Priorizada
- **Completado**:
  - **Etapa 0**: Memoria Hot/Cold configurada.
  - **Etapa 1**: `.gitignore` blinda `.xlsx`/`.xls` nuevos y `Reportes/`; `ACTUALIZAR_PORTAL.bat` usa staging explícito y `%ERRORLEVEL%`; avatar `PABLO FERNANDO IBAÑEZ.png` en `219 KB`; `canvas-confetti` eliminado; reglas `ui-sobria.md` y `etl-datos.md` activas. *(48 binarios históricos siguen en índice Git hasta ejecutar `git rm --cached`).*
- **Deuda activa (`Agent/PLAN_ACTIVO.md`)**:
  1. **UI Atómica (Etapa 2)**: Limpiar `.glow-*`/`.kpi-gradient-gold` en `src/index.css` y crear primitivos en `src/components/ui/`.
  2. **Payload (Etapa 3)**: ~58 MB JSON en `src/data/` duplicados con `public/data/`.
  3. **Monolitos UI (Etapas 4–7)**: 6 vistas de 1,230–2,655 líneas.
  4. **Seguridad (Etapa 8)**: Migrar `authService.ts` a Supabase Auth + RLS.
- **Próximo paso**: Ejecutar **Etapa 2** de `Agent/PLAN_ACTIVO.md`.
