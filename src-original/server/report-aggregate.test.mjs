import test from 'node:test';
import assert from 'node:assert/strict';
import { openReportDb } from './reports/db.js';
import { buildDraftRow } from './reports/capture.js';
import { buildReport, buildTrend, summarizeRows } from './reports/aggregate.js';
import { resolvePeriod } from './reports/dates.js';

function win(date) {
  return {
    productionDate: date,
    startAt: new Date(`${date}T08:00:00+07:00`),
    endAt: new Date(`${date}T17:00:00+07:00`),
    captureUntil: new Date(`${date}T17:10:00+07:00`),
  };
}

function ws(id, name, actual, oee) {
  return {
    workstationId: id,
    workstationName: name,
    isOnline: true,
    lastSeen: `${'2026-11-02'}T16:59:00+07:00`,
    dailyTarget: 1000,
    workOrder: { woNumber: `WO-${id}`, model: 'D52-03', planQty: 1000, goodQty: actual, ngCount: 0 },
    todayStats: { totalScans: actual, totalNg: 0, oee, availability: oee, performance: oee, quality: 99.9 },
    hourlyData: [{ hour: '08:00', output: actual, ng: 0 }],
    allDowntimes: [],
    ngDistribution: [],
    workOrders: [],
  };
}

function seed(db, date, id, name, actual, oee) {
  db.upsertDraft(buildDraftRow(ws(id, name, actual, oee), win(date), new Date(`${date}T17:00:00+07:00`)));
}

test('resolvePeriod weekly = Senin–Minggu, monthly = kalender', () => {
  const week = resolvePeriod('weekly', '2026-11-05');
  assert.equal(week.start, '2026-11-02');
  assert.equal(week.end, '2026-11-08');
  const month = resolvePeriod('monthly', '2026-11-05');
  assert.equal(month.start, '2026-11-01');
  assert.equal(month.end, '2026-11-30');
});

test('summarizeRows menjumlahkan total dan merata-ratakan metrik final', () => {
  const rows = [
    { date: '2026-11-02', status: 'final', actualQty: 100, goodQty: 98, ngQty: 2, targetQty: 120, planQty: 120, scans: 100, oee: 80, availability: 90, performance: 90, quality: 99, plannedDtMin: 10, unplannedDtMin: 5 },
    { date: '2026-11-03', status: 'final', actualQty: 110, goodQty: 110, ngQty: 0, targetQty: 120, planQty: 120, scans: 110, oee: 90, availability: 92, performance: 94, quality: 99, plannedDtMin: 10, unplannedDtMin: 0 },
    { date: '2026-11-04', status: 'no_data', actualQty: 0, targetQty: 0 },
  ];
  const s = summarizeRows(rows);
  assert.equal(s.actual, 210);
  assert.equal(s.good, 208);
  assert.equal(s.ng, 2);
  assert.equal(s.target, 240);
  assert.equal(s.achievement, 87.5);
  assert.equal(s.oee, 85);
  assert.equal(s.daysFinal, 2);
  assert.equal(s.daysNoData, 1);
});

test('buildReport weekly memakai record final, draft/no_data dipisah', () => {
  const db = openReportDb(':memory:');
  seed(db, '2026-11-02', 'SA', 'ASSEMBLY LINE', 900, 80);
  seed(db, '2026-11-02', 'FG', 'FINAL INSPECTION', 950, 90);
  seed(db, '2026-11-03', 'SA', 'ASSEMBLY LINE', 1000, 100);
  seed(db, '2026-11-03', 'FG', 'FINAL INSPECTION', 1000, 100);
  db.finalizeDue(new Date('2026-11-04T18:00:00+07:00'));
  db.ensureNoDataDraft({
    production_date: '2026-11-04',
    workstation_id: 'SA',
    workstation_name: 'ASSEMBLY LINE',
    shift_start_at: win('2026-11-04').startAt.toISOString(),
    shift_end_at: win('2026-11-04').endAt.toISOString(),
    capture_until_at: win('2026-11-04').captureUntil.toISOString(),
    captured_at: '2026-11-04T08:00:00+07:00',
  });
  db.finalizeDue(new Date('2026-11-04T18:00:00+07:00'));

  const report = buildReport(db, { period: 'weekly', date: '2026-11-02', now: new Date('2026-11-05T08:00:00+07:00') });
  assert.equal(report.period.start, '2026-11-02');
  assert.equal(report.period.end, '2026-11-08');
  assert.equal(report.summary.actual, 3850);
  assert.equal(report.summary.daysFinal, 2);
  assert.equal(report.summary.daysNoData, 1);
  assert.equal(report.byWs.SA.actual, 1900);
  assert.equal(report.byWs.FG.actual, 1950);
  assert.equal(report.days.length, 7);
  assert.equal(report.days[0].state, 'recorded');
  assert.equal(report.days[2].state, 'recorded');
  assert.equal(report.days[3].state, 'pending');
  assert.equal(report.days[4].state, 'future');
  assert.equal(report.hourly.SA.length, 1);
  assert.equal(report.rows.length, 5);
  db.close();
});

