import fs from 'node:fs';
import path from 'node:path';
import PptxGenJS from 'pptxgenjs';
import { REPORT_WORKSTATIONS } from './capture.js';
import { KPI_METRICS } from './kpi.js';

const C = {
  ink: '0F172A',
  muted: '64748B',
  line: 'E2E8F0',
  panel: 'F8FAFC',
  green: '22C55E',
  amber: 'F59E0B',
  red: 'EF4444',
  blue: '3B82F6',
  cyan: '0891B2',
  purple: '8B5CF6',
  white: 'FFFFFF',
  dark: '1E293B',
};

const FONT = 'Calibri';
const fmtPct = (v) => `${(Number(v) || 0).toFixed(1)}%`;
const fmtNum = (v) => (Number(v) || 0).toLocaleString('en-US');
const shortDate = (date) => {
  const d = new Date(`${date}T00:00:00`);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
};

function addHeader(pptx, slide, title, subtitle) {
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.08, fill: { color: C.green }, line: { color: C.green } });
  slide.addText(title, {
    x: 0.45, y: 0.22, w: 9.5, h: 0.42, fontFace: FONT, fontSize: 20, bold: true, color: C.ink,
  });
  if (subtitle) {
    slide.addText(subtitle, {
      x: 0.45, y: 0.63, w: 9.6, h: 0.28, fontFace: FONT, fontSize: 10, color: C.muted,
    });
  }
  slide.addText('CENTRAL DASHBOARD', {
    x: 10.1, y: 0.26, w: 2.8, h: 0.22, fontFace: FONT, fontSize: 8, bold: true, color: C.muted, align: 'right',
  });
}

function addFooter(slide, page, total) {
  slide.addText(`${page} / ${total}`, {
    x: 12.1, y: 7.18, w: 0.9, h: 0.2, fontFace: FONT, fontSize: 8, color: C.muted, align: 'right',
  });
  slide.addText('Finalized records only · current draft excluded', {
    x: 0.45, y: 7.18, w: 8, h: 0.2, fontFace: FONT, fontSize: 7, color: C.muted,
  });
}

function kpi(pptx, slide, { x, y, w = 2.1, h = 0.72, label, value, color = C.ink }) {
  slide.addShape(pptx.ShapeType.roundRect, {
    x, y, w, h, rectRadius: 0.06,
    fill: { color: C.panel }, line: { color: C.line, width: 0.75 },
  });
  slide.addText(label, {
    x: x + 0.12, y: y + 0.07, w: w - 0.24, h: 0.2, fontFace: FONT, fontSize: 7.5, color: C.muted,
  });
  slide.addText(value, {
    x: x + 0.12, y: y + 0.27, w: w - 0.24, h: 0.34, fontFace: FONT, fontSize: 17, bold: true, color,
  });
}

function addKpiGrid(pptx, slide, summary, startX, startY) {
  const items = [
    ['Actual', fmtNum(summary.actual), C.green],
    ['Target', fmtNum(summary.target), C.ink],
    ['Achievement', fmtPct(summary.achievement), summary.achievement >= 100 ? C.green : C.amber],
    ['OEE', fmtPct(summary.oee), summary.oee >= 85 ? C.green : C.amber],
    ['NG', fmtNum(summary.ng), summary.ng > 0 ? C.red : C.green],
    ['Downtime', `${fmtNum(summary.plannedDtMin + summary.unplannedDtMin)} min`, C.ink],
  ];
  items.forEach(([label, value, color], i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    kpi(pptx, slide, {
      x: startX + col * 2.25,
      y: startY + row * 0.86,
      w: 2.1,
      h: 0.74,
      label,
      value,
      color,
    });
  });
}

function topCounts(rows, key, limit = 5) {
  const map = new Map();
  for (const r of rows) map.set(r[key], (map.get(r[key]) || 0) + (Number(r.qty ?? r.durationMin) || 0));
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, value]) => ({ name, value }));
}

function addTable(slide, rows, { x, y, w, colW }) {
  slide.addTable(rows, {
    x, y, w,
    colW,
    fontFace: FONT,
    fontSize: 8,
    color: C.ink,
    border: { pt: 0.5, color: C.line },
    valign: 'middle',
    rowH: 0.24,
    autoFit: false,
  });
}

