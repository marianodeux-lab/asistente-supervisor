import * as XLSX from 'xlsx';
import { Ticket, EquipoCronico, MpPendienteDetalle, MovimientoStockItem } from '../types';
import preventivosData from '../data/preventivosData.json';
import buzonMovimientosData from '../data/buzonMovimientosData.json';
import reincidenciasData from '../data/reincidenciasData.json';
import mpCerradosMap from '../data/mpCerradosMap.json';
import ultimasAtencionesMap from '../data/ultimasAtencionesMap.json';
import { isSuroesteZone } from '../core/reportRules';
import { isMtmConcept } from '../core/orderClassification';
import {
  findSupervisedTechnician,
  isUnassignedTechLabel,
} from '../core/supervisedTechnicians';
import {
  isAssignedOutsideRoster,
  isTicketInSupervisedScope,
  resolveTicketSlaExpiration,
} from '../features/agenda/agendaSlaAndScope';
import {
  extractRelevamientoClient,
  formatTimeClean,
  ZONA_TECNICA_TO_LOCAL,
} from '../utils/formatters';
import { canonicalLunoKey, normalizeOrderId } from '../features/report-repository/buzonCrossLookup';

const buzonMap = new Map<string, MovimientoStockItem[]>();
if (Array.isArray(buzonMovimientosData)) {
  (buzonMovimientosData as unknown as MovimientoStockItem[]).forEach((item) => {
    const p = normalizeOrderId(item.cleanPed || item.pedido);
    if (p) {
      if (!buzonMap.has(p)) buzonMap.set(p, []);
      buzonMap.get(p)!.push(item);
    }
  });
}

const mpCerradosByCanonLuno = new Map<string, any>();
if (mpCerradosMap && typeof mpCerradosMap === 'object') {
  Object.entries(mpCerradosMap as Record<string, any>).forEach(([k, val]) => {
    const ck = canonicalLunoKey(k);
    if (ck) mpCerradosByCanonLuno.set(ck, val);
  });
}

const mpPendingByLuno = new Map<string, { pedido: string; detalleFalla: string; tecAsignado: string; esSinAsignar: boolean }>();
if (preventivosData && Array.isArray((preventivosData as any).pendientesDetalle)) {
  (preventivosData as any).pendientesDetalle.forEach((item: any) => {
    const luno = String(item.luno || item.ATM || '').trim();
    if (luno) {
      mpPendingByLuno.set(luno, {
        pedido: String(item.pedido || ''),
        detalleFalla: String(item.detalleFalla || 'Mantenimiento Preventivo'),
        tecAsignado: String(item.tecnico || 'SIN ASIGNAR'),
        esSinAsignar: Boolean(item.esSinAsignar),
      });
    }
  });
}

const cronicosMap = new Map<string, any>();
if (Array.isArray(reincidenciasData)) {
  reincidenciasData.forEach((item: any) => {
    const l = String(item.luno || item.equipo || '').trim();
    if (l) cronicosMap.set(l, item);
  });
}

