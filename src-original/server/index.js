import express from 'express';
import cors from 'cors';
import axios from 'axios';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openReportDb } from './reports/db.js';
import { captureReportDrafts } from './reports/capture.js';
import { createReportsRouter } from './reports/routes.js';
import { fileURLToPath } from 'node:url';

const app = express();
const PORT = 3092;

// .env minimal (tanpa dep): KEY=VALUE per baris, # komentar.
// Dipanggil sekali saat boot DAN tiap polling (reload) agar ubah .env
// (mis. DAILY_TARGET_*) berlaku otomatis max 1 siklus poll tanpa restart service.
const ENV_FILE_KEYS = new Set();
function loadEnvFile({ reload = false } = {}) {
  try {
    const p = path.join(process.cwd(), '.env');
    if (!fs.existsSync(p)) return { ok: false, reason: 'no .env file' };
    if (reload) {
      // Hapus key lama dari file agar baris yang dihapus user ikut hilang
      // (env bawaan OS di luar file tidak disentuh).
      for (const k of ENV_FILE_KEYS) delete process.env[k];
      ENV_FILE_KEYS.clear();
    }
    let count = 0;
    for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('#')) continue;
      const i = t.indexOf('=');
      if (i < 0) continue;
      const k = t.slice(0, i).trim();
      const v = t.slice(i + 1).trim();
      if (!k) continue;
      if (!reload && process.env[k] !== undefined) continue; // boot: hormati env OS
      process.env[k] = v; // reload: nilai file selalu menang
      ENV_FILE_KEYS.add(k);
      count++;
    }
    console.log(`[Aggregator] .env ${reload ? 'reloaded' : 'loaded'} (${count} keys)`);
    return { ok: true, keys: count };
  } catch (e) {
    console.error('[Aggregator] .env load failed:', e.message);
    return { ok: false, reason: e.message };
  }
}
loadEnvFile();

// Target harian per model dari .env: DAILY_TARGET_DEFAULT + DAILY_TARGET_<MODEL>.
// Contoh: DAILY_TARGET_D52-03=1450 (MODEL = workOrder.model persis).
export function dailyTargetFor(model) {
  const per = model ? process.env[`DAILY_TARGET_${model}`] : undefined;
  const v = per ?? process.env.DAILY_TARGET_DEFAULT ?? '0';
  const n = parseInt(v, 10);
  return isNaN(n) ? 0 : n;
}

// Jadwal shift dari .env: SHIFT_START, SHIFT_END, SHIFT_BREAKS (HH:MM-HH:MM,...).
export function shiftConfig() {
  const toMin = (s) => {
    const m = /^(\d{1,2}):(\d{2})$/.exec((s || '').trim());
    if (!m) return null;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  };
  const start = toMin(process.env.SHIFT_START) ?? 480;
  const end = toMin(process.env.SHIFT_END) ?? 1020;
  const breaks = (process.env.SHIFT_BREAKS || '')
    .split(',')
    .map((b) => b.split('-').map((x) => toMin(x)))
    .filter((b) => b.length === 2 && b[0] !== null && b[1] !== null)
    .map(([from, to]) => ({ from, to }));
  const fmt = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  // Shift malam (end <= start) melintasi tengah malam: +1440 menit.
  const span = end >= start ? end - start : (1440 - start + end);
  // Break yang melewati tengah malam juga dihitung (mis. 23:30-00:15).
  const breakLen = (b) => (b.to >= b.from ? b.to - b.from : (1440 - b.from + b.to));
  return {
    start: fmt(start), end: fmt(end),
    breaks: breaks.map((b) => ({ from: fmt(b.from), to: fmt(b.to) })),
    netMinutes: Math.max(0, span - breaks.reduce((s, b) => s + breakLen(b), 0)),
  };
}

function coverageConfig() {
  const ok = parseInt(process.env.COVER_DAYS_OK, 10);
  const warn = parseInt(process.env.COVER_DAYS_WARN, 10);
  return {
    okDays: Number.isFinite(ok) && ok > 0 ? ok : 5,
    warnDays: Number.isFinite(warn) && warn > 0 ? warn : 3,
  };
}

export function coverageConfig() {
  const ok = parseInt(process.env.COVER_DAYS_OK, 10);
  const warn = parseInt(process.env.COVER_DAYS_WARN, 10);
  return {
    okDays: Number.isFinite(ok) && ok > 0 ? ok : 5,
    warnDays: Number.isFinite(warn) && warn > 0 ? warn : 3,
  };
}

// Board multi-halaman: halaman 1 (dashboard existing) + halaman 2 (chart
// app-fg), auto-slide tiap BOARD_SLIDE_SECONDS detik.
// 0 = matikan auto-slide (navigasi manual via dots/keyboard).
export function slideshowConfig() {
  const raw = parseFloat(process.env.BOARD_SLIDE_SECONDS);
  const seconds = Number.isFinite(raw) && raw >= 0 ? Math.min(raw, 3600) : 30;
  return { seconds, pages: 2 };
}

// Mode penuhan layar: fit = proporsional 1920x1080 (layar non-16:9
// menyisakan gap), fill = regang penuh mengikuti viewport (sedikit
// distorsi di layar non-16:9, tapi tanpa gap).
export function fitConfig() {
  const mode = String(process.env.BOARD_FIT_MODE || 'fit').trim().toLowerCase();
  return { mode: mode === 'fill' ? 'fill' : 'fit' };
}

export function reportConfig() {
  const grace = parseInt(process.env.REPORT_FINALIZE_GRACE_MIN, 10);
  return { graceMin: Number.isFinite(grace) && grace >= 0 ? grace : 10 };
}

let reportDb = null;
export function getReportDb() {
  if (!reportDb) {
    reportDb = openReportDb();
    console.log(`[Reports] SQLite ready at ${reportDb.path}`);
  }
  return reportDb;
}

function syncReportDrafts(now = new Date()) {
  try {
    const db = getReportDb();
    const finalized = db.finalizeDue(now);
    if (finalized > 0) console.log(`[Reports] Finalized ${finalized} daily record(s)`);
    captureReportDrafts(db, aggregatedData.sources.oee?.data, {
      shift: shiftConfig(),
      graceMin: reportConfig().graceMin,
      now,
    });
  } catch (error) {
    console.error('[Reports] capture/finalize failed:', error.message);
  }
}

