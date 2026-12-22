import React from 'react';
import { StatusBadge } from './StatusBadge';
import { shiftProgress } from '../shift';
import { useTheme } from '../hooks/useTheme';
import { THEMES, SERIES } from '../theme';

function Donut({ value, size = 100, stroke = 4, color = 'currentColor', label, subLabel, labelClass = 'text-xl' }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.max(0, Math.min(100, value)) / 100);

  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-gray-700" style={{ strokeDasharray: circ, strokeDashoffset: 0 }} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" style={{ strokeDasharray: circ, strokeDashoffset: offset, stroke: color, filter: `drop-shadow(${color} 0px 0px 4px)` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label && <span className={`${labelClass} font-black text-white leading-none`}>{label}</span>}
        {subLabel && <span className="text-xs text-gray-400">{subLabel}</span>}
      </div>
    </div>
  );
}

export const WORLD_CLASS = { oee: 85, availability: 90, performance: 95, quality: 99.9 };

// Warna World Class untuk GRAFIK (donut/bar): palet dark mode di kedua tema.
export function wcColor(value, target) {
  if (value >= target) return '#22c55e';
  if (value >= target - 5) return '#f59e0b';
  return '#ef4444';
}

// Varian TEKS dari status yang sama: di light digelapkan agar lolos AA
// di atas kartu terang (angka persentase di samping bar).
export function wcTextColor(value, target, theme = 'dark') {
  const t = THEMES[theme] || THEMES.dark;
  if (value >= target) return t.greenText;
  if (value >= target - 5) return t.yellowText;
  return t.redText;
}

// Single source of truth Actual (konsisten dengan server/index.js):
// Actual = Good + NG. Jangan pakai scanCount mentah.
export function workstationActualQty(ws) {
  const stats = ws?.todayStats || {};
  const wo = ws?.workOrder || {};
  const good = wo?.goodQty ?? Math.max(0, (stats.totalScans ?? 0) - (stats.totalNg ?? 0));
  const ng = wo?.ngCount ?? stats.totalNg ?? 0;
  return (good || 0) + (ng || 0);
}

function CardSkeleton() {
  return <div className="w-full md:flex-1 bg-tertiary rounded-xl p-4 animate-pulse h-auto min-h-[120px]"><div className="h-full bg-gray-700 rounded" /></div>;
}

function CardState({ title, message, detail, onRetry }) {
  return (
    <div className="w-full md:flex-1 flex flex-col justify-center bg-tertiary rounded-xl p-4 h-auto min-h-[120px]">
      <p className="text-sm font-bold text-white">{title}</p>
      <p className="text-xs text-gray-400 mt-1 truncate">{message}{detail ? ` · ${detail}` : ''}</p>
      {onRetry && (
        <button onClick={onRetry} className="mt-2 self-start px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-xs text-white">
          Retry
        </button>
      )}
    </div>
  );
}

