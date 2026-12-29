import {
  idbGetDataset,
  idbPutDataset,
  notifyLiveDatasetsChanged,
} from './browserDatasetStore';
import { getSupabaseClient } from './supabaseClient';

export interface StoredDataset<T = any> {
  id: string;
  updated_at: string;
  updated_by: string;
  archivos_origen: string[];
  total_registros: number;
  payload: T;
}

export interface UploadHistoryItem {
  id: string;
  dataset_id: string;
  nombre_archivo: string;
  tamaño_kb: number;
  total_registros: number;
  subido_por: string;
  created_at: string;
}

interface ChunkManifest {
  __chunked: true;
  chunkCount: number;
}

const LOCAL_STORAGE_PREFIX = 'stp_dataset_cache_';
const LOCAL_HISTORY_KEY = 'stp_upload_history_cache';
const MAX_SINGLE_ROW_BYTES = 1_400_000; // ~1.4 MB por fila JSONB en Supabase para evitar timeouts

function isChunkManifest(val: any): val is ChunkManifest {
  return Boolean(val && typeof val === 'object' && val.__chunked === true && typeof val.chunkCount === 'number');
}

export class ReportSyncService {
  /**
   * Obtiene el dataset más reciente comparando Supabase (nube multi-PC) vs IndexedDB local.
   */
  static async fetchActiveDataset<T = any>(
    datasetId: string
  ): Promise<{ data: StoredDataset<T> | null; source: 'supabase' | 'cache' | 'none' }> {
    const localIdb = await idbGetDataset<T>(datasetId);
    const client = getSupabaseClient();

    if (client) {
      try {
        const { data: headRow, error: headErr } = await client
          .from('operaciones_flowpro')
          .select('id, updated_at, updated_by, archivos_origen, total_registros, payload')
          .eq('id', datasetId)
          .maybeSingle();

        if (!headErr && headRow) {
          // Si IndexedDB local ya tiene exactamente esta versión o más nueva, evitar redescargar MBs
          if (
            localIdb &&
            localIdb.updated_at &&
            headRow.updated_at &&
            new Date(localIdb.updated_at).getTime() >= new Date(headRow.updated_at).getTime()
          ) {
            return { data: localIdb, source: 'supabase' };
          }

          let resolvedPayload: any = headRow.payload;
          if (isChunkManifest(resolvedPayload)) {
            const chunkIds = Array.from(
              { length: resolvedPayload.chunkCount },
              (_, idx) => `${datasetId}__chunk_${idx}`
            );
            const { data: chunkRows, error: chunkErr } = await client
              .from('operaciones_flowpro')
              .select('id, payload')
              .in('id', chunkIds);

            if (chunkErr || !chunkRows || chunkRows.length !== resolvedPayload.chunkCount) {
              throw new Error('Chunks incompletos al reconstruir dataset desde Supabase');
            }
            const byId = new Map(chunkRows.map((r: any) => [r.id, r.payload]));
            const merged: any[] = [];
            for (const cid of chunkIds) {
              const part = byId.get(cid);
              if (Array.isArray(part)) merged.push(...part);
            }
            resolvedPayload = merged;
          }

          const dataset: StoredDataset<T> = {
            id: headRow.id,
            updated_at: headRow.updated_at,
            updated_by: headRow.updated_by || 'Mariano Deux',
            archivos_origen: headRow.archivos_origen || [],
            total_registros: headRow.total_registros || 0,
            payload: resolvedPayload as T,
          };

          await idbPutDataset(dataset);
          return { data: dataset, source: 'supabase' };
        }
      } catch (err) {
        console.warn(`[ReportSyncService] Fallback a caché local para ${datasetId}:`, err);
      }
    }

    if (localIdb) {
      return { data: localIdb, source: 'cache' };
    }

    try {
      const legacy = localStorage.getItem(`${LOCAL_STORAGE_PREFIX}${datasetId}`);
      if (legacy) {
        const parsed = JSON.parse(legacy) as StoredDataset<T>;
        await idbPutDataset(parsed);
        return { data: parsed, source: 'cache' };
      }
    } catch {
      // Ignore legacy localStorage errors
    }

    return { data: null, source: 'none' };
  }

