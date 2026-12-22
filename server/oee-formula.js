// Unified OEE calculation and live-workstation sanitization module.
// Single source of truth used by live aggregator (server/index.js) and
// daily/periodic report pipeline (capture, aggregate, kpi).

export const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export const round1 = (v) => Math.round(num(v) * 10) / 10;
export const clampPct = (v) => Math.max(0, Math.min(100, num(v)));

export function toMin(value) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(value || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function isNonProductionWorkstation(ws) {
  const id = String(ws?.workstationId ?? '').trim().toUpperCase();
  const name = String(ws?.workstationName ?? ws?.name ?? '').trim().toUpperCase();
  return (
    id === 'WS-UNKNOWN' ||
    id === 'UNKNOWN' ||
    id === 'DESKTOP7G4HA' ||
    name === 'UNKNOWN WORKSTATION' ||
    name === 'UNKNOWN' ||
    name.startsWith('UNKNOWN WORKSTATION') ||
    name.includes('INCL-SHOPFLOOR')
  );
}

// Compute shift net minutes and elapsed net minutes at `now` (supports overnight shifts).
export function computeShiftTiming(shift, now = new Date(), plannedDtMin = 0) {
  const start = toMin(shift?.start ?? '08:00') ?? 480;
  const end = toMin(shift?.end ?? '17:00') ?? 1020;
  const overnight = end <= start;
  const span = overnight ? (1440 - start + end) : (end - start);

  const toOffset = (v) => (overnight ? ((v - start + 1440) % 1440) : (v - start));
  const breaks = (Array.isArray(shift?.breaks) ? shift.breaks : [])
    .map((b) => {
      const from = toMin(b?.from);
      const to = toMin(b?.to);
      if (from == null || to == null) return null;
      const relFrom = toOffset(from);
      let relTo = toOffset(to);
      if (relTo <= relFrom) relTo += 1440;
      return { from: relFrom, to: relTo };
    })
    .filter(Boolean)
    .filter((b) => b.to > 0 && b.from < span);

  const totalBreak = breaks.reduce(
    (s, b) => s + Math.max(0, Math.min(span, b.to) - Math.max(0, b.from)),
    0,
  );

  // If explicit shift.netMinutes > 0, use it; else if breaks are configured, subtract breaks;
  // otherwise subtract plannedDtMin from shift span so planned breaks aren't penalized as downtime.
  const explicitNet = num(shift?.netMinutes);
  const netMinutes = explicitNet > 0
    ? explicitNet
    : breaks.length > 0
      ? Math.max(0, span - totalBreak)
      : Math.max(0, span - Math.max(0, num(plannedDtMin)));

  const nowMin = now.getHours() * 60 + now.getMinutes();
  let elapsed = nowMin - start;
  if (overnight && elapsed < 0) elapsed += 1440;
  elapsed = Math.max(0, Math.min(span, elapsed));

  const breakSoFar = breaks.length > 0
    ? breaks.reduce((s, b) => s + Math.max(0, Math.min(elapsed, b.to) - Math.max(0, b.from)), 0)
    : totalBreak > 0
      ? (elapsed / Math.max(1, span)) * totalBreak
      : Math.min(elapsed, Math.max(0, span - netMinutes) * (elapsed / Math.max(1, span)));

  const elapsedNet = Math.max(0, Math.min(netMinutes, elapsed - breakSoFar));
  const progressRatio = netMinutes > 0 ? Math.min(1, elapsedNet / netMinutes) : 0;

  return { span, netMinutes, elapsedNet, progressRatio };
}

// Reconcile actual / good / ng counters.
// Actual = max(Good + NG, totalScans, hourlySum) so WO switches mid-shift
// never lose previously recorded hourly shift output.
// Guarantees good + ng === actual when actual >= ng.
export function reconcileQuantities(ws, hourlyOverride = null) {
  const stats = ws?.todayStats || {};
  const wo = ws?.workOrder || {};
  const scans = Math.max(0, num(stats.totalScans ?? wo.scanCount));
  const ngStats = Math.max(0, num(stats.totalNg));
  const ngWo = Math.max(0, num(wo.ngCount));
  const ngBase = Math.max(ngStats, ngWo);

  const goodRaw = wo.goodQty == null ? Math.max(0, scans - ngStats) : Math.max(0, num(wo.goodQty));
  const woActual = Math.max(scans, goodRaw + ngBase);

  const hourly = Array.isArray(hourlyOverride) ? hourlyOverride : (Array.isArray(ws?.hourlyData) ? ws.hourlyData : []);
  const hourlyOutput = hourly.reduce((s, h) => s + Math.max(0, num(h?.output)), 0);
  const hourlyNg = hourly.reduce((s, h) => s + Math.max(0, num(h?.ng)), 0);

  const ng = Math.max(ngBase, hourlyNg);
  const actual = Math.max(woActual, hourlyOutput, ng);
  const good = Math.max(0, actual - ng);

  return { actual, good, ng, scans, hourlyOutput };
}

// Parse local or ISO timestamp safely.
export function parseTimestamp(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const s = String(value).trim();
  if (!s) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} /.test(s) ? s.replace(' ', 'T') : s;
  const d = new Date(normalized);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Rentang window dari satu objek shift ({start,end,breaks}) untuk tanggal
// yang memuat refDate (atau instance terakhir yang sudah berakhir).
export function shiftWindowRange(shift, refDate = new Date()) {
  const startMin = toMin(shift?.start) ?? 480;
  const endMin = toMin(shift?.end) ?? 1020;
  const overnight = endMin <= startMin;
  const spanMin = overnight ? (1440 - startMin + endMin) : (endMin - startMin);
  const day = new Date(refDate);
  day.setHours(0, 0, 0, 0);
  const candidates = [day, new Date(day.getTime() - 86400000)].map((d) => {
    const startAt = new Date(d);
    startAt.setMinutes(startMin);
    return { startAt, endAt: new Date(startAt.getTime() + spanMin * 60000) };
  });
  const containing = candidates.find((c) => refDate >= c.startAt && refDate < c.endAt);
  if (containing) return containing;
  const ended = candidates.filter((c) => c.endAt <= refDate).sort((a, b) => b.endAt - a.endAt);
  if (ended[0]) return ended[0];
  return candidates.sort((a, b) => a.startAt - b.startAt)[0];
}

// Bucket hourly ("HH:MM") yang awalnya di dalam window shift yang memuat refDate.
export function partitionHourlyByWindow(hourly, shift, refDate = new Date()) {
  const range = shiftWindowRange(shift, refDate);
  const list = Array.isArray(hourly) ? hourly : [];
  return list.filter((h) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(h?.hour || '').trim());
    if (!m) return false;
    const bucket = new Date(range.startAt);
    bucket.setHours(Number(m[1]), Number(m[2]), 0, 0);
    if (bucket < range.startAt) bucket.setDate(bucket.getDate() + 1);
    return bucket >= range.startAt && bucket < range.endAt;
  }).map((h) => ({ hour: String(h.hour), output: Math.max(0, num(h.output)), ng: Math.max(0, num(h.ng)) }));
}

