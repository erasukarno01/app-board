import {
  datesBetween,
  fmtLocalDate,
  parseLocalDate,
  resolvePeriod,
} from './dates.js';
import { REPORT_WORKSTATIONS } from './capture.js';
import { computeKpi } from './kpi.js';
import { computeOeeMetrics, num, round1 } from '../oee-formula.js';

function parseJson(value) {
  if (Array.isArray(value)) return value;
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeRow(row) {
  return {
    id: row.id,
    date: row.production_date,
    workstationId: row.workstation_id,
    workstationName: row.workstation_name,
    status: row.status,
    shiftId: row.shift_id || '1',
    shiftName: row.shift_name,
    shiftNetMin: num(row.shift_net_min),
    workOrderNo: row.work_order_no,
    productCode: row.product_code,
    model: row.model,
    operatorName: row.operator_name,
    planQty: num(row.plan_qty),
    targetQty: num(row.target_qty),
    actualQty: num(row.actual_qty),
    goodQty: num(row.good_qty),
    ngQty: num(row.ng_qty),
    scans: num(row.scans),
    oee: num(row.oee),
    availability: num(row.availability),
    performance: num(row.performance),
    quality: num(row.quality),
    plannedDtMin: num(row.planned_dt_min),
    unplannedDtMin: num(row.unplanned_dt_min),
    shiftStartAt: row.shift_start_at || null,
    shiftEndAt: row.shift_end_at || null,
    sourceOnline: Boolean(row.source_online),
    isSnapshot: Boolean(row.is_snapshot),
    capturedAt: row.captured_at,
    finalizedAt: row.finalized_at,
    // Capture berhenti jauh sebelum shift selesai (mis. scanner mati 17:43
    // padahal shift sampai 22:00) -> angka shift tidak mewakili shift penuh.
    partial: row.status === 'final' && row.shift_end_at && row.captured_at
      ? new Date(row.captured_at).getTime() < new Date(row.shift_end_at).getTime() - 15 * 60000
      : false,
    hourly: parseJson(row.hourly_json),
    downtime: parseJson(row.downtime_json),
    ng: parseJson(row.ng_json),
    workOrders: parseJson(row.work_orders_json),
  };
}

function emptySummary() {
  return {
    rows: 0,
    daysFinal: 0,
    daysNoData: 0,
    actual: 0,
    good: 0,
    ng: 0,
    target: 0,
    plan: 0,
    scans: 0,
    achievement: 0,
    oee: 0,
    availability: 0,
    performance: 0,
    quality: 0,
    plannedDtMin: 0,
    unplannedDtMin: 0,
  };
}

export function summarizeRows(rows) {
  const summary = emptySummary();
  if (!rows.length) return summary;
  const finalRows = rows.filter((r) => r.status === 'final');
  const noDataRows = rows.filter((r) => r.status === 'no_data');
  summary.daysFinal = new Set(finalRows.map((r) => r.date)).size;
  summary.daysNoData = new Set(noDataRows.map((r) => r.date)).size;
  summary.rows = finalRows.length;
  for (const r of finalRows) {
    summary.actual += r.actualQty;
    summary.good += r.goodQty;
    summary.ng += r.ngQty;
    summary.target += r.targetQty;
    summary.plan += r.planQty;
    summary.scans += r.scans;
    summary.plannedDtMin += r.plannedDtMin;
    summary.unplannedDtMin += r.unplannedDtMin;
  }
  const avg = (key) => finalRows.length
    ? round1(finalRows.reduce((s, r) => s + num(r[key]), 0) / finalRows.length)
    : 0;
  summary.oee = avg('oee');
  summary.availability = avg('availability');
  summary.performance = avg('performance');
  summary.quality = avg('quality');
  summary.achievement = summary.target > 0 ? round1((summary.actual / summary.target) * 100) : 0;
  return summary;
}

// Gabungan beberapa shift (dan/atau beberapa hari) untuk satu workstation:
// A/P/Q/OEE dihitung dari total mentah, bukan rata-rata nilai shift.
export function summarizeCombinedRows(rows) {
  const summary = emptySummary();
  if (!rows.length) return summary;
  const finalRows = rows.filter((r) => r.status === 'final');
  const noDataRows = rows.filter((r) => r.status === 'no_data');
  summary.daysFinal = new Set(finalRows.map((r) => r.date)).size;
  summary.daysNoData = new Set(noDataRows.map((r) => r.date)).size;
  summary.rows = finalRows.length;
  let netMinutes = 0;
  for (const r of finalRows) {
    summary.actual += r.actualQty;
    summary.good += r.goodQty;
    summary.ng += r.ngQty;
    summary.target += r.targetQty;
    summary.plan += r.planQty;
    summary.scans += r.scans;
    summary.plannedDtMin += r.plannedDtMin;
    summary.unplannedDtMin += r.unplannedDtMin;
    netMinutes += num(r.shiftNetMin);
  }
  summary.netMinutes = netMinutes;
  const avg = (key) => finalRows.length
    ? round1(finalRows.reduce((s, r) => s + num(r[key]), 0) / finalRows.length)
    : 0;
  const oee = computeOeeMetrics({
    netMin: netMinutes,
    unplannedDtMin: summary.unplannedDtMin,
    actual: summary.actual,
    good: summary.good,
    ng: summary.ng,
    target: summary.target,
    fallback: {
      availability: avg('availability'),
      performance: avg('performance'),
      quality: avg('quality'),
    },
  });
  summary.availability = oee.availability;
  summary.performance = oee.performance;
  summary.quality = oee.quality;
  summary.oee = finalRows.length ? oee.oee : 0;
  summary.achievement = summary.target > 0 ? round1((summary.actual / summary.target) * 100) : 0;
  return summary;
}

function combineSummaries(rows) {
  const combined = summarizeCombinedRows(rows);
  const dates = new Set(rows.filter((r) => r.status === 'final').map((r) => r.date));
  combined.daysFinal = dates.size;
  return combined;
}

function statBlock(values) {
  const arr = values.slice().sort((a, b) => a - b);
  const n = arr.length;
  if (!n) return { min: 0, max: 0, median: 0 };
  const median = n % 2
    ? arr[(n - 1) / 2]
    : (arr[n / 2 - 1] + arr[n / 2]) / 2;
  return {
    min: round1(arr[0]),
    max: round1(arr[n - 1]),
    median: round1(median),
  };
}

function buildHourly(rowsByWs) {
  const result = {};
  for (const { id } of REPORT_WORKSTATIONS) {
    const rows = rowsByWs[id] || [];
    const finalRows = rows.filter((r) => r.status === 'final');
    const days = new Set(finalRows.map((r) => r.date));
    const outputByDate = new Map();
    for (const r of finalRows) {
      for (const h of r.hourly) {
        const key = String(h.hour);
        const slot = outputByDate.get(key) || { output: 0, ng: 0, dates: new Map() };
        slot.output += num(h.output);
        slot.ng += num(h.ng);
        slot.dates.set(r.date, (slot.dates.get(r.date) || 0) + num(h.output));
        outputByDate.set(key, slot);
      }
    }
    result[id] = [...outputByDate.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([hour, slot]) => {
        const perDate = [...slot.dates.values()];
        const stats = statBlock(perDate);
        return {
          hour,
          output: slot.output,
          ng: slot.ng,
          occurrences: perDate.length,
          days: days.size,
          avgOutput: perDate.length ? round1(slot.output / perDate.length) : 0,
          avgNg: perDate.length ? round1(slot.ng / perDate.length) : 0,
          minOutput: stats.min,
          maxOutput: stats.max,
          medianOutput: stats.median,
        };
      });
  }
  return result;
}

function buildHourlyMatrix(rowsByWs) {
  const result = {};
  for (const { id } of REPORT_WORKSTATIONS) {
    const rows = (rowsByWs[id] || []).filter((r) => r.status === 'final');
    const dates = [...new Set(rows.map((r) => r.date))].sort();
    const cells = {};
    const hourTotals = {};
    for (const r of rows) {
      for (const h of r.hourly) {
        const hour = String(h.hour);
        cells[r.date] = cells[r.date] || {};
        cells[r.date][hour] = { output: num(h.output), ng: num(h.ng) };
        hourTotals[hour] = hourTotals[hour] || { output: 0, ng: 0 };
        hourTotals[hour].output += num(h.output);
        hourTotals[hour].ng += num(h.ng);
      }
    }
    result[id] = {
      dates,
      hours: Object.keys(hourTotals).sort(),
      cells,
      hourTotals: Object.entries(hourTotals)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([hour, v]) => ({ hour, ...v })),
    };
  }
  return result;
}

