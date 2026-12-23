# Regla de Dominio: UI Sobria Sin Estrés Visual (`< 2 KB`)

Aplicar obligatoriamente al crear o refactorizar vistas, modales y estilos en `src/components/`, `src/features/` y `src/index.css`.

## 1. Paleta Ejecutiva y Contraste (WCAG AA)
- **Superficies neutras**: lienzo `slate-200`/`300`, tarjetas `bg-slate-50` o `bg-white`, bordes discretos `border-slate-200`/`300`.
- **Texto**: primario `text-slate-900`, secundario `text-slate-600`, metadatos `text-slate-500` (prohibido texto de bajo contraste `slate-400` sobre fondos claros).
- **Acento único**: `teal-600` (`#0d9488`) / `teal-700` (`#0f766e`) para acciones primarias, pestañas activas y foco interactivo.

## 2. Semántica Pastel Estricta (Nunca Decorativa)
Reservar colores de estado exclusivamente para señales operativas reales:
- **Crítico (`rose`)**: SLA vencido, equipo caído o reincidencia `>= 3` visitas presenciales (30d).
- **Advertencia (`amber`)**: SLA en riesgo, `2` visitas en 30d o desvío MP `TASIS` (`< 60m` ATM/Glory/CIMA, `< 40m` SNBC).
- **En Meta (`emerald`)**: cumplimiento SLA válido (`CEF`, `CEFIC`, `COMPL`).
- **Informativo (`sky`/`slate`)**: atención remota (`TELCA*`, `MONITOREO`) o derivación (`DERIV`).
- **Prohibido**: gradientes saturados en tarjetas enteras (`.kpi-gradient-gold`), sombras luminosas (`.glow-*`), confetti o animaciones festivas.

## 3. Tipografía Numérica y Divulgación Progresiva
- **Métricas alineadas**: aplicar siempre `tabular-nums` en KPIs, conteos, porcentajes, tiempos y columnas numéricas.
- **Jerarquía en 3 niveles**:
  1. Resumen superior (máx. 3–5 KPIs accionables).
  2. Barra de filtros compacta + tabla o gráfico limpio con paginación/límite visible.
  3. Detalle exhaustivo bajo demanda (modal, drawer o fila expandible).
- **Modularidad**: reutilizar primitivos de `src/components/ui/` y mantener cada archivo `< 300 líneas` (`< 250` en `src/features/`).
