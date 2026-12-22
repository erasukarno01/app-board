// Bukti sinkronisasi: habis klik tab manual (durasi 5s), flip berikutnya
// harus jatuh ~5 detik kemudian (satu siklus), bukan 30 detik seperti dulu.
import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://localhost:3092', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);

// Pilih 5 detik.
await page.evaluate(() => {
  const sel = document.querySelector('select[title^="Durasi"]');
  sel.value = '5';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForTimeout(500);

const onMonitor = () => page.evaluate(() => {
  const tab = [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.includes('Monitor'));
  return !!tab?.className.includes('bg-accent-green/15');
});
const barAnim = () => page.evaluate(() => {
  const bar = [...document.querySelectorAll('div')].find((d) => (d.getAttribute('style') || '').includes('slide-fill'));
  return bar ? bar.getAttribute('style') : null;
});

// Klik tab manual -> pindah ke Monitor, catat T0.
await page.evaluate(() => {
  [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.includes('Monitor'))?.click();
});
await page.waitForTimeout(300);
const t0 = Date.now();
console.log('habis klik manual, di Monitor:', await onMonitor(), '| bar:', await barAnim());

// Tunggu sampai balik ke Board (harus ~5s, toleransi 12s).
let flippedMs = null;
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(500);
  if (!(await onMonitor())) { flippedMs = Date.now() - t0; break; }
}
console.log('flip berikutnya setelah klik manual (ms):', flippedMs, flippedMs !== null && flippedMs < 12000 ? 'OK (satu siklus)' : 'GAGAL (masih nunggu 30s)');
console.log('errors:', errors);
await browser.close();
