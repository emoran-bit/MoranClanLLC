/* The Bells: end-to-end checks in the standalone harness. Run: node test/m-bells.test.js */
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');

const BASE = 'file://' + path.join(__dirname, 'mission.html');
const url = q => BASE + '?' + new URLSearchParams(Object.assign({ m: 'bells', seed: 7, d: 1, seconds: 240, ts: 1, stage: 0 }, q));
const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
const shot = name => path.join(__dirname, 'm-bells-' + name + '.png');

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
  const waitPhase = (page, phase) => page.waitForFunction(p => { const s = window.__mission.debug.state(); return s.phase === p || s.over; }, phase, { timeout: 30000 });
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
  /* nothing spills: the page never scrolls, the bells are big enough to tap, text is at least 15 px */
  async function checkLayout(page, vp) {
    const m = await page.evaluate(() => {
      const box = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
      const small = [...document.querySelectorAll('.bl-root *')].filter(e => e.children.length === 0 && e.textContent.trim() && !e.closest('svg') && parseFloat(getComputedStyle(e).fontSize) < 15).map(e => e.className + ':' + getComputedStyle(e).fontSize);
      const svgSmall = [...document.querySelectorAll('.bl-root svg text')].filter(e => parseFloat(e.getAttribute('font-size') || getComputedStyle(e).fontSize) < 15).length;
      return { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight, bells: [...document.querySelectorAll('.bl-bell')].map(box), scene: box(document.querySelector('.bl-scene')), desk: box(document.querySelector('.bl-desk')), stage: box(document.querySelector('.m-stage')), note: box(document.querySelector('.m-note')), small, svgSmall };
    });
    assert.ok(m.sw <= m.iw && m.sh <= m.ih, 'page does not scroll');
    assert.strictEqual(m.bells.length, 5);
    m.bells.forEach(b => { assert.ok(b.w >= 44 && b.h >= 44, 'bell target at least 44 px, got ' + b.w); assert.ok(b.x >= 0 && b.r <= vp.width + 0.5); });
    for (let i = 1; i < 5; i++) assert.ok(m.bells[i].x >= m.bells[i - 1].r - 0.6, 'bell targets do not overlap');
    assert.ok(m.scene.y >= m.stage.y - 1 && m.desk.b <= m.stage.b + 1, 'game fits inside the stage');
    assert.ok(m.note.b <= vp.height + 0.5, 'note line is on screen');
    assert.deepStrictEqual(m.small, [], 'no text under 15 px'); assert.strictEqual(m.svgSmall, 0);
  }
  async function test(name, fn) { try { await fn(); passed++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + '\n     ' + (e && e.stack || e)); process.exitCode = 1; } }

  await test('win with real mouse clicks, 1280x800 (numerals, hear it again, live fund)', async () => {
    const page = await open({ ts: 5 }, DESK);
    await checkLayout(page, DESK);
    assert.strictEqual(await page.textContent('.m-note'), 'Listen');
    assert.strictEqual(await page.isDisabled('.bl-again'), true, 'input is locked during playback');
    await page.click('.bl-toggle');
    assert.strictEqual(await page.getAttribute('.bl-toggle', 'aria-checked'), 'true');
    let s = await state(page);
    assert.strictEqual(s.rounds, 7); assert.strictEqual(s.ropes, 3); assert.strictEqual(s.sequence.length, 3);
    /* the pattern is shown as numerals while it plays */
    await page.waitForFunction(() => document.querySelectorAll('.bl-slot.num').length >= 2, null, { timeout: 10000 });
    const NUM = ['I', 'II', 'III', 'IV', 'V'];
    const shown = await page.$$eval('.bl-slot.num b', els => els.map(e => e.textContent));
    shown.forEach((t, i) => assert.strictEqual(t, NUM[s.sequence[i] - 1], 'numeral ' + i + ' matches the pattern'));
    await page.screenshot({ path: shot('1280-mid') });
    let prev = null, usedReplay = false;
    for (let round = 1; round <= 7; round++) {
      await waitPhase(page, 'input');
      s = await state(page);
      assert.strictEqual(s.round, round); assert.strictEqual(s.sequence.length, 2 + round, 'round n has 2 + n bells');
      if (prev) assert.deepStrictEqual(s.sequence.slice(0, prev.length), prev, 'standard: each round extends the last');
      prev = s.sequence;
      assert.strictEqual(await page.textContent('.m-note'), 'Your turn');
      assert.strictEqual(await page.$$eval('.bl-slot.num', e => e.length), 0, 'numerals are hidden on the player\'s turn');
      if (round === 2) {             /* hear it again: once a round, free */
        await page.click('.bl-again'); usedReplay = true;
        assert.strictEqual((await state(page)).phase, 'playback');
        await waitPhase(page, 'input');
        assert.strictEqual(await page.isDisabled('.bl-again'), true, 'only one replay a round');
        assert.strictEqual((await state(page)).ropes, 3, 'the replay costs nothing');
      }
      for (let i = 0; i < s.sequence.length; i++) {
        const box = await page.locator('.bl-bell[data-bell="' + s.sequence[i] + '"]').boundingBox();
        await page.mouse.click(box.x + box.width / 2, box.y + box.height * 0.45);
        if (i === 1) assert.strictEqual(await page.textContent('.bl-count'), '2 of ' + s.sequence.length, 'progress marks');
        if (i === 1) assert.strictEqual(await page.$$eval('.bl-slot.done', e => e.length), 2);
      }
    }
    assert.ok(usedReplay);
    const o = await result(page);
    checkResult(o, { success: true });
    assert.strictEqual(o.r.detail.completed, 7); assert.strictEqual(o.r.detail.reason, 'clean');
    assert.strictEqual(o.r.contributions[0].value, 1); assert.strictEqual(o.r.contributions[0].note, 'completed 7 of 7 rounds');
    const mates = o.r.detail.mates, mean = mates.reduce((a, m) => a + m.rounds, 0) / mates.length / 7;
    assert.ok(Math.abs(o.r.score - (0.5 + 0.5 * mean)) < 1e-9, 'score = half human, half team');
    o.r.contributions.slice(1).forEach((c, i) => assert.ok(Math.abs(c.value - mates[i].rounds / 7) < 1e-9));
    assert.strictEqual(await page.textContent('.m-plate h3'), 'A clean peal');
    assert.strictEqual(await page.$$eval('.m-mate', e => e.length), 7);
    assert.ok(/^\d\/7$/.test(await page.textContent('.m-mate .m-mate-val')), 'teammates shown as n/7');
    await page.screenshot({ path: shot('1280-end') });
    await page.close();
  });

  await test('win with the keyboard, 390x844, a team of one', async () => {
    const page = await open({ ts: 5, team: 1, d: 0 }, PHONE, true);
    await checkLayout(page, PHONE);
    assert.strictEqual(await page.isVisible('.m-team'), false, 'no team strip for a team of one');
    await page.waitForFunction(() => window.__mission.debug.state().phase === 'playback');
    await page.screenshot({ path: shot('390-mid') });
    for (let round = 1; round <= 6; round++) {
      await waitPhase(page, 'input');
      const s = await state(page);
      assert.strictEqual(s.rounds, 6); assert.strictEqual(s.sequence.length, 2 + round);
      for (const b of s.sequence) await page.keyboard.press(String(b));
      const fund = await page.textContent('.m-score');
      assert.strictEqual(fund, '$' + (Math.round(35000 * round / 6 / 100) * 100).toLocaleString('en-US'), 'fund meter is live and counts the human alone');
    }
    const o = await result(page);
    checkResult(o, { success: true, score: 1, fund: 35000 });
    assert.strictEqual(o.r.contributions.length, 1);
    await page.screenshot({ path: shot('390-end') });
    await page.close();
  });

  await test('taps ring bells; a wrong bell costs a rope and restarts the round', async () => {
    const page = await open({ ts: 5, team: 1 }, PHONE, true);
    await waitPhase(page, 'input');
    let s = await state(page);
    await page.tap('.bl-bell[data-bell="' + s.sequence[0] + '"]');
    assert.strictEqual((await state(page)).pos, 1, 'a tap rings the bell');
    const wrong = s.sequence[1] % 5 + 1;
    await page.tap('.bl-bell[data-bell="' + wrong + '"]');
    s = await state(page);
    assert.strictEqual(s.ropes, 2); assert.strictEqual(s.round, 1);
    assert.ok(/Wrong bell/.test(await page.textContent('.m-note')));
    assert.strictEqual(await page.getAttribute('.bl-ropes', 'aria-label'), '2 of 3 ropes left');
    await page.waitForFunction(() => window.__mission.debug.state().phase === 'playback');   /* the pattern plays again */
    await waitPhase(page, 'input');
    assert.strictEqual((await state(page)).pos, 0, 'the round starts again');
    /* ringing while locked does nothing */
    assert.strictEqual(await page.evaluate(() => { window.__paused = true; const r = window.__mission.debug.ring(1); window.__paused = false; return r; }), false);
    await page.close();
  });

  for (const d of [0, 1, 2]) for (const vp of [DESK, PHONE]) {
    await test('debug.win d=' + d + ' ' + vp.width + 'x' + vp.height, async () => {
      const page = await open({ d, ts: 20 }, vp);
      await checkLayout(page, vp);
      const R = [6, 7, 8][d];
      if (d === 2) {
        const seqs = await page.evaluate(async () => { const m = window.__mission.debug, out = []; for (let n = 1; n <= 3; n++) { const s = m.state(); out.push(s.sequence); s.sequence.forEach(b => { if (m.state().phase !== 'input') return; }); await new Promise(r => setTimeout(r, 0)); break; } return out; });
        assert.strictEqual(seqs[0].length, 3);
      }
      await page.evaluate(() => window.__mission.debug.win());
      const o = await result(page);
      checkResult(o, { success: true });
      assert.strictEqual(o.r.detail.rounds, R); assert.strictEqual(o.r.detail.completed, R);
      await page.close();
    });
  }

  await test('ruthless plays a fresh pattern every round', async () => {
    const page = await open({ d: 2, ts: 40 }, DESK);
    const seen = [];
    for (let round = 1; round <= 3; round++) {
      await waitPhase(page, 'input');
      const s = await state(page); seen.push(s.sequence); assert.strictEqual(s.beat, 0.48);
      for (const b of s.sequence) await page.keyboard.press(String(b));
    }
    assert.ok(seen.slice(1).some((q, i) => q.slice(0, seen[i].length).join() !== seen[i].join()), 'later rounds are not extensions of earlier ones');
    await page.close();
  });

  await test('debug.lose spends the three ropes', async () => {
    for (const vp of [DESK, PHONE]) {
      const page = await open({ ts: 20 }, vp);
      await page.evaluate(() => window.__mission.debug.lose());
      const o = await result(page);
      checkResult(o, { success: false });
      assert.strictEqual(o.r.detail.reason, 'ropes'); assert.strictEqual(o.r.detail.ropesLeft, 0); assert.strictEqual(o.r.detail.completed, 0);
      assert.strictEqual(o.r.contributions[0].value, 0); assert.strictEqual(o.r.contributions[0].note, 'completed 0 of 7 rounds');
      assert.strictEqual(await page.textContent('.m-plate h3'), 'The ropes are spent');
      if (vp === PHONE) await page.screenshot({ path: shot('390-lost') });
      await page.close();
    }
  });

  await test('running out of time is a loss with the rounds completed', async () => {
    const page = await open({ ts: 300, seconds: 240 }, DESK);
    const o = await result(page);
    checkResult(o, { success: false });
    assert.strictEqual(o.r.detail.reason, 'time'); assert.strictEqual(o.r.detail.completed, 0);
    assert.ok(/Time ran out/.test(o.r.summary));
    assert.strictEqual(await page.textContent('.m-time'), '0:00');
    await page.close();
  });

  await test('stage mode is a complete four-round game', async () => {
    for (const vp of [DESK, PHONE]) {
      const page = await open({ stage: 1, ts: 6, team: vp === PHONE ? 1 : 8 }, vp);
      await checkLayout(page, vp);
      for (let round = 1; round <= 4; round++) {
        await waitPhase(page, 'input');
        const s = await state(page);
        assert.strictEqual(s.rounds, 4); assert.strictEqual(s.sequence.length, 2 + round);
        for (const b of s.sequence) await page.keyboard.press(String(b));
      }
      const o = await result(page);
      checkResult(o, { success: true });
      assert.strictEqual(o.r.detail.stage, true); assert.strictEqual(o.r.detail.completed, 4);
      await page.close();
    }
  });

  await test('60% of the rounds is a success even when the ropes run out', async () => {
    const page = await open({ ts: 30, team: 1 }, DESK);
    await page.evaluate(async () => { const m = window.__mission.debug; for (let round = 1; round <= 5; round++) { while (m.state().phase !== 'input') await new Promise(r => setTimeout(r, 10)); for (const b of m.state().sequence) m.ring(b); } while (m.state().phase !== 'input') await new Promise(r => setTimeout(r, 10)); });
    await page.evaluate(() => window.__mission.debug.lose());
    const o = await result(page);
    checkResult(o, { success: true });
    assert.strictEqual(o.r.detail.completed, 5); assert.ok(Math.abs(o.r.score - 5 / 7) < 1e-9);
    assert.strictEqual(await page.textContent('.m-plate h3'), 'A fair peal');
    await page.close();
  });

  await test('pause, reduced motion and destroy', async () => {
    let page = await open({ rm: 1, ts: 20 }, DESK);
    await page.evaluate(() => window.__mission.debug.win());
    checkResult(await result(page), { success: true });
    await page.close();
    page = await open({}, DESK);
    await page.evaluate(() => { window.__paused = true; });
    const t0 = await page.textContent('.m-time');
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
  console.log(process.exitCode ? 'FAILED' : 'all ' + passed + ' bells checks passed, no page errors');
})().catch(e => { console.error(e); process.exit(1); });
