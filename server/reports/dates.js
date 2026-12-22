const DAY_MS = 24 * 60 * 60 * 1000;

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function toMin(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function startOfLocalDay(d = new Date()) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function addDays(d, n) {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}

export function atMinutes(day, minutes) {
  const x = startOfLocalDay(day);
  x.setMinutes(minutes);
  return x;
}

export function fmtLocalDate(d = new Date()) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseLocalDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const x = new Date(y, mo - 1, d);
  if (x.getFullYear() !== y || x.getMonth() !== mo - 1 || x.getDate() !== d) return null;
  return x;
}

export function netMinutesOfWindow(win) {
  const explicit = Number(win?.netMinutes) || 0;
  if (explicit > 0) return explicit;
  const startMin = toMin(win?.start) ?? 480;
  const endMin = toMin(win?.end) ?? 1020;
  const overnight = endMin <= startMin;
  const span = overnight ? (1440 - startMin + endMin) : (endMin - startMin);
  const toOffset = (v) => (overnight ? ((v - startMin + 1440) % 1440) : (v - startMin));
  let totalBreak = 0;
  for (const b of (win?.breaks || [])) {
    const from = toMin(b?.from);
    const to = toMin(b?.to);
    if (from == null || to == null) continue;
    const relFrom = toOffset(from);
    let relTo = toOffset(to);
    if (relTo <= relFrom) relTo += 1440;
    totalBreak += Math.max(0, Math.min(span, relTo) - Math.max(0, relFrom));
  }
  return Math.max(0, span - totalBreak);
}

function windowInstance(win, day, graceMin) {
  const startMin = toMin(win?.start) ?? 480;
  const endMin = toMin(win?.end) ?? 1020;
  const overnight = endMin <= startMin;
  const startAt = atMinutes(day, startMin);
  const endAt = atMinutes(day, endMin + (overnight ? 1440 : 0));
  const captureUntil = new Date(endAt.getTime() + Math.max(0, Number(graceMin) || 0) * 60000);
  return { startAt, endAt, captureUntil, productionDate: fmtLocalDate(day), overnight };
}

function normalizeWindows(shift) {
  const norm = (w, i) => ({
    id: String(w?.id ?? i + 1),
    label: w?.label || w?.name || '',
    start: w?.start,
    end: w?.end,
    breaks: Array.isArray(w?.breaks) ? w.breaks : [],
    netMinutes: Number(w?.netMinutes) || 0,
  });
  if (Array.isArray(shift?.windows) && shift.windows.length) return shift.windows.map(norm);
  return [norm(shift || {}, 0)];
}

function withWindowMeta(inst, win, multi) {
  const out = { ...inst, shiftId: win.id, shiftLabel: win.label, multiShift: multi, breaks: win.breaks };
  // shiftNetMin hanya dipasang untuk mode multi-window / window ber-net eksplisit,
  // agar jalur legacy (tanpa net eksplisit) tetap memakai fallback span - plannedDt.
  if (multi || Number(win.netMinutes) > 0) out.shiftNetMin = netMinutesOfWindow(win);
  return out;
}

export function shiftWindow(shift, now = new Date(), graceMin = 10) {
  const windows = normalizeWindows(shift);
  const multi = windows.length > 1;
  const day = startOfLocalDay(now);
  // Grace shift sebelumnya bisa beririsan dengan awal shift berikutnya:
  // pilih window yang paling baru dimulai agar shift baru langsung tercatat.
  const matches = [];
  for (const win of windows) {
    for (const d of [day, addDays(day, -1)]) {
      const inst = windowInstance(win, d, graceMin);
      if (now.getTime() >= inst.startAt.getTime() && now.getTime() <= inst.captureUntil.getTime()) {
        matches.push({ win, inst });
      }
    }
  }
  if (matches.length) {
    matches.sort((a, b) => b.inst.startAt.getTime() - a.inst.startAt.getTime());
    return { active: true, ...withWindowMeta(matches[0].inst, matches[0].win, multi) };
  }
  const first = windows[0];
  return { active: false, ...withWindowMeta(windowInstance(first, day, graceMin), first, multi) };
}

/** Window yang sedang berjalan, atau yang paling baru berakhir (untuk pace/meta board). */
export function resolveCurrentWindow(shift, now = new Date(), graceMin = 10) {
  const windows = normalizeWindows(shift);
  const hit = shiftWindow(shift, now, graceMin);
  if (hit.active) {
    const win = windows.find((w) => w.id === hit.shiftId) || windows[0];
    return {
      window: win, active: true, productionDate: hit.productionDate,
      startAt: hit.startAt, endAt: hit.endAt, shiftId: win.id, shiftLabel: win.label,
      netMinutes: netMinutesOfWindow(win),
    };
  }
  const day = startOfLocalDay(now);
  const candidates = [];
  for (const win of windows) {
    for (const d of [addDays(day, -1), day]) candidates.push({ win, ...windowInstance(win, d, graceMin) });
  }
  const ended = candidates.filter((c) => c.endAt.getTime() <= now.getTime()).sort((a, b) => b.endAt - a.endAt);
  const upcoming = candidates.filter((c) => c.startAt.getTime() > now.getTime()).sort((a, b) => a.startAt - b.startAt);
  const chosen = ended[0] || upcoming[0] || candidates[0];
  return {
    window: chosen.win, active: false, productionDate: chosen.productionDate,
    startAt: chosen.startAt, endAt: chosen.endAt, shiftId: chosen.win.id, shiftLabel: chosen.win.label,
    netMinutes: netMinutesOfWindow(chosen.win),
  };
}

export function isoWeekNumber(date) {
  const d = startOfLocalDay(date);
  const day = (d.getDay() + 6) % 7;
  const monday = addDays(d, -day);
  const thursday = addDays(monday, 3);
  const yearStart = new Date(thursday.getFullYear(), 0, 1);
  const diff = Math.round((thursday - yearStart) / DAY_MS);
  return Math.floor(diff / 7) + 1;
}

export function fmtShortDate(date) {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDayName(date) {
  return date.toLocaleDateString('en-GB', { weekday: 'short' });
}

export function fmtMonthLabel(date) {
  return date.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

export function resolvePeriod(kind, dateStr, now = new Date()) {
  const base = parseLocalDate(dateStr) || startOfLocalDay(now);
  if (kind === 'monthly') {
    const start = new Date(base.getFullYear(), base.getMonth(), 1);
    const end = new Date(base.getFullYear(), base.getMonth() + 1, 0);
    return {
      kind: 'monthly',
      start: fmtLocalDate(start),
      end: fmtLocalDate(end),
      label: fmtMonthLabel(start),
      startDate: start,
      endDate: end,
    };
  }
  const day = (base.getDay() + 6) % 7;
  const start = addDays(base, -day);
  const end = addDays(start, 6);
  return {
    kind: 'weekly',
    start: fmtLocalDate(start),
    end: fmtLocalDate(end),
    label: `W${isoWeekNumber(start)} · ${fmtShortDate(start)} – ${fmtShortDate(end)}`,
    startDate: start,
    endDate: end,
  };
}

export function datesBetween(startStr, endStr) {
  const start = parseLocalDate(startStr);
  const end = parseLocalDate(endStr);
  if (!start || !end) return [];
  const out = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(fmtLocalDate(d));
  return out;
}
