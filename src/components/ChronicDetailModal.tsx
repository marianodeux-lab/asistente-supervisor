import React, { useState } from 'react';
import {
  Activity,
  Clock,
  Headphones,
  Maximize2,
  Minimize2,
  Package,
  User,
  Wrench,
  X,
} from 'lucide-react';
import { ChronicClinicalTabsContent } from '../features/preventivos/ChronicClinicalTabsContent';
import { useChronicClinicalCrossData } from '../features/preventivos/useChronicClinicalCrossData';
import { EquipoCronico } from '../types';
import { formatExcelDate, isAtmEquipment } from '../utils/formatters';

interface ChronicDetailModalProps {
  cronico: EquipoCronico | null;
  onClose: () => void;
}

const REMOTE_CODES = ['TELCA', 'TELCA2', 'TELCA3', 'TELFA', 'MONITOREO'];

export const ChronicDetailModal: React.FC<ChronicDetailModalProps> = ({
  cronico,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'VISITAS' | 'REMOTO' | 'REPUESTOS' | 'MP'>('VISITAS');
  const [isMaximized, setIsMaximized] = useState(false);
  const cross = useChronicClinicalCrossData(cronico);

  if (!cronico) return null;

  const isAtm = isAtmEquipment(cronico.modelo, cronico.tipoSeg);
  const allEvents = (cronico as any).fallasEnPeriodo || cronico.todasFallas || cronico.ultimasFallas || [];
  const visitasCampo = allEvents.filter(
    (f: any) =>
      f.esVisitaCampo ||
      (f.codCierre && !REMOTE_CODES.includes(String(f.codCierre).toUpperCase().trim()))
  );
  const soporteRemoto = allEvents.filter(
    (f: any) =>
      f.esRemotoTelca ||
      (f.codCierre && REMOTE_CODES.includes(String(f.codCierre).toUpperCase().trim()))
  );

  const validTecnicos = (cronico.tecnicosInvolucrados || []).filter(
    (t) => t && t !== 'Técnico' && t !== 'SIN ASIGNAR' && t !== '-'
  );

  const dynamicSalud = (cronico as any).dynamicSalud || cronico.estadoSalud;
  const isCritico = dynamicSalud === 'CRÍTICO' || visitasCampo.length >= 3;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto tabular-nums">
      <div
        className={`bg-slate-100 border border-slate-300 rounded-2xl shadow-xl overflow-hidden flex flex-col transition-all duration-150 ${
          isMaximized ? 'w-[98vw] max-w-none h-[96vh]' : 'w-full max-w-3xl max-h-[90vh]'
        }`}
      >
        {/* Header UI Sobria */}
        <div className="bg-white px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2.5 rounded-xl bg-teal-50 text-teal-700 border border-teal-200 shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  Historial Clínico: Equipo {cronico.luno}
                </h3>
                <span
                  className={`text-xs px-2.5 py-0.5 rounded-full font-bold uppercase tracking-wider border ${
                    isCritico
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                  }`}
                >
                  {dynamicSalud} ({visitasCampo.length}{' '}
                  {visitasCampo.length === 1 ? 'VISITA A CAMPO' : 'VISITAS A CAMPO'})
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                Cliente: <strong className="text-slate-900">{cronico.cliente}</strong> • Modelo:{' '}
                <strong className="text-slate-900">{cronico.modelo}</strong> • Zona:{' '}
                <strong className="text-teal-700">
                  {cronico.zonaLocal ? `${cronico.zonaLocal} (${cronico.zona})` : cronico.zona}
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsMaximized((v) => !v)}
              title={isMaximized ? 'Restaurar ventana' : 'Maximizar ventana'}
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200 transition cursor-pointer"
            >
              {isMaximized ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 border border-slate-200 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 flex-1 overflow-y-auto">
          {/* Diagnóstico y Acción Preventiva */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2 shadow-xs">
            <div className="text-teal-800 font-bold text-xs uppercase tracking-wider">
              Diagnóstico y Acción Preventiva Sugerida para el Supervisor
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              {isCritico
                ? `Reincidencia severa (${visitasCampo.length} visitas presenciales a campo en el período). Requiere auditoría en sitio, revisión de calibración y recambio de módulo crítico.`
                : `Reincidencia moderada (${visitasCampo.length} visitas presenciales en el período). Se sugiere seguimiento preventivo y chequeo de piezas de desgaste en próxima visita.`}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
              <span>
                <strong>Visitas a Campo:</strong>{' '}
                <strong className="text-slate-900">{visitasCampo.length}</strong>
              </span>
              {!isAtm && soporteRemoto.length > 0 && (
                <>
                  <span>•</span>
                  <span>
                    <strong>Soporte Remoto (Cash Today):</strong>{' '}
                    <strong className="text-teal-700">{soporteRemoto.length} llamadas</strong>
                  </span>
                </>
              )}
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-teal-800">
                <Wrench className="w-3 h-3 text-teal-700" />
                <strong>Último Preventivo MTM:</strong>{' '}
                <span className="font-mono font-semibold">
                  {cross.ultimoMtmFecha || 'Sin registro reciente'}
                  {cross.ultimoMtmPedido ? ` (#${cross.ultimoMtmPedido})` : ''}
                </span>
              </span>
            </div>
          </div>

          {/* Técnicos intervinientes */}
          <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
            <h4 className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-teal-700" />
              <span>Técnicos que Realizaron Visita Presencial</span>
            </h4>
            <div className="flex flex-wrap gap-2">
              {validTecnicos.length > 0 ? (
                validTecnicos.map((tec) => (
                  <span
                    key={tec}
                    className="text-xs bg-slate-50 border border-slate-200 text-slate-800 px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-teal-600" />
                    {tec}
                  </span>
                ))
              ) : (
                <span className="text-xs text-slate-500 italic">Registrado en guardias rotativas de zona</span>
              )}
            </div>
          </div>

          {/* Navegación de Pestañas */}
          <div className="flex items-center gap-2 border-b border-slate-200 pb-2 flex-wrap">
            <button
              type="button"
              onClick={() => setActiveTab('VISITAS')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'VISITAS'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Visitas a Campo ({visitasCampo.length})</span>
            </button>

            {!isAtm && soporteRemoto.length > 0 && (
              <button
                type="button"
                onClick={() => setActiveTab('REMOTO')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  activeTab === 'REMOTO'
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'bg-white text-teal-800 hover:bg-slate-50 border border-slate-200'
                }`}
              >
                <Headphones className="w-3.5 h-3.5" />
                <span>Mesa Remota ({soporteRemoto.length})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('REPUESTOS')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'REPUESTOS'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Package className="w-3.5 h-3.5" />
              <span>Repuestos Reemplazados ({cross.repuestosList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('MP')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                activeTab === 'MP'
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 hover:bg-slate-50 border border-slate-200'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              <span>
                Auditoría MP ({cross.mpHistoryList.length})
                {cross.alertaTiempoMp?.tieneAlerta ? ' • Desvío' : ''}
              </span>
            </button>
          </div>

          {activeTab === 'VISITAS' && (
            <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl space-y-2.5 shadow-xs">
              {visitasCampo.length > 0 ? (
                visitasCampo.map((f: any, idx: number) => (
                  <div key={idx} className="bg-white border border-slate-200 p-3 rounded-lg space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          {f.codCierre || f.origen || 'CAMPO'}
                        </span>
                        <span className="font-mono text-teal-800 font-bold">Pedido #{f.pedido}</span>
                        {f.tecnico && f.tecnico !== 'Técnico' && (
                          <span className="text-slate-700 font-semibold">• {f.tecnico}</span>
                        )}
                      </div>
                      <span className="text-slate-500 text-[11px] font-mono">{formatExcelDate(f.fecha)}</span>
                    </div>
                    <p className="text-xs text-slate-700 pl-2 border-l-2 border-teal-500 mt-1">{f.falla}</p>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500 py-3 text-center">Sin visitas de campo en este período.</p>
              )}
            </div>
          )}

          {activeTab === 'REMOTO' && !isAtm && (
            <div className="bg-slate-50 border border-sky-200 p-4 rounded-xl space-y-2.5 shadow-xs">
              <p className="text-[11px] text-sky-900 bg-sky-50 border border-sky-200 p-2.5 rounded-lg">
                Asistencias remotas de Mesa (TELCA / TELFA) para terminales <strong>Cash Today</strong>. No computan como visitas presenciales ni incrementan criticidad de campo.
              </p>
              {soporteRemoto.map((f: any, idx: number) => (
                <div key={idx} className="bg-white border border-slate-200 p-3 rounded-lg space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                        {f.codCierre || 'REMOTO'}
                      </span>
                      <span className="font-mono text-teal-800 font-bold">Pedido #{f.pedido}</span>
                    </div>
                    <span className="text-slate-500 text-[11px] font-mono">{formatExcelDate(f.fecha)}</span>
                  </div>
                  <p className="text-xs text-slate-700 pl-2 border-l-2 border-sky-400 mt-1">{f.falla}</p>
                </div>
              ))}
            </div>
          )}

          {(activeTab === 'REPUESTOS' || activeTab === 'MP') && (
            <ChronicClinicalTabsContent
              activeTab={activeTab}
              luno={cronico.luno}
              repuestosList={cross.repuestosList}
              mpHistoryList={cross.mpHistoryList}
              ultimoMtmFecha={cross.ultimoMtmFecha}
              ultimoMtmPedido={cross.ultimoMtmPedido}
              ultimoMtmTecnico={cross.ultimoMtmTecnico}
              tiempoAsistenciaMp={cross.tiempoAsistenciaMp}
              alertaTiempoMp={cross.alertaTiempoMp}
            />
          )}
        </div>
      </div>
    </div>
  );
};
