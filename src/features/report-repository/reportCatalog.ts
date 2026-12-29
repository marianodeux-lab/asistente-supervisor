export type ReportGroupKey =
  | 'AGENDA_DIARIA'
  | 'STOCK_REPUESTOS'
  | 'PREVENTIVOS_MP'
  | 'HISTORICOS_SLA_SUSP'
  | 'CATALOGOS_MAESTROS';

export type ReportSyncMode = 'LIVE_PANEL' | 'AUDIT_AND_ETL';

export interface ReportSlotDefinition {
  id: string;
  reportName: string;
  group: ReportGroupKey;
  localPath: string;
  syncMode: ReportSyncMode;
  accept: string;
  canonicalFileHint: string;
  requiredHeaderPatterns: RegExp[];
  description: string;
}

export interface ReportGroupMeta {
  key: ReportGroupKey;
  title: string;
  subtitle: string;
  modeBadge: string;
}

export const REPORT_GROUPS: ReportGroupMeta[] = [
  {
    key: 'AGENDA_DIARIA',
    title: '1. Agenda Diaria y Corte Operativo',
    subtitle: 'Actualización inmediata en Control SLA & Agenda Diaria + sincronización multi-PC en Supabase.',
    modeBadge: 'Impacto en Vivo + Nube',
  },
  {
    key: 'STOCK_REPUESTOS',
    title: '2. Stock, Repuestos y Logística',
    subtitle: 'Auditoría de deuda, stock móvil, Stock Fijo (cols. A–D), solicitudes semanales y buzón en vivo.',
    modeBadge: 'Impacto en Vivo + Nube',
  },
  {
    key: 'PREVENTIVOS_MP',
    title: '3. Mantenimiento Preventivo (MP)',
    subtitle: 'Preventivos pendientes y auditoría de cierres MP con control de desvíos TASIS (60m / 40m).',
    modeBadge: 'Impacto en Vivo + Nube',
  },
  {
    key: 'HISTORICOS_SLA_SUSP',
    title: '4. Auditoría SLA (TS/TR), Causalidades, Suspendidos y Reincidencias',
    subtitle: 'Recálculo 100% web de SLA TS/TR, cruce causal con Buzón/SF y Radar de Reincidencias 30d.',
    modeBadge: 'Impacto en Vivo + Nube',
  },
  {
    key: 'CATALOGOS_MAESTROS',
    title: '5. Base Instalada y Catálogos Maestros',
    subtitle: 'Parque mensual por cliente, nómina estricta de técnicos a cargo y maestro de Part Numbers.',
    modeBadge: 'Impacto en Vivo + Nube',
  },
];

const mkSlot = (
  id: string,
  reportName: string,
  group: ReportGroupKey,
  localPath: string,
  syncMode: ReportSyncMode,
  requiredHeaderPatterns: RegExp[],
  description: string,
  canonicalFileHint = reportName,
  accept = '.xls,.xlsx,.csv'
): ReportSlotDefinition => ({
  id,
  reportName,
  group,
  localPath,
  syncMode,
  accept,
  canonicalFileHint,
  requiredHeaderPatterns,
  description,
});

