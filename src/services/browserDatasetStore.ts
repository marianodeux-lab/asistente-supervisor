export interface CachedDatasetEnvelope<T = any> {
  id: string;
  updated_at: string;
  updated_by: string;
  archivos_origen: string[];
  total_registros: number;
  payload: T;
}

const DB_NAME = 'stp_flowpro_multi_pc_v1';
const DB_VERSION = 1;
const STORE_NAME = 'datasets';

let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => {
        console.warn('[IndexedDB] No se pudo abrir base local:', req.error);
        resolve(null);
      };
    } catch (e) {
      console.warn('[IndexedDB] Excepción al inicializar:', e);
      resolve(null);
    }
  });

  return dbPromise;
}

export async function idbGetDataset<T = any>(
  id: string
): Promise<CachedDatasetEnvelope<T> | null> {
  const db = await openDatabase();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);
      req.onsuccess = () => resolve((req.result as CachedDatasetEnvelope<T>) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function idbPutDataset<T = any>(
  record: CachedDatasetEnvelope<T>
): Promise<boolean> {
  const db = await openDatabase();
  if (!db) return false;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.put(record);
      req.onsuccess = () => resolve(true);
      req.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function idbDeleteDataset(id: string): Promise<void> {
  const db = await openDatabase();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export const LIVE_DATASETS_CHANGED_EVENT = 'stp-live-datasets-changed';

export function notifyLiveDatasetsChanged(datasetId: string): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(
      new CustomEvent(LIVE_DATASETS_CHANGED_EVENT, { detail: { datasetId } })
    );
  }
}
