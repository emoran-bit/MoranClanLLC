/* The Clockwork: mission test. Run with: node test/m-clockwork.test.js */
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
const HARNESS = 'file://' + path.join(__dirname, 'mission.html');
const shot = name => path.join(__dirname, name);

async function open(browser, query, viewport, errors) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(query + ' :: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(query + ' :: console: ' + m.text()); });
  await page.goto(HARNESS + '?m=clockwork&' + query);
  await page.waitForFunction(() => window.__mission && document.querySelector('.cw-tile'));
  await page.waitForTimeout(250);
  return page;
}
const state = page => page.evaluate(() => window.__mission.debug.state());
async function result(page, teamSize) {
  await page.waitForFunction(() => window.__result, null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => ({ res: window.__result, count: window.__finishCount, max: window.__ctx.maxFund, team: window.__ctx.team.map(m => m.id) }));
  const res = r.res;
  assert.strictEqual(r.count, 1, 'ctx.finish must be called exactly once');
  assert.strictEqual(typeof res.success, 'boolean');
  assert.ok(typeof res.score === 'number' && res.score >= 0 && res.score <= 1, 'score in 0..1');
  assert.ok(typeof res.fund === 'number' && res.fund >= 0 && res.fund <= r.max && res.fund % 100 === 0, 'fund between 0 and maxFund');
  assert.strictEqual(res.fund, Math.max(0, Math.round(res.score * r.max / 100) * 100));
  assert.strictEqual(res.shield, null);
  assert.ok(typeof res.summary === 'string' && res.summary.length > 10);
  assert.ok(res.detail && typeof res.detail === 'object');
  assert.strictEqual(res.contributions.length, teamSize, 'one contribution per team member');
  res.contributions.forEach((c, i) => { assert.strictEqual(c.id, r.team[i]); assert.ok(c.value >= 0 && c.value <= 1); assert.ok(typeof c.note === 'string' && c.note.length > 0); });
  return res;
}
/* The same rules the mission states, worked out again here from the masks it reports. */
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
function reach(n, masks, centre) {
  const on = new Set([centre]), stack = [centre];
  while (stack.length) {
    const i = stack.pop(), x = i % n, y = Math.floor(i / n);
    for (let d = 0; d < 4; d++) {
      if (!(masks[i] >> d & 1)) continue;
      const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
      if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
      const j = ny * n + nx;
      if (!on.has(j) && (masks[j] >> ((d + 2) % 4) & 1)) { on.add(j); stack.push(j); }
    }
  }
  return on;
}
const bitCount = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1);
async function checkLayout(page, label, minTile) {
  const m = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, out = [], tiny = [];
    document.querySelectorAll('.m-clockwork .cw-frame, .m-clockwork .cw-info, .m-clockwork .cw-tile').forEach(e => { const r = e.getBoundingClientRect(); if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.push(e.className); });
    document.querySelectorAll('.m-clockwork .cw-info *').forEach(e => { if (e.children.length || !e.textContent.trim() || !e.getClientRects().length) return; const f = parseFloat(getComputedStyle(e).fontSize); if (f < 15) tiny.push(e.className + ' ' + f); });
    const t = document.querySelector('.cw-tile').getBoundingClientRect(), f = document.querySelector('.cw-frame').getBoundingClientRect(), i = document.querySelector('.cw-info').getBoundingClientRect();
    return { out, tiny, tile: Math.min(t.width, t.height), scroll: document.documentElement.scrollHeight > vh + 1 || document.documentElement.scrollWidth > vw + 1,
      overlap: f.left < i.right - 1 && i.left < f.right - 1 && f.top < i.bottom - 1 && i.top < f.bottom - 1, square: Math.abs(f.width - f.height) < 1.5 };
  });
  assert.deepStrictEqual(m.out, [], label + ': elements outside the viewport');
  assert.deepStrictEqual(m.tiny, [], label + ': text under 15 px');
  assert.ok(m.tile >= minTile, label + ': tile is ' + m.tile + ' px, wanted at least ' + minTile);
  assert.ok(!m.scroll, label + ': the page must not scroll');
  assert.ok(!m.overlap && m.square, label + ': board square and clear of the info panel');
}

