import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { openReportDb } from './reports/db.js';
import { buildDraftRow } from './reports/capture.js';
import { createReportsRouter } from './reports/routes.js';
import { fmtLocalDate, startOfLocalDay } from './reports/dates.js';

function win(date) {
  return {
    productionDate: date,
    startAt: new Date(`${date}T08:00:00`),
    endAt: new Date(`${date}T17:00:00`),
    captureUntil: new Date(`${date}T17:10:00`),
  };
}

function ws(id, name, actual) {
  return {
    workstationId: id,
    workstationName: name,
    isOnline: true,
    lastSeen: new Date().toISOString(),
    dailyTarget: 1000,
    workOrder: { woNumber: `WO-${id}`, model: 'D52-03', planQty: 1000, goodQty: actual, ngCount: 0 },
    todayStats: { totalScans: actual, totalNg: 0, oee: 90, availability: 95, performance: 94, quality: 99.9 },
    hourlyData: [{ hour: '08:00', output: actual, ng: 0 }],
    allDowntimes: [],
    ngDistribution: [],
    workOrders: [],
  };
}

async function withServer(fn) {
  const db = openReportDb(':memory:');
  const today = fmtLocalDate(startOfLocalDay(new Date()));
  db.upsertDraft(buildDraftRow(ws('SA', 'ASSEMBLY LINE', 800), win(today), new Date()));
  db.upsertDraft(buildDraftRow(ws('FG', 'FINAL INSPECTION', 900), win(today), new Date()));
  db.finalizeDue(new Date(Date.now() + 2 * 86400000));

  const app = express();
  app.use('/api/reports', createReportsRouter({ getDb: () => db }));
  const server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await fn({ base, db, today });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }
}

test('GET /api/reports mengembalikan periode dan ringkasan', async () => {
  await withServer(async ({ base, today }) => {
    const res = await fetch(`${base}/api/reports?period=weekly&date=${today}`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.period.kind, 'weekly');
    assert.equal(body.summary.actual, 1700);
    assert.equal(body.byWs.SA.actual, 800);
    assert.equal(body.rows.length, 2);
  });
});

test('GET /api/reports/trend mengembalikan N periode ascending', async () => {
  await withServer(async ({ base, today }) => {
    const res = await fetch(`${base}/api/reports/trend?period=weekly&date=${today}&ranges=2`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.ok, true);
    assert.equal(body.ranges.length, 2);
    const [older, current] = body.ranges;
    assert.ok(older.period.end < current.period.start);
    assert.ok(older.period.start < current.period.start);
    assert.ok(current.kpi.SA);
    assert.equal(current.summary.actual, 1700);
  });
});

test('GET /api/reports/coverage dan validasi parameter', async () => {
  await withServer(async ({ base }) => {
    const coverage = await fetch(`${base}/api/reports/coverage`);
    assert.equal(coverage.status, 200);
    const body = await coverage.json();
    assert.equal(body.ok, true);
    assert.ok(body.firstDate);

    const badDate = await fetch(`${base}/api/reports?period=weekly&date=2026-13-40`);
    assert.equal(badDate.status, 400);
    const badFormat = await fetch(`${base}/api/reports/download?period=weekly&format=pdf`);
    assert.equal(badFormat.status, 400);
  });
});

test('download XLSX mengirim file dengan header yang benar', async () => {
  await withServer(async ({ base, today }) => {
    const res = await fetch(`${base}/api/reports/download?period=weekly&date=${today}&format=xlsx`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-type'), /spreadsheetml/);
    assert.match(res.headers.get('content-disposition'), /attachment; filename="Daily-Report_weekly_/);
    const buffer = Buffer.from(await res.arrayBuffer());
    assert.equal(buffer.subarray(0, 2).toString(), 'PK');
    assert.ok(buffer.length > 2000);
  });
});
