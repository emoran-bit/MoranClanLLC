/* One complete day, in real browsers: a television page and one phone page per player, each in its own browser
   profile (its own sign-in), talking to the real local stack.  node test/day.test.js [players] [speed] [--video] [--full]
   It checks, as it goes, that a phone is only "seated" when the server says so, that the character chosen on each phone
   is the one standing on the television, that a reload keeps the same person, that a pause freezes every device, and
   that the television page is never sent anything private. Screenshots (and a recording with --video) go to OUT. */
'use strict';
const { chromium } = require('/opt/node-tools/node_modules/playwright');
const fs = require('fs'), path = require('path');
const SITE = process.env.HOUSE_SITE || 'http://127.0.0.1:8140', N = +process.argv[2] || 5, SPEED = +process.argv[3] || 30, VIDEO = process.argv.includes('--video'), FULL = process.argv.includes('--full');
const OUT = process.env.HOUSE_OUT || path.join(__dirname, 'day-out'); fs.mkdirSync(OUT, { recursive: true });
const NAMES = ['Aoife', 'Declan', 'Niamh', 'Cormac', 'Saoirse', 'Fionn', 'Orla', 'Ronan', 'Maeve', 'Eamon'], PRESETS = ['p04', 'p07', 'p02', 'p10', 'p13', 'p01', 'p16', 'p05', 'p09', 'p11'];
const results = []; let failed = 0;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok }); console.log(ok ? 'ok   ' : 'FAIL ', name, ok ? '' : detail || ''); if (!ok) failed++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shots = {};
async function shot(page, name, once) { if (once && shots[name]) return; shots[name] = 1; try { await page.screenshot({ path: path.join(OUT, name + '.png') }); } catch (e) {} }

