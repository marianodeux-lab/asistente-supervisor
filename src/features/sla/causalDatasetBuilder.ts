import { isSlaValidClosure } from '../../core/reportRules';
import { normalizeTechName } from '../../core/supervisedTechnicians';
import { ReportSyncService } from '../../services/reportSyncService';
import {
  AnalisisRow,
  CotConsistencia,
  SlaCausalidadAuditItem,
  SlaCausalidadCategoria,
  SlaCausalidadesDataset,
  SolicitudesStockState,
  StockFijoItem,
} from '../../types';
import { SlaTsTrMetricSummary } from './slaMetricsEngine';

export interface CausalCrossSources {
  buzonByPed: Map<string, any[]>;
  sfSet: Set<string>;
  mlpDict: Record<string, string>;
  solMap: Map<string, any[]>;
}

export async function loadCausalCrossSources(): Promise<CausalCrossSources> {
  const [buzRes, sfRes, mlpRes, solRes] = await Promise.all([
    ReportSyncService.fetchActiveDataset<any[]>('buzon_movimientos_activo'),
    ReportSyncService.fetchActiveDataset<StockFijoItem[]>('stock_fijo_activo'),
    ReportSyncService.fetchActiveDataset<Record<string, string>>('master_lp_activo'),
    ReportSyncService.fetchActiveDataset<SolicitudesStockState>('solicitudes_stock_activo'),
  ]);
  const buzonList = buzRes.data?.payload || ((await import('../../data/buzonMovimientosData.json')).default as any[]);
  const sfList = sfRes.data?.payload || ((await import('../../data/stockFijoData.json')).default as StockFijoItem[]);
  const mlpDict = mlpRes.data?.payload || ((await import('../../data/masterLpMap.json')).default as Record<string, string>);
  const solState = solRes.data?.payload || ((await import('../../data/solicitudesStockData.json')).default as unknown as SolicitudesStockState);

  const buzonByPed = new Map<string, any[]>();
  buzonList.forEach((b) => {
    const p = String(b.cleanPed || b.pedido || '')
      .trim()
      .replace(/^#/, '')
      .replace(/-\d+$/, '')
      .split('-')[0]
      .trim();
    if (!p) return;
    if (!buzonByPed.has(p)) buzonByPed.set(p, []);
    buzonByPed.get(p)!.push(b);
  });

  const sfSet = new Set<string>();
  sfList.forEach((s) => sfSet.add(`${normalizeTechName(s.tecnico)}|${String(s.pn || '').toUpperCase().trim()}`));

  const solMap = new Map<string, any[]>();
  [...(solState.stockFijo || []), ...(solState.consumibles || []), ...(solState.herramientas || [])].forEach((s) => {
    const k = `${normalizeTechName(s.tecnico)}|${String(s.pn || '').toUpperCase().trim()}`;
    if (!solMap.has(k)) solMap.set(k, []);
    solMap.get(k)!.push(s);
  });

  return { buzonByPed, sfSet, mlpDict, solMap };
}

export function buildCausalDataset(
  slaRows: AnalisisRow[],
  slaOficial: { patagonia?: SlaTsTrMetricSummary; suroeste?: SlaTsTrMetricSummary; consolidado?: SlaTsTrMetricSummary },
  sources: CausalCrossSources
): SlaCausalidadesDataset {
  const { buzonByPed, sfSet, mlpDict, solMap } = sources;
  const expiredRows = slaRows.filter((r) => {
    const cod = String(r['CODIGO CIERRE'] || (r as any)['Cod Cierre'] || 'COMPL').trim().toUpperCase();
    if (!isSlaValidClosure(cod)) return false;
    return Number(r['Cumplio SLA TS'] ?? r['CUMPLIO SLA']) === 0;
  });

  const catCounts: Record<SlaCausalidadCategoria, { count: number; horas: number; pct: number }> = {
    CAT_A_STOCK_CENTRAL: { count: 0, horas: 0, pct: 0 }, CAT_B_REPOSICION_SF: { count: 0, horas: 0, pct: 0 },
    CAT_C_DESVIO_OPERATIVO: { count: 0, horas: 0, pct: 0 }, CAT_D_COT_INCORRECTO: { count: 0, horas: 0, pct: 0 },
    CAT_E_CLIENTE_TERCEROS: { count: 0, horas: 0, pct: 0 }, CAT_F_SIN_REPUESTO_INFO: { count: 0, horas: 0, pct: 0 },
  };
  let totalHoras = 0, conRepCount = 0, incCotCount = 0, culpoTecCount = 0, invRepCount = 0;
  const pnMap = new Map<string, { pn: string; desc: string; pedidosCount: number; horasPerdidas: number; esSf: boolean; tecnicos: Set<string> }>();
  const tecMap = new Map<string, { tecnico: string; zona: string; vencidosCount: number; horasPerdidas: number; porCatA_B: number; porCatC: number }>();
  const entMap = new Map<string, { entidad: string; vencidosCount: number; horasPerdidas: number }>();
  const locMap = new Map<string, { localidad: string; vencidosCount: number; horasPerdidas: number }>();

  const items: SlaCausalidadAuditItem[] = expiredRows.map((r) => {
    const ped = String(r.PEDIDO || '').trim();
    const cleanPed = ped.replace(/^#/, '').replace(/-\d+$/, '').split('-')[0].trim();
    const tec = String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || '');
    const movs = buzonByPed.get(cleanPed) || [];
    const mov = movs.find((m) => (m.instalaBase || m.pnInstalado || '').length >= 3) || movs[0];
    const pnInst = mov ? String(mov.instalaBase || mov.pnInstalado || '').trim().toUpperCase() : '';
    const tieneRep = Boolean(pnInst && pnInst !== '-');
    const descInst = pnInst ? mov?.instalaDesc || mlpDict[pnInst] || `Parte ${pnInst}` : '';
    const sfKey = `${normalizeTechName(tec)}|${pnInst}`;
    const esSf = tieneRep ? sfSet.has(sfKey) : false;
    const sol = tieneRep ? (solMap.get(sfKey) || [])[0] || null : null;
    const stockFlow = Number(r.Stock || 0) || 0;
    const motivoCot = String(r.MOTIVO_COT || 'Sin motivo informado');
    const motivoDet = String(r.MOTIVO_COT_DET || '');
    const normCot = motivoCot.toLowerCase();

    let categoria: SlaCausalidadCategoria = 'CAT_F_SIN_REPUESTO_INFO';
    let categoriaCodigo: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' = 'F';
    let categoriaTitulo = 'Atención Sin Cambio de Partes / Causa Operativa';
    let responsabilidadPrincipal: SlaCausalidadAuditItem['responsabilidadPrincipal'] = 'SIN_EVIDENCIA';
    let causaRaizEstimada = 'Resolución sin instalación de partes en Buzón ni solicitud de Flow Stock.';

    if (tieneRep) {
      conRepCount++;
      if (!esSf) {
        categoria = 'CAT_A_STOCK_CENTRAL'; categoriaCodigo = 'A'; categoriaTitulo = 'Dependencia Legítima de Stock Central';
        responsabilidadPrincipal = 'LOGISTICA_CENTRAL'; causaRaizEstimada = `PN ${pnInst} no pertenece al Stock Fijo de ${tec}; requirió despacho de Almacén Central.`;
      } else if (sol) {
        categoria = 'CAT_B_REPOSICION_SF'; categoriaCodigo = 'B'; categoriaTitulo = 'Incumplimiento de Reposición Stock Fijo';
        responsabilidadPrincipal = 'LOGISTICA_REPOSICION_SF'; causaRaizEstimada = `PN ${pnInst} de Stock Fijo tenía solicitud previa pendiente N° ${sol.solicitud} en Central.`;
      } else {
        categoria = 'CAT_C_DESVIO_OPERATIVO'; categoriaCodigo = 'C'; categoriaTitulo = 'Posible Desvío Operativo';
        responsabilidadPrincipal = 'TECNICA_CAMPO'; causaRaizEstimada = `PN ${pnInst} pertenece al Stock Fijo de ${tec} sin solicitud de reposición abierta.`;
      }
    } else if (stockFlow > 0) {
      categoria = 'CAT_A_STOCK_CENTRAL'; categoriaCodigo = 'A'; categoriaTitulo = 'Dependencia de Abastecimiento Flow Stock';
      responsabilidadPrincipal = 'LOGISTICA_CENTRAL'; causaRaizEstimada = `Solicitud Flow Stock N° ${stockFlow} aguardando abastecimiento central.`;
    } else if (/cliente|acceso|llave|sucursal|horario/.test(normCot)) {
      categoria = 'CAT_E_CLIENTE_TERCEROS'; categoriaCodigo = 'E'; categoriaTitulo = 'Cliente / Factores Externos';
      responsabilidadPrincipal = 'CLIENTE_TERCEROS'; causaRaizEstimada = `Vencimiento por acceso/horario del cliente (${motivoDet || motivoCot}).`;
    }

    let consistenciaCot: CotConsistencia = 'CONSISTENTE';
    let esInc = false;
    let detCons = 'Declaración del COT consistente con la trazabilidad.';
    if (/tecnico|técnico/.test(normCot) && (categoriaCodigo === 'A' || categoriaCodigo === 'B')) {
      consistenciaCot = 'INCONSISTENTE_CULPO_AL_TECNICO'; esInc = true; culpoTecCount++;
      detCons = `COT imputó al técnico ("${motivoCot}") pese a demora logística de repuestos (${categoriaTitulo}).`;
    } else if (/repuesto|stock/.test(normCot) && !tieneRep && stockFlow === 0) {
      consistenciaCot = 'INCONSISTENTE_REPUESTO_FICTICIO'; esInc = true; invRepCount++;
      detCons = 'COT declaró "Repuesto" sin Flow Stock ni instalación en Buzón.';
    } else if (/repuesto|stock/.test(normCot) && categoriaCodigo === 'C') {
      consistenciaCot = 'DISCREPANCIA_OPERATIVA'; esInc = true;
      detCons = 'COT indicó "Repuesto" en pieza de Stock Fijo sin pedido de reposición.';
    } else if (motivoCot === 'Sin motivo informado') {
      consistenciaCot = 'SIN_DECLARACION_COT'; detCons = 'Sin motivo fuera de SLA informado por COT.';
    }
    if (esInc) incCotCount++;

    const hs = Number(r['HORAS SLA EXCEDIDAS'] || 0);
    const mins = Number(r['MINUTOS SLA EXCEDIDO'] || 0);
    totalHoras += hs;
    catCounts[categoria].count++; catCounts[categoria].horas += hs;

    if (pnInst) {
      if (!pnMap.has(pnInst)) pnMap.set(pnInst, { pn: pnInst, desc: descInst, pedidosCount: 0, horasPerdidas: 0, esSf, tecnicos: new Set() });
      const pe = pnMap.get(pnInst)!; pe.pedidosCount++; pe.horasPerdidas += hs; pe.tecnicos.add(tec);
    }
    if (!tecMap.has(tec)) tecMap.set(tec, { tecnico: tec, zona: String(r['ZONA LOCAL'] || r.ZONA || ''), vencidosCount: 0, horasPerdidas: 0, porCatA_B: 0, porCatC: 0 });
    const te = tecMap.get(tec)!; te.vencidosCount++; te.horasPerdidas += hs;
    if (categoriaCodigo === 'A' || categoriaCodigo === 'B') te.porCatA_B++;
    if (categoriaCodigo === 'C') te.porCatC++;

    const cli = String(r.CLIENTE || 'Otras');
    if (!entMap.has(cli)) entMap.set(cli, { entidad: cli, vencidosCount: 0, horasPerdidas: 0 });
    entMap.get(cli)!.vencidosCount++; entMap.get(cli)!.horasPerdidas += hs;

    const loc = String(r.LOCALIDAD || 'General');
    if (!locMap.has(loc)) locMap.set(loc, { localidad: loc, vencidosCount: 0, horasPerdidas: 0 });
    locMap.get(loc)!.vencidosCount++; locMap.get(loc)!.horasPerdidas += hs;

    return {
      id: `audit_${ped}`, pedido: ped, cliente: cli, luno: String(r.ATM || ''), entidad: cli, equipo: String(r.MODELO || 'ATM'),
      localidad: loc, provincia: String(r.PROVINCIA || ''), zona: String(r.ZONA || ''), zonaLocal: String(r['ZONA LOCAL'] || ''),
      region: String(r.REGION || 'PATAGONIA'), tecnicoAsig: tec, tecnicoZona: String(r['TECNICO ZONA'] || tec),
      fechaAlta: String(r['MARCA ALTA'] || ''), fechaFin: String(r['FECHA FIN'] || ''),
      codCierre: String(r['CODIGO CIERRE'] || 'COMPL').trim().toUpperCase(),
      mes: Number(r.Mes) || undefined, semana: Number(r.Semana) || undefined,
      tiempoSlaExcedidoStr: String(r['TIEMPO SLA EXCEDIDO'] || '00:00'), tiempoSlaExcedidoMinutos: mins, horasExcedidas: Number(hs.toFixed(1)),
      cumplioSlaTs: 0, cumplioSlaTr: Number(r['Cumplio SLA TR'] ?? 1) === 0 ? 0 : 1, stockFlow, motivoCot, motivoCotDetalle: motivoDet,
      tieneRepuestoBuzon: tieneRep, idUnicoInstala: mov?.idInstala || mov?.idUnicoInstala || '', pnInstalado: pnInst, descInstalado: descInst,
      esStockFijo: esSf, tieneSolicitudPendienteSf: Boolean(sol),
      solicitudPendienteDetalle: sol ? { nroSolicitud: sol.solicitud, fechaSolicitudStr: sol.fecha, cantStkCentral: sol.cantStkCentral, tipoParte: sol.tipoParte, concepto: sol.concepto, diasDemora: 0 } : null,
      categoria, categoriaCodigo, categoriaTitulo, causaRaizEstimada, responsabilidadPrincipal, consistenciaCot, esInconsistenciaCot: esInc, detalleConsistencia: detCons,
      evidenciaObservable: [tieneRep ? `PN instalado en Buzón: ${pnInst} (${descInst})` : 'Sin repuesto en Buzón', `Declaración COT: ${motivoCot}`],
      riesgosOperativos: [], accionesRecomendadas: [],
    };
  });

  const denom = items.length || 1;
  (Object.keys(catCounts) as SlaCausalidadCategoria[]).forEach((k) => {
    catCounts[k].pct = Number(((catCounts[k].count / denom) * 100).toFixed(1));
    catCounts[k].horas = Number(catCounts[k].horas.toFixed(1));
  });

  return {
    metadata: { generadoEl: new Date().toISOString(), fuente: 'Cruce Web Multi-PC (SLA × Buzón × Stock Fijo × Solicitudes)' },
    resumen: {
      fechaCorte: new Date().toLocaleDateString('es-AR'), totalVencidos: items.length, totalVencidosTr: slaOficial.consolidado?.trVencidos,
      totalHorasSlaPerdidas: Number(totalHoras.toFixed(1)), promedioHorasPorVencido: Number((totalHoras / denom).toFixed(1)),
      pedidosConRepuestoEnBuzon: conRepCount, porcentajeConRepuesto: Number(((conRepCount / denom) * 100).toFixed(1)), slaOficial,
      porCategoria: {
        catA_stockCentral: catCounts.CAT_A_STOCK_CENTRAL, catB_reposicionSf: catCounts.CAT_B_REPOSICION_SF,
        catC_desvioOperativo: catCounts.CAT_C_DESVIO_OPERATIVO, catD_cotIncorrecto: catCounts.CAT_D_COT_INCORRECTO,
        catE_clienteTerceros: catCounts.CAT_E_CLIENTE_TERCEROS, catF_sinRepuestoInfo: catCounts.CAT_F_SIN_REPUESTO_INFO,
      },
      responsabilidad: {
        logisticaCentralHoras: Number((catCounts.CAT_A_STOCK_CENTRAL.horas + catCounts.CAT_B_REPOSICION_SF.horas).toFixed(1)),
        logisticaCentralCount: catCounts.CAT_A_STOCK_CENTRAL.count + catCounts.CAT_B_REPOSICION_SF.count,
        logisticaCentralPct: Number((catCounts.CAT_A_STOCK_CENTRAL.pct + catCounts.CAT_B_REPOSICION_SF.pct).toFixed(1)),
        desvioTecnicoHoras: catCounts.CAT_C_DESVIO_OPERATIVO.horas, desvioTecnicoCount: catCounts.CAT_C_DESVIO_OPERATIVO.count,
        desvioTecnicoPct: catCounts.CAT_C_DESVIO_OPERATIVO.pct, cotInconsistenciasCount: incCotCount,
        cotInconsistenciasPct: Number(((incCotCount / denom) * 100).toFixed(1)), cotCulpoTecnicoInjustamente: culpoTecCount,
        cotInventoRepuesto: invRepCount, clienteTercerosCount: catCounts.CAT_E_CLIENTE_TERCEROS.count,
      },
      topPnsCriticos: Array.from(pnMap.values()).sort((a, b) => b.pedidosCount - a.pedidosCount).slice(0, 15).map((p) => ({ pn: p.pn, desc: p.desc, pedidosCount: p.pedidosCount, horasPerdidas: Number(p.horasPerdidas.toFixed(1)), esSf: p.esSf, tecnicosAfectados: Array.from(p.tecnicos) })),
      topTecnicosAfectados: Array.from(tecMap.values()).sort((a, b) => b.vencidosCount - a.vencidosCount).slice(0, 20).map((t) => ({ ...t, horasPerdidas: Number(t.horasPerdidas.toFixed(1)) })),
      topEntidades: Array.from(entMap.values()).sort((a, b) => b.vencidosCount - a.vencidosCount).slice(0, 10).map((e) => ({ ...e, horasPerdidas: Number(e.horasPerdidas.toFixed(1)) })),
      topLocalidades: Array.from(locMap.values()).sort((a, b) => b.vencidosCount - a.vencidosCount).slice(0, 10).map((l) => ({ ...l, horasPerdidas: Number(l.horasPerdidas.toFixed(1)) })),
      inconsistenciasCotList: items.filter((i) => i.esInconsistenciaCot).slice(0, 50).map((i) => ({ pedido: i.pedido, tecnico: i.tecnicoAsig, cliente: i.cliente, motivoCot: i.motivoCot, categoria: i.categoriaTitulo, causaReal: i.causaRaizEstimada, tiempoExcedido: i.tiempoSlaExcedidoStr, detalleConsistencia: i.detalleConsistencia })),
    },
    items,
  };
}