export async function buildPptxReport(report, options = {}) {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  pptx.author = 'Central Dashboard';
  pptx.subject = `Daily Report ${report.period.label}`;
  pptx.title = `Daily Report — ${report.period.label}`;
  pptx.company = 'Central Dashboard';

  const wsSpecs = REPORT_WORKSTATIONS;
  const totalSlides = 4 + wsSpecs.length * 2 + (report.rows.length ? 0 : 1);
  let page = 1;

  const cover = pptx.addSlide();
  cover.background = { color: C.white };
  cover.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 13.333, h: 0.18, fill: { color: C.green }, line: { color: C.green } });
  const logoPath = options.logoPath || path.join(process.cwd(), 'public', 'logo.png');
  if (fs.existsSync(logoPath)) {
    cover.addImage({ path: logoPath, x: 0.6, y: 0.55, w: 1.15, h: 0.55 });
  }
  cover.addText('Daily Production Report', {
    x: 0.6, y: 2.0, w: 11.8, h: 0.8, fontFace: FONT, fontSize: 38, bold: true, color: C.ink,
  });
  cover.addText(report.period.kind === 'weekly' ? 'WEEKLY REPORT' : 'MONTHLY REPORT', {
    x: 0.62, y: 2.85, w: 8, h: 0.35, fontFace: FONT, fontSize: 13, bold: true, color: C.green, charSpacing: 2,
  });
  cover.addText(report.period.label, {
    x: 0.6, y: 3.4, w: 11.8, h: 0.5, fontFace: FONT, fontSize: 20, color: C.ink,
  });
  cover.addText(`Period ${report.period.start} to ${report.period.end}`, {
    x: 0.6, y: 3.95, w: 11.8, h: 0.3, fontFace: FONT, fontSize: 12, color: C.muted,
  });
  cover.addShape(pptx.ShapeType.line, {
    x: 0.6, y: 4.55, w: 5.6, h: 0, line: { color: C.line, width: 1.2 },
  });
  cover.addText('ASSEMBLY LINE   ·   FINAL INSPECTION', {
    x: 0.6, y: 4.75, w: 8, h: 0.3, fontFace: FONT, fontSize: 11, bold: true, color: C.muted,
  });
  cover.addText(`Generated ${new Date(report.generatedAt).toLocaleString('en-GB')}`, {
    x: 0.6, y: 6.75, w: 8, h: 0.25, fontFace: FONT, fontSize: 9, color: C.muted,
  });
  cover.addText(`${report.summary.daysFinal} final day(s) · ${report.summary.daysNoData} no-data day(s)`, {
    x: 8.2, y: 6.75, w: 4.5, h: 0.25, fontFace: FONT, fontSize: 9, color: C.muted, align: 'right',
  });
  page++;

  const summarySlide = pptx.addSlide();
  summarySlide.background = { color: C.white };
  addHeader(pptx, summarySlide, 'Period Summary', `${report.period.label} · ${report.period.start} – ${report.period.end}`);
  let x = 0.45;
  for (const spec of wsSpecs) {
    const s = report.byWs[spec.id];
    summarySlide.addText(spec.name, {
      x, y: 1.05, w: 6.0, h: 0.3, fontFace: FONT, fontSize: 13, bold: true, color: C.ink,
    });
    summarySlide.addText(
      `${s.daysFinal} day(s) final · actual ${fmtNum(s.actual)} / target ${fmtNum(s.target)}`,
      { x, y: 1.36, w: 6.0, h: 0.24, fontFace: FONT, fontSize: 8.5, color: C.muted },
    );
    addKpiGrid(pptx, summarySlide, s, x, 1.72);
    x += 6.2;
  }
  const total = report.summary;
  summarySlide.addShape(pptx.ShapeType.rect, {
    x: 0.45, y: 4.62, w: 12.4, h: 0.012, fill: { color: C.line }, line: { color: C.line },
  });
  summarySlide.addText('COMBINED', {
    x: 0.45, y: 4.78, w: 6, h: 0.3, fontFace: FONT, fontSize: 12, bold: true, color: C.ink,
  });
  const combinedValues = [
    ['Actual', fmtNum(total.actual)],
    ['Target', fmtNum(total.target)],
    ['Achievement', fmtPct(total.achievement)],
    ['OEE', fmtPct(total.oee)],
    ['OTR / PER / QR', `${fmtPct(total.availability)} / ${fmtPct(total.performance)} / ${fmtPct(total.quality)}`],
    ['Unplanned DT', `${fmtNum(total.unplannedDtMin)} min`],
  ];
  combinedValues.forEach(([label, value], i) => {
    const cx = 0.45 + i * 2.08;
    kpi(pptx, summarySlide, { x: cx, y: 5.18, w: 1.95, h: 0.74, label, value, color: C.ink });
  });
  summarySlide.addText(
    report.rows.length
      ? 'Only finalized daily records are aggregated; the current draft is shown on the admin page.'
      : 'No finalized records for this period yet.',
    { x: 0.45, y: 6.35, w: 12.4, h: 0.3, fontFace: FONT, fontSize: 8.5, color: C.muted },
  );
  addFooter(summarySlide, page, totalSlides);
  page++;

  const kpiSlide = pptx.addSlide();
  kpiSlide.background = { color: C.white };
  addHeader(pptx, kpiSlide, 'KPI Scorecard', `${report.period.label} · finalized records only`);
  const kpiSources = [
    ['ASSEMBLY LINE', report.kpi?.SA],
    ['FINAL INSPECTION', report.kpi?.FG],
    ['COMBINED', report.kpi?.combined],
  ];
  if (report.kpi) {
    const kpiRows = [[
      'Metric', 'ASSEMBLY LINE', 'FINAL INSPECTION', 'COMBINED', 'Target',
    ]];
    const fmtKpi = (source, metric) => {
      const value = source?.[metric.key];
      if (metric.fmt === 'peak') return value ? `${fmtNum(value.output)} @ ${value.hour}` : '—';
      if (value == null) return '—';
      if (metric.fmt === 'pct') return fmtPct(value);
      if (metric.fmt === 'min') return `${fmtNum(value)} min`;
      return fmtNum(value);
    };
    for (const metric of KPI_METRICS) {
      const target = metric.target
        ? (metric.target.min !== undefined ? `≥ ${fmtNum(metric.target.min)}` : `≤ ${fmtNum(metric.target.max)}`)
        : '—';
      kpiRows.push([
        metric.label,
        ...kpiSources.map(([, source]) => fmtKpi(source, metric)),
        target,
      ]);
    }
    addTable(kpiSlide, kpiRows, {
      x: 0.45, y: 1.1, w: 12.4,
      colW: [2.6, 2.45, 2.6, 2.25, 1.5],
    });
    kpiSlide.addText(
      'OEE/A/P/Q = average of daily source values · FPY = good/actual (no rework data) · MTTR/MTBF approximated from unplanned downtime events',
      { x: 0.45, y: 6.7, w: 12.4, h: 0.3, fontFace: FONT, fontSize: 8, color: C.muted },
    );
  } else {
    kpiSlide.addText('KPI data not available.', {
      x: 0.6, y: 3.0, w: 11.8, h: 0.5, fontFace: FONT, fontSize: 14, color: C.muted, align: 'center',
    });
  }
  addFooter(kpiSlide, page, totalSlides);
  page++;

  const trendSlide = pptx.addSlide();
  trendSlide.background = { color: C.white };
  addHeader(pptx, trendSlide, 'Hourly output trend', `${report.period.label} · average output per hour across finalized days`);
  const trendHours = [...new Set(wsSpecs.flatMap((s) => (report.hourly?.[s.id] || []).map((h) => h.hour)))]
    .sort((a, b) => a.localeCompare(b));
  if (trendHours.length) {
    const series = wsSpecs.map((spec) => {
      const byHour = new Map((report.hourly?.[spec.id] || []).map((h) => [h.hour, h]));
      return {
        name: spec.name,
        labels: trendHours,
        values: trendHours.map((hour) => byHour.get(hour)?.avgOutput ?? null),
      };
    });
    trendSlide.addChart(pptx.ChartType.line, series, {
      x: 0.45, y: 1.15, w: 12.4, h: 4.6,
      chartColors: [C.green, C.cyan],
      lineSize: 3,
      lineSmooth: true,
      showLegend: true,
      legendPos: 'b',
      legendFontSize: 10,
      catAxisLabelFontSize: 9,
      valAxisLabelFontSize: 9,
      valGridLine: { color: C.line, style: 'dash' },
      title: 'Average output by hour of day',
      showTitle: true,
      titleFontSize: 10,
      titleColor: C.ink,
    });
    trendSlide.addText(
      'Average across recorded hour-slots only — hours absent from a day are skipped, not counted as zero. Detail per date is in the Excel package (Hourly Matrix).',
      { x: 0.45, y: 6.0, w: 12.4, h: 0.3, fontFace: FONT, fontSize: 8.5, color: C.muted },
    );
  } else {
    trendSlide.addText('No hourly detail recorded for this period.', {
      x: 0.6, y: 3.0, w: 11.8, h: 0.5, fontFace: FONT, fontSize: 14, color: C.muted, align: 'center',
    });
  }
  addFooter(trendSlide, page, totalSlides);
  page++;

  for (const spec of wsSpecs) {
    const s = report.byWs[spec.id];
    const daily = report.allRows
      .filter((r) => r.workstationId === spec.id && r.status === 'final')
      .sort((a, b) => a.date.localeCompare(b.date));

    const slide = pptx.addSlide();
    slide.background = { color: C.white };
    addHeader(pptx, slide, `${spec.name} — daily performance`, report.period.label);

    if (!daily.length) {
      slide.addText('No finalized data for this workstation in this period.', {
        x: 0.6, y: 2.8, w: 11.8, h: 0.5, fontFace: FONT, fontSize: 16, color: C.muted, align: 'center',
      });
    } else {
      const labels = daily.map((r) => shortDate(r.date));
      slide.addChart(pptx.ChartType.bar, [
        { name: 'Actual', labels, values: daily.map((r) => r.actualQty) },
        { name: 'Target', labels, values: daily.map((r) => r.targetQty) },
      ], {
        x: 0.45, y: 1.15, w: 7.55, h: 3.15,
        barDir: 'col',
        chartColors: [C.green, 'CBD5E1'],
        showLegend: true,
        legendPos: 'b',
        legendFontSize: 9,
        showValue: false,
        catAxisLabelFontSize: 7,
        catAxisLabelRotate: -45,
        valAxisLabelFontSize: 8,
        valGridLine: { color: C.line, style: 'dash' },
        title: 'Actual vs target (pcs)',
        showTitle: true,
        titleFontSize: 10,
        titleColor: C.ink,
      });
      slide.addChart(pptx.ChartType.line, [
        { name: 'OEE', labels, values: daily.map((r) => r.oee) },
        { name: 'OTR', labels, values: daily.map((r) => r.availability) },
        { name: 'PER', labels, values: daily.map((r) => r.performance) },
        { name: 'QR', labels, values: daily.map((r) => r.quality) },
      ], {
        x: 0.45, y: 4.32, w: 7.55, h: 2.55,
        chartColors: [C.blue, C.cyan, C.purple, C.amber],
        showLegend: true,
        legendPos: 'b',
        legendFontSize: 8,
        catAxisLabelFontSize: 7,
        catAxisLabelRotate: -45,
        valAxisLabelFontSize: 7,
        valAxisMinVal: 0,
        valAxisMaxVal: 100,
        valGridLine: { color: C.line, style: 'dash' },
        title: 'OEE / OTR / PER / QR (%)',
        showTitle: true,
        titleFontSize: 10,
        titleColor: C.ink,
      });
      addKpiGrid(pptx, slide, s, 8.25, 1.18);
      slide.addText('Breakdown', {
        x: 8.25, y: 3.95, w: 4.55, h: 0.25, fontFace: FONT, fontSize: 10, bold: true, color: C.ink,
      });
      slide.addTable([
        ['Good', fmtNum(s.good)],
        ['NG', fmtNum(s.ng)],
        ['Planned downtime', `${fmtNum(s.plannedDtMin)} min`],
        ['Unplanned downtime', `${fmtNum(s.unplannedDtMin)} min`],
        ['Days final / no-data', `${s.daysFinal} / ${s.daysNoData}`],
      ], {
        x: 8.25, y: 4.22, w: 4.55,
        colW: [2.7, 1.85],
        fontFace: FONT, fontSize: 9, color: C.ink,
        border: { pt: 0.5, color: C.line },
        fill: { color: C.panel },
        rowH: 0.32,
        autoFit: false,
      });
    }
    addFooter(slide, page, totalSlides);
    page++;

    const detail = pptx.addSlide();
    detail.background = { color: C.white };
    addHeader(pptx, detail, `${spec.name} — operational detail`, report.period.label);
    const hourly = report.hourly[spec.id] || [];
    if (hourly.length) {
      detail.addChart(pptx.ChartType.bar, [
        { name: 'Avg output', labels: hourly.map((h) => h.hour), values: hourly.map((h) => h.avgOutput) },
        { name: 'Avg NG', labels: hourly.map((h) => h.hour), values: hourly.map((h) => h.avgNg) },
      ], {
        x: 0.45, y: 1.15, w: 7.4, h: 3.3,
        barDir: 'col',
        chartColors: [C.cyan, C.red],
        showLegend: true,
        legendPos: 'b',
        legendFontSize: 9,
        catAxisLabelFontSize: 8,
        valAxisLabelFontSize: 8,
        valGridLine: { color: C.line, style: 'dash' },
        title: 'Average output by hour',
        showTitle: true,
        titleFontSize: 10,
        titleColor: C.ink,
      });
    } else {
      detail.addText('No hourly detail recorded.', {
        x: 0.45, y: 2.1, w: 7.4, h: 0.5, fontFace: FONT, fontSize: 12, color: C.muted, align: 'center',
      });
    }

    const wsDown = report.downtimeRows.filter((r) => r.workstationId === spec.id);
    const wsNg = report.ngRows.filter((r) => r.workstationId === spec.id);
    const downTop = topCounts(wsDown, 'category', 5);
    const ngTop = topCounts(wsNg, 'category', 5);

    detail.addText('Top downtime', {
      x: 8.1, y: 1.15, w: 4.7, h: 0.25, fontFace: FONT, fontSize: 10, bold: true, color: C.ink,
    });
    addTable(detail, downTop.length
      ? [['Category', 'Min'], ...downTop.map((d) => [d.name, d.value])]
      : [['No downtime recorded', '']], {
      x: 8.1, y: 1.45, w: 4.7, colW: [3.55, 1.15],
    });

    detail.addText(`Top NG · ${fmtNum(s.ng)} pcs total`, {
      x: 8.1, y: 3.65, w: 4.7, h: 0.25, fontFace: FONT, fontSize: 10, bold: true, color: C.ink,
    });
    addTable(detail, ngTop.length
      ? [['Category', 'Qty'], ...ngTop.map((n) => [n.name, n.value])]
      : [['No NG recorded', '']], {
      x: 8.1, y: 3.95, w: 4.7, colW: [3.55, 1.15],
    });

    detail.addText(
      `Planned DT ${fmtNum(s.plannedDtMin)} min · Unplanned DT ${fmtNum(s.unplannedDtMin)} min · Source ${daily.some((r) => r.sourceOnline) ? 'online' : 'partial/offline'}`,
      { x: 0.45, y: 4.65, w: 7.4, h: 0.35, fontFace: FONT, fontSize: 9, color: C.muted },
    );
    addFooter(detail, page, totalSlides);
    page++;
  }

  if (!report.rows.length) {
    const slide = pptx.addSlide();
    slide.background = { color: C.white };
    addHeader(pptx, slide, 'No finalized data', report.period.label);
    slide.addText('No daily record has been finalized for this period yet.', {
      x: 0.6, y: 3.0, w: 11.8, h: 0.5, fontFace: FONT, fontSize: 16, color: C.muted, align: 'center',
    });
    addFooter(slide, page, totalSlides);
  }

  const buffer = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.from(buffer);
}