(async () => {
  const browser = await chromium.launch(), errors = [];
  const tvCtx = await browser.newContext(Object.assign({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 }, VIDEO ? { recordVideo: { dir: OUT, size: { width: 1280, height: 720 } } } : {}));
  const tv = await tvCtx.newPage(); tv.on('pageerror', e => errors.push('tv: ' + e.message)); tv.on('console', m => { if (m.type() === 'error' && !/favicon|fonts\.g|Failed to load resource/.test(m.text())) errors.push('tv console: ' + m.text().slice(0, 200)); });
  const tvSeen = []; tv.on('response', async r => { if (/mc_view/.test(r.url())) { try { tvSeen.push(await r.text()); } catch (e) {} } });
  await tv.goto(SITE + '/screen?speed=' + SPEED + '&seed=4242');
  await tv.waitForFunction(() => window.__screen && /^[A-Z]{4}$/.test(window.__screen.code()) && window.__screen.view() && window.__screen.view().pub, null, { timeout: 20000 });
  const code = await tv.evaluate(() => window.__screen.code());
  await sleep(600); await shot(tv, '01-tv-lobby-empty');

  /* ---- phones: choose a character; "seated" only when the server has said so ---- */
  const phones = [];
  for (let i = 0; i < N; i++) {
    const ctx = await browser.newContext(Object.assign({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 1, hasTouch: true }, VIDEO && i === 0 ? { recordVideo: { dir: OUT, size: { width: 390, height: 780 } } } : {}));
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(NAMES[i] + ': ' + e.message));
    await page.goto(SITE + '/play#r=' + code);
    await page.waitForSelector('.studio input[name=name]', { timeout: 20000 });
    if (i === 0) { await shot(page, '02-phone-name'); check('before joining, the phone does not claim a seat', !(await page.evaluate(() => window.__phone.state().joined))); }
    await page.fill('.studio input[name=name]', NAMES[i]); await page.click('[data-act=name-ok]');
    if (i === 0) { await sleep(300); await shot(page, '03-phone-three-routes'); await page.click('[data-act=route-photo]'); await sleep(300); await shot(page, '04-phone-photo-blocked'); }
    if (i === 1) { /* the second player builds a character of their own */
      await page.click('[data-act=route-custom]'); await sleep(250);
      for (const [tab, opt] of [['face', 'skin:s6'], ['hair', 'hair:wavy'], ['details', 'glasses:round'], ['wardrobe', 'outfit:dressGreen']]) { await page.click('[data-tab=' + tab + ']'); await page.click('[data-opt="' + opt + '"]'); }
      await sleep(250); await shot(page, '05-phone-create'); await page.click('[data-act=editor-ok]');
    } else {
      await page.click('[data-act=route-preset]'); await sleep(250); if (i === 0) await shot(page, '06-phone-choose');
      await page.click('[data-preset=' + PRESETS[i] + ']'); await sleep(200); await page.click('[data-act=preset-ok]'); await sleep(200);
      if (i === 0) await shot(page, '07-phone-wardrobe'); await page.click('[data-act=editor-ok]');
    }
    await sleep(300); if (i === 0) await shot(page, '08-phone-review');
    check(NAMES[i] + ' is not seated until they approve', !(await page.evaluate(() => window.__phone.state().joined)));
    await page.click('[data-act=approve]');
    await page.waitForFunction(() => window.__phone.state().joined && !!window.__phone.state().pid, null, { timeout: 15000 });
    await page.waitForSelector('.seated-ok', { timeout: 10000 });
    phones.push({ page, ctx, name: NAMES[i] });
    if (i === 0) { await sleep(400); await shot(page, '09-phone-seated'); }
  }
  /* the same person on the phone and on the television */
  await tv.waitForFunction(n => document.querySelectorAll('.lobby-players .who').length === n, N, { timeout: 15000 });
  await sleep(900); await shot(tv, '10-tv-lobby-people-only');
  const keysOn = async page => page.evaluate(() => Array.from(document.querySelectorAll('.lobby-players .who')).map(el => ({ name: el.querySelector('b').textContent, key: el.querySelector('.fig').dataset.look, char: el.querySelector('.fig').dataset.char })));
  const tvKeys = await keysOn(tv);
  for (const ph of phones) {
    const mine = await ph.page.evaluate(() => { const f = document.querySelector('.pstand .fig'); return { key: f && f.dataset.look, char: f && f.dataset.char, name: window.__phone.state().name }; });
    const onTv = tvKeys.find(k => k.name === ph.name); ph.key = mine.key;
    check(ph.name + ': the character on the phone is the character on the television', !!onTv && !!mine.key && onTv.key === mine.key && onTv.char === mine.char, JSON.stringify([mine, onTv]));
  }
  check('two different players have two different characters', phones[0].key !== phones[1].key);
  const counts = await tv.evaluate(() => window.__screen.view().pub.counts);
  check('the table is exactly the people who joined', counts.humans === N && counts.ai === 0 && counts.total === N, JSON.stringify(counts));
  /* a phone reloads in the lobby and is still the same person in the same seat */
  await phones[1].page.reload(); await phones[1].page.waitForSelector('.seated-ok', { timeout: 15000 });
  check('after a reload the phone is still seated as the same character', (await phones[1].page.evaluate(() => document.querySelector('.pstand .fig').dataset.look)) === phones[1].key);
  /* mixed mode, chosen openly, then back */
  await tv.click('[data-set=mode] [data-v=mixed]'); await tv.waitForFunction(() => window.__screen.view().pub.counts.ai === 2, null, { timeout: 10000 }); await sleep(500); await shot(tv, '11-tv-lobby-mixed-two-computer');
  check('mixed mode shows separate counts', (await tv.evaluate(() => document.querySelector('.counts').textContent)).includes('2 computer-played'));
  await tv.click('[data-set=mode] [data-v=people]'); await tv.waitForFunction(() => window.__screen.view().pub.counts.ai === 0, null, { timeout: 10000 });

  /* ---- the season ---- */
  await tv.click('#begin', { force: true });
  await tv.waitForFunction(() => window.__screen.view().pub.started, null, { timeout: 20000 });
  const seen = {}, roles = {}; let pausedMission = false, pausedNight = false, loops = 0, done = false, reloaded = false, tableChecked = false, moved = 0;
  const state = async ph => ph.page.evaluate(() => { const s = window.__phone.state(); return { seat: s.seat, role: s.role, kind: s.prompt && s.prompt.kind, stage: s.prompt && s.prompt.stage, key: s.prompt && s.prompt.key, cands: s.prompt && s.prompt.candidates, paused: s.paused, now: window.__phone.now() }; });
  const pauseCheck = async label => {
    await tv.evaluate(() => document.querySelector('#tvPause').click()); await Promise.all(phones.map(p => p.page.waitForFunction(() => window.__phone.state().paused, null, { timeout: 15000 }))); await sleep(300);
    const a = await Promise.all(phones.map(state)), t1 = await tv.evaluate(() => window.__screen.now()); await sleep(1200);
    const b = await Promise.all(phones.map(state)), t2 = await tv.evaluate(() => window.__screen.now());
    check('pause during ' + label + ': every phone shows the pause', b.every(x => x.paused));
    check('pause during ' + label + ': no clock moves on any device', Math.abs(t2 - t1) < 0.001 && a.every((x, i) => Math.abs(x.now - b[i].now) < 0.001) && b.every(x => Math.abs(x.now - t2) < 0.05), t1 + ' ' + t2 + ' ' + b.map(x => x.now).join(','));
    await shot(tv, '30-tv-paused-' + label); await shot(phones[0].page, '31-phone-paused-' + label);
    const same = await Promise.all(phones.map(p => p.page.evaluate(() => document.querySelector('.sheet') ? document.querySelector('.sheet').innerText.replace(/\s+/g, ' ').slice(0, 200) : '')));
    check('pause during ' + label + ': every phone shows the same neutral screen', new Set(same).size === 1, same.join(' | '));
    if (label === 'night') { /* reconnect while paused, then mark ready */
      await phones[2].page.reload(); await phones[2].page.waitForFunction(() => window.__phone.state().paused, null, { timeout: 15000 });
      const c = await state(phones[2]); check('a phone that reconnects during the pause joins the same stopped clock', Math.abs(c.now - t2) < 0.05, c.now + ' vs ' + t2);
    }
    for (const ph of phones) { const rb = await ph.page.$('#ready'); if (rb) { await rb.click(); break; } } await sleep(900);
    check('pause during ' + label + ': the ready check shows on the television', (await tv.evaluate(() => document.querySelectorAll('.tv-pause .ready .on').length)) >= 1);
    await tv.evaluate(() => document.querySelector('#tvPause').click()); await sleep(900);
    const t3 = await tv.evaluate(() => window.__screen.now()); check('after ' + label + ' pause the clock resumes from where it stopped', t3 >= t2 && t3 < t2 + 6 * SPEED, t2 + ' -> ' + t3);
  };
  while (!done && loops++ < 4000) {
    const phase = await tv.evaluate(() => window.__screen.view().pub.phase), sc = await tv.evaluate(() => (window.__screen.scene() || {}).kind), over = await tv.evaluate(() => window.__screen.view().pub.over);
    const tag = (phase || '').replace(/[^a-z0-9]+/gi, '-').toLowerCase();
    if (phase && !seen[phase]) { seen[phase] = 1; console.log('phase', phase); await sleep(350); await shot(tv, '20-tv-' + tag, true); }
    if (sc === 'table' && !tableChecked) {
      tableChecked = true; await sleep(500); await shot(tv, '21-tv-round-table-seated');
      const seats = await tv.evaluate(() => Array.from(document.querySelectorAll('.rt-seat .who')).map(el => ({ name: el.querySelector('b').textContent, key: el.querySelector('.fig').dataset.look, view: el.querySelector('.fig').className })));
      check('everyone at the Round Table is seated as the same character they chose', phones.every(ph => { const s = seats.find(x => x.name === ph.name); return !s || s.key === ph.key; }) && seats.some(s => /fig-seated\b/.test(s.view)) && seats.some(s => /fig-seatedBack/.test(s.view)), JSON.stringify(seats.map(s => [s.name, s.view])));
    }
    for (const ph of phones) {
      const st = await state(ph); if (st.seat) { roles[ph.name] = st.role; ph.seat = st.seat; }
      if (!st.kind || st.paused) continue;
      const pg = ph.page, first = !seen['p-' + st.kind + (st.stage || '')];
      if (first) { seen['p-' + st.kind + (st.stage || '')] = 1; await sleep(250); await shot(pg, '40-phone-' + st.kind + (st.stage || '')); }
      try {
        if (st.kind === 'role') { await pg.evaluate(k => window.__phone.answer(k, 'seen'), st.key); }
        else if (st.kind === 'shared') {
          if (!pausedMission && (await tv.evaluate(() => { const m = window.__screen.view().pub.m; return m && !m.practice; }))) { pausedMission = true; await sleep(600); await shot(tv, '22-tv-mission-live'); await shot(pg, '41-phone-mission-controller'); await pauseCheck('mission'); }
          const d = moved < 1 ? 'n' : ['n', 'e', 's', 'w'][Math.floor(Math.random() * 4)], b = await pg.$('[data-d="' + d + '"]');
          if (b) { const before = await tv.evaluate(s => { const m = window.__screen.view().pub.m; if (!m) return null; const i = m.s.ids.indexOf(s); return i < 0 ? null : m.s.P[i].slice(0, 2).join(','); }, ph.seat); await b.click().catch(() => {}); await sleep(120);
            if (moved < 3 && before) { await sleep(700); const after = await tv.evaluate(s => { const m = window.__screen.view().pub.m; if (!m) return null; const i = m.s.ids.indexOf(s); return i < 0 ? null : m.s.P[i].slice(0, 2).join(','); }, ph.seat); if (after && after !== before) { moved++; if (moved === 1) { await shot(tv, '23-tv-mission-after-a-phone-move'); } } } }
          const tk = await pg.$('[data-take]'); if (tk) await tk.click().catch(() => {});
        }
        else if (st.kind === 'rt') { if (Math.random() < 0.15) await pg.evaluate(([k, v]) => window.__phone.answer(k, v), [st.key, st.cands[0]]); }
        else if (st.kind === 'ballot') { /* the test players agree on a Faithful on day one, so that the night is reached */ const safe = phones.filter(x => x.seat && roles[x.name] === 'F' && st.cands.includes(x.seat)).map(x => x.seat), day1 = /Day 1/.test(phase || ''), pick = day1 && safe.length ? (safe[0] === ph.seat ? safe[1] || st.cands[0] : safe[0]) : st.cands[Math.floor(Math.random() * st.cands.length)]; await pg.evaluate(([k, v]) => window.__phone.answer(k, v), [st.key, pick]); }
        else if (st.kind === 'fire') { await pg.evaluate(k => window.__phone.answer(k, Math.random() < 0.5 ? 'end' : 'banish'), st.key); }
        else if (st.kind === 'night') {
          if (st.stage === 3 && !pausedNight) { pausedNight = true; await pauseCheck('night'); }
          if (!ph['n' + st.key]) { ph['n' + st.key] = 1; if (st.stage === 1 || st.stage === 3) await pg.evaluate(([k, v]) => { window.__phone.answerKeep(k, { a: [v], b: [] }); if (window.__phone.state().prompt.stage === 3) window.__phone.post('room', 'A private line ' + Math.random().toString(36).slice(2, 8)); }, [st.key, st.cands[Math.floor(Math.random() * st.cands.length)]]); else if (st.stage === 2) await pg.evaluate(k => window.__phone.answerKeep(k, { opened: true }), st.key); else await pg.evaluate(k => window.__phone.answerKeep(k, 'yes'), st.key); }
        }
      } catch (e) { errors.push(ph.name + ' act: ' + e.message.slice(0, 120)); }
    }
    /* a phone reloads in the middle of the season and comes back as the same player */
    if (!reloaded && /Round Table/.test(phase || '')) { reloaded = true; const before = await state(phones[3 % N]); await phones[3 % N].page.reload(); await phones[3 % N].page.waitForFunction(() => !!window.__phone.state().seat, null, { timeout: 15000 }); const after = await state(phones[3 % N]); check('a phone that reloads mid-season is the same player with the same role', before.seat === after.seat && before.role === after.role); }
    done = over && sc === 'cut'; if (!FULL && Object.keys(seen).some(k => /^Finale/.test(k)) && pausedNight) done = true;
    await sleep(120);
  }
  await sleep(600); await shot(tv, '50-tv-last');
  check('the day ran from roles to the morning after', ['Arrival', 'Day 1 · Breakfast', 'Day 1 · Mission', 'Day 1 · The Round Table', 'Day 1 · The votes', 'Day 1 · Midnight'].every(k => seen[k]) && Object.keys(seen).some(k => /^Finale|^Day 2/.test(k)), Object.keys(seen).join(' | '));
  check('a phone moved its own character on the television', moved >= 1, String(moved));
  check('both pauses were exercised', pausedMission && pausedNight);
  /* everything the television page was ever sent, searched */
  const all = tvSeen.join('\n');
  check('the television page was sent no private view, role letter, thread or prompt', !/"me":"|"me":\{|"fellows"|"threads"|"prompt"|A private line/.test(all), (all.match(/"me":"|"fellows"|"threads"|"prompt"|A private line/) || [''])[0]);
  const living = Object.keys(roles);
  check('roles were dealt: at least one Traitor, and they are not all Traitors', living.some(n => roles[n] === 'T') && living.some(n => roles[n] === 'F'), JSON.stringify(roles));
  const store = await tv.evaluate(() => JSON.stringify(Object.assign({}, localStorage)) + JSON.stringify(Object.assign({}, sessionStorage)));
  check('nothing about roles or letters is kept in the television browser storage', !/"role"|threads|fellows|Traitor/i.test(store));
  check('no page raised an error', errors.length === 0, errors.slice(0, 5).join(' || '));
  fs.writeFileSync(path.join(OUT, 'result.json'), JSON.stringify({ players: N, speed: SPEED, code, phases: Object.keys(seen), roles, checks: results, failed, errors }, null, 1));
  for (const ph of phones) await ph.ctx.close(); await tvCtx.close(); await browser.close();
  console.log(JSON.stringify({ checks: results.length, failed, loops, errors: errors.length }));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