// Middleware
app.use(cors());
app.use(express.json());

// Data sources configuration
const SOURCES = {
  delivery: {
    name: 'Delivery System',
    baseUrl: 'http://localhost:43119',
    endpoints: [
      { path: '/api/reports/delivery-summary', key: 'deliverySummary' },
      { path: '/api/reports/production-metrics', key: 'productionMetrics' },
    ],
  },
  oee: {
    name: 'OEE Monitoring',
    baseUrl: 'http://localhost:3333',
    endpoints: [
      { path: '/api/all-workstations', key: 'workstations' },
    ],
  },
  // Material Monitor app-fg (halaman 2 board) via API-nya langsung (butuh
  // Bearer token — login pakai kredensial yang sama dengan source stock).
  fg: {
    name: 'Stock FG Charts',
    baseUrl: process.env.FG_BASE_URL || 'http://localhost:3007',
    endpoints: [
      { path: '/api/material-projection', key: 'materialProjection' },
      { path: '/api/bins', key: 'bins' },
      { path: '/api/bins/forecast', key: 'binForecast' },
    ],
  },
  stock: {
    name: 'Stock FG',
    baseUrl: 'http://localhost:3007',
    endpoints: [
      { path: '/api/dashboard/stats', key: 'stats' },
    ],
  },
};

// Cache for aggregated data
// updatedAt: waktu poll terakhir per source (ISO).
// isMock: true bila data fallback mock (online=false agar UI merah).
let aggregatedData = {
  timestamp: null,
  sources: {
    delivery: { online: false, data: null, error: null, updatedAt: null, isMock: false },
    oee: { online: false, data: null, error: null, updatedAt: null, isMock: false },
    stock: { online: false, data: null, error: null, updatedAt: null, isMock: false },
    rack: { online: false, data: null, error: null, updatedAt: null, isMock: false },
    fg: { online: false, data: null, error: null, updatedAt: null, isMock: false },
  },
};

// Single source of truth untuk Actual sebuah workstation:
// Actual = Good + NG (abaikan scanCount bila tak konsisten dengan good/ng).
// Dipakai snapshot-trigger di server agar konsisten dengan card di client.
export function workstationActualQty(ws) {
  const stats = ws?.todayStats || {};
  const wo = ws?.workOrder || {};
  const good = wo?.goodQty ?? Math.max(0, (stats.totalScans ?? 0) - (stats.totalNg ?? 0));
  const ng = wo?.ngCount ?? stats.totalNg ?? 0;
  return (good || 0) + (ng || 0);
}

// Placeholder bukan mesin nyata: sync-client app-oee tanpa data/workstation.json
// mendaftar diri sebagai WS-UNKNOWN / "Unknown Workstation" (lokasi "Unknown").
// Bukan workstation → tolak agar tak jadi card kosong di board.
export function isPlaceholderWorkstation(ws) {
  const name = String(ws?.workstationName || '').trim().toLowerCase();
  return (
    ws?.workstationId === 'WS-UNKNOWN' ||
    name === 'unknown workstation' ||
    name === 'unknown' ||
    name.startsWith('unknown workstation')
  );
}

// Snapshot OEE: simpan data terakhir per workstationId ke file.
// Bila woNumber BERUBAH dan WO baru actual-nya 0 → sajikan snapshot lama
// dengan status 'Complete'. Update snapshot hanya saat live ada isinya.
// Path bisa dioverride (test): OEE_SNAPSHOT_PATH.
const OEE_SNAPSHOT_PATH = process.env.OEE_SNAPSHOT_PATH || path.join(process.cwd(), 'server', 'oee-snapshot.json');
let oeeSnapshots = {};
try {
  if (fs.existsSync(OEE_SNAPSHOT_PATH)) {
    oeeSnapshots = JSON.parse(fs.readFileSync(OEE_SNAPSHOT_PATH, 'utf8')).snapshots || {};
  }
} catch (e) {
  console.error('[Aggregator] OEE snapshot load failed:', e.message);
}
function saveOeeSnapshots() {
  try {
    fs.writeFileSync(OEE_SNAPSHOT_PATH, JSON.stringify({ updatedAt: new Date().toISOString(), snapshots: oeeSnapshots }));
  } catch (e) {
    console.error('[Aggregator] OEE snapshot save failed:', e.message);
  }
}

// Stock-FG dibaca LANGSUNG dari SQLite (read-only) dengan query yang sama
// seperti GET /api/dashboard/stats Stock-FG — tanpa JWT, tanpa expiry.
// API + auto-login di bawah hanya cadangan bila DB tidak bisa dibaca.
const STOCK_DB_PATH = process.env.STOCK_DB_PATH || 'C:\\Stock-FG\\stock_fg.db';
// PU Rack (Curing) dibaca LANGSUNG dari stock_fg.db app-stock (2×5 FR/RR).
const RACK_DB_PATH = process.env.RACK_DB_PATH || 'C:\\app-stock\\stock_fg.db';
// PU Rack (Curing) dibaca LANGSUNG dari stock_fg.db app-stock (2×5 FR/RR).
const RACK_DB_PATH = process.env.RACK_DB_PATH || 'C:\\app-stock\\stock_fg.db';
const STOCK_AUTH = {
  username: process.env.STOCK_USER || 'admin',
  password: process.env.STOCK_PASS || 'admin123',
};

// Delivery_System dibaca LANGSUNG dari SQLite (read-only) dengan query yang
// sama seperti GET /api/reports/delivery-summary & production-metrics —
// tanpa JWT, tanpa expiry. API lama hanya cadangan bila DB tak terbaca.
const DELIVERY_DB_PATH = process.env.DELIVERY_DB_PATH || 'C:\\Delivery_System\\data\\production.db';

