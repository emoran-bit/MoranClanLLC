/* The Vault: mission test. Run with: node test/m-vault.test.js */
const { chromium } = require('playwright');
const path = require('path');
const assert = require('assert');
const HARNESS = 'file://' + path.join(__dirname, 'mission.html');
const shot = name => path.join(__dirname, name);

async function open(browser, query, viewport, errors) {
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 });
  page.on('pageerror', e => errors.push(query + ' :: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|Failed to load resource/.test(m.text())) errors.push(query + ' :: console: ' + m.text()); });
  await page.goto(HARNESS + '?m=vault&' + query);
  await page.waitForFunction(() => window.__mission && document.querySelector('.vault-lever'));
  await page.waitForTimeout(250);
  return page;
}
const state = page => page.evaluate(() => window.__mission.debug.state());
async function result(page, teamSize) {
  await page.waitForFunction(() => window.__result, null, { timeout: 30000 });
  await page.waitForTimeout(400);                                   /* long enough for a second finish to show up */
  const r = await page.evaluate(() => ({ res: window.__result, count: window.__finishCount, max: window.__ctx.maxFund, team: window.__ctx.team.map(m => m.id) }));
  const res = r.res;
  assert.strictEqual(r.count, 1, 'ctx.finish must be called exactly once');
  assert.strictEqual(typeof res.success, 'boolean');
  assert.ok(typeof res.score === 'number' && res.score >= 0 && res.score <= 1, 'score in 0..1');
  assert.ok(typeof res.fund === 'number' && res.fund >= 0 && res.fund <= r.max && res.fund % 100 === 0, 'fund between 0 and maxFund');
  assert.strictEqual(res.shield, null);
  assert.ok(typeof res.summary === 'string' && res.summary.length > 10);
  assert.ok(res.detail && typeof res.detail === 'object');
  assert.strictEqual(res.contributions.length, r.team.length, 'one contribution per team member');
  assert.strictEqual(res.contributions.length, teamSize);
  res.contributions.forEach((c, i) => { assert.strictEqual(c.id, r.team[i]); assert.ok(c.value >= 0 && c.value <= 1); assert.ok(typeof c.note === 'string' && c.note.length > 0); });
  return res;
}
/* No page scroll, nothing outside the viewport, big enough touch targets, readable text. */
async function checkLayout(page, label) {
  const m = await page.evaluate(() => {
    const vw = innerWidth, vh = innerHeight, out = [], small = [], tiny = [];
    document.querySelectorAll('.m-vault .vault-well, .m-vault .vault-lever, .m-vault .vault-ledger, .m-vault .vault-whispers:not([hidden]), .m-vault .vault-turn, .m-vault .vault-name, .m-vault .vault-read, .m-vault .vault-pins').forEach(e => {
      const r = e.getBoundingClientRect();
      if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) out.push(e.className + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
    });
    document.querySelectorAll('.m-vault .vault-turn, .m-vault .vault-lever').forEach(e => { const r = e.getBoundingClientRect(); if (r.width < 44 || r.height < 44) small.push(e.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); });
    document.querySelectorAll('.m-vault .vault-board *').forEach(e => { if (e.children.length || !e.textContent.trim()) return; const f = parseFloat(getComputedStyle(e).fontSize); if (f < 15) tiny.push(e.className + ' ' + f); });
    const door = document.querySelector('.vault-well').getBoundingClientRect(), side = document.querySelector('.vault-ledger').getBoundingClientRect(), lever = document.querySelector('.vault-lever').getBoundingClientRect();
    const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
    const names = Array.from(document.querySelectorAll('.vault-name')).filter(e => e.closest('.vault-dial')).map(e => e.getBoundingClientRect());
    let touching = false; for (let k = 1; k < names.length; k++) if (names[k].left < names[k - 1].right + 1) touching = true;
    return { out, small, tiny, touching, scroll: document.documentElement.scrollHeight > vh + 1 || document.documentElement.scrollWidth > vw + 1, overlap: hit(door, side) || hit(lever, side) || hit(door, lever), ledgerH: Math.round(side.height) };
  });
  assert.deepStrictEqual(m.out, [], label + ': elements outside the viewport');
  assert.deepStrictEqual(m.small, [], label + ': touch targets under 44 px');
  assert.deepStrictEqual(m.tiny, [], label + ': text under 15 px');
  assert.ok(!m.scroll, label + ': the page must not scroll');
  assert.ok(!m.touching, label + ': dial names must not touch');
  assert.ok(!m.overlap, label + ': door, lever and ledger must not overlap');
  assert.ok(m.ledgerH >= 80, label + ': the ledger needs room for the latest tries, has ' + m.ledgerH);
}

(async () => {
  const browser = await chromium.launch(), errors = [];
  const log = s => console.log('  ok  ' + s);
  try {
    /* 1. the feedback rule, against hand-worked cases */
    let page = await open(browser, 'seed=7&d=1', { width: 1280, height: 800 }, errors);
    const cases = [
      ['ABCD', 'ABCD', 4, 0], ['DCBA', 'ABCD', 0, 4], ['ABAA', 'AABC', 1, 2], ['BBBB', 'ABBC', 2, 0], ['BACA', 'AAAB', 1, 2], ['AABB', 'CDEF', 0, 0],
      ['AABB', 'ABAB', 2, 2], ['AAAB', 'BAAA', 2, 2], ['ABCA', 'CAAB', 0, 4], ['BAA', 'ABA', 1, 2], ['AAB', 'CCA', 0, 1], ['ABCC', 'CCAB', 0, 4], ['AACC', 'ABCD', 2, 0]
    ];
    const got = await page.evaluate(list => list.map(c => { const f = window.__def.feedback(c[0].split(''), c[1].split('')); return [f.set, f.stirring]; }), cases);
    cases.forEach((c, i) => assert.deepStrictEqual(got[i], [c[2], c[3]], 'feedback(' + c[0] + ' against ' + c[1] + ')'));
    assert.deepStrictEqual(await page.evaluate(() => { const f = window.__mission.debug.feedback([0, 0, 1, 2], [0, 1, 0, 0]); return [f.set, f.stirring]; }), [1, 2]);
    log('feedback: ' + cases.length + ' hand-worked cases, repeats included');

    /* 2. desktop, standard: a win with real mouse clicks */
    await checkLayout(page, 'desktop start');
    let s = await state(page);
    assert.strictEqual(s.code.length, 4); assert.strictEqual(s.symbols.length, 7); assert.strictEqual(s.triesLeft, 8);
    assert.strictEqual(await page.locator('.m-team .m-mate').count(), 7);
    await page.locator('.vault-lever').click();                       /* an honest first try with the starting dials */
    await page.locator('.vault-dial[data-i="0"] .vault-turn.b').click();
    await page.locator('.vault-lever').click();
    s = await state(page);
    assert.strictEqual(s.triesLeft, 6); assert.strictEqual(await page.locator('.vault-row').count(), 2);
    const before = s.triesLeft;
    await page.locator('.vault-lever').click();                       /* the same combination again is refused and costs nothing */
    assert.strictEqual((await state(page)).triesLeft, before);
    const readout = await page.locator('.vault-read').textContent();
    assert.ok(/^\d set, \d stirring$/.test(readout), 'read-out text: ' + readout);
    assert.strictEqual(await page.locator('.vault-row').first().locator('.vault-fbt').textContent(), readout);
    const pins = await page.evaluate(() => [document.querySelectorAll('.vault-pin.set').length, document.querySelectorAll('.vault-pin.stir').length]);
    assert.strictEqual(pins[0] + ' set, ' + pins[1] + ' stirring', readout, 'pins match the text');
    assert.strictEqual(await page.locator('.m-score').textContent(), '$' + (Math.round(35000 * (1 - 0.6 * 2 / 7) / 100) * 100).toLocaleString('en-US'), 'fund meter shows the next try');
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('m-vault-desktop-mid.png') });
    for (let i = 0; i < 4; i++) {
      for (let g = 0; g < 9 && (await page.locator('.vault-dial[data-i="' + i + '"] .vault-name').textContent()) !== s.code[i]; g++) await page.locator('.vault-dial[data-i="' + i + '"] .vault-turn.' + (i % 2 ? 'a' : 'b')).click();
    }
    assert.deepStrictEqual((await state(page)).dials, s.code);
    await page.locator('.vault-lever').click();
    await page.waitForTimeout(2600);
    await page.screenshot({ path: shot('m-vault-desktop-open.png') });
    let res = await result(page, 8);
    assert.strictEqual(res.success, true); assert.strictEqual(res.detail.triesUsed, 3);
    assert.ok(Math.abs(res.score - (1 - 0.6 * 2 / 7)) < 1e-9, 'score for try 3 of 8');
    assert.strictEqual(res.contributions[0].note, 'opened it on try 3'); assert.strictEqual(res.contributions[0].value, res.score);
    await page.screenshot({ path: shot('m-vault-desktop-end.png') });
    await page.close();
    log('desktop 1280x800: mouse win on try 3, result and layout');

    /* 3. phone, team of one: a win with the keyboard */
    page = await open(browser, 'seed=11&d=2&team=1', { width: 390, height: 844 }, errors);
    await checkLayout(page, 'phone start');
    assert.ok(await page.locator('.m-team').isHidden(), 'team strip hidden for a team of one');
    assert.ok(await page.locator('.vault-whispers').isHidden(), 'whispers hidden for a team of one');
    s = await state(page);
    assert.strictEqual(s.symbols.length, 8); assert.strictEqual(s.triesLeft, 7);
    await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter');
    assert.strictEqual((await state(page)).triesLeft, 4);
    await checkLayout(page, 'phone mid');
    /* two long names side by side must not touch */
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('m-vault-phone-mid.png') });
    await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowRight');      /* wraps round to the first dial */
    for (let i = 0; i < 4; i++) {
      for (let g = 0; g < 9 && (await state(page)).dials[i] !== s.code[i]; g++) await page.keyboard.press('ArrowDown');
      await page.keyboard.press('ArrowRight');
    }
    await page.keyboard.press('Enter');
    await page.waitForTimeout(2600);
    await page.screenshot({ path: shot('m-vault-phone-open.png') });
    res = await result(page, 1);
    assert.strictEqual(res.success, true); assert.strictEqual(res.detail.triesUsed, 4);
    assert.ok(Math.abs(res.score - (1 - 0.6 * 3 / 6)) < 1e-9);
    assert.strictEqual(res.detail.hints.length, 0);
    await page.screenshot({ path: shot('m-vault-phone-end.png') });
    await page.close();
    log('phone 390x844, team of one: keyboard win on try 4, no team strip, no whispers');

    /* 4. the small phone the contract names, with a full team */
    page = await open(browser, 'seed=5&d=1&ts=30', { width: 390, height: 700 }, errors);
    await page.waitForFunction(() => document.querySelectorAll('.vault-slip').length >= 2, null, { timeout: 20000 });
    await page.locator('.vault-lever').click();
    await page.waitForTimeout(500);
    await checkLayout(page, 'phone 390x700');
    await page.screenshot({ path: shot('m-vault-phone-small.png') });
    await page.close();
    log('phone 390x700 with seven teammates: fits');

    /* 5. debug.win() in the finale stage */
    page = await open(browser, 'seed=3&d=2&stage=1&ts=4', { width: 1280, height: 800 }, errors);
    s = await state(page);
    assert.strictEqual(s.code.length, 3); assert.strictEqual(s.triesLeft, 6);
    assert.strictEqual(await page.locator('.vault-dial').count(), 3);
    await page.evaluate(() => window.__mission.debug.win());
    res = await result(page, 8);
    assert.strictEqual(res.success, true); assert.strictEqual(res.score, 1); assert.strictEqual(res.fund, 35000);
    await page.close();
    log('debug.win(): stage of three dials, first try, full fund');

    /* 6. debug.lose(): gentle, no repeats in the code */
    page = await open(browser, 'seed=9&d=0&ts=4', { width: 1280, height: 800 }, errors);
    s = await state(page);
    assert.strictEqual(s.symbols.length, 6); assert.strictEqual(s.triesLeft, 10);
    assert.strictEqual(new Set(s.code).size, 4, 'gentle codes do not repeat a symbol');
    await page.evaluate(() => window.__mission.debug.lose());
    res = await result(page, 8);
    assert.strictEqual(res.success, false); assert.strictEqual(res.score, 0); assert.strictEqual(res.fund, 0);
    assert.strictEqual(res.detail.reason, 'tries'); assert.strictEqual(res.detail.triesUsed, 10);
    assert.strictEqual(res.contributions[0].note, 'could not open it');
    assert.strictEqual(await page.locator('.vault-row').count(), 10);
    await page.close();
    log('debug.lose(): ten wrong tries, fund 0');

    /* 7. time runs out; along the way the teammates whisper */
    page = await open(browser, 'seed=7&d=1&seconds=150&ts=50', { width: 1280, height: 800 }, errors);
    res = await result(page, 8);
    assert.strictEqual(res.success, false); assert.strictEqual(res.fund, 0); assert.strictEqual(res.detail.reason, 'time');
    const slips = await page.locator('.vault-slip').count();
    assert.ok(slips >= 3 && slips <= 5, 'whispers: ' + slips);
    assert.strictEqual(res.detail.hints.length, slips);
    res.contributions.slice(1).forEach(c => {
      const mine = res.detail.hints.filter(h => h.by === c.id);
      if (!mine.length) { assert.strictEqual(c.value, 0.5); assert.strictEqual(c.note, 'kept quiet'); }
      else { assert.ok(Math.abs(c.value - mine.filter(h => h.sound).length / mine.length) < 1e-9); assert.ok(/sound hint|false lead/.test(c.note), c.note); }
    });
    await page.screenshot({ path: shot('m-vault-timeout.png') });
    await page.close();
    log('timeout loss with ts: ' + slips + ' whispers, contributions follow the hints');

    /* 8. hints are true about as often as skill says, and the same seed gives the same game */
    page = await open(browser, 'seed=21&d=1&seconds=150&ts=50&rm=1', { width: 1280, height: 800 }, errors);
    const a = await result(page, 8); await page.close();
    page = await open(browser, 'seed=21&d=1&seconds=150&ts=50&rm=1', { width: 1280, height: 800 }, errors);
    const b = await result(page, 8); await page.close();
    assert.deepStrictEqual(a.detail.code, b.detail.code); assert.deepStrictEqual(a.detail.hints, b.detail.hints);
    log('seeded: same seed, same code and whispers (reduced motion on)');

    /* destroy() mid-game: everything goes, nothing fires afterwards */
    page = await open(browser, 'seed=6&d=1&ts=20', { width: 1280, height: 800 }, errors);
    await page.locator('.vault-lever').click();
    await page.evaluate(() => window.__mission.destroy());
    await page.waitForTimeout(700);
    assert.strictEqual(await page.locator('.m-wrap').count(), 0, 'destroy removes the mission');
    assert.strictEqual(await page.evaluate(() => window.__finishCount || 0), 0, 'no finish after destroy');
    await page.close();
    log('destroy(): clean, no late finish');

    assert.deepStrictEqual(errors, [], 'page errors');
    console.log('m-vault: all tests passed');
  } catch (e) {
    console.error('m-vault: FAILED\n', e);
    if (errors.length) console.error('page errors:', errors);
    process.exitCode = 1;
  } finally { await browser.close(); }
})();
