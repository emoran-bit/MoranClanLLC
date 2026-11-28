/* The Cipher: end-to-end checks in a real browser.
   Run: node test/m-cipher.test.js   (screenshots are written next to this file as m-cipher-*.png) */
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');

const PAGE = 'file://' + path.join(__dirname, 'mission.html');
const shot = name => path.join(__dirname, 'm-cipher-' + name + '.png');
const DESK = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
const errors = [];
let browser, passed = 0;

async function open(viewport, query) {
  const page = await browser.newPage({ viewport });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());   /* the harness works offline with fallback serif fonts */
  await page.goto(PAGE + '?m=cipher&' + query);
  await page.waitForFunction(() => window.__mission && window.__mission.debug);
  return page;
}
const state = page => page.evaluate(() => window.__mission.debug.state());
const result = async page => { await page.waitForFunction(() => window.__result, null, { timeout: 30000 }); return page.evaluate(() => ({ r: window.__result, n: window.__finishCount, max: window.__ctx.maxFund, team: window.__ctx.team.map(t => t.id) })); };
const letters = s => s.replace(/[^A-Z]/g, '').length;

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
}
/* Nothing scrolls, every control is on screen and big enough to tap. */
async function checkLayout(page, label) {
  const m = await page.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
    return {
      vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight,
      shift: document.querySelector('.c-root').scrollLeft + document.querySelector('.c-root').scrollTop,
      stage: box(document.querySelector('.m-stage')), sheet: box(document.querySelector('.c-sheet')), scroll: box(document.querySelector('.c-scroll')),
      keys: [...document.querySelectorAll('.c-key')].map(box), hint: box(document.querySelector('.c-hint .btn')),
      tiles: [...document.querySelectorAll('.c-tile')].map(box), words: [...document.querySelectorAll('.c-word')].map(box),
      font: [...document.querySelectorAll('.c-ct,.c-pt,.c-f b,.c-f i,.c-key span')].map(e => parseFloat(getComputedStyle(e).fontSize)),
      sugg: [...document.querySelectorAll('.c-sugg-item')].filter(e => e.offsetParent).map(e => [...e.querySelectorAll('button')].map(box))
    };
  });
  assert.ok(m.sw <= m.vw && m.sh <= m.vh, label + ': the page must not scroll');
  assert.strictEqual(m.shift, 0, label + ': the desk never slides out of place');
  assert.strictEqual(m.keys.length, 27, label + ': A to Z and a clear key');
  m.keys.forEach(k => assert.ok(k.w >= 40 && k.h >= 44 && k.x >= 0 && k.r <= m.vw + 0.5 && k.b <= m.stage.b + 1, label + ': brass keys at least 40x44 and on screen (' + k.w.toFixed(1) + 'x' + k.h + ')'));
  assert.ok(m.hint.h >= 44 && m.hint.b <= m.stage.b + 1 && m.hint.r <= m.vw, label + ': hint button on screen');
  assert.ok(m.sheet.y >= m.stage.y - 1 && m.sheet.x >= m.stage.x - 1 && m.sheet.r <= m.stage.r + 1, label + ': parchment inside the stage');
  m.words.forEach(w => assert.ok(w.x >= m.scroll.x && w.r <= m.scroll.r + 0.5, label + ': no word is cut off or broken across lines'));
  m.tiles.forEach(t => assert.ok(t.w >= 24 && t.h >= 40, label + ': tiles are readable'));
  assert.ok(Math.min.apply(null, m.font) >= 15, label + ': text is at least 15px');
  m.sugg.forEach(row => row.forEach(b => assert.ok(b.h >= 44 && b.r <= m.vw, label + ': suggestion buttons tappable')));
  return m;
}
async function step(name, fn) { await fn(); passed++; console.log('ok   ' + name); }

