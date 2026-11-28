/* A whole season through the real pages, the way a family plays it: one shared screen and several phones,
   each phone in its own isolated browser context, all talking through a message relay with encryption on.
   The relay here is a local broker started by this script, standing in for the public ones.
   Every phone plays every screen: the sealed letter, missions, the Round Table, ballots, all four stages of the
   Midnight ritual, and letters to house guests and to each other.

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

/* One step of play on a phone. Runs inside the page. Returns the name of the screen it found. */
const act = p => p.evaluate(() => {
  const q = s => document.querySelector(s), qa = s => Array.from(document.querySelectorAll(s)), ph = window.__phone, st = ph.state(), me = st.me, pr = me && me.prompt;
  const kind = pr ? pr.kind + (pr.kind === 'night' ? pr.stage : '') : (st.pending ? 'sent' : st.joined ? (st.pub && st.pub.started ? 'idle' : 'wait') : 'join');
  const A = window.__auto = window.__auto || {}, once = (k, fn) => { if (A[k]) return false; A[k] = 1; fn(); return true; };
  const click = el => { if (el) el.click(); return !!el; };
  const rand = list => list[Math.floor(Math.random() * list.length)];
  if (ph.running()) { const r = ph.running(); if (r.debug && !window.__won) { window.__won = true; Promise.resolve(r.debug.win()).catch(() => {}); } return 'mission-running'; }
  window.__won = false;
  if (!pr) {
    /* Between tasks: write a letter to a house guest, and one to another player. */
    if (kind === 'idle' && me && me.seat && me.alive && st.pub.alive.length > 2) {
      const others = st.pub.alive.filter(id => id !== me.seat), person = others.find(id => st.pub.players.some(x => x.seat === id)), guest = others.find(id => !st.pub.players.some(x => x.seat === id));
      if (guest && once('guest' + st.pub.day, () => ph.post(guest, '', { kind: 'ask_suspect', x: null }))) return 'letters';
      if (person && once('person' + st.pub.day, () => ph.post(person, 'Day ' + st.pub.day + ': are you with me?', null))) return 'letters';
    }
    return kind;
  }
  if (st.place !== 'chamber') { ph.go('chamber'); return kind; }
  if (pr.kind === 'role') {
    const seen = q('[data-answer="seen"]');
    if (seen && !seen.disabled) { seen.click(); return kind; }
    const h = q('#hold'); if (h) { h.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); setTimeout(() => document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })), 150); }
    return kind;
  }
  if (pr.kind === 'night') {
    const k = pr.key;
    if (pr.stage === 1) once(k + 'm', () => { const t = qa('[data-mark]'); click(rand(t)); const t2 = qa('[data-mark]'); click(rand(t2)); });
    if (pr.stage === 2) click(q('#openLetter'));
    if (pr.stage === 3) {
      if (!A[k + 'w']) { A[k + 'w'] = 1; const d = q('#draft'); if (d) { d.value = 'A line in the dark, night ' + st.pub.day + '.'; d.dispatchEvent(new Event('input', { bubbles: true })); click(q('#send')); } }
      else if (!A[k + 'c']) { A[k + 'c'] = 1; const chip = q('.chip[data-needs="0"]'); if (chip) chip.click(); }
      else if (!A[k + 'n']) { A[k + 'n'] = 1; click(q('#namesOpen')); }
      else if (q('#namesDone')) { once(k + 'x', () => click(rand(qa('[data-mark]')))); click(q('#namesDone')); }
    }
    if (pr.stage === 4) { if (q('#setSeal')) { if (q('#setSeal').disabled) click(rand(qa('[data-yn]'))); else click(q('#setSeal')); } }
    return kind;
  }
  if (q('#play')) { q('#play').click(); return kind; }
  if (q('.choice') && q('#confirm')) { if (q('#confirm').disabled) click(rand(qa('.choice'))); else q('#confirm').click(); return kind; }
  const a = qa('.act [data-answer], .act [data-answer-json]'); if (a.length) { a[Math.random() < 0.6 ? 0 : a.length - 1].click(); return kind; }
  return kind;
});

