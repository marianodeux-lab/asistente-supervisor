# PLAN_ACTIVO.md — Hoja de Ruta por Sesiones (`< 6 KB` estricto)

> **Ejecución**: `1 Etapa = 1 ventana de chat nueva`. Al terminar: marca `[x]`, actualiza `Agent/CONTEXT.md` (`< 8 KB`) y haz prepend de máx. 6 líneas en `Agent/SESSIONS_LOG.md`. Al cerrar toda la Fase 1, archiva este archivo en `Agent/archive/`.

## Fase 1: Saneamiento Arquitectónico, Datos Escalables y UI Sobria

### [x] Etapa 0 — Arquitectura de Memoria Hot / Cold y Diagnóstico Base
- **Alcance**: Crear `AGENTS.md`, `Agent/CONTEXT.md`, `Agent/PLAN_ACTIVO.md`, `Agent/SESSIONS_LOG.md` y `Agent/archive/` + auditoría inicial sin tocar código de negocio.

### [x] Etapa 1 — Higiene de Repositorio, Pipeline Seguro y Reglas Bajo Demanda
- **Alcance**:
  1. `.gitignore`: excluir `.xlsx`/`.xls` crudos en raíz y `Reportes/` para frenar inflación del repo Git.
  2. `ACTUALIZAR_PORTAL.bat`: reemplazar `git add .` ciego por staging explícito (`public/data/`, `src/`, `scripts/`) y validar `%ERRORLEVEL%` en cada script ETL.
  3. Optimizar `public/avatars/PABLO FERNANDO IBAÑEZ.png` (4 MB → `< 250 KB`) y eliminar `canvas-confetti` de `package.json`.
  4. Crear reglas bajo demanda en `.agents/rules/ui-sobria.md` y `.agents/rules/etl-datos.md` (`< 2 KB` c/u).
- **Validación**: `npm run build` sin errores TS y `git status` libre de binarios Excel nuevos.

### [x] Etapa 2 — Sistema de Diseño Atómico: "UI Sobria Sin Estrés Visual" + Carga Modular de Reportes Oficiales
- **Alcance**:
  1. `src/index.css`: contraste WCAG AA, `tabular-nums` global en métricas/tablas, eliminar glows/gradientes saturados (`.glow-*`, `.kpi-gradient-gold`) en favor de bordes sutiles Slate/Teal.
  2. Crear primitivos reutilizables (`< 150 líneas` c/u) en `src/components/ui/`: `SurfaceCard.tsx`, `KpiStatCard.tsx`, `StatusBadge.tsx`, `FilterToolbar.tsx`, `EmptyState.tsx` (+ barrel `index.ts`).
  3. Refactor Strangler Fig de `ReportRepository.tsx` (`614L -> 265L`) en `src/features/report-repository/` (`< 250L` c/u) con botón individual y mensaje de confirmación validado para los **22 reportes oficiales** de la Fuente de Verdad.
- **Validación**: Compilación limpia (`npm run build`), primitivos `< 150 líneas` y submódulos `< 250 líneas`.

### [ ] Etapa 3 — Desacople de JSONs Pesados (`src/data/` → Fetch Tipado con Caché)
- **Alcance**:
  1. Crear `src/services/datasetLoader.ts` (`< 200 líneas`) con `fetch('/data/<dataset>.json')`, caché en memoria y deduplicación de requests.
  2. Desvincular del bundle JS (`src/data/`) los JSONs `> 500 KB` (`analisisTelcaData`, `cargaLaboralSemanalData`, `analisisSuspendidosData`, `reincidenciasData`, `baseInstaladaClientesData`, `analisisSlaData`, `telcaAtmDetailsMap`, `analisisSlaCausalidadesData`, `geoCoordinatesData`, `lunoToRepuestosMap`), sirviéndolos solo desde `public/data/`.
  3. Alinear scripts ETL en `scripts/` para no duplicar esos archivos en `src/data/`.
- **Validación**: Caída medible del peso de chunks JS en `dist/assets/` y carga intacta en todas las vistas.

### [ ] Etapa 4 — Refactor Modular + UI Sobria: `DashboardOperativoView` (1,818L)
- **Alcance**: Extraer KPIs, gráficos y paneles a `src/features/dashboard/` (`< 250 líneas` por archivo) usando primitivos de Etapa 2 y divulgación progresiva (resumen ejecutivo arriba, detalle bajo demanda).
- **Validación**: `0` archivos `>= 250 líneas` en `src/features/dashboard/`, paridad de métricas y `npm run build` OK.

### [ ] Etapa 5 — Refactor Modular + UI Sobria: `SlaMonitor` (2,067L) y `SlaCausalidadesView` (1,230L)
- **Alcance**: Descomponer ambas vistas en `src/features/sla/` (`< 250 líneas`/archivo) con tablas limpias `tabular-nums`, paginación/filtros compactos y respeto estricto a `SLA_VALID_CLOSURES` (`CEF`, `CEFIC`, `COMPL`).
- **Validación**: Invariantes SLA intactas y `npm run build` OK.

### [ ] Etapa 6 — Refactor Modular + UI Sobria: `AnalisisPatagoniaView` (2,217L) y `PreventivosManager` (1,650L)
- **Alcance**: Modularizar en `src/features/patagonia/` y `src/features/preventivos/` (`< 250 líneas`/archivo), consumiendo `MP_TASIS_THRESHOLDS` (`60m`/`40m`) y reglas `TELCA*`/`DERIV` exclusivamente desde `src/core/reportRules.ts`.
- **Validación**: Cero umbrales duplicados, menor densidad visual por pantalla y `npm run build` OK.

### [ ] Etapa 7 — Partición de `ReferenceTablesView` (2,655L) y `src/types/` (953L)
- **Alcance**: Dividir `ReferenceTablesView` en submódulos por catálogo bajo `src/features/reference-tables/` (`< 250 líneas` c/u) y segmentar `src/types/` por dominio (`tickets.ts`, `sla.ts`, `stock.ts`, `auth.ts`) con re-export en `src/types/index.ts`.
- **Validación**: Orquestador `< 180 líneas` y `tsc --noEmit` en verde.

### [ ] Etapa 8 — Endurecimiento de Seguridad: Supabase Auth + RLS
- **Alcance**: Migrar `src/services/authService.ts` de `localStorage` SHA-256 a **Supabase Auth** real, activar políticas **RLS** en `operaciones_flowpro` y proteger datasets sensibles frente a acceso anónimo directo.
- **Validación**: Flujo de login/roles validado contra Supabase Auth y script SQL RLS documentado.
