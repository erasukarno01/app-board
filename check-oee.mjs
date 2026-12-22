import { chromium } from 'playwright';

async function checkOEE() {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1920, height: 600 } });

  await page.goto('http://localhost:5173', { waitUntil: 'networkidle' });
  await page.waitForTimeout(2000);

  console.log('\n🎯 OEE CARD LAYOUT CHECK\n');

  const structure = await page.evaluate(() => {
    const cards = document.querySelectorAll('.card');
    const oeeCard = cards[0]; // OEE is first card
    if (!oeeCard) return { error: 'OEE card not found' };

    const rect = oeeCard.getBoundingClientRect();
    const wsCards = oeeCard.querySelectorAll('[class*="rounded-lg"]');

    return {
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      wsCount: wsCards.length
    };
  });

  console.log('📐 OEE CARD:');
  console.log('   Width:', structure.width + 'px');
  console.log('   Height:', structure.height + 'px');
  console.log('   Workstation cards:', structure.wsCount);

  await page.screenshot({ path: '/tmp/oee-check.png' });
  console.log('\n📸 Screenshot: /tmp/oee-check.png');

  await browser.close();
  console.log('\n✅ Done\n');
}

checkOEE().catch(console.error);
