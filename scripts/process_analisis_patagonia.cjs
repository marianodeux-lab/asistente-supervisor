const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const outDir = path.resolve(projectRoot, 'src/data');

console.log('🚀 Procesando Reportes de Análisis Atenciones (Patagonia & Suroeste)...');

// Cargar nómina estricta de técnicos a cargo de la supervisión (sin agregados foráneos)
function normTech(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function isUnassignedTech(val) {
  const n = normTech(val);
  return !n || n === '-' || n === '0' || n.includes('sin asignar');
}

const misTecnicosData = require(path.resolve(projectRoot, 'src/data/zonasTecnicosReferencia.json'));
const myTechSet = new Set();
const myTechCanonicalMap = new Map();
misTecnicosData.forEach(t => {
  const n = normTech(t.nombre);
  if (n) {
    myTechSet.add(n);
    myTechCanonicalMap.set(n, t);
  }
});

const mySuroesteZones = new Set(['IN BAR', 'IN CIP', 'IN NQN']);

// Helper para convertir tanto números seriales de Excel como strings a fecha formateada 'dd/mm/yyyy' y 'dd/mm/yyyy hh:mm'
function excelDateToString(val, includeTime = true, timeStr = '') {
  if (val === null || val === undefined || val === '') return '';
  
  let d = null;
  if (val instanceof Date) {
    d = val;
  } else if (typeof val === 'number') {
    if (val < 1) {
      const totalSec = Math.round(val * 86400);
      const h = Math.floor(totalSec / 3600).toString().padStart(2, '0');
      const min = Math.floor((totalSec % 3600) / 60).toString().padStart(2, '0');
      return `${h}:${min}`;
    }
    const epoch = new Date(Date.UTC(1899, 11, 30));
    d = new Date(epoch.getTime() + val * 86400000);
  } else if (typeof val === 'string') {
    const s = val.trim();
    if (s.includes('/')) {
      const parts = s.split(' ')[0].split('/');
      if (parts.length === 3) {
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        let year = parseInt(parts[2], 10);
        if (year < 100) year += 2000;
        d = new Date(year, month, day);
      }
    } else if (s.includes('-')) {
      const parsed = new Date(s);
      if (!isNaN(parsed.getTime())) d = parsed;
    }
  }

  if (d && !isNaN(d.getTime())) {
    const day = (d.getUTCDate ? d.getUTCDate() : d.getDate()).toString().padStart(2, '0');
    const month = ((d.getUTCMonth ? d.getUTCMonth() : d.getMonth()) + 1).toString().padStart(2, '0');
    const year = d.getUTCFullYear ? d.getUTCFullYear() : d.getFullYear();
    const dateStr = `${day}/${month}/${year}`;
    if (!includeTime) return dateStr;
    const time = timeStr ? String(timeStr).trim().slice(0, 5) : '00:00';
    return `${dateStr} ${time}`.trim();
  }

  return String(val).trim();
}

function getWeekNumber(date) {
  if (!date) return 1;
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES_NOMBRES = {
  1: 'Enero', 2: 'Febrero', 3: 'Marzo', 4: 'Abril', 5: 'Mayo', 6: 'Junio',
  7: 'Julio', 8: 'Agosto', 9: 'Septiembre', 10: 'Octubre', 11: 'Noviembre', 12: 'Diciembre'
};

// Helper universal para extraer información de calendario (Día, Semana, Mes, Fin de Semana)
function getDateInfo(val, fechaStrFallback) {
  let d = null;
  if (typeof val === 'number') {
    d = new Date(Date.UTC(1899, 11, 30) + val * 86400000);
  } else {
    const s = String(val || fechaStrFallback || '').trim();
    if (s.includes('/')) {
      const parts = s.split(' ')[0].split('/');
      if (parts.length === 3) {
        const day = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1;
        let year = parseInt(parts[2], 10);
        if (year < 100) year += 2000;
        d = new Date(Date.UTC(year, month, day));
      }
    } else if (s.includes('-')) {
      const parsed = new Date(s);
      if (!isNaN(parsed.getTime())) d = parsed;
    }
  }

  if (d && !isNaN(d.getTime())) {
    const dayIndex = d.getUTCDay();
    const monthNum = d.getUTCMonth() + 1;
    return {
      dia: DIAS_SEMANA[dayIndex],
      semana: getWeekNumber(d),
      mes: monthNum,
      mesNum: monthNum,
      mesNombre: MESES_NOMBRES[monthNum] || 'Septiembre',
      finDeSemana: (dayIndex === 0 || dayIndex === 6) ? 'Sí' : 'No',
      ts: d.getTime()
    };
  }

  return {
    dia: 'miércoles',
    semana: 38,
    mes: 9,
    mesNum: 9,
    mesNombre: 'Septiembre',
    finDeSemana: 'No',
    ts: 0
  };
}

const ZONA_TECNICA_TO_LOCAL = {
  'IN MDP 1': 'Atlántica',
  'IN MDP 2': 'Atlántica',
  'IN MDP3': 'Atlántica',
  'IN COS': 'Atlántica',
  'IN SRO': 'La Pampa',
  'IN PCO': 'La Pampa',
  'IN PCO1': 'La Pampa',
  'IN TDL': 'Oeste',
  'IN TRQ': 'Oeste',
  'IN OLA': 'Oeste',
  'IN BB2': 'Centro',
  'IN VIE': 'Centro',
  'IN TRE': 'Sur',
  'IN COM': 'Sur',
  'IN BAR': 'Suroeste',
  'IN CIP': 'Suroeste',
  'IN NQN': 'Suroeste',
  'IN RIT': 'Contratistas',
  'IN TDF': 'Contratistas',
  'IN RGA': 'Contratistas'
};

const myTechMap = myTechCanonicalMap;

function resolveZonaLocal(rawZona, tecName) {
  const tNorm = normTech(tecName);
  if (tNorm && myTechMap.has(tNorm)) {
    return myTechMap.get(tNorm).zonaLocal;
  }
  if (rawZona && ZONA_TECNICA_TO_LOCAL[rawZona.trim()]) {
    return ZONA_TECNICA_TO_LOCAL[rawZona.trim()];
  }
  return 'General';
}

// Helper para discriminar Negocio: SMART BOX / CIMA / GLORY / SNBC = Cash Today
function getNegocio(r) {
  const tipo = String(r['TIPO'] || r['Tipo'] || '').trim().toUpperCase();
  const mod = String(r['MODELO'] || r['Modelo'] || '').trim().toUpperCase();
  const marca = String(r['MARCA'] || r['Marca'] || r['MARCA_DESC'] || '').trim().toUpperCase();
  const tipoSeg = String(r['TIPOSEG'] || r['Tipo Seg'] || '').trim();

  if (marca.includes('SMART BOX') || marca.includes('SMARTBOX') || marca.includes('GUNNEBO')) return 'Cash Today';
  if (marca.includes('CRP')) return 'CRP';
  if (tipo.includes('SMART BOX') || mod.includes('SMART BOX') || mod.includes('CIMA') || 
      mod.includes('CTI') || mod.includes('CTE') || mod.includes('SDM') || 
      mod.includes('GLORY') || mod.includes('P500') || mod.includes('P1000') || 
      mod.includes('P1001') || mod.includes('KISAN') || mod.includes('INLANE')) {
    return 'Cash Today';
  }
  return tipoSeg || 'ATM';
}

// ==========================================
// 1. PROCESAR SLA PRIMERO (para extraer pedidos que usaron repuestos en la realidad)
// ==========================================
console.log('⚙️ Procesando Reportes de SLA...');
const fSlaPat = path.resolve(projectRoot, 'Reportes/Reporte Sla Patagonia.xls');
const fSlaSur = path.resolve(projectRoot, 'Reportes/Reporte Sla Suroeste.xls');

function parseSlaFlag(val) {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return val === 0 ? 0 : 1;
  const s = String(val).trim().toLowerCase();
  if (!s) return null;
  if (s === '0' || s === 'n' || s === 'no' || s === 'false') return 0;
  if (s === '1' || s === 's' || s === 'si' || s === 'sí' || s === 'true') return 1;
  const num = Number(s);
  if (!isNaN(num)) return num === 0 ? 0 : 1;
  return null;
}

function parseTiempoExcedido(raw) {
  if (raw === null || raw === undefined || raw === '' || raw === '-') {
    return { str: '00:00', isExceeded: false, exactMinutes: 0, hours: 0 };
  }
  if (typeof raw === 'number') {
    if (raw <= 0) {
      const absSec = Math.round(Math.abs(raw) * 86400);
      const h = String(Math.floor(absSec / 3600)).padStart(2, '0');
      const m = String(Math.floor((absSec % 3600) / 60)).padStart(2, '0');
      const sec = String(absSec % 60).padStart(2, '0');
      return { str: raw === 0 ? '00:00' : `-${h}:${m}:${sec}`, isExceeded: false, exactMinutes: 0, hours: 0 };
    }
    const totalSec = Math.round(raw * 86400);
    const h = String(Math.floor(totalSec / 3600)).padStart(2, '0');
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const sec = String(totalSec % 60).padStart(2, '0');
    const exactMinutes = totalSec / 60;
    return { str: `${h}:${m}:${sec}`, isExceeded: exactMinutes > 0, exactMinutes, hours: Number((exactMinutes / 60).toFixed(2)) };
  }
  const s = String(raw).trim();
  const isNegative = s.startsWith('-');
  const clean = s.replace(/^[+-]/, '').trim();
  const parts = clean.split(':').map(Number);
  if (parts.length >= 2 && parts.every(n => !isNaN(n))) {
    const h = Math.abs(parts[0] || 0);
    const m = Math.abs(parts[1] || 0);
    const sec = parts.length >= 3 ? Math.abs(parts[2] || 0) : 0;
    const exactMinutes = h * 60 + m + sec / 60;
    if (isNegative || exactMinutes <= 0) {
      return { str: s, isExceeded: false, exactMinutes: 0, hours: 0 };
    }
    return { str: s, isExceeded: true, exactMinutes, hours: Number((exactMinutes / 60).toFixed(2)) };
  }
  return { str: s, isExceeded: false, exactMinutes: 0, hours: 0 };
}

function summarizeOfficialAcc(acc) {
  const total = acc.total;
  const totalHorasExcedidas = Number((acc.exactMinutes / 60).toFixed(1));
  return {
    total,
    tsCumplidos: acc.tsCumplidos,
    tsVencidos: acc.tsVencidos,
    pctTs: total > 0 ? Number(((acc.tsCumplidos / total) * 100).toFixed(2)) : 0,
    pctTsFuera: total > 0 ? Number(((acc.tsVencidos / total) * 100).toFixed(2)) : 0,
    trCumplidos: acc.trCumplidos,
    trVencidos: acc.trVencidos,
    pctTr: total > 0 ? Number(((acc.trCumplidos / total) * 100).toFixed(2)) : 0,
    pctTrFuera: total > 0 ? Number(((acc.trVencidos / total) * 100).toFixed(2)) : 0,
    pedidosConExceso: acc.pedidosConExceso,
    totalMinutosExcedidos: Math.round(acc.exactMinutes),
    totalHorasExcedidas,
    promedioHorasPorVencidoTs: acc.tsVencidos > 0 ? Number((totalHorasExcedidas / acc.tsVencidos).toFixed(1)) : 0
  };
}

let slaData = [];
let maxFechaFinSlaTs = 0;
let maxFechaFinSlaStr = '13/09/2026';
const ordersWithStockInSla = new Set();
const ordersWithBuzonPart = new Set();
const SLA_VALID_CLOSURES = new Set(['CEF', 'CEFIC', 'COMPL']);

function normalizeCleanOrder(raw) {
  return String(raw || '').trim().replace(/^#/, '').replace(/-\d+$/, '').split('-')[0].trim();
}

const fBuzonMov = path.resolve(projectRoot, 'Reportes/Reporte Buzon Movimientos.xlsx');
if (fs.existsSync(fBuzonMov)) {
  const wbBuz = XLSX.readFile(fBuzonMov);
  const rawBuz = XLSX.utils.sheet_to_json(wbBuz.Sheets[wbBuz.SheetNames[0]], { defval: '' });
  rawBuz.forEach((r) => {
    const cp = normalizeCleanOrder(r['PEDIDO'] || r['Pedido']);
    const tec = String(r['TECNICO'] || r['Tecnico'] || '').trim();
    if (cp && (!tec || myTechMap.has(normTech(tec)))) {
      ordersWithBuzonPart.add(cp);
    }
  });
}

const officialSlaAcc = {
  PATAGONIA: { total: 0, tsCumplidos: 0, tsVencidos: 0, trCumplidos: 0, trVencidos: 0, pedidosConExceso: 0, exactMinutes: 0 },
  SUROESTE: { total: 0, tsCumplidos: 0, tsVencidos: 0, trCumplidos: 0, trVencidos: 0, pedidosConExceso: 0, exactMinutes: 0 }
};

function processSlaFile(filePath, isSuroeste = false) {
  if (!fs.existsSync(filePath)) return [];
  const wb = XLSX.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json(ws, { range: 5, defval: '' });
  const regionKey = isSuroeste ? 'SUROESTE' : 'PATAGONIA';
  const regAcc = officialSlaAcc[regionKey];

  const result = [];
  raw.forEach((r) => {
    const ped = String(r['Pedido'] || r['PEDIDO'] || '').trim();
    if (!ped || ped.toLowerCase().includes('total')) return;

    const rawZona = String(r['Zona'] || r['ZONA'] || '').trim();
    if (isSuroeste && !mySuroesteZones.has(rawZona)) {
      return;
    }

    const codCierre = String(r['Cod Cierre'] || r['CODIGOCIERRE'] || '').trim().toUpperCase();
    if (!SLA_VALID_CLOSURES.has(codCierre)) return;

    const rawTecAsig = String(r['Tecnico Asig'] || '').trim();
    const rawTecZona = String(r['Tecnico Zona'] || '').trim();
    const matchedTech = !isUnassignedTech(rawTecAsig)
      ? myTechMap.get(normTech(rawTecAsig))
      : myTechMap.get(normTech(rawTecZona));
    if (!matchedTech) return;

    const tsFlag = parseSlaFlag(r['Cumplio SLA TS']);
    const trFlag = parseSlaFlag(r['Cumplio SLA TR']);
    if (tsFlag === null && trFlag === null) return;

    const cumplioSlaTs = tsFlag !== null ? tsFlag : 1;
    const cumplioSlaTr = trFlag !== null ? trFlag : cumplioSlaTs;

    const rawTiempoExcedido = r['Tiempo SLA Exededido'] !== undefined && r['Tiempo SLA Exededido'] !== ''
      ? r['Tiempo SLA Exededido']
      : (r['Tiempo SLA Excedido'] || '00:00');
    const parsedExc = parseTiempoExcedido(rawTiempoExcedido);

    // 1. Acumular resumen oficial depurado (CEF, CEFIC, COMPL + técnicos supervisados, sin TELCA*)
    regAcc.total++;
    if (cumplioSlaTs === 1) regAcc.tsCumplidos++; else regAcc.tsVencidos++;
    if (cumplioSlaTr === 1) regAcc.trCumplidos++; else regAcc.trVencidos++;
    if (parsedExc.isExceeded && (cumplioSlaTs === 0 || cumplioSlaTr === 0)) {
      regAcc.pedidosConExceso++;
      regAcc.exactMinutes += parsedExc.exactMinutes;
    }

    const rawFechaFin = r['Fecha Fin'] || r['FECHA FIN'] || r['Marca Fin'];
    const rawHoraFin = r['Hora Fin'] || r['HORA FIN'] || '';
    const marcaFinStr = excelDateToString(rawFechaFin, true, rawHoraFin);
    const fechaFinStr = excelDateToString(rawFechaFin, false);

    const dateInfo = getDateInfo(rawFechaFin, fechaFinStr);
    if (dateInfo.ts > maxFechaFinSlaTs) {
      maxFechaFinSlaTs = dateInfo.ts;
      maxFechaFinSlaStr = fechaFinStr;
    }

    const cleanPed = normalizeCleanOrder(ped);
    const rawStock = r['Stock'];
    const hasStockFlow = Boolean(rawStock && rawStock !== 0 && rawStock !== '0' && String(rawStock).trim() !== '');
    const hasPart = hasStockFlow || ordersWithBuzonPart.has(cleanPed);
    if (hasPart) {
      ordersWithStockInSla.add(cleanPed);
    }

    const tecAsistio = matchedTech.nombre;
    const tecZona = myTechMap.get(normTech(rawTecZona))?.nombre || matchedTech.nombre;
    const negocio = getNegocio(r);
    const zonaLocal = matchedTech.zonaLocal || resolveZonaLocal(rawZona, tecAsistio);

    const rawFechaAlta = r['Fecha Alta'] || r['FECHA ALTA'] || r['Fecha Cita'];
    const rawHoraAlta = r['Hora Alta'] || r['HORA ALTA'] || '';
    const marcaAltaStr = excelDateToString(rawFechaAlta, true, rawHoraAlta);

    const rawFechaArribo = r['Fecha Arribo'] || r['FECHA ARRIBO'] || r['Fecha Inicio'] || r['FECHA INICIO'];
    const rawHoraArribo = r['Hora Arribo'] || r['HORA ARRIBO'] || '';
    const marcaInicioStr = excelDateToString(rawFechaArribo, true, rawHoraArribo);

    const tiempoLabor = String(r['Tiempo Labor'] || r['Tiempo Neto SLA'] || r['TIEMPO LABOR'] || '').trim();
    const difSincro = String(r['Demora Inicio'] || r['Adic Espera'] || r['Obs Adicional Espera'] || '').trim() || '-';
    const detalleFalla = String(r['Falla Informada'] || r['Falla Encontrada'] || r['FALLA INFORMADA'] || '').trim();
    const modelo = String(r['Modelo'] || r['MODELO'] || '').trim();
    const obsControl = String(r['Observaciones'] || r['OBSERVACIONES'] || '').trim();

    const row = {
      id: `sla_${ped}`,
      PEDIDO: ped,
      REGION: regionKey,
      CLIENTE: String(r['Cliente'] || r['CLIENTE'] || '').trim(),
      ATM: String(r['ATM ID'] || r['ATM'] || '').trim(),
      DIRECCION: String(r['Direccion'] || r['DIRECCION'] || '').trim(),
      LOCALIDAD: String(r['Localidad'] || r['LOCALIDAD'] || '').trim(),
      PROVINCIA: String(r['Provincia'] || r['PROVINCIA'] || '').trim(),
      ZONA: rawZona,
      'ZONA LOCAL': zonaLocal,
      'TECNICO ASISTIO': tecAsistio,
      'TECNICO ZONA': tecZona,
      'MARCA ALTA': marcaAltaStr || fechaFinStr,
      'MARCA INICIO': marcaInicioStr || '-',
      'FECHA FIN': fechaFinStr,
      'MARCA FIN': marcaFinStr,
      'TIEMPO DE ASISTENCIA': tiempoLabor || '-',
      'Tiempo SLA Exededido': parsedExc.str,
      'TIEMPO SLA EXCEDIDO': parsedExc.str,
      'MINUTOS SLA EXCEDIDO': Math.round(parsedExc.exactMinutes),
      'HORAS SLA EXCEDIDAS': parsedExc.hours,
      'Dif sincro': difSincro,
      'DETALLE FALLA': detalleFalla || 'Falla Informada SLA',
      MODELO: modelo || 'ATM',
      MPCR: modelo || 'ATM',
      'OBSERVACIONES CONTROL': obsControl || '-',
      'CODIGO CIERRE': codCierre || 'COMPL',
      'CUMPLIO SLA': cumplioSlaTs,
      'Cumplio SLA TS': cumplioSlaTs,
      'CUMPLIO SLA TR': cumplioSlaTr,
      'Cumplio SLA TR': cumplioSlaTr,
      'FALLA RECURRENTE': String(r['Falla Recurrente'] || 'N').trim().toUpperCase() === 'S' ? 'S' : 'N',
      NEGOCIO: negocio,
      'CONCEPTO LLAMADA': String(r['Tipo'] || 'SERVICE CALL').trim(),
      'Utiliza Repuesto': hasPart ? 'Sí' : 'No',
      Stock: hasStockFlow ? String(rawStock).trim() : (hasPart ? 1 : 0),
      'Fin de semana': dateInfo.finDeSemana,
      Semana: dateInfo.semana,
      Mes: dateInfo.mesNum,
      'Nombre del mes': dateInfo.mesNombre,
      Día: dateInfo.dia
    };
    result.push(row);
  });
  return result;
}

if (fs.existsSync(fSlaPat)) {
  const patSlaRows = processSlaFile(fSlaPat, false);
  const surSlaRows = processSlaFile(fSlaSur, true);
  slaData = [...patSlaRows, ...surSlaRows];
  console.log(`✅ SLA procesado desde Reportes/: ${slaData.length} registros (Patagonia: ${patSlaRows.length}, Suroeste: ${surSlaRows.length})`);
  console.log(`   Pedidos únicos con repuesto utilizado (Stock en SLA): ${ordersWithStockInSla.size} (${((ordersWithStockInSla.size / slaData.length) * 100).toFixed(1)}%)`);
  console.log(`   Última Fecha Fin detectada en SLA: ${maxFechaFinSlaStr}`);
}

// ==========================================
// 2. PROCESAR SUSPENDIDOS Y EXTRAER TELCA
// ==========================================
console.log('⚙️ Procesando Reportes de Suspendidos y extrayendo Atenciones Remotas (TELCA)...');
const fSuspPat = path.resolve(projectRoot, 'Reportes/Reporte Suspendidos Patagonia.xls');
const fSuspSur = path.resolve(projectRoot, 'Reportes/Reporte Suspendidos Suroeste.xls');

let suspendidosData = [];
const extractedTelcaRows = [];
let maxFechaFinSuspendidosTs = 0;
let maxFechaFinSuspendidosStr = '16/09/2026';
let maxFechaFinTelcaTs = 0;
let maxFechaFinTelcaStr = '16/09/2026';

function processSuspendidosFile(filePath, isSuroeste = false) {
  if (!fs.existsSync(filePath)) return [];
  const wb = XLSX.readFile(filePath);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });

  const result = [];
  raw.forEach((r) => {
    const ped = String(r['PEDIDO'] || r['Pedido'] || '').trim();
    if (!ped || ped.toLowerCase().includes('total')) return;

    const rawZona = String(r['ZONA'] || r['Zona'] || '').trim();
    const isMyZone = !isSuroeste || mySuroesteZones.has(rawZona);

    const tecAsistio = String(r['TECNICOASISTIO'] || '').trim();
    const tecAsignado = String(r['TECNICO'] || '').trim();
    const tecZona = String(r['TECNICOZONA'] || '').trim();
    const tecFinal = tecAsistio || tecAsignado || tecZona;

    const codCierre = String(r['CODIGOCIERRE'] || r['Cod Cierre'] || '').trim().toUpperCase();

    const rawFechaFin = r['FECHAFIN'] || r['FECHA FIN'] || r['Fecha Fin'] || r['MARCA FIN'];
    const rawHoraFin = r['HORAFIN'] || r['Hora Fin'] || '';
    const marcaFinStr = excelDateToString(rawFechaFin, true, rawHoraFin);
    const fechaFinStr = excelDateToString(rawFechaFin, false);
    const dateInfo = getDateInfo(rawFechaFin, fechaFinStr);

    const rawFechaAlta = r['FECHAALTA'] || r['FECHA ALTA'];
    const rawHoraAlta = r['HORAALTA'] || r['HORA ALTA'] || '';
    const marcaAltaStr = excelDateToString(rawFechaAlta, true, rawHoraAlta);

    const rawFechaInicio = r['FECHAINICIO'] || r['FECHALLEGADA'] || r['FECHA INICIO'];
    const rawHoraInicio = r['HORAINICIO'] || r['HORALLEGADA'] || r['HORA INICIO'] || '';
    const marcaInicioStr = excelDateToString(rawFechaInicio, true, rawHoraInicio);

    const tiempoLabor = String(r['TIEMPODEASISTENCIA'] || r['TIEMPO DE ASISTENCIA'] || '').trim();
    const detalleFalla = String(r['DETALLEFALLA'] || r['DETALLEPROBLEMA'] || r['PROBLEMAENCONTRADO'] || '').trim();
    const modelo = String(r['MODELO'] || '').trim();
    const obsControl = String(r['OBSERVACIONESCONTROL'] || '').trim();
    const conceptoLlamada = String(r['CONCEPTOLLAMADA'] || r['TIPO'] || 'SERVICE CALL').trim();
    const negocio = getNegocio(r);
    const zonaLocal = resolveZonaLocal(rawZona, tecAsistio || tecAsignado || tecZona);

    // 1. Si es cierre TELCA, TELFA o MONITOREO -> Extraer hacia Atenciones Remotas (analisisTelcaData)
    if (codCierre.startsWith('TELCA') || codCierre === 'TELFA' || codCierre.includes('MONITOREO')) {
      if (!isMyZone) return; // Solo zonas de supervisión para Suroeste (IN BAR, IN CIP, IN NQN)

      if (dateInfo.ts > maxFechaFinTelcaTs) {
        maxFechaFinTelcaTs = dateInfo.ts;
        maxFechaFinTelcaStr = fechaFinStr;
      }

      const telcaRow = {
        id: `telca_${ped}`,
        PEDIDO: ped,
        CLIENTE: String(r['CLIENTE'] || r['Cliente'] || '').trim(),
        ATM: String(r['ATM'] || r['ATM ID'] || '').trim(),
        DIRECCION: String(r['DIRECCION'] || r['Direccion'] || '').trim(),
        LOCALIDAD: String(r['LOCALIDAD'] || r['Localidad'] || '').trim(),
        PROVINCIA: String(r['PROVINCIA'] || r['Provincia'] || '').trim(),
        ZONA: rawZona,
        'ZONA LOCAL': zonaLocal,
        'TECNICO ZONA': tecFinal,
        'TECNICO ASISTIO': '',
        'MARCA ALTA': marcaAltaStr || fechaFinStr,
        FECHAALTA: excelDateToString(rawFechaAlta, false),
        'FECHA FIN': fechaFinStr,
        'MARCA FIN': marcaFinStr,
        'TIEMPO DE ASISTENCIA': tiempoLabor || '-',
        'Dif sincro': '-',
        'DETALLE FALLA': detalleFalla || 'Atención Remota TELCA',
        MODELO: modelo || 'Cash Today',
        MPCR: modelo || 'Cash Today',
        'OBSERVACIONES CONTROL': obsControl || '-',
        'CODIGO CIERRE': codCierre,
        'CONCEPTO LLAMADA': conceptoLlamada || 'TELCA',
        'CUMPLIO SLA': 1,
        'FALLA RECURRENTE': String(r['FALLARECURRENTE'] || r['Falla Recurrente'] || 'N').trim().toUpperCase() === 'S' ? 'S' : 'N',
        NEGOCIO: negocio,
        'Utiliza Repuesto': 'No',
        Stock: 0,
        'Fin de semana': dateInfo.finDeSemana,
        Semana: dateInfo.semana,
        Mes: dateInfo.mesNum,
        'Nombre del mes': dateInfo.mesNombre,
        Día: dateInfo.dia
      };
      extractedTelcaRows.push(telcaRow);
      return;
    }

    if (codCierre === 'DERIV') {
      return;
    }

    // 2. Pedidos presenciales con visita a campo: EXCLUSIVAMENTE técnicos a cargo del supervisor
    const activeFieldTech = !isUnassignedTech(tecAsistio) ? tecAsistio : tecAsignado;
    if (isUnassignedTech(activeFieldTech)) {
      return;
    }

    const matchedTech = myTechMap.get(normTech(activeFieldTech));
    if (!matchedTech) {
      return;
    }

    if (dateInfo.ts > maxFechaFinSuspendidosTs) {
      maxFechaFinSuspendidosTs = dateInfo.ts;
      maxFechaFinSuspendidosStr = fechaFinStr;
    }

    const cleanPed = normalizeCleanOrder(ped);
    const usedPartInSla = ordersWithStockInSla.has(cleanPed) || ordersWithBuzonPart.has(cleanPed);
    const canonicalZonaTech = myTechMap.get(normTech(tecZona))?.nombre || matchedTech.nombre;

    const row = {
      id: `susp_${ped}`,
      PEDIDO: ped,
      CLIENTE: String(r['CLIENTE'] || r['Cliente'] || '').trim(),
      ATM: String(r['ATM'] || r['ATM ID'] || '').trim(),
      DIRECCION: String(r['DIRECCION'] || r['Direccion'] || '').trim(),
      LOCALIDAD: String(r['LOCALIDAD'] || r['Localidad'] || '').trim(),
      PROVINCIA: String(r['PROVINCIA'] || r['Provincia'] || '').trim(),
      ZONA: rawZona,
      'ZONA LOCAL': matchedTech.zonaLocal || zonaLocal,
      'TECNICO ASISTIO': matchedTech.nombre,
      'TECNICO ZONA': canonicalZonaTech,
      'MARCA ALTA': marcaAltaStr || fechaFinStr,
      FECHAALTA: excelDateToString(rawFechaAlta, false),
      'MARCA INICIO': marcaInicioStr || '-',
      'FECHA FIN': fechaFinStr,
      'MARCA FIN': marcaFinStr,
      'CODIGO CIERRE': codCierre || 'COMPL',
      'TIEMPO DE ASISTENCIA': tiempoLabor || '-',
      'Dif sincro': '-',
      'DETALLE FALLA': detalleFalla || '-',
      MODELO: modelo || 'ATM',
      MPCR: modelo || 'ATM',
      'OBSERVACIONES CONTROL': obsControl || '-',
      'CONCEPTO LLAMADA': conceptoLlamada,
      'CUMPLIO SLA': (String(r['CUMPLIOSLASOLUCION']).toUpperCase() === 'S' || Number(r['CUMPLIOSLASOLUCION']) === 1) ? 1 : 0,
      'FALLA RECURRENTE': String(r['FALLARECURRENTE'] || r['Falla Recurrente'] || 'N').trim().toUpperCase() === 'S' ? 'S' : 'N',
      NEGOCIO: negocio,
      'Utiliza Repuesto': usedPartInSla ? 'Sí' : 'No',
      Stock: usedPartInSla ? 1 : 0,
      'Fin de semana': dateInfo.finDeSemana,
      Semana: dateInfo.semana,
      Mes: dateInfo.mesNum,
      'Nombre del mes': dateInfo.mesNombre,
      Día: dateInfo.dia
    };
    result.push(row);
  });
  return result;
}

if (fs.existsSync(fSuspPat)) {
  const patRows = processSuspendidosFile(fSuspPat, false);
  const surRows = processSuspendidosFile(fSuspSur, true);
  suspendidosData = [...patRows, ...surRows];
  const suspWithStockCount = suspendidosData.filter(r => r['Utiliza Repuesto'] === 'Sí').length;
  console.log(`✅ Suspendidos con visitas procesados desde Reportes/: ${suspendidosData.length} registros (Patagonia: ${patRows.length}, Suroeste: ${surRows.length})`);
  console.log(`   Atenciones asociadas a pedidos con repuesto en SLA: ${suspWithStockCount} (${((suspWithStockCount / suspendidosData.length) * 100).toFixed(1)}%)`);
  console.log(`   Última FECHA FIN detectada en Suspendidos: ${maxFechaFinSuspendidosStr}`);
} else {
  console.log('⚠️ No se encontraron archivos en Reportes/, leyendo fallback...');
}

// ==========================================
// 3. MERGE Y ACTUALIZACIÓN CERRADOS TELCA
// ==========================================
console.log(`⚙️ Procesando TELCA: ${extractedTelcaRows.length} registros extraídos de los reportes 2026...`);
let telcaData = [];
const telcaMap = new Map();

const existingTelcaPath = path.join(outDir, 'analisisTelcaData.json');
if (fs.existsSync(existingTelcaPath)) {
  try {
    const prev = JSON.parse(fs.readFileSync(existingTelcaPath, 'utf8'));
    prev.forEach(r => {
      const p = String(r.PEDIDO || '').trim();
      if (p && !p.toLowerCase().includes('total')) telcaMap.set(p, r);
    });
    console.log(`✅ Telca Data previa cargada: ${telcaMap.size} registros`);
  } catch (e) {
    console.warn('No se pudo leer analisisTelcaData.json previo');
  }
}

// Sobrescribir / agregar todos los registros 2026 extraídos de los reportes actuales
extractedTelcaRows.forEach(r => {
  const p = String(r.PEDIDO || '').trim();
  if (p && !p.toLowerCase().includes('total')) telcaMap.set(p, r);
});
telcaData = Array.from(telcaMap.values()).filter(r => !String(r.PEDIDO || '').toLowerCase().includes('total'));

// Guardar archivos JSON (sincronizando también public/data si existe)
const publicDataDir = path.resolve(projectRoot, 'public/data');
function writeSyncedJson(fileName, payload, pretty = false) {
  const str = pretty ? JSON.stringify(payload, null, 2) : JSON.stringify(payload);
  fs.writeFileSync(path.join(outDir, fileName), str);
  if (fs.existsSync(publicDataDir)) {
    fs.writeFileSync(path.join(publicDataDir, fileName), str);
  }
}

if (suspendidosData.length > 0) {
  writeSyncedJson('analisisSuspendidosData.json', suspendidosData);
}
if (slaData.length > 0) {
  writeSyncedJson('analisisSlaData.json', slaData);
}
if (telcaData.length > 0) {
  writeSyncedJson('analisisTelcaData.json', telcaData);
  console.log(`✅ Archivo analisisTelcaData.json guardado con éxito (${telcaData.length} registros totales)`);
}

const patOficial = summarizeOfficialAcc(officialSlaAcc.PATAGONIA);
const surOficial = summarizeOfficialAcc(officialSlaAcc.SUROESTE);
const consOficial = summarizeOfficialAcc({
  total: officialSlaAcc.PATAGONIA.total + officialSlaAcc.SUROESTE.total,
  tsCumplidos: officialSlaAcc.PATAGONIA.tsCumplidos + officialSlaAcc.SUROESTE.tsCumplidos,
  tsVencidos: officialSlaAcc.PATAGONIA.tsVencidos + officialSlaAcc.SUROESTE.tsVencidos,
  trCumplidos: officialSlaAcc.PATAGONIA.trCumplidos + officialSlaAcc.SUROESTE.trCumplidos,
  trVencidos: officialSlaAcc.PATAGONIA.trVencidos + officialSlaAcc.SUROESTE.trVencidos,
  pedidosConExceso: officialSlaAcc.PATAGONIA.pedidosConExceso + officialSlaAcc.SUROESTE.pedidosConExceso,
  exactMinutes: officialSlaAcc.PATAGONIA.exactMinutes + officialSlaAcc.SUROESTE.exactMinutes
});

// Guardar metadata con métricas oficiales TS y TR de la planilla SLA
const summary = {
  fechaActualizacion: maxFechaFinSuspendidosStr || '18/10/2026',
  fechaActualizacionSuspendidos: maxFechaFinSuspendidosStr || '18/10/2026',
  fechaActualizacionSla: maxFechaFinSlaStr || '18/10/2026',
  fechaActualizacionTelca: maxFechaFinTelcaStr || '18/10/2026',
  fuente: 'Reportes Activos (Patagonia & Suroeste - Técnicos Supervisados)',
  totalSuspendidos: suspendidosData.length,
  totalSla: slaData.length,
  totalTelca: telcaData.length,
  repuestosUtilizadosSla: ordersWithStockInSla.size,
  pctRepuestosSla: Number(((ordersWithStockInSla.size / (slaData.length || 1)) * 100).toFixed(1)),
  totalGeneral: suspendidosData.length + slaData.length + telcaData.length,
  slaOficial: {
    patagonia: patOficial,
    suroeste: surOficial,
    consolidado: consOficial
  }
};
fs.writeFileSync(path.join(outDir, 'analisisMetadata.json'), JSON.stringify(summary, null, 2));

console.log('🎉 Extracción y normalización de Análisis Atenciones completada con éxito!');
console.log(`📊 SLA Oficial Patagonia -> TS: ${patOficial.pctTs}% (${patOficial.tsCumplidos}/${patOficial.total}) | TR: ${patOficial.pctTr}% (${patOficial.trCumplidos}/${patOficial.total}) | Excedido: ${patOficial.totalHorasExcedidas} hs`);
console.log(`📊 SLA Oficial Suroeste  -> TS: ${surOficial.pctTs}% (${surOficial.tsCumplidos}/${surOficial.total}) | TR: ${surOficial.pctTr}% (${surOficial.trCumplidos}/${surOficial.total}) | Excedido: ${surOficial.totalHorasExcedidas} hs`);
