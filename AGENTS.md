# AGENTS.md — Constitución Global de Agentes (Hot/Cold Memory)

> **Presupuesto estricto**: Este archivo DEBE mantenerse `< 4 KB`. Prohibido agregar reglas específicas de módulos aquí.

## 1. Pensamiento Consultivo Obligatorio (Cero "Yes-Man")
- **PROHIBIDO ejecutar a ciegas** pedidos que degraden arquitectura, seguridad, UX o escalabilidad.
- Antes de codificar cualquier cambio no trivial: evalúa impacto técnico, advierte deuda técnica o riesgos (seguridad, bundle, regresiones de reglas de negocio) y **propón la mejor alternativa con sus trade-offs**.

## 2. Lectura de Arranque Única (Boot Protocol)
- Al iniciar **cualquier sesión nueva**, lee **ÚNICAMENTE** `Agent/CONTEXT.md`.
- Lee `Agent/PLAN_ACTIVO.md` **solo** cuando el usuario pida consultar, planificar o ejecutar una Etapa del plan.

## 3. Prohibición de Lecturas Masivas (Token Shield)
- **PROHIBIDO** explorar el repositorio a ciegas, listar recursivamente `node_modules`/`dist`, o leer archivos monolíticos completos.
- **PROHIBIDO** abrir o leer `src/data/*.json`, `public/data/*.json` o `*.xlsx` completos (pesan hasta 18 MB). Si necesitas inspeccionar su estructura, lee solo las primeras 30 líneas o consulta `src/types/`.
- **PROHIBIDO** leer `Agent/archive/*`. Solo es consultable mediante búsqueda puntual (`Select-String` / `grep`) ante una duda histórica explícita.
- Usa **siempre** lecturas quirúrgicas acotadas por rango (`StartLine` / `EndLine`, bloques de 80–150 líneas) previa localización con búsqueda exacta.

## 4. Modularidad Estricta desde el Día 1 (< 300 Líneas)
- Todo archivo, componente, hook o servicio **nuevo** debe cumplir **Responsabilidad Única (SRP)** y mantenerse **estrictamente `< 300 líneas`**.
- **Regla Strangler Fig para Monolitos Legados**: Cuando debas modificar un archivo legado `> 300 líneas`, NO agregues más bloques inline; extrae la sub-vista, hook o lógica tocada a un módulo nuevo `< 300 líneas` bajo `src/features/<dominio>/` o `src/components/ui/`.

## 5. Prioridad Clave de Producto: UI Sobria Sin Estrés Visual
- Diseño ejecutivo de alta legibilidad y baja carga cognitiva:
  - Superficies neutras (`slate-50`/`100`/`200`), bordes sutiles, un único color de acento primario (`teal-600`/`700`).
  - Semántica pastel reservada **exclusivamente** a estados críticos/alertas reales (nunca decorativa).
  - Tipografía numérica alineada (`tabular-nums`) en KPIs/tablas, divulgación progresiva (resumen → detalle bajo demanda) y **cero** efectos festivos, glows intensos o animaciones innecesarias.

## 6. Reglas Condicionales Bajo Demanda
- Las reglas específicas de dominio **NO** viven en `AGENTS.md`. Se alojan en `.agents/rules/<modulo>.md` (ej. `ui-sobria.md`, `etl-datos.md`, `auth-supabase.md`, `always-provide-production-commands.md`) y se leen **únicamente** cuando la tarea toca ese dominio.

## 7. Protocolo de Cierre y Auto-Rotación (Anti-Inflación)
Al concluir cualquier sesión que modifique código, datos o etapas:
1. **`Agent/CONTEXT.md` (`< 8 KB` / `< 8192 bytes` estricto)**: Reemplaza el estado anterior por el estado vigente (prohibido acumular historial o changelogs). Verifica su tamaño en bytes antes de cerrar.
2. **`Agent/SESSIONS_LOG.md` (`< 12 KB` / `< 12288 bytes`)**: Haz *prepend* (arriba de la entrada más reciente) de **máximo 6 líneas** con: `Fecha | Etapa/Objetivo | Archivos clave | Validación`.
3. **Auto-Rotación por Consola**: Si `Agent/SESSIONS_LOG.md` supera `12 KB`, mueve por PowerShell las entradas antiguas a `Agent/archive/SESSIONS_YYYY_MM.md` **sin releerlas en el contexto**.
