/* Screenshot the atlas with headless chromium for visual checks.
 * Usage: node test/screenshot.js [city] [out.png] [--1914] */
const path = require('path');
const { chromium } = require('/opt/node22/lib/node_modules/playwright');

(async () => {
  const city = process.argv[2] || 'london';
  const out = process.argv[3] || path.join(__dirname, `shot-${city}.png`);
  const mode1914 = process.argv.includes('--1914');
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
  await page.goto('file://' + path.resolve(__dirname, '../index.html'));
  await page.waitForTimeout(800);
  if (city !== 'london') {
    await page.click(`#city-list .city:has-text("${city}")`).catch(async () => {
      await page.fill('#city-search', city);
      await page.waitForTimeout(150);
      await page.click('#city-list .city');
    });
  }
  if (mode1914) await page.click('#btn-1914');
  await page.waitForTimeout(1600);
  // hover somewhere interesting (NYC-ish on screen) to test tooltip
  await page.mouse.move(420, 330);
  await page.waitForTimeout(400);
  await page.screenshot({ path: out });
  await browser.close();
  console.log('wrote', out);
  if (errors.length) { console.log(errors.join('\n')); process.exit(1); }
})();
