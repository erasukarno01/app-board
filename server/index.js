// Central Dashboard (app-board) server — direkonstruksi 2026-12-17.
// Entry asli hilang bersama penghapusan massal; perilaku mengikuti
// server/fg-charts.test.mjs (normalizeFgMaterialMonitor/normalizeData/
// fitConfig/slideshowConfig) dan log historis (port 3092, /api/metrics,
// /api/reports). Import modul ini TIDAK menyalakan server (aman untuk test).
import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openReportDb, defaultReportDbPath } from './reports/db.js';
import { createReportsRouter } from './reports/routes.js';
import { captureReportDrafts } from './reports/capture.js';
import { sanitizeOeePayload, computeShiftTiming, toMin } from './oee-formula.js';
import { resolveCurrentWindow } from './reports/dates.js';

// ── .env loader sederhana (tanpa dependensi dotenv) ──────────────────
function loadDotEnv() {
  try {
    const file = path.join(process.cwd(), '.env');
    if (!fs.existsSync(file)) return;
    for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
      if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
        process.env[m[1]] = (m[2] || '').replace(/^["']|["']$/g, '');
      }
    }
  } catch {}
}
loadDotEnv();

// ── Config turunan dari environment (dipakai frontend via /api/metrics meta) ──
export function dailyTargetFor(model) {
  const per = model ? process.env[`DAILY_TARGET_${model}`] : undefined;
  const v = per ?? process.env.DAILY_TARGET_DEFAULT ?? '0';
  const n = parseInt(v, 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const fmtMin = (mins) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

function parseBreaks(value) {
  return (value || '')
    .split(',')
    .map((b) => b.split('-').map((x) => toMin(x)))
    .filter((b) => b.length === 2 && b[0] !== null && b[1] !== null)
    .map(([from, to]) => ({ from: fmtMin(from), to: fmtMin(to) }));
}

// Daftar window shift. SHIFTS="06:00-14:00,14:00-22:00" (urutan = id 1,2,...).
// SHIFT_BREAKS global dipakai per window (break di luar window otomatis diabaikan
// oleh computeShiftTiming), SHIFT_NET_MINUTES (opsional) memaksa net per window.
export function shiftWindows() {
  const raw = (process.env.SHIFTS || '').trim();
  const breaks = parseBreaks(process.env.SHIFT_BREAKS);
  const explicitNet = Number(process.env.SHIFT_NET_MINUTES) || 0;
  const windows = [];
  if (raw) {
    for (const part of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
      const m = /^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})(?:@(\d+))?$/.exec(part);
      if (!m) continue;
      const id = String(windows.length + 1);
      const base = { id, label: id === '1' ? '1st Shift' : id === '2' ? '2nd Shift' : `Shift ${id}`, start: m[1], end: m[2], breaks };
      const timing = computeShiftTiming(base);
      const forced = Number(m[3]) || explicitNet;
      windows.push({ ...base, netMinutes: forced > 0 ? forced : timing.netMinutes });
    }
  }
  if (windows.length) return windows;
  const startMin = toMin(process.env.SHIFT_START) ?? 480;
  const endMin = toMin(process.env.SHIFT_END) ?? 1020;
  const base = { id: '1', label: 'Regular', start: fmtMin(startMin), end: fmtMin(endMin), breaks };
  const timing = computeShiftTiming(base);
  return [{ ...base, netMinutes: explicitNet > 0 ? explicitNet : timing.netMinutes }];
}

// Konfigurasi shift untuk board: window yang sedang berjalan (atau terakhir)
// sebagai start/end/breaks/netMinutes + daftar `windows` lengkap untuk capture.
export function shiftConfig(now = new Date()) {
  const windows = shiftWindows();
  if (windows.length <= 1) return { ...windows[0], windows };
  const cur = resolveCurrentWindow({ windows }, now);
  const win = cur.window || windows[0];
  return {
    start: win.start,
    end: win.end,
    breaks: win.breaks,
    netMinutes: cur.netMinutes || win.netMinutes,
    shiftId: win.id,
    shiftLabel: win.label,
    active: cur.active,
    productionDate: cur.productionDate,
    windows: windows.map((w) => ({ id: w.id, label: w.label, start: w.start, end: w.end, breaks: w.breaks, netMinutes: w.netMinutes })),
  };
}

