export type SlaStatus = 'CRITICAL' | 'WARNING' | 'ON_TRACK' | 'EXPIRED';

export interface MovimientoStockItem {
  pedido: string;
  cleanPed: string;
  fecha: string | number;
  hora: string;
  idInstala: string;
  idRetira: string;
  instalaBase?: string;
  instalaQr?: string;
  retiraBase?: string;
  retiraQr?: string;
  esStockFijo?: boolean;
  cantAsignadaSf?: number;
  origenStock?: string;
  conReemplazo?: string | boolean;
  tecnico: string;
  obs: string;
}

export interface VisitaHistoricaLuno {
  pedido: string;
  fecha: string | number;
  concepto: string;
  codCierre: string;
  cierreInfo: {
    desc: string;
    tipo: string;
    color: string;
    esRemoto?: boolean;
    esCampo?: boolean;
  };
  tecnico: string;
  tuvoTecnico?: boolean;
  esSoporteRemoto?: boolean;
  esVisitaCampo?: boolean;
  categoria?: 'Soporte Remoto' | 'Visita de Campo' | string;
  observaciones: string;
  zona: string;
}

export interface Ticket {
  id: string;
  pedido: string;
  pedidoFull?: string;
  diasUltimaAtencion: string;
  slaPorcentaje: number;
  fechaVencimiento: string;
  hsSla: number;
  fechaCoordinada: string;
  fCoorDate?: string;
  hCoor?: string;
  controlInicio: string;
  estado: string;
  stock: string;
  repuestos: string;
  cliente: string;
  luno: string;
  equipo?: string;
  tecnico: string;
  concepto: string;
  detalleFalla?: string;
  zona: string;
  zonaTecnica?: string;
  zonaLocal?: string;
  region?: string;
  tecnicoZona?: string;
  localidad: string;
  direccion: string;
  modelo?: string;
  lat?: number | null;
  lng?: number | null;
  despacho?: string;
  contactoCliente?: string;
  notasSupervision?: string;
  esAdicional?: boolean;
  esAsignadoCOT?: boolean;
  notificadoMovil?: boolean;
  m?: string;
  origenReporte?: string;
  alertaMpPendiente?: boolean;
  alertaMpSinAsignar?: boolean;
  mpPendienteDetalle?: { pedido: string; detalleFalla: string; tecAsignado: string } | null;
  alertaAdicionalPendiente?: boolean;
  adicionalDetalle?: { pedido: string; detalleFalla: string; concepto: string } | null;
  movimientosStock?: MovimientoStockItem[];
  cantidadVisitasHistoricas?: number;
  cantidadSoporteRemoto?: number;
  historialPrevioLuno?: VisitaHistoricaLuno[];
  
  // Refined SLA & Agenda Tracking
  diasDesdeUltimaAtencion?: string;
  reincidenciaCount?: number;
  ultimoConcepto?: string;
  ultimoMpFecha?: string | null;
  diasDesdeUltimoMp?: number | null;
  esMpDeficiente?: boolean;
  tecnicoUltimoMp?: string | null;
  obsUltimoMp?: string | null;
  origenFlujo?: 'SC_PENDIENTE' | 'ASIGNADO_COT' | 'ADICIONAL' | 'MP_PENDIENTE';
  esScVigente?: boolean;
  alertaSinAsignar?: boolean;
  /** Columna `Desc Problema` (resumen corto, ej. ATM-DEPÓSITO). `detalleFalla` es la columna `Detalle Falla` completa. */
  descProblema?: string;
  /** Columna `Fecha Tope` (DD/MM/YYYY): define el vencimiento de los MTM. */
  fechaTope?: string;
  /** Columna `Cierre` del reporte (DERIV, PPR, PCSI, ...). */
  cierre?: string;
  creadoPor?: string;
  /** Pedido de zona supervisada asignado a un técnico fuera de la nómina (posible desvío del COT). */
  asignadoFueraNomina?: boolean;
  clienteReal?: string;
  sucursalRelevamiento?: string;
  direccionReal?: string;
  localidadReal?: string;

