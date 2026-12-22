import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { openReportDb } from './reports/db.js';
import { buildDraftRow } from './reports/capture.js';
import { buildReport } from './reports/aggregate.js';
import { buildExcelReport } from './reports/excel.js';
import { buildPptxReport } from './reports/pptx.js';

function win(date) {
  return {
    productionDate: date,
    startAt: new Date(`${date}T08:00:00+07:00`),
    endAt: new Date(`${date}T17:00:00+07:00`),
    captureUntil: new Date(`${date}T17:10:00+07:00`),
  };
}

function ws(id, name, actual) {
  return {
    workstationId: id,
    workstationName: name,
    isOnline: true,
    lastSeen: '2026-11-02T16:59:00+07:00',
    dailyTarget: 1000,
    workOrder: { woNumber: `WO-${id}`, productCode: 'D52-H5810-03', model: 'D52-03', operatorName: 'Admin', shiftName: 'Regular', planQty: 1000, goodQty: actual - 2, ngCount: 2 },
    todayStats: { totalScans: actual, totalNg: 2, plannedDtMin: 30, unplannedDtMin: 10, oee: 88, availability: 95, performance: 93, quality: 99.5 },
    hourlyData: [{ hour: '08:00', output: actual - 10, ng: 1 }, { hour: '09:00', output: 10, ng: 1 }],
    allDowntimes: [{ categoryName: 'Breakdown', kind: 'unplanned', durationMin: 10, startAt: '2026-11-02T10:00:00+07:00', endAt: '2026-11-02T10:10:00+07:00' }],
    ngDistribution: [{ category: 'Solder', qty: 2 }],
    workOrders: [],
  };
}

function seededReport() {
  const db = openReportDb(':memory:');
  const date = '2026-11-02';
  db.upsertDraft(buildDraftRow(ws('SA', 'ASSEMBLY LINE', 1000), win(date), new Date(`${date}T17:00:00+07:00`)));
  db.upsertDraft(buildDraftRow(ws('FG', 'FINAL INSPECTION', 900), win(date), new Date(`${date}T17:00:00+07:00`)));
  db.finalizeDue(new Date(`${date}T17:11:00+07:00`));
  const report = buildReport(db, { period: 'weekly', date, now: new Date('2026-11-03T08:00:00+07:00') });
  return { db, report };
}

test('Excel berisi 9 sheet dan data final terbaca kembali', async () => {
  const { db, report } = seededReport();
  const buffer = await buildExcelReport(report);
  assert.ok(buffer.length > 2000);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  assert.deepEqual(wb.worksheets.map((w) => w.name), [
    'Summary', 'KPI Scorecard', 'Daily Detail', 'Hourly Detail', 'Hourly Average',
    'Hourly Matrix', 'Downtime', 'NG', 'Work Orders',
  ]);
  const daily = wb.getWorksheet('Daily Detail');
  assert.equal(daily.getCell('A4').value, '2026-11-02');
  assert.equal(daily.getCell('C4').value, 'FINAL INSPECTION');
  assert.equal(daily.getCell('I4').value, 900);
  assert.equal(daily.getCell('C5').value, 'ASSEMBLY LINE');
  assert.equal(daily.getCell('I5').value, 1000);
  const summary = wb.getWorksheet('Summary');
  assert.equal(summary.getCell('A7').value, 'ASSEMBLY LINE · Both shifts');
  assert.equal(summary.getCell('C7').value, 1000);

  const kpi = wb.getWorksheet('KPI Scorecard');
  assert.equal(kpi.getCell('A5').value, 'Achievement');
  assert.ok(Math.abs(Number(kpi.getCell('B5').value) - 1) < 1e-9);
  assert.equal(kpi.getCell('F5').value, 'Actual / Target');

  const hourlyDetail = wb.getWorksheet('Hourly Detail');
  assert.equal(hourlyDetail.getCell('A4').value, '2026-11-02');
  assert.equal(hourlyDetail.getCell('D4').value, 890);

  const hourlyAvg = wb.getWorksheet('Hourly Average');
  assert.equal(hourlyAvg.getCell('A4').value, 'ASSEMBLY LINE');
  assert.ok(Number(hourlyAvg.getCell('F4').value) > 0);

  const matrix = wb.getWorksheet('Hourly Matrix');
  assert.equal(matrix.getCell('A4').value, '2026-11-02');
  assert.ok(Number(matrix.getCell('E4').value) > 0 || Number(matrix.getCell('D4').value) > 0);
  db.close();
});

test('PPTX valid: ZIP, minimal 6 slide, berisi nama workstation', async () => {
  const { db, report } = seededReport();
  const buffer = await buildPptxReport(report);
  assert.equal(buffer.subarray(0, 2).toString(), 'PK');
  const zip = await JSZip.loadAsync(buffer);
  const slides = Object.keys(zip.files).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name));
  assert.ok(slides.length >= 6, `slides=${slides.length}`);
  let text = '';
  for (const name of slides) text += await zip.file(name).async('string');
  assert.match(text, /ASSEMBLY LINE/);
  assert.match(text, /FINAL INSPECTION/);
  assert.match(text, /Period Summary/);
  db.close();
});
