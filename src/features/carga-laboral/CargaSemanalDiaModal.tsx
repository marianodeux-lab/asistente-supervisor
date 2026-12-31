import React, { useState } from 'react';
import { Maximize2, Minimize2, X } from 'lucide-react';
import { CargaLaboralDia } from '../../types';

interface CargaSemanalDiaModalProps {
  modalDia: CargaLaboralDia | null;
  tecnicoSeleccionado: string;
  onClose: () => void;
}

export const CargaSemanalDiaModal: React.FC<CargaSemanalDiaModalProps> = ({
  modalDia,
  tecnicoSeleccionado,
  onClose,
}) => {
  const [isMaximized, setIsMaximized] = useState(false);

  if (!modalDia) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 overflow-y-auto tabular-nums">
      <div
        className={`bg-[#f1f5f9] border border-slate-300 rounded-2xl shadow-2xl overflow-hidden flex flex-col transition-all ${
          isMaximized ? 'w-[98vw] max-w-none h-[95vh]' : 'w-full max-w-4xl max-h-[88vh]'
        }`}
      >
        <div className="bg-slate-200/80 px-5 py-3.5 border-b border-slate-300 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Detalle de Asistencias: {modalDia.diaSemana} ({modalDia.totalPedidos} pedidos)
            </h3>
            <p className="text-xs text-slate-600">
              Técnico: <strong>{tecnicoSeleccionado}</strong> • Jornada:{' '}
              <strong className="font-mono">{modalDia.horasLaboralesDiaStr} hs</strong> • ~{modalDia.kmEstimadosDia} km
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsMaximized((v) => !v)}
              className="p-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
              title={isMaximized ? 'Restaurar ventana' : 'Maximizar ventana'}
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 cursor-pointer"
              title="Cerrar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="p-4 overflow-y-auto flex-1">
          <div className="rounded-xl border border-slate-300 bg-white overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[10px] border-b border-slate-200">
                  <th className="py-2.5 px-3">Cliente</th>
                  <th className="py-2.5 px-3">N° Equipo</th>
                  <th className="py-2.5 px-3">Dirección & Localidad</th>
                  <th className="py-2.5 px-3 text-center">Horario & Labor</th>
                  <th className="py-2.5 px-3">Observaciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {modalDia.pedidos.map((ped, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{ped.cliente}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-teal-800">{ped.equipo || 'S/D'}</td>
                    <td className="py-2.5 px-3 text-slate-600">
                      {ped.direccion} ({ped.localidad})
                    </td>
                    <td className="py-2.5 px-3 text-center font-mono">
                      <strong className="text-emerald-800 block">{ped.tiempoLaboral}</strong>
                      <span className="text-[10px] text-slate-500">
                        {ped.horaInicio} - {ped.horaFin}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-600 text-[11px]">
                      {ped.observaciones || 'Atención registrada'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