  // Resumed / Previously Suspended Ticket Detection & Monitoreo Derivations
  esPedidoSuspendidoPrevio?: boolean;
  suspensionPrevia?: {
    codCierre?: string;
    codigoCierre?: string;
    desc?: string;
    descCierre?: string;
    fecha?: string;
    tecnico?: string;
    obs?: string;
    observaciones?: string;
    esDerivacionMonitoreo?: boolean;
  } | null;
  ordenInmediataAnterior?: {
    pedido?: string;
    fecha?: string;
    codigoCierre?: string;
    descCierre?: string;
    tecnico?: string;
    observaciones?: string;
    esDerivacionMonitoreo?: boolean;
  } | null;

  // MP Quality & Labor Time (T Asis)
  tiempoAsistenciaMp?: string;
  tiempoAsistenciaMinutosMp?: number;
  alertaTiempoMp?: {
    tieneAlerta: boolean;
    tipoEquipo: 'ATM' | 'CASH_TODAY' | 'GLORY_CIMA';
    tipoEquipoLabel: string;
    umbralMinutos: number;
    mensaje: string;
  } | null;

  // Full Machine Parts Replacement History
  repuestosHistoricos?: RepuestoHistoricoItem[];
}

export interface MpCerradoAuditRecord {
  pedido: string;
  luno: string;
  region: 'PATAGONIA' | 'SUROESTE';
  fechaFin: string;
  rawDateIso: string;
  tecnico: string;
  modelo: string;
  obs: string;
  tiempoAsistencia: string;
  tiempoAsistenciaMinutos: number;
  alertaTiempoMp: {
    tieneAlerta: boolean;
    tipoEquipo: 'ATM' | 'CASH_TODAY' | 'GLORY_CIMA';
    tipoEquipoLabel: string;
    umbralMinutos: number;
    mensaje: string;
  } | null;
}

export interface RepuestoHistoricoItem {
  pedido: string;
  cleanPed: string;
  fecha: string;
  hora: string;
  tecnico: string;
  idInstala: string;
  instalaBase: string;
  instalaDesc?: string;
  instalaQr?: string;
  idRetira: string;
  retiraBase: string;
  retiraDesc?: string;
  retiraQr?: string;
  esStockFijo: boolean;
  origenStock?: string;
  obs?: string;
}

export interface ControlInicioPrimerPedido {
  pedido?: string;
  concepto?: string;
  cliente: string;
  clienteReal?: string;
  sucursalRelevamiento?: string;
  luno: string;
  direccion: string;
  localidad: string;
  horaCoordinada: string;
  fechaVto: string;
  estado: string;
  cumplePrimerHorario: boolean;
}

export interface ControlInicioItem {
  tecnico: string;
  zonaLocal: string;
  zonaTecnica: string;
  region: string;
  tienePedidos: boolean;
  primerPedido: ControlInicioPrimerPedido | null;
  estadoMarcaje: 'ASISTENCIA_OK' | 'PENDIENTE_INICIO' | 'SIN_PEDIDOS';
}


export interface FallaHistorica {
  pedido: string | number;
  fecha: string;
  rawDateIso?: string;
  codCierre?: string;
  esRemotoTelca?: boolean;
  esVisitaCampo?: boolean;
  falla: string;
  tecnico: string;
  origen: string;
  causa: string;
}

export interface EquipoCronico {
  luno: string;
  equipo?: string;
  cliente: string;
  modelo: string;
  direccion?: string;
  localidad?: string;
  totalFallas: number;
  fallasServiceCall: number;
  totalVisitasCampo?: number;
  totalSoporteRemoto?: number;
  fallasTelca: number;
  fallasOtros: number;
  ultimasFallas: FallaHistorica[];
  todasFallas?: FallaHistorica[];
  zona: string;
  zonaLocal?: string;
  tipoSeg?: string;
  tecnicosInvolucrados: string[];
  causasFrecuentes: Record<string, number>;
  conceptosFrecuentes?: Record<string, number>;
  estadoSalud: 'CRÍTICO' | 'ADVERTENCIA' | 'NORMAL' | string;
  nivelCriticidad: number;
  topCausa: string;
  ultimoMtmFecha?: string | null;
  tiempoPostMtm?: string;
  recomendacion: string;
  repuestosHistoricos?: RepuestoHistoricoItem[];
  tiempoAsistenciaMp?: string;
  tiempoAsistenciaMinutosMp?: number;
  alertaTiempoMp?: {
    tieneAlerta: boolean;
    tipoEquipo: 'ATM' | 'CASH_TODAY' | 'GLORY_CIMA';
    tipoEquipoLabel: string;
    umbralMinutos: number;
    mensaje: string;
  } | null;
}

