const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

const outDir = path.resolve(__dirname, '../src/data');
if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

console.log('Extracting Reference Files & Base Instalada...');

// 1. Extract Zonas Técnicos (Supervisor Reference Base)
let fileZt = path.resolve(__dirname, '../Reportes/Base Instalada/Zonas Técnicos.xlsx');
if (!fs.existsSync(fileZt)) {
  fileZt = path.resolve(__dirname, '../Reportes/Datos/Zonas Técnicos.xlsx');
}

let zonasTecnicosList = [];
if (fs.existsSync(fileZt)) {
  const wb = XLSX.readFile(fileZt);
  const ws = wb.Sheets['Tecnicos Base Instalada'] || wb.Sheets[wb.SheetNames[0]];
  const raw = XLSX.utils.sheet_to_json(ws, { defval: '' });
  
  zonasTecnicosList = raw.map(r => ({
    nombre: String(r['TECNICO ZONA'] || '').trim(),
    zonaTecnica: String(r['ZONA TÉCNICA'] || '').trim(),
    region: String(r['REGIÓN'] || 'PATAGONIA').trim(),
    zonaLocal: String(r['Zona Local'] || '').trim(),
    atm: Number(r['ATM']) || 0,
    cashToday: Number(r['Cash Today']) || 0,
    subTotal: Number(r['Sub-Total']) || 0
  })).filter(z => z.nombre && z.zonaLocal && z.nombre.toLowerCase() !== 'total');
}
fs.writeFileSync(path.join(outDir, 'zonasTecnicosReferencia.json'), JSON.stringify(zonasTecnicosList, null, 2));

function normTechName(val) {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}
const mySupervisorTechMap = new Map();
zonasTecnicosList.forEach(z => {
  const n = normTechName(z.nombre);
  if (n) mySupervisorTechMap.set(n, z.nombre);
});

// 2. Extract Modelos MPCR
const fileMpcr = path.resolve(__dirname, '../Reportes/Datos/Modelos MPCR.xlsx');
let modelosMpcrList = [];
let callRateBenchmarks = [];

if (fs.existsSync(fileMpcr)) {
  const wb = XLSX.readFile(fileMpcr);
  if (wb.Sheets['MPCR']) {
    const raw = XLSX.utils.sheet_to_json(wb.Sheets['MPCR'], { defval: '' });
    modelosMpcrList = raw.map(r => ({
      fabricante: r['Fabricante'] || '',
      modeloBase: r['Modelo Base'] || '',
      modelos: r['MODELOS'] || '',
      mpcr: r['MPCR'] || '',
      negocio: r['Negocio'] || 'ATM',
      marcaDesc: r['MARCA_DESC'] || '',
      modeloDesc: r['MODELO_DESC'] || ''
    })).filter(m => m.fabricante || m.modeloBase || m.mpcr);
  }

  if (wb.Sheets['Call Rate']) {
    const rawCr = XLSX.utils.sheet_to_json(wb.Sheets['Call Rate'], { defval: '' });
    callRateBenchmarks = rawCr.map(r => ({
      fabricante: r['Fabricante'] || '',
      mpcr: r['MPCR'] || '',
      callRateTarget: typeof r['Call Rate'] === 'number' ? r['Call Rate'] : parseFloat(r['Call Rate']) || 0.35
    })).filter(c => c.fabricante || c.mpcr);
  }
}
fs.writeFileSync(path.join(outDir, 'modelosMpcrData.json'), JSON.stringify({ modelos: modelosMpcrList, benchmarks: callRateBenchmarks }, null, 2));

// Helper for MPCR lookup
function getMpcr(marca, modelo) {
  const mNorm = String(modelo || '').trim().toLowerCase();
  const maNorm = String(marca || '').trim().toLowerCase();
  const found = modelosMpcrList.find(m => {
    if (m.modeloDesc && m.modeloDesc.toLowerCase() === mNorm) return true;
    if (m.modelos && mNorm.includes(m.modelos.toLowerCase())) return true;
    if (m.modeloBase && mNorm.includes(m.modeloBase.toLowerCase())) return true;
    return false;
  });
  if (found) return found.mpcr;
  if (maNorm.includes('grg')) return 'GRG';
  if (maNorm.includes('opteva')) return 'OPTEVA';
  if (maNorm.includes('glory')) return 'GLORY';
  if (maNorm.includes('snbc')) return 'SNBC';
  return marca || 'OTRO';
}

