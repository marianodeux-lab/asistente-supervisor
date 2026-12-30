import React from 'react';
import { Send, Wrench, X } from 'lucide-react';
import { StatusBadge } from '../../components/ui';
import { CtdDemoradoItem } from '../../types';
import { ForzarPrioridad } from './preventivosUtils';

interface ForzarPreventivoCtdModalProps {
  item: CtdDemoradoItem | null;
  prioridad: ForzarPrioridad;
  onChangePrioridad: (val: ForzarPrioridad) => void;
  nota: string;
  onChangeNota: (val: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export const ForzarPreventivoCtdModal: React.FC<ForzarPreventivoCtdModalProps> = ({
  item,
  prioridad,
  onChangePrioridad,
  nota,
  onChangeNota,
  onClose,
  onConfirm,
}) => {
  if (!item) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border border-slate-200 w-full max-w-xl rounded-xl shadow-xl overflow-hidden space-y-4 p-6 tabular-nums"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-teal-50 text-teal-700 border border-teal-200">
              <Wrench className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Forzar Orden de Mantenimiento Preventivo (CTD)
              </h3>
              <p className="text-xs text-slate-600">
                Equipo <strong className="font-mono">{item.luno}</strong> &bull; {item.cliente}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-100 text-slate-500 hover:text-slate-900 hover:bg-slate-200 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <span className="text-slate-500 block">Cliente:</span>
              <strong className="text-slate-900 font-semibold">{item.cliente}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Modelo CTD:</span>
              <strong className="text-teal-800 font-mono">{item.modelo}</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Técnico Asignado:</span>
              <strong className="text-slate-800">{item.tecnico} ({item.zona})</strong>
            </div>
            <div>
              <span className="text-slate-500 block">Demora Acumulada:</span>
              <StatusBadge tone={item.criticidad === 'CRÍTICO' ? 'critical' : 'warning'}>
                {item.mesesSinMtm} meses ({item.diasSinMtm} días)
              </StatusBadge>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-200 text-slate-600">
            <span className="text-slate-500">Ubicación: </span>
            <span>{item.localidad} - {item.direccion || 'Domicilio comercial'}</span>
          </div>
        </div>

        <div className="space-y-3">
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Nivel de Prioridad en Ruteo:
            </label>
            <select
              value={prioridad}
              onChange={(e) => onChangePrioridad(e.target.value as ForzarPrioridad)}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2 text-xs text-slate-900 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
            >
              <option value="ALTA">Alta Prioridad (Incorporar en ruta de los próximos 3 días)</option>
              <option value="URGENTE_24H">Urgente (Visita prioritaria en 24 a 48 hs)</option>
              <option value="RUTEO_SEMANAL">Ruteo Semanal Normal</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">
              Instrucciones o Notas de Supervisión para el Técnico:
            </label>
            <textarea
              rows={3}
              value={nota}
              onChange={(e) => onChangeNota(e.target.value)}
              placeholder="Ej: Equipo con más de 5 meses sin rutina. Coordinar con encargado de sucursal, limpieza profunda de cabezal y test de depósitos..."
              className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-xs text-slate-900 placeholder-slate-500 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-semibold transition"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold shadow-xs inline-flex items-center gap-1.5 transition"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Confirmar & Forzar Orden</span>
          </button>
        </div>
      </div>
    </div>
  );
};