export interface StockFijoItem {
  pn: string;
  tecnico: string;
  tipo: string;
  cantMinima: number;
  unidades: number;
  diferencia: number;
}

export interface ModeloMpcrItem {
  fabricante: string;
  modeloBase: string;
  modelos: string;
  mpcr: string;
  negocio: string;
  marcaDesc?: string;
  modeloDesc?: string;
}

export interface CallRateBenchmark {
  fabricante: string;
  mpcr: string;
  callRateTarget: number;
}

export interface ZonaTecnicoRef {
  tecnico?: string;
  nombre?: string;
  codigoZona?: string;
  zonaTecnica?: string;
  region: string;
  baseAtm?: number;
  atm?: number;
  baseCtd?: number;
  cashToday?: number;
  zonaLocal: string;
  subTotal: number;
  domicilio?: string;
}

export interface ZonaPreventivo {
  zona: string;
  baseAtm: number;
  baseCtd: number;
  pendientes: number;
  realizados: number;
  meta: number;
  cumplimiento: number;
  ritmoDiario: number;
}

export interface ResumenLocalidadMp {
  localidad: string;
  zonaLocal: string;
  zonaTecnica: string;
  atm: number;
  ctd: number;
  total: number;
  tecnicos: string;
}

export interface MpPendienteDetalle {
  pedido: string;
  cliente: string;
  luno: string;
  direccion: string;
  localidad: string;
  tecnico: string;
  modelo: string;
  zona: string;
  zonaLocal?: string;
  zonaTecnica?: string;
  negocio: string;
  fabricante: string;
  detalleFalla?: string;
  esSinAsignar?: boolean;
}

export interface CtdDemoradoItem {
  luno: string;
  cliente: string;
  direccion: string;
  localidad: string;
  zona: string;
  tecnico: string;
  modelo: string;
  ultimoMtmFecha: string;
  diasSinMtm: number;
  mesesSinMtm: number;
  criticidad: 'CRÍTICO' | 'ADVERTENCIA' | 'SEGUIMIENTO';
  motivo: string;
}

export interface PreventivosState {
  totalPendientes: number;
  totalRealizados: number;
  metaMensual: number;
  diasHabilesRestantes: number;
  ritmoDiarioRequerido: number;
  porZona: ZonaPreventivo[];
  pendientesDetalle: MpPendienteDetalle[];
  resumenPorLocalidad?: ResumenLocalidadMp[];
  ctdDemorados?: CtdDemoradoItem[];
}

export interface DespachoItem {
  id: string;
  pedidoStock: string;
  reclamo: string;
  destino: string;
  tecnico: string;
  guia: string;
  transporte: string;
  fechaAlta: string;
  zona: string;
}

export interface PlantaCallRate {
  planta: string;
  baseAtm: number;
  baseCtd: number;
  totalBase: number;
  serviceCalls: number;
  vencidos: number;
  callRate: number;
  slaCumplimiento: number;
  telca: number;
}

export interface FabricanteCallRate {
  fabricante: string;
  base: number;
  fallas: number;
  callRate: number;
  telca: number;
  tipo: string;
}

export interface CallRateState {
  resumenPorPlanta: PlantaCallRate[];
  porFabricante: FabricanteCallRate[];
}

export interface TecnicoCarga {
  tecnico: string;
  zona: string;
  ciudad: string;
  pedidosAtendidos: number;
  kmTotal: number;
  horasLabor: number;
  horasViaje: number;
  slaEfectivo: number;
  ratioEficiencia: string;
}

export interface CargaLaboralState {
  kpisGenerales: {
    totalKmRecorridosMes: number;
    horasLaborTotales: number;
    horasViajeTotales: number;
    promedioAsistenciasPorTecnicoDia: number;
    ratioKmVsduracion: number;
  };
  porTecnico: TecnicoCarga[];
}

export interface PedidoDiaItem {
  cliente: string;
  equipo: string;
  direccion: string;
  localidad: string;
  distanciaKm: number;
  horaInicio: string;
  horaFin: string;
  tiempoLaboral: string;
  observaciones: string;
}

