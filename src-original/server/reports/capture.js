import { shiftWindow } from './dates.js';

export const REPORT_WORKSTATIONS = [
  { id: 'SA', name: 'ASSEMBLY LINE', match: /assembly\s*line/i },
  { id: 'FG', name: 'FINAL INSPECTION', match: /final\s*inspection/i },
];

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

const maxNum = (a, b) => Math.max(num(a), num(b));

function parseArray(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function canonicalId(ws) {
  const id = String(ws?.workstationId || '').trim().toUpperCase();
  const direct = REPORT_WORKSTATIONS.find((s) => s.id === id);
  if (direct) return direct.id;
  const name = `${ws?.workstationName || ''} ${ws?.name || ''}`;
  const byName = REPORT_WORKSTATIONS.find((s) => s.match.test(name));
  return byName?.id || null;
}

function normalizeHourly(value) {
  return parseArray(value)
    .filter((h) => h && h.hour)
    .map((h) => ({
      hour: String(h.hour),
      output: Math.max(0, num(h.output)),
      ng: Math.max(0, num(h.ng)),
    }));
}

function normalizeDowntime(value) {
  return parseArray(value)
    .filter((d) => d && typeof d === 'object')
    .map((d) => {
      const startAt = d.startAt ?? d.start_at ?? null;
      const endAt = d.endAt ?? d.end_at ?? null;
      let durationMin = num(d.durationMin ?? d.duration_min);
      if (!durationMin && startAt && endAt) {
        const diff = (new Date(endAt) - new Date(startAt)) / 60000;
        if (Number.isFinite(diff)) durationMin = Math.max(0, Math.round(diff));
      }
      return {
        category: String(d.categoryName ?? d.category ?? 'Unknown'),
        kind: d.kind === 'planned' ? 'planned' : 'unplanned',
        durationMin: Math.max(0, Math.round(durationMin)),
        startAt,
        endAt,
      };
    });
}

function normalizeNg(value) {
  return parseArray(value)
    .filter((n) => n && typeof n === 'object')
    .map((n) => ({
      category: String(n.category ?? n.categoryName ?? 'Unknown'),
      qty: Math.max(0, num(n.qty ?? n.quantity ?? n.count)),
    }));
}

function normalizeWorkOrders(ws) {
  const wo = ws?.workOrder;
  const list = Array.isArray(ws?.workOrders) && ws.workOrders.length > 0
    ? ws.workOrders
    : wo?.woNumber
      ? [wo]
      : [];
  return list
    .filter((w) => w && typeof w === 'object')
    .map((w) => ({
      woNumber: w.woNumber ?? null,
      productCode: w.productCode ?? null,
      productName: w.productName ?? null,
      model: w.model ?? null,
      status: w.status ?? null,
      planQty: num(w.planQty),
      scanCount: num(w.scanCount),
      ngCount: num(w.ngCount),
      goodQty: num(w.goodQty),
      startedAt: w.startedAt ?? null,
      endedAt: w.endedAt ?? null,
    }));
}

function mergeHourly(prev, next) {
  const map = new Map();
  for (const h of [...normalizeHourly(prev), ...normalizeHourly(next)]) {
    const old = map.get(h.hour);
    map.set(h.hour, old
      ? { hour: h.hour, output: Math.max(old.output, h.output), ng: Math.max(old.ng, h.ng) }
      : h);
  }
  return [...map.values()].sort((a, b) => a.hour.localeCompare(b.hour));
}

function mergeDowntime(prev, next) {
  const map = new Map();
  for (const d of [...normalizeDowntime(prev), ...normalizeDowntime(next)]) {
    const key = `${d.category}|${d.kind}|${d.startAt || ''}`;
    const old = map.get(key);
    if (!old) {
      map.set(key, d);
      continue;
    }
    map.set(key, {
      ...old,
      durationMin: Math.max(old.durationMin, d.durationMin),
      endAt: d.endAt || old.endAt,
    });
  }
  return [...map.values()];
}

function mergeNg(prev, next) {
  const map = new Map();
  for (const n of [...normalizeNg(prev), ...normalizeNg(next)]) {
    map.set(n.category, { category: n.category, qty: Math.max(num(map.get(n.category)?.qty), n.qty) });
  }
  return [...map.values()];
}

function mergeWorkOrders(prev, next) {
  const map = new Map();
  for (const w of [...parseArray(prev), ...parseArray(next)]) {
    const key = w.woNumber || w.productCode || JSON.stringify(w);
    const old = map.get(key);
    if (!old) {
      map.set(key, w);
      continue;
    }
    map.set(key, {
      ...old,
      ...w,
      planQty: Math.max(num(old.planQty), num(w.planQty)),
      scanCount: Math.max(num(old.scanCount), num(w.scanCount)),
      ngCount: Math.max(num(old.ngCount), num(w.ngCount)),
      goodQty: Math.max(num(old.goodQty), num(w.goodQty)),
      endedAt: w.endedAt || old.endedAt || null,
    });
  }
  return [...map.values()];
}

export function mergeDraft(existing, incoming) {
  if (!existing) return incoming;
  const actual = maxNum(existing.actual_qty, incoming.actual_qty);
  const ng = maxNum(existing.ng_qty, incoming.ng_qty);
  const good = Math.max(maxNum(existing.good_qty, incoming.good_qty), actual - ng);
  const hourly = mergeHourly(existing.hourly_json, incoming.hourly_json);
  return {
    ...incoming,
    work_order_no: incoming.work_order_no || existing.work_order_no,
    product_code: incoming.product_code || existing.product_code,
    model: incoming.model || existing.model,
    operator_name: incoming.operator_name || existing.operator_name,
    shift_name: incoming.shift_name || existing.shift_name,
    plan_qty: num(incoming.plan_qty) || num(existing.plan_qty),
    target_qty: num(incoming.target_qty) || num(existing.target_qty),
    actual_qty: actual,
    good_qty: good,
    ng_qty: ng,
    scans: maxNum(existing.scans, incoming.scans),
    oee: num(incoming.oee),
    availability: num(incoming.availability),
    performance: num(incoming.performance),
    quality: num(incoming.quality),
    planned_dt_min: maxNum(existing.planned_dt_min, incoming.planned_dt_min),
    unplanned_dt_min: maxNum(existing.unplanned_dt_min, incoming.unplanned_dt_min),
    hourly_json: JSON.stringify(hourly),
    downtime_json: JSON.stringify(mergeDowntime(existing.downtime_json, incoming.downtime_json)),
    ng_json: JSON.stringify(mergeNg(existing.ng_json, incoming.ng_json)),
    work_orders_json: JSON.stringify(mergeWorkOrders(existing.work_orders_json, incoming.work_orders_json)),
    source_online: incoming.source_online,
    is_snapshot: incoming.is_snapshot,
    captured_at: incoming.captured_at,
    payload_json: incoming.payload_json || existing.payload_json,
  };
}

export function buildDraftRow(ws, win, now = new Date()) {
  const stats = ws?.todayStats || {};
  const wo = ws?.workOrder || {};
  const scans = Math.max(0, num(stats.totalScans ?? wo.scanCount));
  const ngStats = Math.max(0, num(stats.totalNg));
  const ngWo = Math.max(0, num(wo.ngCount));
  const ng = Math.max(ngStats, ngWo);
  const goodWo = wo.goodQty == null ? Math.max(0, scans - ngStats) : Math.max(0, num(wo.goodQty));
  const actualBoard = Math.max(scans, goodWo + ng);
  const hourly = normalizeHourly(ws?.hourlyData);
  const hourlyActual = hourly.reduce((s, h) => s + h.output, 0);
  const hourlyNg = hourly.reduce((s, h) => s + h.ng, 0);
  const actual = Math.max(actualBoard, hourlyActual, scans);
  const finalNg = Math.max(ng, hourlyNg);
  const good = Math.max(goodWo, actual - finalNg);
  const ngList = normalizeNg(ws?.ngDistribution);
  const downtime = normalizeDowntime(ws?.allDowntimes);
  const workOrders = normalizeWorkOrders(ws);
  let payload = null;
  try {
    payload = JSON.stringify(ws);
  } catch {
    payload = null;
  }
  return {
    production_date: win.productionDate,
    workstation_id: canonicalId(ws) || String(ws?.workstationId || '').toUpperCase(),
    workstation_name: ws?.workstationName || ws?.name || '',
    shift_name: wo.shiftName || '',
    status: 'draft',
    work_order_no: wo.woNumber ?? null,
    product_code: wo.productCode ?? null,
    model: wo.model ?? null,
    operator_name: wo.operatorName ?? null,
    plan_qty: num(wo.planQty),
    target_qty: num(ws?.dailyTarget),
    actual_qty: actual,
    good_qty: good,
    ng_qty: finalNg,
    scans,
    oee: num(stats.oee ?? wo.oee),
    availability: num(stats.availability ?? wo.availability),
    performance: num(stats.performance ?? wo.performance),
    quality: num(stats.quality ?? wo.quality),
    planned_dt_min: num(stats.plannedDtMin),
    unplanned_dt_min: num(stats.unplannedDtMin),
    shift_start_at: win.startAt.toISOString(),
    shift_end_at: win.endAt.toISOString(),
    capture_until_at: win.captureUntil.toISOString(),
    source_online: ws?.isOnline ? 1 : 0,
    is_snapshot: ws?.isSnapshot ? 1 : 0,
    captured_at: now.toISOString(),
    finalized_at: null,
    hourly_json: JSON.stringify(hourly),
    downtime_json: JSON.stringify(downtime),
    ng_json: JSON.stringify(ngList),
    work_orders_json: JSON.stringify(workOrders),
    payload_json: payload,
  };
}

function isFresh(ws, win, now) {
  if (!ws || ws.isSnapshot) return false;
  const lastSeen = ws.lastSeen ? new Date(ws.lastSeen) : null;
  if (!lastSeen || Number.isNaN(lastSeen.getTime())) return Boolean(ws.isOnline);
  return lastSeen.getTime() >= win.startAt.getTime() - 10 * 60000 &&
    lastSeen.getTime() <= now.getTime() + 2 * 60000;
}

export function captureReportDrafts(db, oeeData, { shift, graceMin = 10, now = new Date() } = {}) {
  const win = shiftWindow(shift, now, graceMin);
  if (!win.active) return { active: false, captured: 0, noData: 0 };

  const workstations = Array.isArray(oeeData?.workstations) ? oeeData.workstations : [];
  let captured = 0;
  let noData = 0;

  for (const spec of REPORT_WORKSTATIONS) {
    const ws = workstations.find((w) => canonicalId(w) === spec.id);
    if (ws && isFresh(ws, win, now)) {
      db.upsertDraft(buildDraftRow(ws, win, now));
      captured++;
      continue;
    }
    if (!ws || ws.isSnapshot || !isFresh(ws, win, now)) {
      const inserted = db.ensureNoDataDraft({
        production_date: win.productionDate,
        workstation_id: spec.id,
        workstation_name: spec.name,
        shift_name: '',
        shift_start_at: win.startAt.toISOString(),
        shift_end_at: win.endAt.toISOString(),
        capture_until_at: win.captureUntil.toISOString(),
        captured_at: now.toISOString(),
        source_online: 0,
        is_snapshot: 0,
      });
      if (inserted) noData++;
    }
  }
  return { active: true, captured, noData };
}
