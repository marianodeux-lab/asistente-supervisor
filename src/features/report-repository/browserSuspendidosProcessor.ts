import * as XLSX from 'xlsx';
import { isSuroesteZone, isTelcaClosure, REINCIDENCIAS_RULES } from '../../core/reportRules';
import { countsForRecurrence } from '../../core/orderClassification';
import { findSupervisedTechnician, isUnassignedTechLabel } from '../../core/supervisedTechnicians';
import { ReportSyncService } from '../../services/reportSyncService';
import { AnalisisRow, EquipoCronico, FallaHistorica, RepuestoHistoricoItem } from '../../types';
import { formatExcelDate } from '../../utils/formatters';
import {
  canonicalLunoKey,
  loadActiveBuzonIndex,
  normalizeOrderId,
} from './buzonCrossLookup';

const DIAS_SEMANA = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MESES: Record<number, string> = { 1: 'Enero', 2: 'Febrero', 3: 'Marzo', 4: 'Abril', 5: 'Mayo', 6: 'Junio', 7: 'Julio', 8: 'Agosto', 9: 'Septiembre', 10: 'Octubre', 11: 'Noviembre', 12: 'Diciembre' };

function inferNegocio(tipo: string, mod: string, marca: string): string {
  const u = `${tipo} ${mod} ${marca}`.toUpperCase();
  if (/SMART\s*BOX|GUNNEBO|CIMA|CTI|CTE|SDM|GLORY|P500|P1000|P1001|KISAN|INLANE/.test(u)) return 'Cash Today';
  if (u.includes('CRP')) return 'CRP';
  return tipo || 'ATM';
}

function formatExcelDateWithTime(rawVal: unknown, rawTimeVal?: unknown): string {
  if (rawVal === null || rawVal === undefined || String(rawVal).trim() === '') return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  let timePart = '';
  if (typeof rawTimeVal === 'number' && rawTimeVal > 0) {
    const secs = Math.round((rawTimeVal % 1) * 86400);
    timePart = `${pad(Math.floor(secs / 3600))}:${pad(Math.floor((secs % 3600) / 60))}`;
  } else if (rawTimeVal && String(rawTimeVal).trim()) {
    const tm = String(rawTimeVal).trim().match(/^(\d{1,2}):(\d{2})/);
    if (tm) timePart = `${pad(Number(tm[1]))}:${tm[2]}`;
  }

  if (typeof rawVal === 'number') {
    const d = XLSX.SSF.parse_date_code(rawVal);
    if (d && d.y >= 2000) {
      const dateStr = `${pad(d.d)}/${pad(d.m)}/${d.y}`;
      const hasEmbeddedTime = (rawVal % 1) > 0.0005 && (d.H > 0 || d.M > 0);
      const hm = timePart || (hasEmbeddedTime ? `${pad(d.H)}:${pad(d.M)}` : '');
      return hm ? `${dateStr} ${hm}` : dateStr;
    }
  }
  const s = String(rawVal).trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})(?:\s+(\d{1,2}):(\d{2}))?/);
  if (m) {
    const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
    const dateStr = `${pad(Number(m[1]))}/${pad(Number(m[2]))}/${yr}`;
    const hm = (m[4] !== undefined && m[5] !== undefined ? `${pad(Number(m[4]))}:${m[5]}` : '') || timePart;
    return hm ? `${dateStr} ${hm}` : dateStr;
  }
  return formatExcelDate(rawVal as any) || s;
}

function parseDateInfo(rawVal: unknown, rawTimeVal?: unknown) {
  const fullFechaStr = formatExcelDateWithTime(rawVal, rawTimeVal);
  const fechaStr = formatExcelDate(rawVal as any) || fullFechaStr.split(' ')[0] || '';
  const m = fechaStr.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  const d = m ? new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]))) : new Date();
  const iso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  const dayIdx = d.getUTCDay();
  const mesNum = d.getUTCMonth() + 1;
  const start = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const semana = Math.max(1, Math.ceil(((d.getTime() - start.getTime()) / 86400000 + start.getUTCDay() + 1) / 7));
  return { fechaStr, fullFechaStr: fullFechaStr || fechaStr, iso, ts: d.getTime(), dia: DIAS_SEMANA[dayIdx], semana, mesNum, mesNombre: MESES[mesNum] || 'Mes', finDeSemana: dayIdx === 0 || dayIdx === 6 ? 'Sí' : 'No' };
}