export interface CargaLaboralDia {
  diaSemana: string;
  diaNum: number;
  tieneActividad: boolean;
  totalPedidos: number;
  primerPedido: PedidoDiaItem | null;
  ultimoPedido: PedidoDiaItem | null;
  horasLaboralesDiaStr: string;
  horasLaboralesDiaMinutos: number;
  kmEstimadosDia: number;
  pedidos: PedidoDiaItem[];
}

export interface CargaLaboralSemanalItem {
  tecnico: string;
  zonaLocal: string;
  region: string;
  zonaTecnica: string;
  semana: number;
  diasConActividad: number;
  totalPedidosSemana: number;
  totalHorasTrabajadasStr: string;
  totalHorasTrabajadasMinutos: number;
  promedioHorasDiaStr: string;
  horasDisponiblesSemanales: string;
  diferenciaHorasStr: string;
  esDeficitario: boolean;
  totalKmSemana: number;
  dias: CargaLaboralDia[];
}

export interface CargaLaboralSemanalPayload {
  semanaActual: number;
  semanasDisponibles: number[];
  tecnicosDisponibles: string[];
  resumenSemanas: CargaLaboralSemanalItem[];
}

export interface RepuestoMasUsado {
  pn: string;
  descripcion: string;
  cantidad: number;
  fabricante: string;
  tipo: string;
}

export interface RepuestosState {
  masUtilizados: RepuestoMasUsado[];
}

export interface TecnicoInfo {
  nombre: string;
  zona: string;
  cargo?: string;
  ciudad: string;
  cel: string;
  codigoZona?: string;
}

export interface ZonaInfo {
  id: string;
  nombre: string;
  cabecera: string;
  tecnicos: string[];
}

export interface BaseInstaladaEquipo {
  id: string;
  serie: string;
  cliente: string;
  modelo: string;
  marca: string;
  negocio: string;
  zona: string;
  tecnico: string;
  localidad: string;
  direccion: string;
  ubicacion?: string;
  provincia?: string;
  red?: string;
  esquema?: string;
  habilitado?: string;
}

export interface AbmCambioDetalle {
  campo: string;
  antes: string;
  despues: string;
}

export interface AbmModificacionItem {
  equipo: BaseInstaladaEquipo;
  changes: AbmCambioDetalle[];
}

export interface AbmPeriodoItem {
  periodo: string;
  mesActual: string;
  mesAnterior: string;
  totalAnterior: number;
  totalActual: number;
  variacionNeta: number;
  altasCount: number;
  bajasCount: number;
  modificacionesCount: number;
  altasDetalle: BaseInstaladaEquipo[];
  bajasDetalle: BaseInstaladaEquipo[];
  modificacionesDetalle: AbmModificacionItem[];
}

export interface BaseInstaladaAbmState {
  resumenMensual: {
    mes: string;
    total: number;
    atm: number;
    ctd: number;
  }[];
  historialAbm: AbmPeriodoItem[];
  baseActualAgosto: {
    mes: string;
    totalSupervisado: number;
    atm: number;
    ctd: number;
    equipos: BaseInstaladaEquipo[];
  };
}

export interface BaseInstaladaClienteRow {
  cliente: string;
  atm: string;
  serie: string;
  direccion: string;
  localidad: string;
  provincia: string;
  distancia: string;
  mpcr: string;
  red: string;
  sla: string;
  tecnicoZona: string;
  zonaLocal?: string;
  zonaTecnica?: string;
  antiguedad: string;
  fechaHabilitacion: string;
  fabricante: string;
  modelo: string;
  modeloBase?: string;
  modeloOriginal?: string;
  marcaOriginal?: string;
  region: string;
  plantaCabecera: string;
  negocio: string;
  esCashToday?: boolean;
  recaudador: string;
  callRateTarget?: number;
  mesNum?: number;
  mesNombre?: string;
}

export type UserRole = 'ADMIN' | 'SUPERVISOR_LIDER' | 'SUPERVISOR';
export type UserStatus = 'ACTIVO' | 'PENDIENTE_PRIMER_INGRESO' | 'BLOQUEADO';

export interface UserAccount {
  id: string;
  email: string;
  nombre: string;
  rol: UserRole;
  cargo: string;
  zona?: string;
  region?: string;
  avatarUrl?: string;
  estado: UserStatus;
  requiereCambioClave?: boolean;
  ultimoAcceso?: string;
  fechaCreacion?: string;
}

export interface PasswordResetToken {
  email: string;
  codigo: string;
  fechaExpiracion: number;
}

