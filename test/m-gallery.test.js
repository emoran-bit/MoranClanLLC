/* The Gallery: end-to-end checks in a real browser.
   Run: node test/m-gallery.test.js   (screenshots are written next to this file as m-gallery-*.png) */
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');

const PAGE = 'file://' + path.join(__dirname, 'mission.html');
const shot = name => path.join(__dirname, 'm-gallery-' + name + '.png');
const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
const errors = [];
let browser, passed = 0;

async function open(viewport, query) {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());   /* the harness works offline with fallback serif fonts */
  await page.goto(PAGE + '?m=gallery&' + query);
  await page.waitForFunction(() => window.__mission && window.__mission.debug);
  return page;
}
const state = page => page.evaluate(() => window.__mission.debug.state());
const waitPhase = (page, phase) => page.waitForFunction(p => window.__mission.debug.state().phase === p, phase, { timeout: 30000 });
const result = async page => { await page.waitForFunction(() => window.__result, null, { timeout: 30000 }); return page.evaluate(() => ({ r: window.__result, n: window.__finishCount, max: window.__ctx.maxFund, team: window.__ctx.team.map(t => t.id) })); };

function checkResult(o, label) {
  const r = o.r;
  assert.strictEqual(o.n, 1, label + ': ctx.finish must be called exactly once');
  assert.strictEqual(typeof r.success, 'boolean', label + ': success');
  assert.ok(typeof r.score === 'number' && r.score >= 0 && r.score <= 1, label + ': score in 0..1');
  assert.ok(Number.isFinite(r.fund) && r.fund >= 0 && r.fund <= o.max, label + ': fund within 0..maxFund');
  assert.strictEqual(r.shield, null, label + ': no shield');
  assert.ok(typeof r.summary === 'string' && r.summary.length > 10, label + ': summary');
  assert.ok(r.detail && typeof r.detail === 'object', label + ': detail');
  assert.deepStrictEqual(r.contributions.map(c => c.id).sort(), o.team.slice().sort(), label + ': one contribution per team member');
  r.contributions.forEach(c => { assert.ok(c.value >= 0 && c.value <= 1, label + ': contribution value'); assert.strictEqual(typeof c.note, 'string'); });
  assert.strictEqual(r.success, r.score >= 0.5, label + ': success means half or more');
}
/* Everything on the wall is on screen, nothing scrolls, frames are big enough to tap and do not overlap. */
async function checkLayout(page, label) {
  const m = await page.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    return {
      vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
      stage: box(document.querySelector('.m-stage')), wall: box(document.querySelector('.g-wall')), foot: box(document.querySelector('.g-foot')),
      frames: [...document.querySelectorAll('.g-frame')].map(box), plates: [...document.querySelectorAll('.g-plate')].map(box),
      btns: [...document.querySelectorAll('.g-actions .btn:not([hidden])')].map(box)
    };
  });
  assert.ok(m.sw <= m.vw && m.sh <= m.vh, label + ': the page must not scroll');
  assert.ok(m.wall.x >= m.stage.x - 1 && m.wall.r <= m.stage.r + 1 && m.wall.y >= m.stage.y - 1 && m.wall.b <= m.foot.y + 1, label + ': wall inside the stage, above the footer');
  assert.ok(m.foot.b <= m.stage.b + 1, label + ': footer inside the stage');
  m.frames.forEach((f, i) => {
    assert.ok(f.w >= 60 && f.h >= 78, label + ': frame ' + i + ' is large enough (' + Math.round(f.w) + 'x' + Math.round(f.h) + ')');
    assert.ok(f.x >= m.wall.x && f.r <= m.wall.r && f.y >= m.wall.y && m.plates[i].b <= m.wall.b + 1, label + ': frame ' + i + ' inside the wall');
    m.frames.forEach((g, j) => { if (j > i) assert.ok(f.r <= g.x + 1 || g.r <= f.x + 1 || f.b <= g.y + 1 || g.b <= f.y + 1, label + ': frames ' + i + ' and ' + j + ' overlap'); });
  });
  m.btns.forEach(b => assert.ok(b.h >= 44 && b.r <= m.vw && b.b <= m.vh, label + ': buttons are tappable and on screen'));
  return m;
}
async function step(name, fn) { await fn(); passed++; console.log('ok   ' + name); }