function readDeliveryFromDb() {
  const db = new DatabaseSync(DELIVERY_DB_PATH, { readOnly: true });
  try {
    const summary = db.prepare(`
      SELECT COUNT(DISTINCT po.id) as total_orders, SUM(po.total_qty_plan) as total_plan_qty,
        SUM(po.total_qty_actual) as total_actual_qty,
        SUM(CASE WHEN po.status = 'PENDING' THEN 1 ELSE 0 END) as pending_count,
        SUM(CASE WHEN po.status = 'PARTIAL' THEN 1 ELSE 0 END) as partial_count,
        SUM(CASE WHEN po.status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_count,
        COUNT(DISTINCT dbatch.id) as total_batches,
        SUM(CASE WHEN dbatch.status = 'COMPLETED' THEN 1 ELSE 0 END) as completed_batches,
        COUNT(DISTINCT scan.id) as total_scanned_units,
        COUNT(DISTINCT dbox.id) as total_boxes,
        SUM(CASE WHEN dbox.status = 'SEALED' THEN 1 ELSE 0 END) as sealed_boxes
      FROM sales_orders po
      LEFT JOIN so_items poi ON poi.so_id = po.id
      LEFT JOIN delivery_batches dbatch ON dbatch.so_item_id = poi.id
      LEFT JOIN delivery_boxes dbox ON dbox.batch_id = dbatch.id
      LEFT JOIN scanned_units scan ON scan.box_id = dbox.id
    `).get();
    const byCustomer = db.prepare(`
      SELECT COALESCE(c.name, 'Unknown') as customer, COUNT(DISTINCT po.id) as order_count,
        SUM(po.total_qty_plan) as plan_qty, SUM(po.total_qty_actual) as actual_qty,
        ROUND(CAST(SUM(po.total_qty_actual) AS FLOAT) / NULLIF(SUM(po.total_qty_plan), 0) * 100, 1) as fulfillment_rate
      FROM sales_orders po LEFT JOIN customers c ON po.customer_id = c.id
      GROUP BY c.name ORDER BY order_count DESC LIMIT 10
    `).all();
    const byDate = db.prepare(`
      SELECT DATE(po.delivery_date) as delivery_date, COUNT(*) as order_count,
        SUM(po.total_qty_plan) as plan_qty, SUM(po.total_qty_actual) as actual_qty
      FROM sales_orders po WHERE po.delivery_date >= DATE('now','localtime','-30 days')
      GROUP BY DATE(po.delivery_date) ORDER BY delivery_date DESC
    `).all();
    const metrics = db.prepare(`
      SELECT (SELECT COUNT(*) FROM sales_orders WHERE DATE(delivery_date) = DATE('now','localtime')) as today_deliveries,
        (SELECT COUNT(*) FROM sales_orders WHERE DATE(delivery_date) >= DATE('now','localtime','-7 days')) as week_deliveries,
        (SELECT COUNT(*) FROM sales_orders WHERE DATE(delivery_date) >= DATE('now','localtime','-30 days')) as month_deliveries,
        (SELECT SUM(total_qty_actual) FROM sales_orders WHERE DATE(delivery_date) = DATE('now','localtime')) as today_units,
        (SELECT SUM(total_qty_actual) FROM sales_orders WHERE DATE(delivery_date) >= DATE('now','localtime','-7 days')) as week_units,
        (SELECT SUM(total_qty_actual) FROM sales_orders WHERE DATE(delivery_date) >= DATE('now','localtime','-30 days')) as month_units,
        (SELECT COUNT(*) FROM sales_orders) as total_orders_all,
        (SELECT COUNT(*) FROM sales_orders WHERE status = 'COMPLETED') as completed_orders,
        (SELECT COUNT(*) FROM sales_orders WHERE status != 'COMPLETED') as pending_orders
    `).get();
    const dailyTrend = db.prepare(`
      SELECT DATE(delivery_date) as date, COUNT(*) as orders, SUM(total_qty_plan) as plan,
        SUM(total_qty_actual) as actual,
        ROUND(CAST(SUM(total_qty_actual) AS FLOAT) / NULLIF(SUM(total_qty_plan), 0) * 100, 1) as rate
      FROM sales_orders WHERE delivery_date >= DATE('now','localtime','-30 days')
      GROUP BY DATE(delivery_date) ORDER BY date ASC
    `).all();
    const itemMetrics = db.prepare(`
      SELECT pi.item_number, pm.model_code, SUM(pi.qty_plan) as total_plan,
        SUM(pi.qty_actual) as total_actual, COUNT(DISTINCT pi.so_id) as so_count
      FROM so_items pi JOIN sales_orders po ON po.id = pi.so_id
      LEFT JOIN product_master pm ON pm.part_number = pi.item_number
      GROUP BY pi.item_number ORDER BY total_actual DESC LIMIT 20
    `).all();
    // Detail hari ini saja: per SO + model + destination.
    const scheduleDetail = db.prepare(`
      SELECT DATE(po.delivery_date) as date, po.so_number, COALESCE(c.name, 'Unknown') as customer,
        cd.name as destination, poi.model_code as model, poi.item_number,
        poi.qty_plan as plan, poi.qty_actual as actual, po.status
      FROM sales_orders po
      LEFT JOIN customers c ON c.id = po.customer_id
      LEFT JOIN customer_destinations cd ON cd.id = po.destination_id
      LEFT JOIN so_items poi ON poi.so_id = po.id
      WHERE DATE(po.delivery_date) = DATE('now','localtime')
      ORDER BY po.so_number ASC
    `).all();
    // Tren -3d s/d all future per model: plan + actual (untuk multi-line chart).
    const modelDaily = db.prepare(`
      SELECT poi.model_code as model, DATE(po.delivery_date) as date,
        SUM(poi.qty_plan) as plan, SUM(poi.qty_actual) as actual
      FROM so_items poi JOIN sales_orders po ON po.id = poi.so_id
      WHERE DATE(po.delivery_date) >= DATE('now','localtime','-3 days')
      GROUP BY poi.model_code, DATE(po.delivery_date)
      ORDER BY date ASC
    `).all();
    // Demand untuk kartu Coverage: hanya SO BELUM completed
    // (COMPLETED tidak dihitung), qty = sisa plan (plan - actual),
    // window -3 hari ke belakang + semua masa depan (semua tanggal schedule).
    const upcomingDemand = db.prepare(`
      SELECT poi.model_code as model, DATE(po.delivery_date) as date,
        SUM(CASE WHEN poi.qty_plan > poi.qty_actual THEN poi.qty_plan - poi.qty_actual ELSE 0 END) as remaining
      FROM so_items poi JOIN sales_orders po ON po.id = poi.so_id
      WHERE DATE(po.delivery_date) >= DATE('now','localtime','-3 days')
        AND po.status != 'COMPLETED'
      GROUP BY poi.model_code, DATE(po.delivery_date)
      ORDER BY date ASC
    `).all();
    return { deliverySummary: { summary, byCustomer, byDate }, productionMetrics: { metrics, dailyTrend, itemMetrics, scheduleDetail, modelDaily, upcomingDemand } };
  } finally {
    db.close();
  }
}

