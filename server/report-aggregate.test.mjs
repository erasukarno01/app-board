import test from 'node:test';
import assert from 'node:assert/strict';
import { openReportDb } from './reports/db.js';
import { buildDraftRow } from './reports/capture.js';
import { buildReport, buildTrend, summarizeRows, summarizeCombinedRows } from './reports/aggregate.js';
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

test('summarizeCombinedRows: A/P/Q/OEE gabungan dihitung dari total, bukan rata-rata', () => {
  const rows = [
    { status: 'final', date: '2026-11-02', workstationId: 'SA', shiftId: '1', shiftNetMin: 435, actualQty: 400, goodQty: 390, ngQty: 10, targetQty: 500, planQty: 500, scans: 400, oee: 60, availability: 100, performance: 60, quality: 97.5, plannedDtMin: 45, unplannedDtMin: 0 },
    { status: 'final', date: '2026-11-02', workstationId: 'SA', shiftId: '2', shiftNetMin: 435, actualQty: 500, goodQty: 490, ngQty: 10, targetQty: 500, planQty: 500, scans: 500, oee: 80, availability: 90, performance: 80, quality: 98, plannedDtMin: 45, unplannedDtMin: 44 },
  ];
  const s = summarizeCombinedRows(rows);
  assert.equal(s.actual, 900);
  assert.equal(s.target, 1000);
  assert.equal(s.netMinutes, 870);
  assert.equal(s.performance, 90); // 900 / 1000
  assert.equal(s.quality, 97.8); // 880 / 900
  assert.equal(s.availability, 94.9); // (870 - 44) / 870
  assert.equal(s.oee, 83.5); // 94.9 × 90 × 97.8 / 10000
  // summarizeRows (per-shift / legacy) tetap rata-rata sederhana
  assert.equal(summarizeRows(rows).oee, 70);
});

test('buildReport daily: per-shift, gabungan 2 shift, dan multi-WO jelas', () => {
  const db = openReportDb(':memory:');
  const d = '2026-12-09';
  const at = (h) => new Date(`${d}T${h}:00:00`).toISOString();
  for (const sid of ['1', '2']) {
    const s1 = sid === '1';
    const wos = s1
      ? [
          { woNumber: 'WO-A', productCode: 'P1', planQty: 250, scanCount: 250, goodQty: 245, ngCount: 5, startedAt: at('08'), endedAt: at('11'), availability: 100, performance: 100, quality: 98, oee: 98 },
          { woNumber: 'WO-B', productCode: 'P2', planQty: 250, scanCount: 150, goodQty: 145, ngCount: 5, startedAt: at('11'), endedAt: at('16'), availability: 100, performance: 60, quality: 96.7, oee: 58 },
        ]
      : [{ woNumber: 'WO-C', productCode: 'P3', planQty: 500, scanCount: 500, goodQty: 490, ngCount: 10, startedAt: at('14'), endedAt: at('21'), availability: 100, performance: 100, quality: 98, oee: 98 }];
    db.upsertDraft({
      production_date: d,
      workstation_id: 'SA',
      workstation_name: 'ASSEMBLY LINE',
      shift_id: sid,
      shift_name: `Shift ${sid}`,
      shift_net_min: 435,
      status: 'draft',
      work_order_no: s1 ? 'WO-A' : 'WO-C',
      plan_qty: 500,
      target_qty: 500,
      actual_qty: s1 ? 400 : 500,
      good_qty: s1 ? 390 : 490,
      ng_qty: 10,
      scans: s1 ? 400 : 500,
      oee: 0,
      availability: 0,
      performance: 0,
      quality: 0,
      planned_dt_min: 45,
      unplanned_dt_min: s1 ? 0 : 44,
      shift_start_at: at(s1 ? '08' : '14'),
      shift_end_at: at(s1 ? '17' : '22'),
      capture_until_at: at(s1 ? '17' : '22'),
      captured_at: at(s1 ? '17' : '22'),
      hourly_json: JSON.stringify(s1 ? [{ hour: '08:00', output: 400, ng: 10 }] : [{ hour: '14:00', output: 500, ng: 10 }]),
      downtime_json: JSON.stringify(s1 ? [] : [{ category: 'Breakdown', kind: 'unplanned', durationMin: 44, startAt: at('15') }]),
      ng_json: '[]',
      work_orders_json: JSON.stringify(wos),
    });
  }
  db.finalizeDue(new Date(`${d}T23:00:00`));
  const report = buildReport(db, { period: 'daily', date: d, now: new Date(`${d}T23:00:00`) });
  const s1 = report.rows.find((r) => r.workstationId === 'SA' && r.shiftId === '1');
  const s2 = report.rows.find((r) => r.workstationId === 'SA' && r.shiftId === '2');
  assert.equal(s1.oee, 78); // A100 × P80 × Q97.5
  assert.equal(s2.oee, 88.1); // A89.9 × P100 × Q98
  assert.equal(report.byWsShift.SA.length, 2);
  assert.equal(report.byWs.SA.performance, 90); // 900 / 1000 gabungan
  assert.equal(report.byWs.SA.oee, 83.5);
  assert.equal(report.kpiByWsShift.SA['1'].performance, 80);
  assert.equal(report.workOrderRows.filter((w) => w.workstationId === 'SA' && w.shiftId === '1').length, 2);
  const multi = report.workOrderRows.filter((w) => w.workstationId === 'SA' && w.shiftId === '1');
  assert.deepEqual(multi.map((w) => w.woNumber), ['WO-A', 'WO-B']);
  assert.equal(multi[1].scanCount, 150); // counter WO sendiri, bukan total shift
  assert.equal(multi[0].oee, 98);
  assert.equal(multi[1].oee, 58);
  assert.ok(report.hourlyRows.every((h) => h.shiftId));
  assert.ok(report.downtimeRows.every((x) => x.shiftId));
  assert.ok(report.ngRows.every((x) => x.shiftId));
  db.close();
});

