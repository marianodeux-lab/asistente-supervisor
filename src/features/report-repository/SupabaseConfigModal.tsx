import React from 'react';
import { AlertCircle, Check, Cloud, RefreshCw, X } from 'lucide-react';

export interface SupabaseConfigModalProps {
  isOpen: boolean;
  onClose: () => void;
  inputUrl: string;
  onChangeUrl: (val: string) => void;
  inputKey: string;
  onChangeKey: (val: string) => void;
  isTesting: boolean;
  testResult: { success: boolean; message: string } | null;
  onTestAndSave: () => void;
  onClearConfig: () => void;
}

export const SupabaseConfigModal: React.FC<SupabaseConfigModalProps> = ({
  isOpen,
  onClose,
  inputUrl,
  onChangeUrl,
  inputKey,
  onChangeKey,
  isTesting,
  testResult,
  onTestAndSave,
  onClearConfig,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white border border-slate-300 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-5">
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Conexión a Supabase Nube
              </h3>
              <p className="text-xs text-slate-600">
                Sincronización multi-dispositivo de reportes Flow Pro
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-100"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-xs">
          <div>
            <label className="block text-slate-800 font-semibold mb-1">
              Supabase Project URL
            </label>
            <input
              type="text"
              value={inputUrl}
              onChange={(e) => onChangeUrl(e.target.value)}
              placeholder="https://xxxxxxxxxxxxxxxxxxxx.supabase.co"
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 font-mono"
            />
          </div>

          <div>
            <label className="block text-slate-800 font-semibold mb-1">
              Supabase Anon / Public Key
            </label>
            <textarea
              value={inputKey}
              onChange={(e) => onChangeKey(e.target.value)}
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              rows={3}
              className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600 font-mono text-[11px]"
            />
          </div>

          {testResult && (
            <div
              className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                testResult.success
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {testResult.success ? (
                <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClearConfig}
            className="text-xs text-slate-600 hover:text-rose-700 transition-colors underline"
          >
            Limpiar credenciales locales
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg text-xs font-semibold border border-slate-300 transition-colors"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={onTestAndSave}
              disabled={isTesting}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold transition-colors disabled:opacity-50"
            >
              {isTesting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>Probar y Guardar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
