import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer, ComposedChart, BarChart, Bar, LineChart, Line,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import { useThemeState, ThemeContext, useTheme } from './hooks/useTheme';
import { chartColors } from './theme';

const WS = [
  { id: 'SA', name: 'ASSEMBLY LINE' },
  { id: 'FG', name: 'FINAL INSPECTION' },
];

const num = (v) => Number(v) || 0;
const int = (v) => num(v).toLocaleString('en-US');
const pct = (v) => `${num(v).toFixed(1)}%`;
const pctOrNull = (v) => (v == null ? '—' : pct(v));

const KPI_ROWS = [
  { key: 'achievement', label: 'Achievement', fmt: 'pct', target: { min: 100 } },
  { key: 'planAdherence', label: 'Plan adherence', fmt: 'pct', target: { min: 100 } },
  { key: 'oee', label: 'OEE', fmt: 'pct', target: { min: 85 } },
  { key: 'availability', label: 'Availability (OTR)', fmt: 'pct', target: { min: 85 } },
  { key: 'performance', label: 'Performance (PER)', fmt: 'pct', target: { min: 90 } },
  { key: 'quality', label: 'Quality (QR)', fmt: 'pct', target: { min: 99 } },
  { key: 'fpy', label: 'FPY (good/actual)', fmt: 'pct', target: { min: 98.5 } },
  { key: 'ngRate', label: 'NG rate', fmt: 'pct', target: { max: 3 } },
  { key: 'downtimeRate', label: 'Unplanned DT rate', fmt: 'pct', target: { max: 10 } },
  { key: 'unplannedDtMin', label: 'Unplanned DT', fmt: 'min' },
  { key: 'mttrMin', label: 'MTTR (unplanned)', fmt: 'min' },
  { key: 'mtbfMin', label: 'MTBF (unplanned)', fmt: 'min' },
  { key: 'avgHourlyOutput', label: 'Avg hourly output', fmt: 'num' },
  { key: 'peakHourlyOutput', label: 'Peak hourly output', fmt: 'peak' },
  { key: 'woTotal', label: 'Work orders', fmt: 'num' },
  { key: 'woCompletion', label: 'WO completion', fmt: 'pct', target: { min: 100 } },
];

function kpiStatus(metric, value) {
  if (value == null || !metric.target) return 'muted';
  const t = metric.target;
  if (t.min !== undefined) {
    if (value >= t.min) return 'ok';
    if (value >= t.min * 0.9) return 'warn';
    return 'bad';
  }
  if (value <= t.max) return 'ok';
  if (value <= t.max * 1.25) return 'warn';
  return 'bad';
}

const STATUS_TONE = {
  ok: 'text-green-400',
  warn: 'text-yellow-400',
  bad: 'text-red-400',
  muted: 'text-gray-400',
};

function formatKpiValue(metric, value) {
  if (value == null) return '—';
  if (metric.fmt === 'peak') return `${int(value.output)} pcs @ ${value.hour}`;
  if (metric.fmt === 'pct') return pct(value);
  if (metric.fmt === 'min') return `${int(value)} min`;
  return int(value);
}

function targetText(metric) {
  if (!metric.target) return '—';
  const t = metric.target;
  if (metric.fmt === 'pct') return t.min !== undefined ? `≥ ${t.min}%` : `≤ ${t.max}%`;
  if (metric.fmt === 'min') return t.min !== undefined ? `≥ ${t.min} min` : `≤ ${t.max} min`;
  return t.min !== undefined ? `≥ ${t.min}` : `≤ ${t.max}`;
}

function localDate(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDays(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00`);
  d.setDate(d.getDate() + days);
  return localDate(d);
}

function addMonths(dateStr, months) {
  const d = new Date(`${dateStr}T00:00:00`);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return localDate(d);
}

async function fetchJson(url) {
  const res = await fetch(url);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
  return body;
}

function StatusPill({ status, state }) {
  const label = status === 'final' ? 'Final' : status === 'no_data' ? 'No data' : status === 'draft' ? 'Draft' : state === 'future' ? 'Future' : 'Missing';
  const tone = status === 'final'
    ? 'bg-accent-green/15 text-green-400'
    : status === 'draft'
      ? 'bg-accent-yellow/15 text-yellow-400'
      : status === 'no_data'
        ? 'bg-accent-red/15 text-red-400'
        : 'bg-white/5 text-gray-400';
  return <span className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold ${tone}`}>{label}</span>;
}

function Kpi({ label, value, hint, tone = 'text-white' }) {
  return (
    <div className="rounded-lg bg-white/5 border border-white/10 px-2 py-1.5 min-w-0">
      <div className="text-[10px] text-gray-400 truncate" title={label}>{label}</div>
      <div className="flex items-baseline gap-1.5 min-w-0">
        <span className={`text-sm font-black leading-tight whitespace-nowrap shrink-0 ${tone}`}>{value}</span>
        {hint && <span className="text-[9px] text-gray-400 truncate" title={hint}>{hint}</span>}
      </div>
    </div>
  );
}

