const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');

try {
  const srcDataDir = path.resolve(__dirname, '../src/data');
  const publicDataDir = path.resolve(__dirname, '../public/data');
  if (!fs.existsSync(srcDataDir)) fs.mkdirSync(srcDataDir, { recursive: true });
  if (!fs.existsSync(publicDataDir)) fs.mkdirSync(publicDataDir, { recursive: true });

  console.log('=== PROCESANDO BASE INSTALADA MENSUAL (2026) — PATAGONIA & SUROESTE ===');

  const zonasRefPath = path.join(srcDataDir, 'zonasTecnicosReferencia.json');
  const zonasRef = fs.existsSync(zonasRefPath)
    ? JSON.parse(fs.readFileSync(zonasRefPath, 'utf8'))
    : [];

  const normName = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

  const techMap = new Map();
  const supervisedZoneCodes = new Set(['IN BAR', 'IN CIP', 'IN NQN']);
  zonasRef.forEach((z) => {
    const raw = z.nombre || z.tecnico || '';
    const n = normName(raw);
    if (n && n !== 'total') techMap.set(n, z);
    const zc = String(z.zonaTecnica || z.codigoZona || '').trim().toUpperCase();
    if (zc) supervisedZoneCodes.add(zc);
  });
  if (techMap.has('de simone, federico') && !techMap.has('torres, florencia')) {
    techMap.set('torres, florencia', techMap.get('de simone, federico'));
  }

  const fdvPath = path.join(srcDataDir, 'fuenteDeVerdadData.json');
  const catalogMap = new Map();
  if (fs.existsSync(fdvPath)) {
    const fdv = JSON.parse(fs.readFileSync(fdvPath, 'utf8'));
    (fdv.catalog || []).forEach((item) => {
      const key = `${String(item.marcaOriginal || '').trim().toUpperCase()}|||${String(item.modeloOriginal || '').trim().toUpperCase()}`;
      catalogMap.set(key, item);
    });
  }

  function resolveTaxonomy(marcaRaw, modeloRaw) {
    const marca = String(marcaRaw || '').trim();
    const modelo = String(modeloRaw || '').trim();
    const key = `${marca.toUpperCase()}|||${modelo.toUpperCase()}`;
    if (catalogMap.has(key)) return catalogMap.get(key);

    const mu = marca.toUpperCase();
    const mo = modelo.toUpperCase();
    const isCtd = /SMART\s*BOX|GUNNEBO|SNBC|CTE1|CTE2|CTI|DI90S|GLORY|P500|P1000|P1001|CIMA|SDM500|INLANE|KISAN|KD30|PMINI|MEI|ROBOTIZADA/.test(`${mu} ${mo}`) || (mo.includes('TAS') && !mo.includes('OPTEVA'));
    const negocio = mu.includes('CRP') || mo.includes('CRP') ? 'CRP' : isCtd ? 'Cash Today' : 'ATM';

    let fabricante = 'Diebold Nixdorf';
    let mpcr = 'OPTEVA';
    if (negocio === 'CRP') {
      fabricante = 'Prosegur CRP';
      mpcr = 'CRP';
    } else if (negocio === 'Cash Today') {
      if (/CIMA|SDM500|INLANE/.test(mo)) { fabricante = 'CIMA'; mpcr = 'CIMA'; }
      else if (/GLORY|P500|P1000|P1001|PMINI/.test(mo)) { fabricante = 'GLORY'; mpcr = 'GLORY'; }
      else if (/GUNNEBO/.test(`${mu} ${mo}`)) { fabricante = 'Gunnebo'; mpcr = 'GUNNEBO'; }
      else { fabricante = 'SNBC'; mpcr = 'SNBC'; }
    } else {
      if (mu.includes('GRG') || mo.includes('DT-7000') || mo.includes('H22') || mo.includes('H34') || mo.includes('H68') || mo.includes('P280')) {
        fabricante = 'GRG Banking';
        mpcr = 'GRG';
      } else if (/CS280|CS285|CS2070|TDE\s*45|WINCOR|PROCOMP/.test(`${mu} ${mo}`)) {
        fabricante = 'Wincor';
        mpcr = 'WINCOR';
      }
    }

    return {
      marcaOriginal: marca,
      modeloOriginal: modelo,
      negocio,
      fabricante,
      modeloBase: modelo,
      modeloEstandar: modelo,
      mpcr,
      callRateTarget: negocio === 'Cash Today' ? 0.35 : 0.5,
    };
  }

  function resolvePlantaCabecera(zonaRaw, locRaw) {
    const z = String(zonaRaw || '').trim().toUpperCase();
    if (z.includes('MDP') || z.includes('COS')) return 'Mar del Plata / Costa';
    if (z.includes('BB2') || z.includes('BAHIA')) return 'Bahía Blanca';
    if (z.includes('TDL')) return 'Tandil';
    if (z.includes('OLA') || z.includes('CSZ')) return 'Olavarría';
    if (z.includes('TRQ')) return 'Trenque Lauquen';
    if (z.includes('SRO')) return 'Santa Rosa';
    if (z.includes('PCO')) return 'General Pico';
    if (z.includes('VIE')) return 'Viedma';
    if (z.includes('NQN') || z.includes('CIP')) return 'Neuquén / Alto Valle';
    if (z.includes('BAR')) return 'Bariloche';
    if (z.includes('TRE')) return 'Trelew / Madryn';
    if (z.includes('COM')) return 'Comodoro Rivadavia';
    if (z.includes('RGA') || z.includes('RIT')) return 'Río Gallegos / Santa Cruz';
    if (z.includes('TDF')) return 'Tierra del Fuego';
    return String(locRaw || zonaRaw || 'Patagonia').trim();
  }

  function parseDate(val) {
    if (!val) return null;
    if (typeof val === 'number') return new Date(Math.round((val - 25569) * 86400 * 1000));
    const s = String(val).trim();
    const parts = s.split('/');
    if (parts.length === 3) {
      let y = parseInt(parts[2], 10);
      if (y < 100) y += 2000;
      const d = new Date(y, parseInt(parts[1], 10) - 1, parseInt(parts[0], 10));
      return isNaN(d.getTime()) ? null : d;
    }
    return null;
  }

  function formatFecha(d) {
    if (!d) return '-';
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function calcAntiguedad(d) {
    if (!d) return '-';
    const ref = new Date(2026, 10, 30);
    let years = ref.getFullYear() - d.getFullYear();
    let months = ref.getMonth() - d.getMonth();
    if (months < 0) { years--; months += 12; }
    if (years < 0) return '0 meses';
    if (years === 0) return months <= 0 ? '< 1 mes' : `${months} ${months === 1 ? 'mes' : 'meses'}`;
    return months === 0 ? `${years} ${years === 1 ? 'año' : 'años'}` : `${years} ${years === 1 ? 'año' : 'años'} ${months} ${months === 1 ? 'mes' : 'meses'}`;
  }

  const MONTHS_2026 = [
    [1, 'Enero'], [2, 'Febrero'], [3, 'Marzo'], [4, 'Abril'],
    [5, 'Mayo'], [6, 'Junio'], [7, 'Julio'], [8, 'Agosto'],
    [9, 'Septiembre'], [10, 'Octubre'], [11, 'Noviembre'], [12, 'Diciembre'],
  ];

  const baseDir = path.resolve(__dirname, '../Reportes/Base Instalada/2026/2026');
  const monthlyCatalog = {};
  let latestFullRows = [];
  let latestMonthLabel = '';

  for (const [mesNum, mesNombre] of MONTHS_2026) {
    const fPath = path.join(baseDir, `${mesNombre}.xlsx`);
    if (!fs.existsSync(fPath)) continue;

    const wb = XLSX.readFile(fPath);
    const sheetName = wb.SheetNames.find((s) => s.trim().toUpperCase() === 'BASE') || wb.SheetNames[0];
    const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });

    const fullRows = [];
    const compactEquipos = [];

    for (const r of rawRows) {
      const hab = String(r['H'] ?? 'S').trim().toUpperCase();
      if (hab === 'N') continue;

      const rawZona = String(r['ZONA_DESC'] || r['ZONA'] || '').trim();
      const upperZona = rawZona.toUpperCase();
      const rawTec = String(r['TECNICO_ZONA'] || r['TECNICO ZONA'] || '').trim();
      const normTec = normName(rawTec);
      const matched = techMap.get(normTec);
      const isUnassigned = !normTec || normTec === '0' || normTec.includes('sin asignar');
      const isSupZone = supervisedZoneCodes.has(upperZona) || ['IN BAR', 'IN CIP', 'IN NQN'].some((z) => upperZona.includes(z));

      if (!matched && !(isUnassigned && isSupZone)) continue;

      const rawReg = String((matched && matched.region) || r['REGIONTECNICO'] || 'PATAGONIA').trim().toUpperCase();
      const canonicalRegion =
        rawReg.includes('CENTRO') || rawReg === 'SUROESTE' || ['IN BAR', 'IN CIP', 'IN NQN'].some((z) => upperZona.includes(z))
          ? 'SUROESTE'
          : 'PATAGONIA';

      const marcaRaw = String(r['MARCA_DESC'] || r['MARCA'] || '').trim();
      const modeloRaw = String(r['MODELO_DESC'] || r['MODELO'] || '').trim();
      const tax = resolveTaxonomy(marcaRaw, modeloRaw);
      const marca = (marcaRaw || (tax.negocio === 'Cash Today' ? 'SMART BOX' : tax.negocio === 'CRP' ? 'CRP' : 'OPTEVA')).toUpperCase().replace(/\s+/g, ' ').trim();
      const zonaLocal = (matched && matched.zonaLocal) || (canonicalRegion === 'SUROESTE' ? 'Suroeste' : 'Patagonia');
      const plantaCabecera = resolvePlantaCabecera(rawZona || (matched && matched.zonaTecnica) || '', r['LOCALIDAD']);
      const atm = String(r['COD_EQUIPO'] || r['ATM'] || r['LUNO'] || '').trim();
      const cliente = String(r['CLIENTE_DESC'] || r['CLIENTE'] || '').trim();
      const tecnicoZona = (matched && (matched.nombre || matched.tecnico)) || rawTec || 'SIN ASIGNAR';
      const habDate = parseDate(r['FECHAHABILITACION']);

      fullRows.push({
        cliente,
        atm,
        serie: String(r['SERIE_ATM'] || r['SERIE'] || '').trim(),
        direccion: String(r['DENOMINACION'] || r['UBICACION'] || r['DIRECCION'] || '').trim(),
        localidad: String(r['LOCALIDAD'] || '').trim(),
        provincia: String(r['PROVINCIA'] || '').trim(),
        distancia: String(r['KM'] || '0').trim(),
        mpcr: tax.mpcr,
        red: String(r['RED'] || '').trim(),
        sla: r['SLA_R'] ? `${r['SLA_R']}h` : r['SLA_S'] ? `${r['SLA_S']}h` : '-',
        tecnicoZona,
        zonaLocal,
        zonaTecnica: rawZona || (matched && matched.zonaTecnica) || '',
        antiguedad: calcAntiguedad(habDate),
        fechaHabilitacion: formatFecha(habDate),
        fabricante: tax.fabricante,
        modelo: tax.modeloEstandar || modeloRaw || 'ATM',
        modeloBase: tax.modeloBase,
        modeloOriginal: modeloRaw,
        marcaOriginal: marca,
        region: canonicalRegion,
        plantaCabecera,
        negocio: tax.negocio,
        esCashToday: tax.negocio === 'Cash Today',
        recaudador: String(r['RECAUDADOR'] || '').trim(),
        callRateTarget: tax.callRateTarget,
        mesNum,
        mesNombre,
      });

      compactEquipos.push({
        atm,
        cliente,
        negocio: tax.negocio,
        zonaLocal,
        plantaCabecera,
        tecnicoZona,
        zonaTecnica: rawZona || (matched && matched.zonaTecnica) || '',
        modelo: modeloRaw || tax.modeloEstandar || 'ATM',
        marca,
        fabricante: tax.fabricante,
      });
    }

    monthlyCatalog[String(mesNum)] = {
      mesNum,
      mesNombre,
      updatedAt: new Date().toISOString(),
      sourceFile: `${mesNombre}.xlsx`,
      totalEquipos: compactEquipos.length,
      baseAtm: compactEquipos.filter((e) => e.negocio === 'ATM').length,
      baseCtd: compactEquipos.filter((e) => e.negocio === 'Cash Today').length,
      baseCrp: compactEquipos.filter((e) => e.negocio === 'CRP').length,
      equipos: compactEquipos,
    };

    latestFullRows = fullRows;
    latestMonthLabel = mesNombre;
    console.log(`  - ${mesNombre} (Hoja ${sheetName}): ${compactEquipos.length} equipos supervisados (${monthlyCatalog[String(mesNum)].baseAtm} ATM / ${monthlyCatalog[String(mesNum)].baseCtd} CTD / ${monthlyCatalog[String(mesNum)].baseCrp} CRP)`);
  }

  if (Object.keys(monthlyCatalog).length > 0) {
    fs.writeFileSync(path.join(publicDataDir, 'baseInstaladaMensual2026.json'), JSON.stringify(monthlyCatalog));
    fs.writeFileSync(path.join(srcDataDir, 'baseInstaladaClientesData.json'), JSON.stringify(latestFullRows, null, 2));
    console.log(`✅ Catálogo mensual guardado en public/data/baseInstaladaMensual2026.json (${Object.keys(monthlyCatalog).length} meses).`);
    console.log(`✅ Base activa (${latestMonthLabel}) guardada en src/data/baseInstaladaClientesData.json (${latestFullRows.length} equipos supervisados).`);
  } else {
    console.log('ℹ️ No se hallaron archivos Excel locales en Reportes/Base Instalada/2026/2026; conservando snapshots existentes.');
  }
} catch (err) {
  console.error('❌ Error fatal en process_base_instalada_mensual.cjs:', err);
  process.exit(1);
}