function buildPareto(downtimeRows, ngRows) {
  const downtimeByCategory = [];
  const dtMap = new Map();
  for (const d of downtimeRows) {
    const cur = dtMap.get(d.category) || { category: d.category, plannedMin: 0, unplannedMin: 0, events: 0 };
    if (d.kind === 'planned') cur.plannedMin += num(d.durationMin);
    else cur.unplannedMin += num(d.durationMin);
    cur.events += 1;
    dtMap.set(d.category, cur);
  }
  const dtTotal = [...dtMap.values()].reduce((s, d) => s + d.plannedMin + d.unplannedMin, 0);
  for (const d of dtMap.values()) {
    d.totalMin = d.plannedMin + d.unplannedMin;
    d.share = dtTotal ? round1((d.totalMin / dtTotal) * 100) : 0;
    downtimeByCategory.push(d);
  }
  downtimeByCategory.sort((a, b) => b.totalMin - a.totalMin);

  const ngMap = new Map();
  let ngTotal = 0;
  for (const n of ngRows) {
    ngMap.set(n.category, (ngMap.get(n.category) || 0) + num(n.qty));
    ngTotal += num(n.qty);
  }
  const ngByCategory = [...ngMap.entries()]
    .map(([category, qty]) => ({ category, qty, share: ngTotal ? round1((qty / ngTotal) * 100) : 0 }))
    .sort((a, b) => b.qty - a.qty);

  return { downtimeByCategory, ngByCategory };
}

