import { openFgPg, translateBoardSql } from './fg-pg.js';

const samples = [
  "SELECT DATE('now','+5 hours','+30 minutes') as d",
  "SELECT DATE('now','+5 hours','+30 minutes','-30 days') as d",
  "SELECT date('2026-12-14', '-6 days') as d",
  "SELECT * FROM sales_orders LIMIT 1",
];
for (const s of samples) console.log('TRANSLATE:', translateBoardSql(s));

const db = openFgPg();
try {
  console.log('SO count       :', (await db.prepare('SELECT COUNT(*) as n FROM sales_orders').get()).n);
  console.log('IST today      :', (await db.prepare("SELECT DATE('now','+5 hours','+30 minutes') as d").get()).d);
  console.log('inventory      :', JSON.stringify(await db.prepare('SELECT model, total_qty_pcs FROM inventory ORDER BY model LIMIT 3').all()));
  console.log('stock_in today :', (await db.prepare("SELECT SUM(qty_pcs) as total FROM stock_in WHERE date(in_timestamp) = ?").get(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }))).total);
} catch (e) { console.error('ERR', e.message); process.exitCode = 1; }
