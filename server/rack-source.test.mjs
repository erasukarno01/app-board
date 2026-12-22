// Sumber CURING PU = project Keeping (rack_settings/rack_slots).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rack-src-'));
const dbPath = path.join(tmpDir, 'stock_fg.db');
{
  const db = new Database(dbPath);
  db.exec(`
    CREATE TABLE rack_settings (id INTEGER PRIMARY KEY, standard_hours REAL, product_per_jig INTEGER, slot_rows INTEGER, slot_cols INTEGER, layer_count INTEGER, max_jigs INTEGER);
    CREATE TABLE rack_slots (key TEXT PRIMARY KEY, layer INTEGER, row_letter TEXT, col INTEGER, jig_id TEXT, start_time TEXT, operator TEXT, product_count INTEGER, wo_full TEXT, model TEXT, in_log_id TEXT);
    INSERT INTO rack_settings VALUES (1, 12, 42, 2, 5, 3, 30);
    INSERT INTO rack_slots VALUES ('L1-A1', 1, 'A', 1, 'JIG-01', '2026-12-21T06:00:00', 'op1', 42, 'WOM2612-035', 'D52-04', NULL);
    INSERT INTO rack_slots VALUES ('L2-B3', 2, 'B', 3, 'JIG-07', '2026-12-21T07:00:00', 'op2', 40, 'WOM2612-034', 'BKJ-00', NULL);
  `);
  db.close();
}
process.env.RACK_DB_PATH = dbPath;
const { readRack } = await import('./index.js');

test('readRack memetakan rack Keeping ke bentuk kartu CURING PU', () => {
  const out = readRack();
  assert.equal(out.settings.rackCount, 3);
  assert.equal(out.settings.slotRows, 2);
  assert.equal(out.settings.slotCols, 5);
  assert.equal(out.settings.standardHours, 12);
  assert.equal(out.settings.productPerTray, 42);
  assert.equal(out.rackCount, 3);
  assert.equal(out.rrActive, true);
  assert.deepEqual(Object.keys(out.slots).sort(), ['R1-A1', 'R2-B3']);
  assert.equal(out.slots['R1-A1'].trayId, 'JIG-01');
  assert.equal(out.slots['R1-A1'].wo_full, 'WOM2612-035');
  assert.equal(out.slots['R2-B3'].productCount, 40);
});

test('readRack: DB Keeping tidak ada -> settings null (kartu menampilkan offline)', () => {
  process.env.RACK_DB_PATH = path.join(tmpDir, 'tidak-ada.db');
  const out = readRack();
  assert.equal(out.settings, null);
});

test.after(() => {
  // Di Windows file SQLite yang masih dibuka koneksi read-only (cache
  // trySqlite) tidak bisa dihapus; biarkan sisa temp dir bila EPERM.
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* EPERM */ }
});