export function fitConfig() {
  return { mode: process.env.BOARD_FIT_MODE === 'fill' ? 'fill' : 'fit' };
}

export function slideshowConfig() {
  const raw = process.env.BOARD_SLIDE_SECONDS;
  if (raw === undefined || raw === '') return { seconds: 30, pages: 2 };
  const n = Number(raw);
  if (!Number.isFinite(n)) return { seconds: 3600, pages: 2 };
  return { seconds: Math.min(Math.max(Math.trunc(n), 0), 3600), pages: 2 };
}

// ── Normalisasi sumber FG (material monitor + bin) ──
function binBucketDefault(b) {
  const state = String(b?.physical_state || '').toUpperCase().trim();
  const valid = ['IN_WAREHOUSE', 'IN_TRANSIT', 'AT_CUSTOMER'];
  const phys = valid.includes(state) ? state : (b?.status === 'OUT' ? 'AT_CUSTOMER' : 'IN_WAREHOUSE');
  if (phys === 'IN_WAREHOUSE') return 'AVAILABLE';
  const atRaw = b?.last_out_at || b?.created_at;
  const at = atRaw ? new Date(String(atRaw).replace(' ', 'T')).getTime() : NaN;
  if (!Number.isFinite(at) || at < 0) return 'ON_CUSTOMER';
  const days = Math.floor((Date.now() - at) / 86400000);
  if (days <= 7) return 'IN_TRANSIT';
  if (days <= 30) return 'ON_CUSTOMER';
  return 'OVERDUE';
}

export function normalizeFgMaterialMonitor(results = {}) {
  const proj = results.materialProjection || {};
  const materials = (proj.materials || []).map((m) => {
    const stock = Number(m.stock) || 0;
    let run = 0;
    const daily = (m.daily || []).map((d) => {
      run = Math.round((run + (Number(d.need) || 0)) * 1e6) / 1e6;
      return {
        date: String(d.date || ''),
        label: String(d.date || '').slice(5),
        need: Number(d.need) || 0,
        cum: run,
        covered: run - stock <= 1e-9,
      };
    });
    return {
      matCode: m.mat_code || '—',
      matName: m.mat_name || '',
      baseUnit: m.base_unit || 'PCS',
      need: Number(m.need) || 0,
      stock,
      covered: Number(m.covered) || 0,
      shortfall: Number(m.shortfall) || 0,
      coverage: Number(m.coverage) || 0,
      status: m.status || '',
      daily,
    };
  });
  const sum = proj.summary || {};
  const materialSummary = {
    asOf: proj.asOf || null,
    pendingSO: Number(proj.salesPlan?.pendingSO) || 0,
    totalUnits: Number(sum.totalUnits) || 0,
    coveredUnits: Number(sum.coveredUnits) || 0,
    shortMaterials: Number(sum.shortMaterials) || 0,
    totalMaterials: Number(sum.totalMaterials) || materials.length,
    minCoverage: Number(sum.minCoverage) || 0,
  };

  const binRows = Array.isArray(results.bins) ? results.bins : [];
  const bins = { total: binRows.length, available: 0, in_transit: 0, on_customer: 0, overdue_30: 0 };
  const bucketFn = typeof results.binDeliveryBucket === 'function' ? results.binDeliveryBucket : null;
  for (const b of binRows) {
    const bucket = (bucketFn ? String(bucketFn(b) || '') : binBucketDefault(b)).toUpperCase();
    if (bucket === 'AVAILABLE') bins.available++;
    else if (bucket === 'IN_TRANSIT') bins.in_transit++;
    else if (bucket === 'ON_CUSTOMER') bins.on_customer++;
    else bins.overdue_30++;
  }

  const bf = results.binForecast || {};
  const labels = bf.labels || [];
  const binsNeeded = (bf.binsNeeded || []).map((v) => Number(v) || 0);
  const sumNeed = binsNeeded.reduce((s, v) => s + v, 0);
  const todayIdx = Math.max(0, labels.indexOf(bf.today));
  const cumNeed = sumNeed > 0 ? labels.map((_, i) => {
    if (i < todayIdx) return null;
    let s = 0;
    for (let j = todayIdx; j <= i; j++) s += binsNeeded[j] || 0;
    return s;
  }) : null;
  const binDaily = {
    labels: labels.map((d) => String(d).slice(5)),
    binOut: (bf.binOut || []).map((v) => Number(v) || 0),
    binRet: (bf.binRet || []).map((v) => Number(v) || 0),
    binsNeeded,
    cumNeed,
    today: bf.today ? String(bf.today).slice(5) : null,
    soAvailable: bf.soAvailable !== false,
    pendingSO: Number(bf.pendingSO) || 0,
    overdueSO: Number(bf.overdueSO) || 0,
    sumNeed,
    available: bins.available,
    short: Math.max(0, sumNeed - bins.available),
  };
  return { materials, materialSummary, bins, binDaily };
}

