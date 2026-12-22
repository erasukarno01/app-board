import { computeOeeMetrics, num, round1 } from '../oee-formula.js';

export const KPI_TARGETS = {
  oeeMin: 85,
  availabilityMin: 85,
  performanceMin: 90,
  qualityMin: 99,
  achievementMin: 100,
  planAdherenceMin: 100,
  fpyMin: 98.5,
  ngRateMax: 3,
  downtimeRateMax: 10,
  woCompletionMin: 100,
};

export const KPI_METRICS = [
  { key: 'achievement', label: 'Achievement', fmt: 'pct', target: { min: KPI_TARGETS.achievementMin }, formula: 'Actual / Target' },
  { key: 'planAdherence', label: 'Plan adherence', fmt: 'pct', target: { min: KPI_TARGETS.planAdherenceMin }, formula: 'Actual / WO plan quantity' },
  { key: 'oee', label: 'OEE', fmt: 'pct', target: { min: KPI_TARGETS.oeeMin }, formula: 'Availability x Performance x Quality' },
  { key: 'availability', label: 'Availability (OTR)', fmt: 'pct', target: { min: KPI_TARGETS.availabilityMin }, formula: '(Scheduled minutes - unplanned DT) / scheduled minutes' },
  { key: 'performance', label: 'Performance (PER)', fmt: 'pct', target: { min: KPI_TARGETS.performanceMin }, formula: 'Actual / Target' },
  { key: 'quality', label: 'Quality (QR)', fmt: 'pct', target: { min: KPI_TARGETS.qualityMin }, formula: 'Good / Actual' },
  { key: 'fpy', label: 'FPY', fmt: 'pct', target: { min: KPI_TARGETS.fpyMin }, formula: 'Good / Actual (no rework data - first-pass approximation)' },
  { key: 'ngRate', label: 'NG rate', fmt: 'pct', target: { max: KPI_TARGETS.ngRateMax }, formula: 'NG / Actual' },
  { key: 'downtimeRate', label: 'Unplanned DT rate', fmt: 'pct', target: { max: KPI_TARGETS.downtimeRateMax }, formula: 'Unplanned downtime / scheduled shift minutes' },
  { key: 'unplannedDtMin', label: 'Unplanned DT', fmt: 'min', formula: 'Sum of unplanned downtime minutes' },
  { key: 'mttrMin', label: 'MTTR', fmt: 'min', target: { max: 60 }, formula: 'Unplanned downtime minutes / unplanned downtime events' },
  { key: 'mtbfMin', label: 'MTBF', fmt: 'min', target: { min: 240 }, formula: 'Operating time / unplanned downtime events (approximate)' },
  { key: 'avgHourlyOutput', label: 'Avg hourly output', fmt: 'num', formula: 'Total hourly output / recorded hour-slots' },
  { key: 'peakHourlyOutput', label: 'Peak hourly output', fmt: 'peak', formula: 'Highest summed hour-slot output' },
  { key: 'woTotal', label: 'Work orders', fmt: 'num', formula: 'Distinct WO numbers seen in period' },
  { key: 'woCompletion', label: 'WO completion', fmt: 'pct', target: { min: KPI_TARGETS.woCompletionMin }, formula: 'Completed WOs / total WOs' },
];

