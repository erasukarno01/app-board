import React from 'react';
import { StatusBadge } from './StatusBadge';
import { shiftProgress } from '../shift';
import { isBlockedWorkstation } from '../board-order';
import { useTheme } from '../hooks/useTheme';
import { THEMES, SERIES } from '../theme';

function Donut({ value, size = 100, stroke = 4, color = 'currentColor', label, subLabel, labelClass = 'text-xl', className = '', labelId }) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.max(0, Math.min(100, value)) / 100);

  return (
    <div className={`relative shrink-0 ${className}`} style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-full -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-gray-700" style={{ strokeDasharray: circ, strokeDashoffset: 0 }} />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" style={{ strokeDasharray: circ, strokeDashoffset: offset, stroke: color, filter: `drop-shadow(${color} 0px 0px 4px)` }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        {label && <span id={labelId} className={`${labelClass} font-black text-white leading-none`}>{label}</span>}
        {subLabel && <span className="text-gray-400" style={{ fontSize: 9 }}>{subLabel}</span>}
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

// Single source of truth Actual (konsisten dengan server/oee-formula.js):
// Actual = max(Good + NG, totalScans, hourlySum).
export function workstationActualQty(ws) {
  const stats = ws?.todayStats || {};
  const wo = ws?.workOrder || {};
  const ng = Math.max(0, Number(wo?.ngCount ?? stats.totalNg ?? 0) || 0);
  const good = wo?.goodQty ?? Math.max(0, (stats.totalScans ?? 0) - ng);
  const hourly = Array.isArray(ws?.hourlyData)
    ? ws.hourlyData.reduce((s, h) => s + Math.max(0, Number(h?.output) || 0), 0)
    : 0;
  return Math.max((Number(good) || 0) + ng, Number(stats.totalScans) || 0, hourly);
}

function CardSkeleton() {
  return <div className="w-full h-full min-h-[200px] bg-tertiary rounded-xl p-3 animate-pulse"><div className="h-full bg-gray-700 rounded-lg" /></div>;
}

function CardState({ title, message, detail, onRetry }) {
  return (
    <div className="w-full h-full min-h-[160px] flex flex-col justify-center bg-tertiary rounded-xl p-4">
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

// Seluruh jam produksi hari ini (semua window shift, mis. 06–21), bukan hanya
// window yang sedang aktif: output shift sebelumnya tetap terlihat di chart.
function dayHours(shift) {
  const wins = Array.isArray(shift?.windows) && shift.windows.length > 1 ? shift.windows : null;
  if (!wins) return shiftHours(shift).map((h) => ({ ...h, windowId: null }));
  const out = [];
  const seen = new Set();
  for (const w of wins) {
    for (const hh of shiftHours(w)) {
      if (seen.has(hh.hour)) continue;
      seen.add(hh.hour);
      out.push({ ...hh, windowId: w.id });
    }
  }
  return out;
}

// Chart hourly SELURUH hari (06-21) + target qty per jam untuk shift aktif.
// Target/jam = dailyTarget × (menit net jam itu / total menit net window aktif).
function HourlyChart({ hourlyData, shift, dailyTarget, hourTargets, stale }) {
  const hours = dayHours(shift);
  const byHour = new Map((hourlyData || []).map((h) => [h.hour, h]));
  const target = dailyTarget || 0;
  const netTotal = (shift?.netMinutes || 0);
  const currentId = shift?.shiftId ?? null;
  const rows = hours.map((hh, i) => {
    const h = byHour.get(hh.hour);
    const missing = !h;
    const isCurrent = hh.windowId == null || currentId == null || hh.windowId === currentId;
    // Server mengirim target per jam untuk SEMUA window (hourTargets);
    // tanpa itu (mode satu shift) hitung target hanya untuk window aktif.
    const hourTarget = hourTargets && hourTargets[hh.hour] != null
      ? hourTargets[hh.hour]
      : (isCurrent && netTotal > 0 && target > 0 ? Math.round((target * hh.netMin) / netTotal) : null);
    const firstOfWindow = i > 0 && hh.windowId != null && hh.windowId !== hours[i - 1].windowId;
    return { hour: hh.hour, output: h?.output ?? 0, ng: h?.ng ?? 0, missing, hourTarget, firstOfWindow };
  });
  if (rows.length === 0) {
    return <div className="text-xs text-gray-400 text-center py-1">No hourly data</div>;
  }
  const max = Math.max(...rows.map((h) => Math.max(h.output || 0, h.hourTarget || 0)), 1);
  return (
    <div className="w-full flex-1 min-h-0 flex flex-col">
      <div className="flex items-center justify-between gap-2 text-xs text-gray-300 mb-1 shrink-0">
        <span>Hourly output vs target (pcs){stale ? <span className="text-amber-300"> · hourly basi (hari sebelumnya) diabaikan</span> : ''}</span>
        <span className="flex items-center gap-2 text-[10px] text-gray-400">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-sm bg-green-500/80" />Actual</span>
          <span className="flex items-center gap-1"><span className="w-3 border-t-[3px] border-dashed border-amber-300" />Target</span>
          <span className="flex items-center gap-1"><span className="h-3 border-l-2 border-dashed border-amber-400" />Shift split</span>
          <span>· — = no record</span>
        </span>
      </div>
      <div className="flex-1 min-h-[44px] flex items-end gap-1.5 w-full">
        {rows.map((h, i) => (
          <div key={i} className={`flex-1 self-stretch flex flex-col items-center gap-0.5 min-w-0 min-h-0 ${h.firstOfWindow ? 'border-l-2 border-dashed border-amber-400' : ''}`}>
            <div className="relative w-full flex-1 min-h-0 flex items-end justify-center gap-[2px]">
              {!h.missing && (
                <div className="w-3 rounded-t-sm bg-green-500/80" style={{ height: `${((h.output || 0) / max) * 100}%`, minHeight: h.output > 0 ? '3px' : '0' }} title={`${h.hour}: ${h.output} pcs${h.hourTarget != null ? ` (target ${h.hourTarget})` : ''}`} />
              )}
              {h.ng > 0 && <div className="w-1.5 rounded-t-sm bg-red-500" style={{ height: `${((h.ng || 0) / max) * 100}%`, minHeight: '2px' }} title={`${h.hour} NG: ${h.ng}`} />}
              {h.hourTarget > 0 && (
                <div className="absolute left-0 right-0 border-t-[3px] border-dashed border-amber-300" style={{ bottom: `${(h.hourTarget / max) * 100}%` }} title={`Target ${h.hour}: ${h.hourTarget} pcs`} />
              )}
            </div>
            <span className="text-[10px] text-gray-400 shrink-0">{h.hour.slice(0, 2)}</span>
          </div>
        ))}
      </div>
      {/* Data table aligned per hour */}
      <div className="flex gap-1.5 mt-1 shrink-0">
        {rows.map((h, i) => (
          <div
            key={`a-${i}`}
            className={`flex-1 text-center text-[9px] font-bold leading-none py-0.5 rounded ${h.missing ? 'bg-white/5 text-gray-500' : 'bg-green-500/15 text-white'}`}
            title={h.missing ? `${h.hour}: tidak ada record` : `${h.hour}: ${h.output} pcs`}
          >
            {h.missing ? '—' : h.output}
          </div>
        ))}
      </div>
      <div className="flex gap-1.5 shrink-0">
        {rows.map((h, i) => (
          <div key={`t-${i}`} className={`flex-1 text-center text-[9px] leading-none py-0.5 rounded ${h.hourTarget == null ? 'text-gray-500' : 'bg-amber-500/15 text-amber-300'}`} title={h.hourTarget == null ? `${h.hour}: target shift lain` : `Target ${h.hour}: ${h.hourTarget} pcs`}>{h.hourTarget == null ? '·' : h.hourTarget}</div>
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
  const allWorkstations = src?.workstations || [];
  const workstations = allWorkstations.filter((ws) => {
    const id = String(ws?.workstationId ?? '').trim().toUpperCase();
    const name = String(ws?.workstationName ?? ws?.name ?? '').trim().toUpperCase();
    return id !== 'WS-UNKNOWN' && id !== 'UNKNOWN' && !isBlockedWorkstation(id, name);
  });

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
    <div className="w-full h-full flex flex-col bg-tertiary rounded-xl min-h-0 overflow-hidden p-3 sm:p-4">
      <div className="flex items-center justify-between mb-2 shrink-0 w-full">
        <div className="flex items-center gap-2"><div className="w-2 h-7 bg-accent-yellow rounded-full" /><div><h2 className="text-base font-bold text-white leading-none">OEE Summary</h2><p className="text-[11px] text-gray-400">World Class ≥ {WORLD_CLASS.oee}%</p></div></div>
        <StatusBadge online={data.online} />
      </div>
      <ShiftBar shift={meta?.shift} totalTarget={workstations.reduce((s, ws) => s + (ws.dailyTarget || 0), 0)} totalActual={workstations.reduce((s, ws) => s + workstationActualQty(ws), 0)} />
      <div className="flex-1 min-h-0 w-full flex flex-col sm:flex-row gap-3 mb-3 justify-center">
        <div className="w-full max-w-[190px] shrink-0 mx-auto sm:mx-0 self-center flex justify-center">
          <Donut value={summary.averageOee} size={140} stroke={14} color={getOeeColor(summary.averageOee)} label={`${summary.averageOee}%`} subLabel={`OEE · target ${WORLD_CLASS.oee}%`} className="ws-summary-donut" />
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
  // Kartu ini "hari ini": riwayat hanya event hari produksi ini (cutoff 05:59,
  // hari produksi = 06:00 -> 05:59 besoknya). Event aktif selalu tampil.
  const dayStart = new Date();
  if (dayStart.getHours() * 60 + dayStart.getMinutes() < 360) dayStart.setDate(dayStart.getDate() - 1);
  dayStart.setHours(6, 0, 0, 0);
  const isToday = (d) => { const s = parseDtTime(d.start); return Boolean(s) && s >= dayStart; };
  const history = list.filter((d) => d.end && isToday(d)).sort((a, b) => String(b.start).localeCompare(String(a.start))).slice(0, 3);
  const todayEvents = list.filter(isToday);
  const evtPlanned = todayEvents.filter((d) => d.kind === 'planned').reduce((s, d) => s + d.minutes, 0);
  const evtUnplanned = todayEvents.filter((d) => d.kind !== 'planned').reduce((s, d) => s + d.minutes, 0);
  const plannedShown = Math.round(Math.max(Number(stats?.plannedDtMin) || 0, evtPlanned));
  const unplannedShown = Math.round(Math.max(Number(stats?.unplannedDtMin) || 0, evtUnplanned));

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
              <span className="tabular-nums shrink-0">{fmtDtTime(d.start)}–{fmtDtTime(d.end)} · {fmtDur(d.minutes)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-2 text-[11px] text-gray-400 mt-1">
        <span>{active ? '' : 'No active downtime'}</span>
        <span className="shrink-0">DT today {plannedShown}m planned · {unplannedShown}m unplanned</span>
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
  const clampPct = (v) => Math.max(0, Math.min(100, Number(v) || 0));
  const availVal = Math.round(clampPct(stats.availability ?? wo?.availability ?? ws.availability ?? 0) * 10) / 10;
  const perfVal = Math.round(clampPct(stats.performance ?? wo?.performance ?? ws.performance ?? 0) * 10) / 10;
  const qualVal = Math.round(clampPct(stats.quality ?? wo?.quality ?? ws.quality ?? 0) * 10) / 10;
  const rawOee = stats.oee ?? wo?.oee ?? ws.oee;
  const oeeVal = rawOee != null
    ? Math.round(clampPct(rawOee) * 10) / 10
    : Math.round(((availVal * perfVal * qualVal) / 10000) * 10) / 10;
  // Multi-shift: server sudah mempartisi actual/NG per window shift berjalan,
  // jadi pakai total tersanitasi (jangan hitung ulang dari seluruh hourly hari).
  // Satu shift: aturan tunggal (lihat workstationActualQty) Actual = Good + NG.
  const multiShift = Array.isArray(meta?.shift?.windows) && meta.shift.windows.length > 1;
  const actualQty = multiShift ? Math.max(0, Number(stats.totalScans) || 0) : workstationActualQty(ws);
  const ngQty = multiShift
    ? Math.max(0, Number(stats.totalNg) || 0)
    : Math.max(0, Number(wo?.ngCount ?? stats.totalNg ?? 0) || 0);
  const goodQty = multiShift ? Math.max(0, Number(stats.goodQty) || 0) : Math.max(0, actualQty - ngQty);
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
  // Status WO ditampilkan eksplisit: completed tidak lagi tampil seolah berjalan.
  const woStatus = String(wo?.status || (wo?.endedAt ? 'completed' : '')).toLowerCase();
  const woStatusInfo = woStatus === 'completed'
    ? { text: 'WO COMPLETED', cls: 'bg-gray-500/20 text-gray-300', title: `WO selesai${wo?.endedAt ? ` ${new Date(wo.endedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}` : ''} · menunggu WO berikutnya` }
    : woStatus === 'paused'
      ? { text: 'PAUSED', cls: 'bg-yellow-500/20 text-yellow-400', title: 'Work order dijeda' }
      : woStatus === 'active'
        ? { text: 'RUNNING', cls: 'bg-green-500/20 text-green-400', title: 'Work order berjalan' }
        : null;
  // Baris WO plan hanya berguna bila benar-benar beda dari target shift (>10%).
  const planQty = Number(wo?.planQty ?? 0);
  const showWoPlan = planQty > 0 && Math.abs(planQty - targetQty) > Math.max(1, targetQty * 0.1);
  const seenDate = ws.lastSeen ? new Date(ws.lastSeen) : null;
  const seenValid = Boolean(seenDate && !Number.isNaN(seenDate.getTime()));
  const seenTime = seenValid ? seenDate.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
  const seenDay = seenValid ? seenDate.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : '';
  const lastSeen = seenValid ? `${seenDay} ${seenTime}` : '';
  // Data basi: lastSeen sebelum awal shift berjalan (cermin isSameShiftDay di server/oee-formula.js).
  // Tanpa penanda ini payload hari sebelumnya tampil seolah data hari ini (hanya jam "seen" yang tampil).
  let staleSeen = false;
  if (seenValid && !ws.isOnline && !ws.isSnapshot) {
    const toMin = (s, def) => { const p = String(s || '').split(':').map(Number); return p.length === 2 && p.every((n) => !Number.isNaN(n)) ? p[0] * 60 + p[1] : def; };
    const startMin = toMin(meta?.shift?.start, 480);
    const endMin = toMin(meta?.shift?.end, 1020);
    const now = new Date();
    const day = new Date(now); day.setHours(0, 0, 0, 0);
    if (endMin <= startMin && now.getHours() * 60 + now.getMinutes() < endMin + 60) day.setDate(day.getDate() - 1);
    const shiftStart = new Date(day); shiftStart.setMinutes(startMin - 15);
    staleSeen = seenDate.getTime() < shiftStart.getTime();
  }

  return (
    <div className="ws-card w-full h-full min-h-0 flex flex-col bg-tertiary rounded-xl overflow-hidden p-2">
      {/* Header + subtitle digabung satu baris agar chart lebih tinggi. */}
      <div className="flex items-center gap-1.5 shrink-0 w-full min-w-0"><span className={`w-2.5 h-2.5 rounded-full shrink-0 ${ws.isSnapshot ? 'bg-gray-500' : ws.isOnline ? 'bg-green-500' : 'bg-red-500'}`} /><span className="text-sm font-bold text-white truncate shrink-0">{wsName}</span><span className="text-[9px] text-gray-400 truncate flex-1 min-w-0">{ws.workstationId || ''}{ws.location ? ` · ${ws.location}` : ''}{lastSeen ? ` · seen ${lastSeen}` : ''}</span>{staleSeen ? <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-500/20 text-red-400 whitespace-nowrap" title={`Data terakhir ${lastSeen} — workstation offline, angka di kartu adalah data terakhir yang diterima`}>DATA {seenDay.toUpperCase()} {seenTime} · OFFLINE</span> : ws.isSnapshot ? <span className="ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded bg-gray-500/20 text-gray-300 whitespace-nowrap">Complete · previous data</span> : woStatusInfo ? <span className={`ml-auto text-[10px] font-bold px-1.5 py-0.5 rounded whitespace-nowrap ${woStatusInfo.cls}`} title={woStatusInfo.title}>{woStatusInfo.text}</span> : <span className="ml-auto text-[10px] text-gray-400 whitespace-nowrap">{ws.status || ''}</span>}</div>
      {wo?.woNumber ? (
        <>
          <div className="flex items-baseline gap-1.5 sm:gap-2 mb-0.5 shrink-0 min-w-0" title="Actual / target harian">
            <span className="text-[10px] text-gray-400 truncate flex-1 min-w-0">{wo.woNumber} · {wo.productCode}{wo.model ? ` (${wo.model})` : ''}</span>
            <span className="text-xl sm:text-2xl font-black text-green-400 leading-none shrink-0">{actualQty.toLocaleString()}</span>
            <span className="text-[11px] sm:text-sm text-gray-400 shrink-0">/{targetQty.toLocaleString()}</span>
            <span className="text-[11px] sm:text-xs text-gray-300 ml-auto shrink-0">{targetPercent}%</span>
          </div>
          <div className="h-1.5 bg-gray-700 rounded-full overflow-hidden mb-0.5 shrink-0"><div className="h-full rounded-full" style={{ width: `${Math.min(100, targetPercent)}%`, backgroundColor: barColor }} /></div>
          <div className="text-[10px] text-gray-400 mb-0 truncate shrink-0">
            Good {goodQty.toLocaleString()} · NG {ngQty.toLocaleString()}
            {showWoPlan && (
              <span className="text-gray-300"> · WO plan {actualQty.toLocaleString()}/{planQty.toLocaleString()} ({progressPercent}%)</span>
            )}
          </div>
          {woList.length > 1 && (
            <div className="mb-1.5 rounded-lg border border-white/10 divide-y divide-white/5 shrink-0">
              {woList.map((w) => {
                const a = woActual(w);
                const p = woPlan(w);
                const pct = p > 0 ? Math.round((a / p) * 1000) / 10 : 0;
                return (
                  <div key={w.woNumber || `${w.productCode}`} className="flex items-center gap-2 px-2 py-0.5">
                    <span className={`w-2 h-2 rounded-full shrink-0 ${w.status === 'completed' ? 'bg-gray-500' : w.status === 'paused' ? 'bg-yellow-500' : 'bg-green-500'}`} />
                    <span className="text-[11px] text-gray-300 truncate flex-1">{w.woNumber} · {w.productCode}{w.model ? ` (${w.model})` : ''}</span>
                    <span className="text-[11px] tabular-nums text-gray-400 shrink-0">{a.toLocaleString()}/{p.toLocaleString()}</span>
                    <span className="text-[11px] text-gray-300 shrink-0 w-12 text-right">{pct}%</span>
                  </div>
                );
              })}
            </div>
          )}
          {targetQty > 0 && (
            <div className="text-[10px] mb-0.5 truncate shrink-0">
              🎯 Target <b className="text-white">{targetQty.toLocaleString()}</b>
              {expectedNow != null && <span className="text-gray-400"> · expected by now {expectedNow.toLocaleString()}</span>}
              {paceDelta != null && <b className={paceClass}> · {paceDelta >= 0 ? 'ahead' : 'behind'} {Math.abs(paceDelta).toLocaleString()}</b>}
            </div>
          )}
        </>
      ) : (
        <div className="text-xs text-gray-400 mb-1.5 shrink-0">No active WO · Scans {stats.totalScans ?? 0} · NG {stats.totalNg ?? 0}</div>
      )}
      <div className="ws-oee-row flex flex-row items-center gap-2 sm:gap-3 px-1 mb-1.5 shrink-0 w-full min-w-0">
        <Donut value={oeeVal} size={80} stroke={9} color={oeeColor} label={`${oeeVal}%`} labelClass="ws-donut-label text-base" className="ws-donut" />
        <div className="w-full flex-1 min-w-0 flex flex-col gap-1.5">
          <div className="ws-metric flex items-center gap-1.5"><span className="text-[10px] text-gray-400 w-[76px] sm:w-20 shrink-0 truncate">OTR · {WORLD_CLASS.availability}%</span><div className="relative flex-1 min-w-0 h-3 bg-gray-700 rounded-full"><div className="h-full rounded-full" style={{ width: `${Math.min(100, availVal)}%`, backgroundColor: wcTextColor(availVal, WORLD_CLASS.availability, theme) }} /><div className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-white/70" style={{ left: `${WORLD_CLASS.availability}%` }} /></div><b className="text-[10px] w-8 text-right shrink-0" style={{ color: wcTextColor(availVal, WORLD_CLASS.availability, theme) }}>{availVal}%</b></div>
          <div className="ws-metric flex items-center gap-1.5" title={stats.speedPerformance != null ? `Shift Performance: ${perfVal}% · Run-time Speed Performance: ${stats.speedPerformance}%` : `Shift Performance: ${perfVal}%`}><span className="text-[10px] text-gray-400 w-[76px] sm:w-20 shrink-0 truncate">PER · {WORLD_CLASS.performance}%</span><div className="relative flex-1 min-w-0 h-3 bg-gray-700 rounded-full"><div className="h-full rounded-full" style={{ width: `${Math.min(100, perfVal)}%`, backgroundColor: wcTextColor(perfVal, WORLD_CLASS.performance, theme) }} /><div className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-white/70" style={{ left: `${WORLD_CLASS.performance}%` }} /></div><b className="text-[10px] w-8 text-right shrink-0" style={{ color: wcTextColor(perfVal, WORLD_CLASS.performance, theme) }}>{perfVal}%</b></div>
          <div className="ws-metric flex items-center gap-1.5"><span className="text-[10px] text-gray-400 w-[76px] sm:w-20 shrink-0 truncate">QR · {WORLD_CLASS.quality}%</span><div className="relative flex-1 min-w-0 h-3 bg-gray-700 rounded-full"><div className="h-full rounded-full" style={{ width: `${Math.min(100, qualVal)}%`, backgroundColor: wcTextColor(qualVal, WORLD_CLASS.quality, theme) }} /><div className="absolute top-[-2px] bottom-[-2px] w-[2px] bg-white/70" style={{ left: `${WORLD_CLASS.quality}%` }} /></div><b className="text-[10px] w-8 text-right shrink-0" style={{ color: wcTextColor(qualVal, WORLD_CLASS.quality, theme) }}>{qualVal}%</b></div>
        </div>
      </div>
      <div className="ws-chart flex-1 min-h-0 flex flex-col w-full">
        <HourlyChart hourlyData={ws.hourlyData} shift={meta?.shift} dailyTarget={ws.dailyTarget} hourTargets={ws.hourTargets} stale={ws.hourlyStale} />
      </div>
      <DowntimeSection ws={ws} stats={stats} />
      {topNg.length > 0 && <div className="text-[10px] text-gray-400 mt-auto pt-1 border-t border-white/10 truncate shrink-0 w-full">{topNg.map((ng) => `${ng.category} x${ng.qty}`).join(' · ')}</div>}
    </div>
  );
}
