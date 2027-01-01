import React from 'react';
import { AlertTriangle, CheckCircle2, Package, Wrench } from 'lucide-react';
import { EquipoCronico, MpCerradoAuditRecord, RepuestoHistoricoItem } from '../../types';

interface ChronicClinicalTabsContentProps {
  activeTab: 'REPUESTOS' | 'MP';
  luno: string;
  repuestosList: RepuestoHistoricoItem[];
  mpHistoryList: MpCerradoAuditRecord[];
  ultimoMtmFecha: string | null;
  ultimoMtmPedido: string | null;
  ultimoMtmTecnico: string | null;
  tiempoAsistenciaMp: string | null;
  alertaTiempoMp: EquipoCronico['alertaTiempoMp'];
}

export const ChronicClinicalTabsContent: React.FC<ChronicClinicalTabsContentProps> = ({
  activeTab,
  luno,
  repuestosList,
  mpHistoryList,
  ultimoMtmFecha,
  ultimoMtmPedido,
  ultimoMtmTecnico,
  tiempoAsistenciaMp,
  alertaTiempoMp,
}) => {
  if (activeTab === 'REPUESTOS') {
    return (
      <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-3 shadow-xs tabular-nums">
        <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
          <Package className="w-3.5 h-3.5 text-teal-700" />
          <span>Historial de Repuestos Reemplazados • Buzón de Movimientos ({repuestosList.length})</span>
        </h4>

        {repuestosList.length > 0 ? (
          <div className="overflow-x-auto bg-white border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-100 text-[10px] uppercase text-slate-600 font-semibold">
                  <th className="py-2 px-2.5">Fecha</th>
                  <th className="py-2 px-2.5">Pedido</th>
                  <th className="py-2 px-2.5">Técnico</th>
                  <th className="py-2 px-2.5">Repuesto Instalado</th>
                  <th className="py-2 px-2.5">Repuesto Retirado</th>
                  <th className="py-2 px-2.5">Origen Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {repuestosList.map((rep, idx) => (
                  <tr key={`${rep.pedido}_${idx}`} className="hover:bg-slate-50 transition">
                    <td className="py-2.5 px-2.5 whitespace-nowrap text-slate-600 font-mono text-[11px]">
                      {rep.fecha || '-'}
                      {rep.hora && <span className="text-[10px] text-slate-500 block">{rep.hora}</span>}
                    </td>
                    <td className="py-2.5 px-2.5 text-teal-800 font-bold whitespace-nowrap font-mono text-xs">
                      #{rep.cleanPed || rep.pedido}
                    </td>
                    <td className="py-2.5 px-2.5 text-slate-700 whitespace-nowrap">{rep.tecnico || '-'}</td>
                    <td className="py-2.5 px-2.5">
                      <span className="font-mono text-emerald-800 font-bold block text-xs">
                        {rep.instalaBase || rep.idInstala || '-'}
                      </span>
                      <span className="text-[11px] text-slate-600 block font-medium">
                        {rep.instalaDesc || 'Sin descripción en Master LP'}
                      </span>
                      {rep.instalaQr && rep.instalaQr !== 'Sin QR' && rep.instalaQr !== '-' && (
                        <span className="text-[10px] text-emerald-700 font-mono">QR: {rep.instalaQr}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5">
                      <span className="font-mono text-amber-800 font-bold block text-xs">
                        {rep.retiraBase || rep.idRetira || '-'}
                      </span>
                      <span className="text-[11px] text-slate-600 block font-medium">
                        {rep.retiraDesc || 'Sin descripción'}
                      </span>
                      {rep.retiraQr && rep.retiraQr !== 'Sin QR' && rep.retiraQr !== '-' && (
                        <span className="text-[10px] text-amber-700 font-mono">QR: {rep.retiraQr}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                          rep.esStockFijo
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {rep.origenStock || (rep.esStockFijo ? 'Stock Fijo Técnico' : 'Stock Central')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-6 text-center text-slate-500 text-xs bg-white rounded-xl border border-slate-200">
            No se registran reemplazos de repuestos asociados al equipo {luno} en Buzón de Movimientos.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-4 shadow-xs tabular-nums">
      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
        <Wrench className="w-3.5 h-3.5 text-teal-700" />
        <span>Auditoría de Mantenimiento Preventivo (MP Cerrados &amp; MTM)</span>
      </h4>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <div className="bg-white p-3 rounded-lg border border-slate-200">
          <span className="text-[10px] text-slate-500 block uppercase font-semibold">Último MTM Cerrado</span>
          <strong className="text-slate-900 text-xs font-mono block mt-0.5">
            {ultimoMtmFecha || 'Sin registro'}
            {ultimoMtmPedido ? ` (#${ultimoMtmPedido})` : ''}
          </strong>
          {ultimoMtmTecnico && (
            <span className="text-[11px] text-slate-600 block mt-0.5 truncate">{ultimoMtmTecnico}</span>
          )}
        </div>

        <div className="bg-white p-3 rounded-lg border border-slate-200">
          <span className="text-[10px] text-slate-500 block uppercase font-semibold">Tiempo Laboral (T Asis)</span>
          <strong
            className={`text-xs font-mono font-bold block mt-0.5 ${
              alertaTiempoMp?.tieneAlerta ? 'text-amber-700' : 'text-slate-900'
            }`}
          >
            {tiempoAsistenciaMp || 'No registrado'}
          </strong>
        </div>

        <div className="bg-white p-3 rounded-lg border border-slate-200">
          <span className="text-[10px] text-slate-500 block uppercase font-semibold">Estado Calidad MP</span>
          <strong
            className={`text-xs font-bold inline-flex items-center gap-1 mt-0.5 ${
              !ultimoMtmFecha
                ? 'text-slate-500'
                : alertaTiempoMp?.tieneAlerta
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {!ultimoMtmFecha ? (
              'Sin preventivo registrado'
            ) : alertaTiempoMp?.tieneAlerta ? (
              <>
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Alerta de Tiempo Insuficiente</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Cumple Estándar</span>
              </>
            )}
          </strong>
        </div>
      </div>

      {alertaTiempoMp?.tieneAlerta && (
        <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Alerta de Calidad en Preventivo (TASIS):</p>
            <p className="text-[11px] mt-0.5">{alertaTiempoMp.mensaje}</p>
          </div>
        </div>
      )}

      {mpHistoryList.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-200 text-[10px] uppercase text-slate-600 font-semibold">
                <th className="py-2 px-3">Fecha Cierre</th>
                <th className="py-2 px-3">Pedido MTM</th>
                <th className="py-2 px-3">Técnico</th>
                <th className="py-2 px-3">T. Asistencia</th>
                <th className="py-2 px-3">Observaciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {mpHistoryList.map((mp, idx) => (
                <tr key={`${mp.pedido}_${mp.rawDateIso}_${idx}`} className="hover:bg-slate-50">
                  <td className="py-2 px-3 font-mono text-slate-700 whitespace-nowrap">{mp.fechaFin || '-'}</td>
                  <td className="py-2 px-3 font-mono font-bold text-teal-800 whitespace-nowrap">
                    {mp.pedido ? `#${mp.pedido}` : 'MP Cerrados'}
                  </td>
                  <td className="py-2 px-3 text-slate-800 whitespace-nowrap">{mp.tecnico || '-'}</td>
                  <td className="py-2 px-3 font-mono font-semibold text-slate-800 whitespace-nowrap">
                    {mp.tiempoAsistencia}
                  </td>
                  <td className="py-2 px-3 text-slate-600 max-w-[260px] truncate" title={mp.obs}>
                    {mp.obs || 'Mantenimiento preventivo ejecutado'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