  /**
   * Persiste en IndexedDB (sin tope de 5 MB) y sincroniza con Supabase (particionando arrays pesados automáticamente).
   */
  static async upsertReportDataset<T = any>(
    datasetId: string,
    payload: T,
    metadata: {
      updated_by: string;
      archivos_origen: string[];
      total_registros: number;
      tamaño_kb?: number;
    }
  ): Promise<{ success: boolean; error?: string; savedToCloud: boolean }> {
    const client = getSupabaseClient();
    const nowIso = new Date().toISOString();

    const record: StoredDataset<T> = {
      id: datasetId,
      updated_at: nowIso,
      updated_by: metadata.updated_by,
      archivos_origen: metadata.archivos_origen,
      total_registros: metadata.total_registros,
      payload,
    };

    // 1. Guardar siempre en IndexedDB local (soporta >50 MB) y notificar vistas activas
    await idbPutDataset(record);
    notifyLiveDatasetsChanged(datasetId);

    this.saveLocalHistoryItem({
      id: `local_${Date.now()}`,
      dataset_id: datasetId,
      nombre_archivo: metadata.archivos_origen.join(', '),
      tamaño_kb: metadata.tamaño_kb || 0,
      total_registros: metadata.total_registros,
      subido_por: metadata.updated_by,
      created_at: nowIso,
    });

    if (!client) {
      return {
        success: true,
        savedToCloud: false,
        error: 'Persistido en este navegador (IndexedDB). Configurá Supabase para sincronizar con otras PCs.',
      };
    }

    try {
      const serialized = JSON.stringify(payload);
      if (Array.isArray(payload) && serialized.length > MAX_SINGLE_ROW_BYTES && payload.length > 1) {
        const chunkCount = Math.ceil(serialized.length / MAX_SINGLE_ROW_BYTES);
        const itemsPerChunk = Math.ceil(payload.length / chunkCount);
        const actualChunks: any[][] = [];
        for (let i = 0; i < payload.length; i += itemsPerChunk) {
          actualChunks.push(payload.slice(i, i + itemsPerChunk));
        }

        for (let idx = 0; idx < actualChunks.length; idx++) {
          const { error: chErr } = await client.from('operaciones_flowpro').upsert({
            id: `${datasetId}__chunk_${idx}`,
            updated_at: nowIso,
            updated_by: metadata.updated_by,
            archivos_origen: metadata.archivos_origen,
            total_registros: actualChunks[idx].length,
            payload: actualChunks[idx],
          });
          if (chErr) throw chErr;
        }

        const manifest: ChunkManifest = { __chunked: true, chunkCount: actualChunks.length };
        const { error: manErr } = await client.from('operaciones_flowpro').upsert({
          id: datasetId,
          updated_at: nowIso,
          updated_by: metadata.updated_by,
          archivos_origen: metadata.archivos_origen,
          total_registros: metadata.total_registros,
          payload: manifest,
        });
        if (manErr) throw manErr;
      } else {
        const { error: upsertError } = await client.from('operaciones_flowpro').upsert({
          id: datasetId,
          updated_at: nowIso,
          updated_by: metadata.updated_by,
          archivos_origen: metadata.archivos_origen,
          total_registros: metadata.total_registros,
          payload,
        });
        if (upsertError) throw upsertError;
      }

      await client.from('historial_cargas').insert({
        dataset_id: datasetId,
        nombre_archivo: metadata.archivos_origen.join(' + '),
        tamaño_kb: metadata.tamaño_kb || 0,
        total_registros: metadata.total_registros,
        subido_por: metadata.updated_by,
        created_at: nowIso,
      });

      return { success: true, savedToCloud: true };
    } catch (err: any) {
      console.error('[ReportSyncService] Error al sincronizar en Supabase:', err);
      return {
        success: true,
        savedToCloud: false,
        error: `Guardado en IndexedDB local, pero falló Supabase: ${err?.message || 'Error de red'}`,
      };
    }
  }

  static async fetchUploadHistory(datasetId?: string): Promise<UploadHistoryItem[]> {
    const client = getSupabaseClient();
    if (client) {
      try {
        let query = client.from('historial_cargas').select('*').order('created_at', { ascending: false }).limit(25);
        if (datasetId) query = query.eq('dataset_id', datasetId);
        const { data, error } = await query;
        if (!error && data && data.length > 0) return data as UploadHistoryItem[];
      } catch {
        // Fallback local
      }
    }
    try {
      const stored = localStorage.getItem(LOCAL_HISTORY_KEY);
      if (stored) {
        const list: UploadHistoryItem[] = JSON.parse(stored);
        return datasetId ? list.filter((i) => i.dataset_id === datasetId) : list;
      }
    } catch {
      // Ignore
    }
    return [];
  }

  private static saveLocalHistoryItem(item: UploadHistoryItem): void {
    try {
      const stored = localStorage.getItem(LOCAL_HISTORY_KEY);
      const list: UploadHistoryItem[] = stored ? JSON.parse(stored) : [];
      list.unshift(item);
      localStorage.setItem(LOCAL_HISTORY_KEY, JSON.stringify(list.slice(0, 25)));
    } catch {
      // Ignore
    }
  }
}