function buildReincidenciasRadar(
  fieldRows: AnalisisRow[],
  telcaRows: AnalisisRow[],
  buzonByPed: Map<string, RepuestoHistoricoItem[]>
): EquipoCronico[] {
  let maxTs = 0;
  fieldRows.forEach((r) => {
    const m = String(r['FECHA FIN'] || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) {
      const ts = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
      if (ts > maxTs) maxTs = ts;
    }
  });
  if (!maxTs) maxTs = Date.now();
  const windowMs = REINCIDENCIAS_RULES.DEFAULT_PERIOD_DAYS * 86400000;
  const cutoffTs = maxTs - windowMs;

  const byLuno = new Map<string, { row: AnalisisRow; fieldVisits: FallaHistorica[]; remoteCalls: FallaHistorica[]; techs: Set<string>; causas: Record<string, number> }>();

  const allOrdersByCanonLuno = new Map<string, Set<string>>();
  for (const r of fieldRows) {
    const ck = canonicalLunoKey(r.ATM);
    const cp = normalizeOrderId(r.PEDIDO);
    if (ck && cp) {
      if (!allOrdersByCanonLuno.has(ck)) allOrdersByCanonLuno.set(ck, new Set());
      allOrdersByCanonLuno.get(ck)!.add(cp);
    }
    // Carga operativa sí; reincidencia no (relevamientos, instalación inicial, tareas internas)
    if (r['EXCLUIR REINCIDENCIA'] === true) continue;
    const luno = String(r.ATM || '').trim();
    if (!luno || luno.length < 3) continue;
    const m = String(r['FECHA FIN'] || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m) continue;
    const ts = Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    if (ts < cutoffTs) continue;

    if (!byLuno.has(luno)) byLuno.set(luno, { row: r, fieldVisits: [], remoteCalls: [], techs: new Set(), causas: {} });
    const entry = byLuno.get(luno)!;
    const tec = String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || '');
    if (tec) entry.techs.add(tec);
    const fallaText = String(r['DETALLE FALLA'] || 'Visita técnica presencial').slice(0, 160);
    const cod = String(r['CODIGO CIERRE'] || 'COMPL');
    entry.causas[cod] = (entry.causas[cod] || 0) + 1;
    entry.fieldVisits.push({
      pedido: String(r.PEDIDO || ''), fecha: String(r['FECHA FIN'] || ''),
      rawDateIso: `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`,
      codCierre: cod, esRemotoTelca: false, esVisitaCampo: true, falla: fallaText,
      tecnico: tec, origen: 'VISITA CAMPO', causa: cod,
    });
  }

  for (const r of telcaRows) {
    const luno = String(r.ATM || '').trim();
    const entry = byLuno.get(luno);
    if (!entry) continue;
    const m = String(r['FECHA FIN'] || '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (!m || Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1])) < cutoffTs) continue;
    entry.remoteCalls.push({
      pedido: String(r.PEDIDO || ''), fecha: String(r['FECHA FIN'] || ''),
      codCierre: String(r['CODIGO CIERRE'] || 'TELCA'), esRemotoTelca: true, esVisitaCampo: false,
      falla: String(r['DETALLE FALLA'] || 'Soporte remoto').slice(0, 140),
      tecnico: 'Mesa Remota', origen: 'SOPORTE REMOTO', causa: 'Atención Remota',
    });
  }

  const cronicos: EquipoCronico[] = [];
  byLuno.forEach((entry, luno) => {
    const visitsCount = entry.fieldVisits.length;
    if (visitsCount < REINCIDENCIAS_RULES.ADVERTENCIA_FIELD_VISITS_THRESHOLD) return;
    const isCritico = visitsCount >= REINCIDENCIAS_RULES.CRITICO_FIELD_VISITS_THRESHOLD;
    const sorted = [...entry.fieldVisits].sort((a, b) => (b.rawDateIso || '').localeCompare(a.rawDateIso || ''));
    const topCausa = Object.entries(entry.causas).sort((a, b) => b[1] - a[1])[0]?.[0] || 'COMPL';

    const ck = canonicalLunoKey(luno);
    const repuestosHistoricos: RepuestoHistoricoItem[] = [];
    (allOrdersByCanonLuno.get(ck) || new Set<string>()).forEach((cp) => {
      (buzonByPed.get(cp) || []).forEach((rep) => repuestosHistoricos.push(rep));
    });

    cronicos.push({
      luno, equipo: luno, cliente: String(entry.row.CLIENTE || 'Cliente'),
      modelo: String(entry.row.MODELO || 'ATM'), direccion: String(entry.row.DIRECCION || ''),
      localidad: String(entry.row.LOCALIDAD || ''), totalFallas: visitsCount,
      fallasServiceCall: visitsCount, totalVisitasCampo: visitsCount,
      totalSoporteRemoto: entry.remoteCalls.length, fallasTelca: entry.remoteCalls.length,
      fallasOtros: 0, ultimasFallas: sorted.slice(0, 6), todasFallas: sorted,
      zona: String(entry.row.ZONA || 'Patagonia'), zonaLocal: String(entry.row['ZONA LOCAL'] || ''),
      tecnicosInvolucrados: Array.from(entry.techs), causasFrecuentes: entry.causas,
      estadoSalud: isCritico ? 'CRÍTICO' : 'ADVERTENCIA', nivelCriticidad: visitsCount,
      topCausa, recomendacion: isCritico ? 'Intervención integral de módulos recurrentes en próxima visita.' : 'Verificar estabilidad post-atención en ventana de 30 días.',
      repuestosHistoricos,
    });
  });

  return cronicos.sort((a, b) => b.totalFallas - a.totalFallas);
}