function buildWoSummary(workOrderRows) {
  const numbers = new Set(workOrderRows.map((w) => w.woNumber).filter(Boolean));
  const completed = new Set(
    workOrderRows.filter((w) => String(w.status || '').toLowerCase() === 'completed').map((w) => w.woNumber).filter(Boolean),
  );
  return {
    total: numbers.size,
    completed: completed.size,
    completion: numbers.size ? round1((completed.size / numbers.size) * 100) : null,
  };
}

function buildDetailRows(finalRows) {
  const hourlyRows = [];
  const downtimeRows = [];
  const ngRows = [];
  const workOrderRows = [];
  for (const r of finalRows) {
    for (const h of r.hourly) {
      hourlyRows.push({ date: r.date, workstationId: r.workstationId, shiftId: r.shiftId, shiftName: r.shiftName, hour: String(h.hour), output: num(h.output), ng: num(h.ng) });
    }
    for (const d of r.downtime) {
      downtimeRows.push({
        date: r.date,
        workstationId: r.workstationId,
        shiftId: r.shiftId,
        shiftName: r.shiftName,
        category: d.category || 'Unknown',
        kind: d.kind === 'planned' ? 'planned' : 'unplanned',
        durationMin: num(d.durationMin),
        startAt: d.startAt || '',
        endAt: d.endAt || '',
      });
    }
    for (const n of r.ng) {
      ngRows.push({ date: r.date, workstationId: r.workstationId, shiftId: r.shiftId, shiftName: r.shiftName, category: n.category || 'Unknown', qty: num(n.qty) });
    }
    for (const w of r.workOrders) {
      workOrderRows.push({ date: r.date, workstationId: r.workstationId, shiftId: r.shiftId, shiftName: r.shiftName, ...w });
    }
  }
  return { hourlyRows, downtimeRows, ngRows, workOrderRows };
}

function rowsByWorkspace(rows) {
  const byWs = {};
  for (const spec of REPORT_WORKSTATIONS) byWs[spec.id] = rows.filter((r) => r.workstationId === spec.id);
  return byWs;
}