function readStockFromDb() {
  const db = new DatabaseSync(STOCK_DB_PATH, { readOnly: true });
  try {
    const totalPcs = db.prepare('SELECT SUM(total_qty_pcs) as total FROM inventory').get()?.total || 0;
    const totalBox = db.prepare('SELECT SUM(total_qty_box) as total FROM inventory').get()?.total || 0;

    const today = new Date().toISOString().split('T')[0];
    const todayInPcs = db.prepare('SELECT SUM(qty_pcs) as total FROM stock_in WHERE production_date = ?').get(today)?.total || 0;
    const todayOutPcs = db.prepare('SELECT SUM(qty_pcs) as total FROM stock_out WHERE delivery_date = ?').get(today)?.total || 0;

    const totalModels = db.prepare('SELECT COUNT(*) as count FROM products').get()?.count ?? 0;

    const recentIn = db.prepare('SELECT production_date as date, SUM(qty_pcs) as total FROM stock_in GROUP BY production_date ORDER BY date DESC LIMIT 7').all().reverse();
    const recentOut = db.prepare('SELECT delivery_date as date, SUM(qty_pcs) as total FROM stock_out GROUP BY delivery_date ORDER BY date DESC LIMIT 7').all().reverse();

    const stockOverview = db.prepare(`
      SELECT p.model, p.part_name, p.part_number, p.qty_per_box, p.min_stock, p.max_stock, p.color,
             COALESCE(i.total_qty_pcs, 0) as current_pcs,
             COALESCE(i.total_qty_box, 0) as current_box
      FROM products p
      LEFT JOIN inventory i ON p.model = i.model
      ORDER BY p.model ASC
    `).all();

    // Saldo WIP per area (toleran: tabel belum ada sebelum deploy fitur WIP).
    let wip = [];
    try {
      wip = db.prepare(`
        SELECT area, model, COUNT(*) as boxes, COALESCE(SUM(qty_pcs), 0) as pcs
        FROM wip_labels WHERE status = 'ACTIVE' GROUP BY area, model ORDER BY area, model
      `).all();
    } catch (e) { wip = []; }

    // Tren -3d s/d +3d per model: IN + OUT (untuk multi-line chart).
    const modelDaily = db.prepare(`
      SELECT model, date, SUM(inQty) as inQty, SUM(outQty) as outQty FROM (
        SELECT model, production_date as date, SUM(qty_pcs) as inQty, 0 as outQty
        FROM stock_in WHERE production_date BETWEEN DATE('now','localtime','-3 days') AND DATE('now','localtime','+3 days')
        GROUP BY model, production_date
        UNION ALL
        SELECT model, delivery_date as date, 0 as inQty, SUM(qty_pcs) as outQty
        FROM stock_out WHERE delivery_date BETWEEN DATE('now','localtime','-3 days') AND DATE('now','localtime','+3 days')
        GROUP BY model, delivery_date
      ) GROUP BY model, date ORDER BY date ASC
    `).all();

    return { totalPcs, totalBox, todayInPcs, todayOutPcs, totalModels, recentIn, recentOut, stockOverview, modelDaily, wip };
  } finally {
    db.close();
  }
}

function readRackFromDb() {
  const db = new DatabaseSync(RACK_DB_PATH, { readOnly: true });
  try {
    const settingsRow = db.prepare('SELECT * FROM rack_settings WHERE id = 1').get();
    if (!settingsRow) throw new Error('rack_settings missing');
    const settings = {
      standardHours: settingsRow.standard_hours,
      productPerTray: settingsRow.product_per_tray,
      slotRows: settingsRow.slot_rows,
      slotCols: settingsRow.slot_cols,
      rackCount: settingsRow.rack_count != null ? settingsRow.rack_count : 7,
    };
    const rackCountVal = Number.isFinite(settings.rackCount) && settings.rackCount >= 1 && settings.rackCount <= 50 ? settings.rackCount : 7;
    const rows = db.prepare('SELECT * FROM rack_slots').all();
    const slots = {};
    for (const r of rows) {
      slots[r.key] = {
        trayId: r.tray_id,
        rack: r.rack,
        startTime: r.start_time,
        operator: r.operator,
        productCount: r.product_count,
        wo_full: r.wo_full || null,
        model: r.model || null,
        row_letter: r.row_letter,
        col: r.col,
        key: r.key,
      };
    }
    let rrBypass = false;
    try {
      const cfg = db.prepare("SELECT value FROM sys_config WHERE key = 'rack.rr_bypass'").get();
      rrBypass = cfg && cfg.value === '1';
    } catch (e) { rrBypass = false; }
    const frCount = db.prepare("SELECT COUNT(*) as n FROM rack_slots WHERE row_letter = 'FR'").get()?.n || 0;
    const frTotal = rackCountVal * settings.slotCols;
    const rrActive = rrBypass ? true : frCount >= frTotal;
    return { slots, settings: { ...settings, rackCount: rackCountVal }, rackCount: rackCountVal, rrActive, rrBypass };
  } finally {
    db.close();
  }
}
let stockToken = null;
let stockTokenSetAt = 0;
const STOCK_TOKEN_TTL_MS = 23 * 3600 * 1000; // refresh sebelum 24 jam

async function loginToStock(force = false) {
  if (!force && stockToken && Date.now() - stockTokenSetAt < STOCK_TOKEN_TTL_MS) {
    return stockToken;
  }
  const response = await axios.post(
    `${SOURCES.stock.baseUrl}/api/auth/login`,
    { username: STOCK_AUTH.username, password: STOCK_AUTH.password },
    { headers: { 'Content-Type': 'application/json' }, timeout: 10000 }
  );
  stockToken = response.data?.token || null;
  stockTokenSetAt = Date.now();
  if (!stockToken) throw new Error('Stock login: token kosong');
  console.log('[Aggregator] Stock FG auto-login OK');
  return stockToken;
}



