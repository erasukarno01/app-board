import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeOeeMetrics,
  computeShiftTiming,
  computeEffectiveUnplannedDtMin,
  reconcileQuantities,
  sanitizeWorkstationOee,
  sanitizeOeePayload,
  partitionHourlyByWindow,
  segmentedTarget,
  downtimeOverlapMin,
} from './oee-formula.js';

describe('computeOeeMetrics', () => {
  it('computes A, P, Q, OEE and speedPerformance consistently', () => {
    const m = computeOeeMetrics({
      netMin: 450,
      unplannedDtMin: 15,
      actual: 1000,
      good: 995,
      ng: 5,
      target: 1635,
    });
    assert.equal(m.availability, 96.7);
    assert.equal(m.performance, 61.2);
    assert.equal(m.quality, 99.5);
    assert.equal(m.oee, 58.9);
    // Operating time = 435 min -> operating target = 1635 * (435/450) = 1580.5 -> 1000/1580.5 = 63.3%
    assert.equal(m.speedPerformance, 63.3);
    assert.equal(m.achievement, 61.2);
  });

  it('clamps good <= actual and caps OEE components at 100% while keeping achievement uncapped', () => {
    const m = computeOeeMetrics({
      netMin: 450,
      unplannedDtMin: 0,
      actual: 1650,
      good: 1700, // corrupted upstream good > actual
      ng: 10,
      target: 1500,
    });
    assert.equal(m.availability, 100);
    assert.equal(m.performance, 100);
    assert.equal(m.quality, 100);
    assert.equal(m.oee, 100);
    assert.equal(m.achievement, 110);
  });

  it('returns 0 quality and 0 OEE when actual is 0 without fallback', () => {
    const m = computeOeeMetrics({ netMin: 450, unplannedDtMin: 0, actual: 0, target: 1500 });
    assert.equal(m.availability, 100);
    assert.equal(m.performance, 0);
    assert.equal(m.quality, 0);
    assert.equal(m.oee, 0);
  });
});

describe('computeShiftTiming & active downtime', () => {
  it('computes netMinutes and elapsedNet across shift breaks', () => {
    const shift = {
      start: '08:00',
      end: '17:00',
      breaks: [
        { from: '10:00', to: '10:15' },
        { from: '12:00', to: '13:00' },
        { from: '15:00', to: '15:15' },
      ],
    };
    const now = new Date(2026, 11, 18, 12, 30, 0); // halfway through lunch break
    const t = computeShiftTiming(shift, now);
    assert.equal(t.span, 540);
    assert.equal(t.netMinutes, 450);
    // Elapsed 270m - (15m morning break + 30m lunch so far) = 225m = 50%
    assert.equal(t.elapsedNet, 225);
    assert.equal(t.progressRatio, 0.5);
  });

  it('counts ongoing active unplanned downtime up to now', () => {
    const now = new Date('2026-12-18T10:30:00+05:30');
    const ws = {
      status: 'downtime',
      todayStats: { unplannedDtMin: 5 },
      allDowntimes: [
        { categoryName: 'Jam', kind: 'unplanned', startAt: '2026-12-18T10:10:00+05:30', endAt: null },
      ],
    };
    assert.equal(computeEffectiveUnplannedDtMin(ws, now), 20);
  });
});

