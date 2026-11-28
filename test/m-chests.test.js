/* The Chests: browser tests.   Run:  node test/m-chests.test.js
   Web fonts are blocked so the run needs no network (set CASTLE_FONT_DIR to a folder of cached fonts to use them). */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');

const HARNESS = 'file://' + path.join(__dirname, 'mission.html');
const DESKTOP = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
const FONT_DIR = process.env.CASTLE_FONT_DIR;
const shot = name => path.join(__dirname, name);

async function open(browser, query, viewport) {
  const page = await browser.newPage({ viewport });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, route => {
    const file = FONT_DIR && path.join(FONT_DIR, /googleapis/.test(route.request().url()) ? 'fonts.css' : path.basename(new URL(route.request().url()).pathname));
    if (file && fs.existsSync(file)) route.fulfill({ contentType: /\.css$/.test(file) ? 'text/css' : 'font/woff2', body: fs.readFileSync(file) }); else route.abort();
  });
  await page.goto(HARNESS + '?m=chests&' + query);
  await page.waitForFunction(() => window.__mission && window.__mission.debug && document.querySelectorAll('.ch-chest').length === 8);
  return { page, errors };
}
const state = page => page.evaluate(() => window.__mission.debug.state());
const ready = (page, chamber) => page.waitForFunction(c => { const s = window.__mission.debug.state(); return s.phase === 'over' || ((s.phase === 'play' || s.phase === 'choice') && (c == null || s.chamber === c)); }, chamber == null ? null : chamber, { timeout: 15000 });
const result = async (page, timeout) => { await page.waitForFunction(() => window.__result, null, { timeout: timeout || 30000 }); return page.evaluate(() => ({ res: window.__result, count: window.__finishCount, max: window.__ctx.maxFund, team: window.__ctx.team.length })); };
const dollars = s => +s.replace(/[^0-9]/g, '');