function overlapMinutes(aStart, aEnd, bStart, bEnd) {
  return Math.max(0, (Math.min(aEnd, bEnd) - Math.max(aStart, bStart)) / 60000);
}

// Target keluaran ideal untuk irisan [rangeStart, rangeEnd] dihitung per segmen WO:
// rate WO dari idealCycleTimeSec-nya sendiri × menit irisan. Hasilnya menit KOTOR
// (span); pemanggil men-skala dengan rasio net/span window agar break tidak
// dihitung dua kali. Null bila data WO tidak lengkap (tanpa cycle/start).
export function segmentedTarget(ws, rangeStart, rangeEnd) {
  const list = (Array.isArray(ws?.workOrders) && ws.workOrders.length ? ws.workOrders : (ws?.workOrder ? [ws.workOrder] : []));
  if (!list.length || !(rangeStart instanceof Date) || !(rangeEnd instanceof Date)) return null;
  // Entri workOrders lama sering tanpa idealCycleTimeSec: pakai cycle header
  // (WO aktif, produk yang sama) sebagai cadangan agar segmen tetap terhitung.
  const headerCycle = num(ws?.workOrder?.idealCycleTimeSec);
  const segs = [];
  for (const w of list) {
    const cycle = num(w?.idealCycleTimeSec) || headerCycle;
    const start = parseTimestamp(w?.actualStartedAt || w?.startedAt);
    if (!(cycle > 0) || !start) return null;
    const end = parseTimestamp(w?.endedAt || w?.completedAt) || rangeEnd;
    segs.push({ start, end, cycle });
  }
  segs.sort((a, b) => a.start - b.start);
  let total = 0;
  let usedMin = 0;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    let segEnd = seg.end;
    const next = segs[i + 1];
    if (next && next.start > seg.start && segEnd > next.start) segEnd = next.start;
    const segStartMs = Math.max(seg.start.getTime(), rangeStart.getTime());
    const segEndMs = Math.min(segEnd.getTime(), rangeEnd.getTime());
    if (segEndMs <= segStartMs) continue;
    const mins = (segEndMs - segStartMs) / 60000;
    usedMin += mins;
    total += (mins * 60) / seg.cycle;
  }
  return usedMin > 0 ? total : null;
}