// ==========================================
// Auditoría de Stock de Técnicos & Devoluciones
// ==========================================

export interface StockDeudaItem {
  pn: string;
  idUnico: string;
  esGen: boolean;
  descripcion: string;
  tecnico: string;
  pedRetiro: string;
  codEquipo: string;
  cliente: string;
  fecha: string;
  marca: string;
  ubicacion?: string;
  devEnTransito?: string;
  esEnTransito?: boolean;
  fechaOrMetro?: string;
  transporteOrMetro?: string;
}

export interface StockTecnicoItem {
  pn: string;
  idUnico: string;
  descripcion: string;
  tecnico: string;
  pedidoCot: string;
  pedidoStock: string;
  cliente: string;
  fechaMov: string;
  ubicacion: string;
  esStockFijo?: boolean;
  devEnTransito?: string;
  esEnTransito?: boolean;
  fechaOrMetro?: string;
  transporteOrMetro?: string;
}

export interface RetornoSemanalItem extends StockTecnicoItem {
  motivo: 'FUERA_DE_STOCK_FIJO' | 'EXCEDENTE_STOCK_FIJO';
  detalleMotivo: string;
  cantAutorizadaSf?: number;
  cantActualEnStock?: number;
}

export interface TecnicoStockAuditoria {
  nombre: string;
  norm: string;
  esMiTecnico: boolean;
  zonaTecnica: string;
  region: string;
  zonaLocal: string;
  totalAdeudado: number; // Solo deuda real no despachada (deudaRecambios.length + retornosSemanales.length)
  deudaRealEnManoCount: number;
  enTransitoConOrCount: number;
  deudaRecambiosCount: number;
  deudaGenCount: number;
  retornosSemanalesCount: number;
  stockTecnicoTotalCount: number;
  stockFijoCount: number;
  deudaRecambios: StockDeudaItem[]; // Deuda real en mano
  partesEnTransito: (StockDeudaItem | RetornoSemanalItem)[]; // Despachadas con OR
  retornosSemanales: RetornoSemanalItem[]; // Retornos semanales en mano
  stockTecnicoItems: StockTecnicoItem[];
}

export interface StockAuditoriaState {
  fechaCorte: string;
  totalAdeudadoRegion: number; // Deuda real en mano
  totalDeudaRealRegion: number;
  totalEnTransitoRegion: number;
  totalStockDeudaRegion: number;
  totalGenRegion: number;
  totalRetornosSemanalesRegion: number;
  totalTecnicosConDeuda: number;
  tecnicos: TecnicoStockAuditoria[];
}

// ==========================================
// Stock Regional (Planta Mar del Plata) & Solicitudes Semanales
// ==========================================

export interface StockRegionalItem {
  pn: string;
  descripcion: string;
  baseStock: string;
  tipo: string;
  cantMinima: number;
  unidades: number;
  diferencia: number;
  estado: 'DISPONIBLE' | 'BAJO_MINIMO' | 'SIN_STOCK';
  planta: string;
  subzonaAsignada: string;
}

export interface SolicitudStockItem {
  solicitud: string;
  pn: string;
  descripcion: string;
  fecha: string;
  cantidad: number;
  cantStkCentral: number | null;
  tieneStockCentral: boolean;
  estadoCentral: 'DISPONIBLE_CENTRAL' | 'SIN_STOCK_CENTRAL';
  tipoParte: string;
  concepto: string;
  tecnico: string;
  tecnicoZona?: string;
  region?: string;
  zonaLocal?: string;
}

export interface SolicitudesStockState {
  fechaCorte: string;
  metricas: {
    totalSolicitudes: number;
    totalStockFijo: number;
    totalConsumibles: number;
    totalHerramientas: number;
    conStockCentral: number;
    sinStockCentral: number;
    tecnicosInvolucrados: number;
  };
  tecnicosAtlanticaHabilitados: string[];
  stockFijo: SolicitudStockItem[];
  consumibles: SolicitudStockItem[];
  herramientas: SolicitudStockItem[];
}

