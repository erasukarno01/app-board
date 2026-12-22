import express from 'express';
import { buildReport, buildTrend, getCoverage, isValidDate } from './aggregate.js';
import { buildExcelReport } from './excel.js';
import { buildPptxReport } from './pptx.js';

const CONTENT_TYPE = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function parsePeriod(query) {
  const kind = query.period === 'monthly' ? 'monthly' : 'weekly';
  const date = query.date ? String(query.date) : null;
  if (date && !isValidDate(date)) {
    return { error: 'Invalid date, expected YYYY-MM-DD' };
  }
  return { kind, date, error: null };
}

function sendError(res, error, status = 500) {
  console.error('[Reports]', error);
  res.status(status).json({ ok: false, error: error?.message || String(error) });
}

export function createReportsRouter({ getDb }) {
  const router = express.Router();

  router.get('/coverage', (req, res) => {
    try {
      res.json({ ok: true, ...getCoverage(getDb()) });
    } catch (error) {
      sendError(res, error, 503);
    }
  });

  router.get('/download', async (req, res) => {
    const parsed = parsePeriod(req.query);
    if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
    const format = String(req.query.format || '').toLowerCase();
    if (!CONTENT_TYPE[format]) {
      return res.status(400).json({ ok: false, error: 'Invalid format, expected xlsx or pptx' });
    }
    try {
      const report = buildReport(getDb(), { period: parsed.kind, date: parsed.date || undefined });
      const buffer = format === 'xlsx'
        ? await buildExcelReport(report)
        : await buildPptxReport(report);
      const filename = `Daily-Report_${parsed.kind}_${report.period.start}_${report.period.end}.${format}`;
      res.setHeader('Content-Type', CONTENT_TYPE[format]);
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('Content-Length', buffer.length);
      res.send(buffer);
    } catch (error) {
      sendError(res, error);
    }
  });

  router.get('/trend', (req, res) => {
    const parsed = parsePeriod(req.query);
    if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
    const rangesRaw = parseInt(req.query.ranges, 10);
    const ranges = Number.isFinite(rangesRaw) ? rangesRaw : undefined;
    try {
      const trend = buildTrend(getDb(), {
        period: parsed.kind,
        date: parsed.date || undefined,
        ranges,
      });
      res.json(trend);
    } catch (error) {
      sendError(res, error, 503);
    }
  });

  router.get('/', (req, res) => {
    const parsed = parsePeriod(req.query);
    if (parsed.error) return res.status(400).json({ ok: false, error: parsed.error });
    try {
      const report = buildReport(getDb(), { period: parsed.kind, date: parsed.date || undefined });
      res.json({ ok: true, ...report });
    } catch (error) {
      sendError(res, error, 503);
    }
  });

  return router;
}