function getPlantaCabecera(zona, localidad) {
  const z = String(zona || '').trim().toUpperCase();
  if (z.includes('BB2') || z.includes('BAHIA')) return 'Bahía Blanca';
  if (z.includes('MDP') || z.includes('COS') || z.includes('MAR DEL PLATA')) return 'Mar del Plata';
  if (z.includes('TDL') || z.includes('TANDIL')) return 'Tandil';
  if (z.includes('OLA') || z.includes('OLAVARRIA')) return 'Olavarría';
  if (z.includes('TRQ') || z.includes('TRENQUE')) return 'Trenque Lauquen';
  if (z.includes('SRO') || z.includes('SANTA ROSA')) return 'Santa Rosa';
  if (z.includes('PCO') || z.includes('PICO')) return 'General Pico';
  if (z.includes('VIE') || z.includes('VIEDMA')) return 'Viedma';
  if (z.includes('TRE') || z.includes('TRELEW') || z.includes('MADRYN')) return 'Trelew';
  if (z.includes('COM') || z.includes('COMODORO')) return 'Comodoro Rivadavia';
  if (z.includes('RGA') || z.includes('GALLEGOS')) return 'Río Gallegos';
  if (z.includes('RIT') || z.includes('TERCERO')) return 'Río Tercero';
  if (z.includes('TDF') || z.includes('USHUAIA') || z.includes('GRANDE')) return 'Ushuaia';
  if (z.includes('BAR') || z.includes('BARILOCHE')) return 'Bariloche';
  if (z.includes('CIP') || z.includes('CIPOLLETTI')) return 'Cipolletti';
  if (z.includes('NQN') || z.includes('NEUQUEN')) return 'Neuquén';
  if (localidad) return String(localidad).trim();
  return zona || 'Sin Asignar';
}

