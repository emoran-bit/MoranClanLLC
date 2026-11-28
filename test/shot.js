/* Screenshot helper: node test/shot.js <page relative to project> <out.png> [width] [height] [waitMs] */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const [page, out, w, h, wait] = process.argv.slice(2);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: +(w || 1100), height: +(h || 800) }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push(e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.goto('file://' + path.join(__dirname, '..', page));
  await p.waitForTimeout(+(wait || 600));
  await p.screenshot({ path: path.join(__dirname, out), fullPage: true });
  console.log('errors:', JSON.stringify(errs));
  await b.close();
})();
