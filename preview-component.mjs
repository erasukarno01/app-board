import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  await page.goto('http://localhost:5173');
  await page.waitForTimeout(2000);

  // Screenshot full dashboard
  await page.screenshot({
    path: 'preview-dashboard-v2.png',
    fullPage: false
  });

  // Get OeeCard element and screenshot just that
  const oeeCard = await page.locator('.card').first();
  const box = await oeeCard.boundingBox();

  if (box) {
    await page.screenshot({
      path: 'preview-oee-card-v2.png',
      clip: {
        x: box.x,
        y: box.y,
        width: box.width + 20,
        height: box.height + 20
      }
    });
    console.log('Screenshots saved:');
    console.log('- preview-dashboard-v2.png (full dashboard)');
    console.log('- preview-oee-card-v2.png (OeeCard only)');
  } else {
    console.log('OeeCard not found');
  }

  await browser.close();
})();
