import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

const CHUNK_RELOAD_GUARD_KEY = 'stp_chunk_reload_guard_ts';
const RELOAD_COOLDOWN_MS = 15_000;

export function isDynamicChunkLoadError(error: unknown): boolean {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error ?? '');
  return /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Unable to preload CSS|error loading dynamically imported module/i.test(
    msg
  );
}

function tryAutoReloadOnceForStaleChunk(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const prev = Number(sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || '0');
    const now = Date.now();
    if (!prev || now - prev > RELOAD_COOLDOWN_MS) {
      sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now));
      const url = new URL(window.location.href);
      url.searchParams.set('v', String(now));
      window.location.replace(url.toString());
      return true;
    }
  } catch {
    // Ignore storage restrictions
  }
  return false;
}

/**
 * Captura `vite:preloadError` cuando Vercel publica un nuevo deploy e invalida
 * hashes antiguos de vistas `React.lazy`, recargando limpiamente una sola vez.
 */
export function registerChunkLoadRecovery(): void {
  if (typeof window === 'undefined') return;

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    tryAutoReloadOnceForStaleChunk();
  });

  // Limpiar query temporal `?v=` tras una recuperación exitosa para mantener URL limpia
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('v')) {
      url.searchParams.delete('v');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // Ignore URL history errors
  }
}

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  error: Error | null;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  state: AppErrorBoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[AppErrorBoundary] Error capturado en UI:', error, info.componentStack);
    if (isDynamicChunkLoadError(error)) {
      tryAutoReloadOnceForStaleChunk();
    }
  }

  private handleHardReload = (): void => {
    try {
      sessionStorage.removeItem(CHUNK_RELOAD_GUARD_KEY);
    } catch {
      // Ignore
    }
    const url = new URL(window.location.href);
    url.searchParams.set('v', String(Date.now()));
    window.location.replace(url.toString());
  };

  render(): React.ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    const isStaleDeploy = isDynamicChunkLoadError(error);

    return (
      <div className="min-h-screen w-full bg-[#cbd5e1] text-slate-900 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-slate-50 border border-slate-300 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-start gap-3">
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="space-y-1 min-w-0">
              <h1 className="text-base font-bold text-slate-900">
                {isStaleDeploy
                  ? 'Nueva versión disponible del portal'
                  : 'Se interrumpió la carga de la vista'}
              </h1>
              <p className="text-xs text-slate-600 leading-relaxed">
                {isStaleDeploy
                  ? 'Se publicó una actualización reciente en producción y el navegador tenía en caché una referencia anterior. Tus reportes en IndexedDB y Supabase están intactos.'
                  : 'Ocurrió un error inesperado al renderizar el módulo. Tus reportes guardados en IndexedDB y Supabase no se vieron afectados.'}
              </p>
            </div>
          </div>

          <div className="bg-slate-100 border border-slate-200 rounded-xl px-3 py-2 text-[11px] font-mono text-slate-600 break-words">
            {error.message || 'Error de inicialización'}
          </div>

          <div className="flex items-center justify-end pt-1">
            <button
              type="button"
              onClick={this.handleHardReload}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold transition shadow-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Recargar Portal</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
