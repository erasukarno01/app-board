// Verifikasi kontrol slide di header: pause, pilih durasi, persist localStorage.
import { chromium } from 'playwright';

const URL = 'http://localhost:3092';
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));

const onChartPage = () => page.evaluate(() => {
  const el = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Chart FG');
  return !!el?.className.includes('bg-accent-green/20');
});
const ls = (k) => page.evaluate((key) => localStorage.getItem(key), k);

// 1) Durasi diganti 5s → auto-slide harus jalan lebih cepat dari default 10s.
await page.goto(URL, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  const sel = document.querySelector('select[title^="Durasi"]');
  sel.value = '5';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForTimeout(700);
console.log('durasi 5s tersimpan:', await ls('cd-slide-seconds'), '| select tampil 5s:', await page.evaluate(() => document.querySelector('select[title^="Durasi"]')?.value));
await page.waitForTimeout(6000);
console.log('auto-slide jalan (pindah ke Chart FG):', await onChartPage());

// 2) Pause → halaman berhenti walau menunggu > durasi.
await page.evaluate(() => {
  [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Board')?.click();
});
await page.evaluate(() => {
  [...document.querySelectorAll('button')].find((b) => b.title === 'Jeda auto-slide')?.click();
});
const pausedAt = await onChartPage();
await page.waitForTimeout(12000); // > 5s: kalau tak pause harusnya sudah pindah
console.log('tersimpan paused=1:', await ls('cd-slide-paused'), '| tetap di halaman sama:', (await onChartPage()) === pausedAt);
console.log('progress bar hilang saat pause:', await page.evaluate(() => !document.querySelector('[style*="slide-fill"]')));

// 3) Persist setelah reload: durasi + status pause masih diingat.
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
console.log('setelah reload — paused:', await ls('cd-slide-paused'), '| durasi:', await ls('cd-slide-seconds'),
  '| tombol resume (▶) tampil:', await page.evaluate(() => [...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '▶')),
  '| fix di Board:', !(await onChartPage()));

// 4) Resume → jalan lagi (durasi 5s yang dipilih).
await page.evaluate(() => {
  [...document.querySelectorAll('button')].find((b) => b.title === 'Lanjutkan auto-slide')?.click();
});
await page.waitForTimeout(6000);
console.log('resume → auto-slide jalan lagi:', await onChartPage());

console.log('errors:', errors);
await browser.close();