function checkShape(r) {
  const res = r.res;
  assert.strictEqual(r.count, 1, 'finish is called exactly once');
  assert.strictEqual(typeof res.success, 'boolean');
  assert(res.score >= 0 && res.score <= 1, 'score in 0..1');
  assert(Number.isFinite(res.fund) && res.fund >= 0 && res.fund <= r.max, 'fund within 0..maxFund');
  assert(res.shield === null || typeof res.shield === 'string');
  assert(Array.isArray(res.contributions) && res.contributions.length === r.team, 'one contribution per team member');
  res.contributions.forEach(c => { assert(typeof c.id === 'string'); assert(c.value >= 0 && c.value <= 1); assert(typeof c.note === 'string' && c.note.length > 0); });
  assert(typeof res.summary === 'string' && res.summary.length > 10);
  assert(res.detail && typeof res.detail === 'object' && typeof res.detail.tookShield === 'boolean');
}
async function layoutOk(page, cols) {
  const m = await page.evaluate(() => { const s = document.querySelector('.m-stage').getBoundingClientRect(), r = e => e.getBoundingClientRect(); return { sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, s, chests: Array.from(document.querySelectorAll('.ch-chest')).map(r), bank: r(document.querySelector('.ch-bank')), risk: r(document.querySelector('.ch-risk')), lines: r(document.querySelector('.ch-lines')) }; });
  assert(m.sw <= m.iw && m.sh <= m.ih, 'no page scrolling');
  for (const b of m.chests.concat([m.bank, m.risk, m.lines])) assert(b.left >= m.s.left - 1 && b.right <= m.s.right + 1 && b.top >= m.s.top - 1 && b.bottom <= m.s.bottom + 1, 'everything fits inside the stage');
  m.chests.forEach(b => assert(b.width >= 44 && b.height >= 44, 'chests are big enough to tap'));
  assert(m.bank.height >= 44, 'the bank button is big enough to tap');
  assert.strictEqual(new Set(m.chests.map(b => Math.round(b.left))).size, cols, 'chests are laid out in ' + cols + ' columns');
  assert(Math.max.apply(null, m.chests.map(b => b.bottom)) <= m.bank.top + 1, 'the bank button sits under the chests');
}
/* Click every gold chest of the current chamber with the mouse, then bank if the chamber is still open. */
async function clearChamber(page, c, onSecond) {
  await ready(page, c);
  const items = (await state(page)).chambers[c];
  let opened = 0, risk = 0;
  for (let k = 0; k < items.length; k++) {
    if (items[k].kind !== 'gold') continue;
    await page.locator('.ch-chest').nth(k).click();
    await page.waitForFunction(o => { const s = window.__mission.debug.state(); return s.chamber !== o.c || s.phase === 'play' || s.phase === 'over' || s.phase === 'between'; }, { c });
    risk += items[k].amount;
    const st = await state(page);
    if (st.chamber === c && st.phase === 'play') assert.strictEqual(dollars(await page.locator('.ch-risk b').textContent()), risk, 'the at-risk amount follows the gold found');
    if (++opened === 2 && onSecond) await onSecond();
  }
  const st = await state(page);
  if (st.chamber === c && st.phase === 'play') await page.locator('.ch-bank').click();
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('desktop: a win with the mouse, every gold chest and every chamber banked', async browser => {
  const { page, errors } = await open(browser, 'seed=7&d=1&seconds=240&ts=3', DESKTOP);
  const st = await state(page);
  assert.deepStrictEqual(st.chambers.map(c => c.filter(i => i.kind === 'snare').length), [2, 2, 3]);
  assert.strictEqual(st.chambers.reduce((n, c) => n + c.filter(i => i.kind === 'shield').length, 0), 1, 'exactly one shield');
  assert(st.shieldChamber === 1 || st.shieldChamber === 2, 'the shield is in the second or third chamber');
  assert.strictEqual(st.chambers[st.shieldChamber].filter(i => i.kind === 'shield').length, 1);
  assert.strictEqual(st.chambers.reduce((n, c) => n + c.reduce((m, i) => m + i.amount, 0), 0), 35000, 'the gold adds up to the most the mission can pay');
  assert.strictEqual(await page.locator('.ch-bank').isDisabled(), true, 'nothing to bank before a chest is open');
  assert.strictEqual(await page.locator('.ch-arch').count(), 3);
  await layoutOk(page, 4);
  await clearChamber(page, 0, async () => {
    assert.strictEqual(await page.locator('.ch-bank').isDisabled(), false);
    assert(/say|says/.test(await page.locator('.ch-say').textContent()), 'the teammates give their advice in a sentence');
    const vals = await page.locator('.m-mate-val').allTextContents();
    assert.strictEqual(vals.length, 7); vals.forEach(v => assert(v === 'bank' || v === 'more'));
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot('m-chests-desktop-mid.png') });
  });
  await clearChamber(page, 1); await clearChamber(page, 2);
  await page.waitForFunction(() => document.querySelector('.m-plate'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot('m-chests-desktop-end.png') });
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, true); assert.strictEqual(r.res.score, 1); assert.strictEqual(r.res.fund, 35000);
  assert.strictEqual(r.res.shield, null); assert.strictEqual(r.res.detail.tookShield, false);
  assert.strictEqual(r.res.contributions.find(c => c.id === 'you').note, 'banked three chambers');
  r.res.contributions.filter(c => c.id !== 'you').forEach(c => assert(c.note === 'urged caution' || c.note === 'urged risk'));
  assert.deepStrictEqual(errors, []);
});

test('desktop: arrow keys move the cursor and Enter opens; B banks', async browser => {
  const { page, errors } = await open(browser, 'seed=7&d=1&seconds=240', DESKTOP);
  const st = await state(page), gold = st.chambers[0].findIndex((it, k) => it.kind === 'gold' && k % 4 > 0 && k < 4);
  for (let k = 0; k < gold; k++) await page.keyboard.press('ArrowRight');
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.i), String(gold), 'the cursor is a real focus');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__mission.debug.state().phase === 'play');
  let now = await state(page);
  assert.strictEqual(now.chambers[0][gold].open, true); assert.strictEqual(now.atRisk, st.chambers[0][gold].amount);
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
  assert.strictEqual(await page.evaluate(() => document.activeElement.className.includes('ch-bank')), true, 'down from the bottom row reaches the bank button');
  await page.keyboard.press('Enter');
  await ready(page, 1);
  now = await state(page);
  assert.strictEqual(now.banked, st.chambers[0][gold].amount); assert.strictEqual(now.ends[0], 'bank');
  assert.strictEqual(dollars(await page.locator('.m-score').textContent()), now.banked, 'the Fund meter shows what is banked');
  assert.deepStrictEqual(errors, []);
});