describe('sanitizeWorkstationOee & sanitizeOeePayload', () => {
  const shift = {
    start: '08:00',
    end: '17:00',
    breaks: [
      { from: '10:00', to: '10:15' },
      { from: '12:00', to: '13:00' },
      { from: '15:00', to: '15:15' },
    ],
    netMinutes: 450,
  };

  it('reconciles hourly shift output when WO changes mid-shift', () => {
    const now = new Date(2026, 11, 18, 12, 30, 0); // 225/450 = 50% elapsed
    const ws = {
      workstationId: 'FG',
      workstationName: 'FINAL INSPECTION',
      isOnline: true,
      lastSeen: now.toISOString(),
      dailyTarget: 1600,
      workOrder: { woNumber: 'WO-NEW', goodQty: 30, ngCount: 0, scanCount: 30, oee: 25 },
      todayStats: { totalScans: 30, totalNg: 0, unplannedDtMin: 0, oee: 25, availability: 100, performance: 25, quality: 100 },
      hourlyData: [
        { hour: '08:00', output: 250, ng: 0 },
        { hour: '09:00', output: 250, ng: 0 },
        { hour: '10:00', output: 200, ng: 0 },
        { hour: '11:00', output: 100, ng: 0 },
      ],
      allDowntimes: [],
    };
    const out = sanitizeWorkstationOee(ws, { shift, now });
    assert.equal(out.oeeDerived, true);
    // Expected by 12:30 = 1600 * 0.5 = 800; hourly sum = 800 -> P = 100%, A = 100%, Q = 100%, OEE = 100%
    assert.equal(out.todayStats.totalScans, 800);
    assert.equal(out.todayStats.performance, 100);
    assert.equal(out.todayStats.oee, 100);
  });

  it('excludes non-production workstations (DESKTOP7G4HA / WS-UNKNOWN) from summary averageOee', () => {
    const now = new Date(2026, 11, 18, 17, 0, 0);
    const payload = {
      workstations: [
        {
          workstationId: 'SA',
          workstationName: 'ASSEMBLY LINE',
          isOnline: true,
          lastSeen: now.toISOString(),
          dailyTarget: 1000,
          workOrder: { woNumber: 'W1', goodQty: 900, ngCount: 0 },
          todayStats: { totalScans: 900, totalNg: 0, unplannedDtMin: 0 },
          hourlyData: [{ hour: '08:00', output: 900, ng: 0 }],
        },
        {
          workstationId: 'FG',
          workstationName: 'FINAL INSPECTION',
          isOnline: true,
          lastSeen: now.toISOString(),
          dailyTarget: 1000,
          workOrder: { woNumber: 'W2', goodQty: 800, ngCount: 0 },
          todayStats: { totalScans: 800, totalNg: 0, unplannedDtMin: 0 },
          hourlyData: [{ hour: '08:00', output: 800, ng: 0 }],
        },
        {
          workstationId: 'DESKTOP7G4HA',
          workstationName: 'Workstation INCL-Shopfloor',
          isOnline: false,
          lastSeen: '2026-11-26T10:04:27Z',
          todayStats: { totalScans: 0, totalNg: 0, oee: 0 },
          hourlyData: [],
        },
      ],
    };
    const out = sanitizeOeePayload(payload, { shift, now });
    assert.equal(out.summary.totalWorkstations, 2);
    assert.equal(out.summary.onlineCount, 2);
    assert.equal(out.summary.offlineCount, 0);
    assert.equal(out.summary.averageOee, 85); // (90 + 80) / 2, NOT (90 + 80 + 0) / 3 = 56.7
  });

  it('multi-shift: hourly dipartisi per window dan target kapasitas penuh', () => {
    const shift = { start: '06:00', end: '14:00', breaks: [{ from: '08:00', to: '08:15' }, { from: '12:00', to: '12:30' }], netMinutes: 435 };
    const now = new Date(2026, 11, 21, 10, 0, 0); // 10:00 di window 1
    const hourly = [
      { hour: '06:00', output: 100, ng: 0 },
      { hour: '07:00', output: 50, ng: 0 },
      { hour: '14:00', output: 900, ng: 0 }, // milik shift 2
      { hour: '21:00', output: 700, ng: 0 }, // milik shift 2
    ];
    const part = partitionHourlyByWindow(hourly, shift, now);
    assert.deepEqual(part.map((h) => h.hour), ['06:00', '07:00']);

    const ws = {
      workstationId: 'SA', workstationName: 'ASSEMBLY LINE', isOnline: true, lastSeen: now.toISOString(),
      dailyTarget: 1450,
      workOrder: { woNumber: 'W2', goodQty: 150, ngCount: 0, scanCount: 150, idealCycleTimeSec: 16.5, actualStartedAt: '2026-12-21 06:00:00' },
      workOrders: [
        { woNumber: 'W1', idealCycleTimeSec: 22.5, actualStartedAt: '2026-12-21 06:00:00', endedAt: '2026-12-21 08:00:00', scanCount: 100 },
        { woNumber: 'W2', idealCycleTimeSec: 16.5, actualStartedAt: '2026-12-21 08:00:00', scanCount: 50 },
      ],
      todayStats: { totalScans: 1000, totalNg: 0, unplannedDtMin: 0, oee: 80, availability: 100, performance: 80, quality: 100 },
      hourlyData: hourly,
      allDowntimes: [],
    };
    const out = sanitizeWorkstationOee(ws, { shift: { ...shift, windows: [{ id: '1', ...shift }, { id: '2', start: '14:00', end: '22:00', breaks: [{ from: '16:00', to: '16:15' }, { from: '20:00', to: '20:30' }], netMinutes: 435 }] }, now });
    // Actual hanya jam window 1 (bukan 1.750 gabungan semua jam).
    assert.equal(out.todayStats.totalScans, 150);
    // Target shift = kapasitas penuh window (435 mnt × 60/16,5 = 1.581),
    // bukan diprorata masa hidup WO.
    assert.equal(out.dailyTarget, 1581);
    // Target per jam = kapasitas ideal jam penuh, bukan dipotong batas WO.
    assert.equal(out.hourTargets['06:00'], 218);
    assert.equal(out.hourTargets['13:00'], 218);
    // Target segmen 06-10 = (2 jam @22,5 dtk) + (2 jam @16,5 dtk) diskala net/span 435/480.
    const seg = segmentedTarget(ws, new Date(2026, 11, 21, 6, 0), new Date(2026, 11, 21, 10, 0));
    assert.ok(Math.abs(seg - (120 * 60 / 22.5 + 120 * 60 / 16.5)) < 0.5);
  });

  it('multi-shift: window baru tanpa record tidak membawa actual shift sebelumnya', () => {
    const windows = [
      { id: '1', start: '06:00', end: '14:00', breaks: [], netMinutes: 435 },
      { id: '2', start: '14:00', end: '22:00', breaks: [], netMinutes: 435 },
    ];
    const now = new Date(2026, 11, 21, 14, 20);
    const ws = {
      workstationId: 'FG', workstationName: 'FINAL INSPECTION', isOnline: true, lastSeen: now.toISOString(),
      dailyTarget: 1635,
      workOrder: { woNumber: 'W32', status: 'completed', goodQty: 1500, ngCount: 0, scanCount: 1500, idealCycleTimeSec: 16.5, actualStartedAt: '2026-12-21 06:03:07', endedAt: '2026-12-21 13:14:00' },
      workOrders: [{ woNumber: 'W32', idealCycleTimeSec: 16.5, actualStartedAt: '2026-12-21 06:03:07', endedAt: '2026-12-21 13:14:00' }],
      todayStats: { totalScans: 1500, totalNg: 0, unplannedDtMin: 0, oee: 100, availability: 100, performance: 100, quality: 100 },
      hourlyData: [{ hour: '06:00', output: 200, ng: 0 }, { hour: '13:00', output: 80, ng: 0 }],
      allDowntimes: [],
    };
    const out = sanitizeWorkstationOee(ws, { shift: { ...windows[1], windows }, now });
    assert.equal(out.todayStats.totalScans, 0);
    assert.equal(out.todayStats.oee, 0);
  });

  it('multi-shift: hourly hari sebelumnya dibuang, actual dari counter WO hari ini', () => {
    const windows = [
      { id: '1', start: '06:00', end: '14:00', breaks: [], netMinutes: 435 },
      { id: '2', start: '14:00', end: '22:00', breaks: [], netMinutes: 435 },
    ];
    const now = new Date(2026, 11, 22, 8, 10);
    const base = {
      workstationId: 'SA', workstationName: 'ASSEMBLY LINE', isOnline: true, lastSeen: now.toISOString(), dailyTarget: 1635,
      workOrder: { woNumber: 'W36', status: 'paused', scanCount: 380, goodQty: 380, ngCount: 0, idealCycleTimeSec: 16.5, actualStartedAt: '2026-12-22 06:07:35' },
      workOrders: [{ woNumber: 'W36', scanCount: 380, goodQty: 380, ngCount: 0, actualStartedAt: '2026-12-22 06:07:35', status: 'paused' }],
      todayStats: { totalScans: 380, totalNg: 0, unplannedDtMin: 0, oee: 82.5, availability: 100, performance: 82.5, quality: 100 },
      // deret kemarin: 589 pcs padahal counter WO hari ini baru 380
      hourlyData: [{ hour: '06:00', output: 187, ng: 0 }, { hour: '07:00', output: 232, ng: 0 }, { hour: '08:00', output: 170, ng: 0 }],
      allDowntimes: [],
    };
    const out = sanitizeWorkstationOee(base, { shift: { ...windows[0], windows }, now });
    assert.equal(out.hourlyStale, true);
    assert.deepEqual(out.hourlyData, []);
    assert.equal(out.todayStats.totalScans, 380);
    // Hourly yang wajar untuk counter hari ini TIDAK dibuang.
    const ok = sanitizeWorkstationOee({
      ...base,
      workOrders: [{ ...base.workOrders[0], scanCount: 600, goodQty: 600 }],
      todayStats: { ...base.todayStats, totalScans: 600 },
    }, { shift: { ...windows[0], windows }, now });
    assert.equal(ok.hourlyStale, undefined);
    assert.equal(ok.hourlyData.length, 3);
  });

  it('computeEffectiveUnplannedDtMin membatasi DT mustahil ke waktu berjalan window', () => {
    const now = new Date(2026, 11, 22, 8, 10);
    const ws = { todayStats: { unplannedDtMin: 46745 }, allDowntimes: [] };
    const range = { startAt: new Date(2026, 11, 22, 6, 0), endAt: new Date(2026, 11, 22, 14, 0) };
    // 08:10 - 06:00 = 130 menit; 46.745 menit mustahil.
    assert.equal(computeEffectiveUnplannedDtMin(ws, now, range), 130);
  });

  it('downtimeOverlapMin hanya menghitung irisan dengan window', () => {
    const events = [
      { categoryName: 'Breakdown', kind: 'unplanned', startAt: '2026-12-21T05:30:00', endAt: '2026-12-21T06:10:00' },
      { categoryName: 'Setup', kind: 'planned', startAt: '2026-12-21T09:00:00', endAt: '2026-12-21T09:20:00' },
    ];
    const start = new Date('2026-12-21T06:00:00');
    const end = new Date('2026-12-21T14:00:00');
    assert.equal(downtimeOverlapMin(events, 'unplanned', start, end), 10);
    assert.equal(downtimeOverlapMin(events, 'planned', start, end), 20);
  });

  it('reconciles quantities cleanly when good + ng mismatch scanCount', () => {
    const q = reconcileQuantities({
      workOrder: { goodQty: 95, ngCount: 5, scanCount: 98 },
      todayStats: { totalScans: 98, totalNg: 5 },
      hourlyData: [{ hour: '08:00', output: 110, ng: 5 }],
    });
    assert.equal(q.actual, 110);
    assert.equal(q.ng, 5);
    assert.equal(q.good, 105);
  });
});
