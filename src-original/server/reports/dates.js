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

export function shiftWindow(shift, now = new Date(), graceMin = 10) {
  const startMin = toMin(shift?.start) ?? 480;
  const endMin = toMin(shift?.end) ?? 1020;
  const grace = Math.max(0, Number(graceMin) || 0);
  const overnight = endMin <= startMin;
  const day = startOfLocalDay(now);
  const nowMs = now.getTime();

  if (!overnight) {
    const startAt = atMinutes(day, startMin);
    const endAt = atMinutes(day, endMin);
    const captureUntil = atMinutes(day, endMin + grace);
    if (nowMs >= startAt.getTime() && nowMs <= captureUntil.getTime()) {
      return { active: true, productionDate: fmtLocalDate(day), startAt, endAt, captureUntil };
    }
    return { active: false, productionDate: fmtLocalDate(day), startAt, endAt, captureUntil };
  }

  const todayStart = atMinutes(day, startMin);
  const todayEnd = atMinutes(day, endMin + 1440);
  const todayUntil = atMinutes(day, endMin + 1440 + grace);
  if (nowMs >= todayStart.getTime() && nowMs <= todayUntil.getTime()) {
    return { active: true, productionDate: fmtLocalDate(day), startAt: todayStart, endAt: todayEnd, captureUntil: todayUntil };
  }

  const prev = addDays(day, -1);
  const prevStart = atMinutes(prev, startMin);
  const prevEnd = atMinutes(day, endMin);
  const prevUntil = atMinutes(day, endMin + grace);
  if (nowMs >= prevStart.getTime() && nowMs <= prevUntil.getTime()) {
    return { active: true, productionDate: fmtLocalDate(prev), startAt: prevStart, endAt: prevEnd, captureUntil: prevUntil };
  }

  return {
    active: false,
    productionDate: fmtLocalDate(day),
    startAt: todayStart,
    endAt: todayEnd,
    captureUntil: todayUntil,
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