export interface AnalisisRow {
  id?: string;
  PEDIDO?: string | number;
  Pedido?: string | number;
  CLIENTE?: string;
  Cliente?: string;
  ATM?: string;
  'ATM ID'?: string;
  DIRECCION?: string;
  Direccion?: string;
  LOCALIDAD?: string;
  Localidad?: string;
  PROVINCIA?: string;
  'TECNICO ZONA'?: string;
  'Tecnico Zona'?: string;
  'TECNICO ASISTIO'?: string;
  'Tecnico Asig'?: string;
  'MARCA ALTA'?: string;
  'Fecha Alta'?: string;
  'MARCA INICIO'?: string;
  'Marca Arribo'?: string;
  'MARCA FIN'?: string;
  'TIEMPO DE ASISTENCIA'?: string;
  'Tiempo Labor'?: string;
  'Fecha Vto SLA'?: string;
  'Tiempo SLA Exededido'?: string;
  'Dif sincro'?: number | string;
  'DETALLE FALLA'?: string;
  'Falla Informada'?: string;
  'Falla Encontrada'?: string;
  MODELO?: string;
  Modelo?: string;
  'OBSERVACIONES CONTROL'?: string;
  Observaciones?: string;
  'PROBLEMA ENCONTRADO'?: string;
  TIEMPOACREDITACION?: number | string;
  'NOTAS INTERNAS'?: string;
  'Notas Internas'?: string;
  STOCK?: number | string;
  Stock?: number | string;
  'CODIGO CIERRE'?: string;
  'Cod Cierre'?: string;
  'CONCEPTO LLAMADA'?: string;
  TIPO?: string;
  Tipo?: string;
  'SOLICITUD REPUESTO'?: string;
  'CUMPLIO SLA'?: number;
  'CUMPLIO SLA TR'?: number;
  'Cumplio SLA TS'?: number;
  'Cumplio SLA TR'?: number;
  'TIEMPO SLA EXCEDIDO'?: string;
  'MINUTOS SLA EXCEDIDO'?: number;
  'HORAS SLA EXCEDIDAS'?: number;
  REGION?: string;
  'FALLA RECURRENTE'?: string;
  'Falla Recurrente'?: string;
  NEGOCIO?: string;
  Negocio?: string;
  'ZONA LOCAL'?: string;
  'Zona Local'?: string;
  'TIPO ATENCIÓN'?: string;
  ID?: string;
  Mes?: number | string;
  'Nombre del mes'?: string;
  Fabricante?: string;
  MPCR?: string;
  'Fin de semana'?: string;
  Semana?: number | string;
  'Semana del año'?: number | string;
  Año?: number | string;
  Día?: string;
  'Utiliza Repuesto'?: string;
  'Fecha Recurrente'?: number | string;
  Fallador?: string;
  [key: string]: any;
}

export interface SlaOfficialSheetSummary {
  total: number;
  tsCumplidos: number;
  tsVencidos: number;
  pctTs: number;
  pctTsFuera: number;
  trCumplidos: number;
  trVencidos: number;
  pctTr: number;
  pctTrFuera: number;
  pedidosConExceso: number;
  totalMinutosExcedidos: number;
  totalHorasExcedidas: number;
  promedioHorasPorVencidoTs: number;
}

export interface AnalisisMetadata {
  fechaActualizacion: string;
  fechaActualizacionSuspendidos?: string;
  fechaActualizacionSla?: string;
  fechaActualizacionTelca?: string;
  fuente: string;
  totalSuspendidos: number;
  totalSla: number;
  totalTelca: number;
  totalGeneral: number;
  slaOficial?: {
    patagonia?: SlaOfficialSheetSummary;
    suroeste?: SlaOfficialSheetSummary;
    consolidado?: SlaOfficialSheetSummary;
  };
}

// ==========================================
// Auditoría Causal de SLA - Causa Raíz Patagonia
// ==========================================

export type SlaCausalidadCategoria =
  | 'CAT_A_STOCK_CENTRAL'
  | 'CAT_B_REPOSICION_SF'
  | 'CAT_C_DESVIO_OPERATIVO'
  | 'CAT_D_COT_INCORRECTO'
  | 'CAT_E_CLIENTE_TERCEROS'
  | 'CAT_F_SIN_REPUESTO_INFO';

export type CotConsistencia =
  | 'CONSISTENTE'
  | 'INCONSISTENTE_CULPO_AL_TECNICO'
  | 'INCONSISTENTE_REPUESTO_FICTICIO'
  | 'DISCREPANCIA_OPERATIVA'
  | 'SIN_DECLARACION_COT';

