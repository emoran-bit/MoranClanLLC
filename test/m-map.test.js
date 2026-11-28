/* The Map: end-to-end checks in the standalone harness. Run: node test/m-map.test.js */
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');

const BASE = 'file://' + path.join(__dirname, 'mission.html');
const url = q => BASE + '?' + new URLSearchParams(Object.assign({ m: 'map', seed: 7, d: 1, seconds: 240, ts: 1, stage: 0 }, q));
const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
const shot = name => path.join(__dirname, 'm-map-' + name + '.png');
const KING = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const STEPS = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/* ---- the two distance rules, checked in plain Node against cases worked by hand ---- */
(function unit() {
  ['../public/js/core/ns.js', '../public/js/missions/kit.js', '../public/js/missions/map.js'].forEach(f => require(path.join(__dirname, f)));
  const def = globalThis.CASTLE.missions.get('map'), M = def.metrics;
  assert.strictEqual(def.id, 'map'); assert.strictEqual(def.title, 'The Map'); assert.strictEqual(def.shield, false); assert.strictEqual(def.location, 'grounds');
  /* [dig, cache, king's moves, steps along rows and columns] */
  [[[0, 0], [0, 0], 0, 0], [[0, 0], [3, 1], 3, 4], [[2, 5], [2, 1], 4, 4], [[4, 4], [1, 6], 3, 5], [[7, 2], [5, 3], 2, 3], [[0, 6], [8, 0], 8, 14], [[5, 5], [6, 6], 1, 2], [[9, 3], [2, 3], 7, 7], [[11, 8], [0, 0], 11, 19], [[3, 2], [4, 2], 1, 1]]
    .forEach(([a, b, k, s]) => { assert.strictEqual(M.king(a, b), k, 'king ' + a + ' to ' + b); assert.strictEqual(M.king(b, a), k); assert.strictEqual(M.steps(a, b), s, 'steps ' + a + ' to ' + b); assert.strictEqual(M.steps(b, a), s); });
  console.log('ok   distance rules match the hand-worked cases');
})();

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  let passed = 0;
  async function open(q, viewport, touch) {
    const context = await browser.newContext({ viewport, hasTouch: !!touch, isMobile: !!touch });
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(String(e && e.message)));
    await page.goto(url(q));
    await page.waitForFunction(() => window.__mission && window.__mission.debug);
    await page.evaluate(() => document.fonts.ready);
    return page;
  }
  const state = page => page.evaluate(() => window.__mission.debug.state());
  const waitDig = page => page.waitForFunction(() => { const s = window.__mission.debug.state(); return s.phase === 'dig' || s.over; }, null, { timeout: 30000 });
  const result = async page => { await page.waitForFunction(() => window.__result, null, { timeout: 30000 }); return page.evaluate(() => ({ r: window.__result, n: window.__finishCount, max: window.__ctx.maxFund, team: window.__ctx.team.map(m => m.id) })); };
  function checkResult(o, want) {
    const r = o.r;
    assert.strictEqual(o.n, 1, 'finish called exactly once');
    ['success', 'score', 'fund', 'shield', 'contributions', 'summary', 'detail'].forEach(k => assert.ok(k in r, 'result has ' + k));
    assert.strictEqual(typeof r.success, 'boolean'); assert.strictEqual(r.shield, null);
    assert.ok(r.score >= 0 && r.score <= 1, 'score in 0..1');
    assert.ok(r.fund >= 0 && r.fund <= o.max && r.fund % 100 === 0, 'fund between 0 and maxFund');
    assert.deepStrictEqual(r.contributions.map(c => c.id), o.team, 'one contribution per team member');
    r.contributions.forEach(c => { assert.ok(c.value >= 0 && c.value <= 1); assert.ok(typeof c.note === 'string' && c.note.length); });
    assert.ok(r.summary.length > 10);
    if (want) Object.keys(want).forEach(k => assert.deepStrictEqual(r[k], want[k], 'result.' + k));
  }
  async function checkLayout(page, vp, scrolls) {
    const m = await page.evaluate(() => {
      const box = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
      const v = document.querySelector('.mp-view');
      const small = [...document.querySelectorAll('.mp-root *')].filter(e => e.children.length === 0 && e.textContent.trim() && !e.closest('svg') && e.tagName !== 'STYLE' && !e.classList.contains('mp-sr') && parseFloat(getComputedStyle(e).fontSize) < 15).map(e => e.className + ':' + getComputedStyle(e).fontSize);
      const svgSmall = [...document.querySelectorAll('.mp-root svg text')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 15).map(e => e.textContent);
      return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, plot: box(document.querySelector('.mp-plot')), view: box(v), vsw: v.scrollWidth, vcw: v.clientWidth, vsh: v.scrollHeight, vch: v.clientHeight, root: box(document.querySelector('.mp-root')), stage: box(document.querySelector('.m-stage')), note: box(document.querySelector('.m-note')), small, svgSmall };
    });
    assert.ok(m.sw <= m.iw && m.sh <= m.ih, 'page does not scroll');
    assert.ok(m.plot.w >= 34 && m.plot.h >= 34, 'plots at least 34 px, got ' + m.plot.w);
    assert.ok(m.view.x >= 0 && m.view.r <= vp.width + 0.5 && m.view.y >= m.stage.y - 1 && m.view.b <= m.stage.b + 1, 'map sits inside the stage');
    assert.ok(m.note.b <= vp.height + 0.5, 'note line is on screen');
    if (scrolls) assert.ok(m.vsw > m.vcw, 'the map scrolls sideways inside itself'); else assert.ok(m.vsw <= m.vcw + 1, 'the whole map is visible without scrolling: ' + m.vsw + ' in ' + m.vcw);
    assert.ok(m.vsh <= m.vch + 1, 'the map never needs to scroll up and down');
    assert.deepStrictEqual(m.small, [], 'no text under 15 px'); assert.deepStrictEqual(m.svgSmall, []);
    return m;
  }
  /* what a careful player does: keep every plot the readings allow, dig the one that splits them best */
  function nextDig(s, readings, dist) {
    const blocked = new Set(); s.landmarks.forEach(L => { for (let c = L.c; c < L.c + L.w; c++) for (let r = L.r; r < L.r + L.h; r++) blocked.add(c + ',' + r); });
    (s.spentPlots || []).forEach(p => blocked.add(p.join()));
    const all = []; for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) if (!blocked.has(c + ',' + r)) all.push([c, r]);
    const dug = new Set(readings.map(m => m.c + ',' + m.r));
    const cands = all.filter(p => !dug.has(p.join()) && readings.every(m => dist([m.c, m.r], p) === m.d));
    assert.ok(cands.length > 0, 'the readings always leave somewhere to dig');
    if (cands.length <= 2) return { plot: cands[0], cands };
    let best = null, score = Infinity;
    all.filter(p => !dug.has(p.join())).forEach(p => { const b = {}; let worst = 0; cands.forEach(q => { const k = dist(p, q); b[k] = (b[k] || 0) + 1; if (b[k] > worst) worst = b[k]; }); const sc = worst - (cands.some(q => q[0] === p[0] && q[1] === p[1]) ? 0.5 : 0); if (sc < score) { score = sc; best = p; } });
    return { plot: best, cands };
  }
  const readMarks = page => page.$$eval('.mp-mark', els => els.map(e => ({ c: +e.dataset.c, r: +e.dataset.r, d: +e.dataset.d, shown: +e.querySelector('text').textContent })));
  async function test(name, fn) { try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); process.exitCode = 1; } }

  await test('win by reasoning from the readings, real mouse clicks, 1280x800 (steps rule)', async () => {
    const page = await open({ ts: 4 }, DESK);
    await checkLayout(page, DESK);
    let s = await state(page);
    assert.deepStrictEqual([s.cols, s.rows, s.caches, s.digsPerCache, s.metric], [10, 8, 3, 5, 'steps']);
    assert.ok(/steps/.test(await page.textContent('.m-obj')) && /rows and columns/.test(await page.textContent('.m-obj')), 'the objective states the rule');
    assert.ok(/reads 3/.test(await page.textContent('.mp-help')), 'worked example for the steps rule');
    /* a landmark cannot be dug and costs nothing */
    const L = s.landmarks[0];
    await page.click('.mp-plot[data-c="' + L.c + '"][data-r="' + L.r + '"]');
    assert.strictEqual((await state(page)).digsLeft, 5);
    assert.ok(/stands there/.test(await page.textContent('.m-note')));
    const spent = [];
    for (let cache = 0; cache < 3; cache++) {
      await waitDig(page);
      s = await state(page); s.spentPlots = spent;
      assert.strictEqual(s.cacheIndex, cache); assert.strictEqual(s.marks.length, 0, 'old dig marks are cleared for a new cache'); assert.strictEqual(s.digsLeft, 5);
      assert.ok(!s.landmarks.some(l => s.cache[0] >= l.c && s.cache[0] < l.c + l.w && s.cache[1] >= l.r && s.cache[1] < l.r + l.h), 'no cache under a landmark');
      const truth = s.cache;
      for (let n = 0; n < 5; n++) {
        const marks = await readMarks(page);
        marks.forEach(m => { assert.strictEqual(m.d, m.shown); assert.strictEqual(m.d, STEPS([m.c, m.r], truth), 'the numeral is the true distance'); });
        const { plot } = nextDig(s, marks, STEPS);
        const box = await page.locator('.mp-plot[data-c="' + plot[0] + '"][data-r="' + plot[1] + '"]').boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        const now = await state(page);
        assert.strictEqual(now.digsLeft, 4 - n, 'every dig costs exactly one');
        if (now.found > cache) break;
        /* digging the same plot again is refused and free */
        await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
        assert.strictEqual((await state(page)).digsLeft, now.digsLeft);
        if (cache === 0 && n === 1) { await page.evaluate(() => { window.__paused = true; }); await page.waitForTimeout(350); await page.screenshot({ path: shot('1280-mid') }); await page.evaluate(() => { window.__paused = false; }); }
      }
      assert.strictEqual((await state(page)).found, cache + 1, 'cache ' + (cache + 1) + ' found within five digs');
      spent.push(truth);
    }
    const o = await result(page);
    checkResult(o, { success: true });
    assert.strictEqual(o.r.detail.found, 3); assert.strictEqual(o.r.contributions[0].note, 'found 3 of 3 caches');
    const h = Math.min(1, (3 + 0.1 * o.r.detail.unusedDigs) / 3), mates = o.r.detail.mates, t = mates.reduce((a, m) => a + m.found, 0) / mates.length / 3;
    assert.ok(Math.abs(o.r.contributions[0].value - h) < 1e-9); assert.ok(Math.abs(o.r.score - (0.5 * h + 0.5 * t)) < 1e-9, 'score = half human, half team');
    o.r.contributions.slice(1).forEach((c, i) => assert.ok(Math.abs(c.value - mates[i].found / 3) < 1e-9));
    assert.ok(/^\d\/3$/.test(await page.textContent('.m-mate .m-mate-val')));
    await page.screenshot({ path: shot('1280-end') });
    await page.close();
  });

  await test('win with arrow keys and Enter, 390x844, gentle, a team of one (king\'s moves, shading)', async () => {
    const page = await open({ d: 0, team: 1, ts: 4 }, PHONE, true);
    const lay = await checkLayout(page, PHONE);
    assert.strictEqual(await page.isVisible('.m-team'), false, 'no team strip for a team of one');
    assert.strictEqual(await page.isVisible('.mp-call'), false, 'no teammate note for a team of one');
    let s = await state(page);
    assert.deepStrictEqual([s.cols, s.rows, s.caches, s.digsPerCache, s.metric], [9, 7, 3, 6, 'king']);
    assert.ok(/king's moves/.test(await page.textContent('.m-obj')));
    const spent = []; let unused = 0;
    const moveTo = async (c, r) => { let cur = (await state(page)).cursor; while (cur[0] !== c) { await page.keyboard.press(cur[0] < c ? 'ArrowRight' : 'ArrowLeft'); cur[0] += cur[0] < c ? 1 : -1; } while (cur[1] !== r) { await page.keyboard.press(cur[1] < r ? 'ArrowDown' : 'ArrowUp'); cur[1] += cur[1] < r ? 1 : -1; } assert.deepStrictEqual((await state(page)).cursor, [c, r], 'the cursor follows the arrow keys'); assert.strictEqual(await page.$$eval('.mp-cursor', e => e.length), 1, 'the cursor is drawn'); };
    for (let cache = 0; cache < 3; cache++) {
      await waitDig(page);
      s = await state(page); s.spentPlots = spent;
      const truth = s.cache;
      for (let n = 0; n < 6; n++) {
        const marks = await readMarks(page);
        marks.forEach(m => assert.strictEqual(m.d, KING([m.c, m.r], truth), 'the numeral is the true distance'));
        const { plot, cands } = nextDig(s, marks, KING);
        if (marks.length) {
          const st = await state(page);
          assert.deepStrictEqual(st.candidates.map(p => p.join()).sort(), cands.map(p => p.join()).sort(), 'the game rules out exactly what the readings rule out');
          const open = s.cols * s.rows - 12 - spent.length - marks.length;
          assert.strictEqual(await page.$$eval('.mp-shade', e => e.length), open - cands.length, 'ruled-out plots are shaded on gentle');
        }
        await moveTo(plot[0], plot[1]);
        await page.keyboard.press('Enter');
        const now = await state(page);
        assert.strictEqual(now.digsLeft, 5 - n, 'every dig costs exactly one');
        if (now.found > cache) { unused += now.digsLeft; break; }
        if (cache === 0 && n === 1) { await page.evaluate(() => { window.__paused = true; }); await page.waitForTimeout(350); await page.screenshot({ path: shot('390-mid') }); await page.evaluate(() => { window.__paused = false; }); }
      }
      assert.strictEqual((await state(page)).found, cache + 1);
      spent.push(truth);
    }
    const o = await result(page);
    checkResult(o, { success: true });
    assert.strictEqual(o.r.contributions.length, 1); assert.strictEqual(o.r.detail.unusedDigs, unused);
    assert.ok(Math.abs(o.r.score - Math.min(1, (3 + 0.1 * unused) / 3)) < 1e-9, 'with no teammates the score is the human part');
    assert.ok(lay.plot.w >= 34);
    await page.screenshot({ path: shot('390-end') });
    await page.close();
  });

  for (const d of [0, 1, 2]) for (const vp of [DESK, PHONE]) {
    await test('debug.win d=' + d + ' ' + vp.width + 'x' + vp.height, async () => {
      const page = await open({ d, ts: 20 }, vp, vp === PHONE);
      await checkLayout(page, vp, d === 2 && vp === PHONE);
      const s = await state(page);
      assert.deepStrictEqual([s.cols, s.rows, s.digsPerCache, s.metric], [[9, 7, 6, 'king'], [10, 8, 5, 'steps'], [12, 9, 4, 'steps']][d]);
      assert.strictEqual(await page.$$eval('.mp-shade', e => e.length), 0);
      if (d > 0) { await page.evaluate(() => { const m = window.__mission.debug, s = m.state(); for (let r = 0; r < s.rows; r++) for (let c = 0; c < s.cols; c++) if (m.state().marks.length < 2 && !(c === s.cache[0] && r === s.cache[1])) m.dig(c, r); }); assert.strictEqual(await page.$$eval('.mp-shade', e => e.length), 0, 'no shading above gentle'); assert.strictEqual(await page.$$eval('.mp-mark', e => e.length), 2); }
      await page.evaluate(() => window.__mission.debug.win());
      const o = await result(page);
      checkResult(o, { success: true });
      assert.strictEqual(o.r.detail.found, 3);
      await page.close();
    });
  }

  await test('debug.lose loses every cache and shows where each lay', async () => {
    for (const vp of [DESK, PHONE]) {
      const page = await open({ ts: 20, team: vp === PHONE ? 1 : 8 }, vp, vp === PHONE);
      await page.evaluate(() => window.__mission.debug.lose());
      const o = await result(page);
      checkResult(o, { success: false });
      assert.strictEqual(o.r.detail.found, 0); assert.strictEqual(o.r.detail.lost, 3); assert.strictEqual(o.r.contributions[0].value, 0); assert.strictEqual(o.r.contributions[0].note, 'found 0 of 3 caches');
      assert.strictEqual(await page.textContent('.m-plate h3'), 'The ground keeps its gold');
      if (vp === PHONE) { assert.strictEqual(o.r.score, 0); await page.screenshot({ path: shot('390-lost') }); }
      await page.close();
    }
  });

  await test('two of three caches is a success; one is not', async () => {
    for (const keep of [2, 1]) {
      const page = await open({ ts: 30, team: 1 }, DESK);
      await page.evaluate(async keep => {
        const m = window.__mission.debug, nap = () => new Promise(r => setTimeout(r, 0));
        for (let i = 0; i < 3; i++) {
          while (m.state().phase !== 'dig') { m.skip(); await nap(); }
          const s = m.state();
          if (i < keep) m.dig(s.cache[0], s.cache[1]);
          else { let n = 0; for (let r = 0; r < s.rows && n < s.digsPerCache; r++) for (let c = 0; c < s.cols && n < s.digsPerCache; c++) if (!(c === s.cache[0] && r === s.cache[1]) && m.dig(c, r)) n++; }
        }
        m.skip();
      }, keep);
      const o = await result(page);
      checkResult(o, { success: keep === 2 });
      assert.strictEqual(o.r.detail.found, keep);
      assert.ok(Math.abs(o.r.score - Math.min(1, (keep + 0.1 * 4 * keep) / 3)) < 1e-9, 'unused digs on found caches add a tenth each');
      await page.close();
    }
  });

  await test('running out of time is a loss with what was found', async () => {
    const page = await open({ ts: 300 }, DESK);
    const o = await result(page);
    checkResult(o, { success: false });
    assert.strictEqual(o.r.detail.reason, 'time'); assert.strictEqual(o.r.detail.found, 0); assert.ok(/Time ran out/.test(o.r.summary));
    assert.strictEqual(await page.textContent('.m-plate h3'), 'Time is up');
    await page.close();
  });

  await test('stage mode: an 8 by 6 map with one cache', async () => {
    for (const vp of [DESK, PHONE]) {
      let page = await open({ stage: 1, ts: 10, team: vp === PHONE ? 1 : 8 }, vp, vp === PHONE);
      await checkLayout(page, vp);
      const s = await state(page);
      assert.deepStrictEqual([s.cols, s.rows, s.caches], [8, 6, 1]);
      const box = await page.locator('.mp-plot[data-c="' + s.cache[0] + '"][data-r="' + s.cache[1] + '"]').boundingBox();
      if (vp === PHONE) await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2); else await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      let o = await result(page);
      checkResult(o, { success: true });
      assert.strictEqual(o.r.detail.found, 1); assert.strictEqual(o.r.detail.stage, true); assert.strictEqual(o.r.contributions[0].note, 'found 1 of 1 cache');
      await page.close();
      page = await open({ stage: 1, ts: 20 }, vp);
      await page.evaluate(() => window.__mission.debug.lose());
      o = await result(page);
      checkResult(o, { success: false });
      await page.close();
    }
  });

  await test('a teammate\'s bearing, when called, is always true', async () => {
    let called = 0;
    for (let seed = 1; seed <= 14; seed++) {
      const page = await open({ seed, ts: 60, d: seed % 3 }, DESK);
      const s0 = await state(page);
      if (s0.willCall[0]) {
        await page.waitForFunction(() => window.__mission.debug.state().bearing, null, { timeout: 10000 });
        const s = await state(page), b = s.bearing, L = s.landmarks.find(l => l.id === b.landmark), c = s.cache;
        const ok = b.dir === 'north' ? c[1] < L.r : b.dir === 'south' ? c[1] > L.r + L.h - 1 : b.dir === 'west' ? c[0] < L.c : c[0] > L.c + L.w - 1;
        assert.ok(ok, 'seed ' + seed + ': "' + b.text + '" is true'); assert.strictEqual(b.by, 'Adaeze', 'the sharpest teammate calls it');
        assert.ok((await page.textContent('.mp-call')).includes('Adaeze calls:') && (await page.textContent('.mp-call')).includes(b.text), 'shown as a note with their name');
        assert.ok(/^It (lies|is) (north|south|east|west) of the (keep|chapel|stables|pond|well|oak)\.$/.test(b.text));
        called++;
      }
      await page.close();
    }
    assert.ok(called >= 8, 'bearings are called about as often as the sharpest skill: ' + called + ' of 14');
  });

  await test('pause, reduced motion and destroy', async () => {
    let page = await open({ rm: 1, ts: 20 }, DESK);
    await page.evaluate(() => window.__mission.debug.win());
    checkResult(await result(page), { success: true });
    await page.close();
    page = await open({}, DESK);
    await page.evaluate(() => { window.__paused = true; });
    const t0 = await page.textContent('.m-time'), s0 = await state(page);
    assert.strictEqual(await page.evaluate(c => window.__mission.debug.dig(c[0], c[1]), s0.cache), false, 'no digging while paused');
    await page.waitForTimeout(1300);
    assert.strictEqual(await page.textContent('.m-time'), t0, 'the clock stops while paused');
    await page.evaluate(() => { window.__paused = false; window.__mission.destroy(); });
    await page.waitForTimeout(600);
    assert.strictEqual(await page.evaluate(() => document.querySelectorAll('.m-wrap').length), 0, 'destroy removes the mission');
    assert.strictEqual(await page.evaluate(() => window.__finishCount || 0), 0, 'a destroyed mission never finishes');
    await page.close();
  });

  await browser.close();
  assert.deepStrictEqual(errors, [], 'no page errors');
  console.log(process.exitCode ? 'FAILED' : 'all ' + passed + ' map checks passed, no page errors');
})().catch(e => { console.error(e); process.exit(1); });