function parseDate(val) {
  if (!val) return null;
  if (typeof val === 'number') {
    return new Date(Math.round((val - 25569) * 86400 * 1000));
  }
  const s = String(val).trim();
  if (s.includes('/')) {
    const parts = s.split('/');
    if (parts.length === 3) {
      const d = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      let y = parseInt(parts[2], 10);
      if (y < 100) y += 2000;
      return new Date(y, m, d);
    }
  }
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatFecha(d) {
  if (!d) return '-';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

function calcAntiguedad(d) {
  if (!d) return '-';
  const refDate = new Date(2026, 8, 7); // Septiembre 2026
  let years = refDate.getFullYear() - d.getFullYear();
  let months = refDate.getMonth() - d.getMonth();
  if (months < 0) {
    years--;
    months += 12;
  }
  if (years < 0) return '0 meses';
  if (years === 0 && months === 0) return '< 1 mes';
  if (years === 0) return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  if (months === 0) return `${years} ${years === 1 ? 'año' : 'años'}`;
  return `${years} ${years === 1 ? 'año' : 'años'} ${months} ${months === 1 ? 'mes' : 'meses'}`;
}

// 3. Extract Stock Fijo (ONLY SUPERVISOR ASSIGNED TECHNICIANS - COLUMNS A to D ONLY)
let fileSf = path.resolve(__dirname, '../Reportes/Repuestos/Stock Fijo Asignado.xls');
if (!fs.existsSync(fileSf)) {
  fileSf = path.resolve(__dirname, '../Reportes/Datos/StockFijo.xls');
}
let stockFijoList = [];
if (fs.existsSync(fileSf)) {
  const wb = XLSX.readFile(fileSf);
  const ws = wb.Sheets[wb.SheetNames[0]];
  const matrix = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
  if (matrix.length > 1) {
    const hdrAD = (matrix[0] || []).slice(0, 4).map(h => String(h || '').trim());
    const idxPn = hdrAD.findIndex(h => /^pn$/i.test(h));
    const idxBase = hdrAD.findIndex(h => /base\s*stock/i.test(h));
    const idxTipo = hdrAD.findIndex(h => /^tipo$/i.test(h));
    const idxMin = hdrAD.findIndex(h => /cant\s*minima/i.test(h));

    const cPn = idxPn !== -1 ? idxPn : 0;
    const cBase = idxBase !== -1 ? idxBase : 1;
    const cTipo = idxTipo !== -1 ? idxTipo : 2;
    const cMin = idxMin !== -1 ? idxMin : 3;

    for (let i = 1; i < matrix.length; i++) {
      const colsAD = (matrix[i] || []).slice(0, 4); // Desestimar columnas E+
      const pn = String(colsAD[cPn] || '').trim().toUpperCase();
      const rawTec = String(colsAD[cBase] || '').trim();
      const canonicalName = mySupervisorTechMap.get(normTechName(rawTec));
      if (!pn || !canonicalName) continue;
      stockFijoList.push({
        pn,
        tecnico: canonicalName,
        tipo: String(colsAD[cTipo] || 'STOCK FIJO').trim(),
        cantMinima: Number(colsAD[cMin]) || 0
      });
    }
  }
}
fs.writeFileSync(path.join(outDir, 'stockFijoData.json'), JSON.stringify(stockFijoList, null, 2));

// 4. Extract Base Instalada Clientes (Agosto 2026 BASE) con Fuente de Verdad
const fileAgo = path.resolve(__dirname, '../Reportes/Base Instalada/2026/2026/Agosto.xlsx');
let baseInstaladaClientesList = [];

// Load Fuente de Verdad Catalog
const fdvJsonPath = path.join(outDir, 'fuenteDeVerdadData.json');
let fdvMap = new Map();
if (fs.existsSync(fdvJsonPath)) {
  const fdvObj = JSON.parse(fs.readFileSync(fdvJsonPath, 'utf8'));
  (fdvObj.catalog || []).forEach(item => {
    const key = `${(item.marcaOriginal || '').trim().toUpperCase()}|||${(item.modeloOriginal || '').trim().toUpperCase()}`;
    fdvMap.set(key, item);
  });
}

function resolveTaxonomyFromFdv(marcaRaw, modeloRaw) {
  const marca = (marcaRaw || '').trim();
  const modelo = (modeloRaw || '').trim();
  const key = `${marca.toUpperCase()}|||${modelo.toUpperCase()}`;
  if (fdvMap.has(key)) return fdvMap.get(key);

  const marcaUpper = marca.toUpperCase();
  let negocio = 'ATM';
  if (marcaUpper.includes('SMART BOX') || marcaUpper.includes('SMARTBOX') || marcaUpper.includes('GUNNEBO')) {
    negocio = 'Cash Today';
  } else if (marcaUpper.includes('CRP')) {
    negocio = 'CRP';
  }
  return {
    marcaOriginal: marca,
    modeloOriginal: modelo,
    negocio,
    fabricante: negocio === 'CRP' ? 'Prosegur CRP' : (negocio === 'Cash Today' ? 'SNBC' : 'Diebold Nixdorf'),
    modeloBase: modelo,
    modeloEstandar: modelo,
    mpcr: negocio === 'Cash Today' ? 'GLORY' : (negocio === 'CRP' ? 'CRP' : 'OPTEVA'),
    callRateTarget: 0.5
  };
}

if (fs.existsSync(fileAgo)) {
  const wbAgo = XLSX.readFile(fileAgo);
  const wsAgo = wbAgo.Sheets['BASE'] || wbAgo.Sheets[wbAgo.SheetNames[0]];
  const rawAgo = XLSX.utils.sheet_to_json(wsAgo, { defval: '' });
  
  baseInstaladaClientesList = rawAgo.map(r => {
    const d = parseDate(r['FECHAHABILITACION']);
    const slaText = r['SLA_R'] ? (`${r['SLA_R']}h`) : (r['SLA_S'] ? (`${r['SLA_S']}h`) : '-');
    const marcaRaw = String(r['MARCA_DESC'] || r['MARCA'] || '').trim();
    const modeloRaw = String(r['MODELO_DESC'] || r['MODELO'] || '').trim();
    const red = String(r['RED'] || '').trim();
    
    const tax = resolveTaxonomyFromFdv(marcaRaw, modeloRaw);

    return {
      cliente: String(r['CLIENTE_DESC'] || r['CLIENTE'] || '').trim(),
      atm: String(r['COD_EQUIPO'] || r['ATM'] || r['LUNO'] || '').trim(),
      serie: String(r['SERIE_ATM'] || r['SERIE'] || '').trim(),
      direccion: String(r['DENOMINACION'] || r['UBICACION'] || r['DIRECCION'] || '').trim(),
      localidad: String(r['LOCALIDAD'] || '').trim(),
      provincia: String(r['PROVINCIA'] || '').trim(),
      distancia: String(r['KM'] || '0').trim(),
      mpcr: tax.mpcr,
      red: red,
      sla: slaText,
      tecnicoZona: String(r['TECNICO_ZONA'] || '').trim(),
      antiguedad: calcAntiguedad(d),
      fechaHabilitacion: formatFecha(d),
      // Standardized Fuente de Verdad Metadata
      fabricante: tax.fabricante,
      modelo: tax.modeloEstandar,
      modeloBase: tax.modeloBase,
      modeloOriginal: modeloRaw,
      marcaOriginal: marcaRaw,
      region: String(r['REGIONTECNICO'] || 'PATAGONIA').trim(),
      plantaCabecera: getPlantaCabecera(r['ZONA_DESC'], r['LOCALIDAD']),
      negocio: tax.negocio,
      esCashToday: tax.negocio === 'Cash Today',
      recaudador: String(r['RECAUDADOR'] || '').trim(),
      callRateTarget: tax.callRateTarget
    };
  }).filter(e => e.cliente || e.atm);
}
fs.writeFileSync(path.join(outDir, 'baseInstaladaClientesData.json'), JSON.stringify(baseInstaladaClientesList, null, 2));

console.log(`✅ Extracted:
- ${modelosMpcrList.length} Modelos MPCR
- ${stockFijoList.length} Registros de Stock Fijo (Exclusivo Técnicos Asignados)
- ${zonasTecnicosList.length} Técnicos con Base Normalizada
- ${baseInstaladaClientesList.length} Equipos en Base Instalada`);