// ── Normalizer sumber lain (bentuk kosong aman; sumber eksternal offline) ──
const fmtLocal = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function normalizeDelivery(raw = {}) {
  const summary = raw.deliverySummary?.summary || {};
  const metrics = raw.productionMetrics?.metrics || {};
  const total = summary.total_orders || 0;
  const completed = total - (summary.pending_count || 0) - (summary.partial_count || 0);
  return {
    totalOrders: total,
    completedOrders: completed,
    pendingOrders: summary.pending_count || 0,
    partialOrders: summary.partial_count || 0,
    completionRate: total ? Math.round((completed / total) * 100) : 0,
    todayDeliveries: metrics.today_deliveries || 0,
    todayUnits: metrics.today_units || 0,
    weekDeliveries: metrics.week_deliveries || 0,
    weekUnits: metrics.week_units || 0,
    totalPlan: summary.total_plan_qty || 0,
    totalActual: summary.total_actual_qty || 0,
    scheduleChart: [],
    byCustomer: raw.deliverySummary?.byCustomer || [],
    metrics,
    dailyTrend: raw.productionMetrics?.dailyTrend || [],
    itemMetrics: raw.productionMetrics?.itemMetrics || [],
    scheduleDetail: raw.productionMetrics?.scheduleDetail || [],
    modelDaily: (raw.productionMetrics?.modelDaily || []).map((r) => ({
      model: r.model || '',
      date: r.date || '',
      plan: Number(r.plan ?? r.qty_plan ?? 0) || 0,
      actual: Number(r.actual ?? r.qty_actual ?? 0) || 0,
    })),
    upcomingDemand: raw.productionMetrics?.upcomingDemand || [],
  };
}

function normalizeStock(raw = {}) {
  const weekTotal = (rows) => (Array.isArray(rows) ? rows : []).reduce((s, r) => s + (Number(r.total) || 0), 0);
  return {
    totalPcs: raw.totalPcs || 0,
    totalBox: raw.totalBox || 0,
    todayInPcs: raw.todayInPcs || 0,
    todayOutPcs: raw.todayOutPcs || 0,
    totalModels: raw.totalModels ?? (raw.stockOverview || []).length,
    recentIn: raw.recentIn || [],
    recentOut: raw.recentOut || [],
    weekInPcs: weekTotal(raw.recentIn),
    weekOutPcs: weekTotal(raw.recentOut),
    stockOverview: raw.stockOverview || [],
    modelDaily: (raw.modelDaily || []).map((r) => ({
      model: r.model || '',
      date: r.date || '',
      inQty: Number(r.inQty ?? r.inqty ?? 0) || 0,
      outQty: Number(r.outQty ?? r.outqty ?? 0) || 0,
    })),
    wip: raw.wip || [],
  };
}

export function normalizeData(source, data) {
  const raw = data && typeof data === 'object' ? data : {};
  switch (source) {
    case 'fg': return normalizeFgMaterialMonitor(raw);
    case 'delivery': return normalizeDelivery(raw);
    case 'stock': return normalizeStock(raw);
    case 'oee': {
      const normalized = Array.isArray(raw) ? { workstations: raw } : { workstations: raw.workstations || [], ...raw };
      return sanitizeOeePayload(normalized, { shift: shiftConfig(), dailyTargetFor });
    }
    case 'rack': return Array.isArray(raw) ? { slots: raw } : { slots: raw.slots || [], ...raw };
    default: return raw;
  }
}

