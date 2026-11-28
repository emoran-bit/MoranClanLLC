/* The Lantern Garden played in a real browser: `node test/lantern.play.js`.
   Serves the repository on port 8132, opens test/shared-harness.html with 4 and with 9 players, lets the bots play a
   whole run at speed, checks the result and saves screenshots of the television (1600x900) and of one phone (390x780). */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/opt/node-tools/node_modules/playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.env.LANTERN_SHOTS || '/tmp/claude-0/-home-user-moranclanllc/728a2b9e-751f-5f07-8ad1-1108b393f6d2/scratchpad/lantern-shots/';
const PORT = 8132;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]);
    const file = path.join(ROOT, rel);
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(403); res.end(); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  return new Promise(ok => server.listen(PORT, '127.0.0.1', () => ok(server)));
}

async function play(browser, players, extra) {
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const tag = players + (extra && extra.tag ? '-' + extra.tag : '');
  const q = Object.assign({ mission: 'lantern', players, speed: 5, seed: 7, shield: 1, practice: 0, auto: 1, tvw: 1600, lead: 1.5 }, extra && extra.q);
  await page.goto('http://127.0.0.1:' + PORT + '/test/shared-harness.html?' + Object.keys(q).map(k => k + '=' + q[k]).join('&'));
  await page.waitForFunction(() => window.__harness && window.__harness.pub, null, { timeout: 15000 });
  const shot = async (name, seat) => {
    await page.evaluate(() => window.__harness.pause(true));
    await page.waitForTimeout(350);
    await page.locator('.h-tv').screenshot({ path: OUT + 'tv-' + tag + '-' + name + '.png' });
    await page.locator('.h-phone[data-seat="' + (seat || 's1') + '"]').screenshot({ path: OUT + 'phone-' + tag + '-' + name + '.png' });
    await page.evaluate(() => window.__harness.pause(false));
  };
  await page.waitForFunction(() => window.__harness.time > 2.2, null, { timeout: 20000 });
  await shot('start');
  await page.waitForFunction(() => window.__harness.time > 30 || window.__harness.done, null, { timeout: 60000 });
  /* slow down for a moment so that the picture is of the game as it is played */
  await page.evaluate(() => window.__harness.speed(1));
  await page.waitForTimeout(700);
  await shot('mid');
  /* a phone whose owner has just been seen, and the private shield question, if either comes up */
  const seen = await page.waitForFunction(() => { const h = window.__harness, i = h.pub.P.findIndex(p => p[3] > h.time + 2); return i >= 0 ? h.pub.ids[i] : false; }, null, { timeout: 30000, polling: 50 }).then(h => h.jsonValue(), () => null);
  if (seen) await shot('seen', seen);
  await page.evaluate(() => window.__harness.speed(5));
  const asked = await page.waitForFunction(() => { const el = document.querySelector('.lg-p-ask:not([hidden])'); return el ? el.closest('.h-phone').getAttribute('data-seat') : (window.__harness.done ? 'none' : false); }, null, { timeout: 120000, polling: 16 }).then(h => h.jsonValue(), () => null);
  if (asked && asked !== 'none') await shot('shield', asked);
  await page.evaluate(() => window.__harness.speed(8));
  await page.waitForFunction(() => window.__harness.done, null, { timeout: 150000 });
  await page.waitForTimeout(500);
  await page.locator('.h-tv').screenshot({ path: OUT + 'tv-' + tag + '-end.png' });
  await page.locator('.h-phone[data-seat="s1"]').screenshot({ path: OUT + 'phone-' + tag + '-end.png' });
  const res = await page.evaluate(() => ({ result: window.__harness.result, time: window.__harness.time, bytes: JSON.stringify(window.__harness.pub).length }));
  await page.close();
  return { players, tag, errors, seen, asked, res };
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch();
  let bad = 0;
  try {
    const runs = [[4, null], [9, null]];
    if (process.argv.indexOf('--more') >= 0) runs.push([2, null], [16, null], [4, { tag: 'practice', q: { practice: 1, shield: 0, speed: 2 } }]);
    for (const [n, extra] of runs) {
      const r = await play(browser, n, extra);
      const x = r.res.result;
      console.log('\n' + r.tag + ' players: finished at ' + r.res.time.toFixed(1) + ' s, pub ' + r.res.bytes + ' bytes');
      console.log('  ' + x.summary);
      x.facts.forEach(f => console.log('  - ' + f));
      console.log('  success ' + x.success + ', fund ' + x.fund + ' of ' + x.max + ', shield ' + x.shield + ', seen shot ' + (r.seen || 'none') + ', shield shot ' + (r.asked || 'none'));
      if (r.errors.length) { bad++; console.log('  PAGE ERRORS:\n   ' + r.errors.join('\n   ')); }
      if (!extra && !(x.fund > 0)) { bad++; console.log('  FAIL: the bots banked nothing'); }
    }
  } catch (e) { bad++; console.error(e); }
  await browser.close();
  await new Promise(ok => server.close(ok));
  console.log(bad ? '\nFAILED' : '\nok: screenshots in ' + OUT);
  process.exit(bad ? 1 : 0);
})();
