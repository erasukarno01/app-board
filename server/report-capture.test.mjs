import test from 'node:test';
import assert from 'node:assert/strict';
import { shiftWindow } from './reports/dates.js';
import { buildDraftRow, mergeDraft, captureReportDrafts } from './reports/capture.js';
import { openReportDb } from './reports/db.js';

const shift = { start: '08:00', end: '17:00' };

function sampleWs({
  id = 'SA',
  name = 'ASSEMBLY LINE',
  actual = 1000,
  ng = 5,
  lastSeen = new Date(2026, 10, 2, 9, 58).toISOString(),
  isSnapshot = false,
  woNumber = 'WO-1',
  target = 1635,
  workOrders = [],
  hourlyData = [
    { hour: '08:00', output: 50, ng: 1 },
    { hour: '09:00', output: 60, ng: 0 },
  ],
} = {}) {
  return {
    workstationId: id,
    workstationName: name,
    isOnline: true,
    isSnapshot,
    status: 'active',
    lastSeen,
    dailyTarget: target,
    workOrder: {
      woNumber,
      productCode: 'D52-H5810-03',
      model: 'D52-03',
      operatorName: 'Admin',
      shiftName: 'Regular',
      planQty: 1500,
      goodQty: actual - ng,
      ngCount: ng,
      oee: 88,
      availability: 95,
      performance: 93,
      quality: 99.5,
    },
    todayStats: {
      totalScans: actual,
      totalNg: ng,
      plannedDtMin: 90,
      unplannedDtMin: 15,
      oee: 88,
      availability: 95,
      performance: 93,
      quality: 99.5,
    },
    hourlyData,
    allDowntimes: [
      { categoryName: 'Breakdown', kind: 'unplanned', durationMin: 15, startAt: '2026-11-02T10:00:00+07:00', endAt: '2026-11-02T10:15:00+07:00' },
    ],
    ngDistribution: [{ category: 'Solder', qty: ng }],
    workOrders,
  };
}

function windowAt(now = new Date(2026, 10, 2, 10, 0)) {
  const win = shiftWindow(shift, now, 10);
  assert.equal(win.active, true);
  return win;
}

test('shiftWindow siang: aktif 08:00 sampai 17:10, tanggal produksi hari itu', () => {
  const before = shiftWindow(shift, new Date(2026, 10, 2, 7, 59), 10);
  assert.equal(before.active, false);
  const during = shiftWindow(shift, new Date(2026, 10, 2, 9, 0), 10);
  assert.equal(during.active, true);
  assert.equal(during.productionDate, '2026-11-02');
  const grace = shiftWindow(shift, new Date(2026, 10, 2, 17, 5), 10);
  assert.equal(grace.active, true);
  const after = shiftWindow(shift, new Date(2026, 10, 2, 17, 11), 10);
  assert.equal(after.active, false);
});

test('shiftWindow multi-window: 10:00 = shift 1, 15:00 = shift 2, 02:00 tidak aktif', () => {
  const multi = { windows: [
    { id: '1', label: '1st Shift', start: '06:00', end: '14:00', breaks: [], netMinutes: 435 },
    { id: '2', label: '2nd Shift', start: '14:00', end: '22:00', breaks: [], netMinutes: 435 },
  ] };
  const s1 = shiftWindow(multi, new Date(2026, 11, 21, 10, 0), 10);
  assert.equal(s1.active, true);
  assert.equal(s1.shiftId, '1');
  assert.equal(s1.shiftNetMin, 435);
  assert.equal(s1.startAt.getHours(), 6);
  const s2 = shiftWindow(multi, new Date(2026, 11, 21, 15, 0), 10);
  assert.equal(s2.active, true);
  assert.equal(s2.shiftId, '2');
  const night = shiftWindow(multi, new Date(2026, 11, 21, 2, 0), 10);
  assert.equal(night.active, false);
  // 14:05: grace shift 1 masih berjalan, tapi window shift 2 yang dipilih.
  const overlap = shiftWindow(multi, new Date(2026, 11, 21, 14, 5), 10);
  assert.equal(overlap.active, true);
  assert.equal(overlap.shiftId, '2');
});

