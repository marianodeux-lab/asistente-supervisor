import { useEffect, useMemo, useState } from 'react';
import { isMtmConcept } from '../../core/orderClassification';
import { LIVE_DATASETS_CHANGED_EVENT } from '../../services/browserDatasetStore';
import { ReportSyncService } from '../../services/reportSyncService';
import {
  AnalisisRow,
  EquipoCronico,
  MpCerradoAuditRecord,
  RepuestoHistoricoItem,
} from '../../types';
import { formatExcelDate } from '../../utils/formatters';
import { buildMpQualityAlert } from '../report-repository/browserAuxReportsProcessor';
import {
  loadActiveBuzonIndex,
  lunosMatchCanonical,
  normalizeOrderId,
  resolveEquipmentRepuestosFromBuzon,
} from '../report-repository/buzonCrossLookup';

interface ClinicalCrossSources {
  liveMpRows: MpCerradoAuditRecord[];
  staticMpMap: Record<string, any>;
  suspRows: AnalisisRow[];
  slaRows: AnalisisRow[];
  buzonByPed: Map<string, RepuestoHistoricoItem[]>;
}

let cachedClinicalSources: Promise<ClinicalCrossSources> | null = null;
let clinicalListenerBound = false;

function dateToIso(fechaStr: string): string {
  const s = String(fechaStr || '').trim();
  const m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (m) {
    const yr = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${yr}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  return '';
}

function parseDurationMinutes(rawT: unknown): { mins: number; label: string } {
  const s = String(rawT ?? '').trim();
  if (!s || s === '-' || s === 'No registrado') return { mins: 0, label: 'No registrado' };
  const hmMatch = s.match(/(\d+)h\s*(\d+)m/i);
  if (hmMatch) {
    const mins = Number(hmMatch[1]) * 60 + Number(hmMatch[2]);
    return { mins, label: s };
  }
  const mOnly = s.match(/^(\d+)\s*m(?:in)?$/i);
  if (mOnly) {
    const mins = Number(mOnly[1]);
    return { mins, label: `${mins}m` };
  }
  const parts = s.split(':').map(Number);
  if (parts.length >= 2 && !Number.isNaN(parts[0]) && !Number.isNaN(parts[1])) {
    const mins = parts[0] * 60 + parts[1];
    if (mins <= 0) return { mins: 0, label: 'No registrado' };
    const h = Math.floor(mins / 60), rem = mins % 60;
    return { mins, label: h > 0 ? `${h}h ${rem}m` : `${rem}m` };
  }
  return { mins: 0, label: s };
}

function loadClinicalCrossSources(): Promise<ClinicalCrossSources> {
  if (!clinicalListenerBound && typeof window !== 'undefined') {
    clinicalListenerBound = true;
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, () => {
      cachedClinicalSources = null;
    });
  }
  if (!cachedClinicalSources) {
    cachedClinicalSources = (async () => {
      const [mpLiveRes, suspRes, slaRes, buzonIdx, mpMapMod] = await Promise.all([
        ReportSyncService.fetchActiveDataset<MpCerradoAuditRecord[]>('mp_cerrados_activo'),
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_suspendidos_activo'),
        ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_sla_activo'),
        loadActiveBuzonIndex(),
        import('../../data/mpCerradosMap.json'),
      ]);
      let suspRows = suspRes.data?.payload || [];
      let slaRows = slaRes.data?.payload || [];
      if (!suspRows.length) {
        try { suspRows = ((await import('../../data/analisisSuspendidosData.json')).default as unknown as AnalisisRow[]) || []; } catch { suspRows = []; }
      }
      if (!slaRows.length) {
        try { slaRows = ((await import('../../data/analisisSlaData.json')).default as unknown as AnalisisRow[]) || []; } catch { slaRows = []; }
      }
      return {
        liveMpRows: mpLiveRes.data?.payload || [],
        staticMpMap: (mpMapMod.default as Record<string, any>) || {},
        suspRows,
        slaRows,
        buzonByPed: buzonIdx.byCleanPed,
      };
    })();
  }
  return cachedClinicalSources;
}