// Poll data from a single source with retry
async function pollSource(sourceKey, retries = 2) {
  const source = SOURCES[sourceKey];
  let lastError = null;

  // Delivery_System: baca langsung dari SQLite (real data, tanpa JWT).
  if (sourceKey === 'delivery') {
    try {
      const results = readDeliveryFromDb();
      aggregatedData.sources[sourceKey] = {
        online: true,
        data: normalizeData(sourceKey, results),
        error: null,
        updatedAt: new Date().toISOString(),
        isMock: false,
      };
      return;
    } catch (dbErr) {
      lastError = dbErr;
      console.error('[Aggregator] Delivery DB read failed, fallback ke API:', dbErr.message);
    }
  }

  // Stock-FG: baca langsung dari SQLite (real data, tanpa JWT).
  if (sourceKey === 'stock') {
    try {
      const stats = readStockFromDb();
      aggregatedData.sources[sourceKey] = {
        online: true,
        data: normalizeData(sourceKey, { stats }),
        error: null,
        updatedAt: new Date().toISOString(),
        isMock: false,
      };
      return;
    } catch (dbErr) {
      lastError = dbErr;
      console.error('[Aggregator] Stock DB read failed, fallback ke API:', dbErr.message);
    }
  }

  // PU Rack (Curing): baca langsung dari app-stock DB.
  if (sourceKey === 'rack') {
    try {
      const rackData = readRackFromDb();
      aggregatedData.sources[sourceKey] = {
        online: true,
        data: rackData,
        error: null,
        updatedAt: new Date().toISOString(),
        isMock: false,
      };
      return;
    } catch (dbErr) {
      lastError = dbErr;
      console.error('[Aggregator] Rack DB read failed:', dbErr.message);
    }
  }

  // PU Rack (Curing): baca langsung dari app-stock DB.
  if (sourceKey === 'rack') {
    try {
      const rackData = readRackFromDb();
      aggregatedData.sources[sourceKey] = {
        online: true,
        data: rackData,
        error: null,
        updatedAt: new Date().toISOString(),
        isMock: false,
      };
      return;
    } catch (dbErr) {
      lastError = dbErr;
      console.error('[Aggregator] Rack DB read failed:', dbErr.message);
    }
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const results = {};

      for (const endpoint of source.endpoints) {
        const config = {
          url: `${source.baseUrl}${endpoint.path}`,
          method: 'GET',
          timeout: 10000,
        };

        // Stock-FG (stock + chart fg) wajib Bearer token → login/refresh otomatis.
        if (sourceKey === 'stock' || sourceKey === 'fg') {
          const token = await loginToStock();
          config.headers = { Authorization: `Bearer ${token}` };
        }

        try {
          const response = await axios(config);
          results[endpoint.key] = response.data;
        } catch (err) {
          // Token basi/ditolak → login ulang sekali lalu coba lagi.
          if ((sourceKey === 'stock' || sourceKey === 'fg') && err?.response?.status === 401) {
            const token = await loginToStock(true);
            const retry = await axios({ ...config, headers: { Authorization: `Bearer ${token}` } });
            results[endpoint.key] = retry.data;
          } else {
            throw err;
          }
        }
      }

      aggregatedData.sources[sourceKey] = {
        online: true,
        data: normalizeData(sourceKey, results),
        error: null,
        updatedAt: new Date().toISOString(),
        isMock: false,
      };
      return; // Success
    } catch (error) {
      lastError = error;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, 1000 * (attempt + 1)));
      }
    }
  }

  // All retries failed - mock hanya untuk demo, tandai offline agar UI jujur.
  const mockData = getMockData(sourceKey);
  aggregatedData.sources[sourceKey] = {
    online: false,
    data: mockData,
    error: lastError?.message || 'External service unavailable',
    updatedAt: new Date().toISOString(),
    isMock: true,
  };
  console.log(`[Aggregator] ${sourceKey} using mock data (external service unavailable)`);
}

// Bentuk halaman chart app-fg (halaman 2 board): stok per model (donut),
// tren IN/OUT per model, stok vs SO, monitor stok vs penjualan, forecast
// bin (harian) + agregasi bulanan. Semua sudah dinormalisasi (label DD/MM)
// agar komponen UI tinggal menggambar — angka tetap dari API app-fg apa adanya.
export function normalizeFgCharts(results = {}) {
  const stockModels = ((results.stats || {}).stockOverview || []).map((m) => ({
    model: m.model || '—',
    pcs: Number(m.current_pcs) || 0,
    box: Number(m.current_box) || 0,
    color: m.color || null,
  }));
  const stockTotalPcs = stockModels.reduce((s, m) => s + m.pcs, 0);

  const trends = results.trends || {};
  const trendLabels = (trends.labels || []).map((d) => String(d).slice(5));
  const trendModels = (trends.models || []).map((m) => ({
    model: m.model || '—',
    color: m.color || null,
    in: (m.in || []).map((v) => Number(v) || 0),
    out: (m.out || []).map((v) => Number(v) || 0),
  }));

  const stockVsSo = ((results.stockVsSo || {}).models || []).map((m) => ({
    model: m.model || '—',
    color: m.color || null,
    stock: Number(m.stock) || 0,
    demand: Number(m.demand) || 0,
  }));

  const mon = results.monitor || {};
  const monitor = {
    labels: (mon.labels || []).map((d) => String(d).slice(5)),
    stockLevel: (mon.stockLevel || []).map((v) => Number(v) || 0),
    demand: (mon.demand || []).map((v) => Number(v) || 0),
    sales: (mon.sales || []).map((v) => Number(v) || 0),
    soAvailable: mon.soAvailable !== false,
  };

  const bf = results.binForecast || {};
  const bfLabels = bf.labels || [];
  const binsNeeded = (bf.binsNeeded || []).map((v) => Number(v) || 0);
  const binDaily = {
    labels: bfLabels.map((d) => String(d).slice(5)),
    binOut: (bf.binOut || []).map((v) => Number(v) || 0),
    binRet: (bf.binRet || []).map((v) => Number(v) || 0),
    binsNeeded,
    today: bf.today ? String(bf.today).slice(5) : null,
    soAvailable: bf.soAvailable !== false,
    pendingSO: Number(bf.pendingSO) || 0,
    overdueSO: Number(bf.overdueSO) || 0,
  };
  // Agregasi bulanan binsNeeded (label hulu YYYY-MM-DD → YYYY-MM).
  const byMonth = new Map();
  bfLabels.forEach((d, i) => {
    const key = String(d).slice(0, 7);
    byMonth.set(key, (byMonth.get(key) || 0) + (binsNeeded[i] || 0));
  });
  const binMonthly = [...byMonth.entries()].map(([label, need]) => ({ label, binsNeeded: need }));

  return {
    stockModels,
    stockTotalPcs,
    trendLabels,
    trendModels,
    stockVsSo,
    monitor,
    binDaily,
    binMonthly,
  };
}

