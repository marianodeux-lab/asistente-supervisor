import { ReportSyncService } from '../../services/reportSyncService';
import { filterAnalisisRowsToSupervised } from '../sla/slaRowHelpers';
import type { AnalisisRow } from '../../types';

/**
 * Puente HAL IA <-> reportes cargados en la app.
 * Lee en cada consulta los datasets vivos (IndexedDB / Supabase) y arma un digest
 * compacto para inyectarlo en el system prompt, de modo que HAL siempre vea lo último cargado.
 */

const DAY_MS = 86_400_000;
const MAX_DETAIL_ROWS = 250;

const DATASETS: { id: string; label: string }[] = [
  { id: 'agenda_activa', label: 'Agenda diaria / Pendientes' },
  { id: 'analisis_suspendidos_activo', label: 'Reporte Suspendidos (Patagonia + Suroeste)' },
  { id: 'analisis_telca_activo', label: 'Atenciones TELCA (remotas)' },
  { id: 'analisis_sla_activo', label: 'Cierres con SLA (TS/TR)' },
  { id: 'sla_oficial_activo', label: 'SLA oficial TS/TR' },
  { id: 'sla_causalidades_activo', label: 'Causalidades SLA' },
  { id: 'reincidencias_activo', label: 'Reincidencias / Crónicos' },
  { id: 'stock_repuestos_activo', label: 'Auditoría stock repuestos' },
  { id: 'stock_fijo_activo', label: 'Stock Fijo asignado' },
  { id: 'stock_regional_activo', label: 'Stock Regional MDP' },
  { id: 'solicitudes_stock_activo', label: 'Solicitudes de stock' },
  { id: 'buzon_movimientos_activo', label: 'Buzón de movimientos' },
  { id: 'mp_pendientes_activo', label: 'MP pendientes' },
  { id: 'base_instalada_activo', label: 'Base instalada' },
  { id: 'zonas_tecnicos_activo', label: 'Zonas Técnicos' },
];

function parseDate(raw: unknown): number | null {
  const m = String(raw ?? '').match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime();
  const iso = Date.parse(String(raw ?? ''));
  return Number.isNaN(iso) ? null : iso;
}

function fmt(ts: number): string {
  const d = new Date(ts);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
}

const techOf = (r: AnalisisRow): string =>
  String(r['TECNICO ASISTIO'] || r['TECNICO ZONA'] || r['Tecnico Asig'] || r['Tecnico Zona'] || 'Sin asignar').trim();
const atmOf = (r: AnalisisRow): string => String(r.ATM || r['ATM ID'] || '').trim();
const dateOf = (r: AnalisisRow): number | null => parseDate((r as any)['FECHA FIN'] ?? r['MARCA FIN']);
const cierreOf = (r: AnalisisRow): string => String((r as any)['CODIGO CIERRE'] || 'S/D').trim();

function buildAnalisisSection(title: string, rowsRaw: AnalisisRow[], mode: 'FIELD_OR_SLA' | 'TELCA'): string {
  const rows = filterAnalisisRowsToSupervised(rowsRaw, mode);
  if (!rows.length) return `### ${title}\nSin filas de técnicos supervisados.`;

  const dated = rows.map((r) => ({ r, ts: dateOf(r) }));
  const maxTs = Math.max(...dated.map((d) => d.ts ?? 0));
  const minTs = Math.min(...dated.filter((d) => d.ts).map((d) => d.ts as number));
  const from30 = maxTs - 30 * DAY_MS;

  const byTech = new Map<string, { total: number; d30: number; cierres: Record<string, number>; atm30: Record<string, number> }>();
  for (const { r, ts } of dated) {
    const t = techOf(r);
    const e = byTech.get(t) || { total: 0, d30: 0, cierres: {}, atm30: {} };
    e.total++;
    const c = cierreOf(r);
    e.cierres[c] = (e.cierres[c] || 0) + 1;
    if (ts && ts >= from30) {
      e.d30++;
      const a = atmOf(r);
      if (a) e.atm30[a] = (e.atm30[a] || 0) + 1;
    }
    byTech.set(t, e);
  }

  const lines = [...byTech.entries()]
    .sort((a, b) => b[1].d30 - a[1].d30)
    .map(([t, e]) => {
      const reinc = Object.entries(e.atm30).filter(([, n]) => n >= 2);
      const top = Object.entries(e.cierres).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k}:${n}`).join(' ');
      return `| ${t} | ${e.total} | ${e.d30} | ${reinc.length} (${reinc.slice(0, 4).map(([a, n]) => `${a}x${n}`).join(', ')}) | ${top} |`;
    });

  const detail = dated
    .filter((d) => d.ts && d.ts >= from30)
    .sort((a, b) => (b.ts as number) - (a.ts as number))
    .slice(0, MAX_DETAIL_ROWS)
    .map(({ r, ts }) => `${r.PEDIDO ?? r.Pedido ?? ''}|${atmOf(r)}|${fmt(ts as number)}|${cierreOf(r)}|${techOf(r)}|${String(r.CLIENTE || r.Cliente || '').slice(0, 24)}`);

  return `### ${title}
Filas (solo técnicos a cargo): ${rows.length}. Período: ${fmt(minTs)} a ${fmt(maxTs)}. Ventana "30d" = últimos 30 días hasta ${fmt(maxTs)}.
| Técnico | Total | Últ.30d | ATM reincidentes 30d (≥2 visitas) | Top cierres |
|---|---|---|---|---|
${lines.join('\n')}
Detalle últimos 30d (PEDIDO|ATM|FECHA FIN|CIERRE|TÉCNICO|CLIENTE), hasta ${MAX_DETAIL_ROWS} filas:
${detail.join('\n')}`;
}

export async function buildLiveReportsDigest(): Promise<string> {
  const results = await Promise.all(
    DATASETS.map(async (d) => {
      try {
        const res = await ReportSyncService.fetchActiveDataset<any>(d.id);
        return { ...d, data: res.data };
      } catch {
        return { ...d, data: null };
      }
    })
  );

  const inventory = results.map((r) =>
    r.data
      ? `- ${r.label} [${r.id}]: ${r.data.total_registros} registros | archivo: ${(r.data.archivos_origen || []).join(' + ') || 'n/d'} | actualizado: ${r.data.updated_at} por ${r.data.updated_by}`
      : `- ${r.label} [${r.id}]: NO CARGADO`
  );

  const sections: string[] = [];
  const get = (id: string) => results.find((r) => r.id === id)?.data?.payload;

  const susp = get('analisis_suspendidos_activo');
  if (Array.isArray(susp)) sections.push(buildAnalisisSection('REPORTE SUSPENDIDOS (visitas de campo, por técnico)', susp, 'FIELD_OR_SLA'));
  const telca = get('analisis_telca_activo');
  if (Array.isArray(telca)) sections.push(buildAnalisisSection('ATENCIONES TELCA (remotas)', telca, 'TELCA'));

  const oficial = get('sla_oficial_activo');
  if (oficial) sections.push(`### SLA OFICIAL (resumen)\n${JSON.stringify(oficial).slice(0, 1500)}`);
  const causal = get('sla_causalidades_activo');
  if (causal?.resumen) sections.push(`### CAUSALIDADES SLA (resumen)\n${JSON.stringify(causal.resumen).slice(0, 1500)}`);

  return `REPORTES ACTUALES CARGADOS EN LA APP (leídos en vivo al momento de esta consulta; son la fuente de verdad, ya NO digas que no tienes acceso a ellos):
${inventory.join('\n')}

${sections.join('\n\n')}`;
}