export const OFFICIAL_REPORT_SLOTS: ReportSlotDefinition[] = [
  // 1. AGENDA DIARIA (5)
  mkSlot('agenda_asignados', 'Asignados.xls', 'AGENDA_DIARIA', 'Reportes/Agenda Diaria/Asignados.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Pedidos notificados al móvil (columna M = S) en Patagonia y Suroeste.'),
  mkSlot('agenda_pendientes_patagonia', 'Pendientes Patagonia.xls', 'AGENDA_DIARIA', 'Reportes/Agenda Diaria/Pendientes Patagonia.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Pedidos abiertos pendientes de atención en región Patagonia.'),
  mkSlot('agenda_pendientes_suroeste', 'Pendientes Suroeste.xls', 'AGENDA_DIARIA', 'Reportes/Agenda Diaria/Pendientes Suroeste.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Pedidos pendientes filtrados estrictamente a IN BAR, IN CIP e IN NQN.'),
  mkSlot('agenda_adicionales', 'Adicionales.xls', 'AGENDA_DIARIA', 'Reportes/Agenda Diaria/Adicionales.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Pedidos adicionales / AIEC activos en región Patagonia.'),
  mkSlot('agenda_adicionales_suroeste', 'Adicionales Suroeste.xls', 'AGENDA_DIARIA', 'Reportes/Agenda Diaria/Adicionales Suroeste.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Adicionales Suroeste acotados a IN BAR, IN CIP e IN NQN.'),

  // 2. STOCK Y REPUESTOS (5)
  mkSlot('stock_deuda', 'Stock Deuda.xls', 'STOCK_REPUESTOS', 'Reportes/Repuestos/Stock Deuda.xls', 'LIVE_PANEL', [/base\s*stock|tecnico/i, /parte|pn|pieza|pedido/i], 'Deuda de recambios en mano y devoluciones en tránsito con OR.'),
  mkSlot('stock_tecnico', 'Stock Tecnico.xls', 'STOCK_REPUESTOS', 'Reportes/Repuestos/Stock Tecnico.xls', 'LIVE_PANEL', [/base\s*stock|tecnico/i], 'Inventario actual asignado al móvil de cada técnico supervisado.'),
  mkSlot('stock_fijo_asignado', 'Stock Fijo Asignado.xls', 'STOCK_REPUESTOS', 'Reportes/Repuestos/Stock Fijo Asignado.xls', 'LIVE_PANEL', [/^pn$/i, /base\s*stock/i, /cant\s*minima/i], 'Dotación asignada por técnico supervisado (lee sólo columnas A a D; desestima E+).'),
  mkSlot('informe_stock_semanal', 'Informe Stock Fijo - Consumibles - Herramientas y S. regional.xlsx', 'STOCK_REPUESTOS', 'Reportes/Repuestos/Informe Stock Fijo - Consumibles - Herramientas y S. regional.xlsx', 'LIVE_PANEL', [/pn|solicitud|parte|stock/i], 'Solicitudes pendientes de reposición, consumibles y Stock Regional Mar del Plata.'),
  mkSlot('buzon_movimientos', 'Reporte Buzon Movimientos.xlsx', 'STOCK_REPUESTOS', 'Reportes/Reporte Buzon Movimientos.xlsx', 'LIVE_PANEL', [/pedido|movimiento|parte|pn|remito/i], 'Trazabilidad de despachos e instalaciones por pedido (actualiza cruce causal SLA en vivo).'),

  // 3. PREVENTIVOS MP (5)
  mkSlot('mp_pendientes_patagonia', 'MP Pendientes Patagonia.xls', 'PREVENTIVOS_MP', 'Reportes/MP Pendientes Patagonia.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Preventivos abiertos en Patagonia para cruce de oportunidad en visita.'),
  mkSlot('mp_pendientes_suroeste', 'MP Pendientes Suroeste.xls', 'PREVENTIVOS_MP', 'Reportes/MP Pendientes Suroeste.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Preventivos abiertos en Suroeste filtrados a IN BAR, IN CIP e IN NQN.'),
  mkSlot('mp_pendientes_bariloche', 'MP Pendientes Bariloche.xls', 'PREVENTIVOS_MP', 'Reportes/MP Pendientes Bariloche.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Preventivos abiertos específicos de zona técnica IN BAR (Bariloche).'),
  mkSlot('mp_cerrados_patagonia', 'MP Cerrados Patagonia.xls', 'PREVENTIVOS_MP', 'Reportes/MP Cerrados Patagonia.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Historial de MP ejecutados y detección de desvíos TASIS (<60m / <40m SNBC).'),
  mkSlot('mp_cerrados_suroeste', 'MP Cerrados Suroeste.xls', 'PREVENTIVOS_MP', 'Reportes/MP Cerrados Suroeste.xls', 'LIVE_PANEL', [/pedido/i, /luno|atm|equipo/i], 'Historial de MP ejecutados en Suroeste (IN BAR, IN CIP, IN NQN).'),

  // 4. HISTÓRICOS SLA Y SUSPENDIDOS (4)
  mkSlot('sla_patagonia', 'Reporte Sla Patagonia.xls', 'HISTORICOS_SLA_SUSP', 'Reportes/Reporte Sla Patagonia.xls', 'LIVE_PANEL', [/pedido|orden/i, /cumplio\s*sla\s*ts/i, /cumplio\s*sla\s*tr/i], 'SLA TS (Tiempo de Solución), SLA TR (Tiempo de Respuesta), Tiempo Excedido y Causalidades Patagonia.'),
  mkSlot('sla_suroeste', 'Reporte Sla Suroeste.xls', 'HISTORICOS_SLA_SUSP', 'Reportes/Reporte Sla Suroeste.xls', 'LIVE_PANEL', [/pedido|orden/i, /cumplio\s*sla\s*ts/i, /cumplio\s*sla\s*tr/i], 'SLA TS, SLA TR, Tiempo Excedido y Causalidades Suroeste (IN BAR, IN CIP e IN NQN).'),
  mkSlot('suspendidos_patagonia', 'Reporte Suspendidos Patagonia.xls', 'HISTORICOS_SLA_SUSP', 'Reportes/Reporte Suspendidos Patagonia.xls', 'LIVE_PANEL', [/pedido|luno|atm|cierre|estado/i], 'Atenciones Patagonia, TELCA y recálculo en vivo del Radar de Reincidencias 30d.'),
  mkSlot('suspendidos_suroeste', 'Reporte Suspendidos Suroeste.xls', 'HISTORICOS_SLA_SUSP', 'Reportes/Reporte Suspendidos Suroeste.xls', 'LIVE_PANEL', [/pedido|luno|atm|cierre|estado/i], 'Atenciones Suroeste (IN BAR, IN CIP, IN NQN) y Radar de Reincidencias 30d.'),

  // 5. CATÁLOGOS MAESTROS Y BASE INSTALADA (3)
  mkSlot('base_instalada_mensual', 'Base Instalada Mensual (2026).xlsx', 'CATALOGOS_MAESTROS', 'Reportes/Base Instalada/2026/2026/<Mes>.xlsx', 'LIVE_PANEL', [/luno|equipo|serie|marca|modelo|cliente/i], 'Parque activo mensual ATM / Cash Today / CRP para Base Instalada y Call Rate.'),
  mkSlot('zonas_tecnicos', 'Zonas Técnicos.xlsx', 'CATALOGOS_MAESTROS', 'Reportes/Base Instalada/Zonas Técnicos.xlsx', 'LIVE_PANEL', [/tecnico|nombre|zona/i], 'Nómina maestra de técnicos supervisados y zonas de Patagonia y Suroeste.'),
  mkSlot('master_lp', 'Master LP.xlsx', 'CATALOGOS_MAESTROS', 'Reportes/Datos/Master LP.xlsx', 'LIVE_PANEL', [/pn|part|codigo|descripcion/i], 'Catálogo maestro de Part Numbers y descripciones oficiales de repuestos.'),
];
