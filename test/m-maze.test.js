/* The Hedge Maze: browser tests.   Run:  node test/m-maze.test.js
   Web fonts are blocked so the run needs no network (set CASTLE_FONT_DIR to a folder of cached fonts to use them). */
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), assert = require('assert');

const HARNESS = 'file://' + path.join(__dirname, 'mission.html');
const DESKTOP = { width: 1280, height: 800 }, PHONE = { width: 390, height: 844 };
const FONT_DIR = process.env.CASTLE_FONT_DIR;
const N = 1, E = 2, S = 4, W = 8, DX = { 1: 0, 2: 1, 4: 0, 8: -1 }, DY = { 1: -1, 2: 0, 4: 1, 8: 0 };
const KEY = { 1: 'ArrowUp', 2: 'ArrowRight', 4: 'ArrowDown', 8: 'ArrowLeft' };
const turn = (m, rot) => rot === 1 ? ((m >> 1) | (m << 3)) & 15 : rot === 2 ? ((m << 1) | (m >> 3)) & 15 : m;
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
  await page.goto(HARNESS + '?m=maze&' + query);
  await page.waitForFunction(() => window.__mission && window.__mission.debug && window.__mission.debug.state().view);
  return { page, errors };
}
const state = page => page.evaluate(() => window.__mission.debug.state());
const result = async (page, timeout) => { await page.waitForFunction(() => window.__result, null, { timeout: timeout || 30000 }); return page.evaluate(() => ({ res: window.__result, count: window.__finishCount, max: window.__ctx.maxFund, team: window.__ctx.team.length })); };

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
  assert(res.detail && typeof res.detail === 'object');
}
/* Shortest path through the whole maze, as a list of directions. */
function route(st, from, to) {
  const idx = p => p.y * st.cols + p.x, prev = new Map([[idx(from), null]]), queue = [from];
  while (queue.length) {
    const p = queue.shift();
    if (p.x === to.x && p.y === to.y) break;
    for (const d of [N, E, S, W]) if (st.open[idx(p)] & d) { const q = { x: p.x + DX[d], y: p.y + DY[d] }; if (!prev.has(idx(q))) { prev.set(idx(q), { p, d }); queue.push(q); } }
  }
  const out = [];
  for (let at = to; prev.get(idx(at)); at = prev.get(idx(at)).p) out.unshift(prev.get(idx(at)).d);
  return out;
}
/* Walk with real key presses, one cell at a time. */
async function walk(page, dirs) {
  let st = await state(page);
  const pos = { x: st.pos.x, y: st.pos.y };
  for (const d of dirs) {
    pos.x += DX[d]; pos.y += DY[d];
    await page.keyboard.press(KEY[turn(d, st.view.rot)]);
    await page.waitForFunction(p => { const s = window.__mission.debug.state(); return (s.pos.x === p.x && s.pos.y === p.y && !s.moving) || s.phase !== 'play'; }, pos, { timeout: 5000 });
  }
}
async function noOverflow(page) {
  const m = await page.evaluate(() => { const c = document.querySelector('.mz-frame').getBoundingClientRect(), p = document.querySelector('.mz-pad').getBoundingClientRect(), i = document.querySelector('.mz-info').getBoundingClientRect(), s = document.querySelector('.m-stage').getBoundingClientRect(); return { i, sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight, c, p, s, keys: Array.from(document.querySelectorAll('.mz-key')).map(k => k.getBoundingClientRect().width) }; });
  assert(m.sw <= m.iw && m.sh <= m.ih, 'no page scrolling');
  for (const r of [m.c, m.p, m.i]) assert(r.left >= m.s.left - 1 && r.right <= m.s.right + 1 && r.top >= m.s.top - 1 && r.bottom <= m.s.bottom + 1, 'the maze, the pad and the plaque fit inside the stage');
  assert(m.p.top >= m.c.bottom - 1 || m.p.left >= m.c.right - 1, 'the pad does not cover the maze');
  m.keys.forEach(w => assert(w >= 48, 'pad buttons are at least 48 px'));
}

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