(async () => {
  const browser = await chromium.launch(), errors = [];
  const log = s => console.log('  ok  ' + s);
  try {
    /* 1. desktop, standard: a win with real mouse clicks */
    let page = await open(browser, 'seed=7&d=1&ts=2', { width: 1280, height: 800 }, errors);
    await checkLayout(page, 'desktop start', 60);
    let s = await state(page);
    assert.strictEqual(s.size, 6); assert.strictEqual(s.masks.length, 36); assert.strictEqual(s.solved, false); assert.strictEqual(s.moves, 0);
    assert.strictEqual(s.bells, s.solution.filter((m, i) => i !== s.centre && bitCount(m) === 1).length, 'bells are the leaf tiles other than the drive');
    assert.strictEqual(s.solution.reduce((a, m) => a + bitCount(m), 0), 2 * (36 - 1), 'the solution is a spanning tree: n*n - 1 links');
    assert.strictEqual(reach(6, s.solution, s.centre).size, 36, 'the solution reaches every tile');
    s.masks.forEach((m, i) => assert.strictEqual(bitCount(m), bitCount(s.solution[i]), 'a turn never changes a piece'));
    assert.strictEqual(await page.locator('.m-team .m-mate').count(), 7);
    /* one click is one quarter turn clockwise: N->E->S->W */
    const probe = s.masks.findIndex((m, i) => bitCount(m) === 1 && i !== s.centre);
    await page.locator('.cw-tile[data-i="' + probe + '"]').click();
    let s2 = await state(page);
    assert.strictEqual(s2.masks[probe], ((s.masks[probe] << 1) | (s.masks[probe] >> 3)) & 15, 'clockwise quarter turn');
    assert.strictEqual(s2.moves, 1);
    let clicks = 1, half = false;
    for (let i = 0; i < 36; i++) {
      for (let g = 0; g < 4; g++) {
        s2 = await state(page);
        if (s2.over || s2.masks[i] === s.solution[i]) break;
        await page.locator('.cw-tile[data-i="' + i + '"]').click(); clicks++;
        /* the gold tiles on screen are exactly the tiles the drive reaches */
        const now = await page.evaluate(() => ({ st: window.__mission.debug.state(), on: Array.from(document.querySelectorAll('.cw-tile')).map(t => t.classList.contains('on')) }));
        const want = reach(6, now.st.masks, now.st.centre);
        now.on.forEach((v, k) => assert.strictEqual(v, want.has(k), 'tile ' + k + ' driven state after ' + clicks + ' clicks'));
        assert.strictEqual(await page.locator('.cw-bells').textContent(), now.st.driven + '/' + now.st.bells);
      }
      if (!half && i >= 20) { half = true; await page.waitForTimeout(350); await page.screenshot({ path: shot('m-clockwork-desktop-mid.png') }); }
    }
    assert.strictEqual(await page.locator('.cw-moves').textContent(), String(clicks));
    await page.waitForTimeout(450);
    await page.screenshot({ path: shot('m-clockwork-desktop-solved.png') });
    let res = await result(page, 8);
    assert.strictEqual(res.success, true); assert.strictEqual(res.detail.solved, true); assert.strictEqual(res.detail.driven, res.detail.bells); assert.strictEqual(res.detail.moves, clicks);
    assert.ok(res.detail.human > 0.6 && res.detail.human <= 1, 'human part ' + res.detail.human);
    assert.ok(Math.abs(res.score - (0.5 * res.detail.human + 0.5 * res.detail.team)) < 1e-9, 'score is half human, half team');
    assert.ok(/^restored the mechanism with \d+:\d\d to spare$/.test(res.contributions[0].note), res.contributions[0].note);
    assert.ok(Math.abs(res.contributions.slice(1).reduce((a, c) => a + c.value, 0) / 7 - res.detail.team) < 1e-9, 'team part is the mean of the teammates');
    assert.strictEqual((await state(page)).solved, true);
    await page.screenshot({ path: shot('m-clockwork-desktop-end.png') });
    await page.close();
    log('desktop 1280x800: mouse win in ' + clicks + ' clicks, glow matches the flood fill every step');

    /* 2. phone, ruthless, team of one: a win with the keyboard */
    page = await open(browser, 'seed=12&d=2&team=1&ts=2', { width: 390, height: 844 }, errors);
    await checkLayout(page, 'phone start', 44);
    assert.ok(await page.locator('.m-team').isHidden(), 'team strip hidden for a team of one');
    s = await state(page);
    assert.strictEqual(s.size, 7);
    /* Shift+Space turns back: counter-clockwise */
    await page.keyboard.press('Shift+Space');
    s2 = await state(page);
    assert.strictEqual(s2.masks[s.centre], ((s.masks[s.centre] >> 1) | (s.masks[s.centre] << 3)) & 15, 'counter-clockwise quarter turn');
    await page.keyboard.press('Space');
    assert.deepStrictEqual((await state(page)).masks, s.masks);
    for (let k = 0; k < 4; k++) { await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); }
    assert.strictEqual(await page.evaluate(() => document.querySelector('.cw-tile.cur').dataset.i), '0', 'cursor stops at the corner');
    assert.strictEqual(await page.evaluate(() => getComputedStyle(document.querySelector('.cw-tile.cur'), '::after').opacity), '1', 'cursor is visible');
    let keys = 2;
    for (let y = 0; y < 7; y++) {
      for (let k = 0; k < 7; k++) {
        const x = y % 2 ? 6 - k : k, i = y * 7 + x;
        for (let g = 0; g < 4; g++) { s2 = await state(page); if (s2.over || s2.masks[i] === s.solution[i]) break; await page.keyboard.press(g % 2 ? 'Enter' : 'Space'); keys++; }
        if (k < 6) await page.keyboard.press(y % 2 ? 'ArrowLeft' : 'ArrowRight');
      }
      if (y === 3) { await page.waitForTimeout(350); await checkLayout(page, 'phone mid', 44); await page.screenshot({ path: shot('m-clockwork-phone-mid.png') }); }
      await page.keyboard.press('ArrowDown');
    }
    await page.waitForTimeout(450);
    await page.screenshot({ path: shot('m-clockwork-phone-solved.png') });
    res = await result(page, 1);
    assert.strictEqual(res.success, true); assert.strictEqual(res.detail.moves, keys);
    assert.ok(Math.abs(res.score - res.detail.human) < 1e-9, 'with no teammates the score is the human part alone');
    assert.ok(res.score > 0.6);
    await page.screenshot({ path: shot('m-clockwork-phone-end.png') });
    await page.close();
    log('phone 390x844, team of one: keyboard win, score from the human alone');

    /* 3. the small phone the contract names, with a full team */
    page = await open(browser, 'seed=4&d=2', { width: 390, height: 700 }, errors);
    await checkLayout(page, 'phone 390x700', 44);
    await page.locator('.cw-tile[data-i="3"]').tap().catch(() => page.locator('.cw-tile[data-i="3"]').click());
    await page.screenshot({ path: shot('m-clockwork-phone-small.png') });
    await page.close();
    log('phone 390x700, 7x7 with seven teammates: fits, tiles at least 44 px');

    /* 4. debug.win() in the finale stage */
    page = await open(browser, 'seed=3&d=1&stage=1&ts=4', { width: 1280, height: 800 }, errors);
    assert.strictEqual((await state(page)).size, 4);
    await page.evaluate(() => window.__mission.debug.win());
    res = await result(page, 8);
    assert.strictEqual(res.success, true); assert.strictEqual(res.detail.size, 4);
    await page.close();
    log('debug.win(): 4x4 stage');

    /* 5. debug.lose(): the timer expires, partial credit only */
    page = await open(browser, 'seed=9&d=0&ts=4', { width: 1280, height: 800 }, errors);
    s = await state(page);
    assert.strictEqual(s.size, 5);
    await page.evaluate(() => window.__mission.debug.lose());
    res = await result(page, 8);
    assert.strictEqual(res.success, false); assert.strictEqual(res.detail.solved, false);
    assert.ok(Math.abs(res.detail.human - 0.5 * res.detail.driven / res.detail.bells) < 1e-9, 'partial credit is half the share of bells driven');
    assert.ok(/^\d+ of \d+ bells ringing$/.test(res.contributions[0].note), res.contributions[0].note);
    await page.close();
    log('debug.lose(): timer expired, success false');

    /* 6. time runs out on its own; teammates' bars move and the best of them finish */
    page = await open(browser, 'seed=7&d=1&seconds=150&ts=50', { width: 1280, height: 800 }, errors);
    await page.waitForTimeout(1500);
    const mid = await page.evaluate(() => Array.from(document.querySelectorAll('.m-mate-val')).map(e => e.textContent));
    assert.ok(mid.every(t => /^bells \d+\/\d+$/.test(t)), 'team strip text: ' + mid.join(' | '));
    res = await result(page, 8);
    assert.strictEqual(res.success, false);
    assert.ok(Math.abs(res.score - (0.5 * res.detail.human + 0.5 * res.detail.team)) < 1e-9);
    assert.ok(res.detail.team > 0.2 && res.detail.team < 1);
    const done = await page.locator('.m-mate.done').count();
    assert.strictEqual(done, res.contributions.slice(1).filter(c => c.value >= 0.98).length, 'the done flag follows the 0.98 line');
    await page.screenshot({ path: shot('m-clockwork-timeout.png') });
    await page.close();
    log('timeout loss with ts: partial credit ' + res.fund + ', ' + done + ' teammates done');

    /* 7. reduced motion and pause: nothing moves, nothing breaks */
    page = await open(browser, 'seed=2&d=0&rm=1&ts=4', { width: 1280, height: 800 }, errors);
    await page.evaluate(() => { window.__paused = true; });
    const t0 = await page.locator('.m-time').textContent(); s = await state(page);
    await page.locator('.cw-tile[data-i="0"]').click(); await page.keyboard.press('Space');
    await page.waitForTimeout(600);
    assert.strictEqual(await page.locator('.m-time').textContent(), t0, 'the clock stands still while paused');
    assert.strictEqual((await state(page)).moves, 0, 'no turns while paused');
    await page.evaluate(() => { window.__paused = false; });
    await page.evaluate(() => window.__mission.debug.win());
    res = await result(page, 8);
    assert.strictEqual(res.success, true);
    await page.close();
    log('reduced motion and pause');

    /* destroy() mid-game: everything goes, nothing fires afterwards */
    page = await open(browser, 'seed=6&d=1&ts=20', { width: 1280, height: 800 }, errors);
    await page.locator('.cw-tile[data-i="1"]').click(); await page.evaluate(() => window.__mission.debug.lose());
    await page.evaluate(() => window.__mission.destroy());
    await page.waitForTimeout(700);
    assert.strictEqual(await page.locator('.m-wrap').count(), 0, 'destroy removes the mission');
    assert.strictEqual(await page.evaluate(() => window.__finishCount || 0), 0, 'no finish after destroy');
    await page.close();
    log('destroy(): clean, no late finish');

    assert.deepStrictEqual(errors, [], 'page errors');
    console.log('m-clockwork: all tests passed');
  } catch (e) {
    console.error('m-clockwork: FAILED\n', e);
    if (errors.length) console.error('page errors:', errors);
    process.exitCode = 1;
  } finally { await browser.close(); }
})();