// ── Koneksi SQLite read-only (di-cache) ──
const sqliteCache = new Map();
function openSqlite(file) {
  const key = path.resolve(file).toLowerCase();
  if (sqliteCache.has(key)) return sqliteCache.get(key);
  const db = new Database(file, { readonly: true, fileMustExist: true });
  sqliteCache.set(key, db);
  return db;
}
function trySqlite(file, fn, fallback) {
  try { return fn(openSqlite(file)); } catch (e) { console.error('[sqlite]', path.basename(file), e.message); return fallback; }
}

// ── Sumber: delivery (app-do production.db) ──
function readDelivery() {
  const file = process.env.DELIVERY_DB_PATH || 'C:\\app-do\\data\\production.db';
  return trySqlite(file, (db) => {
    const counts = db.prepare(`SELECT status, COUNT(*) n, COALESCE(SUM(total_qty_plan),0) plan, COALESCE(SUM(total_qty_actual),0) actual FROM sales_orders GROUP BY status`).all();
    const total = counts.reduce((s, c) => s + c.n, 0);
    const pending = (counts.find((c) => c.status === 'PENDING') || {}).n || 0;
    const partial = (counts.find((c) => c.status === 'PARTIAL') || {}).n || 0;
    const totalPlan = counts.reduce((s, c) => s + c.plan, 0);
    const totalActual = counts.reduce((s, c) => s + c.actual, 0);
    const byDate = db.prepare(`SELECT delivery_date, COUNT(*) order_count, COALESCE(SUM(total_qty_plan),0) plan_qty, COALESCE(SUM(total_qty_actual),0) actual_qty FROM sales_orders GROUP BY delivery_date ORDER BY delivery_date`).all();
    const today = db.prepare(`SELECT COUNT(DISTINCT b.id) n, COALESCE(SUM(b.qty_scanned),0) units FROM delivery_batches b WHERE b.status='COMPLETED' AND date(b.completed_at)=date('now','localtime')`).get();
    const week = db.prepare(`SELECT COUNT(DISTINCT b.id) n, COALESCE(SUM(b.qty_scanned),0) units FROM delivery_batches b WHERE b.status='COMPLETED' AND date(b.completed_at)>=date('now','localtime','-6 days')`).get();
    const byCustomer = db.prepare(`SELECT COALESCE(c.name,'-') customer, COUNT(*) orders FROM sales_orders o LEFT JOIN customers c ON c.id=o.customer_id GROUP BY 1 ORDER BY orders DESC LIMIT 8`).all();
    const scheduleDetail = db.prepare(`SELECT o.so_number, i.model_code model, o.delivery_date date, i.qty_plan plan, i.qty_actual actual, o.status, COALESCE(c.name,'-') customer, COALESCE(d.name,'-') destination FROM so_items i JOIN sales_orders o ON o.id=i.so_id LEFT JOIN customers c ON c.id=o.customer_id LEFT JOIN customer_destinations d ON d.id=o.destination_id WHERE date(o.delivery_date)=date('now','localtime') ORDER BY o.so_number LIMIT 60`).all();
    const modelDaily = db.prepare(`SELECT i.model_code model, date(o.delivery_date) date, SUM(i.qty_plan) plan, SUM(i.qty_actual) actual FROM so_items i JOIN sales_orders o ON o.id=i.so_id WHERE date(o.delivery_date)>=date('now','localtime','-7 days') GROUP BY 1,2 ORDER BY 2`).all();
    const upcomingDemand = db.prepare(`SELECT i.model_code model, date(o.delivery_date) date, SUM(CASE WHEN i.qty_plan>i.qty_actual THEN i.qty_plan-i.qty_actual ELSE 0 END) remaining FROM so_items i JOIN sales_orders o ON o.id=i.so_id WHERE date(o.delivery_date)>=date('now','localtime','-3 days') AND o.status!='COMPLETED' GROUP BY 1,2 ORDER BY 2`).all();
    return {
      deliverySummary: { summary: { total_orders: total, pending_count: pending, partial_count: partial, total_plan_qty: totalPlan, total_actual_qty: totalActual }, byDate, byCustomer },
      productionMetrics: { metrics: { today_deliveries: today.n, today_units: today.units, week_deliveries: week.n, week_units: week.units }, dailyTrend: [], itemMetrics: [], scheduleDetail, modelDaily, upcomingDemand },
    };
  }, {});
}

