/* A whole season through the real pages, the way a family plays it: one shared screen and several phones,
   each phone in its own isolated browser context, all talking through a message relay with encryption on.
   The relay here is a local broker started by this script, standing in for the public ones.

   Needs: npm i --no-save playwright aedes ws   and the site served on port 8123 (npm run serve).
   Run:   node test/party.test.js [phones] [fast] [contestants] */
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');

async function startRelay(port) {
  const aedes = require('aedes')(), ws = require('ws');
  const server = http.createServer(), wss = new ws.WebSocketServer({ server });
  wss.on('connection', socket => aedes.handle(ws.createWebSocketStream(socket)));
  await new Promise(res => server.listen(port, '127.0.0.1', res));
  return { aedes, close: () => new Promise(res => { wss.close(); server.close(() => aedes.close(res)); }) };
}

(async () => {
  const phones = +(process.argv[2] || 4), fast = +(process.argv[3] || 40), size = +(process.argv[4] || 10), base = 'http://localhost:8123/';
  const relay = await startRelay(8883);
  let relayed = 0; relay.aedes.on('publish', p => { if (p.topic.startsWith('castle/')) relayed++; });
  const b = await chromium.launch(), errs = [];
  const watch = (p, tag) => { p.on('pageerror', e => errs.push(tag + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errs.push(tag + ' console: ' + m.text()); }); };
  const hostCtx = await b.newContext({ viewport: { width: 1280, height: 720 } }), host = await hostCtx.newPage(); watch(host, 'host');
  await host.goto(base + 'screen.html?fast=' + fast + '&relays=' + encodeURIComponent('ws://localhost:8883'));
  await host.waitForFunction(() => window.__host && window.__host.net() && window.__host.net().kind === 'relay' && window.__host.net().up > 0, null, { timeout: 15000 });
  const link = await host.evaluate(() => window.__host.link());
  if (!/#r=[A-Z]{4}&s=[0-9a-f]{24}/.test(link)) throw new Error('unexpected join link ' + link);
  const ps = [];
  for (let i = 0; i < phones; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true }), p = await ctx.newPage(); watch(p, 'phone' + i);
    await p.goto(link); await p.fill('#jName', 'Guest' + (i + 1)); await p.click('#jGo'); ps.push(p);
  }
  await host.waitForFunction(n => document.querySelectorAll('.lobby-players .cam').length === n, phones, { timeout: 20000 });
  await host.screenshot({ path: path.join(__dirname, 'party-lobby.png') });
  await host.click('[data-set="size"] button[data-v="' + size + '"]');
  await host.click('[data-set="minutes"] button[data-v="60"]');
  await host.click('#begin');
  /* One phone is refreshed mid-game to prove a returning phone picks up where it was. */
  let refreshed = false;
  const seen = new Set(), shots = {};
  const act = p => p.evaluate(() => {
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
  while (Date.now() - t0 < 260000 && !done) {
    for (let i = 0; i < ps.length; i++) { const k = await act(ps[i]).catch(() => 'err'); if (!seen.has(k)) { seen.add(k); await ps[i].screenshot({ path: path.join(__dirname, 'party-phone-' + k + '.png') }).catch(() => {}); } }
    const meta = await host.textContent('#tvMeta'), key = meta.replace(/Day \d+ . /, '');
    if (!shots[key]) { shots[key] = true; await host.waitForTimeout(400); await host.screenshot({ path: path.join(__dirname, 'party-tv-' + key.replace(/[^a-z]+/gi, '-').toLowerCase() + '.png') }); }
    if (meta !== last) { last = meta; console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', meta); }
    if (!refreshed && /Day 2/.test(meta)) { refreshed = true; await ps[0].reload(); await ps[0].waitForFunction(() => window.__phone && window.__phone.state().me, null, { timeout: 20000 }).then(() => console.log('  a refreshed phone rejoined its seat'), () => errs.push('a refreshed phone did not get its seat back')); }
    done = /Director/.test(meta);
    await host.waitForTimeout(250);
  }
  await host.waitForTimeout(600);
  await host.screenshot({ path: path.join(__dirname, 'party-tv-end.png') });
  const result = await host.evaluate(() => { const S = window.__S; return S ? { over: S.over, side: S.result && S.result.side, reason: S.result && S.result.reason, fund: S.fund, days: S.settings.days, alive: S.alive.length, votes: S.votes.length, problems: CASTLE.engine.check(S) } : null; });
  console.log('finished:', done, JSON.stringify(result));
  console.log('phone screens seen:', [...seen].join(', '), '| encrypted messages relayed:', relayed);
  console.log('errors:', errs.length, errs.slice(0, 8));
  await b.close(); await relay.close();
  process.exit(done && !errs.length && result && result.over && !result.problems.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(1); });