function buildMetrics(rawRows, resolved) {
  // Recalculate per-row A/P/Q/OEE from raw shift metrics when zeroed/missing (e.g. direct DB seed)
  const normalizedRows = rawRows.map((r) => {
    if (r.status !== 'final') return r;
    const net = num(r.shiftNetMin);
    if (num(r.oee) > 0 || (num(r.actualQty) === 0 && net === 0)) return r;
    const m = computeOeeMetrics({
      netMin: net,
      unplannedDtMin: r.unplannedDtMin,
      actual: r.actualQty,
      good: r.goodQty,
      ng: r.ngQty,
      target: r.targetQty,
      fallback: r,
    });
    return { ...r, availability: m.availability, performance: m.performance, quality: m.quality, oee: m.oee };
  });

  const byWs = {};
  const byWsShift = {};
  for (const spec of REPORT_WORKSTATIONS) {
    const wsRows = normalizedRows.filter((r) => r.workstationId === spec.id);
    byWs[spec.id] = summarizeCombinedRows(wsRows);
    const shiftIds = [...new Set(wsRows.map((r) => r.shiftId || '1'))].sort();
    byWsShift[spec.id] = shiftIds.map((sid) => ({
      shiftId: sid,
      shiftName: wsRows.find((r) => (r.shiftId || '1') === sid)?.shiftName || `Shift ${sid}`,
      ...summarizeCombinedRows(wsRows.filter((r) => (r.shiftId || '1') === sid)),
    }));
  }

  const finalRows = normalizedRows.filter((r) => r.status === 'final');
  const summary = combineSummaries(normalizedRows);
  const rowsByWs = rowsByWorkspace(normalizedRows);

  const detail = buildDetailRows(finalRows);
  const pareto = buildPareto(detail.downtimeRows, detail.ngRows);
  const finalByWs = rowsByWorkspace(finalRows);
  // WO dari shift yang masih draft (ditampilkan dengan badge Draft di UI,
  // tidak ikut KPI/export final).
  const draftWorkOrderRows = normalizedRows
    .filter((r) => r.status === 'draft')
    .flatMap((r) => r.workOrders.map((w) => ({
      date: r.date, workstationId: r.workstationId, shiftId: r.shiftId, shiftName: r.shiftName, draft: true, ...w,
    })));

  const kpi = {};
  const kpiByWsShift = {};
  for (const spec of REPORT_WORKSTATIONS) {
    kpi[spec.id] = computeKpi({
      fromTotals: true,
      rows: finalByWs[spec.id],
      hourlyRows: detail.hourlyRows.filter((h) => h.workstationId === spec.id),
      downtimeRows: detail.downtimeRows.filter((d) => d.workstationId === spec.id),
      workOrderRows: detail.workOrderRows.filter((w) => w.workstationId === spec.id),
    });
    kpiByWsShift[spec.id] = {};
    const shiftIds = [...new Set(finalByWs[spec.id].map((r) => r.shiftId || '1'))].sort();
    for (const sid of shiftIds) {
      kpiByWsShift[spec.id][sid] = computeKpi({
        fromTotals: true,
        rows: finalByWs[spec.id].filter((r) => (r.shiftId || '1') === sid),
        hourlyRows: detail.hourlyRows.filter((h) => h.workstationId === spec.id && (h.shiftId || '1') === sid),
        downtimeRows: detail.downtimeRows.filter((d) => d.workstationId === spec.id && (d.shiftId || '1') === sid),
        workOrderRows: detail.workOrderRows.filter((w) => w.workstationId === spec.id && (w.shiftId || '1') === sid),
      });
    }
  }
  kpi.combined = computeKpi({
    fromTotals: true,
    rows: finalRows,
    hourlyRows: detail.hourlyRows,
    downtimeRows: detail.downtimeRows,
    workOrderRows: detail.workOrderRows,
  });

  return {
    kind: resolved.kind,
    summary,
    byWs,
    byWsShift,
    hourly: buildHourly(rowsByWs),
    hourlyMatrix: buildHourlyMatrix(rowsByWs),
    hourlyRows: detail.hourlyRows,
    downtimeRows: detail.downtimeRows,
    ngRows: detail.ngRows,
    workOrderRows: detail.workOrderRows,
    draftWorkOrderRows,
    downtimeByCategory: pareto.downtimeByCategory,
    ngByCategory: pareto.ngByCategory,
    woSummary: buildWoSummary(detail.workOrderRows),
    kpi,
    kpiByWsShift,
    normalizedRows,
  };
}

function addDaysLocal(dateStr, days) {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + days);
  return fmtLocalDate(d);
}

function addMonthsLocal(dateStr, months) {
  const d = parseLocalDate(dateStr);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return fmtLocalDate(d);
}

function previousAnchor(kind, start) {
  return kind === 'weekly' ? addDaysLocal(start, -1) : addMonthsLocal(start, -1);
}

