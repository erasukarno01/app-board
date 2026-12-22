import test from 'node:test';
import assert from 'node:assert/strict';
import { computeKpi, KPI_METRICS } from './reports/kpi.js';

function finalRow(overrides = {}) {
  return {
    status: 'final',
    actualQty: 500,
    goodQty: 490,
    ngQty: 10,
    targetQty: 600,
    planQty: 1000,
    scans: 500,
    oee: 80,
    availability: 90,
    performance: 92,
    quality: 99,
    plannedDtMin: 30,
    unplannedDtMin: 25,
    shiftStartAt: '2026-11-02T08:00:00+07:00',
    shiftEndAt: '2026-11-02T17:00:00+07:00',
    ...overrides,
  };
}

test('computeKpi: rasio, downtime, hourly, work order', () => {
  const rows = [
    finalRow(),
    finalRow({ unplannedDtMin: 25, shiftStartAt: '2026-11-03T08:00:00+07:00', shiftEndAt: '2026-11-03T17:00:00+07:00' }),
  ];
  const kpi = computeKpi({
    rows,
    hourlyRows: [
      { date: '2026-11-02', workstationId: 'SA', hour: '08:00', output: 200, ng: 4 },
      { date: '2026-11-02', workstationId: 'SA', hour: '09:00', output: 300, ng: 6 },
      { date: '2026-11-03', workstationId: 'SA', hour: '08:00', output: 100, ng: 0 },
    ],
    downtimeRows: [
      { category: 'Breakdown', kind: 'unplanned', durationMin: 20, startAt: 'x' },
      { category: 'Adjust', kind: 'unplanned', durationMin: 30, startAt: 'y' },
      { category: 'Pause', kind: 'planned', durationMin: 90 },
    ],
    workOrderRows: [
      { woNumber: 'W1', status: 'completed' },
      { woNumber: 'W2', status: 'running' },
      { woNumber: 'W1', status: 'completed' },
    ],
  });
  assert.equal(kpi.scheduledMin, 1080);
  assert.equal(kpi.achievement, 83.3);
  assert.equal(kpi.planAdherence, 50);
  assert.equal(kpi.fpy, 98);
  assert.equal(kpi.ngRate, 2);
  assert.equal(kpi.oee, 80);
  assert.equal(kpi.unplannedDtMin, 50);
  assert.equal(kpi.downtimeRate, 4.6);
  assert.equal(kpi.unplannedEvents, 2);
  assert.equal(kpi.mttrMin, 25);
  assert.equal(kpi.mtbfMin, 485);
  assert.equal(kpi.avgHourlyOutput, 200);
  assert.equal(kpi.activeHourSlots, 3);
  // 08:00 dan 09:00 seri 300 — pemenang pertama (urutan entri) diambil
  assert.deepEqual(kpi.peakHourlyOutput, { hour: '08:00', output: 300 });
  assert.deepEqual(kpi.woTotal, 2);
  assert.deepEqual(kpi.woCompleted, 1);
  assert.equal(kpi.woCompletion, 50);
});

test('computeKpi fromTotals: A/P/Q/OEE gabungan dari total dua shift', () => {
  const rows = [
    finalRow({ shiftNetMin: 435, actualQty: 400, goodQty: 390, ngQty: 10, targetQty: 500, unplannedDtMin: 0, oee: 78, availability: 100, performance: 80, quality: 97.5 }),
    finalRow({ shiftNetMin: 435, actualQty: 500, goodQty: 490, ngQty: 10, targetQty: 500, unplannedDtMin: 44, oee: 88.1, availability: 89.9, performance: 100, quality: 98 }),
  ];
  const k = computeKpi({ rows, fromTotals: true });
  assert.equal(k.performance, 90); // 900 / 1000
  assert.equal(k.quality, 97.8); // 880 / 900
  assert.equal(k.availability, 94.9); // (870 - 44) / 870
  assert.equal(k.oee, 83.5);
  // Tanpa opsi tetap memakai rata-rata (kompatibel laporan lama)
  assert.equal(computeKpi({ rows }).oee, 83.1);
});

test('computeKpi: tanpa data historis mengembalikan null untuk rate tapi tetap ada angka', () => {
  const rows = [finalRow({ actualQty: 0, goodQty: 0, ngQty: 0, shiftStartAt: null, shiftEndAt: null })];
  const kpi = computeKpi({ rows, hourlyRows: [], downtimeRows: [], workOrderRows: [] });
  assert.equal(kpi.scheduledMin, 0);
  assert.equal(kpi.achievement, 0);
  assert.equal(kpi.planAdherence, 0);
  assert.equal(kpi.fpy, null);
  assert.equal(kpi.ngRate, null);
  assert.equal(kpi.downtimeRate, null);
  assert.equal(kpi.mttrMin, null);
  assert.equal(kpi.mtbfMin, null);
  assert.equal(kpi.avgHourlyOutput, null);
  assert.equal(kpi.peakHourlyOutput, null);
  assert.equal(kpi.woCompletion, null);
  assert.equal(kpi.oee, expectedOee(rows));
});

function expectedOee(rows) {
  const avg = rows.filter((r) => r.status === 'final');
  return Math.round((avg.reduce((s, r) => s + r.oee, 0) / avg.length) * 10) / 10;
}

test('KPI_METRICS: kunci unik dan target konsisten', () => {
  const keys = KPI_METRICS.map((m) => m.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const metric of KPI_METRICS) {
    if (metric.target) assert.ok(metric.target.min !== undefined || metric.target.max !== undefined);
    assert.ok(metric.label && metric.formula);
  }
});
