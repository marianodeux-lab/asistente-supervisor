# PLAN_ACTIVO.md — Hoja de Ruta por Sesiones (`< 6 KB` estricto)

> **Ejecución**: `1 Lote/Etapa = 1 ventana de chat nueva`. Al terminar: marca `[x]`, actualiza `Agent/CONTEXT.md` (`< 8 KB`) y haz prepend de máx. 6 líneas en `Agent/SESSIONS_LOG.md`.

## Fase 0 Prioritaria: Correcciones Operativas Supervisor (Word 11 Puntos)

### [x] Lote 0A — Quick Wins Quirúrgicos: Carga Laboral, Radar 30d, Colores Carga Operativa y Auditorías Instalación
- **Alcance (5 ítems de bajo consumo de tokens)**:
  1. **Filtro Zona Local exacto (`CargaRendimientoPanel.tsx`)**: quitar `sNorm.includes(tNorm)` (hacía que `"suroeste"` incluyera `"sur"` y `"oeste"`); comparar clave normalizada exacta sin prefijo `"zona "`.
  2. **Tiempo de Viaje `km * 0.0118` (`cargaRendimientoEngine.ts` + UI)**: reemplazar regla `>=25km * 0.8m` por `horasViaje = Number((kmTotal * 0.0118).toFixed(1))` (ej. `220 km -> 2,6 h`, `tabular-nums` con 1 decimal).
  3. **Radar Reincidencias (`RecurrenceRadar.tsx`)**: default dinámico `'30D'` anclado a `maxAvailableDate` (en vez de `'60D'` / `2026-10-18` fijo) e inputs `date` con `[color-scheme:light]` + ícono `Calendar` de alto contraste.
  4. **Gráfico Carga Operativa (`CargaOperativaChartCard.tsx`)**: barras `Preventivos (MP)` en verde sobrio translúcido (`#059669`, `fillOpacity=0.68`) y `Correctivos (SC)` en rojo sobrio translúcido (`#e11d48`, `fillOpacity=0.68`).
  5. **Tarjeta Condicional `"AUDITORIA DE INSTALACION"` (`src/features/agenda/`)**: detectar `/auditor[ií]a\s+de\s+instalaci[oó]n/i` en pedidos abiertos; renderizar tarjeta-alerta clicable **solo si `count > 0`** que filtre la Agenda Diaria para Mariano/Marcos.
- **Validación**: `npm run build` OK y archivos tocados `< 250L` en `src/features/`.

### [x] Lote 0B — Motor SLA (`Cod Cierre` + `Sólo COMPL`) y Segmentadores en Auditoría SLA & Call Rate
- **Alcance (4 ítems)**:
  1. **Depuración SLA (`browserSlaCausalProcessor.ts`, `slaRowHelpers.ts`, ETL)**: descartar `TELCA`/`TELCA2` y todo cierre fuera de `['CEF','CEFIC','COMPL']`, exigiendo técnico supervisado. Default: `CEF+CEFIC+COMPL`; sumar filtro **"Sólo COMPL"** para evaluación técnica sin facturables.
  2. **Auditoría SLA & Causalidades (`src/features/sla/` + `SlaCausalidadesView.tsx`)**: extraer barra/motor (`< 250L`) con segmentadores **Mes, Semana, Zona Local, Técnico Zona, Tipo Cierre (`Todos SLA` / `Sólo COMPL`)** + botón **Limpiar filtros**, recalculando **todos los KPIs** superiores e inferiores.
  3. **Desglose por Planta Cabecera (`CallRatePlantaAndFabSection.tsx` + `callRateEngine.ts`)**: segmentador por negocio (`Todos` | `ATM` | `Cash Today`).
  4. **Call Rate y Fallas por Fabricante (`CallRatePlantaAndFabSection.tsx` + `callRateEngine.ts`)**: segmentadores discretos de **Zona Local** y **Técnico** filtrando gráfico y tarjetas.
- **Validación**: Paridad matemática TS/TR en ambos modos (`CEF+CEFIC+COMPL` vs `Sólo COMPL`) y `npm run build` OK.

### [x] Lote 0C — Trazabilidad Cruzada: Buzón Movimientos (`-1`) e Historial Clínico × MP Cerrados
- **Alcance (2 ítems de cruce de reportes)**:
  1. **Buzón de Movimientos sin sufijo `-1` (`browserAuxReportsProcessor.ts`, `causalDatasetBuilder.ts`, `useEquipmentDetailData.ts`, `ChronicDetailModal.tsx`, ETL)**: normalizar `pedido.replace(/-\d+$/, '').split('-')[0].trim()` (ej. `101243432-1 -> 101243432`) e hidratar `buzon_movimientos_activo` en vivo para que las piezas instaladas/retiradas impacten en el Historial del Equipo (`Repuestos`), Suspendidos y SLA.
  2. **Historial Clínico × MP Cerrados (`browserAuxReportsProcessor.ts` + `ChronicDetailModal.tsx`)**: persistir filas de `MP Cerrados` Patagonia/Suroeste en `mp_cerrados_activo` y cruzar por `lunosMatch` (ignorando ceros iniciales como `004925000970` vs `04925000970`) y `pedido`/concepto MTM (`#101237632`), actualizando `"Último Preventivo MTM"` y pestaña `"Auditoría MP"`.
- **Validación**: Caso Bapro 3028 (`#101243432`) con repuesto visible y Equipo `004925000970` (FAVANET) con MP `#101237632` detectado; `npm run build` OK.

---

## Fase 1: Saneamiento Arquitectónico, Datos Escalables y UI Sobria

- **[x] Etapa 0** — Memoria Hot/Cold (`AGENTS.md`, `Agent/*`) y diagnóstico base.
- **[x] Etapa 1** — Higiene Git, `ACTUALIZAR_PORTAL.bat` seguro y `.agents/rules/*`.
- **[x] Etapa 2** — Primitivos UI Sobria (`src/components/ui/*`) y `ReportRepository` modular (22 slots).
- **[ ] Etapa 3** — Desacople de JSONs pesados (`src/data/` → `fetch('/data/<dataset>.json')` con caché en `datasetLoader.ts`).
- **[ ] Etapa 4** — Refactor Modular + UI Sobria: `DashboardOperativoView` (`src/features/dashboard/`, `< 250L`/archivo).
- **[ ] Etapa 5** — Refactor Modular + UI Sobria: `SlaMonitor` y `SlaCausalidadesView` (`src/features/sla/`, `< 250L`/archivo).
- **[ ] Etapa 6** — Refactor Modular + UI Sobria: `AnalisisPatagoniaView` (`src/features/patagonia/`, `< 250L`/archivo).
- **[ ] Etapa 7** — Partición de `ReferenceTablesView` y `src/types/` por dominio (`< 250L`/archivo).
- **[ ] Etapa 8** — Endurecimiento de seguridad: **Supabase Auth + RLS** en `operaciones_flowpro`.
