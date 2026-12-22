import ExcelJS from 'exceljs';
import { REPORT_WORKSTATIONS } from './capture.js';
import { KPI_METRICS } from './kpi.js';

const HEADER_FILL = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
const HEADER_FONT = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
const TITLE_FONT = { bold: true, size: 16, color: { argb: 'FF0F172A' } };
const MUTED_FONT = { size: 9, color: { argb: 'FF475569' } };
const STATUS_LABEL = { final: 'Final', no_data: 'No data', draft: 'Draft' };

const pct = (value) => (Number(value) || 0) / 100;

function wsName(id) {
  return REPORT_WORKSTATIONS.find((w) => w.id === id)?.name || id;
}

function styleHeader(row) {
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FF334155' } } };
  });
  row.height = 24;
}

function applyTable(ws, headerRow, headers, rows, widths, percentColumns = [], barColumns = []) {
  ws.getRow(headerRow).values = headers;
  styleHeader(ws.getRow(headerRow));
  headers.forEach((_, i) => {
    ws.getColumn(i + 1).width = widths[i] || 14;
  });
  rows.forEach((values, idx) => {
    const row = ws.getRow(headerRow + 1 + idx);
    row.values = values;
    row.font = { size: 9 };
    row.alignment = { vertical: 'middle' };
    for (const col of percentColumns) row.getCell(col).numFmt = '0.0%';
  });
  if (rows.length) {
    ws.autoFilter = {
      from: { row: headerRow, column: 1 },
      to: { row: headerRow + rows.length, column: headers.length },
    };
  }
  ws.views = [{ state: 'frozen', ySplit: headerRow }];
  for (const col of barColumns) {
    if (!rows.length) continue;
    const letter = ws.getColumn(col).letter;
    ws.addConditionalFormatting({
      ref: `${letter}${headerRow + 1}:${letter}${headerRow + rows.length}`,
      rules: [{
        type: 'dataBar',
        minLength: 0,
        maxLength: 100,
        color: { argb: 'FF22C55E' },
        showValue: true,
        cfvo: [{ type: 'min' }, { type: 'max' }],
      }],
    });
  }
}

function addNotes(ws, row, lines) {
  lines.forEach((line, i) => {
    const cell = ws.getCell(row + i, 1);
    cell.value = line;
    cell.font = MUTED_FONT;
  });
}

