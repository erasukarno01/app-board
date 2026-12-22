import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { mergeDraft } from './capture.js';
import { computeOeeMetrics } from '../oee-formula.js';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS daily_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  production_date TEXT NOT NULL,
  workstation_id TEXT NOT NULL,
  workstation_name TEXT NOT NULL DEFAULT '',
  shift_id TEXT NOT NULL DEFAULT '1',
  shift_name TEXT NOT NULL DEFAULT '',
  shift_net_min INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'final', 'no_data')),
  work_order_no TEXT,
  product_code TEXT,
  model TEXT,
  operator_name TEXT,
  plan_qty INTEGER NOT NULL DEFAULT 0,
  target_qty INTEGER NOT NULL DEFAULT 0,
  actual_qty INTEGER NOT NULL DEFAULT 0,
  good_qty INTEGER NOT NULL DEFAULT 0,
  ng_qty INTEGER NOT NULL DEFAULT 0,
  scans INTEGER NOT NULL DEFAULT 0,
  oee REAL NOT NULL DEFAULT 0,
  availability REAL NOT NULL DEFAULT 0,
  performance REAL NOT NULL DEFAULT 0,
  quality REAL NOT NULL DEFAULT 0,
  planned_dt_min INTEGER NOT NULL DEFAULT 0,
  unplanned_dt_min INTEGER NOT NULL DEFAULT 0,
  shift_start_at TEXT,
  shift_end_at TEXT,
  capture_until_at TEXT,
  source_online INTEGER NOT NULL DEFAULT 0,
  is_snapshot INTEGER NOT NULL DEFAULT 0,
  captured_at TEXT NOT NULL,
  finalized_at TEXT,
  hourly_json TEXT NOT NULL DEFAULT '[]',
  downtime_json TEXT NOT NULL DEFAULT '[]',
  ng_json TEXT NOT NULL DEFAULT '[]',
  work_orders_json TEXT NOT NULL DEFAULT '[]',
  payload_json TEXT,
  UNIQUE (production_date, shift_id, workstation_id)
);
CREATE INDEX IF NOT EXISTS idx_daily_reports_date ON daily_reports (production_date);
CREATE INDEX IF NOT EXISTS idx_daily_reports_status ON daily_reports (status);
`;

const COLUMNS = [
  'production_date', 'workstation_id', 'workstation_name', 'shift_id', 'shift_name', 'shift_net_min', 'status',
  'work_order_no', 'product_code', 'model', 'operator_name',
  'plan_qty', 'target_qty', 'actual_qty', 'good_qty', 'ng_qty', 'scans',
  'oee', 'availability', 'performance', 'quality',
  'planned_dt_min', 'unplanned_dt_min',
  'shift_start_at', 'shift_end_at', 'capture_until_at',
  'source_online', 'is_snapshot', 'captured_at', 'finalized_at',
  'hourly_json', 'downtime_json', 'ng_json', 'work_orders_json', 'payload_json',
];

const INSERT_SQL = `INSERT INTO daily_reports (${COLUMNS.join(', ')})
VALUES (${COLUMNS.map((c) => `@${c}`).join(', ')})`;

const UPDATE_SQL = `UPDATE daily_reports SET ${COLUMNS.filter((c) => c !== 'production_date' && c !== 'shift_id' && c !== 'workstation_id')
  .map((c) => `${c} = @${c}`).join(', ')}
