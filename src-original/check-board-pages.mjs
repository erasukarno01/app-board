// Verifikasi visual board :3092 — halaman 1 (existing) + halaman 2 (Material Monitor).
// Deteksi error console/pageerror, cek judul chart material/forecast, auto-slide 10s.
import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = 'C:\\Users\\Dell\\AppData\\Local\\Temp\\opencode';
const URL = process.env.BOARD_URL || 'http://localhost:3092';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

await page.goto(URL, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
await page.evaluate(() => localStorage.clear()); // pastikan default server, bukan simpanan lama

// Halaman 1: dashboard existing — screenshot SEBELUM klik apa pun.
await page.screenshot({ path: `${OUT}\\board-page1.png` });
const p1 = await page.evaluate(() => ({
  wsCards: document.querySelectorAll('.card').length,
  hasExisting: document.body.textContent.includes('FINAL ASSY') && document.body.textContent.includes('CURING'),
  slideDuration: document.querySelector('select[title^="Durasi"]')?.value,
}));

// Halaman 2: klik tab "Material Monitor" di panel tab.
await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Material Monitor'));
  btn?.click();
});
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}\\board-page2.png` });
const p2 = await page.evaluate(() => {
  const t = document.body.textContent;
  const tabs = [...document.querySelectorAll('[role="tab"]')].map((b) => b.textContent.trim().replace(/0\d$/, ''));
  return {
    tabs,
    materialMonitor: t.includes('Material Monitor'),
    binFlow: t.includes('Bin Flow & Forecast'),
    matTable: t.includes('Material Projection'),
    binStats: ['TOTAL STOCK BIN', 'AVAILABLE', 'IN TRANSIT (<7D)', 'ON CUSTOMER (8–30D)', 'OVER 30 DAYS'].every((x) => t.includes(x)),
    chartSurfaces: document.querySelectorAll('main svg.recharts-surface').length,
    // Value label recharts (angka di batang + titik akhir garis).
    valueLabels: document.querySelectorAll('main g.recharts-label-list text').length,
    noData: t.includes('No material demand') || t.includes('No bin movement data'),
    offline: t.includes('Offline'),
  };
});

console.log(JSON.stringify({ p1, p2, errors }, null, 1));
await browser.close();
