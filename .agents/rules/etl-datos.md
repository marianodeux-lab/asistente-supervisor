# Regla de Dominio: Pipeline ETL, Reglas de Negocio y Datos (`< 2 KB`)

Aplicar obligatoriamente al tocar `scripts/*.cjs`, `ACTUALIZAR_PORTAL.bat`, `src/core/reportRules.ts`, `excelProcessor.ts` o `datasetLoader.ts`.

## 1. Fuente Única de Verdad (`src/core/reportRules.ts`)
Prohibido duplicar o alterar umbrales y códigos fuera de `reportRules.ts`:
- **Fronteras**: solo `PATAGONIA` y `SUROESTE` (en Suroeste únicamente `IN BAR`, `IN CIP`, `IN NQN`).
- **SLA válido**: exclusivamente `CEF`, `CEFIC`, `COMPL`.
- **Remotos y Derivaciones**: `TELCA`, `TELCA2`, `TELCA3`, `TELFA`, `MONITOREO` y `DERIV` quedan excluidos de Suspendidos y de métricas de visitas presenciales de campo.
- **Reincidencias (30d)**: computan **solo visitas presenciales con técnico asignado** (`>= 3` Crítico, `2` Advertencia).
- **Desvío MP (`TASIS`)**: `< 60 min` en `ATM`/`GLORY`/`CIMA` y `< 40 min` en `SNBC`.

## 2. Higiene de Insumos, Bundle y Contexto
- **Excel locales**: `Reportes/` y `*.xlsx`/`*.xls` son insumos offline; prohibido subirlos a Git o leerlos desde el agente.
- **Token Shield**: prohibido leer `src/data/*.json` o `public/data/*.json` completos (máx. 30 líneas para auditar estructura; consultar `src/types/`).
- **Desacople de Bundle**: todo JSON pesado (`> 500 KB`) debe servirse estáticamente desde `public/data/` vía `fetch` tipado con caché, sin `import` estático en el bundle JS de Vite.

## 3. Seguridad del Pipeline (`ACTUALIZAR_PORTAL.bat`)
- Todo script ETL en `scripts/*.cjs` debe terminar con `process.exit(1)` ante errores fatales de lectura o validación para frenar el pipeline (`%ERRORLEVEL% NEQ 0`).
- **Prohibido `git add .`**: el staging automatizado debe listar rutas explícitas (`public/data/`, `src/`, `scripts/`).
