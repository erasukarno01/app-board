import { chromium } from 'playwright';
const browser = await chromium.launch({ headless: true });
for (const v of [{ w: 1920, h: 1080, name: 'cov-desktop' }, { w: 390, h: 844, name: 'cov-mobile' }]) {
  const page = await browser.newPage({ viewport: { width: v.w, height: v.h } });
  await page.goto('http://localhost:3092', { waitUntil: 'networkidle' });
  await page.waitForTimeout(3000);
  const cards = page.locator('.card');
  const n = await cards.count();
  const cov = cards.nth(n - 1);
  const box = await cov.boundingBox();
  console.log(v.name, 'cards:', n, 'box:', JSON.stringify(box));
  await cov.screenshot({ path: `${v.name}.png` });
  await page.close();
}
await browser.close();
console.log('saved');
