// Verifikasi default 30s: tanpa interaksi, halaman pindah setelah ~30 detik.
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://localhost:3092', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

const state = () => page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.includes('Material Monitor'));
  const sel = document.querySelector('select[title^="Durasi"]');
  return { onMonitor: !!tab?.className.includes('bg-accent-green/15'), duration: sel?.value };
});

const t0 = await state();
console.log('awal:', JSON.stringify(t0));

await page.waitForTimeout(20000);
const t20 = await state();
console.log('setelah 20s:', JSON.stringify(t20), '(harus masih Board)');

await page.waitForTimeout(13000);
const t33 = await state();
console.log('setelah 33s:', JSON.stringify(t33), '(harus Material Monitor)');

await page.waitForTimeout(31000);
const t64 = await state();
console.log('setelah 64s:', JSON.stringify(t64), '(harus balik Board)');

console.log('errors:', errors);
await browser.close();