// Compare antar shift: ringkasan per shift per workstation (dari total shift,
// bukan rata-rata persen) + delta shift terakhir vs sebelumnya, plus baris
// per hari per shift untuk melihat variasi hariannya.
function ShiftCompareCard({ report }) {
  const byWsShift = report?.byWsShift || {};
  const hasMulti = WS.some((spec) => (byWsShift[spec.id] || []).length > 1);
  const rows = (report?.allRows || []).filter((r) => r.status !== 'no_data');
  if (!hasMulti && rows.length === 0) return null;
  const tone = (v) => (v >= 85 ? 'text-green-400' : v >= 70 ? 'text-yellow-400' : 'text-red-400');
  return (
    <div className="card p-2 mb-2">
      <div className="flex items-center gap-2 mb-1">
        <h2 className="text-sm font-bold">Shift comparison</h2>
        <span className="text-[10px] text-gray-400">OEE/A/P/Q computed from shift totals · A = (net − unplanned DT) / net</span>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
        {WS.map((spec) => {
          const list = byWsShift[spec.id] || [];
          const last = list[list.length - 1];
          const prev = list[list.length - 2];
          return (
            <div key={spec.id} className="rounded-lg border border-white/10 overflow-hidden">
              <div className="flex items-center gap-2 px-2 py-1 bg-white/5">
                <span className="text-[11px] font-bold">{spec.name}</span>
                {last && prev && (
                  <span className={`ml-auto text-[10px] font-bold ${tone(num(last.oee))}`}>
                    {last.shiftName || `Shift ${last.shiftId}`} vs {prev.shiftName || `Shift ${prev.shiftId}`}: ΔOEE {num(last.oee) - num(prev.oee) >= 0 ? '+' : ''}{(num(last.oee) - num(prev.oee)).toFixed(1)}
                  </span>
                )}
              </div>
              <table className="w-full text-[11px] border-collapse">
                <thead>
                  <tr className="text-gray-400 text-left">
                    <th className="py-0.5 px-2 font-medium">Shift</th>
                    <th className="py-0.5 pr-2 font-medium text-right">Days</th>
                    <th className="py-0.5 pr-2 font-medium text-right">Actual / Target</th>
                    <th className="py-0.5 pr-2 font-medium text-right">Achv</th>
                    <th className="py-0.5 pr-2 font-medium text-right">OEE</th>
                    <th className="py-0.5 pr-2 font-medium text-right">A / P / Q</th>
                    <th className="py-0.5 pr-2 font-medium text-right">Unpl. DT</th>
                  </tr>
                </thead>
                <tbody>
                  {list.length === 0 && (
                    <tr><td colSpan={7} className="py-2 text-center text-gray-400">No shift data in this period.</td></tr>
                  )}
                  {list.map((s) => (
                    <tr key={s.shiftId} className="border-t border-white/5">
                      <td className="py-0.5 px-2 font-semibold whitespace-nowrap">{s.shiftName || `Shift ${s.shiftId}`}</td>
                      <td className="py-0.5 pr-2 text-right text-gray-400">{s.daysFinal}</td>
                      <td className="py-0.5 pr-2 text-right">{int(s.actual)} / {int(s.target)}</td>
                      <td className="py-0.5 pr-2 text-right">{pct(s.achievement)}</td>
                      <td className={`py-0.5 pr-2 text-right font-bold ${tone(s.oee)}`}>{pct(s.oee)}</td>
                      <td className="py-0.5 pr-2 text-right text-gray-300">{pct(s.availability)} / {pct(s.performance)} / {pct(s.quality)}</td>
                      <td className={`py-0.5 pr-2 text-right ${s.unplannedDtMin > 0 ? 'text-red-400' : ''}`}>{int(s.unplannedDtMin)}m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      {rows.length > 0 && (
        <details className="mt-1">
          <summary className="text-[10px] text-gray-400 cursor-pointer">Per day · per shift ({rows.length} row)</summary>
          <div className="overflow-x-auto mt-1">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="text-gray-400 text-left border-b border-white/10">
                  <th className="py-1 pr-2">Date</th>
                  <th className="py-1 pr-2">Shift</th>
                  <th className="py-1 pr-2">WS</th>
                  <th className="py-1 pr-2">Status</th>
                  <th className="py-1 pr-2 text-right">Actual / Target</th>
                  <th className="py-1 pr-2 text-right">OEE</th>
                  <th className="py-1 pr-2 text-right">A / P / Q</th>
                  <th className="py-1 pr-2 text-right">Unpl. DT</th>
                </tr>
              </thead>
              <tbody>
                {[...rows].sort((a, b) => (b.date + b.shiftId).localeCompare(a.date + a.shiftId)).map((r) => (
                  <tr key={`${r.date}-${r.shiftId}-${r.workstationId}`} className="border-b border-white/5">
                    <td className="py-1 pr-2 font-mono">{r.date}</td>
                    <td className="py-1 pr-2 font-semibold whitespace-nowrap">{r.shiftName || `Shift ${r.shiftId}`}</td>
                    <td className="py-1 pr-2">{r.workstationName || r.workstationId}</td>
                    <td className="py-1 pr-2">
                      <StatusPill status={r.status} state="recorded" />
                      {r.partial && <span className="ml-1 text-[9px] font-bold text-amber-400" title="Capture stopped before shift end">⚠ partial</span>}
                    </td>
                    <td className="py-1 pr-2 text-right">{int(r.actualQty)} / {int(r.targetQty)}</td>
                    <td className={`py-1 pr-2 text-right font-bold ${tone(r.oee)}`}>{pct(r.oee)}</td>
                    <td className="py-1 pr-2 text-right text-gray-300">{pct(r.availability)} / {pct(r.performance)} / {pct(r.quality)}</td>
                    <td className="py-1 pr-2 text-right">{int(r.unplannedDtMin)}m</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}

function SummaryBlock({ title, summary, accent }) {
  return (
    <div className="card p-2">
      <div className="flex items-center gap-2 mb-2">
        <span className={`w-2 h-5 rounded-full ${accent}`} />
        <h2 className="text-sm font-bold">{title}</h2>
        <span className="ml-auto text-[10px] text-gray-400">{summary.daysFinal} day(s) final</span>
      </div>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Kpi label="Actual / target" value={`${int(summary.actual)} / ${int(summary.target)}`} hint={`Achievement ${pct(summary.achievement)}`} />
        <Kpi label="OEE" value={pct(summary.oee)} hint="World class ≥ 85%" tone={summary.oee >= 85 ? 'text-green-400' : 'text-yellow-400'} />
        <Kpi label="OTR / PER / QR" value={`${pct(summary.availability)} / ${pct(summary.performance)} / ${pct(summary.quality)}`} hint="Availability / performance / quality" />
        <Kpi label="Good / NG" value={`${int(summary.good)} / ${int(summary.ng)}`} hint={`Downtime ${int(summary.plannedDtMin + summary.unplannedDtMin)} min`} tone={summary.ng > 0 ? 'text-white' : 'text-green-400'} />
      </div>
    </div>
  );
}

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'hourly', label: 'Hourly' },
  { id: 'kpi', label: 'KPI' },
  { id: 'downtime', label: 'Downtime & NG' },
  { id: 'wo', label: 'Work Orders' },
];

const tooltipStyle = (cc) => ({
  background: cc.tooltipBg,
  border: `1px solid ${cc.tooltipBorder}`,
  color: cc.tooltipText,
  fontSize: 11,
});

function KpiTable({ title, kpi, accent }) {
  return (
    <div className="card p-2">
      <div className="flex items-center gap-2 mb-2">
        <span className={`w-2 h-5 rounded-full ${accent}`} />
        <h3 className="text-sm font-bold">{title}</h3>
        <span className="ml-auto text-[10px] text-gray-400">{kpi?.rows || 0} final row(s) · {int(kpi?.scheduledMin || 0)} min scheduled</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-[11px] border-collapse">
          <thead>
            <tr className="text-gray-400 text-left border-b border-white/10">
              <th className="py-1.5 pr-2">Metric</th>
              <th className="py-1.5 pr-2 text-right">Value</th>
              <th className="py-1.5 pr-2 text-right">Target</th>
              <th className="py-1.5 pr-2 text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {KPI_ROWS.map((metric) => {
              const value = kpi?.[metric.key];
              const status = kpiStatus(metric, value);
              return (
                <tr key={metric.key} className="border-b border-white/5">
                  <td className="py-1.5 pr-2">{metric.label}</td>
                  <td className={`py-1.5 pr-2 text-right font-bold ${STATUS_TONE[status]}`}>{formatKpiValue(metric, value)}</td>
                  <td className="py-1.5 pr-2 text-right text-gray-400">{targetText(metric)}</td>
                  <td className={`py-1.5 pr-2 text-right text-[10px] font-bold ${STATUS_TONE[status]}`}>
                    {status === 'ok' ? 'On target' : status === 'warn' ? 'Near' : status === 'bad' ? 'Below' : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function HourlyTab({ report, cc }) {
  const [ws, setWs] = React.useState('SA');
  const [metric, setMetric] = React.useState('output');
  const matrix = report?.hourlyMatrix?.[ws];
  const hours = matrix?.hours || [];
  const dates = matrix?.dates || [];
  const key = metric === 'output' ? 'output' : 'ng';
  const peak = React.useMemo(() => {
    let max = 0;
    for (const row of report?.hourlyMatrix?.[ws]?.hourTotals || []) max = Math.max(max, num(row[key]));
    return max;
  }, [report, ws, metric]);

  const avgData = React.useMemo(() => {
    const cur = report?.hourly?.[ws] || [];
    const prev = report?.previousPeriod?.hourly?.[ws] || [];
    const prevMap = new Map(prev.map((h) => [h.hour, h]));
    return cur.map((h) => {
      const p = prevMap.get(h.hour);
      return {
        hour: h.hour,
        avg: metric === 'output' ? h.avgOutput : h.avgNg,
        min: metric === 'output' ? h.minOutput : null,
        max: metric === 'output' ? h.maxOutput : null,
        avgPrev: p ? (metric === 'output' ? p.avgOutput : p.avgNg) : null,
      };
    });
  }, [report, ws, metric]);

  const metricTone = metric === 'output' ? cc.green : cc.red;
  const heatBg = (v) => {
    if (v == null) return undefined;
    const alpha = peak > 0 ? 0.06 + 0.5 * (num(v) / peak) : 0.1;
    const rgb = metric === 'output' ? '34,197,94' : '239,68,68';
    return { backgroundColor: `rgba(${rgb},${alpha.toFixed(3)})` };
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="flex rounded-lg overflow-hidden border border-white/10">
          {WS.map((spec) => (
            <button key={spec.id} onClick={() => setWs(spec.id)} className={`px-3 py-1.5 text-xs font-bold ${ws === spec.id ? 'bg-accent-cyan/20 text-cyan-400' : 'bg-tertiary text-gray-400'}`}>
              {spec.name}
            </button>
          ))}
        </div>
        <div className="flex rounded-lg overflow-hidden border border-white/10">
          <button onClick={() => setMetric('output')} className={`px-3 py-1.5 text-xs font-bold ${metric === 'output' ? 'bg-accent-green/20 text-green-400' : 'bg-tertiary text-gray-400'}`}>Output</button>
          <button onClick={() => setMetric('ng')} className={`px-3 py-1.5 text-xs font-bold ${metric === 'ng' ? 'bg-accent-red/20 text-red-400' : 'bg-tertiary text-gray-400'}`}>NG</button>
        </div>
        <span className="text-[10px] text-gray-400">“—” = no record on that hour (not zero)</span>
      </div>

      <div className="card p-2 mb-2">
        <h3 className="text-sm font-bold mb-2">Hourly {metric === 'output' ? 'output' : 'NG'} per date</h3>
        {dates.length ? (
          <div className="overflow-x-auto">
            <table className="text-[11px] border-collapse">
              <thead>
                <tr>
                  <th className="py-1.5 px-2 text-left text-gray-400 border-b border-white/10 sticky left-0 bg-primary z-10">Date</th>
                  {hours.map((hour) => (
                    <th key={hour} className="py-1.5 px-2 text-center text-gray-400 border-b border-white/10">{hour}</th>
                  ))}
                  <th className="py-1.5 px-2 text-center text-gray-400 border-b border-white/10">Total</th>
                </tr>
              </thead>
              <tbody>
                {dates.map((date) => {
                  const cells = matrix.cells[date] || {};
                  let total = 0;
                  for (const h of hours) total += num(cells[h]?.[key]);
                  return (
                    <tr key={date}>
                      <td className="py-1.5 px-2 font-mono text-left border-b border-white/5 sticky left-0 bg-primary">{date}</td>
                      {hours.map((hour) => {
                        const v = cells[hour] ? num(cells[hour][key]) : null;
                        return (
                          <td key={hour} className="py-1.5 px-2 text-center border-b border-white/5 font-semibold" style={heatBg(v)}>
                            {v == null ? <span className="text-gray-400">—</span> : int(v)}
                          </td>
                        );
                      })}
                      <td className="py-1.5 px-2 text-center border-b border-white/5 font-black">{int(total)}</td>
                    </tr>
                  );
                })}
                <tr className="font-bold">
                  <td className="py-1.5 px-2 text-left sticky left-0 bg-primary">Hour totals</td>
                  {(matrix.hourTotals || []).map((t) => (
                    <td key={t.hour} className="py-1.5 px-2 text-center">{int(t[key])}</td>
                  ))}
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
        ) : <div className="text-xs text-gray-400 py-3 text-center">No finalized hourly data for this workstation in this period.</div>}
      </div>

      <div className="card p-2 mb-2">
        <h3 className="text-sm font-bold mb-1">Hourly trend & average — {WS.find((w) => w.id === ws)?.name}</h3>
        <p className="text-[10px] text-gray-400 mb-2">Average, min–max envelope and previous period average for {metric === 'output' ? 'output' : 'NG'}.</p>
        {avgData.length ? (
          <ResponsiveContainer width="100%" height={220}>
            <ComposedChart data={avgData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={cc.grid} vertical={false} />
              <XAxis dataKey="hour" tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} width={46} />
              <Tooltip contentStyle={tooltipStyle(cc)} labelStyle={{ color: cc.tooltipText }} itemStyle={{ color: cc.tooltipText }} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              {metric === 'output' && <Bar dataKey="min" name="Min" fill={cc.blue} opacity={0.25} maxBarSize={18} />}
              {metric === 'output' && <Bar dataKey="avg" name="Average" fill={metricTone} maxBarSize={26} />}
              {metric === 'output' && <Bar dataKey="max" name="Max" fill={cc.cyan} opacity={0.35} maxBarSize={18} />}
              {metric === 'ng' && <Bar dataKey="avg" name="Average NG" fill={metricTone} maxBarSize={26} />}
              <Line type="monotone" dataKey="avgPrev" name="Previous period avg" stroke={cc.purple} strokeWidth={2} dot={{ r: 2 }} connectNulls />
            </ComposedChart>
          </ResponsiveContainer>
        ) : <div className="text-xs text-gray-400 py-3 text-center">No hourly average data.</div>}
      </div>
    </div>
  );
}

function KpiTab({ report, chartData, cc }) {
  const trendKpi = chartData.map((d) => ({
    label: d.label,
    achievement: d.achievement,
    oee: d.oee,
    fpy: d.fpy,
    ngRate: d.ngRate,
  }));
  return (
    <div>
      <p className="text-[10px] text-gray-400 mb-3">
        OEE = OTR × PER × QR computed from shift totals · OTR = (net − unplanned DT) / net · PER = min(100, actual / target) · QR = good / actual · FPY = good / actual · MTTR/MTBF from unplanned DT events.
      </p>
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 mb-2">
        <KpiTable title="ASSEMBLY LINE" kpi={report.kpi?.SA} accent="bg-accent-green" />
        <KpiTable title="FINAL INSPECTION" kpi={report.kpi?.FG} accent="bg-accent-cyan" />
        <KpiTable title="COMBINED" kpi={report.kpi?.combined} accent="bg-accent-blue" />
      </div>
      {trendKpi.length > 0 && (
        <div className="card p-2">
          <h3 className="text-sm font-bold mb-1">KPI trend per day (combined)</h3>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={trendKpi} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={cc.grid} vertical={false} />
              <XAxis dataKey="label" tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} width={46} />
              <Tooltip contentStyle={tooltipStyle(cc)} labelStyle={{ color: cc.tooltipText }} itemStyle={{ color: cc.tooltipText }} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Line type="monotone" dataKey="achievement" name="Achievement %" stroke={cc.green} strokeWidth={2} dot={{ r: 2 }} />
              <Line type="monotone" dataKey="oee" name="OEE %" stroke={cc.blue} strokeWidth={2} dot={{ r: 2 }} />
              <Line type="monotone" dataKey="fpy" name="FPY %" stroke={cc.cyan} strokeWidth={2} dot={{ r: 2 }} />
              <Line type="monotone" dataKey="ngRate" name="NG rate %" stroke={cc.red} strokeWidth={2} dot={{ r: 2 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function DowntimeNgTab({ report, cc }) {
  const dtTop = (report.downtimeByCategory || []).slice(0, 8);
  const ngTop = (report.ngByCategory || []).slice(0, 8);
  const dtEvents = report.downtimeRows || [];
  const ngRows = report.ngRows || [];
  return (
    <div>
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 mb-2">
        <div className="card p-2">
          <h3 className="text-sm font-bold mb-1">Downtime pareto by category</h3>
          <p className="text-[10px] text-gray-400 mb-2">Stacked planned vs unplanned minutes · total {int(dtEvents.reduce((s, d) => s + num(d.durationMin), 0))} min</p>
          {dtTop.length ? (
            <ResponsiveContainer width="100%" height={210}>
              <ComposedChart data={dtTop} margin={{ top: 8, right: 8, bottom: 40, left: 0 }} layout="vertical">
                <CartesianGrid stroke={cc.grid} horizontal={false} />
                <XAxis type="number" tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category" width={150} tick={{ fill: cc.tick, fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle(cc)} itemStyle={{ color: cc.tooltipText }} />
                <Legend wrapperStyle={{ fontSize: 10 }} />
                <Bar dataKey="plannedMin" stackId="dt" name="Planned min" fill={cc.blue} />
                <Bar dataKey="unplannedMin" stackId="dt" name="Unplanned min" fill={cc.red} />
              </ComposedChart>
            </ResponsiveContainer>
          ) : <div className="text-xs text-gray-400 py-4 text-center">No downtime recorded.</div>}
        </div>
        <div className="card p-2">
          <h3 className="text-sm font-bold mb-1">NG pareto by category</h3>
          <p className="text-[10px] text-gray-400 mb-2">Total NG {int(report.summary.ng)} pcs in this period</p>
          {ngTop.length ? (
            <ResponsiveContainer width="100%" height={210}>
              <ComposedChart data={ngTop} margin={{ top: 8, right: 8, bottom: 40, left: 0 }} layout="vertical">
                <CartesianGrid stroke={cc.grid} horizontal={false} />
                <XAxis type="number" tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="category" width={150} tick={{ fill: cc.tick, fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={tooltipStyle(cc)} itemStyle={{ color: cc.tooltipText }} />
                <Bar dataKey="qty" name="Qty" fill={cc.red} />
              </ComposedChart>
            </ResponsiveContainer>
          ) : <div className="text-xs text-gray-400 py-4 text-center">No NG recorded.</div>}
        </div>
      </div>

      <div className="card p-2 mb-2">
        <h3 className="text-sm font-bold mb-2">Downtime events</h3>
        <p className="text-[10px] text-gray-400 mb-2">{dtEvents.length ? `Showing ${Math.min(dtEvents.length, 100)} of ${dtEvents.length} events` : 'No event recorded'}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="text-gray-400 text-left border-b border-white/10">
                <th className="py-1.5 pr-2">Date</th>
                <th className="py-1.5 pr-2">WS</th>
                <th className="py-1.5 pr-2">Category</th>
                <th className="py-1.5 pr-2">Kind</th>
                <th className="py-1.5 pr-2 text-right">Minutes</th>
                <th className="py-1.5 pr-2">Start</th>
                <th className="py-1.5 pr-2">End</th>
              </tr>
            </thead>
            <tbody>
              {dtEvents.slice(0, 100).map((d, i) => (
                <tr key={i} className="border-b border-white/5">
                  <td className="py-1.5 pr-2 font-mono">{d.date}</td>
                  <td className="py-1.5 pr-2">{d.workstationId}</td>
                  <td className="py-1.5 pr-2">{d.category}</td>
                  <td className={`py-1.5 pr-2 ${d.kind === 'unplanned' ? 'text-red-400' : 'text-blue-400'}`}>{d.kind}</td>
                  <td className="py-1.5 pr-2 text-right font-bold">{int(d.durationMin)}</td>
                  <td className="py-1.5 pr-2 text-gray-400">{d.startAt ? d.startAt.replace('T', ' ').slice(5, 16) : '—'}</td>
                  <td className="py-1.5 pr-2 text-gray-400">{d.endAt ? d.endAt.replace('T', ' ').slice(5, 16) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-2">
        <h3 className="text-sm font-bold mb-2">NG records</h3>
        <p className="text-[10px] text-gray-400 mb-2">{ngRows.length ? `Showing ${Math.min(ngRows.length, 100)} of ${ngRows.length} records` : 'No record'}</p>
        <div className="overflow-x-auto">
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr className="text-gray-400 text-left border-b border-white/10">
                <th className="py-1.5 pr-2">Date</th>
                <th className="py-1.5 pr-2">WS</th>
                <th className="py-1.5 pr-2">Category</th>
                <th className="py-1.5 pr-2 text-right">Qty</th>
                <th className="py-1.5 pr-2 text-right">Share</th>
              </tr>
            </thead>
            <tbody>
              {ngRows.slice(0, 100).map((n, i) => (
                <tr key={i} className="border-b border-white/5">
                  <td className="py-1.5 pr-2 font-mono">{n.date}</td>
                  <td className="py-1.5 pr-2">{n.workstationId}</td>
                  <td className="py-1.5 pr-2">{n.category}</td>
                  <td className="py-1.5 pr-2 text-right font-bold">{int(n.qty)}</td>
                  <td className="py-1.5 pr-2 text-right text-gray-400">{pctOrNull(n.qty)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function WorkOrdersTab({ report }) {
  const rows = report.workOrderRows || [];
  const draftRows = (report.draftWorkOrderRows || []).map((w) => ({ ...w, draft: true }));
  const allRows = [...rows, ...draftRows];
  const sorted = allRows.slice().sort((a, b) => (b.date + (b.shiftId || '') + (b.woNumber || '')).localeCompare(a.date + (a.shiftId || '') + (a.woNumber || '')));
  const summary = report.woSummary;
  return (
    <div>
      <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-3">
        <Kpi label="Distinct work orders" value={int(summary?.total || 0)} hint={`${int(summary?.completed || 0)} completed`} />
        <Kpi label="WO completion" value={pctOrNull(summary?.completion)} hint="Completed / total WOs" tone={(summary?.completion || 0) >= 100 ? 'text-green-400' : 'text-yellow-400'} />
        <Kpi label="WO rows captured" value={int(allRows.length)} hint={`${rows.length} final · ${draftRows.length} draft`} />
      </div>
      <div className="card p-2">
        {sorted.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-[11px] border-collapse">
              <thead>
                <tr className="text-gray-400 text-left border-b border-white/10">
                  <th className="py-1.5 pr-2">Date</th>
                  <th className="py-1.5 pr-2">WS</th>
                  <th className="py-1.5 pr-2">WO</th>
                  <th className="py-1.5 pr-2">Product / model</th>
                  <th className="py-1.5 pr-2">Status</th>
                  <th className="py-1.5 pr-2 text-right">Plan</th>
                  <th className="py-1.5 pr-2 text-right">Good</th>
                  <th className="py-1.5 pr-2 text-right">NG</th>
                  <th className="py-1.5 pr-2">Started</th>
                  <th className="py-1.5 pr-2">Ended</th>
                </tr>
              </thead>
              <tbody>
                {sorted.slice(0, 200).map((w, i) => (
                  <tr key={`${w.date}-${w.shiftId || ''}-${w.woNumber || i}-${w.draft ? 'd' : 'f'}`} className={`border-b border-white/5 ${w.draft ? 'bg-accent-yellow/5' : ''}`}>
                    <td className="py-1.5 pr-2 font-mono">{w.date}<span className="text-gray-400"> S{w.shiftId || '1'}</span></td>
                    <td className="py-1.5 pr-2">{w.workstationId}</td>
                    <td className="py-1.5 pr-2 font-semibold">{w.woNumber || '—'}</td>
                    <td className="py-1.5 pr-2 text-gray-400">{w.productName || w.productCode || '—'}{w.model ? ` · ${w.model}` : ''}</td>
                    <td className="py-1.5 pr-2">
                      {w.draft && <span className="mr-1 px-1 rounded bg-accent-yellow/15 text-yellow-400 font-bold" title="Shift is still a draft — numbers in progress">Draft</span>}
                      <span className={(w.status || '').toLowerCase() === 'completed' ? 'text-green-400' : ''}>{w.status || '—'}</span>
                    </td>
                    <td className="py-1.5 pr-2 text-right">{int(w.planQty)}</td>
                    <td className="py-1.5 pr-2 text-right">{int(w.goodQty)}</td>
                    <td className={`py-1.5 pr-2 text-right ${num(w.ngCount) > 0 ? 'text-red-400' : ''}`}>{int(w.ngCount)}</td>
                    <td className="py-1.5 pr-2 text-gray-400">{w.startedAt ? String(w.startedAt).replace('T', ' ').slice(0, 16) : '—'}</td>
                    <td className="py-1.5 pr-2 text-gray-400">{w.endedAt ? String(w.endedAt).replace('T', ' ').slice(0, 16) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <div className="text-xs text-gray-400 py-3 text-center">No work order captured in this period.</div>}
      </div>
    </div>
  );
}

function ReportsPageInner({ toggleTheme }) {
  const theme = useTheme();
  const cc = chartColors(theme);
  const [period, setPeriod] = React.useState('weekly');
  const [date, setDate] = React.useState(localDate());
  const [tab, setTab] = React.useState('overview');

  const coverage = useQuery({
    queryKey: ['reports-coverage'],
    queryFn: () => fetchJson('/api/reports/coverage'),
    staleTime: 60000,
  });

  const reportQuery = useQuery({
    queryKey: ['reports', period, date],
    queryFn: () => fetchJson(`/api/reports?period=${period}&date=${date}`),
    refetchInterval: 60000,
    staleTime: 30000,
  });

  const report = reportQuery.data;
  const error = reportQuery.error || coverage.error;
  const loading = reportQuery.isLoading;

  const chartData = React.useMemo(() => {
    if (!report) return [];
    return report.days
      .filter((d) => d.state !== 'future' && WS.some((w) => d.workstations[w.id]?.status === 'final'))
      .map((d) => {
        const rows = WS.map((w) => d.workstations[w.id]).filter((r) => r && r.status === 'final');
        const actual = rows.reduce((s, r) => s + num(r.actualQty), 0);
        const target = rows.reduce((s, r) => s + num(r.targetQty), 0);
        const good = rows.reduce((s, r) => s + num(r.goodQty), 0);
        const ng = rows.reduce((s, r) => s + num(r.ngQty), 0);
        const netMin = rows.reduce((s, r) => s + num(r.shiftNetMin), 0);
        const unplannedDt = rows.reduce((s, r) => s + num(r.unplannedDtMin), 0);
        const avail = netMin > 0
          ? Math.max(0, Math.min(100, ((netMin - unplannedDt) / netMin) * 100))
          : (rows.length ? rows.reduce((s, r) => s + num(r.availability), 0) / rows.length : null);
        const perf = target > 0
          ? Math.max(0, Math.min(100, (actual / target) * 100))
          : (rows.length ? rows.reduce((s, r) => s + num(r.performance), 0) / rows.length : null);
        const qual = actual > 0
          ? Math.max(0, Math.min(100, (good / actual) * 100))
          : (rows.length ? rows.reduce((s, r) => s + num(r.quality), 0) / rows.length : null);
        const oee = rows.length && avail != null && perf != null && qual != null
          ? Math.round(((avail * perf * qual) / 10000) * 10) / 10
          : null;
        return {
          date: d.date,
          label: d.date.slice(8) + '/' + d.date.slice(5, 7),
          actual,
          target,
          achievement: target ? Math.round((actual / target) * 1000) / 10 : null,
          oee,
          fpy: actual ? Math.round((good / actual) * 1000) / 10 : null,
          ngRate: actual ? Math.round((ng / actual) * 1000) / 10 : null,
          oeeSA: d.workstations.SA?.status === 'final' ? num(d.workstations.SA.oee) : null,
          oeeFG: d.workstations.FG?.status === 'final' ? num(d.workstations.FG.oee) : null,
        };
      });
  }, [report]);

  const download = (format) => {
    window.location.href = `/api/reports/download?period=${period}&date=${date}&format=${format}`;
  };

  const total = report?.summary;
  const canDownload = Boolean(report?.rows?.length);

  return (
    <div className="fixed inset-0 overflow-y-auto bg-primary text-white">
      <div className="max-w-[1500px] mx-auto px-3 py-3 pb-8">
        <header className="flex flex-wrap items-center gap-3 mb-2">
          <a href="/" className="flex items-center gap-2 shrink-0">
            <img src="/logo.png" alt="Logo" className="h-8 w-auto" />
          </a>
          <div className="min-w-0">
            <h1 className="text-xl font-black leading-tight">Daily Reports</h1>
            <p className="text-[11px] text-gray-400">Assembly Line & Final Inspection · finalized records</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <a href="/" className="text-xs px-3 py-1.5 rounded-lg bg-tertiary hover:bg-white/10">← Board</a>
            <button
              onClick={() => toggleTheme()}
              className="text-xs px-3 py-1.5 rounded-lg bg-tertiary hover:bg-white/10"
              title="Toggle theme"
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
          </div>
        </header>

        <section className="card p-2 mb-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg overflow-hidden border border-white/10">
              <button
                onClick={() => setPeriod('weekly')}
                className={`px-3 py-1.5 text-xs font-bold ${period === 'weekly' ? 'bg-accent-blue/20 text-blue-400' : 'bg-tertiary text-gray-400'}`}
              >
                Weekly
              </button>
              <button
                onClick={() => setPeriod('monthly')}
                className={`px-3 py-1.5 text-xs font-bold ${period === 'monthly' ? 'bg-accent-blue/20 text-blue-400' : 'bg-tertiary text-gray-400'}`}
              >
                Monthly
              </button>
            </div>
            <button onClick={() => setDate(period === 'weekly' ? addDays(date, -7) : addMonths(date, -1))} className="px-2.5 py-1.5 rounded-lg bg-tertiary text-xs hover:bg-white/10">←</button>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value || localDate())}
              className="px-2 py-1.5 rounded-lg bg-tertiary text-xs border border-white/10"
            />
            <button onClick={() => setDate(period === 'weekly' ? addDays(date, 7) : addMonths(date, 1))} className="px-2.5 py-1.5 rounded-lg bg-tertiary text-xs hover:bg-white/10">→</button>
            <button onClick={() => setDate(localDate())} className="px-2.5 py-1.5 rounded-lg bg-tertiary text-xs hover:bg-white/10">Today</button>
            <div className="ml-auto text-right">
              <div className="text-sm font-bold">{report?.period?.label || '—'}</div>
              <div className="text-[10px] text-gray-400">
                {report ? `${report.period.start} → ${report.period.end}` : ''}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 mt-3">
            <button
              onClick={() => download('xlsx')}
              disabled={!canDownload}
              className="px-3 py-2 rounded-lg bg-accent-green/20 text-green-400 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Download Excel (.xlsx)
            </button>
            <button
              onClick={() => download('pptx')}
              disabled={!canDownload}
              className="px-3 py-2 rounded-lg bg-accent-red/20 text-red-400 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Download PowerPoint (.pptx)
            </button>
            <span className="text-[10px] text-gray-400">
              {report ? `${report.rows.length} finalized record(s) · drafts excluded from downloads` : ''}
            </span>
            {coverage.data?.lastFinalDate && (
              <span className="ml-auto text-[10px] text-gray-400">Last finalized: {coverage.data.lastFinalDate}</span>
            )}
          </div>
        </section>

        <nav className="flex flex-wrap gap-2 mb-2">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${tab === id ? 'bg-accent-blue/25 text-blue-300' : 'bg-tertiary text-gray-400 hover:bg-white/10'}`}
            >
              {label}
            </button>
          ))}
        </nav>

        {loading && (
          <div className="card p-8 text-center text-gray-400 text-sm">Loading report…</div>
        )}

        {!loading && error && (
          <div className="card p-6 text-center">
            <p className="text-red-400 text-sm font-bold mb-1">Failed to load report</p>
            <p className="text-xs text-gray-400">{error.message}</p>
          </div>
        )}

        {!loading && !error && report && (
          <>
            {tab === 'overview' && (
              <>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-2">
                  <SummaryBlock title="ASSEMBLY LINE" summary={report.byWs.SA} accent="bg-accent-green" />
                  <SummaryBlock title="FINAL INSPECTION" summary={report.byWs.FG} accent="bg-accent-cyan" />
                </div>

                <ShiftCompareCard report={report} />

                <div className="card p-2 mb-2">
                  <div className="flex items-center gap-2 mb-2">
                    <h2 className="text-sm font-bold">Combined performance</h2>
                    <span className="text-[10px] text-gray-400">{report.summary.daysFinal} final day(s)</span>
                    <span className="ml-auto text-[10px] text-gray-400">
                      No data {report.summary.daysNoData} · Missing {report.summary.daysMissing}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-2 mb-3">
                    <Kpi label="Actual" value={int(total.actual)} hint={`Target ${int(total.target)}`} />
                    <Kpi label="Achievement" value={pct(total.achievement)} tone={total.achievement >= 100 ? 'text-green-400' : 'text-yellow-400'} />
                    <Kpi label="OEE" value={pct(total.oee)} tone={total.oee >= 85 ? 'text-green-400' : 'text-yellow-400'} />
                    <Kpi label="Good / NG" value={`${int(total.good)} / ${int(total.ng)}`} hint={`NG rate ${total.actual ? pct((total.ng / total.actual) * 100) : '0.0%'}`} />
                    <Kpi label="Downtime" value={`${int(total.plannedDtMin + total.unplannedDtMin)} min`} hint={`Planned ${int(total.plannedDtMin)} · Unplanned ${int(total.unplannedDtMin)}`} />
                  </div>
                  {chartData.length ? (
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      <div>
                        <div className="text-[11px] text-gray-400 mb-1">Actual vs target per day (pcs)</div>
                        <ResponsiveContainer width="100%" height={200}>
                          <ComposedChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                            <CartesianGrid stroke={cc.grid} vertical={false} />
                            <XAxis dataKey="label" tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} width={46} />
                            <Tooltip contentStyle={tooltipStyle(cc)} labelStyle={{ color: cc.tooltipText }} itemStyle={{ color: cc.tooltipText }} />
                            <Legend wrapperStyle={{ fontSize: 10 }} />
                            <Bar dataKey="actual" name="Actual" fill={cc.green} radius={[2, 2, 0, 0]} maxBarSize={22} />
                            <Bar dataKey="target" name="Target" fill="#94a3b8" radius={[2, 2, 0, 0]} maxBarSize={22} />
                          </ComposedChart>
                        </ResponsiveContainer>
                      </div>
                      <div>
                        <div className="text-[11px] text-gray-400 mb-1">OEE trend per workstation</div>
                        <ResponsiveContainer width="100%" height={200}>
                          <LineChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                            <CartesianGrid stroke={cc.grid} vertical={false} />
                            <XAxis dataKey="label" tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} />
                            <YAxis domain={[0, 100]} tick={{ fill: cc.tick, fontSize: 10 }} axisLine={false} tickLine={false} width={36} />
                            <Tooltip contentStyle={tooltipStyle(cc)} labelStyle={{ color: cc.tooltipText }} itemStyle={{ color: cc.tooltipText }} />
                            <Legend wrapperStyle={{ fontSize: 10 }} />
                            <Line type="monotone" dataKey="oeeSA" name="ASSEMBLY LINE" stroke={cc.green} strokeWidth={2} dot={{ r: 2 }} connectNulls />
                            <Line type="monotone" dataKey="oeeFG" name="FINAL INSPECTION" stroke={cc.cyan} strokeWidth={2} dot={{ r: 2 }} connectNulls />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                  ) : (
                    <div className="text-xs text-gray-400 py-3 text-center">No finalized data in this period.</div>
                  )}
                </div>

                <div className="card p-2">
                  <div className="flex items-center gap-2 mb-2">
                    <h2 className="text-sm font-bold">Daily records</h2>
                    <span className="text-[10px] text-gray-400">Draft rows are shown but excluded from totals/downloads.</span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr className="text-gray-400 text-left border-b border-white/10">
                          <th className="py-1.5 pr-2">Date</th>
                          <th className="py-1.5 pr-2">Workstation</th>
                          <th className="py-1.5 pr-2">Status</th>
                          <th className="py-1.5 pr-2">WO / Model</th>
                          <th className="py-1.5 pr-2 text-right">Actual</th>
                          <th className="py-1.5 pr-2 text-right">Target</th>
                          <th className="py-1.5 pr-2 text-right">Achv</th>
                          <th className="py-1.5 pr-2 text-right">Good</th>
                          <th className="py-1.5 pr-2 text-right">NG</th>
                          <th className="py-1.5 pr-2 text-right">OEE</th>
                          <th className="py-1.5 pr-2 text-right">OTR / PER / QR</th>
                          <th className="py-1.5 pr-2 text-right">DT plan/unplan</th>
                          <th className="py-1.5 pr-2">Captured</th>
                        </tr>
                      </thead>
                      <tbody>
                        {report.days.flatMap((day) => WS.map((spec) => {
                          const row = day.workstations[spec.id];
                          if (day.state === 'future') return null;
                          return (
                            <tr key={`${day.date}-${spec.id}`} className={`border-b border-white/5 ${row?.status === 'draft' ? 'bg-accent-yellow/5' : ''}`}>
                              <td className="py-1.5 pr-2 font-mono">{day.date}</td>
                              <td className="py-1.5 pr-2 font-semibold">{spec.name}</td>
                              <td className="py-1.5 pr-2">
                                <StatusPill status={row?.status} state={day.state} />
                                {row?.partial && <span className="ml-1 text-[9px] font-bold text-amber-400" title="Capture stopped before shift end — shift numbers do not represent the full shift">⚠ partial</span>}
                              </td>
                              <td className="py-1.5 pr-2 text-gray-400">{row ? `${row.workOrderNo || '—'} · ${row.model || '—'}` : '—'}</td>
                              <td className="py-1.5 pr-2 text-right">{row ? int(row.actualQty) : '—'}</td>
                              <td className="py-1.5 pr-2 text-right">{row ? int(row.targetQty) : '—'}</td>
                              <td className="py-1.5 pr-2 text-right">{row && row.targetQty ? pct((row.actualQty / row.targetQty) * 100) : '—'}</td>
                              <td className="py-1.5 pr-2 text-right">{row ? int(row.goodQty) : '—'}</td>
                              <td className={`py-1.5 pr-2 text-right ${row?.ngQty > 0 ? 'text-red-400' : ''}`}>{row ? int(row.ngQty) : '—'}</td>
                              <td className="py-1.5 pr-2 text-right">{row ? pct(row.oee) : '—'}</td>
                              <td className="py-1.5 pr-2 text-right">{row ? `${pct(row.availability)} / ${pct(row.performance)} / ${pct(row.quality)}` : '—'}</td>
                              <td className="py-1.5 pr-2 text-right">{row ? `${int(row.plannedDtMin)} / ${int(row.unplannedDtMin)}` : '—'}</td>
                              <td className="py-1.5 pr-2 text-gray-400">{row?.capturedAt ? new Date(row.capturedAt).toLocaleString('en-GB') : '—'}</td>
                            </tr>
                          );
                        }))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}

            {tab === 'hourly' && <HourlyTab report={report} cc={cc} />}

            {tab === 'kpi' && <KpiTab report={report} chartData={chartData} cc={cc} />}

            {tab === 'downtime' && <DowntimeNgTab report={report} cc={cc} />}

            {tab === 'wo' && <WorkOrdersTab report={report} />}

            <p className="text-[10px] text-gray-400 mt-4">
              Records are captured automatically at shift end (±10 min grace). Current-day records remain drafts until finalized.
              {report.isCurrentPeriod ? ' This period includes today.' : ''}
              {' '}Previous period: {report.previousPeriod?.period?.label || '—'} ({report.previousPeriod?.period?.start} → {report.previousPeriod?.period?.end}).
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const { theme, toggle } = useThemeState();
  return (
    <ThemeContext.Provider value={theme}>
      <ReportsPageInner toggleTheme={toggle} />
    </ThemeContext.Provider>
  );
}