// Mock data generators for demo mode (no login required)
function getMockData(sourceKey) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

  switch (sourceKey) {
    case 'delivery': {
      const scheduleChart = [];
      for (let i = -3; i <= 3; i++) {
        const d = new Date(today);
        d.setDate(d.getDate() + i);
        const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const isPast = d < today;
        const isToday = dateStr === todayStr;
        scheduleChart.push({
          date: dateStr,
          orders: Math.floor(Math.random() * 20) + 5,
          plan: Math.floor(Math.random() * 500) + 100,
          actual: Math.floor(Math.random() * 500) + 100,
          isPast: isPast,
          isToday: isToday,
        });
      }
      const totalOrders = 156;
      const completedOrders = 132;
      return {
        totalOrders,
        completedOrders,
        pendingOrders: 18,
        partialOrders: 6,
        completionRate: Math.round((completedOrders / totalOrders) * 100),
        todayDeliveries: 24,
        todayUnits: 1250,
        weekDeliveries: 142,
        weekUnits: 7800,
        totalPlan: 8500,
        totalActual: 8120,
        scheduleChart,
      };
    }
    case 'stock': {
      // Persis GET /api/dashboard/stats Stock-FG (lihat server.js):
      // totalPcs, totalBox, todayInPcs, todayOutPcs, totalModels,
      // recentIn/recentOut [{date, total}], stockOverview [{model, part_name,
      // part_number, qty_per_box, min_stock, max_stock, color,
      // current_pcs, current_box}]. Status Low Stock bila current_pcs <= min_stock.
      const days = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date(today);
        d.setDate(d.getDate() - i);
        days.push(d.toISOString().slice(0, 10));
      }
      const mkRows = (base) => days.map((date, i) => ({ date, total: base[i] }));
      return {
        totalPcs: 11350,
        totalBox: 227,
        todayInPcs: 850,
        todayOutPcs: 600,
        totalModels: 5,
        recentIn: mkRows([980, 1100, 1250, 900, 1320, 1150, 850]),
        recentOut: mkRows([750, 890, 1020, 680, 990, 870, 600]),
        weekInPcs: 7550,
        weekOutPcs: 5800,
        modelDaily: [],
        wip: [],
        stockOverview: [
          { model: 'D52-03', part_name: 'COMMUNICATION CONTROL UNIT ASSY', part_number: 'D52-H5810-03-00-80', qty_per_box: 50, min_stock: 100, max_stock: 5000, color: '#3b82f6', current_pcs: 4520, current_box: 90 },
          { model: 'D52-02', part_name: 'COMMUNICATION CONTROL UNIT ASSY', part_number: 'D52-H5810-02-00-80', qty_per_box: 50, min_stock: 100, max_stock: 5000, color: '#22c55e', current_pcs: 3180, current_box: 64 },
          { model: 'D52-01', part_name: 'COMMUNICATION CONTROL UNIT ASSY', part_number: 'D52-H5810-01-00-80', qty_per_box: 50, min_stock: 100, max_stock: 5000, color: '#f59e0b', current_pcs: 1890, current_box: 38 },
          { model: 'DH7-00', part_name: 'COMMUNICATION CONTROL UNIT ASSY', part_number: 'DH7-H5810-00-00-80', qty_per_box: 50, min_stock: 2000, max_stock: 5000, color: '#ef4444', current_pcs: 960, current_box: 19 },
          { model: 'BKJ-00', part_name: 'COMMUNICATION CONTROL UNIT ASSY', part_number: 'BKJ-H5810-00-00-80', qty_per_box: 50, min_stock: 100, max_stock: 5000, color: '#a855f7', current_pcs: 800, current_box: 16 },
        ],
      };
    }
    case 'rack': {
      return {
        slots: {},
        settings: { standardHours: 12, productPerTray: 42, slotRows: 2, slotCols: 5, rackCount: 7 },
        rackCount: 7,
        rrActive: false,
        rrBypass: false,
      };
    }
    case 'fg': {
      // JUJUR: app-fg tak terjangkau = chart kosong + status offline,
      // bukan angka fiktif di TV shopfloor.
      return normalizeFgCharts({});
    }
    case 'oee': {
      // JUJUR: central tak terjangkau = tidak ada data. Jangan tampilkan
      // angka fiktif di TV shopfloor (dulu: 2 station bohongan W1/W2).
      // UI menampilkan "No workstations reporting" + status offline.
      return {
        ok: false,
        timestamp: new Date().toISOString(),
        workstations: [],
        completedWorkorders: [],
        summary: {
          totalWorkstations: 0,
          onlineCount: 0,
          offlineCount: 0,
          totalScans: 0,
          totalNg: 0,
          averageOee: 0,
        },
      };
    }
    case 'fg': {
      // Halaman chart app-fg: donut stok per model, tren IN/OUT, stok vs
      // SO, monitor stok vs penjualan, forecast bin (harian + bulanan).
      return normalizeFgCharts(results);
    }

    default:
      return {};
  }
}