test('capture multi-window: draft shift 2 hanya memuat jam shift 2', () => {
  const db = openReportDb(':memory:');
  const now = new Date(2026, 11, 21, 15, 0);
  const shiftM = { windows: [
    { id: '1', label: '1st Shift', start: '06:00', end: '14:00', breaks: [], netMinutes: 435 },
    { id: '2', label: '2nd Shift', start: '14:00', end: '22:00', breaks: [], netMinutes: 435 },
  ] };
  const ws = sampleWs({
    lastSeen: now.toISOString(),
    target: 1581,
    hourlyData: [
      { hour: '06:00', output: 300, ng: 0 },
      { hour: '10:00', output: 200, ng: 0 },
      { hour: '14:00', output: 150, ng: 0 },
      { hour: '15:00', output: 120, ng: 0 },
    ],
  });
  const result = captureReportDrafts(db, { workstations: [ws] }, { shift: shiftM, graceMin: 10, now });
  assert.equal(result.active, true);
  const rows = db.listRows('2026-12-21', '2026-12-21');
  const sa = rows.find((r) => r.workstation_id === 'SA');
  assert.equal(sa.shift_id, '2');
  assert.equal(sa.target_qty, 1581); // kapasitas penuh window dari board
  assert.equal(sa.actual_qty, 270); // 150 + 120, bukan 770 semua jam
  assert.deepEqual(JSON.parse(sa.hourly_json).map((h) => h.hour), ['14:00', '15:00']);
  db.close();
});

test('shiftWindow malam: 01:00 masih tanggal mulai shift', () => {
  const night = { start: '20:00', end: '06:00' };
  const early = shiftWindow(night, new Date(2026, 10, 3, 1, 0), 10);
  assert.equal(early.active, true);
  assert.equal(early.productionDate, '2026-11-02');
  const evening = shiftWindow(night, new Date(2026, 10, 2, 21, 0), 10);
  assert.equal(evening.active, true);
  assert.equal(evening.productionDate, '2026-11-02');
  const after = shiftWindow(night, new Date(2026, 10, 3, 6, 20), 10);
  assert.equal(after.active, false);
});

test('buildDraftRow menormalkan actual/good/NG/target dan detail', () => {
  const row = buildDraftRow(sampleWs(), windowAt(), new Date(2026, 10, 2, 10, 0));
  assert.equal(row.production_date, '2026-11-02');
  assert.equal(row.workstation_id, 'SA');
  assert.equal(row.actual_qty, 1000);
  assert.equal(row.ng_qty, 5);
  assert.equal(row.good_qty, 995);
  assert.equal(row.target_qty, 1635);
  assert.equal(row.planned_dt_min, 90);
  assert.equal(row.unplanned_dt_min, 15);
  assert.equal(JSON.parse(row.hourly_json).length, 2);
  assert.equal(JSON.parse(row.downtime_json)[0].category, 'Breakdown');
  assert.equal(JSON.parse(row.ng_json)[0].qty, 5);
});

test('buildDraftRow: A/P/Q/OEE dihitung dari data shift berjalan, bukan angka hulu', () => {
  const row = buildDraftRow(sampleWs(), windowAt(), new Date(2026, 10, 2, 10, 0));
  // Draft mid-shift memakai porsi shift berjalan (2/9 dari 08:00-17:00):
  // net 450*2/9 = 100, unplanned 15 -> A 85%; target 1.635*2/9 = 363 -> P capped 100;
  // Q = 995/1.000 = 99,5; OEE = 85*100*99,5/10000 = 84,6.
  // target_qty tetap target penuh.
  assert.equal(row.target_qty, 1635);
  assert.equal(row.availability, 85);
  assert.equal(row.performance, 100);
  assert.equal(row.quality, 99.5);
  assert.equal(row.oee, 84.6);
});

test('normalizeWorkOrders menyimpan A/P/Q/OEE per WO, termasuk multi-WO', () => {
  const ws = sampleWs({
    workOrders: [
      { woNumber: 'WO-A', planQty: 1000, scanCount: 900, goodQty: 890, ngCount: 10, availability: 100, performance: 90, quality: 98.9, oee: 89 },
      { woNumber: 'WO-B', planQty: 1000, scanCount: 100, goodQty: 100, ngCount: 0 },
    ],
  });
  const row = buildDraftRow(ws, windowAt(), new Date(2026, 10, 2, 10, 0));
  const wos = JSON.parse(row.work_orders_json);
  assert.deepEqual(wos.map((w) => w.woNumber), ['WO-A', 'WO-B']);
  assert.equal(wos[0].oee, 89);
  assert.equal(wos[0].oeeSource, 'upstream');
  assert.equal(wos[1].oeeSource, 'derived');
  assert.equal(wos[1].performance, 10);
  assert.equal(wos[1].quality, 100);
});

