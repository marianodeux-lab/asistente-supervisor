import { normalizeTechName } from '../../core/supervisedTechnicians';
import { LIVE_DATASETS_CHANGED_EVENT } from '../../services/browserDatasetStore';
import { ReportSyncService } from '../../services/reportSyncService';
import {
  AnalisisRow,
  MovimientoStockItem,
  RepuestoHistoricoItem,
  StockFijoItem,
} from '../../types';

export function normalizeOrderId(raw: unknown): string {
  return String(raw ?? '')
    .trim()
    .replace(/^#/, '')
    .replace(/-\d+$/, '')
    .split('-')[0]
    .trim();
}

export function canonicalLunoKey(val?: string | null): string {
  const raw = String(val ?? '').trim().toUpperCase();
  if (!raw || raw === '-' || raw === 'S/D' || raw === '0') return '';
  const stripped = raw.replace(/^0+/, '');
  return stripped.length >= 3 ? stripped : raw;
}

export function lunosMatchCanonical(a?: string | null, b?: string | null): boolean {
  const ka = canonicalLunoKey(a);
  const kb = canonicalLunoKey(b);
  return Boolean(ka && kb && ka === kb);
}

export interface ActiveBuzonIndex {
  byCleanPed: Map<string, RepuestoHistoricoItem[]>;
}

let cachedBuzonIndexPromise: Promise<ActiveBuzonIndex> | null = null;
let listenerRegistered = false;

export function invalidateActiveBuzonCache(): void {
  cachedBuzonIndexPromise = null;
}

export function loadActiveBuzonIndex(): Promise<ActiveBuzonIndex> {
  if (!listenerRegistered && typeof window !== 'undefined') {
    listenerRegistered = true;
    window.addEventListener(LIVE_DATASETS_CHANGED_EVENT, (ev: Event) => {
      const id = (ev as CustomEvent)?.detail?.datasetId;
      if (
        !id ||
        id === 'buzon_movimientos_activo' ||
        id === 'stock_fijo_activo' ||
        id === 'master_lp_activo'
      ) {
        cachedBuzonIndexPromise = null;
      }
    });
  }

  if (!cachedBuzonIndexPromise) {
    cachedBuzonIndexPromise = (async () => {
      const [buzRes, mlpRes, sfRes] = await Promise.all([
        ReportSyncService.fetchActiveDataset<any[]>('buzon_movimientos_activo'),
        ReportSyncService.fetchActiveDataset<Record<string, string>>('master_lp_activo'),
        ReportSyncService.fetchActiveDataset<StockFijoItem[]>('stock_fijo_activo'),
      ]);

      const buzonList =
        buzRes.data?.payload ||
        (((await import('../../data/buzonMovimientosData.json')).default as any[]) || []);
      const mlpDict =
        mlpRes.data?.payload ||
        (((await import('../../data/masterLpMap.json')).default as Record<string, string>) || {});
      const sfList =
        sfRes.data?.payload ||
        (((await import('../../data/stockFijoData.json')).default as StockFijoItem[]) || []);

      const sfSet = new Set<string>();
      sfList.forEach((s) => {
        sfSet.add(`${normalizeTechName(s.tecnico)}|${String(s.pn || '').trim().toUpperCase()}`);
      });

      const byCleanPed = new Map<string, RepuestoHistoricoItem[]>();
      for (const raw of buzonList) {
        const cleanPed = normalizeOrderId(raw.cleanPed || raw.pedido);
        if (!cleanPed) continue;
        const instBase = String(raw.instalaBase || '').trim().toUpperCase();
        const retBase = String(raw.retiraBase || '').trim().toUpperCase();
        const tec = String(raw.tecnico || '').trim();
        const esSf =
          typeof raw.esStockFijo === 'boolean'
            ? raw.esStockFijo
            : Boolean(instBase && sfSet.has(`${normalizeTechName(tec)}|${instBase}`));

        const item: RepuestoHistoricoItem = {
          pedido: cleanPed,
          cleanPed,
          fecha: String(raw.fecha || ''),
          hora: String(raw.hora || ''),
          tecnico: tec,
          idInstala: String(raw.idInstala || raw.idUnicoInstala || ''),
          instalaBase: instBase,
          instalaDesc: raw.instalaDesc || (instBase ? mlpDict[instBase] || '' : ''),
          instalaQr: String(raw.instalaQr || ''),
          idRetira: String(raw.idRetira || raw.idUnicoRetira || ''),
          retiraBase: retBase,
          retiraDesc: raw.retiraDesc || (retBase ? mlpDict[retBase] || '' : ''),
          retiraQr: String(raw.retiraQr || ''),
          esStockFijo: esSf,
          origenStock: raw.origenStock || (esSf ? 'Stock Fijo Técnico' : 'Stock Central'),
          obs: String(raw.obs || ''),
        };

        if (!byCleanPed.has(cleanPed)) byCleanPed.set(cleanPed, []);
        byCleanPed.get(cleanPed)!.push(item);
      }

      return { byCleanPed };
    })();
  }

  return cachedBuzonIndexPromise;
}

export function enrichAnalisisRowsWithBuzon(
  rows: AnalisisRow[],
  byCleanPed: Map<string, RepuestoHistoricoItem[]>
): AnalisisRow[] {
  if (!rows.length || byCleanPed.size === 0) return rows;
  let mutated = false;
  const next = rows.map((r) => {
    const cleanPed = normalizeOrderId(r.PEDIDO || r.Pedido);
    if (cleanPed && byCleanPed.has(cleanPed) && r['Utiliza Repuesto'] !== 'Sí') {
      mutated = true;
      return { ...r, 'Utiliza Repuesto': 'Sí' };
    }
    return r;
  });
  return mutated ? next : rows;
}

export function resolveEquipmentRepuestosFromBuzon(params: {
  targetLuno: string;
  knownOrderIds: string[];
  byCleanPed: Map<string, RepuestoHistoricoItem[]>;
  existingRepuestos?: Array<RepuestoHistoricoItem | MovimientoStockItem>;
  suspendidosRows?: AnalisisRow[];
  slaRows?: AnalisisRow[];
}): RepuestoHistoricoItem[] {
  const {
    targetLuno,
    knownOrderIds,
    byCleanPed,
    existingRepuestos = [],
    suspendidosRows = [],
    slaRows = [],
  } = params;

  const orderSet = new Set<string>();
  knownOrderIds.forEach((id) => {
    const c = normalizeOrderId(id);
    if (c) orderSet.add(c);
  });

  for (const r of suspendidosRows) {
    if (lunosMatchCanonical(r.ATM || r['ATM ID'], targetLuno)) {
      const c = normalizeOrderId(r.PEDIDO || r.Pedido);
      if (c) orderSet.add(c);
    }
  }
  for (const r of slaRows) {
    if (lunosMatchCanonical(r.ATM || r['ATM ID'], targetLuno)) {
      const c = normalizeOrderId(r.PEDIDO || r.Pedido);
      if (c) orderSet.add(c);
    }
  }

  const out: RepuestoHistoricoItem[] = [];
  const seen = new Set<string>();
  const pushUnique = (rep: any) => {
    const ped = normalizeOrderId(rep.cleanPed || rep.pedido);
    const inst = String(rep.instalaBase || rep.idInstala || '').trim().toUpperCase();
    const ret = String(rep.retiraBase || rep.idRetira || '').trim().toUpperCase();
    const k = `${ped}|${rep.fecha || ''}|${inst}|${ret}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({
      ...rep,
      pedido: ped || String(rep.pedido || ''),
      cleanPed: ped || String(rep.cleanPed || ''),
      esStockFijo: Boolean(rep.esStockFijo),
      origenStock: rep.origenStock || (rep.esStockFijo ? 'Stock Fijo Técnico' : 'Stock Central'),
    });
  };

  orderSet.forEach((ped) => {
    (byCleanPed.get(ped) || []).forEach(pushUnique);
  });
  existingRepuestos.forEach(pushUnique);

  return out.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
}