export interface SlaCausalidadAuditItem {
  id: string;
  pedido: string;
  cliente: string;
  luno: string;
  entidad: string;
  equipo: string;
  localidad: string;
  provincia: string;
  zona: string;
  zonaLocal: string;
  region: string;
  tecnicoAsig: string;
  tecnicoZona: string;
  fechaAlta: string;
  fechaFin: string;
  codCierre?: string;
  mes?: number;
  semana?: number;
  tiempoSlaExcedidoStr: string;
  tiempoSlaExcedidoMinutos: number;
  horasExcedidas: number;
  cumplioSlaTs?: 0 | 1;
  cumplioSlaTr?: 0 | 1;
  stockFlow: number;
  motivoCot: string;
  motivoCotDetalle: string;
  
  tieneRepuestoBuzon: boolean;
  idUnicoInstala?: string;
  pnInstalado?: string;
  descInstalado?: string;
  esStockFijo: boolean;
  
  tieneSolicitudPendienteSf: boolean;
  solicitudPendienteDetalle?: {
    nroSolicitud: string | number;
    fechaSolicitudStr: string;
    cantStkCentral: number | null;
    tipoParte: string;
    concepto: string;
    diasDemora: number;
  } | null;

  categoria: SlaCausalidadCategoria;
  categoriaCodigo: 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
  categoriaTitulo: string;
  causaRaizEstimada: string;
  responsabilidadPrincipal: 'LOGISTICA_CENTRAL' | 'LOGISTICA_REPOSICION_SF' | 'TECNICA_CAMPO' | 'COT_MESA' | 'CLIENTE_TERCEROS' | 'SIN_EVIDENCIA';

  consistenciaCot: CotConsistencia;
  esInconsistenciaCot: boolean;
  detalleConsistencia: string;

  evidenciaObservable: string[];
  riesgosOperativos: string[];
  accionesRecomendadas: string[];
}

export interface SlaCausalidadesResumen {
  fechaCorte: string;
  totalVencidos: number;
  totalVencidosTr?: number;
  totalHorasSlaPerdidas: number;
  promedioHorasPorVencido: number;
  pedidosConRepuestoEnBuzon: number;
  porcentajeConRepuesto: number;
  slaOficial?: {
    patagonia?: SlaOfficialSheetSummary;
    suroeste?: SlaOfficialSheetSummary;
    consolidado?: SlaOfficialSheetSummary;
  };
  
  porCategoria: {
    catA_stockCentral: { count: number; horas: number; pct: number };
    catB_reposicionSf: { count: number; horas: number; pct: number };
    catC_desvioOperativo: { count: number; horas: number; pct: number };
    catD_cotIncorrecto: { count: number; horas: number; pct: number };
    catE_clienteTerceros: { count: number; horas: number; pct: number };
    catF_sinRepuestoInfo: { count: number; horas: number; pct: number };
  };

  responsabilidad: {
    logisticaCentralHoras: number;
    logisticaCentralCount: number;
    logisticaCentralPct: number;
    desvioTecnicoHoras: number;
    desvioTecnicoCount: number;
    desvioTecnicoPct: number;
    cotInconsistenciasCount: number;
    cotInconsistenciasPct: number;
    cotCulpoTecnicoInjustamente: number;
    cotInventoRepuesto: number;
    clienteTercerosCount: number;
  };

  topPnsCriticos: {
    pn: string;
    desc: string;
    pedidosCount: number;
    horasPerdidas: number;
    esSf: boolean;
    tecnicosAfectados: string[];
  }[];

  topTecnicosAfectados: {
    tecnico: string;
    zona: string;
    vencidosCount: number;
    horasPerdidas: number;
    porCatA_B: number;
    porCatC: number;
  }[];

  topEntidades: { entidad: string; vencidosCount: number; horasPerdidas: number }[];
  topLocalidades: { localidad: string; vencidosCount: number; horasPerdidas: number }[];
  inconsistenciasCotList: {
    pedido: string;
    tecnico: string;
    cliente: string;
    motivoCot: string;
    categoria: string;
    causaReal: string;
    tiempoExcedido: string;
    detalleConsistencia: string;
  }[];
}

export interface SlaCausalidadesDataset {
  metadata: {
    generadoEl: string;
    fuente: string;
  };
  resumen: SlaCausalidadesResumen;
  items: SlaCausalidadAuditItem[];
}