WHERE production_date = @production_date AND shift_id = @shift_id AND workstation_id = @workstation_id AND status = 'draft'`;

function withDefaults(row) {
  const out = { ...row };
  for (const key of COLUMNS) {
    if (out[key] === undefined) out[key] = null;
  }
  out.status = out.status || 'draft';
  out.workstation_name = out.workstation_name || '';
  out.shift_id = out.shift_id || '1';
  out.shift_name = out.shift_name || '';
  out.shift_net_min = Number(out.shift_net_min) || 0;
  out.plan_qty = Number(out.plan_qty) || 0;
  out.target_qty = Number(out.target_qty) || 0;
  out.actual_qty = Number(out.actual_qty) || 0;
  out.good_qty = Number(out.good_qty) || 0;
  out.ng_qty = Number(out.ng_qty) || 0;
  out.scans = Number(out.scans) || 0;
  out.oee = Number(out.oee) || 0;
  out.availability = Number(out.availability) || 0;
  out.performance = Number(out.performance) || 0;
  out.quality = Number(out.quality) || 0;
  out.planned_dt_min = Number(out.planned_dt_min) || 0;
  out.unplanned_dt_min = Number(out.unplanned_dt_min) || 0;
  out.source_online = out.source_online ? 1 : 0;
  out.is_snapshot = out.is_snapshot ? 1 : 0;
  out.captured_at = out.captured_at || new Date().toISOString();
  out.hourly_json = out.hourly_json || '[]';
  out.downtime_json = out.downtime_json || '[]';
  out.ng_json = out.ng_json || '[]';
  out.work_orders_json = out.work_orders_json || '[]';
  return out;
}

export function defaultReportDbPath() {
  return process.env.REPORT_DB_PATH || path.join(process.cwd(), 'data', 'reports.db');
}

export function openReportDb(filePath = defaultReportDbPath()) {
  const resolved = filePath === ':memory:' ? filePath : path.resolve(filePath);
  if (resolved !== ':memory:') fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const db = new Database(resolved);
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');
  db.pragma('busy_timeout = 5000');
  db.exec(SCHEMA);
  const cols = new Set(db.prepare('PRAGMA table_info(daily_reports)').all().map((c) => c.name));
  if (!cols.has('shift_id')) db.exec("ALTER TABLE daily_reports ADD COLUMN shift_id TEXT NOT NULL DEFAULT '1'");
  if (!cols.has('shift_net_min')) db.exec('ALTER TABLE daily_reports ADD COLUMN shift_net_min INTEGER NOT NULL DEFAULT 0');

  const getStmt = db.prepare('SELECT * FROM daily_reports WHERE production_date = ? AND shift_id = ? AND workstation_id = ?');
  const insertStmt = db.prepare(INSERT_SQL);
  const updateStmt = db.prepare(UPDATE_SQL);
  const insertIgnoreStmt = db.prepare(`${INSERT_SQL} ON CONFLICT (production_date, shift_id, workstation_id) DO NOTHING`);
  const dueStmt = db.prepare("SELECT * FROM daily_reports WHERE status = 'draft' AND capture_until_at IS NOT NULL AND capture_until_at <= ?");
  const finalizeStmt = db.prepare("UPDATE daily_reports SET status = ?, finalized_at = ? WHERE id = ? AND status = 'draft'");
  // Draft menyimpan OEE berbasis target sejauh shift berjalan; saat final
  // dihitung ulang dengan target penuh agar konsisten antar hari.
  const finalMetricsStmt = db.prepare('UPDATE daily_reports SET oee = ?, availability = ?, performance = ?, quality = ? WHERE id = ?');
  const rangeStmt = db.prepare('SELECT * FROM daily_reports WHERE production_date >= ? AND production_date <= ? ORDER BY production_date ASC, shift_id ASC, workstation_id ASC');
  const coverageStmt = db.prepare(`
    SELECT MIN(production_date) AS first_date, MAX(production_date) AS last_date,
           COUNT(DISTINCT production_date) AS days, COUNT(*) AS rows,
           MAX(CASE WHEN status = 'final' THEN production_date END) AS last_final_date,
           MAX(finalized_at) AS last_finalized_at
    FROM daily_reports
  `);

  const upsertTx = db.transaction((input) => {
    const existing = getStmt.get(input.production_date, input.shift_id || '1', input.workstation_id);
    if (existing && existing.status !== 'draft') return { skipped: true, merged: existing };
    const merged = withDefaults(mergeDraft(existing || null, input));
    if (existing) updateStmt.run(merged);
    else insertStmt.run(merged);
    return { skipped: false, merged };
  });

  const ensureTx = db.transaction((input) => {
    const shiftId = input.shift_id || '1';
    const existing = getStmt.get(input.production_date, shiftId, input.workstation_id);
    if (existing) return false;
    insertIgnoreStmt.run(withDefaults({
      status: 'draft',
      shift_id: shiftId,
      plan_qty: 0,
      target_qty: 0,
      actual_qty: 0,
      good_qty: 0,
      ng_qty: 0,
      scans: 0,
      oee: 0,
      availability: 0,
      performance: 0,
      quality: 0,
      planned_dt_min: 0,
      unplanned_dt_min: 0,
      finalized_at: null,
      hourly_json: '[]',
      downtime_json: '[]',
      ng_json: '[]',
      work_orders_json: '[]',
      payload_json: null,
      ...input,
    }));
    return true;
  });

  const finalizeTx = db.transaction((nowIso) => {
    const due = dueStmt.all(nowIso);
    let finalized = 0;
    for (const row of due) {
      const hasData = Number(row.actual_qty) > 0 || Number(row.scans) > 0 || Boolean(row.payload_json);
      const status = hasData ? 'final' : 'no_data';
      if (hasData) {
        const m = computeOeeMetrics({
          netMin: row.shift_net_min,
          unplannedDtMin: row.unplanned_dt_min,
          actual: row.actual_qty,
          good: row.good_qty,
          ng: row.ng_qty,
          target: row.target_qty,
          fallback: row,
        });
        finalMetricsStmt.run(m.oee, m.availability, m.performance, m.quality, row.id);
      }
      finalized += finalizeStmt.run(status, nowIso, row.id).changes;
    }
    return finalized;
  });

  return {
    raw: db,
    path: resolved,
    upsertDraft(row) {
      return upsertTx(withDefaults(row));
    },
    ensureNoDataDraft(row) {
      return ensureTx(row);
    },
    finalizeDue(now = new Date()) {
      return finalizeTx(now.toISOString());
    },
    listRows(start, end) {
      return rangeStmt.all(start, end);
    },
    coverage() {
      const row = coverageStmt.get();
      return {
        firstDate: row?.first_date || null,
        lastDate: row?.last_date || null,
        days: row?.days || 0,
        rows: row?.rows || 0,
        lastFinalDate: row?.last_final_date || null,
        lastFinalizedAt: row?.last_finalized_at || null,
      };
    },
    close() {
      db.close();
    },
  };
}