export function useChronicClinicalCrossData(cronico: EquipoCronico | null) {
  const [sources, setSources] = useState<ClinicalCrossSources | null>(null);

  useEffect(() => {
    if (!cronico) return;
    let active = true;
    const reload = () => {
      loadClinicalCrossSources().then((res) => {
        if (active) setSources(res);
      });
    };
    reload();
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, reload);
    return () => {
      active = false;
      window.removeEventListener(LIVE_DATASETS_CHANGED_EVENT, reload);
    };
  }, [cronico?.luno]);

  return useMemo(() => {
    if (!cronico) {
      return {
        repuestosList: [] as RepuestoHistoricoItem[],
        mpHistoryList: [] as MpCerradoAuditRecord[],
        ultimoMtmFecha: null as string | null,
        ultimoMtmPedido: null as string | null,
        ultimoMtmTecnico: null as string | null,
        tiempoAsistenciaMp: null as string | null,
        alertaTiempoMp: null as EquipoCronico['alertaTiempoMp'],
        isLoading: false,
      };
    }

    const allEvents = (cronico as any).fallasEnPeriodo || cronico.todasFallas || cronico.ultimasFallas || [];
    const knownOrders: string[] = allEvents
      .map((f: any) => normalizeOrderId(f.pedido))
      .filter(Boolean);
    const knownOrderSet = new Set<string>(knownOrders);

    const repuestosList = resolveEquipmentRepuestosFromBuzon({
      targetLuno: cronico.luno,
      knownOrderIds: knownOrders,
      byCleanPed: sources?.buzonByPed || new Map(),
      existingRepuestos: cronico.repuestosHistoricos || [],
      suspendidosRows: sources?.suspRows,
      slaRows: sources?.slaRows,
    });

    const mpMap = new Map<string, MpCerradoAuditRecord>();
    const pushMp = (rec: MpCerradoAuditRecord) => {
      const key = rec.pedido ? `P_${rec.pedido}` : `D_${rec.rawDateIso || rec.fechaFin}`;
      const prev = mpMap.get(key);
      if (!prev || (!prev.pedido && rec.pedido) || rec.tiempoAsistenciaMinutos > prev.tiempoAsistenciaMinutos) {
        mpMap.set(key, rec);
      }
    };

    if (sources) {
      for (const r of sources.liveMpRows) {
        const ped = normalizeOrderId(r.pedido);
        if (lunosMatchCanonical(r.luno, cronico.luno) || (ped && knownOrderSet.has(ped))) {
          pushMp({ ...r, pedido: ped });
        }
      }

      for (const [lunoKey, val] of Object.entries(sources.staticMpMap)) {
        if (!val || typeof val !== 'object') continue;
        const ped = normalizeOrderId(val.pedido);
        if (lunosMatchCanonical(lunoKey, cronico.luno) || (ped && knownOrderSet.has(ped))) {
          const fechaFin = formatExcelDate(val.ultimoMpFecha) || String(val.ultimoMpFecha || '');
          const mins = Number(val.tiempoAsistenciaMinutos) || parseDurationMinutes(val.tiempoAsistencia).mins;
          pushMp({
            pedido: ped,
            luno: cronico.luno,
            region: 'PATAGONIA',
            fechaFin,
            rawDateIso: val.rawDateIso || dateToIso(fechaFin),
            tecnico: String(val.tecMp || ''),
            modelo: cronico.modelo,
            obs: String(val.obsMp || ''),
            tiempoAsistencia: val.tiempoAsistencia || 'No registrado',
            tiempoAsistenciaMinutos: mins,
            alertaTiempoMp: val.alertaTiempoMp || buildMpQualityAlert(mins, cronico.modelo),
          });
        }
      }

      for (const r of sources.suspRows) {
        const ped = normalizeOrderId(r.PEDIDO || r.Pedido);
        const matchesMachine = lunosMatchCanonical(r.ATM || r['ATM ID'], cronico.luno) || (ped && knownOrderSet.has(ped));
        if (!matchesMachine) continue;
        const concepto = String(r['CONCEPTO LLAMADA'] || (r as any).Tipo || '').trim();
        const detalle = String(r['DETALLE FALLA'] || '').trim();
        const cod = String(r['CODIGO CIERRE'] || '').trim().toUpperCase();
        const isClosedMtm =
          (isMtmConcept(concepto) || /mantenimiento\s+preventivo/i.test(detalle)) &&
          ['COMPL', 'CEF', 'CEFIC'].includes(cod);
        if (!isClosedMtm) continue;

        const rawFecha = String(r['FECHA FIN'] || r['MARCA FIN'] || r['FECHA ALTA'] || '').split(' ')[0];
        const fechaFin = formatExcelDate(rawFecha) || rawFecha;
        const dur = parseDurationMinutes(r['TIEMPO DE ASISTENCIA']);
        const modelo = String(r.MODELO || cronico.modelo || '');
        pushMp({
          pedido: ped,
          luno: String(r.ATM || cronico.luno),
          region: String(r.REGION || 'PATAGONIA').toUpperCase() === 'SUROESTE' ? 'SUROESTE' : 'PATAGONIA',
          fechaFin,
          rawDateIso: dateToIso(fechaFin),
          tecnico: String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || ''),
          modelo,
          obs: String(r['OBSERVACIONES CONTROL'] || detalle || ''),
          tiempoAsistencia: dur.label,
          tiempoAsistenciaMinutos: dur.mins,
          alertaTiempoMp: buildMpQualityAlert(dur.mins, modelo),
        });
      }
    }

    const mpHistoryList = Array.from(mpMap.values()).sort((a, b) =>
      String(b.rawDateIso || '').localeCompare(String(a.rawDateIso || ''))
    );
    const latestMp = mpHistoryList[0] || null;

    return {
      repuestosList,
      mpHistoryList,
      ultimoMtmFecha: latestMp?.fechaFin || formatExcelDate(cronico.ultimoMtmFecha) || null,
      ultimoMtmPedido: latestMp?.pedido || null,
      ultimoMtmTecnico: latestMp?.tecnico || null,
      tiempoAsistenciaMp: latestMp?.tiempoAsistencia || cronico.tiempoAsistenciaMp || null,
      alertaTiempoMp: latestMp ? latestMp.alertaTiempoMp : cronico.alertaTiempoMp || null,
      isLoading: !sources,
    };
  }, [cronico, sources]);
}