test('phone, team of one: debug.win on a two-column layout', async browser => {
  const { page, errors } = await open(browser, 'seed=4&d=1&seconds=240&team=1', PHONE);
  await layoutOk(page, 2);
  assert.strictEqual(await page.locator('.m-team').isVisible(), false, 'no team strip for a team of one');
  const st = await state(page), g = st.chambers[0].findIndex(it => it.kind === 'gold');
  await page.locator('.ch-chest').nth(g).tap().catch(() => page.locator('.ch-chest').nth(g).click());
  await page.waitForFunction(() => window.__mission.debug.state().phase === 'play');
  await page.waitForTimeout(600);
  await layoutOk(page, 2);
  await page.screenshot({ path: shot('m-chests-phone-mid.png') });
  await page.evaluate(() => { window.__mission.debug.win(); });
  await page.waitForFunction(() => document.querySelector('.m-plate'), null, { timeout: 30000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot('m-chests-phone-end.png') });
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, true); assert.strictEqual(r.res.score, 1);
  assert.strictEqual(r.res.contributions.length, 1); assert.strictEqual(r.res.contributions[0].value, r.res.score);
  assert.deepStrictEqual(errors, []);
});

test('desktop: debug.lose springs a snare first in every chamber', async browser => {
  const { page, errors } = await open(browser, 'seed=12&d=2&seconds=240', DESKTOP);
  assert.deepStrictEqual((await state(page)).chambers.map(c => c.filter(i => i.kind === 'snare').length), [3, 3, 4]);
  await page.evaluate(() => { window.__mission.debug.lose(); });
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, false); assert.strictEqual(r.res.score, 0); assert.strictEqual(r.res.fund, 0);
  assert.strictEqual(r.res.contributions.find(c => c.id === 'you').note, 'sprang three snares');
  assert.deepStrictEqual(errors, []);
});

test('phone: time running out loses what is at risk (ts)', async browser => {
  const { page, errors } = await open(browser, 'seed=7&d=1&seconds=150&ts=40', PHONE);
  const st = await state(page), g = st.chambers[0].findIndex(it => it.kind === 'gold');
  await page.locator('.ch-chest').nth(g).click();
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, false); assert.strictEqual(r.res.detail.timedOut, true);
  assert.strictEqual(r.res.fund, 0); assert.strictEqual(r.res.detail.lost, st.chambers[0][g].amount);
  assert(/ran out of time/.test(r.res.contributions.find(c => c.id === 'you').note));
  assert.deepStrictEqual(errors, []);
});