export function buildReport(db, { period = 'weekly', date, now = new Date() } = {}) {
  const kind = period === 'monthly' ? 'monthly' : 'weekly';
  const resolved = resolvePeriod(kind, date, now);
  const rawRows = db.listRows(resolved.start, resolved.end).map(normalizeRow);
  const today = fmtLocalDate(now);
  const metrics = buildMetrics(rawRows, resolved);
  const effectiveRows = metrics.normalizedRows;

  const byDateWs = new Map();
  for (const row of effectiveRows) {
    const key = `${row.date}|${row.workstationId}`;
    const list = byDateWs.get(key) || [];
    list.push(row);
    byDateWs.set(key, list);
  }

  const days = datesBetween(resolved.start, resolved.end).map((day) => {
    const workstations = {};
    for (const spec of REPORT_WORKSTATIONS) {
      const list = byDateWs.get(`${day}|${spec.id}`) || [];
      if (list.length === 0) {
        workstations[spec.id] = null;
      } else if (list.length === 1) {
        workstations[spec.id] = list[0];
      } else {
        const combined = summarizeCombinedRows(list);
        const first = list[0];
        workstations[spec.id] = {
          ...first,
          status: list.some((r) => r.status === 'draft') ? 'draft' : first.status,
          actualQty: combined.actual,
          goodQty: combined.good,
          ngQty: combined.ng,
          targetQty: combined.target,
          planQty: combined.plan,
          scans: combined.scans,
          oee: combined.oee,
          availability: combined.availability,
          performance: combined.performance,
          quality: combined.quality,
          plannedDtMin: combined.plannedDtMin,
          unplannedDtMin: combined.unplannedDtMin,
          shiftNetMin: combined.netMinutes,
        };
      }
    }
    const hasRow = REPORT_WORKSTATIONS.some((s) => workstations[s.id]);
    const hasDraft = REPORT_WORKSTATIONS.some((s) => workstations[s.id]?.status === 'draft');
    let state = 'missing';
    if (day > today) state = 'future';
    else if (hasDraft) state = 'draft';
    else if (hasRow) state = 'recorded';
    else if (day === today) state = 'pending';
    return { date: day, state, workstations };
  });

  metrics.summary.daysNoData = new Set(effectiveRows.filter((r) => r.status === 'no_data').map((r) => r.date)).size;
  metrics.summary.daysMissing = days.filter((d) => d.state === 'missing').length;

  const prevResolved = resolvePeriod(kind, previousAnchor(kind, resolved.start), now);
  const prevRows = db.listRows(prevResolved.start, prevResolved.end).map(normalizeRow);
  const prevMetrics = buildMetrics(prevRows, prevResolved);

  return {
    period: {
      kind,
      start: resolved.start,
      end: resolved.end,
      label: resolved.label,
    },
    generatedAt: new Date().toISOString(),
    today,
    isCurrentPeriod: today >= resolved.start && today <= resolved.end,
    summary: metrics.summary,
    byWs: metrics.byWs,
    byWsShift: metrics.byWsShift,
    rows: effectiveRows.filter((r) => r.status !== 'draft'),
    allRows: effectiveRows,
    days,
    hourly: metrics.hourly,
    hourlyMatrix: metrics.hourlyMatrix,
    hourlyRows: metrics.hourlyRows,
    downtimeRows: metrics.downtimeRows,
    ngRows: metrics.ngRows,
    workOrderRows: metrics.workOrderRows,
    draftWorkOrderRows: metrics.draftWorkOrderRows,
    downtimeByCategory: metrics.downtimeByCategory,
    ngByCategory: metrics.ngByCategory,
    woSummary: metrics.woSummary,
    kpi: metrics.kpi,
    kpiByWsShift: metrics.kpiByWsShift,
    previousPeriod: {
      period: { kind, start: prevResolved.start, end: prevResolved.end, label: prevResolved.label },
      summary: prevMetrics.summary,
      byWs: prevMetrics.byWs,
      hourly: prevMetrics.hourly,
      kpi: prevMetrics.kpi,
    },
  };
}

export function buildTrend(db, { period = 'weekly', date, now = new Date(), ranges = 6 } = {}) {
  const kind = period === 'monthly' ? 'monthly' : 'weekly';
  const total = Math.min(12, Math.max(1, Number.parseInt(ranges, 10) || 6));
  const resolved = resolvePeriod(kind, date, now);
  const list = [];
  let anchorStart = resolved.start;
  for (let i = 0; i < total; i++) {
    const cur = resolvePeriod(kind, anchorStart, now);
    const rows = db.listRows(cur.start, cur.end).map(normalizeRow);
    const metrics = buildMetrics(rows, cur);
    list.unshift({
      period: { kind, start: cur.start, end: cur.end, label: cur.label },
      summary: metrics.summary,
      byWs: metrics.byWs,
      hourly: metrics.hourly,
      kpi: metrics.kpi,
    });
    anchorStart = previousAnchor(kind, cur.start);
  }
  return { ok: true, kind, generatedAt: new Date().toISOString(), ranges: list };
}

export function getCoverage(db) {
  const coverage = db.coverage();
  const today = fmtLocalDate(new Date());
  return {
    ...coverage,
    today,
    hasData: Boolean(coverage.firstDate),
    workstations: REPORT_WORKSTATIONS.map((s) => ({ id: s.id, name: s.name })),
  };
}

export function isValidDate(value) {
  return Boolean(parseLocalDate(value));
}