test('WO overnight aktif tampil sebagai baris WO di Shift 1 hari berikutnya', () => {
  const db = openReportDb(':memory:');
  const d = '2026-12-10';
  db.upsertDraft({
    production_date: d,
    workstation_id: 'FG',
    workstation_name: 'FINAL INSPECTION',
    shift_id: '1',
    shift_name: '1st Shift',
    shift_net_min: 435,
    status: 'draft',
    work_order_no: 'WO-TODAY',
    plan_qty: 1500,
    target_qty: 1580,
    actual_qty: 300,
    good_qty: 295,
    ng_qty: 5,
    scans: 300,
    oee: 0,
    availability: 0,
    performance: 0,
    quality: 0,
    planned_dt_min: 45,
    unplanned_dt_min: 0,
    shift_start_at: new Date(`${d}T06:00:00`).toISOString(),
    shift_end_at: new Date(`${d}T14:00:00`).toISOString(),
    capture_until_at: new Date(`${d}T14:10:00`).toISOString(),
    captured_at: new Date(`${d}T14:10:00`).toISOString(),
    hourly_json: JSON.stringify([{ hour: '06:00', output: 300, ng: 5 }]),
    downtime_json: '[]',
    ng_json: '[]',
    work_orders_json: JSON.stringify([
      { woNumber: 'WO-OVERNIGHT', planQty: 1500, scanCount: 250, goodQty: 245, ngCount: 5, startedAt: '2026-12-09T21:11:54', endedAt: null },
      { woNumber: 'WO-TODAY', planQty: 1500, scanCount: 50, goodQty: 50, ngCount: 0, startedAt: `${d}T13:19:44`, endedAt: null },
    ]),
  });
  db.finalizeDue(new Date(`${d}T15:00:00`));
  const report = buildReport(db, { period: 'daily', date: d, now: new Date(`${d}T15:00:00`) });
  const rows = report.workOrderRows.filter((w) => w.workstationId === 'FG' && w.shiftId === '1');
  assert.deepEqual(rows.map((w) => w.woNumber), ['WO-OVERNIGHT', 'WO-TODAY']);
  db.close();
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
