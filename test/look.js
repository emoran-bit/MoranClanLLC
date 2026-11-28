/* A quick tour for the eye: plays one day and a night at speed and saves a picture of every scene on the shared screen
   and of the phone at each step. node test/look.js [phones]   (site served on 8123; pictures land in test/look-*.png) */
const { chromium } = require('playwright');
const path = require('path');
const { act } = require('./party.test.js');
(async () => {
  const n = +(process.argv[2] || 5), b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1600, height: 900 } });
  const errs = [], host = await ctx.newPage();
  host.on('pageerror', e => errs.push('host: ' + e.message));
  const shot = (p, name) => p.screenshot({ path: path.join(__dirname, 'look-' + name + '.png') });
  await host.goto('http://localhost:8123/index.html'); await host.waitForTimeout(1800); await shot(host, 'home');
  await host.goto('http://localhost:8123/screen.html?local=1&fast=3'); await host.waitForTimeout(1200);
  const link = await host.evaluate(() => window.__host.link());
  const ps = [];
  for (let i = 0; i < n; i++) {
    const p = await ctx.newPage(); await p.setViewportSize({ width: 390, height: 780 }); p.on('pageerror', e => errs.push('phone' + i + ': ' + e.message));
    await p.goto(link.replace('?local=1', '?local=1&pid=t' + i)); await p.fill('#jName', ['Aoife', 'Declan', 'Niamh', 'Cormac', 'Saoirse', 'Fergus', 'Maeve', 'Ronan'][i]);
    if (i === 0) { await p.waitForTimeout(600); await shot(p, 'phone-join'); }
    await p.click('#jGo'); ps.push(p);
  }
  await host.waitForTimeout(1600); await shot(host, 'lobby'); await shot(ps[0], 'phone-wait');
  await host.click('[data-set="size"] button[data-v="12"]'); await host.click('[data-set="minutes"] button[data-v="240"]');
  await host.click('#begin');
  const settle = { 'Arrival': 2600, 'The Round Table': 5200, 'The votes': 3600, 'Midnight': 3000, 'Breakfast': 4200, 'Mission': 4200 };
  const seen = {}, phoneSeen = {}; let last = '', t0 = Date.now(), sub = 0;
  while (Date.now() - t0 < 200000) {
    for (let i = 0; i < ps.length; i++) { const k = await act(ps[i]).catch(() => 'err'); if (!phoneSeen[k]) { phoneSeen[k] = 1; await ps[i].waitForTimeout(450); await shot(ps[i], 'phone-' + k); } }
    const meta = await host.textContent('#tvMeta'), key = meta.replace(/Day \d+ . /, '');
    if (meta !== last) { last = meta; sub = 0; console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', meta); }
    if (!seen[meta]) {
      seen[meta] = 1; await host.waitForTimeout(settle[key] || 2400); await shot(host, 'tv-' + meta.replace(/[^a-z0-9]+/gi, '-').toLowerCase());
      if (key === 'The votes') { await host.waitForTimeout(9000); await shot(host, 'tv-votes-end'); await host.waitForTimeout(6500); await shot(host, 'tv-banishment'); }
      if (key === 'Mission') { for (let k = 0; k < 40; k++) { await host.evaluate(() => window.__host.skip()); await host.waitForTimeout(200); if (await host.evaluate(() => !!document.querySelector('.board.won'))) break; } await host.waitForTimeout(900); await shot(host, 'tv-mission-result'); }
    } else if (/Midnight/.test(meta)) { await host.waitForTimeout(350); }   /* let the ritual run so the phones reach every stage */
    else await host.evaluate(() => window.__host.skip());
    if (/Day 2 . Morning/.test(meta)) break;
    await host.waitForTimeout(150);
  }
  /* letters and the journal on one phone */
  await ps[1].evaluate(() => window.__phone.go('letters')); await ps[1].waitForTimeout(400); await shot(ps[1], 'phone-letters');
  const th = await ps[1].evaluate(() => { const me = window.__phone.state().me; const ids = Object.keys(me.threads || {}).filter(k => k !== 'room'); return ids[0] || 'room'; });
  await ps[1].evaluate(id => window.__phone.go('letters', id), th); await ps[1].waitForTimeout(400); await shot(ps[1], 'phone-thread');
  await ps[1].evaluate(() => window.__phone.go('journal')); await ps[1].waitForTimeout(400); await shot(ps[1], 'phone-journal');
  await ps[1].evaluate(() => window.__phone.go('chamber')); await ps[1].waitForTimeout(400); await shot(ps[1], 'phone-chamber');
  await ps[1].evaluate(() => window.__phone.curtain(true)); await ps[1].waitForTimeout(300); await shot(ps[1], 'phone-curtain');
  console.log('scenes:', Object.keys(seen).join(' | ')); console.log('phone:', Object.keys(phoneSeen).join(', ')); console.log('errors', JSON.stringify(errs.slice(0, 6)));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