test('desktop: a win by keyboard, with a click and the pad on the way', async browser => {
  const { page, errors } = await open(browser, 'seed=7&d=1&seconds=240', DESKTOP);
  let st = await state(page);
  assert.deepStrictEqual([st.cols, st.rows, st.total], [13, 11, 12]);
  assert(st.shieldAt, 'a shield is in the maze');
  assert.strictEqual(await page.locator('.m-team .m-mate').count(), 7);
  await noOverflow(page);
  /* click-to-walk: the first cell of the way to the nearest coin is lit, so a click walks there */
  const coin = st.coins.map(c => ({ c, r: route(st, st.pos, c) })).sort((a, b) => a.r.length - b.r.length)[0];
  const first = { x: st.pos.x + DX[coin.r[0]], y: st.pos.y + DY[coin.r[0]] }, pt = await page.evaluate(p => window.__mission.debug.point(p.x, p.y), first);
  await page.mouse.click(pt.x, pt.y);
  await page.waitForFunction(p => { const s = window.__mission.debug.state(); return s.pos.x === p.x && s.pos.y === p.y && !s.moving; }, first);
  /* the pad: hold the button that points at the next open cell */
  st = await state(page);
  const d2 = route(st, st.pos, coin.c)[0], btn = page.locator('.mz-key[data-d="' + turn(d2, st.view.rot) + '"]'), box = await btn.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.waitForFunction(p => { const s = window.__mission.debug.state(); return s.pos.x !== p.x || s.pos.y !== p.y; }, st.pos);
  await page.mouse.up();
  await page.waitForFunction(() => !window.__mission.debug.state().moving);
  /* keys the rest of the way: the coin, then the gate */
  st = await state(page);
  await walk(page, route(st, st.pos, coin.c));
  st = await state(page);
  assert(st.carried >= 1 && st.coinsLeft <= 11, 'walking over a coin picks it up');
  assert.notStrictEqual(await page.locator('.m-score').textContent(), '$0', 'the Fund meter moves with the gold carried');
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot('m-maze-desktop-mid.png') });
  await walk(page, route(st, st.pos, st.gate));
  await page.waitForFunction(() => document.querySelector('.m-plate'));
  assert.strictEqual(await page.locator('.m-plate h3').textContent(), 'You are out');
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot('m-maze-desktop-end.png') });
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, true);
  const me = r.res.contributions.find(c => c.id === 'you');
  assert(/^banked \d+ of 12$/.test(me.note) && me.value > 0, 'the human banked what was carried');
  assert.deepStrictEqual(errors, []);
});

test('phone, team of one: debug.win, and the score comes from the human alone', async browser => {
  const { page, errors } = await open(browser, 'seed=11&d=1&seconds=240&team=1', PHONE);
  await noOverflow(page);
  assert.strictEqual(await page.locator('.m-team').isVisible(), false, 'no team strip for a team of one');
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot('m-maze-phone-mid.png') });
  await page.evaluate(() => { window.__mission.debug.win(); });
  await page.waitForFunction(() => document.querySelector('.m-plate'), null, { timeout: 15000 });
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot('m-maze-phone-end.png') });
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, true);
  assert.strictEqual(r.res.contributions.length, 1);
  assert(r.res.detail.carried >= 1, 'debug.win picks up coins on the way');
  assert(Math.abs(r.res.score - r.res.detail.carried / 12) < 1e-9, 'score is the human\'s coins over the total');
  assert.strictEqual(r.res.shield, null);
  assert.deepStrictEqual(errors, []);
});