// ── Sumber: stock FG (app-stock stock_fg.db) ──
function readStock() {
  const file = process.env.STOCK_DB_PATH || 'C:\\app-stock\\stock_fg.db';
  return trySqlite(file, (db) => {
    const stockOverview = db.prepare(`SELECT p.model, p.part_name, p.color, p.min_stock, p.max_stock, COALESCE(inv.total_qty_pcs,0) current_pcs, COALESCE(inv.total_qty_box,0) current_box FROM products p LEFT JOIN inventory inv ON inv.model=p.model WHERE p.is_active=1 ORDER BY p.model`).all();
    const totalPcs = stockOverview.reduce((s, r) => s + r.current_pcs, 0);
    const totalBox = stockOverview.reduce((s, r) => s + r.current_box, 0);
    const q = (sql) => { try { return db.prepare(sql).get().n || 0; } catch { return 0; } };
    const todayInPcs = q(`SELECT COALESCE(SUM(qty_pcs),0) n FROM stock_in WHERE date(created_at)=date('now','localtime')`);
    const todayOutPcs = q(`SELECT COALESCE(SUM(qty_pcs),0) n FROM stock_out WHERE date(created_at)=date('now','localtime')`);
    const recent = (tbl) => { try { return db.prepare(`SELECT date(created_at) date, SUM(qty_pcs) total FROM ${tbl} WHERE date(created_at)>=date('now','-7 days') GROUP BY 1 ORDER BY 1`).all(); } catch { return []; } };
    let modelDaily = [];
    try {
      modelDaily = db.prepare(`
        SELECT model, date, SUM(inQty) as inQty, SUM(outQty) as outQty FROM (
          SELECT model, substr(in_timestamp,1,10) as date, SUM(qty_pcs) as inQty, 0 as outQty
          FROM stock_in WHERE COALESCE(wo_full,'') NOT LIKE 'ADJ%' AND COALESCE(saving_code,'') NOT LIKE 'ADJ%'
            AND substr(in_timestamp,1,10) BETWEEN date('now','localtime','-6 days') AND date('now','localtime')
          GROUP BY model, substr(in_timestamp,1,10)
          UNION ALL
          SELECT model, delivery_date as date, 0 as inQty, SUM(qty_pcs) as outQty
          FROM stock_out WHERE COALESCE(customer_name,'') <> 'ADJUSTMENT'
            AND delivery_date BETWEEN date('now','localtime','-6 days') AND date('now','localtime')
          GROUP BY model, delivery_date
        ) GROUP BY model, date ORDER BY date ASC
      `).all();
    } catch { modelDaily = []; }
    return { totalPcs, totalBox, todayInPcs, todayOutPcs, stockOverview, recentIn: recent('stock_in'), recentOut: recent('stock_out'), modelDaily, wip: [] };
  }, {});
}

// ── Sumber: rack CURING PU dari project Keeping (C:\keeping\stock_fg.db) ──
// Keeping adalah aplikasi PU drying rack: tabel rack_settings/rack_slots/
// rack_logs. Dibaca read-only lalu dipetakan ke bentuk kartu CURING PU.
export function readRack() {
  const file = process.env.RACK_DB_PATH || 'C:\\keeping\\stock_fg.db';
  const empty = { settings: null, slots: {}, rackCount: 0, rrActive: true, rrBypass: false };
  return trySqlite(file, (db) => {
    let settings = null;
    try { settings = db.prepare('SELECT * FROM rack_settings WHERE id = 1').get() || null; } catch { settings = null; }
    if (!settings) return empty;
    let rows = [];
    try { rows = db.prepare('SELECT * FROM rack_slots ORDER BY layer, row_letter, col').all(); } catch { rows = []; }
    const rackCount = Number(settings.layer_count) || 7;
    const slotRows = Number(settings.slot_rows) || 2;
    const slotCols = Number(settings.slot_cols) || 5;
    const slots = {};
    for (const r of rows) {
      const key = `R${r.layer}-${String(r.row_letter || '').trim()}${r.col}`;
      slots[key] = {
        key,
        startTime: r.start_time,
        trayId: r.jig_id,
        productCount: r.product_count,
        wo_full: r.wo_full,
        model: r.model,
        operator: r.operator,
      };
    }
    return {
      settings: {
        rackCount,
        slotRows,
        slotCols,
        standardHours: Number(settings.standard_hours) || 12,
        productPerTray: Number(settings.product_per_jig) || 42,
        maxTrays: Number(settings.max_jigs) || rackCount * slotRows * slotCols,
      },
      slots,
      rackCount,
      rrActive: true,
      rrBypass: false,
    };
  }, empty);
}

