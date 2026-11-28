/* Screenshots of the shared screen for a visual check. node test/look.js (site served on 8123) */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
  const errs = [], host = await ctx.newPage();
  host.on('pageerror', e => errs.push(e.message));
  const shot = n => host.screenshot({ path: path.join(__dirname, 'look-' + n + '.png') });
  await host.goto('http://localhost:8123/index.html'); await host.waitForTimeout(1200); await shot('home');
  await host.goto('http://localhost:8123/screen.html?local=1'); await host.waitForTimeout(1000);
  const link = await host.evaluate(() => window.__host.link());
  for (let i = 0; i < 5; i++) { const p = await ctx.newPage(); await p.setViewportSize({ width: 390, height: 780 }); await p.goto(link.replace('play.html', 'play.html').replace('?local=1', '?local=1&pid=t' + i)); await p.fill('#jName', ['Aoife', 'Declan', 'Niamh', 'Cormac', 'Saoirse'][i]); if (i === 0) await p.screenshot({ path: path.join(__dirname, 'look-phone-join.png') }); await p.click('#jGo'); }
  await host.waitForTimeout(1500); await shot('lobby');
  await host.evaluate(() => { window.__host.card(CASTLE.crest.title(), 'A season begins', 600, true); }); await host.waitForTimeout(1600); await shot('title');
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