function MetricBar({ label, value, target }) {
  const num = typeof value === 'number' ? value : 0;
  const color = num >= target ? 'bg-green-500' : num >= target - 5 ? 'bg-yellow-500' : 'bg-red-500';
  const textColor = num >= target ? 'text-green-400' : num >= target - 5 ? 'text-yellow-400' : 'text-red-400';

  return (
    <div className="w-full flex-1 flex flex-col justify-center min-h-0">
      <div className="flex justify-between text-xs sm:text-sm mb-1 w-full">
        <span className="text-gray-400">{label} <span className="text-gray-400">· target {target}%</span></span>
        <b className={textColor}>{num}%</b>
      </div>
      <div className="relative h-4 bg-gray-700 rounded-full overflow-visible w-full shrink-0">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${num}%` }} />
        <div className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-white/70" style={{ left: `${Math.min(100, target)}%` }} title={`Target ${target}%`} />
      </div>
    </div>
  );
}

// Chart output per jam dari hourlyData source (output hijau + angka, NG merah).
// Mendukung shift normal (08:00-17:00) dan overnight (20:00-06:00).
function shiftHours(shift) {
  const toMin = (s) => { const [h, m] = (s || '0:0').split(':').map(Number); return h * 60 + m; };
  const start = toMin(shift?.start || '08:00');
  const end = toMin(shift?.end || '17:00');
  const breaks = (shift?.breaks || []).map((b) => ({ from: toMin(b.from), to: toMin(b.to) }));
  const overnight = end < start;
  const hours = [];
  if (overnight) {
    // 20:00-06:00 → 20,21,22,23,0,1,2,3,4,5
    for (let h = Math.floor(start / 60); ; h = (h + 1) % 24) {
      const hStart = h * 60, hEnd = h * 60 + 60;
      const breakMin = breaks.reduce((s, b) => s + Math.max(0, Math.min(hEnd, b.to) - Math.max(hStart, b.from)), 0);
      hours.push({ hour: `${String(h).padStart(2, '0')}:00`, netMin: Math.max(0, 60 - breakMin) });
      if (h === Math.floor(end / 60)) break;
      if (hours.length > 24) break; // safety
    }
  } else {
    for (let h = Math.floor(start / 60); h < Math.ceil(end / 60); h++) {
      const hStart = h * 60, hEnd = h * 60 + 60;
      const breakMin = breaks.reduce((s, b) => s + Math.max(0, Math.min(hEnd, b.to) - Math.max(hStart, b.from)), 0);
      hours.push({ hour: `${String(h).padStart(2, '0')}:00`, netMin: Math.max(0, 60 - breakMin) });
    }
  }
  return hours;
}

// Chart hourly SELURUH jam kerja (08-17) + target qty per jam.
// Target/jam = dailyTarget × (menit net jam itu / total menit net).
function HourlyChart({ hourlyData, shift, dailyTarget }) {
  const hours = shiftHours(shift);
  const byHour = new Map((hourlyData || []).map((h) => [h.hour, h]));
  const target = dailyTarget || 0;
  const netTotal = (shift?.netMinutes || 0);
  const rows = hours.map((hh) => {
    const h = byHour.get(hh.hour) || { hour: hh.hour, output: 0, ng: 0 };
    const hourTarget = netTotal > 0 && target > 0 ? Math.round((target * hh.netMin) / netTotal) : 0;
    return { ...h, hourTarget };
  });
  if (rows.length === 0) {
    return <div className="text-xs text-gray-400 text-center py-1">No hourly data</div>;
  }
  const max = Math.max(...rows.map((h) => Math.max(h.output || 0, h.hourTarget || 0)), 1);
  return (
    <div className="w-full flex-1 min-h-0 flex flex-col">
      <div className="flex items-center justify-between gap-2 text-xs text-gray-300 mb-1 shrink-0">
        <span>Hourly output vs target (pcs)</span>
        <span className="flex items-center gap-2 text-[10px] text-gray-400">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-green-500/80" />Actual</span>
          <span className="flex items-center gap-1"><span className="w-3 border-t-[3px] border-dashed border-amber-300" />Target</span>
        </span>
      </div>
      <div className="flex-1 min-h-[56px] flex items-end gap-1.5 w-full">
        {rows.map((h, i) => (
          <div key={i} className="flex-1 self-stretch flex flex-col items-center gap-0.5 min-w-0 min-h-0">
            <div className="relative w-full flex-1 min-h-0 flex items-end justify-center gap-[2px]">
              <div className="w-3 rounded-t-sm bg-green-500/80" style={{ height: `${((h.output || 0) / max) * 100}%`, minHeight: h.output > 0 ? '3px' : '0' }} title={`${h.hour}: ${h.output} pcs (target ${h.hourTarget})`} />
              {h.ng > 0 && <div className="w-1.5 rounded-t-sm bg-red-500" style={{ height: `${((h.ng || 0) / max) * 100}%`, minHeight: '2px' }} title={`${h.hour} NG: ${h.ng}`} />}
              {h.hourTarget > 0 && (
                <div className="absolute left-0 right-0 border-t-[3px] border-dashed border-amber-300" style={{ bottom: `${(h.hourTarget / max) * 100}%` }} title={`Target ${h.hour}: ${h.hourTarget} pcs`} />
              )}
            </div>
            <span className="text-[10px] text-gray-400 shrink-0" title={`Target: ${h.hourTarget} pcs`}>{(h.hour || '').slice(0, 2)}</span>
          </div>
        ))}
      </div>
      {/* Data table aligned per hour */}
      <div className="flex gap-1.5 mt-1 shrink-0">
        {rows.map((h, i) => (
          <div key={`a-${i}`} className="flex-1 text-center text-[9px] font-bold leading-none py-0.5 rounded bg-green-500/15 text-white">{h.output ?? 0}</div>
        ))}
      </div>
      <div className="flex gap-1.5 shrink-0">
        {rows.map((h, i) => (
          <div key={`t-${i}`} className="flex-1 text-center text-[9px] leading-none py-0.5 rounded bg-amber-500/15 text-amber-300">{h.hourTarget ?? 0}</div>
        ))}
      </div>
      {rows.some((h) => (h.ng || 0) > 0) && (
        <div className="flex gap-1.5 shrink-0">
          {rows.map((h, i) => (
            <div key={`ng-${i}`} className={`flex-1 text-center text-[9px] font-bold leading-none py-0.5 rounded ${h.ng > 0 ? 'bg-red-500/20 text-red-400' : 'text-transparent'}`}>{h.ng > 0 ? h.ng : '·'}</div>
          ))}
        </div>
      )}
    </div>
  );
}

// Progress shift dari meta (.env): elapsed net vs total net + pace vs target.
function ShiftBar({ shift, totalTarget, totalActual }) {
  const prog = shiftProgress(shift);
  if (!prog) return null;
  const expected = Math.round(totalTarget * (prog.pct / 100));
  const onPace = totalActual >= expected;
  return (
    <div className="w-full mb-2">
      <div className="flex justify-between text-[11px] text-gray-400 mb-1">
        <span>Shift {shift.start}-{shift.end} · {prog.elapsedNet}/{prog.netMinutes} net min</span>
        <b className={onPace ? 'text-green-400' : 'text-yellow-400'}>Pace {totalActual.toLocaleString()}/{expected.toLocaleString()} ({prog.pct}%)</b>
      </div>
      <div className="h-2 bg-gray-700 rounded-full overflow-hidden w-full">
        <div className={`h-full rounded-full ${onPace ? 'bg-green-500' : 'bg-yellow-500'}`} style={{ width: `${prog.pct}%` }} />
      </div>
    </div>
  );
}

// OEE Summary Card - summary server adalah sumber kebenaran tunggal.
// Client hanya fallback hitung rata-rata bila src.summary tidak ada (legacy).
export function OeeSummaryCard({ data, loading, isError, error, onRetry, meta }) {
  const theme = useTheme();
  const src = data?.data;
  const workstations = src?.workstations || [];

  if (loading) {
    return <CardSkeleton />;
  }
  if (isError || !data || !src) {
    return <CardState title="OEE Summary unavailable" message={error?.message || data?.error || 'No OEE data'} onRetry={onRetry} />;
  }
  if (workstations.length === 0) {
    return <CardState title="OEE Summary" message="No workstations reporting" detail={data?.updatedAt ? `updated ${data.updatedAt}` : ''} onRetry={onRetry} />;
  }

  const avg = (key) => {
    const vals = workstations
      .map((ws) => ws?.todayStats?.[key])
      .filter((v) => typeof v === 'number');
    if (vals.length === 0) return 0;
    return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
  };
  // Prefer server summary; fallback legacy hanya bila summary hilang.
  const summary = src.summary || {
    averageOee: src.averageOee ?? avg('oee'),
    onlineCount: src.onlineCount ?? src.onlineWorkstations ?? workstations.filter((w) => w.isOnline).length,
    totalWorkstations: src.totalWorkstations ?? workstations.length,
    offlineCount: (src.totalWorkstations ?? workstations.length) - (src.onlineCount ?? src.onlineWorkstations ?? 0),
    totalScans: src.totalScans ?? src.totalOutput ?? workstations.reduce((s, w) => s + (w?.todayStats?.totalScans || 0), 0),
    totalNg: src.totalNg ?? workstations.reduce((s, w) => s + (w?.todayStats?.totalNg || 0), 0),
  };
  const avgAvailability = src.summary ? avg('availability') : (src.availability ?? 0);
  const avgPerformance = src.summary ? avg('performance') : (src.performance ?? 0);
  const avgQuality = src.summary ? avg('quality') : (src.quality ?? 0);
  const totalPlanned = src.summary
    ? workstations.reduce((s, ws) => s + (ws?.todayStats?.plannedDtMin || 0), 0)
    : (src.plannedDowntime ?? 0);
  const totalUnplanned = src.summary
    ? workstations.reduce((s, ws) => s + (ws?.todayStats?.unplannedDtMin || 0), 0)
    : (src.unplannedDowntime ?? 0);

  const getOeeColor = (val) => wcColor(val, WORLD_CLASS.oee);

  return (
    <div className="w-full md:flex-1 flex flex-col bg-tertiary rounded-xl md:h-full md:min-h-0 md:overflow-y-auto p-3 sm:p-4 lg:p-5 h-full min-h-0">
      <div className="flex items-center justify-between mb-3 shrink-0 w-full">
        <div className="flex items-center gap-2"><div className="w-2 h-8 bg-accent-yellow rounded-full" /><div><h2 className="text-base font-bold text-white leading-none">OEE Summary</h2><p className="text-[11px] text-gray-400">World Class ≥ {WORLD_CLASS.oee}%</p></div></div>
        <StatusBadge online={data.online} />
      </div>
      <ShiftBar shift={meta?.shift} totalTarget={workstations.reduce((s, ws) => s + (ws.dailyTarget || 0), 0)} totalActual={summary.totalScans || 0} />
      <div className="flex-1 min-h-0 w-full flex flex-col sm:flex-row gap-3 mb-3 justify-center">
        <div className="w-full max-w-[190px] shrink-0 mx-auto sm:mx-0 self-center">
          <Donut value={summary.averageOee} size={140} stroke={14} color={getOeeColor(summary.averageOee)} label={`${summary.averageOee}%`} subLabel={`OEE · target ${WORLD_CLASS.oee}%`} />
        </div>
        <div className="flex-1 w-full flex flex-col justify-center gap-2 min-w-0">
          <MetricBar label="OTR (avg todayStats)" value={avgAvailability} target={WORLD_CLASS.availability} />
          <MetricBar label="PER (avg todayStats)" value={avgPerformance} target={WORLD_CLASS.performance} />
          <MetricBar label="QR (avg todayStats)" value={avgQuality} target={WORLD_CLASS.quality} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-1 text-sm mb-2 shrink-0 w-full">
        <span className="text-gray-400">Online <b className="text-white">{summary.onlineCount}/{summary.totalWorkstations}</b></span>
        <span className="text-gray-400 text-right">Offline <b className="text-white">{summary.offlineCount}</b></span>
        <span className="text-gray-400">Total scans <b className="text-white">{summary.totalScans}</b></span>
        <span className="text-gray-400 text-right">Total NG <b className="text-red-400">{summary.totalNg}</b></span>
      </div>
      {(() => {
        const dtWs = workstations.filter((w) => w?.status === 'downtime' || (w?.allDowntimes || []).some((d) => (d.endAt ?? d.end_at) == null));
        return dtWs.length > 0 ? (
          <div className="text-xs font-bold text-red-400 mb-2 truncate shrink-0 w-full animate-pulse" title={dtWs.map((w) => w.workstationName || w.workstationId).join(', ')}>
            ⛔ Downtime: {dtWs.map((w) => w.workstationName || w.workstationId).join(', ')}
          </div>
        ) : null;
      })()}
      <div className="flex items-center justify-between text-sm pt-2 border-t border-white/10 shrink-0 w-full mt-auto">
        <span className="text-gray-300">Planned <b className="text-white">{totalPlanned}m</b></span>
        <span className="text-red-400">Unplanned <b>{totalUnplanned}m</b></span>
      </div>
    </div>
  );
}

// Downtime: kenapa berhenti + sejak kapan sampai kapan.
// Skema dari oee-monitoring /api/all-workstations per entri allDowntimes:
// { categoryName|category, kind: 'planned'|'unplanned', durationMin,
//   startAt|start_at, endAt|end_at (null = masih berlangsung) }.
// downtimeDistribution = [{ category, active, startAt }] bila ada activeDowntime.
function parseDtTime(s) {
  if (!s) return null;
  const d = new Date(typeof s === 'string' && /^\d{4}-\d{2}-\d{2} /.test(s) ? s.replace(' ', 'T') : s);
  return isNaN(d) ? null : d;
}

function fmtDtTime(s) {
  const d = parseDtTime(s);
  return d ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '—';
}

function dtMinutes(dt, now) {
  if (typeof dt.durationMin === 'number') return dt.durationMin;
  if (typeof dt.duration_min === 'number') return dt.duration_min;
  const s = parseDtTime(dt.startAt ?? dt.start_at);
  if (!s) return 0;
  const e = parseDtTime(dt.endAt ?? dt.end_at) || now;
  return Math.max(0, Math.round(((e - s) / 60000) * 10) / 10);
}

function fmtDur(min) {
  const m = typeof min === 'number' ? min : 0;
  const strip = (v) => (Number.isInteger(v) ? String(v) : v.toFixed(1));
  if (m >= 60) {
    const h = Math.floor(m / 60);
    return `${h}h ${strip(m - h * 60)}m`;
  }
  return `${strip(m)}m`;
}

function DowntimeSection({ ws, stats }) {
  const now = new Date();
  const list = (ws.allDowntimes || []).map((dt) => ({
    category: dt.categoryName || dt.category || 'Unknown',
    kind: dt.kind || 'unplanned',
    start: dt.startAt ?? dt.start_at ?? null,
    end: dt.endAt ?? dt.end_at ?? null,
    minutes: 0,
  }));
  list.forEach((d, i) => { d.minutes = dtMinutes(ws.allDowntimes[i], now); });
  let active = list.find((d) => !d.end) || null;
  if (!active && ws.status === 'downtime' && ws.downtimeDistribution?.[0]) {
    const dd = ws.downtimeDistribution[0];
    active = { category: dd.category || 'Unknown', kind: 'unplanned', start: dd.startAt ?? null, end: null, minutes: dtMinutes({ startAt: dd.startAt ?? null, endAt: null }, now) };
  }
  const history = list.filter((d) => d.end).sort((a, b) => String(b.start).localeCompare(String(a.start))).slice(0, 3);

  return (
    <div className="w-full mt-1 shrink-0">
      {active ? (
        <div className="flex items-center gap-1.5 px-2 py-1 rounded bg-red-500/15 border border-red-500/40 animate-pulse">
          <span className="text-xs">⛔</span>
          <span className="text-xs font-bold text-red-400 truncate flex-1">DOWNTIME · {active.category}</span>
          <span className="text-[11px] text-red-300 shrink-0">since {fmtDtTime(active.start)} ({fmtDur(active.minutes)})</span>
        </div>
      ) : null}
      {history.length > 0 && (
        <div className="mt-1 flex flex-col gap-0.5">
          {history.slice(0, 2).map((d, i) => (
            <div key={i} className="flex items-center gap-1.5 text-[11px] text-gray-400 truncate">
              <span className={`px-1 rounded text-[10px] font-bold shrink-0 ${d.kind === 'planned' ? 'bg-blue-500/20 text-blue-400' : 'bg-orange-500/20 text-orange-400'}`}>{d.kind}</span>
              <span className="truncate flex-1">{d.category}</span>
              <span className="font-mono shrink-0">{fmtDtTime(d.start)}–{fmtDtTime(d.end)} · {fmtDur(d.minutes)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-[11px] text-gray-400 mt-1">
        <span>{active ? '' : 'No active downtime'}</span>
        <span className="shrink-0">DT {stats?.plannedDtMin ?? 0}m planned · {stats?.unplannedDtMin ?? 0}m unplanned</span>
      </div>
    </div>
  );
}

// Workstation Card - persis 1 objek workstation dari /api/all-workstations.
// Menampilkan workstationName, workstationId, location, status, workOrder
// (woNumber, productCode, model, operator, shift, planQty, scanCount,
// ngCount, goodQty, progress), todayStats (oee, availability, performance,
// quality, totalScans, totalNg, plannedDtMin, unplannedDtMin), ngDistribution.
export function WorkstationCard({ data, loading, isError, error, onRetry, label, meta }) {
  const theme = useTheme();
  if (loading) {
    return <CardSkeleton />;
  }
  if (isError || !data) {
    return <CardState title={label || 'Workstation'} message={error?.message || 'No workstation data'} onRetry={onRetry} />;
  }

  // Normalisasi dua bentuk: mentah source (workstationName/todayStats/workOrder)
  // dan lama ternormalisasi ({name, oee, isOnline}).
  const ws = data;
  const wsName = ws.workstationName || ws.name || label || 'Workstation';
  const wo = ws.workOrder;
  const stats = ws.todayStats || {};
  const oeeVal = stats.oee ?? wo?.oee ?? ws.oee ?? 0;
  const availVal = stats.availability ?? wo?.availability ?? ws.availability ?? 0;
  const perfVal = stats.performance ?? wo?.performance ?? ws.performance ?? 0;
  const qualVal = stats.quality ?? wo?.quality ?? ws.quality ?? 0;
  // Aturan tunggal (lihat workstationActualQty): Actual = Good + NG.
  const goodQty = wo?.goodQty ?? Math.max(0, (stats.totalScans ?? 0) - (stats.totalNg ?? 0));
  const ngQty = wo?.ngCount ?? stats.totalNg ?? 0;
  const actualQty = workstationActualQty(ws);
  const progressPercent = wo?.planQty ? Math.round((actualQty / wo.planQty) * 1000) / 10 : 0;
  // Satu penyebut untuk headline: target harian (fallback plan WO bila target kosong).
  const targetQty = (ws.dailyTarget ?? 0) > 0 ? ws.dailyTarget : (wo?.planQty ?? 0);
  const targetPercent = targetQty > 0 ? Math.round((actualQty / targetQty) * 1000) / 10 : 0;
  // Pace hanya bermakna untuk data live; snapshot = hasil hari sebelumnya.
  const shiftProg = ws.isSnapshot ? null : shiftProgress(meta?.shift);
  const expectedNow = shiftProg && targetQty > 0 ? Math.round(targetQty * (shiftProg.pct / 100)) : null;
  const paceDelta = expectedNow == null ? null : actualQty - expectedNow;
  const paceTolerance = Math.max(1, Math.round(targetQty * 0.05));
  const paceClass = paceDelta == null ? 'text-gray-400' : paceDelta >= 0 ? 'text-green-400' : paceDelta >= -paceTolerance ? 'text-yellow-400' : 'text-red-400';
  const barColor = paceDelta == null || paceDelta >= 0 ? SERIES.green : paceDelta >= -paceTolerance ? SERIES.yellow : SERIES.red;
  const oeeColor = wcColor(oeeVal, WORLD_CLASS.oee);
  // Daftar WO shift (Fix #21): dari workOrders[], fallback WO tunggal.
  // Header agregat (wo) tetap dipakai untuk angka besar.
  const woList = Array.isArray(ws.workOrders) && ws.workOrders.length > 0
    ? ws.workOrders
    : (wo?.woNumber ? [wo] : []);
  const woActual = (w) => (Number(w.goodQty ?? w.scanCount ?? 0) + Number(w.ngCount ?? 0));
  const woPlan = (w) => Number(w.planQty ?? 0);
  const topNg = (ws.ngDistribution || []).slice(0, 3);
  // Daftar WO shift (Fix #21): dari workOrders[], fallback WO tunggal.
  // Header agregat (wo) tetap dipakai untuk angka besar.
  const woList = Array.isArray(ws.workOrders) && ws.workOrders.length > 0
    ? ws.workOrders
    : (wo?.woNumber ? [wo] : []);
  const woActual = (w) => (Number(w.goodQty ?? w.scanCount ?? 0) + Number(w.ngCount ?? 0));
  const woPlan = (w) => Number(w.planQty ?? 0);
  const lastSeen = ws.lastSeen ? new Date(ws.lastSeen).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <div className="w-full md:flex-1 flex flex-col bg-tertiary rounded-xl md:h-full md:min-h-0 md:overflow-y-auto p-3 sm:p-4 h-full min-h-0">
      <div className="flex items-center gap-2 mb-1 shrink-0 w-full"><span className={`w-3 h-3 rounded-full ${ws.isSnapshot ? 'bg-gray-500' : ws.isOnline ? 'bg-green-500' : 'bg-red-500'}`} /><span className="text-sm font-bold text-white truncate">{wsName}</span>{ws.isSnapshot ? <span className="ml-auto text-[11px] font-bold px-1.5 py-0.5 rounded bg-gray-500/20 text-gray-300">Complete · previous data</span> : <span className="ml-auto text-[11px] text-gray-400">{ws.status || ''}</span>}</div>
      <div className="text-[11px] text-gray-400 mb-1.5 truncate shrink-0 w-full">{ws.workstationId || ''}{ws.location ? ` · ${ws.location}` : ''}{lastSeen ? ` · seen ${lastSeen}` : ''}</div>
      {wo?.woNumber ? (
        <>
          <div className="flex items-baseline gap-2 mb-1 shrink-0" title="Actual / target harian">
            <span className="text-xs text-gray-400 truncate flex-1">{wo.woNumber} · {wo.productCode}{wo.model ? ` (${wo.model})` : ''}</span>
            <span className="text-3xl font-black text-green-400">{actualQty.toLocaleString()}</span>
            <span className="text-base text-gray-400">/{targetQty.toLocaleString()}</span>
            <span className="text-sm text-gray-300 ml-auto">{targetPercent}%</span>
          </div>
          <div className="h-2 bg-gray-700 rounded-full overflow-hidden mb-1.5 shrink-0"><div className="h-full rounded-full" style={{ width: `${Math.min(100, targetPercent)}%`, backgroundColor: barColor }} /></div>
          <div className="text-xs text-gray-400 mb-1 truncate shrink-0">
            Good {goodQty.toLocaleString()} · NG {ngQty.toLocaleString()}
            {(wo.planQty ?? 0) > 0 && wo.planQty !== targetQty && (
              <span className="text-gray-300"> · WO plan {actualQty.toLocaleString()}/{wo.planQty.toLocaleString()} ({progressPercent}%)</span>
            )}
          </div>
          {woList.length > 1 && (
            <div className="mb-2 rounded-lg border border-white/10 divide-y divide-white/5">
              {woList.map((w) => {
                const a = woActual(w);
                const p = woPlan(w);
                const pct = p > 0 ? Math.round((a / p) * 1000) / 10 : 0;
                return (
                  <div key={w.woNumber || `${w.productCode}`} className="flex items-center gap-2 px-2 py-1">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${w.status === 'completed' ? 'bg-gray-500' : w.status === 'paused' ? 'bg-yellow-500' : 'bg-green-500'}`} />
                    <span className="text-xs text-gray-300 truncate flex-1">{w.woNumber} · {w.productCode}{w.model ? ` (${w.model})` : ''}</span>
                    <span className="text-xs font-mono text-gray-400 shrink-0">{a.toLocaleString()}/{p.toLocaleString()}</span>
                    <span className="text-xs text-gray-300 shrink-0 w-12 text-right">{pct}%</span>
                  </div>
                );
              })}
            </div>
          )}
          {woList.length > 1 && (
            <div className="mb-2 rounded-lg border border-white/10 divide-y divide-white/5">
              {woList.map((w) => {
                const a = woActual(w);
                const p = woPlan(w);
                const pct = p > 0 ? Math.round((a / p) * 1000) / 10 : 0;
                return (
                  <div key={w.woNumber || `${w.productCode}`} className="flex items-center gap-2 px-2 py-1">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${w.status === 'completed' ? 'bg-gray-500' : w.status === 'paused' ? 'bg-yellow-500' : 'bg-green-500'}`} />
                    <span className="text-xs text-gray-300 truncate flex-1">{w.woNumber} · {w.productCode}{w.model ? ` (${w.model})` : ''}</span>
                    <span className="text-xs font-mono text-gray-400 shrink-0">{a.toLocaleString()}/{p.toLocaleString()}</span>
                    <span className="text-xs text-gray-300 shrink-0 w-12 text-right">{pct}%</span>
                  </div>
                );
              })}
            </div>
          )}
          {targetQty > 0 && (
            <div className="text-xs mb-1 truncate shrink-0">
              🎯 Target <b className="text-white">{targetQty.toLocaleString()}</b>
              {expectedNow != null && <span className="text-gray-400"> · expected by now {expectedNow.toLocaleString()}</span>}
              {paceDelta != null && <b className={paceClass}> · {paceDelta >= 0 ? 'ahead' : 'behind'} {Math.abs(paceDelta).toLocaleString()}</b>}
            </div>
          )}
        </>
      ) : (
        <div className="text-sm text-gray-400 mb-2 shrink-0">No active WO · Scans {stats.totalScans ?? 0} · NG {stats.totalNg ?? 0}</div>
      )}
      <div className="flex flex-row items-center gap-3 px-2 mb-1.5 shrink-0 w-full">
        <Donut value={oeeVal} size={80} stroke={9} color={oeeColor} label={`${oeeVal}%`} labelClass="text-base" />
        <div className="w-full flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5"><span className="text-xs text-gray-400 w-20 truncate">OTR · {WORLD_CLASS.availability}%</span><div className="relative flex-1 h-4 bg-gray-700 rounded-full"><div className="h-full rounded-full" style={{ width: `${Math.min(100, availVal)}%`, backgroundColor: wcTextColor(availVal, WORLD_CLASS.availability, theme) }} /><div className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-white/70" style={{ left: `${WORLD_CLASS.availability}%` }} /></div><b className="text-xs" style={{ color: wcTextColor(availVal, WORLD_CLASS.availability, theme) }}>{availVal}%</b></div>
          <div className="flex items-center gap-1.5"><span className="text-xs text-gray-400 w-20 truncate">PER · {WORLD_CLASS.performance}%</span><div className="relative flex-1 h-4 bg-gray-700 rounded-full"><div className="h-full rounded-full" style={{ width: `${Math.min(100, perfVal)}%`, backgroundColor: wcTextColor(perfVal, WORLD_CLASS.performance, theme) }} /><div className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-white/70" style={{ left: `${WORLD_CLASS.performance}%` }} /></div><b className="text-xs" style={{ color: wcTextColor(perfVal, WORLD_CLASS.performance, theme) }}>{perfVal}%</b></div>
          <div className="flex items-center gap-1.5"><span className="text-xs text-gray-400 w-20 truncate">QR · {WORLD_CLASS.quality}%</span><div className="relative flex-1 h-4 bg-gray-700 rounded-full"><div className="h-full rounded-full" style={{ width: `${Math.min(100, qualVal)}%`, backgroundColor: wcTextColor(qualVal, WORLD_CLASS.quality, theme) }} /><div className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-white/70" style={{ left: `${WORLD_CLASS.quality}%` }} /></div><b className="text-xs" style={{ color: wcTextColor(qualVal, WORLD_CLASS.quality, theme) }}>{qualVal}%</b></div>
        </div>
      </div>
      <div className="flex-1 min-h-[140px] flex flex-col justify-center w-full">
        <HourlyChart hourlyData={ws.hourlyData} shift={meta?.shift} dailyTarget={ws.dailyTarget} />
      </div>
      <DowntimeSection ws={ws} stats={stats} />
      {topNg.length > 0 && <div className="text-xs text-gray-400 mt-auto pt-1.5 border-t border-white/10 truncate shrink-0 w-full">{topNg.map((ng) => `${ng.category} x${ng.qty}`).join(' · ')}</div>}
    </div>
  );
}