// Normalize data from each source to a consistent format
export function normalizeData(sourceKey, results) {
  switch (sourceKey) {
    case 'delivery': {
      const summary = results.deliverySummary?.summary || {};
      const metrics = results.productionMetrics?.metrics || {};
      const byDate = results.deliverySummary?.byDate || [];

      // Tanggal LOKAL (jangan toISOString = UTC, sebab tengah malam WIB = kemarin dalam UTC).
      const fmtLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      // Get today's date
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStr = fmtLocal(today);

      // Calculate date range: 3 days ago to all future dates with deliveries
      const threeDaysAgo = new Date(today);
      threeDaysAgo.setDate(threeDaysAgo.getDate() - 3);
      const maxFutureStr = [...byDate.map(d => d.delivery_date)].sort().pop() || fmtLocal(today);
      const maxFuture = new Date(maxFutureStr + 'T00:00:00');
      const threeDaysAhead = maxFuture > today ? maxFuture : new Date(today.getTime() + 3 * 86400000);

      // Build schedule chart from byDate
      const dateMap = new Map();
      byDate.forEach(day => {
        dateMap.set(day.delivery_date, {
          orders: day.order_count || 0,
          plan: day.plan_qty || 0,
          actual: day.actual_qty || 0,
        });
      });

      // Generate all dates in range (-3d to all future)
      const scheduleChart = [];
      for (let d = new Date(threeDaysAgo); d <= threeDaysAhead; d.setDate(d.getDate() + 1)) {
        const dateStr = fmtLocal(d);
        const data = dateMap.get(dateStr) || { orders: 0, plan: 0, actual: 0 };
        const isPast = d < today;
        const isToday = dateStr === todayStr;

        scheduleChart.push({
          date: dateStr,
          orders: data.orders,
          plan: data.plan,
          actual: data.actual,
          isPast: isPast,
          isToday: isToday,
        });
      }

      // Calculate completed orders based on status counts
      const completedOrdersCalc = (summary.total_orders || 0) - (summary.pending_count || 0) - (summary.partial_count || 0);

      return {
        totalOrders: summary.total_orders || 0,
        completedOrders: completedOrdersCalc,
        pendingOrders: summary.pending_count || 0,
        partialOrders: summary.partial_count || 0,
        // Completion rate based on completed orders vs total orders
        completionRate: summary.total_orders
          ? Math.round((completedOrdersCalc / summary.total_orders) * 100)
          : 0,
        todayDeliveries: metrics.today_deliveries || 0,
        todayUnits: metrics.today_units || 0,
        weekDeliveries: metrics.week_deliveries || 0,
        weekUnits: metrics.week_units || 0,
        totalPlan: summary.total_plan_qty || 0,
        totalActual: summary.total_actual_qty || 0,
        scheduleChart: scheduleChart,
        // Pass-through persis source untuk detail card:
        byCustomer: results.deliverySummary?.byCustomer || [],
        metrics: results.productionMetrics?.metrics || {},
        dailyTrend: results.productionMetrics?.dailyTrend || [],
        itemMetrics: results.productionMetrics?.itemMetrics || [],
        scheduleDetail: results.productionMetrics?.scheduleDetail || [],
        modelDaily: results.productionMetrics?.modelDaily || [],
        upcomingDemand: results.productionMetrics?.upcomingDemand || [],
      };
    }

    case 'oee': {
      // Pass-through persis format oee-monitoring-system /api/all-workstations:
      // { ok, timestamp, workstations[], completedWorkorders[], summary }
      // + snapshot: WO berganti/hilang → sajikan snapshot + 'Complete' selama
      //   live belum punya data valid. Summary dihitung dari data tersaji.
      const src = results.workstations || {};
      // Tolak placeholder WS-UNKNOWN sebelum snapshot/summary dihitung,
      // agar count Online/Total dan average OEE tak ikut entri palsu.
      const liveList = (src.workstations || []).filter((ws) => !isPlaceholderWorkstation(ws));
      let dirty = false;
      const served = liveList.map((ws) => {
        const key = ws.workstationId || ws.workstationName;
        const liveWO = ws.workOrder?.woNumber || null;
        // Konsisten dengan client: Actual = Good + NG (bukan scanCount mentah).
        const liveActual = workstationActualQty(ws);
        const snap = key ? oeeSnapshots[key] : null;
        const snapWO = snap?.workOrder?.woNumber || null;
        // Pemicu snapshot: WO berganti nomor ATAU hilang total (null),
        // dan snapshot punya WO berisi. Dulu hanya bila actual live 0 —
        // diperlebar (Fix: OEE nol hulu): hulu me-nol-kan oee/performance
        // saat WO null TAPI counter harian (totalScans/hourlyData) tidak
        // ikut reset, sehingga liveActual > 0 dengan oee 0. Kasus itu juga
        // harus disajikan dari snapshot selama counter-nya sama (hari yang
        // sama, WO baru belum produksi). Counter beda = WO baru sudah ada
        // isi → sajikan live apa adanya (meski OEE masih transient 0).
        const woChanged = snapWO && (!liveWO || liveWO !== snapWO);
        const liveStats = ws.todayStats || {};
        const snapStats = snap?.todayStats || {};
        const liveOee = liveStats.oee ?? ws.workOrder?.oee ?? 0;
        const snapOee = snapStats.oee ?? snap?.workOrder?.oee ?? 0;
        const liveHasOee = typeof liveOee === 'number' && liveOee > 0;
        const snapHasOee = typeof snapOee === 'number' && snapOee > 0;
        const sameCounters = (liveStats.totalScans ?? -1) === (snapStats.totalScans ?? -2);
        if (snap && woChanged && snapHasOee && (liveActual === 0 || (!liveHasOee && sameCounters))) {
          return { ...snap, isOnline: ws.isOnline, lastSeen: ws.lastSeen, isSnapshot: true, status: 'Complete' };
        }
        if (key && liveWO && (liveActual > 0 || !snap)) {
          oeeSnapshots[key] = ws;
          dirty = true;
        }
        return { ...ws, isSnapshot: false };
      });
      if (dirty) saveOeeSnapshots();
      const withTarget = served.map((ws) => ({
        ...ws,
        dailyTarget: dailyTargetFor(ws?.workOrder?.model || ws?.workstationId),
      }));
      const onlineList = withTarget.filter((w) => w.isOnline);
      const summary = {
        totalWorkstations: withTarget.length,
        onlineCount: onlineList.length,
        offlineCount: withTarget.length - onlineList.length,
        totalScans: withTarget.reduce((s, w) => s + (w.todayStats?.totalScans || 0), 0),
        totalNg: withTarget.reduce((s, w) => s + (w.todayStats?.totalNg || 0), 0),
        averageOee: withTarget.length
          ? Math.round((withTarget.reduce((s, w) => s + (w.todayStats?.oee || 0), 0) / withTarget.length) * 10) / 10
          : 0,
      };
      return {
        ok: src.ok ?? true,
        timestamp: src.timestamp || new Date().toISOString(),
        workstations: withTarget,
        completedWorkorders: src.completedWorkorders || [],
        summary,
      };
    }

    case 'stock': {
      // Pass-through persis /api/dashboard/stats + week total.
      const stats = results.stats || {};
      return {
        totalPcs: stats.totalPcs || 0,
        totalBox: stats.totalBox || 0,
        todayInPcs: stats.todayInPcs || 0,
        todayOutPcs: stats.todayOutPcs || 0,
        totalModels: stats.totalModels ?? (stats.stockOverview || []).length,
        recentIn: stats.recentIn || [],
        recentOut: stats.recentOut || [],
        weekInPcs: calculateWeekTotal(stats.recentIn),
        weekOutPcs: calculateWeekTotal(stats.recentOut),
        stockOverview: stats.stockOverview || [],
        modelDaily: stats.modelDaily || [],
        wip: stats.wip || [],
      };
    }

    case 'fg': {
      // Halaman chart app-fg: donut stok per model, tren IN/OUT, stok vs
      // SO, monitor stok vs penjualan, forecast bin (harian + bulanan).
      return normalizeFgCharts(results);
    }

    default:
      return {};
  }
}

