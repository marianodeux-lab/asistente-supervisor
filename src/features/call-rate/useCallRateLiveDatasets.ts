import { useEffect, useState } from 'react';
import { LIVE_DATASETS_CHANGED_EVENT } from '../../services/browserDatasetStore';
import { ReportSyncService } from '../../services/reportSyncService';
import { AnalisisRow, BaseInstaladaClienteRow } from '../../types';
import {
  CompactBaseEquipoRow,
  MONTH_NAMES_ES,
  MonthlyBaseCatalog,
  MonthlyBaseSnapshot,
  normalizeCanonicalBrand,
  resolvePlantaCabecera,
} from '../report-repository/baseInstaladaMonthParser';
import { filterAnalisisRowsToSupervised } from '../sla/slaRowHelpers';
import { findSupervisedTechnician, isUnassignedTechLabel } from '../../core/supervisedTechnicians';

let cachedStaticMonthlyCatalog: MonthlyBaseCatalog | null = null;

async function fetchStaticMonthlyBaseCatalog(): Promise<MonthlyBaseCatalog> {
  if (cachedStaticMonthlyCatalog) return cachedStaticMonthlyCatalog;
  try {
    const res = await fetch('/data/baseInstaladaMensual2026.json');
    if (!res.ok) return {};
    const json = (await res.json()) as MonthlyBaseCatalog;
    cachedStaticMonthlyCatalog = json && typeof json === 'object' ? json : {};
    return cachedStaticMonthlyCatalog;
  } catch {
    return {};
  }
}

function buildSnapshotFromFullRows(rows: BaseInstaladaClienteRow[]): MonthlyBaseSnapshot | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const equipos: CompactBaseEquipoRow[] = [];
  let detectedMes = 0;

  for (const r of rows) {
    const matched = findSupervisedTechnician(r.tecnicoZona);
    if (!matched && !isUnassignedTechLabel(r.tecnicoZona)) continue;
    if (!detectedMes && r.mesNum) detectedMes = r.mesNum;

    const negocio = r.negocio || (r.esCashToday ? 'Cash Today' : 'ATM');
    const fabricante = r.fabricante || 'Diebold Nixdorf';
    const marca = normalizeCanonicalBrand(r.marcaOriginal || '', negocio, fabricante);
    equipos.push({
      atm: String(r.atm || '').trim(),
      cliente: String(r.cliente || '').trim(),
      negocio,
      zonaLocal: r.zonaLocal || matched?.zonaLocal || (r.region === 'SUROESTE' ? 'Suroeste' : 'Patagonia'),
      plantaCabecera: r.plantaCabecera || resolvePlantaCabecera(r.zonaTecnica || matched?.zonaTecnica || '', r.localidad),
      tecnicoZona: matched?.nombre || r.tecnicoZona || 'SIN ASIGNAR',
      zonaTecnica: r.zonaTecnica || matched?.zonaTecnica || '',
      modelo: String(r.modeloOriginal || r.modelo || r.mpcr || 'ATM').trim(),
      marca,
      fabricante,
    });
  }

  if (equipos.length === 0) return null;
  const mesNum = detectedMes >= 1 && detectedMes <= 12 ? detectedMes : 11;
  return {
    mesNum,
    mesNombre: MONTH_NAMES_ES[mesNum] || 'Mes Activo',
    updatedAt: new Date().toISOString(),
    sourceFile: 'Base Activa',
    totalEquipos: equipos.length,
    baseAtm: equipos.filter((e) => e.negocio === 'ATM').length,
    baseCtd: equipos.filter((e) => e.negocio === 'Cash Today').length,
    baseCrp: equipos.filter((e) => e.negocio === 'CRP').length,
    equipos,
  };
}

export interface CallRateLiveDatasets {
  isLoading: boolean;
  monthlyCatalog: MonthlyBaseCatalog;
  suspendidosRows: AnalisisRow[];
  telcaRows: AnalisisRow[];
  slaRows: AnalisisRow[];
}

export function useCallRateLiveDatasets(): CallRateLiveDatasets {
  const [state, setState] = useState<CallRateLiveDatasets>({
    isLoading: true,
    monthlyCatalog: {},
    suspendidosRows: [],
    telcaRows: [],
    slaRows: [],
  });

  useEffect(() => {
    let mounted = true;

    const loadAll = async () => {
      try {
        const [
          staticMonthly,
          liveMonthlyRes,
          liveBaseRes,
          liveSuspRes,
          liveTelcaRes,
          liveSlaRes,
          suspMod,
          telcaMod,
          slaMod,
          baseMod,
        ] = await Promise.all([
          fetchStaticMonthlyBaseCatalog(),
          ReportSyncService.fetchActiveDataset<MonthlyBaseCatalog>('base_instalada_mensual_2026'),
          ReportSyncService.fetchActiveDataset<BaseInstaladaClienteRow[]>('base_instalada_activo'),
          ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_suspendidos_activo'),
          ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_telca_activo'),
          ReportSyncService.fetchActiveDataset<AnalisisRow[]>('analisis_sla_activo'),
          import('../../data/analisisSuspendidosData.json'),
          import('../../data/analisisTelcaData.json'),
          import('../../data/analisisSlaData.json'),
          import('../../data/baseInstaladaClientesData.json'),
        ]);

        if (!mounted) return;

        const mergedCatalog: MonthlyBaseCatalog = {
          ...staticMonthly,
          ...(liveMonthlyRes.data?.payload || {}),
        };

        const activeBaseSource = liveBaseRes.data?.payload?.length
          ? liveBaseRes.data.payload
          : (baseMod.default as unknown as BaseInstaladaClienteRow[]);
        const activeSnap = buildSnapshotFromFullRows(activeBaseSource);
        if (activeSnap && (!mergedCatalog[String(activeSnap.mesNum)] || liveBaseRes.data?.payload?.length)) {
          mergedCatalog[String(activeSnap.mesNum)] = activeSnap;
        }

        const suspRaw = liveSuspRes.data?.payload?.length
          ? liveSuspRes.data.payload
          : (suspMod.default as unknown as AnalisisRow[]);
        const telcaRaw = liveTelcaRes.data?.payload?.length
          ? liveTelcaRes.data.payload
          : (telcaMod.default as unknown as AnalisisRow[]);
        const slaRaw = liveSlaRes.data?.payload?.length
          ? liveSlaRes.data.payload
          : (slaMod.default as unknown as AnalisisRow[]);

        setState({
          isLoading: false,
          monthlyCatalog: mergedCatalog,
          suspendidosRows: filterAnalisisRowsToSupervised(suspRaw, 'FIELD_OR_SLA'),
          telcaRows: filterAnalisisRowsToSupervised(telcaRaw, 'TELCA'),
          slaRows: filterAnalisisRowsToSupervised(slaRaw, 'FIELD_OR_SLA'),
        });
      } catch (err) {
        console.error('Error loading Call Rate live datasets:', err);
        if (mounted) setState((prev) => ({ ...prev, isLoading: false }));
      }
    };

    loadAll();
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, loadAll);
    return () => {
      mounted = false;
      window.removeEventListener(LIVE_DATASETS_CHANGED_EVENT, loadAll);
    };
  }, []);

  return state;
}