test('buildReport monthly tanpa data tetap mengembalikan 31 hari', () => {
  const db = openReportDb(':memory:');
  const report = buildReport(db, { period: 'monthly', date: '2026-10-15', now: new Date('2026-11-05T08:00:00+07:00') });
  assert.equal(report.period.start, '2026-10-01');
  assert.equal(report.period.end, '2026-10-31');
  assert.equal(report.days.length, 31);
  assert.equal(report.summary.actual, 0);
  assert.equal(report.rows.length, 0);
  db.close();
});

test('buildReport kpi, hourly stats, matrix, dan previousPeriod', () => {
  const db = openReportDb(':memory:');
  seed(db, '2026-11-02', 'SA', 'ASSEMBLY LINE', 900, 80);
  seed(db, '2026-11-03', 'SA', 'ASSEMBLY LINE', 1000, 100);
  db.finalizeDue(new Date('2026-11-04T18:00:00+07:00'));
  const report = buildReport(db, { period: 'weekly', date: '2026-11-02', now: new Date('2026-11-05T08:00:00+07:00') });

  assert.equal(report.kpi.SA.fpy, 100);
  assert.equal(report.kpi.SA.achievement, round((1900 / 2000) * 100));
  assert.equal(report.kpi.SA.scheduledMin, 1080);
  assert.equal(report.kpi.SA.downtimeRate, 0);
  assert.equal(report.kpi.SA.mttrMin, null);
  assert.equal(report.kpi.combined.scheduledMin, 1080);
  const hour = report.hourly.SA[0];
  assert.equal(hour.hour, '08:00');
  assert.equal(hour.occurrences, 2);
  assert.equal(hour.avgOutput, 950);
  assert.equal(hour.minOutput, 900);
  assert.equal(hour.maxOutput, 1000);
  assert.equal(hour.medianOutput, 950);
  assert.equal(report.hourlyMatrix.SA.hourTotals[0].output, 1900);
  assert.deepEqual(Object.keys(report.hourlyMatrix.SA.cells['2026-11-02']), ['08:00']);
  assert.equal(report.previousPeriod.period.start, '2026-10-26');
  assert.equal(report.previousPeriod.period.end, '2026-11-01');
  assert.equal(report.previousPeriod.summary.actual, 0);
  assert.equal(report.previousPeriod.hourly.SA.length, 0);
  db.close();
});

test('buildTrend weekly mengembalikan N periode ascending', () => {
  const db = openReportDb(':memory:');
  seed(db, '2026-11-02', 'SA', 'ASSEMBLY LINE', 900, 80);
  db.finalizeDue(new Date('2026-11-04T18:00:00+07:00'));
  const trend = buildTrend(db, { period: 'weekly', date: '2026-11-02', ranges: 3 });
  assert.equal(trend.ranges.length, 3);
  assert.equal(trend.ranges[0].period.start, '2026-10-19');
  assert.equal(trend.ranges[1].period.start, '2026-10-26');
  assert.equal(trend.ranges[2].period.start, '2026-11-02');
  assert.equal(trend.ranges[0].summary.actual, 0);
  assert.equal(trend.ranges[2].summary.actual, 900);
  assert.ok(trend.ranges[2].kpi.SA);
  const monthTrend = buildTrend(db, { period: 'monthly', date: '2026-11-10', ranges: 2 });
  assert.equal(monthTrend.ranges[0].period.start, '2026-10-01');
  assert.equal(monthTrend.ranges[1].period.start, '2026-11-01');
  db.close();
});

function round(v) {
  return Math.round(v * 10) / 10;
}
