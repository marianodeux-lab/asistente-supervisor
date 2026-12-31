import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  MapPin,
  ShieldCheck,
  Truck,
  User,
} from 'lucide-react';
import { CargaLaboralDia, CargaLaboralSemanalItem } from '../../types';
import { CargaSemanalDiaModal } from './CargaSemanalDiaModal';
import { getIsoWeekCalendarMeta } from './cargaCalendarUtils';
import { getTecnicosSupervisados, getZonasSupervisadas } from './supervisedWeeklyFilter';

interface CargaSemanalPlanillaPanelProps {
  resumenSemanas: CargaLaboralSemanalItem[];
  semanasDisponibles: number[];
  currentIsoWeek: number;
}

export const CargaSemanalPlanillaPanel: React.FC<CargaSemanalPlanillaPanelProps> = ({
  resumenSemanas,
  semanasDisponibles,
  currentIsoWeek,
}) => {
  const defaultWeek = semanasDisponibles.includes(currentIsoWeek)
    ? currentIsoWeek
    : semanasDisponibles[0] || currentIsoWeek;

  const [semanaSeleccionada, setSemanaSeleccionada] = useState<number>(defaultWeek);
  const [zonaSemanal, setZonaSemanal] = useState<string>('Atlántica');
  const [tecnicoSeleccionado, setTecnicoSeleccionado] = useState<string>('Buratti, Fabian');
  const [modalDia, setModalDia] = useState<CargaLaboralDia | null>(null);

  const zonasSemanales = useMemo(() => getZonasSupervisadas(), []);
  const tecnicosPorZonaSemanal = useMemo(
    () => getTecnicosSupervisados(resumenSemanas, zonaSemanal),
    [resumenSemanas, zonaSemanal]
  );

  const cargaSemanalActual = useMemo<CargaLaboralSemanalItem | null>(() => {
    return (
      resumenSemanas.find(
        (s) => s.semana === semanaSeleccionada && s.tecnico.toLowerCase() === tecnicoSeleccionado.toLowerCase()
      ) || null
    );
  }, [resumenSemanas, semanaSeleccionada, tecnicoSeleccionado]);

  const handleZonaSemanalChange = (newZona: string) => {
    setZonaSemanal(newZona);
    const tecs = getTecnicosSupervisados(resumenSemanas, newZona);
    if (tecs.length > 0 && !tecs.includes(tecnicoSeleccionado)) setTecnicoSeleccionado(tecs[0]);
  };

  const handleExportSemanaCSV = () => {
    if (!cargaSemanalActual) return;
    const headers = ['Dia', 'Orden', 'Cliente', 'Localidad', 'Direccion', 'Distancia KM', 'Hora Inicio', 'Hora Fin', 'Horas Dia', 'KM Estimados Dia'];
    const rows: any[] = [];
    cargaSemanalActual.dias.forEach((d) => {
      if (d.tieneActividad && d.primerPedido && d.ultimoPedido) {
        rows.push([d.diaSemana, 'Primer Pedido', `"${d.primerPedido.cliente}"`, `"${d.primerPedido.localidad}"`, `"${d.primerPedido.direccion}"`, d.primerPedido.distanciaKm, d.primerPedido.horaInicio, d.primerPedido.horaFin, d.horasLaboralesDiaStr, d.kmEstimadosDia]);
        rows.push([d.diaSemana, 'Ultimo Pedido', `"${d.ultimoPedido.cliente}"`, `"${d.ultimoPedido.localidad}"`, `"${d.ultimoPedido.direccion}"`, d.ultimoPedido.distanciaKm, d.ultimoPedido.horaInicio, d.ultimoPedido.horaFin, '', '']);
      } else {
        rows.push([d.diaSemana, 'Sin Datos', '', '', '', '', '', '', '00:00', 0]);
      }
    });
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `carga_laboral_semana_${semanaSeleccionada}_${tecnicoSeleccionado.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const weekMeta = getIsoWeekCalendarMeta(semanaSeleccionada, 2026);

  return (
    <div className="space-y-5 tabular-nums">
      <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-300">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5 text-teal-700" /> Semana:
            </span>
            <select value={semanaSeleccionada} onChange={(e) => setSemanaSeleccionada(Number(e.target.value))} className="bg-transparent text-slate-900 font-bold text-xs focus:outline-none cursor-pointer">
              {semanasDisponibles.map((sem) => {
                const m = getIsoWeekCalendarMeta(sem, 2026);
                return <option key={sem} value={sem}>Semana {sem} ({m.rangeShort}){sem === currentIsoWeek ? ' • Actual' : ''}</option>;
              })}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-300">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-teal-700" /> Zona:
            </span>
            <select value={zonaSemanal} onChange={(e) => handleZonaSemanalChange(e.target.value)} className="bg-transparent text-slate-900 font-semibold text-xs focus:outline-none cursor-pointer">
              <option value="ALL">Todas las Zonas</option>
              {zonasSemanales.map((z) => <option key={z} value={z}>Zona {z}</option>)}
            </select>
          </div>

          <div className="flex items-center gap-2 bg-teal-50/60 px-3 py-1.5 rounded-lg border border-teal-300">
            <span className="text-[11px] font-bold text-teal-800 uppercase tracking-wider flex items-center gap-1">
              <User className="w-3.5 h-3.5 text-teal-700" /> Técnico:
            </span>
            <select value={tecnicoSeleccionado} onChange={(e) => setTecnicoSeleccionado(e.target.value)} className="bg-transparent text-teal-950 font-bold text-xs focus:outline-none cursor-pointer">
              {tecnicosPorZonaSemanal.map((tec) => <option key={tec} value={tec}>{tec}</option>)}
            </select>
          </div>
        </div>

        <button onClick={handleExportSemanaCSV} disabled={!cargaSemanalActual} className="flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white px-3.5 py-2 rounded-lg text-xs font-semibold transition shadow-xs">
          <Download className="w-3.5 h-3.5" />
          <span>Exportar Planilla Semanal (CSV)</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900">
            Registro Diario de Asistencias • {tecnicoSeleccionado} (Semana {semanaSeleccionada}: {weekMeta.rangeShort} • {weekMeta.mesNombre})
          </h3>
          <span className="text-xs text-slate-500">Haz clic en cualquier día activo para inspeccionar todos los pedidos</span>
        </div>

        {!cargaSemanalActual ? (
          <div className="py-12 text-center text-slate-500 text-xs">
            No se registran asistencias cerradas para <strong>{tecnicoSeleccionado}</strong> en la Semana {semanaSeleccionada}.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-600 uppercase font-semibold text-[11px] border-b border-slate-200">
                    <th className="py-2.5 px-4 w-32">Día</th>
                    <th className="py-2.5 px-4">1° y Último Cliente</th>
                    <th className="py-2.5 px-4">Localidad</th>
                    <th className="py-2.5 px-4">Dirección</th>
                    <th className="py-2.5 px-4 text-center">KM Base</th>
                    <th className="py-2.5 px-4 text-center">Inicia</th>
                    <th className="py-2.5 px-4 text-center">Finaliza</th>
                    <th className="py-2.5 px-4 text-center">Horas Día</th>
                    <th className="py-2.5 px-4 text-center">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {cargaSemanalActual.dias.map((d) => {
                    if (!d.tieneActividad || !d.primerPedido || !d.ultimoPedido) {
                      return (
                        <tr key={d.diaSemana} className="bg-slate-50/50 text-slate-500">
                          <td className="py-2.5 px-4 font-semibold text-slate-700">{d.diaSemana}</td>
                          <td colSpan={6} className="py-2.5 px-4 italic">Sin actividad presencial registrada</td>
                          <td className="py-2.5 px-4 text-center font-mono">00:00</td>
                          <td className="py-2.5 px-4 text-center">-</td>
                        </tr>
                      );
                    }
                    return (
                      <React.Fragment key={d.diaSemana}>
                        <tr onClick={() => setModalDia(d)} className="hover:bg-teal-50/40 cursor-pointer transition">
                          <td rowSpan={2} className="py-2.5 px-4 font-bold text-slate-900 border-r border-slate-200 align-middle">
                            {d.diaSemana}<span className="block text-[10px] text-teal-700 font-semibold mt-0.5">{d.totalPedidos} ped.</span>
                          </td>
                          <td className="py-2 px-4 font-semibold text-slate-900">1° {d.primerPedido.cliente}</td>
                          <td className="py-2 px-4 text-slate-600">{d.primerPedido.localidad}</td>
                          <td className="py-2 px-4 text-slate-600 truncate max-w-[200px]">{d.primerPedido.direccion}</td>
                          <td className="py-2 px-4 text-center font-mono">{d.primerPedido.distanciaKm} km</td>
                          <td className="py-2 px-4 text-center font-mono text-teal-800 font-semibold">{d.primerPedido.horaInicio}</td>
                          <td className="py-2 px-4 text-center font-mono">{d.primerPedido.horaFin}</td>
                          <td rowSpan={2} className="py-2.5 px-4 text-center font-mono font-bold text-slate-900 border-l border-slate-200 align-middle">
                            {d.horasLaboralesDiaStr} hs<span className="block text-[10px] text-slate-500 font-normal">~{d.kmEstimadosDia} km</span>
                          </td>
                          <td rowSpan={2} className="py-2.5 px-4 text-center align-middle">
                            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[11px] font-semibold"><Eye className="w-3 h-3" /> Ver</span>
                          </td>
                        </tr>
                        <tr onClick={() => setModalDia(d)} className="hover:bg-teal-50/40 cursor-pointer transition bg-slate-50/40">
                          <td className="py-2 px-4 font-medium text-slate-800">Últ. {d.ultimoPedido.cliente}</td>
                          <td className="py-2 px-4 text-slate-600">{d.ultimoPedido.localidad}</td>
                          <td className="py-2 px-4 text-slate-600 truncate max-w-[200px]">{d.ultimoPedido.direccion}</td>
                          <td className="py-2 px-4 text-center font-mono">{d.ultimoPedido.distanciaKm} km</td>
                          <td className="py-2 px-4 text-center font-mono">{d.ultimoPedido.horaInicio}</td>
                          <td className="py-2 px-4 text-center font-mono text-teal-800 font-semibold">{d.ultimoPedido.horaFin}</td>
                        </tr>
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-200 grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white border border-slate-200 p-3 rounded-xl flex items-center justify-between">
                <div><span className="text-[10px] font-bold text-slate-500 uppercase">Total Horas Semana</span><p className="text-lg font-bold text-slate-900 font-mono">{cargaSemanalActual.totalHorasTrabajadasStr} hs</p><span className="text-[10px] text-slate-500">{cargaSemanalActual.diasConActividad} días • {cargaSemanalActual.totalPedidosSemana} pedidos</span></div>
                <Clock className="w-5 h-5 text-teal-700" />
              </div>
              <div className="bg-white border border-slate-200 p-3 rounded-xl flex items-center justify-between">
                <div><span className="text-[10px] font-bold text-slate-500 uppercase">Horas Disponibles</span><p className="text-lg font-bold text-slate-900 font-mono">{cargaSemanalActual.horasDisponiblesSemanales} hs</p><span className="text-[10px] text-slate-500">Prom. día: {cargaSemanalActual.promedioHorasDiaStr} hs</span></div>
                <ShieldCheck className="w-5 h-5 text-slate-600" />
              </div>
              <div className={`border p-3 rounded-xl flex items-center justify-between ${cargaSemanalActual.esDeficitario ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
                <div><span className="text-[10px] font-bold uppercase">Balance Semanal</span><p className="text-lg font-bold font-mono">{cargaSemanalActual.diferenciaHorasStr} hs</p><span className="text-[10px]">{cargaSemanalActual.esDeficitario ? 'Debajo de 45 hs' : 'Meta cumplida / Extras'}</span></div>
                {cargaSemanalActual.esDeficitario ? <AlertCircle className="w-5 h-5 text-amber-700" /> : <CheckCircle2 className="w-5 h-5 text-emerald-700" />}
              </div>
              <div className="bg-white border border-slate-200 p-3 rounded-xl flex items-center justify-between">
                <div><span className="text-[10px] font-bold text-slate-500 uppercase">KM Estimados Semana</span><p className="text-lg font-bold text-slate-900 font-mono">{cargaSemanalActual.totalKmSemana} km</p><span className="text-[10px] text-slate-500">Ruta ida y vuelta</span></div>
                <Truck className="w-5 h-5 text-teal-700" />
              </div>
            </div>
          </>
        )}
      </div>

      <CargaSemanalDiaModal modalDia={modalDia} tecnicoSeleccionado={tecnicoSeleccionado} onClose={() => setModalDia(null)} />
    </div>
  );
};
