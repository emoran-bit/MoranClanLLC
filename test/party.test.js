/* A whole season through the real pages: one shared screen and several phones as tabs of one browser,
   linked by BroadcastChannel. node test/party.test.js [phones] [fast] [size] */
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const phones = +(process.argv[2] || 4), fast = +(process.argv[3] || 40), size = +(process.argv[4] || 10), base = 'http://localhost:8123/';
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  const errs = [];
  const watch = (p, tag) => { p.on('pageerror', e => errs.push(tag + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errs.push(tag + ' console: ' + m.text()); }); };
  const host = await ctx.newPage(); watch(host, 'host');
  await host.goto(base + 'screen.html?r=TEST&fast=' + fast);
  const ps = [];
  for (let i = 0; i < phones; i++) { const p = await ctx.newPage(); await p.setViewportSize({ width: 390, height: 780 }); watch(p, 'phone' + i); await p.goto(base + 'play.html?pid=t' + i + '&name=Guest' + (i + 1) + '#r=TEST'); ps.push(p); }
  for (const p of ps) { await p.fill('#jName', await p.evaluate(() => new URLSearchParams(location.search).get('name'))); await p.click('#jGo'); }
  await host.waitForFunction(n => document.querySelectorAll('.lobby-players .cam').length === n, phones, { timeout: 15000 });
  await host.screenshot({ path: path.join(__dirname, 'party-lobby.png') });
  await ps[0].screenshot({ path: path.join(__dirname, 'party-phone-wait.png') });
  await host.click('[data-set="size"] button[data-v="' + size + '"]');
  await host.click('[data-set="minutes"] button[data-v="60"]');
  await host.click('#begin');
  const seen = new Set(), shots = {};
  const act = async (p, i) => p.evaluate(() => {
    const q = s => document.querySelector(s), st = window.__phone.state(), kind = st.me && st.me.prompt ? st.me.prompt.kind : (st.pending ? 'sent' : 'idle');
    const click = el => { if (el) el.click(); return !!el; };
    if (window.__phone.running()) { const r = window.__phone.running(); if (r.debug && !window.__won) { window.__won = true; Promise.resolve(r.debug.win()).catch(() => {}); } return 'mission-running'; }
    window.__won = false;
    if (click(q('#open')) || click(q('[data-answer="seen"]'))) return kind;
    if (q('#play')) { q('#play').click(); return kind; }
    if (q('.choice') && q('#confirm')) { if (q('#confirm').disabled) { const c = document.querySelectorAll('.choice'); c[Math.floor(Math.random() * c.length)].click(); } else q('#confirm').click(); return kind; }
    const a = document.querySelectorAll('.act [data-answer], .act [data-answer-json]'); if (a.length) { a[Math.random() < 0.6 ? 0 : a.length - 1].click(); return kind; }
    return kind;
  });
  const t0 = Date.now(); let done = false, last = '';
  while (Date.now() - t0 < 240000 && !done) {
    for (let i = 0; i < ps.length; i++) { const k = await act(ps[i], i).catch(() => 'err'); if (!seen.has(k)) { seen.add(k); await ps[i].screenshot({ path: path.join(__dirname, 'party-phone-' + k + '.png') }).catch(() => {}); } }
    const meta = await host.textContent('#tvMeta');
    const key = meta.replace(/Day \d+ . /, '');
    if (!shots[key]) { shots[key] = true; await host.waitForTimeout(400); await host.screenshot({ path: path.join(__dirname, 'party-tv-' + key.replace(/[^a-z]+/gi, '-').toLowerCase() + '.png') }); }
    if (meta !== last) { last = meta; console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', meta); }
    done = /Director/.test(meta);
    await host.waitForTimeout(250);
  }
  await host.waitForTimeout(600);
  await host.screenshot({ path: path.join(__dirname, 'party-tv-end.png') });
  const result = await host.evaluate(() => { const S = window.__S; return S ? { over: S.over, side: S.result && S.result.side, reason: S.result && S.result.reason, fund: S.fund, days: S.settings.days, alive: S.alive.length, votes: S.votes.length, humansLeft: S.humans.length, problems: CASTLE.engine.check(S) } : null; });
  console.log('finished:', done, JSON.stringify(result));
  console.log('phone screens seen:', [...seen].join(', '));
  console.log('errors:', errs.length, errs.slice(0, 8));
  await b.close();
  process.exit(done && !errs.length && result && result.over && !result.problems.length ? 0 : 1);
})();