// Rasio menit net terhadap menit span untuk skala target segmen.
export function netRatioOfWindow(shift, netMinutes) {
  const startMin = toMin(shift?.start) ?? 480;
  const endMin = toMin(shift?.end) ?? 1020;
  const overnight = endMin <= startMin;
  const spanMin = overnight ? (1440 - startMin + endMin) : (endMin - startMin);
  const net = num(netMinutes) > 0 ? num(netMinutes) : computeShiftTiming(shift).netMinutes;
  return spanMin > 0 ? Math.min(1, net / spanMin) : 1;
}

// Total menit overlap event downtime berstempel waktu dengan sebuah rentang.
// Null bila tidak ada event berstempel untuk jenis itu (pemanggil memakai fallback statistik).
export function downtimeOverlapMin(events, kind, rangeStart, rangeEnd, nowCap = rangeEnd) {
  const list = Array.isArray(events) ? events : [];
  let total = 0;
  let found = false;
  for (const d of list) {
    if (!d) continue;
    const isPlanned = d.kind === 'planned';
    if (kind === 'planned' ? !isPlanned : isPlanned) continue;
    const start = parseTimestamp(d.startAt ?? d.start_at);
    if (!start) continue;
    found = true;
    const end = parseTimestamp(d.endAt ?? d.end_at) || nowCap;
    total += overlapMinutes(start, end, rangeStart, rangeEnd);
  }
  return found ? round1(total) : null;
}

// Include ongoing active unplanned downtime (endAt == null) up to `now`
// so live Availability reflects stoppages immediately instead of waiting for recovery.
export function computeEffectiveUnplannedDtMin(ws, now = new Date(), range = null) {
  let statsDt = Math.max(0, num(ws?.todayStats?.unplannedDtMin));
  // DT dalam satu window tidak mungkin melebihi panjang window itu sendiri
  // (counter client kadang korup, mis. 46.745 menit untuk satu shift).
  if (range?.startAt && range?.endAt) {
    const winMin = Math.max(0, (range.endAt.getTime() - range.startAt.getTime()) / 60000);
    const elapsedMin = Math.max(0, (now.getTime() - range.startAt.getTime()) / 60000);
    statsDt = Math.min(statsDt, winMin, elapsedMin);
  }
  const list = Array.isArray(ws?.allDowntimes) ? ws.allDowntimes : [];
  if (range) {
    const overlap = downtimeOverlapMin(list, 'unplanned', range.startAt, range.endAt, now);
    if (overlap !== null) return overlap;
  }
  let sumFromEvents = 0;

  for (const dt of list) {
    if (!dt || dt.kind === 'planned') continue;
    const explicit = dt.durationMin ?? dt.duration_min;
    const start = parseTimestamp(dt.startAt ?? dt.start_at);
    const end = parseTimestamp(dt.endAt ?? dt.end_at);
    if (typeof explicit === 'number' && Number.isFinite(explicit) && end) {
      sumFromEvents += Math.max(0, explicit);
    } else if (start) {
      const endMs = end ? end.getTime() : now.getTime();
      sumFromEvents += Math.max(0, (endMs - start.getTime()) / 60000);
    }
  }

  if (!list.some((d) => d && !(d.endAt ?? d.end_at)) && ws?.status === 'downtime' && ws?.downtimeDistribution?.[0]) {
    const start = parseTimestamp(ws.downtimeDistribution[0].startAt);
    if (start) {
      sumFromEvents += Math.max(0, (now.getTime() - start.getTime()) / 60000);
    }
  }

  return Math.round(Math.max(statsDt, sumFromEvents) * 10) / 10;
}