for (const take of [true, false]) {
  test('the shield chest: ' + (take ? 'take it and forfeit the chamber' : 'leave it and play on'), async browser => {
    const { page, errors } = await open(browser, 'seed=7&d=1&seconds=300&ts=3&team=' + (take ? 8 : 1), take ? DESKTOP : PHONE);
    const st = await state(page), sc = st.shieldChamber, items = st.chambers[sc], sk = items.findIndex(i => i.kind === 'shield'), gk = items.findIndex(i => i.kind === 'gold');
    for (let c = 0; c < sc; c++) await clearChamber(page, c);
    await ready(page, sc);
    await page.locator('.ch-chest').nth(gk).click();
    await page.waitForFunction(() => window.__mission.debug.state().phase === 'play');
    await page.locator('.ch-chest').nth(sk).click();
    await page.waitForFunction(() => window.__mission.debug.state().phase === 'choice');
    await page.waitForTimeout(450);
    assert.strictEqual(await page.locator('.ch-choice').isVisible(), true);
    await page.screenshot({ path: shot('m-chests-' + (take ? 'desktop' : 'phone') + '-shield.png') });
    await page.locator(take ? '.ch-take' : '.ch-leave').click();
    if (take) {
      await page.waitForFunction(() => window.__mission.debug.state().phase !== 'choice');
      const now = await state(page);
      assert.strictEqual(now.tookShield, true); assert.strictEqual(now.ends[sc], 'shield'); assert.strictEqual(now.atRisk, 0);
      await page.evaluate(() => { window.__mission.debug.win(); });
      const r = await result(page);
      checkShape(r);
      assert.strictEqual(r.res.shield, 'you'); assert.strictEqual(r.res.detail.tookShield, true);
      assert(/took the shield/.test(r.res.contributions.find(c => c.id === 'you').note));
      assert(r.res.detail.chambers[sc].lost === items[gk].amount && r.res.detail.chambers[sc].banked === 0, 'the gold at risk in that chamber is forfeit');
    } else {
      await page.waitForFunction(() => window.__mission.debug.state().phase === 'play');
      const now = await state(page);
      assert.strictEqual(now.chambers[sc][sk].sealed, true); assert.strictEqual(now.atRisk, items[gk].amount, 'the gold at risk is kept');
      await page.locator('.ch-chest').nth(sk).click();
      assert.strictEqual((await state(page)).chambers[sc][sk].open, false, 'a sealed chest stays shut');
      await page.evaluate(() => { window.__mission.debug.win(); });
      const r = await result(page);
      checkShape(r);
      assert.strictEqual(r.res.shield, null); assert.strictEqual(r.res.detail.tookShield, false); assert.strictEqual(r.res.score, 1);
    }
    assert.deepStrictEqual(errors, []);
  });
}

test('gentle, stage mode and a snare with gold at risk', async browser => {
  const a = await open(browser, 'seed=2&d=0', DESKTOP), b = await open(browser, 'seed=2&d=1&stage=1&ts=3', PHONE);
  assert.deepStrictEqual((await state(a.page)).chambers.map(c => c.filter(i => i.kind === 'snare').length), [2, 2, 2]);
  const sb = await state(b.page);
  assert.strictEqual(sb.chambers.length, 1); assert.strictEqual(sb.chambers[0].filter(i => i.kind === 'shield').length, 0); assert.strictEqual(sb.chambers[0].filter(i => i.kind === 'snare').length, 2);
  assert.strictEqual(await b.page.locator('.ch-arches').isVisible(), false);
  const g = sb.chambers[0].findIndex(i => i.kind === 'gold'), s = sb.chambers[0].findIndex(i => i.kind === 'snare');
  await b.page.locator('.ch-chest').nth(g).click();
  await b.page.waitForFunction(() => window.__mission.debug.state().phase === 'play');
  await b.page.locator('.ch-chest').nth(s).click();
  await b.page.waitForFunction(() => window.__mission.debug.state().phase === 'between');
  await b.page.waitForTimeout(500);
  await b.page.screenshot({ path: shot('m-chests-phone-snare.png') });
  const r = await result(b.page);
  checkShape(r);
  assert.strictEqual(r.res.success, false); assert.strictEqual(r.res.fund, 0); assert.strictEqual(r.res.detail.lost, sb.chambers[0][g].amount);
  assert.deepStrictEqual(a.errors.concat(b.errors), []);
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const t of tests) {
    const began = Date.now();
    try { await t.fn(browser); console.log('ok    ' + t.name + '  (' + (Date.now() - began) + ' ms)'); }
    catch (e) { failed++; console.log('FAIL  ' + t.name + '\n      ' + (e && e.stack || e)); }
    for (const c of browser.contexts()) await c.close();
  }
  await browser.close();
  console.log(failed ? failed + ' of ' + tests.length + ' failed' : 'all ' + tests.length + ' passed');
  process.exit(failed ? 1 : 0);
})();