function shiftMinutesOf(row) {
  const start = row?.shiftStartAt ? new Date(row.shiftStartAt) : null;
  const end = row?.shiftEndAt ? new Date(row.shiftEndAt) : null;
  if (!start || !end || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  return Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
}

export function computeKpi({ rows = [], hourlyRows = [], downtimeRows = [], workOrderRows = [], fromTotals = false } = {}) {
  const finalRows = rows.filter((r) => r.status === 'final');
  const totals = finalRows.reduce((acc, r) => {
    acc.actual += num(r.actualQty);
    acc.good += num(r.goodQty);
    acc.ng += num(r.ngQty);
    acc.target += num(r.targetQty);
    acc.plan += num(r.planQty);
    acc.scans += num(r.scans);
    acc.plannedDt += num(r.plannedDtMin);
    acc.unplannedDt += num(r.unplannedDtMin);
    acc.oee += num(r.oee);
    acc.availability += num(r.availability);
    acc.performance += num(r.performance);
    acc.quality += num(r.quality);
    return acc;
  }, { actual: 0, good: 0, ng: 0, target: 0, plan: 0, scans: 0, plannedDt: 0, unplannedDt: 0, oee: 0, availability: 0, performance: 0, quality: 0 });

  const scheduledMin = finalRows.reduce((s, r) => s + shiftMinutesOf(r), 0);
  // Availability uses net shift minutes (excluding scheduled breaks) when available.
  const netMin = finalRows.reduce((s, r) => {
    const net = num(r.shiftNetMin);
    return s + (net > 0 ? net : shiftMinutesOf(r));
  }, 0);
  const avg = (key) => (finalRows.length ? round1(totals[key] / finalRows.length) : 0);
  const ratio = (part, whole) => (whole > 0 ? round1((part / whole) * 100) : null);
  const unplannedEvents = downtimeRows.filter((d) => d.kind === 'unplanned' && (num(d.durationMin) > 0 || d.startAt)).length;
  const totalDt = totals.plannedDt + totals.unplannedDt;
  const operatingMin = Math.max(0, scheduledMin - totalDt);

  const hourTotals = new Map();
  const hourSlots = new Set();
  let hourlyOutput = 0;
  for (const h of hourlyRows) {
    const hour = String(h.hour);
    hourTotals.set(hour, (hourTotals.get(hour) || 0) + num(h.output));
    hourSlots.add(`${h.date}|${hour}`);
    hourlyOutput += num(h.output);
  }
  let peak = null;
  for (const [hour, output] of hourTotals) {
    if (!peak || output > peak.output) peak = { hour, output };
  }

  const woNumbers = new Set(workOrderRows.map((w) => w.woNumber).filter(Boolean));
  const woCompleted = new Set(workOrderRows.filter((w) => String(w.status || '').toLowerCase() === 'completed').map((w) => w.woNumber).filter(Boolean));

  const combined = computeOeeMetrics({
    netMin,
    unplannedDtMin: totals.unplannedDt,
    actual: totals.actual,
    good: totals.good,
    ng: totals.ng,
    target: totals.target,
    fallback: {
      availability: avg('availability'),
      performance: avg('performance'),
      quality: avg('quality'),
    },
  });
  const combinedAvailability = combined.availability;
  const combinedPerformance = combined.performance;
  const combinedQuality = combined.quality;
  const combinedOee = finalRows.length ? combined.oee : 0;
  return {
    scheduledMin,
    achievement: ratio(totals.actual, totals.target),
    planAdherence: ratio(totals.actual, totals.plan),
    oee: fromTotals ? combinedOee : avg('oee'),
    availability: fromTotals ? combinedAvailability : avg('availability'),
    performance: fromTotals ? combinedPerformance : avg('performance'),
    quality: fromTotals ? combinedQuality : avg('quality'),
    fpy: ratio(totals.good, totals.actual),
    ngRate: ratio(totals.ng, totals.actual),
    plannedDtMin: totals.plannedDt,
    unplannedDtMin: totals.unplannedDt,
    downtimeRate: scheduledMin > 0 ? round1((totals.unplannedDt / scheduledMin) * 100) : null,
    unplannedEvents,
    mttrMin: unplannedEvents > 0 ? round1(totals.unplannedDt / unplannedEvents) : null,
    mtbfMin: unplannedEvents > 0 ? Math.max(1, Math.round(operatingMin / unplannedEvents)) : null,
    avgHourlyOutput: hourSlots.size ? round1(hourlyOutput / hourSlots.size) : null,
    activeHourSlots: hourSlots.size,
    peakHourlyOutput: peak ? { hour: peak.hour, output: peak.output } : null,
    woTotal: woNumbers.size,
    woCompleted: woCompleted.size,
    woCompletion: woNumbers.size ? round1((woCompleted.size / woNumbers.size) * 100) : null,
    rows: finalRows.length,
  };
}