(async () => {
  browser = await chromium.launch();

  await step('win with real mouse clicks at 1280x800', async () => {
    const page = await open(DESK, 'seed=7&d=1&seconds=240&ts=6');
    await waitPhase(page, 'study');
    await checkLayout(page, 'study 1280x800');
    assert.strictEqual(await page.locator('.g-frame').count(), 8, 'standard difficulty hangs 8 portraits');
    assert.strictEqual(await page.locator('.g-frame:not([disabled])').count(), 0, 'portraits cannot be marked while studying');
    await page.screenshot({ path: shot('1280-study') });
    for (let round = 0; round < 4; round++) {
      await waitPhase(page, 'recall');
      const st = await state(page);
      assert.strictEqual(st.round, round);
      assert.strictEqual(st.changed.length, [1, 2, 2, 3][round], 'changed count for wall ' + round);
      const lock = page.locator('.g-actions .btn.primary:not([hidden])');
      assert.ok(await lock.isDisabled(), 'Lock in is disabled until enough are marked');
      assert.strictEqual((await lock.textContent()).trim(), 'Choose ' + st.k);
      for (const i of st.changed) await page.click('.g-frame[data-i="' + i + '"]');
      assert.strictEqual(await page.locator('.g-frame[aria-pressed="true"]').count(), st.k, 'gold markers on the marked frames');
      assert.ok(await lock.isEnabled());
      assert.strictEqual((await lock.textContent()).trim(), 'Lock in');
      if (round === 1) { await page.waitForTimeout(1500); await page.screenshot({ path: shot('1280-recall') }); }
      await lock.click();
      await waitPhase(page, 'truth');
      assert.strictEqual(await page.locator('.g-panel.v-right').count(), st.k, 'every right pick is ringed and labelled');
      const words = await page.locator('.g-verdict:not([hidden])').allTextContents();
      assert.deepStrictEqual(words, st.changed.map(() => 'right'));
      const named = await page.locator('.g-slip:not([hidden])').allTextContents();
      assert.deepStrictEqual(named, st.changed.map(i => st.what[i]), 'the changed feature is named under each');
      if (round === 1) { await page.waitForTimeout(400); await page.screenshot({ path: shot('1280-truth') }); }
      await page.click('.g-actions .btn.primary:not([hidden])');
    }
    const o = await result(page);
    checkResult(o, 'mouse win');
    assert.strictEqual(o.r.success, true); assert.strictEqual(o.r.score, 1); assert.strictEqual(o.r.fund, o.max);
    assert.strictEqual(o.r.detail.caught, 8);
    await page.screenshot({ path: shot('1280-end') });
    await page.close();
  });

  await step('keyboard play, a wrong pick and a miss at 390x844', async () => {
    const page = await open(PHONE, 'seed=11&d=2&seconds=240&ts=6');
    await waitPhase(page, 'recall');
    await checkLayout(page, 'recall 390x844');
    let st = await state(page);
    assert.strictEqual(st.wall, 9); assert.strictEqual(st.k, 1);
    /* arrows move focus, Space marks: walk to the changed portrait from the first frame */
    await page.keyboard.press('ArrowRight');
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.i), '0', 'the first arrow key focuses the first frame');
    for (let i = 0; i < st.changed[0]; i++) await page.keyboard.press('ArrowRight');
    assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.i), String(st.changed[0]));
    await page.keyboard.press('Space');
    assert.deepStrictEqual((await state(page)).marked, st.changed);
    await page.keyboard.press('Space');
    assert.deepStrictEqual((await state(page)).marked, [], 'Space toggles the marker off again');
    await page.keyboard.press('Space');
    await page.waitForTimeout(1600);
    await page.screenshot({ path: shot('390-recall') });
    await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await waitPhase(page, 'truth');
    assert.strictEqual(await page.locator('.g-panel.v-right').count(), 1);
    await page.keyboard.press('Enter');          /* focus has moved to Next wall */
    /* second wall: one right and one wrong, so one is missed */
    await waitPhase(page, 'recall');
    st = await state(page);
    assert.strictEqual(st.k, 2);
    const wrong = [0, 1, 2, 3].find(i => !st.changed.includes(i));
    await page.click('.g-frame[data-i="' + st.changed[0] + '"]');
    await page.click('.g-frame[data-i="' + wrong + '"]');
    const third = [4, 5, 6, 7, 8].find(i => !st.changed.includes(i));
    await page.click('.g-frame[data-i="' + third + '"]');
    assert.strictEqual((await state(page)).marked.length, 2, 'a third marker is refused');
    await page.click('.g-actions .btn.primary:not([hidden])');
    await waitPhase(page, 'truth');
    const words = (await page.locator('.g-verdict:not([hidden])').allTextContents()).sort();
    assert.deepStrictEqual(words, ['missed', 'right', 'wrong'], 'each outcome is labelled in words');
    assert.strictEqual(await page.locator('.g-panel.v-wrong .g-x2').count(), 1, 'the wrong pick carries a cross');
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot('390-truth') });
    await checkLayout(page, 'truth 390x844');
    /* the Before toggle shows the wall as it was */
    const pic = () => page.evaluate(i => document.querySelector('.g-frame[data-i="' + i + '"] .g-pic').innerHTML.replace(/cm\d+/g, 'cm'), st.changed[0]);
    const now = await pic();
    await page.click('.g-actions .btn[aria-pressed]');
    assert.notStrictEqual(await pic(), now, 'the changed portrait really differs from the original');
    await page.click('.g-actions .btn[aria-pressed]');
    assert.strictEqual(await pic(), now);
    await page.evaluate(() => window.__mission.debug.win());
    const o = await result(page);
    checkResult(o, 'keyboard game');
    assert.strictEqual(o.r.success, true);
    /* walls: 1 + 0.5 + 2 + 3 of 8 */
    assert.ok(Math.abs(o.r.score - 6.5 / 8) < 1e-9, 'score is points over possible, got ' + o.r.score);
    await page.screenshot({ path: shot('390-end') });
    await page.close();
  });

  for (const [vp, tag] of [[DESK, '1280x800'], [PHONE, '390x844']]) {
    await step('debug.win() ' + tag, async () => {
      const page = await open(vp, 'seed=3&d=1');
      await page.evaluate(() => { window.__mission.debug.win(); });
      const o = await result(page);
      checkResult(o, 'debug.win');
      assert.strictEqual(o.r.success, true); assert.strictEqual(o.r.score, 1);
      assert.strictEqual(o.r.detail.rounds.length, 4);
      await page.close();
    });
    await step('debug.lose() ' + tag, async () => {
      const page = await open(vp, 'seed=5&d=1');
      await page.evaluate(() => { window.__mission.debug.lose(); });
      const o = await result(page);
      checkResult(o, 'debug.lose');
      assert.strictEqual(o.r.success, false); assert.strictEqual(o.r.score, 0); assert.strictEqual(o.r.fund, 0);
      await page.close();
    });
    await step('running out of time ' + tag, async () => {
      const page = await open(vp, 'seed=9&d=1&seconds=150&ts=300');
      const o = await result(page);
      checkResult(o, 'timeout');
      assert.strictEqual(o.r.success, false); assert.strictEqual(o.r.detail.timedOut, true);
      assert.ok(/time/i.test(o.r.summary), 'the summary says time ran out');
      await page.close();
    });
  }

  await step('time running out keeps what was already scored', async () => {
    const page = await open(DESK, 'seed=4&d=0&seconds=150&ts=15');
    await waitPhase(page, 'recall');
    const st = await state(page);
    await page.click('.g-frame[data-i="' + st.changed[0] + '"]');
    await page.click('.g-actions .btn.primary:not([hidden])');
    await waitPhase(page, 'truth');
    const fund = await page.locator('.m-score').textContent();
    assert.notStrictEqual(fund, '$0', 'the fund meter moves as soon as a wall is scored');
    const o = await result(page);
    checkResult(o, 'partial timeout');
    assert.strictEqual(o.r.detail.timedOut, true);
    assert.ok(Math.abs(o.r.score - 1 / 6) < 1e-9, 'one point of six');
    await page.close();
  });

  await step('layout at 1280x720 and 390x700 for 6, 8 and 9 portraits; stage mode; distinct portraits', async () => {
    for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 700 }, DESK, PHONE]) {
      for (const d of [0, 1, 2]) {
        const page = await open(vp, 'seed=' + (20 + d) + '&d=' + d + '&ts=8');
        const label = vp.width + 'x' + vp.height + ' d=' + d;
        const m = await checkLayout(page, label + ' study');
        assert.strictEqual(m.frames.length, [6, 8, 9][d]);
        const pics = await page.evaluate(() => [...document.querySelectorAll('.g-pic')].map(p => p.innerHTML.replace(/cm\d+/g, 'cm')));
        assert.strictEqual(new Set(pics).size, pics.length, label + ': every portrait on the wall is distinct');
        await waitPhase(page, 'recall');
        await page.waitForTimeout(1500);        /* teammates call out */
        await checkLayout(page, label + ' recall');
        const tags = await page.evaluate(() => [...document.querySelectorAll('.g-token')].map(t => { const r = t.getBoundingClientRect(), w = document.querySelector('.g-wall').getBoundingClientRect(); return r.left >= w.left - 1 && r.right <= w.right + 1 && r.top >= w.top && r.bottom <= w.bottom; }));
        assert.strictEqual(tags.length, 7, label + ': every teammate has called');
        assert.ok(tags.every(Boolean), label + ': initials stay on the wall');
        const after = await page.evaluate(() => [...document.querySelectorAll('.g-pic')].map(p => p.innerHTML.replace(/cm\d+/g, 'cm')));
        const st = await state(page);
        const differs = after.map((s, i) => s !== pics[i] ? i : -1).filter(i => i >= 0);
        assert.deepStrictEqual(differs, st.changed, label + ': exactly the changed portraits differ');
        assert.strictEqual(new Set(after).size, after.length, label + ': still distinct after the change');
        if (vp.height === 700 && d === 2) await page.screenshot({ path: shot('390x700-recall') });
        if (vp.height === 720 && d === 0) await page.screenshot({ path: shot('1280x720-recall') });
        await page.close();
      }
    }
    const page = await open(PHONE, 'seed=2&d=1&stage=1');
    assert.strictEqual((await state(page)).rounds, 2, 'the finale stage plays two walls');
    await page.evaluate(() => { window.__mission.debug.win(); });
    const o = await result(page);
    checkResult(o, 'stage');
    assert.strictEqual(o.r.detail.rounds.length, 2);
    await page.close();
  });

  await step('a team of one: no strip, no initials, score from the player alone', async () => {
    const page = await open({ width: 390, height: 700 }, 'seed=6&d=1&team=1&ts=6');
    assert.ok(await page.locator('.m-team').isHidden(), 'the team strip is hidden');
    await waitPhase(page, 'recall');
    await checkLayout(page, 'solo recall');
    const st = await state(page);
    await page.click('.g-frame[data-i="' + st.changed[0] + '"]');
    await page.waitForTimeout(1500);
    assert.strictEqual(await page.locator('.g-token').count(), 0);
    await page.screenshot({ path: shot('390x700-solo') });
    await page.click('.g-actions .btn.primary:not([hidden])');
    await waitPhase(page, 'truth');
    await page.evaluate(() => { window.__mission.debug.win(); });
    const o = await result(page);
    checkResult(o, 'solo');
    assert.strictEqual(o.r.contributions.length, 1); assert.strictEqual(o.r.contributions[0].id, 'you');
    assert.strictEqual(o.r.score, 1);
    await page.close();
  });

  await step('destroy() leaves nothing behind', async () => {
    const page = await open(DESK, 'seed=1&d=1');
    await page.evaluate(() => { window.__mission.destroy(); });
    await page.waitForTimeout(400);
    assert.strictEqual(await page.locator('.m-wrap').count(), 0);
    assert.strictEqual(await page.evaluate(() => window.__finishCount || 0), 0);
    await page.close();
  });

  await browser.close();
  assert.deepStrictEqual(errors, [], 'no page errors');
  console.log('\nThe Gallery: ' + passed + ' checks passed, no page errors.');
})().catch(async e => { console.error('\nFAILED: ' + (e && e.stack || e)); if (errors.length) console.error(errors); if (browser) await browser.close(); process.exit(1); });