// Core unified OEE formula:
//   Availability (OTR) = clamp(0..100, (netMin - unplannedDtMin) / netMin * 100)
//   Performance  (PER) = clamp(0..100, actual / target * 100)
//   Quality      (QR)  = clamp(0..100, good / actual * 100)
//   OEE                = round1(clamp(0..100, (A * P * Q) / 10000))
// Also computes uncapped `achievement` and `speedPerformance` (actual vs expected output
// during actual operating time, separating speed loss from downtime loss).
export function computeOeeMetrics({
  netMin = 0,
  unplannedDtMin = 0,
  actual = 0,
  good = null,
  ng = 0,
  target = 0,
  fallback = null,
} = {}) {
  const safeActual = Math.max(0, num(actual));
  const safeNg = Math.max(0, num(ng));
  const safeGood = good == null
    ? Math.max(0, safeActual - safeNg)
    : Math.min(safeActual, Math.max(0, num(good)));
  const safeNet = Math.max(0, num(netMin));
  const safeDt = Math.max(0, num(unplannedDtMin));
  const safeTarget = Math.max(0, num(target));

  const availability = safeNet > 0
    ? round1(clampPct(((safeNet - safeDt) / safeNet) * 100))
    : round1(clampPct(fallback?.availability ?? 0));

  const performance = safeTarget > 0
    ? round1(clampPct((safeActual / safeTarget) * 100))
    : round1(clampPct(fallback?.performance ?? 0));

  const quality = safeActual > 0
    ? round1(clampPct((safeGood / safeActual) * 100))
    : (fallback?.quality != null ? round1(clampPct(fallback.quality)) : 0);

  const oee = round1(clampPct((availability * performance * quality) / 10000));

  const operatingMin = Math.max(0, safeNet - safeDt);
  const operatingTarget = safeNet > 0 && safeTarget > 0
    ? safeTarget * (operatingMin / safeNet)
    : safeTarget;
  const speedPerformance = operatingTarget > 0
    ? round1(clampPct((safeActual / operatingTarget) * 100))
    : performance;

  const achievement = safeTarget > 0 ? round1((safeActual / safeTarget) * 100) : null;

  return {
    availability,
    performance,
    quality,
    oee,
    achievement,
    speedPerformance,
    operatingMin: Math.round(operatingMin * 10) / 10,
  };
}

function isSameShiftDay(lastSeen, shift, now) {
  const ls = parseTimestamp(lastSeen);
  if (!ls) return true;
  const startMin = toMin(shift?.start ?? '08:00') ?? 480;
  const endMin = toMin(shift?.end ?? '17:00') ?? 1020;
  const overnight = endMin <= startMin;
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  if (overnight && now.getHours() * 60 + now.getMinutes() < endMin + 60) {
    day.setDate(day.getDate() - 1);
  }
  const shiftStart = new Date(day);
  shiftStart.setMinutes(startMin - 15);
  return ls.getTime() >= shiftStart.getTime();
}

