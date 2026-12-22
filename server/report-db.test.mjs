import test from 'node:test';
import assert from 'node:assert/strict';
import { openReportDb } from './reports/db.js';
import { buildDraftRow } from './reports/capture.js';

const win = {
  productionDate: '2026-11-02',
  startAt: new Date('2026-11-02T08:00:00+07:00'),
  endAt: new Date('2026-11-02T17:00:00+07:00'),
  captureUntil: new Date('2026-11-02T17:10:00+07:00'),
};

function ws(actual = 1000) {
  return {
    workstationId: 'SA',
    workstationName: 'ASSEMBLY LINE',
    isOnline: true,
    lastSeen: '2026-11-02T16:59:00+07:00',
    dailyTarget: 1635,
    workOrder: { woNumber: 'WO-1', model: 'D52-03', planQty: 1500, goodQty: actual - 5, ngCount: 5 },
    todayStats: { totalScans: actual, totalNg: 5, oee: 88, availability: 95, performance: 93, quality: 99.5 },
    hourlyData: [{ hour: '08:00', output: actual, ng: 5 }],
    allDowntimes: [],
    ngDistribution: [{ category: 'Solder', qty: 5 }],
    workOrders: [],
  };
}

test('draft belum final sebelum capture_until, final sesudahnya', () => {
  const db = openReportDb(':memory:');
  const now = new Date('2026-11-02T16:59:00+07:00');
  db.upsertDraft(buildDraftRow(ws(), win, now));
  assert.equal(db.finalizeDue(new Date('2026-11-02T17:09:00+07:00')), 0);
  assert.equal(db.listRows('2026-11-02', '2026-11-02')[0].status, 'draft');
  assert.equal(db.finalizeDue(new Date('2026-11-02T17:11:00+07:00')), 1);
  const row = db.listRows('2026-11-02', '2026-11-02')[0];
  assert.equal(row.status, 'final');
  assert.ok(row.finalized_at);
  // Final dihitung ulang dengan target penuh: A100 × P61,2 × Q99,5 = OEE 60,9.
  assert.equal(row.oee, 60.9);
  db.close();
});

test('record final immutable: upsert berikutnya diabaikan', () => {
  const db = openReportDb(':memory:');
  db.upsertDraft(buildDraftRow(ws(1000), win, new Date('2026-11-02T16:59:00+07:00')));
  db.finalizeDue(new Date('2026-11-02T17:11:00+07:00'));
  const result = db.upsertDraft(buildDraftRow(ws(1200), win, new Date('2026-11-02T17:12:00+07:00')));
  assert.equal(result.skipped, true);
  const row = db.listRows('2026-11-02', '2026-11-02')[0];
  assert.equal(row.actual_qty, 1000);
  assert.equal(row.status, 'final');
  db.close();
});

test('draft tanpa data menjadi no_data saat final', () => {
  const db = openReportDb(':memory:');
  const inserted = db.ensureNoDataDraft({
    production_date: '2026-11-02',
    workstation_id: 'FG',
    workstation_name: 'FINAL INSPECTION',
    shift_start_at: win.startAt.toISOString(),
    shift_end_at: win.endAt.toISOString(),
    capture_until_at: win.captureUntil.toISOString(),
    captured_at: '2026-11-02T08:00:00+07:00',
  });
  assert.equal(inserted, true);
  db.finalizeDue(new Date('2026-11-02T17:11:00+07:00'));
  const row = db.listRows('2026-11-02', '2026-11-02')[0];
  assert.equal(row.status, 'no_data');
  db.close();
});

test('ensureNoDataDraft tidak menimpa data yang sudah ada', () => {
  const db = openReportDb(':memory:');
  db.upsertDraft(buildDraftRow(ws(), win, new Date('2026-11-02T16:59:00+07:00')));
  const inserted = db.ensureNoDataDraft({
    production_date: '2026-11-02',
    workstation_id: 'SA',
    workstation_name: 'ASSEMBLY LINE',
    shift_start_at: win.startAt.toISOString(),
    shift_end_at: win.endAt.toISOString(),
    capture_until_at: win.captureUntil.toISOString(),
    captured_at: '2026-11-02T17:00:00+07:00',
  });
  assert.equal(inserted, false);
  assert.equal(db.listRows('2026-11-02', '2026-11-02')[0].actual_qty, 1000);
  db.close();
});

test('coverage melaporkan tanggal final terakhir', () => {
  const db = openReportDb(':memory:');
  assert.equal(db.coverage().firstDate, null);
  db.upsertDraft(buildDraftRow(ws(), win, new Date('2026-11-02T16:59:00+07:00')));
  db.finalizeDue(new Date('2026-11-02T17:11:00+07:00'));
  const coverage = db.coverage();
  assert.equal(coverage.firstDate, '2026-11-02');
  assert.equal(coverage.lastFinalDate, '2026-11-02');
  assert.equal(coverage.rows, 1);
  db.close();
});