(async () => {
  browser = await chromium.launch();

  await step('the messages and the cipher', async () => {
    const page = await open(DESK, 'seed=1&d=1');
    const lists = await page.evaluate(() => window.__def.messages);
    assert.ok(lists.long.length >= 12 && lists.short.length >= 6);
    lists.long.forEach(s => assert.ok(letters(s) >= 60 && letters(s) <= 95 && /^[A-Z ]+$/.test(s), 'long message length: ' + s));
    lists.short.forEach(s => assert.ok(letters(s) >= 30 && letters(s) <= 45 && /^[A-Z ]+$/.test(s), 'short message length: ' + s));
    assert.strictEqual(new Set(lists.long.concat(lists.short)).size, lists.long.length + lists.short.length);
    for (const [q, pool, given] of [['seed=1&d=0', 'long', 5], ['seed=2&d=1', 'long', 3], ['seed=3&d=2', 'long', 1], ['seed=4&d=2&stage=1', 'short', 5]]) {
      const p2 = await open(DESK, q), st = await state(p2);
      assert.ok(lists[pool].includes(st.plain), q + ': message comes from the ' + pool + ' list');
      Object.keys(st.map).forEach(c => assert.notStrictEqual(st.map[c], c, 'no letter stands for itself'));
      assert.strictEqual(new Set(Object.values(st.map)).size, 26);
      assert.strictEqual(st.cipher.split('').map(c => c === ' ' ? ' ' : st.map[c]).join(''), st.plain, 'the map decodes the cipher');
      assert.strictEqual(st.locked.length, given, q + ': letters given at the start');
      st.locked.forEach(c => assert.strictEqual(st.assigned[c], st.map[c]));
      const count = c => st.cipher.split(c).length - 1, least = Math.min.apply(null, st.locked.map(count));
      st.order.filter(c => !st.locked.includes(c)).forEach(c => assert.ok(count(c) <= least, 'the given letters are the most frequent'));
      assert.strictEqual(await p2.locator('.c-tile.lock').count(), st.locked.reduce((n, c) => n + count(c), 0), 'sealed tiles carry the wax dot');
      const tally = await p2.locator('.c-f i').allTextContents();
      assert.deepStrictEqual(tally.map(Number), tally.map(Number).slice().sort((a, b) => b - a), 'the tally runs from most to least frequent');
      assert.strictEqual(tally.length, st.order.length);
      await p2.close();
    }
    await page.close();
  });

  await step('win with real mouse and keyboard at 1280x800', async () => {
    const page = await open(DESK, 'seed=7&d=1&seconds=240');
    await checkLayout(page, '1280x800');
    let st = await state(page);
    const open0 = st.order.filter(c => !st.locked.includes(c));
    const a = open0[0], b = open0[1];
    /* selecting a tile highlights every tile with that cipher letter */
    await page.locator('.c-tile[data-c="' + b + '"]').first().click();
    assert.strictEqual(await page.locator('.c-tile.sel').count(), st.cipher.split(b).length - 1);
    assert.strictEqual((await state(page)).selected, b);
    /* typing assigns everywhere and moves on to the next unsolved letter */
    const wrongLetter = st.map[a];
    await page.keyboard.press(wrongLetter.toLowerCase());
    st = await state(page);
    assert.strictEqual(st.assigned[b], wrongLetter);
    assert.deepStrictEqual(await page.locator('.c-tile[data-c="' + b + '"] .c-pt').allTextContents(), Array(st.cipher.split(b).length - 1).fill(wrongLetter));
    assert.notStrictEqual(st.selected, b, 'selection moved on');
    assert.strictEqual(st.assigned[st.selected], '', 'to an unsolved letter');
    assert.ok(await page.locator('.c-key[data-k="' + wrongLetter + '"]').evaluate(e => e.classList.contains('used')), 'a used letter is struck through on the brass keys');
    /* assigning the same plain letter elsewhere moves it */
    await page.locator('.c-tile[data-c="' + a + '"]').first().click();
    await page.keyboard.press(wrongLetter);
    st = await state(page);
    assert.strictEqual(st.assigned[a], wrongLetter); assert.strictEqual(st.assigned[b], '', 'never two cipher letters with the same guess');
    /* Backspace clears; arrows and Tab move between distinct letters */
    await page.locator('.c-tile[data-c="' + a + '"]').first().click();
    await page.keyboard.press('Backspace');
    assert.strictEqual((await state(page)).assigned[a], '');
    await page.keyboard.press('ArrowRight');
    assert.strictEqual((await state(page)).selected, open0[1]);
    await page.keyboard.press('ArrowLeft');
    assert.strictEqual((await state(page)).selected, a);
    await page.keyboard.press('Tab');
    assert.strictEqual((await state(page)).selected, open0[1]);
    await page.keyboard.press('Shift+Tab');
    assert.strictEqual((await state(page)).selected, a);
    /* a sealed letter cannot be reused */
    const sealed = st.map[st.locked[0]];
    await page.keyboard.press(sealed);
    assert.strictEqual((await state(page)).assigned[a], '');
    /* the hint reveals and locks the selected letter and costs 8% */
    const worth = () => page.locator('.m-score').textContent().then(t => +t.replace(/[^0-9]/g, ''));
    const w0 = await worth();
    assert.ok(/2,800/.test(await page.locator('.c-hint .btn').textContent()), 'the hint button shows its cost');
    await page.locator('.c-tile[data-c="' + a + '"]').first().click();
    await page.click('.c-hint .btn');
    st = await state(page);
    assert.strictEqual(st.assigned[a], st.map[a]); assert.ok(st.locked.includes(a)); assert.strictEqual(st.hints, 1);
    const w1 = await worth();
    assert.ok(w0 - w1 >= 2700 && w0 - w1 <= 3200, 'a hint takes 8% off what solving now would earn (' + w0 + ' to ' + w1 + ')');
    /* fill everything but swap two letters: play continues and the note counts the wrong ones */
    const rest = st.order.filter(c => !st.locked.includes(c));
    const x = rest[0], y = rest[1];
    for (const c of rest) {
      await page.locator('.c-tile[data-c="' + c + '"]').first().click();
      await page.keyboard.press(c === x ? st.map[y] : c === y ? st.map[x] : st.map[c]);
    }
    assert.strictEqual(await page.evaluate(() => window.__result), undefined, 'a wrong reading does not end the mission');
    assert.ok(/2 letters are wrong/.test(await page.locator('.m-note').textContent()));
    await page.screenshot({ path: shot('1280-mid') });
    await page.locator('.c-tile[data-c="' + x + '"]').first().click();
    await page.keyboard.press(st.map[x]);
    await page.locator('.c-tile[data-c="' + y + '"]').first().click();
    await page.keyboard.press(st.map[y]);
    await checkLayout(page, '1280x800 solved');
    const o = await result(page);
    checkResult(o, 'keyboard win');
    assert.strictEqual(o.r.success, true);
    assert.ok(o.r.score >= 0.3 && o.r.score <= 0.92, 'score follows time left and hints: ' + o.r.score);
    const left = o.r.detail.timeLeft;
    assert.ok(Math.abs(o.r.score - Math.max(0.3, Math.min(1, 0.55 + 0.45 * left / 240 - 0.08))) < 1e-9, 'the score formula');
    await page.screenshot({ path: shot('1280-end') });
    await page.close();
  });

  await step('touch play on the brass keys and suggestions at 390x844', async () => {
    const page = await open(PHONE, 'seed=7&d=1&seconds=240&ts=10');
    await checkLayout(page, '390x844');
    let st = await state(page);
    const first = st.selected;
    assert.ok(first && !st.locked.includes(first), 'an unsolved letter is selected from the start');
    await page.click('.c-key[data-k="' + st.map[first] + '"]');
    st = await state(page);
    assert.strictEqual(st.assigned[first], st.map[first]);
    const second = st.selected;
    await page.click('.c-key[data-k="' + st.map[first] + '"]');
    st = await state(page);
    assert.strictEqual(st.assigned[second], st.map[first]); assert.strictEqual(st.assigned[first], '', 'tapping a struck-through key moves the letter');
    await page.locator('.c-tile[data-c="' + second + '"]').first().click();
    await page.click('.c-key[data-k="DEL"]');
    assert.strictEqual((await state(page)).assigned[second], '', 'the clear key clears');
    /* teammates speak up */
    await page.waitForFunction(() => window.__mission.debug.state().suggestions.length >= 2, null, { timeout: 30000 });
    await page.evaluate(() => { window.__paused = true; });
    st = await state(page);
    const s0 = st.suggestions[0];
    assert.ok(!st.locked.includes(s0.cipher) && /^[A-Z]$/.test(s0.plain));
    assert.strictEqual(await page.locator('.c-sugg-item:visible').count(), 1, 'a phone shows one suggestion at a time');
    assert.ok((await page.locator('.c-sugg-item:visible .c-sugg-text').textContent()).includes(s0.cipher + ' is ' + s0.plain));
    await checkLayout(page, '390x844 with a suggestion');
    await page.screenshot({ path: shot('390-mid') });
    await page.locator('.c-sugg-item:visible .btn').first().click();          /* Accept */
    let st2 = await state(page);
    assert.strictEqual(st2.assigned[s0.cipher], s0.plain, 'accepting assigns the letter');
    assert.ok(!st2.locked.includes(s0.cipher), 'without locking it');
    assert.strictEqual(st2.suggestions.length, st.suggestions.length - 1);
    await page.locator('.c-sugg-item:visible .btn.quiet').click();           /* Dismiss */
    assert.strictEqual((await state(page)).suggestions.length, st.suggestions.length - 2);
    const strip = await page.locator('.m-mate-val').allTextContents();
    assert.ok(strip.some(t => /1 idea/.test(t)), 'the team strip counts suggestions: ' + strip.join('|'));
    await page.evaluate(() => { window.__paused = false; window.__mission.debug.win(); });
    const o = await result(page);
    checkResult(o, 'debug.win phone');
    assert.strictEqual(o.r.success, true);
    assert.ok(o.r.score >= 0.55 && o.r.score <= 1);
    assert.strictEqual(o.r.detail.right, o.r.detail.letters);
    await page.screenshot({ path: shot('390-end') });
    await page.close();
  });

  for (const [vp, tag] of [[DESK, '1280x800'], [PHONE, '390x844']]) {
    await step('debug.win() ' + tag, async () => {
      const page = await open(vp, 'seed=12&d=2');
      await page.evaluate(() => { window.__mission.debug.win(); });
      const o = await result(page);
      checkResult(o, 'debug.win');
      assert.strictEqual(o.r.success, true); assert.ok(o.r.score > 0.99, 'an instant solve earns everything');
      assert.strictEqual(o.r.fund, o.max);
      await page.close();
    });
    await step('debug.lose() ' + tag, async () => {
      const page = await open(vp, 'seed=13&d=1');
      const st = await state(page);
      await page.evaluate(() => { window.__mission.debug.lose(); });
      const o = await result(page);
      checkResult(o, 'debug.lose');
      assert.strictEqual(o.r.success, false);
      assert.ok(Math.abs(o.r.score - 0.35 * st.locked.length / st.order.length) < 1e-9, 'part share for the letters that were right');
      await page.close();
    });
    await step('running out of time ' + tag, async () => {
      const page = await open(vp, 'seed=14&d=0&seconds=150&ts=300');
      const o = await result(page);
      checkResult(o, 'timeout');
      assert.strictEqual(o.r.success, false); assert.ok(o.r.score <= 0.35);
      assert.strictEqual(o.r.detail.solved, false);
      assert.ok(/time/i.test(o.r.summary), 'the summary says time ran out');
      assert.strictEqual(o.r.contributions.filter(c => c.id !== 'you').length, 7);
      await page.close();
    });
  }

  await step('layout at 1280x720 and 390x700, every long message', async () => {
    for (const vp of [{ width: 1280, height: 720 }, { width: 390, height: 700 }]) {
      for (let seed = 1; seed <= 6; seed++) {
        const page = await open(vp, 'seed=' + seed * 7 + '&d=' + seed % 3 + (seed === 6 ? '&stage=1' : ''));
        await checkLayout(page, vp.width + 'x' + vp.height + ' seed ' + seed * 7);
        if (vp.width === 1280) assert.ok(await page.evaluate(() => { const s = document.querySelector('.c-scroll'); return s.scrollHeight <= s.clientHeight + 1; }), 'on a desktop the whole message shows without scrolling');
        if (seed === 1) await page.screenshot({ path: shot(vp.width + 'x' + vp.height) });
        await page.close();
      }
    }
    /* on a small phone a long message scrolls inside the sheet and the selected letter stays in view */
    const page = await open({ width: 390, height: 700 }, 'seed=7&d=2');
    const st = await state(page);
    for (const c of st.order.filter(x => !st.locked.includes(x))) {
      await page.keyboard.press(st.map[c] === 'A' ? 'B' : 'A');
      await page.keyboard.press('Backspace');
      await page.keyboard.press('ArrowRight');
      const seen = await page.evaluate(() => { const box = document.querySelector('.c-scroll').getBoundingClientRect(); return [...document.querySelectorAll('.c-tile.sel')].some(t => { const r = t.getBoundingClientRect(); return r.top >= box.top - 1 && r.bottom <= box.bottom + 1; }); });
      assert.ok(seen, 'the selected letter is visible inside the sheet');
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && scrollY === 0), 'the page itself never scrolls');
    await page.close();
  });

  await step('a team of one: no strip, no suggestions, score from the player alone', async () => {
    const page = await open({ width: 390, height: 700 }, 'seed=6&d=1&team=1&seconds=150&ts=20');
    assert.ok(await page.locator('.m-team').isHidden(), 'the team strip is hidden');
    await checkLayout(page, 'solo');
    await page.waitForTimeout(3500);             /* well past the time the first suggestion would have come */
    assert.ok(await page.locator('.c-sugg').isHidden(), 'no suggestions panel without teammates');
    assert.strictEqual((await state(page)).suggestions.length, 0);
    await page.screenshot({ path: shot('390x700-solo') });
    await page.evaluate(() => { window.__mission.debug.win(); });
    const o = await result(page);
    checkResult(o, 'solo');
    assert.strictEqual(o.r.success, true); assert.strictEqual(o.r.contributions.length, 1); assert.strictEqual(o.r.contributions[0].id, 'you');
    await page.close();
    const p2 = await open(DESK, 'seed=6&d=1&team=1');
    assert.ok(await p2.locator('.c-sugg').isHidden());
    await checkLayout(p2, 'solo desktop');
    await p2.screenshot({ path: shot('1280-solo') });
    await p2.close();
  });

  await step('hints alone can finish it, at the floor score; destroy() leaves nothing behind', async () => {
    const page = await open(DESK, 'seed=21&d=2');
    for (let i = 0; i < 30 && !(await page.evaluate(() => window.__mission.debug.state().finished)); i++) await page.click('.c-hint .btn');
    const o = await result(page);
    checkResult(o, 'all hints');
    assert.strictEqual(o.r.success, true); assert.ok(Math.abs(o.r.score - 0.3) < 1e-9, 'never below 0.3 once solved');
    await page.close();
    const p2 = await open(DESK, 'seed=1&d=1');
    await p2.evaluate(() => { window.__mission.destroy(); });
    await p2.waitForTimeout(300);
    assert.strictEqual(await p2.locator('.m-wrap').count(), 0);
    assert.strictEqual(await p2.evaluate(() => window.__finishCount || 0), 0);
    await p2.close();
  });

  await browser.close();
  assert.deepStrictEqual(errors, [], 'no page errors');
  console.log('\nThe Cipher: ' + passed + ' checks passed, no page errors.');
})().catch(async e => { console.error('\nFAILED: ' + (e && e.stack || e)); if (errors.length) console.error(errors); if (browser) await browser.close(); process.exit(1); });