export async function buildExcelReport(report) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Central Dashboard';
  wb.created = new Date(report.generatedAt);

  const summaryWs = wb.addWorksheet('Summary', { properties: { tabColor: { argb: 'FF22C55E' } } });
  summaryWs.mergeCells('A1:M1');
  summaryWs.getCell('A1').value = `Daily Report — ${report.period.kind === 'weekly' ? 'Weekly' : 'Monthly'}`;
  summaryWs.getCell('A1').font = TITLE_FONT;
  summaryWs.getCell('A2').value = `Period: ${report.period.label} (${report.period.start} to ${report.period.end})`;
  summaryWs.getCell('A3').value = `Generated: ${new Date(report.generatedAt).toLocaleString('en-GB')}`;
  summaryWs.getCell('A4').value = 'Only finalized records are included. Current-day drafts are excluded.';
  summaryWs.getCell('A4').font = MUTED_FONT;

  const summaryHeaders = [
    'Workstation', 'Days final', 'Actual', 'Target', 'Achievement', 'Good', 'NG',
    'OEE', 'OTR', 'PER', 'QR', 'Planned DT (min)', 'Unplanned DT (min)',
  ];
  const summaryRows = [];
  for (const spec of REPORT_WORKSTATIONS) {
    const s = report.byWs[spec.id];
    summaryRows.push([
      spec.name, s.daysFinal, s.actual, s.target, pct(s.achievement), s.good, s.ng,
      pct(s.oee), pct(s.availability), pct(s.performance), pct(s.quality),
      s.plannedDtMin, s.unplannedDtMin,
    ]);
  }
  const total = report.summary;
  summaryRows.push([
    'COMBINED', total.daysFinal, total.actual, total.target, pct(total.achievement), total.good, total.ng,
    pct(total.oee), pct(total.availability), pct(total.performance), pct(total.quality),
    total.plannedDtMin, total.unplannedDtMin,
  ]);
  applyTable(
    summaryWs, 6, summaryHeaders, summaryRows,
    [24, 11, 12, 12, 12, 10, 8, 10, 10, 10, 10, 16, 18],
    [5, 8, 9, 10, 11],
    [5, 8, 9, 10, 11],
  );
  summaryWs.getRow(6 + summaryRows.length).font = { bold: true, size: 9 };
  addNotes(summaryWs, 6 + summaryRows.length + 2, [
    `Final days: ${report.summary.daysFinal} · No-data days: ${report.summary.daysNoData} · Missing days: ${report.summary.daysMissing}`,
    'Data source: OEE workstation counters captured automatically at shift end.',
  ]);

  const dailyWs = wb.addWorksheet('Daily Detail', { properties: { tabColor: { argb: 'FF3B82F6' } } });
  dailyWs.mergeCells('A1:W1');
  dailyWs.getCell('A1').value = `Daily Detail — ${report.period.label}`;
  dailyWs.getCell('A1').font = TITLE_FONT;
  const dailyHeaders = [
    'Date', 'Day', 'Workstation', 'Status', 'WO', 'Product code', 'Model', 'Operator',
    'Actual', 'Target', 'Achievement', 'Good', 'NG', 'OEE', 'OTR', 'PER', 'QR',
    'Planned DT', 'Unplanned DT', 'Scans', 'Source', 'Captured at', 'Finalized at',
  ];
  const dailyRows = report.rows.map((r) => [
    r.date,
    new Date(`${r.date}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short' }),
    r.workstationName || wsName(r.workstationId),
    STATUS_LABEL[r.status] || r.status,
    r.workOrderNo || '',
    r.productCode || '',
    r.model || '',
    r.operatorName || '',
    r.actualQty,
    r.targetQty,
    r.targetQty ? pct((r.actualQty / r.targetQty) * 100) : 0,
    r.goodQty,
    r.ngQty,
    pct(r.oee),
    pct(r.availability),
    pct(r.performance),
    pct(r.quality),
    r.plannedDtMin,
    r.unplannedDtMin,
    r.scans,
    r.sourceOnline ? 'online' : 'offline',
    r.capturedAt ? new Date(r.capturedAt).toLocaleString('en-GB') : '',
    r.finalizedAt ? new Date(r.finalizedAt).toLocaleString('en-GB') : '',
  ]);
  applyTable(
    dailyWs, 3, dailyHeaders, dailyRows,
    [11, 6, 19, 10, 16, 18, 9, 14, 9, 9, 12, 9, 8, 9, 9, 9, 9, 12, 14, 9, 9, 20, 20],
    [11, 14, 15, 16, 17],
    [11, 14, 15, 16, 17],
  );

  const hourlyWs = wb.addWorksheet('Hourly Detail', { properties: { tabColor: { argb: 'FF0EA5E9' } } });
  hourlyWs.mergeCells('A1:E1');
  hourlyWs.getCell('A1').value = `Hourly Output Detail — ${report.period.label}`;
  hourlyWs.getCell('A1').font = TITLE_FONT;
  applyTable(
    hourlyWs, 3,
    ['Date', 'Workstation', 'Hour', 'Output', 'NG'],
    report.hourlyRows.map((r) => [r.date, wsName(r.workstationId), r.hour, r.output, r.ng]),
    [11, 19, 8, 10, 8],
    [],
    [4, 5],
  );

  const hourlyAvgWs = wb.addWorksheet('Hourly Average', { properties: { tabColor: { argb: 'FF06B6D4' } } });
  hourlyAvgWs.mergeCells('A1:I1');
  hourlyAvgWs.getCell('A1').value = `Hourly Average — ${report.period.label} (recorded hour-slots only; missing hour = no record)`;
  hourlyAvgWs.getCell('A1').font = TITLE_FONT;
  const avgRows = [];
  for (const spec of REPORT_WORKSTATIONS) {
    for (const h of report.hourly?.[spec.id] || []) {
      avgRows.push([
        spec.name, h.hour, h.occurrences, h.days, h.output,
        h.avgOutput, h.minOutput, h.maxOutput, h.medianOutput, h.avgNg,
      ]);
    }
  }
  applyTable(
    hourlyAvgWs, 3,
    ['Workstation', 'Hour', 'Slots', 'Final days', 'Total output', 'Avg output', 'Min', 'Max', 'Median', 'Avg NG'],
    avgRows,
    [19, 8, 8, 11, 13, 11, 8, 8, 9, 9],
    [6, 10],
    [6, 10],
  );

  const matrixWs = wb.addWorksheet('Hourly Matrix', { properties: { tabColor: { argb: 'FF14B8A6' } } });
  matrixWs.mergeCells('A1:F1');
  matrixWs.getCell('A1').value = `Hourly Matrix (output per date x hour) — ${report.period.label}`;
  matrixWs.getCell('A1').font = TITLE_FONT;
  const allHours = [...new Set(REPORT_WORKSTATIONS.flatMap((s) => report.hourlyMatrix?.[s.id]?.hours || []))].sort();
  const matrixHeader = ['Date', 'Workstation', ...allHours, 'Total', 'NG total'];
  const matrixRows = [];
  for (const spec of REPORT_WORKSTATIONS) {
    const m = report.hourlyMatrix?.[spec.id];
    if (!m) continue;
    for (const date of m.dates) {
      const cells = m.cells[date] || {};
      let rowTotal = 0;
      let rowNg = 0;
      for (const hour of allHours) {
        const cell = cells[hour];
        if (cell) {
          rowTotal += Number(cell.output) || 0;
          rowNg += Number(cell.ng) || 0;
        }
      }
      matrixRows.push([date, spec.name, ...allHours.map((hour) => (cells[hour] ? cells[hour].output : null)), rowTotal || null, rowNg || null]);
    }
  }
  applyTable(
    matrixWs, 3, matrixHeader, matrixRows,
    [11, 19, ...allHours.map(() => 8), 10, 10],
    [...allHours.map((_, i) => i + 3), allHours.length + 3, allHours.length + 4],
    [...allHours.map((_, i) => i + 3), allHours.length + 3, allHours.length + 4],
  );
  if (matrixRows.length) {
    matrixWs.getRow(3 + matrixRows.length + 2).values = [
      'Hour totals', '', ...allHours.map((hour) => {
        const t = REPORT_WORKSTATIONS.flatMap((s) => report.hourlyMatrix?.[s.id]?.hourTotals || []).find((x) => x.hour === hour);
        return t ? t.output : null;
      }),
    ];
  }

  const downtimeWs = wb.addWorksheet('Downtime', { properties: { tabColor: { argb: 'FFF59E0B' } } });
  downtimeWs.mergeCells('A1:F1');
  downtimeWs.getCell('A1').value = `Downtime — ${report.period.label}`;
  downtimeWs.getCell('A1').font = TITLE_FONT;
  applyTable(
    downtimeWs, 3,
    ['Date', 'Workstation', 'Category', 'Kind', 'Minutes', 'Start', 'End'],
    report.downtimeRows.map((r) => [r.date, wsName(r.workstationId), r.category, r.kind, r.durationMin, r.startAt, r.endAt]),
    [11, 19, 24, 11, 9, 20, 20],
  );

  const ngWs = wb.addWorksheet('NG', { properties: { tabColor: { argb: 'FFEF4444' } } });
  ngWs.mergeCells('A1:D1');
  ngWs.getCell('A1').value = `NG Categories — ${report.period.label}`;
  ngWs.getCell('A1').font = TITLE_FONT;
  applyTable(
    ngWs, 3,
    ['Date', 'Workstation', 'Category', 'Qty'],
    report.ngRows.map((r) => [r.date, wsName(r.workstationId), r.category, r.qty]),
    [11, 19, 28, 9],
  );

  const woWs = wb.addWorksheet('Work Orders', { properties: { tabColor: { argb: 'FF8B5CF6' } } });
  woWs.mergeCells('A1:L1');
  woWs.getCell('A1').value = `Work Orders — ${report.period.label}`;
  woWs.getCell('A1').font = TITLE_FONT;
  applyTable(
    woWs, 3,
    ['Date', 'Workstation', 'WO', 'Product code', 'Product name', 'Model', 'Status', 'Plan', 'Scans', 'NG', 'Good', 'Started', 'Ended'],
    report.workOrderRows.map((r) => [
      r.date, wsName(r.workstationId), r.woNumber || '', r.productCode || '', r.productName || '',
      r.model || '', r.status || '', r.planQty || 0, r.scanCount || 0, r.ngCount || 0,
      r.goodQty || 0, r.startedAt || '', r.endedAt || '',
    ]),
    [11, 19, 16, 18, 26, 9, 10, 9, 9, 8, 9, 20, 20],
  );

  if (!report.rows.length && !report.hourlyRows.length) {
    addNotes(summaryWs, 10, ['No finalized records found for this period.']);
  }

  const buffer = await wb.xlsx.writeBuffer();
  return Buffer.from(buffer);
}