test('phone, team of one: the shield is picked up by walking onto it', async browser => {
  const { page, errors } = await open(browser, 'seed=5&d=0&seconds=300&team=1&rm=1', PHONE);
  let st = await state(page);
  assert.deepStrictEqual([st.cols, st.rows, st.total], [11, 9, 10]);
  assert.strictEqual(st.rival, null, 'nobody else can take it');
  await walk(page, route(st, st.pos, st.shieldAt));
  st = await state(page);
  assert.strictEqual(st.shieldAt, null); assert.strictEqual(st.shieldBy, 'you');
  assert.strictEqual(await page.locator('.mz-shield span').textContent(), 'The shield is yours.');
  await walk(page, route(st, st.pos, st.gate));
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, true); assert.strictEqual(r.res.shield, 'you');
  assert.deepStrictEqual(errors, []);
});

test('desktop: debug.lose closes the gate and the human banks nothing', async browser => {
  const { page, errors } = await open(browser, 'seed=3&d=1&seconds=240&ts=4', DESKTOP);
  await page.evaluate(() => { window.__mission.debug.lose(); });
  await page.waitForFunction(() => document.querySelector('.m-plate'));
  assert.strictEqual(await page.locator('.m-plate h3').textContent(), 'The gate has closed');
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, false);
  const me = r.res.contributions.find(c => c.id === 'you');
  assert.strictEqual(me.value, 0); assert.strictEqual(me.note, 'did not get out');
  assert.deepStrictEqual(errors, []);
});

test('phone: running out of time is a loss (ts)', async browser => {
  const { page, errors } = await open(browser, 'seed=9&d=1&seconds=150&ts=60', PHONE);
  const r = await result(page);
  checkShape(r);
  assert.strictEqual(r.res.success, false);
  assert.strictEqual(r.res.detail.reachedGate, false);
  const st = await state(page);
  st.mates.forEach(m => assert(m.state === 'done' || m.state === 'out', 'every teammate is settled'));
  assert.deepStrictEqual(errors, []);
});

test('the rival reaches the shield first when the seed says so', async browser => {
  let found = null;
  for (let seed = 1; seed <= 12 && !found; seed++) {
    const { page, errors } = await open(browser, 'seed=' + seed + '&d=1&seconds=200&ts=50', DESKTOP);
    const st = await state(page);
    if (!st.rival) { await page.close(); continue; }
    found = seed;
    await page.waitForFunction(() => !window.__mission.debug.state().shieldAt, null, { timeout: 15000 });
    assert.strictEqual((await state(page)).shieldBy, st.rival.id);
    assert.strictEqual(await page.locator('.mz-shield span').textContent(), 'Someone has already been here.');
    const r = await result(page);
    checkShape(r);
    assert.strictEqual(r.res.shield, st.rival.id);
    assert.deepStrictEqual(errors, []);
    await page.close();
  }
  assert(found, 'at least one of twelve seeds has a rival');
});

test('sizes by difficulty and stage mode; the same seed gives the same maze', async browser => {
  const a = await open(browser, 'seed=21&d=2', DESKTOP), b = await open(browser, 'seed=21&d=2', PHONE), c = await open(browser, 'seed=21&stage=1&ts=3', DESKTOP);
  const sa = await state(a.page), sb = await state(b.page), sc = await state(c.page);
  assert.deepStrictEqual([sa.cols, sa.rows, sa.total], [17, 13, 14]);
  assert.deepStrictEqual(sa.open, sb.open); assert.deepStrictEqual(sa.coins, sb.coins); assert.deepStrictEqual(sa.shieldAt, sb.shieldAt);
  await noOverflow(a.page); await noOverflow(b.page);
  assert.deepStrictEqual([sc.cols, sc.rows, sc.total, sc.shieldAt], [9, 7, 6, null]);
  await c.page.evaluate(() => { window.__mission.debug.win(); });
  const r = await result(c.page);
  checkShape(r);
  assert.strictEqual(r.res.success, true); assert.strictEqual(r.res.shield, null);
  assert.deepStrictEqual(a.errors.concat(b.errors, c.errors), []);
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
