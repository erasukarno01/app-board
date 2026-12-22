// Verifikasi tema dark & light: toggle header, persist reload, halaman 1 & 2.
import { chromium } from 'playwright';
import fs from 'node:fs';

const OUT = 'C:\\Users\\Dell\\AppData\\Local\\Temp\\opencode';
const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });

await page.goto('http://localhost:3092', { waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(2500);

const themeOf = () => page.evaluate(() => document.documentElement.dataset.theme);
console.log('default theme:', await themeOf());
await page.screenshot({ path: `${OUT}\\theme-dark-p1.png` });

// Toggle ke light via tombol header.
await page.evaluate(() => {
  [...document.querySelectorAll('header button')].find((b) => (b.title || '').startsWith('Ganti ke tema'))?.click();
});
await page.waitForTimeout(1200);
console.log('setelah toggle:', await themeOf(), '| tersimpan:', await page.evaluate(() => localStorage.getItem('cd-theme')));
await page.screenshot({ path: `${OUT}\\theme-light-p1.png` });

// Halaman 2 (Material Monitor) dalam tema light.
await page.evaluate(() => {
  [...document.querySelectorAll('[role="tab"]')].find((b) => b.textContent.includes('Monitor'))?.click();
});
await page.waitForTimeout(2500);
await page.screenshot({ path: `${OUT}\\theme-light-p2.png` });
const p2 = await page.evaluate(() => ({
  chartSurfaces: document.querySelectorAll('main svg.recharts-surface').length,
  valueLabels: document.querySelectorAll('main g.recharts-label-list text').length,
}));
console.log('light p2:', JSON.stringify(p2));

// Reload: tema light harus diingat.
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
console.log('setelah reload:', await themeOf());

// Balik ke dark.
await page.evaluate(() => {
  [...document.querySelectorAll('header button')].find((b) => (b.title || '').startsWith('Ganti ke tema'))?.click();
});
await page.waitForTimeout(1200);
console.log('balik ke:', await themeOf());

console.log('errors:', errors);
await browser.close();