// Sanitize a single live workstation object for the board:
// - Keeps snapshot data intact (only enforces A*P*Q consistency if OEE is invalid)
// - For live data from today's shift, aligns OEE to shift progress & active downtime
// - For stale offline data from an earlier day, evaluates against full shift target
export function sanitizeWorkstationOee(ws, { shift = null, dailyTarget = 0, now = new Date() } = {}) {
  if (!ws || typeof ws !== 'object') return ws;
  const stats = ws.todayStats || {};
  let target = num(ws.dailyTarget) > 0 ? num(ws.dailyTarget) : num(dailyTarget);
  let qty = reconcileQuantities(ws);

  if (ws.isSnapshot) {
    const a = round1(clampPct(stats.availability ?? ws.workOrder?.availability ?? 0));
    const p = round1(clampPct(stats.performance ?? ws.workOrder?.performance ?? 0));
    const q = round1(clampPct(stats.quality ?? ws.workOrder?.quality ?? 0));
    const oee = stats.oee != null ? round1(clampPct(stats.oee)) : round1((a * p * q) / 10000);
    return {
      ...ws,
      dailyTarget: target,
      todayStats: { ...stats, oee, availability: a, performance: p, quality: q },
      oeeDerived: false,
    };
  }

  const timing = computeShiftTiming(shift, now, stats.plannedDtMin);
  const sameDay = isSameShiftDay(ws.lastSeen, shift, now);
  // Mode multi-shift: actual/DT/target dipartisi per window shift berjalan
  // (shift.windows berisi >1 window; shift yang diterima adalah window aktif).
  const multiShift = Array.isArray(shift?.windows) && shift.windows.length > 1;
  const refDate = parseTimestamp(ws.lastSeen) || now;
  const winRange = multiShift ? shiftWindowRange(shift, refDate) : null;
  let hourlyStale = false;
  if (multiShift) {
    const hasHourly = Array.isArray(ws.hourlyData) && ws.hourlyData.length > 0;
    if (hasHourly) {
      // Actual shift HANYA dari bucket jam window ini. Counter header bersifat
      // kumulatif harian, jadi saat shift baru mulai (belum ada record) kartu
      // harus 0, bukan membawa angka shift sebelumnya.
      const winHourly = partitionHourlyByWindow(ws.hourlyData, shift, refDate);
      const winOut = winHourly.reduce((s, h) => s + Math.max(0, num(h.output)), 0);
      const winNg = winHourly.reduce((s, h) => s + Math.max(0, num(h.ng)), 0);
      // Guard hourly basi: aplikasi shopfloor tidak mereset hourly saat ganti
      // hari, sehingga deret kemarin terbaca sebagai output hari ini. Bila
      // hourly window jauh melebihi counter WO yang mulai hari itu, buang
      // hourly dan pakai counter WO.
      // Cutoff harian 05:59: 00:00-05:59 masih milik hari produksi sebelumnya.
      const dayKey = (d) => {
        const x = new Date(d);
        if (x.getHours() * 60 + x.getMinutes() < 360) x.setDate(x.getDate() - 1);
        return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
      };
      const list = Array.isArray(ws.workOrders) && ws.workOrders.length ? ws.workOrders : [];
      const startedToday = (w) => { const st = parseTimestamp(w?.actualStartedAt || w?.startedAt); return Boolean(st) && dayKey(st) === dayKey(winRange.startAt); };
      const todaysList = list.filter(startedToday);
      // Header hanya dipakai bila WO-nya tidak ada di daftar (header hulu bisa agregat).
      const headerInList = todaysList.some((w) => String(w?.woNumber || '') === String(ws.workOrder?.woNumber || ''));
      const todays = headerInList || !startedToday(ws.workOrder) ? todaysList : [...todaysList, ws.workOrder];
      const woToday = todays.reduce((s, w) => s + Math.max(0, num(w.scanCount), num(w.goodQty) + num(w.ngCount)), 0);
      hourlyStale = todays.length > 0 && winOut > woToday + Math.max(60, woToday * 0.5);
      if (hourlyStale) {
        const ngToday = todays.reduce((s, w) => s + Math.max(0, num(w.ngCount)), 0);
        qty = { actual: woToday, good: Math.max(0, woToday - ngToday), ng: ngToday, scans: woToday, hourlyOutput: 0 };
      } else {
        const winActual = Math.max(winOut, winNg);
        qty = { actual: winActual, good: Math.max(0, winActual - winNg), ng: winNg, scans: winActual, hourlyOutput: winOut };
      }
    }
  }
  const effectiveDt = computeEffectiveUnplannedDtMin(ws, now, winRange);

  // Use elapsed shift net minutes when live & in current shift; full shift net minutes if stale/past day.
  let denomMin = sameDay && timing.elapsedNet >= 1 ? timing.elapsedNet : timing.netMinutes;
  let expectedTarget = sameDay && timing.elapsedNet >= 1 && target > 0
    ? Math.max(1, target * (timing.elapsedNet / Math.max(1, timing.netMinutes)))
    : target;
  // Target per jam SEMUA window (chart harian 06–21) = kapasitas IDEAL per jam
  // penuh (tidak dipotong batas WO): menit net jam itu × 60 / ideal cycle.
  // Jam istirahat otomatis turun (tea 15 mnt -> 164, lunch 30 mnt -> 109).
  const hourTargets = {};
  if (multiShift) {
    const baseTarget = num(ws.dailyTarget) > 0 ? num(ws.dailyTarget) : num(dailyTarget);
    const cycle = num(ws.workOrder?.idealCycleTimeSec);
    for (const w of shift.windows) {
      const r = shiftWindowRange(w, refDate);
      const netMinW = num(w.netMinutes) > 0 ? num(w.netMinutes) : computeShiftTiming(w).netMinutes;
      const fallbackW = baseTarget > 0 ? baseTarget * (netMinW / 450) : 0;
      const breaks = [];
      for (const b of (w.breaks || [])) {
        const from = toMin(b?.from); const to = toMin(b?.to);
        if (from == null || to == null) continue;
        const start = new Date(r.startAt); start.setHours(Math.floor(from / 60), from % 60, 0, 0);
        if (start < r.startAt) start.setDate(start.getDate() + 1);
        let dur = to - from; if (dur <= 0) dur += 1440;
        breaks.push({ start, end: new Date(start.getTime() + dur * 60000) });
      }
      for (let t = r.startAt.getTime(); t < r.endAt.getTime(); t += 3600000) {
        const hStart = new Date(t);
        const hEnd = new Date(Math.min(t + 3600000, r.endAt.getTime()));
        const label = `${String(hStart.getHours()).padStart(2, '0')}:00`;
        if (hourTargets[label] != null) continue;
        const breakMin = breaks.reduce((s, br) => s + Math.max(0, (Math.min(hEnd, br.end) - Math.max(hStart, br.start)) / 60000), 0);
        const netMinH = Math.max(0, (hEnd.getTime() - hStart.getTime()) / 60000 - breakMin);
        hourTargets[label] = cycle > 0
          ? Math.round((netMinH * 60) / cycle)
          : Math.round(fallbackW * (netMinH / Math.max(1, netMinW)));
      }
    }
  }

  if (multiShift) {
    const windowNet = num(shift.netMinutes) > 0 ? num(shift.netMinutes) : timing.netMinutes;
    const netRatio = netRatioOfWindow(shift, windowNet);
    // Baseline 450 = net shift Regular lama (08:00–17:00, breaks 90 mnt) asal
    // target harian diturunkan (mis. 1635 untuk ideal cycle 16,5 dtk).
    const fullSegTarget = segmentedTarget(ws, winRange.startAt, winRange.endAt);
    const fullWindowTarget = fullSegTarget != null
      ? Math.round(fullSegTarget * netRatio)
      : (target > 0 ? Math.round(target * (windowNet / 450)) : target);
    const toTime = sameDay ? new Date(Math.min(now.getTime(), winRange.endAt.getTime())) : winRange.endAt;
    const segExpected = segmentedTarget(ws, winRange.startAt, toTime);
    expectedTarget = segExpected != null
      ? Math.round(segExpected * netRatio)
      : (sameDay && timing.elapsedNet >= 1 && fullWindowTarget > 0
        ? Math.max(1, Math.round(fullWindowTarget * (timing.elapsedNet / windowNet)))
        : fullWindowTarget);
    denomMin = sameDay && timing.elapsedNet >= 1 ? timing.elapsedNet : windowNet;
    target = fullWindowTarget;
  }

  // Guard: if target is 0 or very early (< 5 min elapsed with 0 output), fall back safely
  if (expectedTarget <= 0 || (sameDay && timing.elapsedNet < 5 && qty.actual === 0)) {
    const fallbackOee = computeOeeMetrics({
      netMin: denomMin,
      unplannedDtMin: effectiveDt,
      actual: qty.actual,
      good: qty.good,
      ng: qty.ng,
      target: expectedTarget,
      fallback: stats,
    });
    return {
      ...ws,
      ...(multiShift ? { hourTargets } : {}),
      ...(hourlyStale ? { hourlyData: [], hourlyStale: true } : {}),
      dailyTarget: target,
      todayStats: {
        ...stats,
        totalScans: Math.max(num(stats.totalScans), qty.actual),
        totalNg: qty.ng,
        goodQty: qty.good,
        unplannedDtMin: Math.max(num(stats.unplannedDtMin), Math.round(effectiveDt)),
        availability: fallbackOee.availability,
        performance: fallbackOee.performance,
        quality: fallbackOee.quality,
        oee: fallbackOee.oee,
        speedPerformance: fallbackOee.speedPerformance,
      },
      oeeDerived: false,
    };
  }

  const metrics = computeOeeMetrics({
    netMin: denomMin,
    unplannedDtMin: effectiveDt,
    actual: qty.actual,
    good: qty.good,
    ng: qty.ng,
    target: expectedTarget,
    fallback: stats,
  });

  return {
    ...ws,
    ...(multiShift ? { hourTargets } : {}),
    ...(hourlyStale ? { hourlyData: [], hourlyStale: true } : {}),
    dailyTarget: target,
    todayStats: {
      ...stats,
      totalScans: multiShift ? qty.actual : Math.max(num(stats.totalScans), qty.actual),
      totalNg: qty.ng,
      goodQty: qty.good,
      unplannedDtMin: multiShift ? Math.round(effectiveDt) : Math.max(num(stats.unplannedDtMin), Math.round(effectiveDt)),
      availability: metrics.availability,
      performance: metrics.performance,
      quality: metrics.quality,
      oee: metrics.oee,
      speedPerformance: metrics.speedPerformance,
    },
    oeeDerived: true,
  };
}