test('WO lintas tengah malam yang masih aktif ikut tersimpan di shift berikutnya', () => {
  const ws = sampleWs({
    workOrders: [
      {
        woNumber: 'WO-OVERNIGHT', planQty: 1500, scanCount: 1200, goodQty: 1190, ngCount: 10,
        startedAt: '2026-11-01T21:00:00+07:00', endedAt: null,
      },
      {
        woNumber: 'WO-TODAY', planQty: 500, scanCount: 50, goodQty: 50, ngCount: 0,
        startedAt: '2026-11-02T09:00:00+07:00', endedAt: null,
      },
    ],
  });
  const win = { ...windowAt(), shiftId: '1', shiftLabel: '1st Shift', shiftNetMin: 435 };
  const row = buildDraftRow(ws, win, new Date(2026, 10, 2, 10, 0));
  assert.deepEqual(JSON.parse(row.work_orders_json).map((w) => w.woNumber), ['WO-OVERNIGHT', 'WO-TODAY']);
});

test('mergeDraft menjaga counter harian monotonik saat WO berganti', () => {
  const win = windowAt();
  const existing = buildDraftRow(sampleWs({ actual: 1000, ng: 5 }), win, new Date(2026, 10, 2, 10, 0));
  const incoming = buildDraftRow(sampleWs({ actual: 700, ng: 2, woNumber: 'WO-2' }), win, new Date(2026, 10, 2, 11, 0));
  const merged = mergeDraft(existing, incoming);
  assert.equal(merged.actual_qty, 1000);
  assert.equal(merged.ng_qty, 5);
  assert.equal(merged.good_qty, 995);
  assert.equal(merged.work_order_no, 'WO-2');
});

test('capture membuat draft SA/FG, termasuk no_data untuk WS yang hilang', () => {
  const db = openReportDb(':memory:');
  const now = new Date(2026, 10, 2, 10, 0);
  const result = captureReportDrafts(db, { workstations: [sampleWs()] }, { shift, graceMin: 10, now });
  assert.equal(result.active, true);
  assert.equal(result.captured, 1);
  assert.equal(result.noData, 1);
  const rows = db.listRows('2026-11-02', '2026-11-02');
  assert.equal(rows.length, 2);
  const sa = rows.find((r) => r.workstation_id === 'SA');
  const fg = rows.find((r) => r.workstation_id === 'FG');
  assert.equal(sa.actual_qty, 1000);
  assert.equal(sa.status, 'draft');
  assert.equal(fg.status, 'draft');
  assert.equal(fg.actual_qty, 0);
  db.close();
});

test('data stale/snapshot tidak menimpa draft, hanya membuat no_data bila belum ada', () => {
  const db = openReportDb(':memory:');
  const now = new Date(2026, 10, 2, 10, 0);
  captureReportDrafts(db, { workstations: [sampleWs()] }, { shift, graceMin: 10, now });
  const stale = sampleWs({ actual: 400, lastSeen: new Date(2026, 9, 1, 10, 0).toISOString() });
  captureReportDrafts(db, { workstations: [stale] }, { shift, graceMin: 10, now: new Date(2026, 10, 2, 11, 0) });
  const sa = db.listRows('2026-11-02', '2026-11-02').find((r) => r.workstation_id === 'SA');
  assert.equal(sa.actual_qty, 1000);
  db.close();
});

test('shift malam menyimpan tanggal produksi hari sebelumnya', () => {
  const db = openReportDb(':memory:');
  const night = { start: '20:00', end: '06:00' };
  const now = new Date(2026, 10, 3, 1, 0);
  const ws = sampleWs({ lastSeen: new Date(2026, 10, 3, 0, 58).toISOString() });
  const result = captureReportDrafts(db, { workstations: [ws] }, { shift: night, graceMin: 10, now });
  assert.equal(result.captured, 1);
  const rows = db.listRows('2026-11-02', '2026-11-02');
  assert.equal(rows.find((r) => r.workstation_id === 'SA').actual_qty, 1000);
  assert.equal(db.listRows('2026-11-03', '2026-11-03').length, 0);
  db.close();
});