async function party(opts) {
  const phones = opts.phones, fast = opts.fast, size = opts.size, base = 'http://localhost:8123/', dir = opts.shots === false ? null : __dirname;
  const relay = await startRelay(8883);
  let relayed = 0; relay.aedes.on('publish', p => { if (p.topic.startsWith('castle/')) { relayed++; if (opts.onRelay) opts.onRelay(p); } });
  const b = await chromium.launch(), errs = [];
  const watch = (p, tag) => { p.on('pageerror', e => errs.push(tag + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_|net::/.test(m.text())) errs.push(tag + ' console: ' + m.text()); }); };
  const hostCtx = await b.newContext({ viewport: { width: 1600, height: 900 } }), host = await hostCtx.newPage(); watch(host, 'host');
  await host.goto(base + 'screen.html?fast=' + fast + '&relays=' + encodeURIComponent('ws://localhost:8883'));
  await host.waitForFunction(() => window.__host && window.__host.net() && window.__host.net().kind === 'relay' && window.__host.net().up > 0, null, { timeout: 15000 });
  const link = await host.evaluate(() => window.__host.link());
  if (!/#r=[A-Z]{4}&s=[0-9a-f]{24}/.test(link)) throw new Error('unexpected join link ' + link);
  const ps = [];
  for (let i = 0; i < phones; i++) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, deviceScaleFactor: 2 }), p = await ctx.newPage(); watch(p, 'phone' + i);
    if (opts.onPhone) await opts.onPhone(p, i);
    await p.goto(link.replace('play.html?', 'play.html?pid=p' + (i + 1) + '&'));
    if (i === 0 && dir) { await p.waitForTimeout(700); await p.screenshot({ path: path.join(dir, 'party-phone-join.png') }); }
    await p.fill('#jName', ['Aoife', 'Declan', 'Niamh', 'Cormac', 'Saoirse', 'Fergus', 'Maeve', 'Ronan'][i] || 'Guest' + (i + 1)); await p.click('#jGo'); ps.push(p);
  }
  await host.waitForFunction(n => document.querySelectorAll('.lobby-players .cam').length === n, phones, { timeout: 20000 });
  if (dir) { await host.waitForTimeout(1200); await host.screenshot({ path: path.join(dir, 'party-lobby.png') }); await ps[0].screenshot({ path: path.join(dir, 'party-phone-wait.png') }); }
  await host.click('[data-set="size"] button[data-v="' + size + '"]');
  await host.click('[data-set="minutes"] button[data-v="60"]');
  if (opts.beforeBegin) await opts.beforeBegin(host, ps, link);
  await host.click('#begin');
  /* One phone is refreshed mid-game to prove a returning phone picks up where it was. */
  let refreshed = false;
  const seen = new Set(), shots = {};
  const t0 = Date.now(); let done = false, last = '';
  while (Date.now() - t0 < (opts.limit || 420000) && !done) {
    if (opts.gate) await opts.gate(host, ps);
    for (let i = 0; i < ps.length; i++) {
      const k = await act(ps[i]).catch(() => 'err');
      if (!seen.has(k)) { seen.add(k); if (dir) { await ps[i].waitForTimeout(350); await ps[i].screenshot({ path: path.join(dir, 'party-phone-' + k + '.png') }).catch(() => {}); } }
    }
    const meta = await host.textContent('#tvMeta'), key = meta.replace(/Day \d+ . /, '');
    if (opts.onTick) await opts.onTick(host, ps, meta);
    if (dir && !shots[key]) { shots[key] = true; await host.waitForTimeout(500); await host.screenshot({ path: path.join(dir, 'party-tv-' + key.replace(/[^a-z]+/gi, '-').toLowerCase() + '.png') }); }
    if (meta !== last) { last = meta; if (!opts.quiet) console.log(((Date.now() - t0) / 1000).toFixed(0) + 's', meta); }
    if (!refreshed && /Day 2/.test(meta)) { refreshed = true; await ps[0].reload(); await ps[0].waitForFunction(() => window.__phone && window.__phone.state().me, null, { timeout: 20000 }).then(() => { if (!opts.quiet) console.log('  a refreshed phone rejoined its seat'); }, () => errs.push('a refreshed phone did not get its seat back')); }
    done = /Director/.test(meta) || !!(opts.until && opts.until.test(meta));
    await host.waitForTimeout(200);
  }
  await host.waitForTimeout(600);
  if (dir) { await host.screenshot({ path: path.join(dir, 'party-tv-end.png') }); }
  if (opts.afterEnd) await opts.afterEnd(host, ps, errs);
  const result = await host.evaluate(() => {
    const S = window.__S; if (!S) return null;
    const count = t => S.log.filter(e => e.type === t).length;
    return { over: S.over, side: S.result && S.result.side, reason: S.result && S.result.reason, fund: S.fund, days: S.settings.days, alive: S.alive.length, votes: S.votes.length, nights: S.nights.length,
      letters: count('letter'), council: count('council'), files: count('file'), confessions: count('confess'), predictions: count('prediction'), problems: CASTLE.engine.check(S) };
  });
  await b.close(); await relay.close();
  return { done, result, seen: [...seen], relayed, errs };
}

if (require.main === module) {
  (async () => {
    const r = await party({ phones: +(process.argv[2] || 4), fast: +(process.argv[3] || 40), size: +(process.argv[4] || 10) });
    console.log('finished:', r.done, JSON.stringify(r.result));
    console.log('phone screens seen:', r.seen.join(', '), '| encrypted messages relayed:', r.relayed);
    console.log('errors:', r.errs.length, r.errs.slice(0, 8));
    const need = ['role', 'night1', 'night2', 'night3', 'night4', 'ballot'].filter(k => !r.seen.includes(k));
    if (need.length) console.log('screens never reached:', need.join(', '));
    const ok = r.done && !r.errs.length && r.result && r.result.over && !r.result.problems.length && !need.length && r.result.letters > 0 && r.result.files + r.result.council > 0;
    process.exit(ok ? 0 : 1);
  })().catch(e => { console.error(e); process.exit(1); });
}
module.exports = { party, act };