// Helper to calculate average from nested property
function calculateAverage(items, path) {
  if (!items || items.length === 0) return 0;
  const values = items
    .map((item) => path.split('.').reduce((obj, key) => obj?.[key], item))
    .filter((v) => typeof v === 'number' && !isNaN(v));
  if (values.length === 0) return 0;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

// Helper to calculate week total from recent array
function calculateWeekTotal(recent) {
  if (!recent || !Array.isArray(recent)) return 0;
  return recent.reduce((sum, item) => sum + (item.total || 0), 0);
}

// Poll all sources
async function pollAllSources() {
  // Reload .env tiap siklus agar perubahan target/shift/coverage
  // langsung berlaku di poll berikutnya tanpa restart service.
  loadEnvFile({ reload: true });

  console.log('[Aggregator] Polling all sources...');

  // Auth removed – no login needed
  await new Promise(resolve => setTimeout(resolve, 500));

  await Promise.allSettled([
    pollSource('delivery'),
    pollSource('oee'),
    pollSource('stock'),
    pollSource('rack'),
    pollSource('fg'),
  ]);

  aggregatedData.timestamp = new Date().toISOString();

  const status = {
    delivery: aggregatedData.sources.delivery.online ? '✅' : '❌',
    oee: aggregatedData.sources.oee.online ? '✅' : '❌',
    stock: aggregatedData.sources.stock.online ? '✅' : '❌',
    rack: aggregatedData.sources.rack.online ? '✅' : '❌',
    fg: aggregatedData.sources.fg.online ? '✅' : '❌',
  };
  console.log(`[Aggregator] Status: Delivery ${status.delivery} OEE ${status.oee} Stock ${status.stock} Rack ${status.rack} FG ${status.fg}`);
  syncReportDrafts();
}

// API Routes
app.get('/api/metrics', (req, res) => {
  res.json({ ...aggregatedData, meta: { shift: shiftConfig(), coverage: coverageConfig(), slide: slideshowConfig(), fit: fitConfig() } });
});

// Reload .env manual (tanpa tunggu siklus poll 10s). Dipakai setelah edit
// DAILY_TARGET_*/SHIFT_*/COVER_* agar langsung live di poll berikutnya.
app.post('/api/reload-env', (req, res) => {
  const result = loadEnvFile({ reload: true });
  res.json({
    ...result,
    dailyTargetDefault: process.env.DAILY_TARGET_DEFAULT ?? null,
    shift: shiftConfig(),
    coverage: coverageConfig(),
  });
});

app.get('/api/health', (req, res) => {
  const sources = aggregatedData.sources;
  const detail = (s) => ({ online: s.online, updatedAt: s.updatedAt, isMock: s.isMock, error: s.error });
  res.json({
    status: 'ok',
    timestamp: aggregatedData.timestamp,
    env: {
      // Snapshot agar kelihatan tanpa dump /api/metrics penuh.
      dailyTargetDefault: process.env.DAILY_TARGET_DEFAULT ?? null,
      shift: shiftConfig(),
      coverage: coverageConfig(),
      slide: slideshowConfig(),
      fit: fitConfig(),
    },
    sources: {
      delivery: sources.delivery.online,
      oee: sources.oee.online,
      stock: sources.stock.online,
      rack: sources.rack.online,
      fg: sources.fg.online,
    },
    detail: {
      delivery: detail(sources.delivery),
      oee: detail(sources.oee),
      stock: detail(sources.stock),
      rack: detail(sources.rack),
      fg: detail(sources.fg),
    },
  });
});

// Serve production UI (dist/) — satu port untuk UI + API saat go-live.
app.use('/api/reports', createReportsRouter({ getDb: getReportDb }));

const DIST_DIR = path.join(process.cwd(), 'dist');
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

// Start server — hanya bila dijalankan langsung (bukan diimpor test).
const __isMain = (() => {
  try {
    return !!process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();
if (__isMain) {
  app.listen(PORT, async () => {
    console.log(`[Aggregator] Server running on http://localhost:${PORT}`);

    try {
      const finalized = getReportDb().finalizeDue();
      if (finalized > 0) console.log(`[Reports] Finalized ${finalized} overdue daily record(s)`);
    } catch (error) {
      console.error('[Reports] startup finalize failed:', error.message);
    }

    // Initial poll
    await pollAllSources();

    // Poll every 10 seconds
    setInterval(pollAllSources, 10000);
  });
}

process.on('exit', () => {
  try {
    reportDb?.close();
  } catch {
    // ignore
  }
});