export async function processSuspendidosWorkbookInBrowser(params: {
  slotId: 'suspendidos_patagonia' | 'suspendidos_suroeste';
  wb: XLSX.WorkBook;
  dataStartIdx: number;
  authorName: string;
  fileName: string;
  sizeKb: number;
}): Promise<{ validFieldVisits: number; excludedRemoteOrDeriv: number; savedToCloud: boolean; updatedCronicos: EquipoCronico[] }> {
  const { slotId, wb, dataStartIdx, authorName, fileName, sizeKb } = params;
  const isSuroeste = slotId === 'suspendidos_suroeste';
  const regionKey = isSuroeste ? 'SUROESTE' : 'PATAGONIA';
  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawObjs: Record<string, any>[] = XLSX.utils.sheet_to_json(ws, { range: Math.max(0, dataStartIdx - 1), defval: '' });

  const buzonIdx = await loadActiveBuzonIndex();
  const fieldRows: AnalisisRow[] = [];
  const telcaRows: AnalisisRow[] = [];
  let excludedCount = 0;

  for (const r of rawObjs) {
    const ped = String(r['PEDIDO'] || r['Pedido'] || '').trim();
    if (!ped || ped.toLowerCase().includes('total')) continue;
    const rawZona = String(r['ZONA'] || r['Zona'] || '').trim();
    if (isSuroeste && !isSuroesteZone(rawZona)) continue;

    const codCierre = String(r['CODIGOCIERRE'] || r['Cod Cierre'] || '').trim().toUpperCase();
    const cal = parseDateInfo(r['FECHAFIN'] || r['FECHA FIN'] || r['Fecha Fin'] || r['FECHAALTA'], r['HORAFIN'] || r['H Fin']);
    const fechaAltaFull = formatExcelDateWithTime(r['FECHAALTA'] || r['Fecha Alta'], r['HORAALTA'] || r['H Alta']) || cal.fullFechaStr;
    const fechaIniFull = formatExcelDateWithTime(r['FECHAINICIO'] || r['FECHALLEGADA'], r['HORAINICIO'] || r['H Inicio']) || '-';
    const negocio = inferNegocio(String(r['TIPO'] || ''), String(r['MODELO'] || ''), String(r['MARCA'] || ''));

    if (isTelcaClosure(codCierre) || codCierre.startsWith('TELCA') || codCierre.includes('MONITOREO')) {
      excludedCount++;
      const rawTz = String(r['TECNICOZONA'] || r['TECNICO'] || '').trim();
      const matchedTz = findSupervisedTechnician(rawTz);
      if (!isUnassignedTechLabel(rawTz) && !matchedTz) continue;
      telcaRows.push({
        id: `telca_${ped}`, PEDIDO: ped, REGION: regionKey, CLIENTE: String(r['CLIENTE'] || r['Cliente'] || '').trim(),
        ATM: String(r['ATM'] || r['ATM ID'] || '').trim(), DIRECCION: String(r['DIRECCION'] || '').trim(),
        LOCALIDAD: String(r['LOCALIDAD'] || '').trim(), PROVINCIA: String(r['PROVINCIA'] || '').trim(),
        ZONA: rawZona, 'ZONA LOCAL': matchedTz?.zonaLocal || rawZona, 'TECNICO ZONA': matchedTz?.nombre || rawTz,
        'TECNICO ASISTIO': '', 'FECHA ALTA': fechaAltaFull, 'MARCA ALTA': fechaAltaFull,
        'FECHA FIN': cal.fullFechaStr, 'MARCA FIN': cal.fullFechaStr, 'CODIGO CIERRE': codCierre,
        'CONCEPTO LLAMADA': String(r['CONCEPTOLLAMADA'] || 'TELCA').trim(), 'CUMPLIO SLA': 1,
        'DETALLE FALLA': String(r['DETALLEFALLA'] || 'Atención Remota').trim(),
        MODELO: String(r['MODELO'] || 'Cash Today').trim(), MPCR: String(r['MODELO'] || 'Cash Today').trim(),
        NEGOCIO: negocio, 'Utiliza Repuesto': 'No', Stock: 0, 'Fin de semana': cal.finDeSemana,
        Semana: cal.semana, Mes: cal.mesNum, 'Nombre del mes': cal.mesNombre, Día: cal.dia,
      });
      continue;
    }

    if (codCierre === 'DERIV') { excludedCount++; continue; }

    const rawAsist = String(r['TECNICOASISTIO'] || '').trim();
    const rawAsig = String(r['TECNICO'] || '').trim();
    const activeTech = !isUnassignedTechLabel(rawAsist) ? rawAsist : rawAsig;
    if (isUnassignedTechLabel(activeTech)) continue;
    const matched = findSupervisedTechnician(activeTech);
    if (!matched) continue;

    const rawTz = String(r['TECNICOZONA'] || '').trim();
    const cumplio = String(r['CUMPLIOSLASOLUCION'] || '').toUpperCase() === 'S' || Number(r['CUMPLIOSLASOLUCION']) === 1 ? 1 : 0;
    const hasBuzonPart = buzonIdx.byCleanPed.has(normalizeOrderId(ped));
    fieldRows.push({
      id: `susp_${ped}`, PEDIDO: ped, REGION: regionKey, CLIENTE: String(r['CLIENTE'] || r['Cliente'] || '').trim(),
      ATM: String(r['ATM'] || r['ATM ID'] || '').trim(), DIRECCION: String(r['DIRECCION'] || '').trim(),
      LOCALIDAD: String(r['LOCALIDAD'] || '').trim(), PROVINCIA: String(r['PROVINCIA'] || '').trim(),
      ZONA: rawZona, 'ZONA LOCAL': matched.zonaLocal || rawZona, 'TECNICO ASISTIO': matched.nombre || activeTech,
      'TECNICO ZONA': findSupervisedTechnician(rawTz)?.nombre || matched.nombre || rawTz,
      'FECHA ALTA': fechaAltaFull, 'MARCA ALTA': fechaAltaFull,
      'FECHA INICIO': fechaIniFull, 'MARCA INICIO': fechaIniFull,
      'FECHA FIN': cal.fullFechaStr, 'MARCA FIN': cal.fullFechaStr, 'CODIGO CIERRE': codCierre || 'COMPL',
      'TIEMPO DE ASISTENCIA': String(r['TIEMPODEASISTENCIA'] || '-').trim(),
      'DETALLE FALLA': String(r['DETALLEFALLA'] || '-').trim(), MODELO: String(r['MODELO'] || 'ATM').trim(),
      MPCR: String(r['MODELO'] || 'ATM').trim(), 'OBSERVACIONES CONTROL': String(r['OBSERVACIONESCONTROL'] || '-').trim(),
      'CONCEPTO LLAMADA': String(r['CONCEPTOLLAMADA'] || 'SERVICE CALL').trim(), 'CUMPLIO SLA': cumplio,
      'CREADO POR': String(r['CREADOPOR'] || '').trim(),
      'EXCLUIR REINCIDENCIA': !countsForRecurrence({
        cliente: r['CLIENTE'] || r['Cliente'], concepto: r['CONCEPTOLLAMADA'],
        creadoPor: r['CREADOPOR'], detalle: r['DETALLEFALLA'],
      }),
      'FALLA RECURRENTE': String(r['FALLARECURRENTE'] || 'N').trim().toUpperCase() === 'S' ? 'S' : 'N',
      NEGOCIO: negocio, 'Utiliza Repuesto': hasBuzonPart ? 'Sí' : 'No', Stock: hasBuzonPart ? 1 : 0, 'Fin de semana': cal.finDeSemana,
      Semana: cal.semana, Mes: cal.mesNum, 'Nombre del mes': cal.mesNombre, Día: cal.dia,
    });
  }

  const [prevSuspRes, prevTelcaRes] = await Promise.all([
    ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_suspendidos_activo'),
    ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_telca_activo'),
  ]);
  const baseSusp = prevSuspRes.data?.payload || ((await import('../../data/analisisSuspendidosData.json')).default as unknown as AnalisisRow[]);
  const baseTelca = prevTelcaRes.data?.payload || ((await import('../../data/analisisTelcaData.json')).default as unknown as AnalisisRow[]);

  const mergedSusp = [...baseSusp.filter((r) => (r.REGION || 'PATAGONIA') !== regionKey), ...fieldRows];
  const mergedTelca = [...baseTelca.filter((r) => (r.REGION || 'PATAGONIA') !== regionKey), ...telcaRows];
  const updatedCronicos = buildReincidenciasRadar(mergedSusp, mergedTelca, buzonIdx.byCleanPed);

  const [s1, s2, s3] = await Promise.all([
    ReportSyncService.upsertReportDataset('analisis_suspendidos_activo', mergedSusp, { updated_by: authorName, archivos_origen: [fileName], total_registros: mergedSusp.length, tamaño_kb: sizeKb }),
    ReportSyncService.upsertReportDataset('analisis_telca_activo', mergedTelca, { updated_by: authorName, archivos_origen: [fileName], total_registros: mergedTelca.length, tamaño_kb: sizeKb }),
    ReportSyncService.upsertReportDataset('reincidencias_activo', updatedCronicos, { updated_by: authorName, archivos_origen: [fileName], total_registros: updatedCronicos.length, tamaño_kb: sizeKb }),
  ]);

  return { validFieldVisits: fieldRows.length, excludedRemoteOrDeriv: excludedCount, savedToCloud: s1.savedToCloud && s2.savedToCloud && s3.savedToCloud, updatedCronicos };
}