// Sanitize an entire OEE payload:
// - Filters non-production/placeholder workstations from summary metrics
// - Computes sanitized per-workstation OEE and production-only summary
export function sanitizeOeePayload(raw = {}, { shift = null, dailyTargetFor = () => 0, now = new Date() } = {}) {
  const list = Array.isArray(raw) ? raw : (Array.isArray(raw?.workstations) ? raw.workstations : []);
  const sanitized = list.map((ws) => {
    const modelTarget = dailyTargetFor(ws?.workOrder?.model || ws?.workstationId);
    return sanitizeWorkstationOee(ws, { shift, dailyTarget: modelTarget, now });
  });

  const prod = sanitized.filter((ws) => !isNonProductionWorkstation(ws));
  const onlineCount = prod.filter((w) => w.isOnline).length;
  const multiShift = Array.isArray(shift?.windows) && shift.windows.length > 1;
  const totalScans = prod.reduce((s, w) => s + (multiShift ? num(w.todayStats?.totalScans) : Math.max(num(w.todayStats?.totalScans), reconcileQuantities(w).actual)), 0);
  const totalNg = prod.reduce((s, w) => s + (multiShift ? num(w.todayStats?.totalNg) : reconcileQuantities(w).ng), 0);
  const averageOee = prod.length
    ? round1(prod.reduce((s, w) => s + num(w.todayStats?.oee), 0) / prod.length)
    : 0;

  return {
    ...(Array.isArray(raw) ? {} : raw),
    ok: raw?.ok ?? true,
    timestamp: raw?.timestamp || now.toISOString(),
    workstations: sanitized,
    summary: {
      totalWorkstations: prod.length,
      onlineCount,
      offlineCount: prod.length - onlineCount,
      totalScans,
      totalNg,
      averageOee,
    },
  };
}