function normHeader(h: unknown): string {
  return String(h ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

/** Convierte fechas Excel o texto DD/MM/YYYY sin fabricar fechas falsas cuando viene vacío. */
export function parseExcelDate(val: unknown): { dateStr: string; rawIso: string } {
  if (val === null || val === undefined || String(val).trim() === '') {
    return { dateStr: '', rawIso: '' };
  }
  if (typeof val === 'number') {
    try {
      const d = XLSX.SSF.parse_date_code(val);
      if (d && d.y >= 2000) {
        const day = String(d.d).padStart(2, '0');
        const month = String(d.m).padStart(2, '0');
        return { dateStr: `${day}/${month}/${d.y}`, rawIso: `${d.y}-${month}-${day}` };
      }
    } catch {
      return { dateStr: '', rawIso: '' };
    }
  }
  const s = String(val).trim();
  if (s.includes('/')) {
    const parts = s.split(' ')[0].split('/');
    if (parts.length === 3) {
      const day = parts[0].padStart(2, '0');
      const month = parts[1].padStart(2, '0');
      const year = parts[2].length === 2 ? `20${parts[2]}` : parts[2];
      return { dateStr: `${day}/${month}/${year}`, rawIso: `${year}-${month}-${day}` };
    }
  }
  return { dateStr: s, rawIso: s };
}

export function parseExcelTime(val: unknown): string {
  if (val === null || val === undefined || String(val).trim() === '') return '';
  if (typeof val === 'number') {
    const totalSeconds = Math.round((val % 1) * 86400);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
  return formatTimeClean(String(val).trim());
}

function parseExcelVtoValue(val: unknown): string {
  if (val === null || val === undefined || String(val).trim() === '') return '';
  if (typeof val === 'number') {
    const dPart = parseExcelDate(val).dateStr;
    const tPart = parseExcelTime(val);
    return dPart ? `${dPart}${tPart ? ` ${tPart}` : ''}` : '';
  }
  return String(val).trim();
}

export interface ProcessedExcelResult {
  tickets: Ticket[];
  cronicos: EquipoCronico[];
  mpPendientes: MpPendienteDetalle[];
  fileName: string;
  uploadDate: string;
  rowCount: number;
}

export function parseExcelFile(file: File): Promise<ProcessedExcelResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const tickets: Ticket[] = [];
        let totalRows = 0;

        const lowerFileName = file.name.toLowerCase();
        const isAdicionalesFile = lowerFileName.includes('adicional');
        const isAsignadosFile = lowerFileName.includes('asignado');
        const isSuroesteFile = lowerFileName.includes('suroeste');
        const isPendientesFile = !isAsignadosFile && !isAdicionalesFile;
        const defaultFileOrigin =
          isAdicionalesFile && isSuroesteFile
            ? 'Adicionales Suroeste'
            : isAdicionalesFile
            ? 'Adicionales Patagonia'
            : isAsignadosFile
            ? 'Asignados'
            : isSuroesteFile
            ? 'Pendientes Suroeste'
            : 'Pendientes Patagonia';

        workbook.SheetNames.forEach((sheetName) => {
          const ws = workbook.Sheets[sheetName];
          const rawData: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
          if (!rawData || rawData.length < 2) return;
          totalRows += rawData.length;

          const headerIdx = rawData.findIndex(
            (row) =>
              Array.isArray(row) &&
              row.some((cell) => /^(pedido|nro\s*pedido|luno|equipo|atm)$/i.test(normHeader(cell)))
          );
          if (headerIdx === -1) return;

          const headers = rawData[headerIdx].map(normHeader);
          const pedIdx = headers.findIndex((h) => /pedido/i.test(h));
          const cliIdx = headers.findIndex((h) => /cliente/i.test(h));
          const lunoIdx = headers.findIndex((h) => /luno|atm|equipo/i.test(h));
          const tecAsigExact = headers.findIndex((h) => /^tec(\.|nico)?\s*(asignado|asig\.?)$/i.test(h));
          const tecIdx =
            tecAsigExact !== -1
              ? tecAsigExact
              : headers.findIndex((h) => /^(tecnico|asistio|tecnico\s*asistio)$/i.test(h));
          const tecZonaIdx = headers.findIndex((h) => /^tec(\.|nico)?\s*zona$/i.test(h));
          const estIdx = headers.findIndex((h) => /^estado/i.test(h));
          const slaIdx = headers.findIndex((h) => /%?\s*sla/i.test(h));
          const dirIdx = headers.findIndex((h) => /direccion/i.test(h));
          const locIdx = headers.findIndex((h) => /localidad/i.test(h));
          const repIdx = headers.findIndex((h) => /repuesto/i.test(h));
          const stkIdx = headers.findIndex((h) => /stock/i.test(h));
          const zonaIdx = headers.findIndex((h) => /^zona(\s*tecnica|\s*local)?$/i.test(h));
          const regIdx = headers.findIndex((h) => /region/i.test(h));
          const fCoorIdx = headers.findIndex((h) => /f\.?\s*coor|fecha\s*coor/i.test(h));
          const hCoorIdx = headers.findIndex((h) => /h\.?\s*coor|hora\s*coor/i.test(h));
          const fAltaIdx = headers.findIndex((h) => /^f\.?\s*alta$|^fecha\s*alta$/i.test(h));
          const tipoSegIdx = headers.findIndex((h) => /^tipo\s*seg$/i.test(h));
          const mIdx = headers.findIndex((h) => /^m$/i.test(h));
          const detalleFallaExactIdx = headers.findIndex((h) => /detalle\s*falla/i.test(h));
          const descProblemaIdx = headers.findIndex((h) => /desc\.?\s*problema/i.test(h));
          const fallaFallbackIdx = headers.findIndex((h) => /problema|falla/i.test(h));
          const cptoIdx = headers.findIndex((h) => /cpto|concepto/i.test(h));
          const creadoPorIdx = headers.findIndex((h) => /creado\s*por/i.test(h));
          const cierreIdx = headers.findIndex((h) => /^cierre$|^cod(igo)?\s*cierre$/i.test(h));
          const modIdx = headers.findIndex((h) => /modelo/i.test(h));
          const fVtoIdx = headers.findIndex((h) => /fecha\s*vto|^vto$|vencimiento/i.test(h));
          const fTopeIdx = headers.findIndex((h) => /fecha\s*tope|^tope$/i.test(h));
          const fUltMtmIdx = headers.findIndex((h) => /f\.?\s*ult\.?\s*mtm|ult\.?\s*mtm/i.test(h));

          const now = new Date();

          for (let i = headerIdx + 1; i < rawData.length; i++) {
            const row = rawData[i];
            if (!row || pedIdx === -1 || !row[pedIdx]) continue;

            const fullPed = String(row[pedIdx]).trim();
            const cleanPed = fullPed.split('-')[0].trim();
            if (!cleanPed || cleanPed.toLowerCase() === 'total') continue;

            // Descartar registros obsoletos pegados en Flow (ej. TipoSeg SES/PCI o altas anteriores a 2025)
            const tipoSeg = tipoSegIdx !== -1 && row[tipoSegIdx] ? String(row[tipoSegIdx]).trim().toUpperCase() : '';
            if (tipoSeg === 'SES' || tipoSeg === 'PCI') continue;
            const fAltaParsed = fAltaIdx !== -1 ? parseExcelDate(row[fAltaIdx]) : { dateStr: '', rawIso: '' };
            const altaYearMatch = fAltaParsed.rawIso.match(/^(\d{4})/);
            if (altaYearMatch && Number(altaYearMatch[1]) < 2025) continue;

            const rawTecAsignado = tecIdx !== -1 && row[tecIdx] ? String(row[tecIdx]).trim() : 'SIN ASIGNAR';
            const hasAssignedTech = !isUnassignedTechLabel(rawTecAsignado);
            const rawTecZona = tecZonaIdx !== -1 && row[tecZonaIdx] ? String(row[tecZonaIdx]).trim() : '';
            const hasZonaTech = !isUnassignedTechLabel(rawTecZona);

            const matchedAssigned = hasAssignedTech ? findSupervisedTechnician(rawTecAsignado) : undefined;
            const matchedZona = hasZonaTech ? findSupervisedTechnician(rawTecZona) : undefined;

            // Si tiene técnico asignado ajeno a la nómina Y la zona tampoco es de un técnico supervisado -> descartar
            if (hasAssignedTech && !matchedAssigned && !matchedZona) continue;
            // En Asignados.xls exigimos que tenga técnico asignado, pero NO descartamos M='N' (para no perder PPR suspendidos ni MTM)
            if (isAsignadosFile && !hasAssignedTech) continue;

            const mVal = mIdx !== -1 && row[mIdx] ? String(row[mIdx]).trim().toUpperCase() : '';
            const tecMaster = matchedAssigned || matchedZona;

            const rawZona = zonaIdx !== -1 && row[zonaIdx] ? String(row[zonaIdx]).trim() : '';
            const explicitReg = regIdx !== -1 && row[regIdx] ? normHeader(row[regIdx]).toUpperCase() : '';

            let finalRegion = '';
            if (matchedAssigned?.region) {
              finalRegion = matchedAssigned.region.toUpperCase();
            } else if (matchedZona?.region) {
              finalRegion = matchedZona.region.toUpperCase();
            } else if (isSuroesteZone(rawZona)) {
              finalRegion = 'SUROESTE';
            } else if (explicitReg === 'PATAGONIA' || explicitReg === 'SUROESTE') {
              finalRegion = explicitReg;
            } else if (isSuroesteFile) {
              if (!isSuroesteZone(rawZona)) continue;
              finalRegion = 'SUROESTE';
            } else if (!isAsignadosFile) {
              finalRegion = 'PATAGONIA';
            }

            if (finalRegion !== 'PATAGONIA' && finalRegion !== 'SUROESTE') continue;
            if ((isSuroesteFile || finalRegion === 'SUROESTE') && !tecMaster && !isSuroesteZone(rawZona)) continue;

            const tecAsignado = hasAssignedTech ? (matchedAssigned?.nombre || rawTecAsignado) : 'SIN ASIGNAR';
            const tecZona = hasZonaTech ? (matchedZona?.nombre || rawTecZona) : (matchedAssigned?.nombre || tecAsignado);
            const zonaTecnica = matchedZona?.zonaTecnica || matchedAssigned?.zonaTecnica || rawZona;
            const zonaLocal = matchedZona?.zonaLocal || matchedAssigned?.zonaLocal || ZONA_TECNICA_TO_LOCAL[zonaTecnica] || '';

            const draftScope = {
              tecnico: tecAsignado,
              tecnicoZona: tecZona,
              region: finalRegion,
              zona: rawZona,
              zonaTecnica,
              origenReporte: defaultFileOrigin,
            };
            if (!isTicketInSupervisedScope(draftScope)) continue;
            const asignadoFueraNomina = isAssignedOutsideRoster(draftScope);

            const luno = lunoIdx !== -1 && row[lunoIdx] ? String(row[lunoIdx]).trim() : '';
            const cliente = cliIdx !== -1 && row[cliIdx] ? String(row[cliIdx]).trim() : 'Cliente';
            const estado = estIdx !== -1 && row[estIdx] ? String(row[estIdx]).trim() : (isAdicionalesFile ? 'AIEC Abierto' : 'SEG Registrado');
            const descProblema = descProblemaIdx !== -1 && row[descProblemaIdx] ? String(row[descProblemaIdx]).trim() : '';
            const rawDetalleCol =
              detalleFallaExactIdx !== -1 && row[detalleFallaExactIdx]
                ? String(row[detalleFallaExactIdx]).trim()
                : fallaFallbackIdx !== -1 && row[fallaFallbackIdx]
                ? String(row[fallaFallbackIdx]).trim()
                : '';
            const detalleFalla = rawDetalleCol || descProblema || '-';
            const concepto = cptoIdx !== -1 && row[cptoIdx] ? String(row[cptoIdx]).trim() : (isAdicionalesFile ? 'AIEC' : 'SERVICE CALL');
            const creadoPor = creadoPorIdx !== -1 && row[creadoPorIdx] ? String(row[creadoPorIdx]).trim() : '';
            const cierre = cierreIdx !== -1 && row[cierreIdx] ? String(row[cierreIdx]).trim().toUpperCase() : '';
            const fechaTope = fTopeIdx !== -1 ? parseExcelDate(row[fTopeIdx]).dateStr : '';
            const loc = locIdx !== -1 && row[locIdx] ? String(row[locIdx]).trim() : '';
            const dir = dirIdx !== -1 && row[dirIdx] ? String(row[dirIdx]).trim() : '';
            const modelo = modIdx !== -1 && row[modIdx] ? String(row[modIdx]).trim() : 'ATM/CTD';
            const esAdicional = isAdicionalesFile || /\baiec\b/i.test(concepto);

            const fCoorParsed = fCoorIdx !== -1 ? parseExcelDate(row[fCoorIdx]) : { dateStr: '', rawIso: '' };
            const hCoorParsed = hCoorIdx !== -1 ? parseExcelTime(row[hCoorIdx]) : '';
            const fechaCoordinada = fCoorParsed.dateStr
              ? `${fCoorParsed.dateStr}${hCoorParsed ? ` ${hCoorParsed}` : ''}`
              : 'Sin Coordinar';

            let slaVal = 0;
            if (slaIdx !== -1 && row[slaIdx] !== undefined && row[slaIdx] !== '') {
              slaVal =
                typeof row[slaIdx] === 'number'
                  ? row[slaIdx] <= 1 ? Math.round(row[slaIdx] * 100) : Math.round(row[slaIdx])
                  : parseFloat(String(row[slaIdx]).replace('%', '')) || 0;
            }

            const rawFechaVto = fVtoIdx !== -1 ? parseExcelVtoValue(row[fVtoIdx]) : '';
            const resolvedDraftSla = resolveTicketSlaExpiration(
              {
                cliente,
                concepto,
                esAdicional,
                creadoPor,
                detalleFalla,
                fechaVencimiento: rawFechaVto,
                fechaTope,
                fCoorDate: fCoorParsed.dateStr,
                slaPorcentaje: slaVal,
              } as Ticket,
              now
            );
            const fechaVencimiento =
              resolvedDraftSla.vtoDate && resolvedDraftSla.source !== 'FECHA_TOPE_MTM'
                ? resolvedDraftSla.formattedVto.replace(/\s*hs$/i, '')
                : rawFechaVto;
            const hsSla =
              resolvedDraftSla.diffHours !== null
                ? Math.round(resolvedDraftSla.diffHours)
                : slaVal >= 100
                ? 0
                : Math.max(1, Math.round((100 - slaVal) / 12));

            const stockMovs = buzonMap.get(cleanPed) || buzonMap.get(fullPed) || [];
            const mpInfo = luno ? mpPendingByLuno.get(luno) : null;
            const cronicoInfo = luno ? cronicosMap.get(luno) : null;
            const atencionInfo = luno ? (ultimasAtencionesMap as Record<string, any>)[luno] : null;
            const diasDesdeUltimaAtencion = atencionInfo?.diasUltimaAtencion || 'Sin dato previo';
            const reincidenciaCount =
              atencionInfo?.reincidenciaCount !== undefined
                ? atencionInfo.reincidenciaCount
                : cronicoInfo ? cronicoInfo.totalFallas : 0;

            const mpCerrado = luno
              ? (mpCerradosMap as Record<string, any>)[luno] || mpCerradosByCanonLuno.get(canonicalLunoKey(luno)) || null
              : null;
            const fUltMtmExcel = fUltMtmIdx !== -1 ? parseExcelDate(row[fUltMtmIdx]) : { dateStr: '', rawIso: '' };
            const mpRefIso =
              fUltMtmExcel.rawIso && (!mpCerrado?.rawDateIso || fUltMtmExcel.rawIso > mpCerrado.rawDateIso)
                ? fUltMtmExcel.rawIso
                : mpCerrado?.rawDateIso || '';
            const ultimoMpFechaFinal =
              mpRefIso === fUltMtmExcel.rawIso && fUltMtmExcel.dateStr
                ? fUltMtmExcel.dateStr
                : mpCerrado?.ultimoMpFecha || null;
            const refEventTs = fAltaParsed.rawIso ? new Date(fAltaParsed.rawIso).getTime() : now.getTime();
            const mpDiff = mpRefIso
              ? Math.round(((Number.isNaN(refEventTs) ? now.getTime() : refEventTs) - new Date(mpRefIso).getTime()) / 86400000)
              : null;
            const isServiceCallForMpAudit = !esAdicional && !isMtmConcept(concepto);

            const parsedRelev =
              /relevamiento|cash today/i.test(cliente) || /relevamiento/i.test(detalleFalla)
                ? extractRelevamientoClient(detalleFalla)
                : null;

            const esSuspensionPpr = cierre === 'PPR' || cierre === 'PCSI' || cierre === 'PCCV';

            tickets.push({
              id: fullPed,
              pedido: cleanPed,
              pedidoFull: fullPed,
              cliente,
              clienteReal: parsedRelev?.clienteReal,
              sucursalRelevamiento: parsedRelev?.sucursal,
              luno,
              equipo: luno,
              tecnico: tecAsignado,
              tecnicoZona: tecZona,
              estado,
              slaPorcentaje: slaVal,
              hsSla,
              fechaVencimiento,
              fechaTope: fechaTope || undefined,
              fechaCoordinada,
              fCoorDate: fCoorParsed.dateStr,
              hCoor: hCoorParsed,
              diasUltimaAtencion: diasDesdeUltimaAtencion,
              diasDesdeUltimaAtencion,
              reincidenciaCount,
              ultimoConcepto: atencionInfo?.diasUltimaAtencion?.split('-')[0]?.trim() || 'SC',
              ultimoMpFecha: ultimoMpFechaFinal,
              diasDesdeUltimoMp: mpDiff !== null && mpDiff >= 0 ? mpDiff : null,
              esMpDeficiente: isServiceCallForMpAudit && mpDiff !== null && mpDiff >= 0 && mpDiff <= 30,
              tecnicoUltimoMp: mpCerrado?.tecMp || null,
              obsUltimoMp: mpCerrado?.obsMp || null,
              origenFlujo: isAdicionalesFile ? 'ADICIONAL' : isAsignadosFile ? 'ASIGNADO_COT' : mpInfo ? 'MP_PENDIENTE' : 'SC_PENDIENTE',
              esScVigente: !esAdicional,
              alertaSinAsignar: !hasAssignedTech,
              asignadoFueraNomina,
              controlInicio: 'Normal',
              stock: stkIdx !== -1 && row[stkIdx] ? String(row[stkIdx]) : '0',
              repuestos: repIdx !== -1 && row[repIdx] ? String(row[repIdx]) : '-',
              concepto,
              descProblema: descProblema || undefined,
              detalleFalla,
              cierre: cierre || undefined,
              creadoPor: creadoPor || undefined,
              ...(esSuspensionPpr
                ? {
                    esPedidoSuspendidoPrevio: true,
                    suspensionPrevia: {
                      codigoCierre: cierre,
                      descCierre: cierre === 'PPR' ? 'Pendiente por Repuesto (PPR)' : `Suspendido (${cierre})`,
                    },
                  }
                : {}),
              zona: rawZona || zonaTecnica,
              zonaTecnica,
              zonaLocal,
              region: finalRegion,
              localidad: loc,
              direccion: dir,
              modelo,
              notificadoMovil: mVal === 'S',
              m: mVal,
              origenReporte: defaultFileOrigin,
              esAdicional,
              esAsignadoCOT: isAsignadosFile,
              ...(isPendientesFile ? { esPendiente: true } : {}),
              alertaMpPendiente: Boolean(mpInfo),
              alertaMpSinAsignar: mpInfo ? mpInfo.esSinAsignar : false,
              mpPendienteDetalle: mpInfo ? { pedido: mpInfo.pedido, detalleFalla: mpInfo.detalleFalla, tecAsignado: mpInfo.tecAsignado } : null,
              movimientosStock: stockMovs,
              cantidadVisitasHistoricas: cronicoInfo ? cronicoInfo.totalFallas : 0,
              cantidadSoporteRemoto: cronicoInfo ? cronicoInfo.fallasTelca : 0,
            } as Ticket);
          }
        });

        resolve({
          tickets,
          cronicos: [],
          mpPendientes: [],
          fileName: file.name,
          uploadDate: new Date().toLocaleString('es-AR'),
          rowCount: totalRows,
        });
      } catch (err) {
        reject(err);
      }
    };

    reader.onerror = (error) => reject(error);
    reader.readAsArrayBuffer(file);
  });
}