// ── Sumber: FG material monitor dari app-incl (/api/board/metrics + kiosk) ──
let inclToken = null;
function inclKioskToken() {
  if (inclToken) return inclToken;
  inclToken = process.env.BOARD_KIOSK_TOKEN || '';
  if (!inclToken) {
    try {
      const envText = fs.readFileSync('C:\\app-incl\\.env', 'utf8');
      const m = envText.match(/^BOARD_KIOSK_TOKEN=(.*)$/m);
      if (m) inclToken = m[1].trim();
    } catch {}
  }
  return inclToken;
}
async function readInclFg() {
  const base = (process.env.FG_BASE_URL || 'http://localhost:3007').replace(/\/$/, '');
  try {
    const token = inclKioskToken();
    const sess = await fetch(`${base}/api/board/kiosk-session`, { method: 'POST', headers: token ? { 'X-Board-Kiosk-Token': token } : {} });
    const cookie = (sess.headers.get('set-cookie') || '').split(';')[0];
    const res = await fetch(`${base}/api/board/metrics`, { headers: cookie ? { cookie } : {} });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

// ── Aggregator /api/metrics ──
async function fetchJson(url, timeoutMs = 3000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Sumber utama: aggregator board milik app-incl (C:\app-incl\src\lib\board-aggregator.js).
// SPA board di app-board adalah build yang sama persis dengan SPA yang disajikan
// app-incl, jadi bentuk payload-nya harus identik: sources.<n>.data.* + online/error.
async function fetchInclMetrics(timeoutMs = 8000) {
  const base = (process.env.INCL_BASE_URL || 'http://127.0.0.1:3007').replace(/\/$/, '');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const token = inclKioskToken();
    const sess = await fetch(`${base}/api/board/kiosk-session`, {
      method: 'POST',
      headers: token ? { 'X-Board-Kiosk-Token': token } : {},
      signal: ctrl.signal,
    });
    if (!sess.ok) return null;
    const cookie = (sess.headers.get('set-cookie') || '').split(';')[0];
    const res = await fetch(`${base}/api/board/metrics`, {
      headers: cookie ? { cookie } : {},
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    return json && json.sources ? json : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

let metricsCache = null;
let metricsCacheAt = 0;

function boardMeta() {
  return {
    shift: shiftConfig(),
    coverage: {
      okDays: Number(process.env.COVER_DAYS_OK || 5) || 5,
      warnDays: Number(process.env.COVER_DAYS_WARN || 3) || 3,
    },
    slide: slideshowConfig(),
    fit: fitConfig(),
  };
}

async function readDirectOee() {
  const base = (process.env.OEE_BASE_URL || 'http://127.0.0.1:3333').replace(/\/$/, '');
  return fetchJson(`${base}/api/all-workstations`, 4000);
}

// Fallback lokal (dipakai hanya bila app-incl tidak terjangkau).
async function buildLocalMetrics(shift) {
  const inclMetrics = await readInclFg();
  const directOee = inclMetrics?.sources?.oee?.data ? null : await readDirectOee();
  const rawOee = inclMetrics?.sources?.oee?.data || directOee || { workstations: [] };
  const oeeOnline = Boolean(inclMetrics?.sources?.oee?.online ?? directOee);
  const oeeData = sanitizeOeePayload(rawOee, { shift, dailyTargetFor });
  const delivery = normalizeDelivery(readDelivery());
  const stockInner = normalizeStock(readStock());
  const fg = inclMetrics?.sources?.fg?.data
    ? inclMetrics.sources.fg.data
    : normalizeFgMaterialMonitor({});

  return {
    timestamp: new Date().toISOString(),
    sources: {
      delivery: { online: true, data: delivery, error: null, updatedAt: new Date().toISOString(), isMock: false },
      stock: { online: true, data: stockInner, error: null, updatedAt: new Date().toISOString(), isMock: false },
      oee: { online: oeeOnline, data: oeeData, error: oeeOnline ? null : 'OEE offline', updatedAt: new Date().toISOString(), isMock: false },
      fg: { online: !!inclMetrics, data: fg, error: null, updatedAt: new Date().toISOString(), isMock: false },
    },
    meta: boardMeta(),
  };
}

let activeReportDb = null;

async function buildMetrics() {
  const now = Date.now();
  if (metricsCache && now - metricsCacheAt < 10000) return metricsCache;

  const localMeta = boardMeta();
  let metrics = await fetchInclMetrics();
  if (!metrics) {
    console.warn('[Aggregator] app-incl tidak terjangkau — memakai agregator lokal');
    metrics = await buildLocalMetrics(localMeta.shift);
  } else {
    // Konfigurasi auto-slide/fit/coverage mengikuti .env app-board.
    // Shift: bila .env app-board mendefinisikan multi-shift (SHIFTS), itu yang
    // dipakai (sumber jadwal shift resmi ada di sini); selain itu ikuti app-incl.
    const preferLocalShift = Array.isArray(localMeta.shift?.windows) && localMeta.shift.windows.length > 1;
    metrics.meta = {
      ...(metrics.meta || {}),
      ...localMeta,
      shift: preferLocalShift ? localMeta.shift : (metrics.meta?.shift || localMeta.shift),
    };
    if (metrics.sources?.oee?.data) {
      metrics.sources.oee.data = sanitizeOeePayload(metrics.sources.oee.data, {
        shift: metrics.meta.shift,
        dailyTargetFor,
      });
    }
  }
  // CURING PU selalu dari project Keeping (bukan app-incl/app-stock).
  const rack = readRack();
  metrics.sources = metrics.sources || {};
  metrics.sources.rack = {
    online: Boolean(rack.settings),
    data: rack,
    error: rack.settings ? null : 'No Keeping rack data',
    updatedAt: new Date().toISOString(),
    isMock: false,
  };
  if (activeReportDb && metrics.sources?.oee?.data) {
    try {
      const nowDate = new Date(now);
      activeReportDb.finalizeDue(nowDate);
      captureReportDrafts(activeReportDb, metrics.sources.oee.data, { shift: metrics.meta.shift, now: nowDate });
    } catch (e) {
      console.error('[Reports] capture/finalize failed:', e.message);
    }
  }
  metricsCache = metrics;
  metricsCacheAt = now;
  return metrics;
}

// ── Server (hanya saat dijalankan langsung, bukan saat diimpor test) ──
const isMain = (() => {
  try {
    return process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
  } catch {
    return false;
  }
})();

if (isMain) {
  const PORT = Number(process.env.PORT || 3092);
  const reportDb = openReportDb();
  activeReportDb = reportDb;
  console.log(`[Reports] SQLite ready at ${defaultReportDbPath()}`);

  const app = express();
  app.use(cors());
  app.use(express.json());
  app.use('/api/reports', createReportsRouter({ getDb: () => reportDb }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, timestamp: new Date().toISOString() }));
  const metricsHandler = async (_req, res) => {
    try {
      res.json(await buildMetrics());
    } catch (error) {
      console.error('[Aggregator]', error);
      res.status(500).json({ ok: false, error: error.message });
    }
  };
  app.get('/api/metrics', metricsHandler);
  app.get('/api/board/metrics', metricsHandler);
  app.post('/api/board/kiosk-session', (req, res) => {
    const expected = process.env.BOARD_KIOSK_TOKEN || '';
    const given = String(req.get('X-Board-Kiosk-Token') || '').trim();
    if (expected && given !== expected) return res.status(401).json({ ok: false, error: 'invalid kiosk token' });
    res.json({ ok: true });
  });

  const distDir = path.join(process.cwd(), 'dist');
  if (fs.existsSync(path.join(distDir, 'index.html'))) {
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => res.json({ ok: true, service: 'central-dashboard', port: PORT, note: 'frontend dist belum dibangun' }));
  }

  app.listen(PORT, () => {
    console.log(`[Aggregator] Server running on http://localhost:${PORT}`);
    console.log('[Aggregator] Polling all sources...');
  });
}
