/* The Lantern Garden: rules tests. Run with `node test/lantern.test.js` (LANTERN_SEEDS=60 for a longer sweep). */
'use strict';
const path = require('path');
require(path.join(__dirname, '../public/js/core/ns.js'));
require(path.join(__dirname, '../public/js/shared/registry.js'));
const def = require(path.join(__dirname, '../public/js/shared/lantern.js'));
const { BOTS } = require(path.join(__dirname, 'shared-harness.js'));
const C = globalThis.CASTLE, R = def.rules, L = def.lib;

let passed = 0, failed = 0;
const fails = [];
function ok(cond, msg) { if (cond) passed++; else { failed++; if (fails.length < 40) fails.push(msg); } }
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', wanted ' + JSON.stringify(b) + ')'); }
function section(name, fn) { const f0 = failed, t = Date.now(); fn(); console.log((failed === f0 ? 'ok   ' : 'FAIL ') + name + '  (' + (Date.now() - t) + ' ms)'); }
const J = x => JSON.stringify(x);
const clone = x => JSON.parse(JSON.stringify(x));
const seatsOf = (n, long) => Array.from({ length: n }, (_, i) => ({ id: (long ? 'seat-7f3a9c-' : 's') + (i + 1), name: 'Player' + (i + 1) }));
const mk = (n, o) => R.init(Object.assign({ seats: seatsOf(n), seed: 7, difficulty: 1, assist: {}, t0: 10, seconds: 300, max: 6000, practice: false }, o));
const advance = (st, t) => { for (;;) { const nx = R.next(st); if (nx == null || nx > t) break; R.tick(st, nx); } };
const openCell = ch => ch !== '#' && ch !== 'T';
const dark = st => { st.lamps = st.lamps.map(l => Object.assign({}, l, { x: 0, y: st.H - 1 })); return st; }; // put every lantern in a corner of the bottom hedge, lighting nothing
function stepTo(st, x, y, tx, ty) { for (let k = 0; k < 4; k++) if (x + L.DX[k] === tx && y + L.DY[k] === ty) return L.DKEY[k]; return null; }
/* A full game played by the harness bots, which see only pub and their own priv. */
function botGame(o, hook) {
  const seats = o.seats || seatsOf(o.n, o.long);
  let st = R.init({ seats, seed: o.seed, difficulty: o.difficulty == null ? 1 : o.difficulty, assist: o.assist || {}, t0: 3, seconds: o.seconds || 300, max: 6000, practice: !!o.practice, shield: !!o.shield });
  const rnd = C.rng(o.seed + 99), board = {}, mem = seats.map(() => ({ careless: o.careless == null ? 0.02 : o.careless })), at = seats.map((_, i) => 3 + i * 0.05), log = [];
  let t = 0;
  while (!R.done(st, t)) {
    t = Math.round((t + 0.05) * 100) / 100;
    advance(st, t);
    if (o.roundTrip) st = clone(st);
    const pub = R.pub(st, t);
    seats.forEach((s, i) => {
      if (t < at[i]) return;
      at[i] = t + (o.pace || 0.4) + rnd() * 0.2;
      const a = BOTS.lantern(def, pub, R.priv(st, s.id, t), mem[i], t, board, rnd);
      if (a) { const r = R.input(st, s.id, a, t); log.push([t, s.id, a, r.ok]); }
    });
    if (hook) hook(st, t, seats);
  }
  R.tick(st, t);
  return { st, t, log, seats };
}

/* ------------------------------------------------------------------ */
section('the definition is complete and registered', () => {
  eq(C.shared.get('lantern'), def, 'registered');
  eq(def.code, 'M07', 'code'); eq(def.players.min, 2, 'min'); eq(def.players.max, 16, 'max');
  ok(Array.isArray(def.brief) && def.brief.length <= 4 && def.brief.every(s => typeof s === 'string' && s.length < 170), 'brief is at most four short lines');
  ok(/whole penalty/.test(def.brief.join(' ')), 'the brief declares the penalty');
  ok(def.briefFor({ shield: true }).some(s => /shield/i.test(s)) && !def.briefFor({}).some(s => /shield/i.test(s)), 'the shield rule is declared only when it is on');
  for (let n = 2; n <= 16; n++) { const j = def.jobs(n); ok(Array.isArray(j) && j.length >= 2 && j.every(x => x.key && x.label && x.what), 'jobs(' + n + ')'); }
  ok(typeof def.tv.mount === 'function' && typeof def.phone.mount === 'function', 'views');
});

const SEEDS = +process.env.LANTERN_SEEDS || 16;
section('every garden is solvable: 2..16 players, difficulty 0..2, ' + SEEDS + ' seeds each', () => {
  for (let n = 2; n <= 16; n++) for (let d = 0; d <= 2; d++) for (let seed = 1; seed <= SEEDS; seed++) {
    const shield = (seed + d) % 2 === 0;
    const st = mk(n, { seed: seed * 7919 + n, difficulty: d, shield });
    const tag = 'n=' + n + ' d=' + d + ' seed=' + seed + ': ';
    const [W, H] = n <= 6 ? [13, 7] : n <= 10 ? [15, 8] : [17, 9];
    eq(st.W, W, tag + 'width'); eq(st.H, H, tag + 'height');
    eq(st.per, [3.2, 2.6, 2.0][d], tag + 'period');
    eq(st.lamps.length, Math.max(3, Math.min(6, Math.ceil(n / 2) + 1)), tag + 'lantern count');
    eq(st.caches.length, n + 3 + (shield ? 1 : 0), tag + 'chest count');
    ok(st.gates.length >= 1 && st.gates.length <= 3 && st.gates.length <= Math.max(1, Math.floor(n / 3)), tag + 'gate count ' + st.gates.length);
    eq(st.caches.filter(c => c.kind === 2).length, shield ? 1 : 0, tag + 'one shield chest');
    eq(st.caches.filter(c => c.kind === 1).length, st.gates.length, tag + 'one rich chest per gate');
    eq(st.total, st.caches.reduce((s, c) => s + (c.kind === 2 ? 0 : c.left), 0), tag + 'total pieces');
    const home = [];
    for (let x = 0; x < W; x++) if (st.g[H - 1][x] === 'h') home.push((H - 1) * W + x);
    ok(home.length >= 3, tag + 'gatehouse');
    ok(st.P.every(p => st.g[p.y][p.x] === 'h'), tag + 'everyone starts in the gatehouse');
    /* every open square, chest and winch can be walked to with every gate shut */
    const dist = L.bfs(W, H, (x, y) => openCell(st.g[y][x]) && st.g[y][x] !== 'x', home);
    let reach = true;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (openCell(st.g[y][x]) && st.g[y][x] !== 'x' && dist[y * W + x] < 0) reach = false;
    ok(reach, tag + 'every open square is reachable');
    ok(st.caches.every(c => st.g[c.y][c.x] === '.' && dist[c.y * W + c.x] >= 4), tag + 'chests on plain squares, away from the gatehouse');
    ok(st.gates.every(q => st.g[q.y][q.x] === 'x' && st.g[q.wy][q.wx] === '.' && dist[q.wy * W + q.wx] >= 0 && !st.caches.some(c => c.x === q.wx && c.y === q.wy)), tag + 'gates and winches');
    ok(new Set(st.caches.map(c => c.y * W + c.x)).size === st.caches.length, tag + 'chests on different squares');
    /* each lantern has at least two directions that light something, and never repeats a direction */
    st.lamps.forEach((l, i) => {
      eq(st.g[l.y][l.x], 'T', tag + 'tower square');
      ok(l.pat.length >= 2 && l.pat.every((dd, k) => dd !== l.pat[(k + 1) % l.pat.length] && L.ray(st.g, W, H, l.x, l.y, dd).length >= 2), tag + 'lantern ' + i + ' pattern');
    });
    /* the timed check: every chest can be fetched and brought home unseen at three squares a beat, gates shut */
    ok(L.solvable(st.g.map(r => r.split('')), W, H, st.lamps, st.caches, home), tag + 'timed solvability');
    /* and independently: no chest is lit in every beat */
    const cyc = st.lamps.reduce((a, l) => { const g = (p, q) => q ? g(q, p % q) : p; return a * l.pat.length / g(a, l.pat.length); }, 1);
    ok(st.caches.every(c => { for (let p = 0; p < cyc; p++) if (!L.litMap(st.g, W, H, st.lamps.map(l => [l.x, l.y, l.pat[p % l.pat.length]]))[c.y * W + c.x]) return true; return false; }), tag + 'no chest is always lit');
  }
  const p = mk(5, { practice: true, seconds: 45, shield: true });
  eq(p.lamps.length, 1, 'practice: one lantern'); eq(p.caches.length, 2, 'practice: two chests'); eq(p.gates.length, 0, 'practice: no gates'); eq(p.sh, null, 'practice: no shield');
  ok(p.W < 13 && p.H < 7, 'practice: a small garden'); eq(p.max, 0, 'practice: nothing at stake');
});

section('determinism: identical inputs give identical state, also through JSON', () => {
  const a = mk(6, { seed: 4242, shield: true }), b = mk(6, { seed: 4242, shield: true });
  eq(J(a), J(b), 'same seed, same garden');
  ok(J(mk(6, { seed: 4243, shield: true })) !== J(a), 'another seed, another garden');
  const g1 = botGame({ n: 6, seed: 31, shield: true });
  let A = R.init({ seats: g1.seats, seed: 31, difficulty: 1, assist: {}, t0: 3, seconds: 300, max: 6000, practice: false, shield: true });
  let B = clone(A);
  let same = true, results = true;
  g1.log.forEach(([t, id, act, was], i) => {
    advance(A, t); advance(B, t);
    const ra = R.input(A, id, act, t), rb = R.input(B, id, act, t);
    if (ra.ok !== was || rb.ok !== was) results = false;
    if (i % 7 === 0) B = clone(B);                  // saved and restored mid-game
    if (i % 50 === 0 && J(A) !== J(B)) same = false;
  });
  advance(A, g1.t); advance(B, g1.t); R.tick(A, g1.t); R.tick(B, g1.t);
  ok(results, 'replayed inputs are accepted and refused exactly as before');
  ok(same && J(A) === J(B), 'the replay through JSON matches step for step');
  eq(J(A), J(g1.st), 'the replay ends in the same state as the original game');
  eq(J(R.result(A)), J(R.result(g1.st)), 'and the same result');
  eq(J(botGame({ n: 6, seed: 31, shield: true, roundTrip: true }).st), J(g1.st), 'a game saved as JSON every tick is the same game');
});

section('a good run succeeds, an idle run fails, and the money is right', () => {
  const g = botGame({ n: 4, seed: 7, careless: 0 });
  const r = R.result(g.st);
  eq(g.st.banked, g.st.total, 'careful bots bank every piece'); eq(r.fund, 6000, 'a perfect run earns exactly max'); eq(r.success, true, 'success'); eq(r.score, 1, 'score 1');
  ok(g.st.endT < g.st.end, 'the mission ends when the last piece is banked');
  eq(g.st.P.reduce((s, p) => s + p.b, 0), g.st.banked, 'personal counts add up');
  ok(r.contributions.length === 4 && r.contributions.every(c => c.value >= 0 && c.value <= 1 && typeof c.note === 'string'), 'contributions');
  ok(typeof r.summary === 'string' && r.facts.length >= 2 && r.facts.every(f => typeof f === 'string'), 'summary and facts');
  eq(r.shield, null, 'no shield without the shield option');
  /* a short run: partly done */
  const h = botGame({ n: 4, seed: 7, careless: 0, seconds: 40 }), rh = R.result(h.st);
  ok(h.st.banked > 0 && h.st.banked < h.st.total, 'a short run is partly done (' + h.st.banked + ' of ' + h.st.total + ')');
  eq(rh.fund, Math.round(6000 * h.st.banked / h.st.total), 'each piece is worth max / pieces');
  eq(rh.success, h.st.banked / h.st.total >= 0.6, 'success is 60 percent of the pieces');
  /* idle */
  const st = mk(4);
  advance(st, 400); R.tick(st, 400);
  ok(R.done(st, 400) && st.over, 'time runs out'); eq(st.endT, 310, 'at t0 + seconds');
  const ri = R.result(st);
  eq(ri.fund, 0, 'idle: no money'); eq(ri.success, false, 'idle: failed'); eq(ri.score, 0, 'idle: score 0');
  ok(ri.contributions.every(c => c.value === 0), 'idle: no contributions');
  ok(/Nobody was seen/.test(ri.facts.join(' ')), 'idle: facts say what happened');
  /* success threshold exactly */
  const s2 = mk(4); s2.banked = Math.ceil(s2.total * 0.6); eq(R.result(s2).success, true, '60 percent is a success');
  s2.banked = Math.ceil(s2.total * 0.6) - 1; eq(R.result(s2).success, false, 'less is not');
  /* practice scores nothing */
  const p = botGame({ n: 4, seed: 7, practice: true, seconds: 45 }), rp = R.result(p.st);
  eq(rp.fund, 0, 'practice: no money'); eq(rp.success, false, 'practice: not a success or a failure that counts'); ok(/Practice/.test(rp.summary), 'practice summary');
  /* the shield is taken only by the player who was asked and said yes */
  let took = 0, asked = 0;
  for (let seed = 1; seed <= 6; seed++) {
    const s = botGame({ n: 4, seed, shield: true });
    const rs = R.result(s.st);
    if (s.st.sh.open) asked++;
    if (rs.shield) { took++; ok(s.st.ids.indexOf(rs.shield) === s.st.sh.taken, 'shield holder is a seat'); }
    ok(!/shield/i.test(rs.facts.join(' ') + rs.summary), 'the public result never mentions the shield');
  }
  ok(asked >= 3, 'the shield chest gets opened (' + asked + ' of 6)');
});

section('illegal inputs are refused and change nothing', () => {
  const st = dark(mk(4, { shield: true }));
  const t = 12; R.tick(st, t);
  const refuse = (id, act, tt, why) => { const before = J(st); let r; try { r = R.input(st, id, act, tt); } catch (e) { r = { threw: e.message }; } ok(r && r.ok === false && typeof r.why === 'string', why + ': refused ' + J(r)); eq(J(st), before, why + ': nothing changed'); };
  refuse('nobody', { a: 'move', d: 'n' }, t, 'wrong seat');
  refuse(undefined, { a: 'move', d: 'n' }, t, 'no seat');
  refuse('s1', null, t, 'null action'); refuse('s1', 'move', t, 'string action'); refuse('s1', {}, t, 'empty action');
  refuse('s1', { a: 'move' }, t, 'no direction'); refuse('s1', { a: 'move', d: 'x' }, t, 'bad direction'); refuse('s1', { a: 'move', d: 1 }, t, 'numeric direction');
  refuse('s1', { a: 'move', d: ['n'] }, t, 'array direction'); refuse('s1', { a: 'fly', d: 'n' }, t, 'unknown action');
  refuse('s1', { a: 'shield', take: true }, t, 'shield when not asked'); refuse('s1', { a: 'move', d: 'n' }, NaN, 'bad time'); refuse('s1', { a: 'move', d: 'n' }, '12', 'string time');
  refuse('s1', { a: 'move', d: 's' }, t, 'off the board');
  /* into a hedge: s1 starts on the first gatehouse square, with hedge to the west */
  eq(st.g[st.P[0].y][st.P[0].x - 1], '#', 'hedge beside the gatehouse');
  refuse('s1', { a: 'move', d: 'w' }, t, 'through a hedge');
  /* too fast */
  eq(R.input(st, 's1', { a: 'move', d: 'n' }, t).ok, true, 'a legal move');
  refuse('s1', { a: 'move', d: 's' }, t + 0.1, 'too fast (0.10 s)'); refuse('s1', { a: 'move', d: 's' }, t + 0.21, 'too fast (0.21 s)');
  eq(R.input(st, 's1', { a: 'move', d: 's' }, t + 0.22).ok, true, 'allowed again after 0.22 s');
  eq(R.input(st, 's2', { a: 'move', d: 'n' }, t + 0.22).ok, true, 'another seat is not held up by it');
  /* into a lantern tower and through a shut gate */
  const s3 = dark(mk(4)); R.tick(s3, 12);
  const q = s3.gates[0];
  let from = null;
  for (let k = 0; k < 4; k++) { const x = q.x - L.DX[k], y = q.y - L.DY[k]; if (x >= 0 && y >= 0 && x < s3.W && y < s3.H && openCell(s3.g[y][x])) from = { x, y, d: L.DKEY[k] }; }
  s3.P[0].x = from.x; s3.P[0].y = from.y;
  const b3 = J(s3), r3 = R.input(s3, 's1', { a: 'move', d: from.d }, 12);
  ok(r3.ok === false && J(s3) === b3, 'through a shut gate: refused, nothing changed');
  const s4 = mk(4); R.tick(s4, 12);
  const l = s4.lamps[0];
  let f4 = null;
  for (let k = 0; k < 4; k++) { const x = l.x - L.DX[k], y = l.y - L.DY[k]; if (x >= 0 && y >= 0 && x < s4.W && y < s4.H && openCell(s4.g[y][x]) && s4.g[y][x] !== 'x') f4 = { x, y, d: L.DKEY[k] }; }
  s4.P[0].x = f4.x; s4.P[0].y = f4.y;
  const b4 = J(s4), r4 = R.input(s4, 's1', { a: 'move', d: f4.d }, 12);
  ok(r4.ok === false && J(s4) === b4, 'into a lantern tower: refused, nothing changed');
  /* before the start and after the end */
  const s5 = mk(4), b5 = J(s5);
  ok(R.input(s5, 's1', { a: 'move', d: 'n' }, 5).ok === false && J(s5) === b5, 'before the start: refused, nothing changed');
  advance(s5, 400); R.tick(s5, 400);
  const b6 = J(s5);
  ok(R.input(s5, 's1', { a: 'move', d: 'n' }, 400).ok === false && J(s5) === b6, 'after the end: refused, nothing changed');
  const s6 = mk(4); s6.banked = s6.total; s6.over = true; s6.endT = 50;
  const b7 = J(s6);
  ok(R.input(s6, 's1', { a: 'move', d: 'n' }, 51).ok === false && J(s6) === b7, 'after every piece is banked: refused, nothing changed');
  /* a seat can only answer its own shield question */
  const s7 = dark(mk(4, { shield: true })); R.tick(s7, 12);
  s7.sh.ask = 2; s7.sh.open = true;
  const b8 = J(s7);
  ok(R.input(s7, 's1', { a: 'shield', take: true }, 12).ok === false && J(s7) === b8, 'answering another seat\'s shield question: refused');
  ok(R.input(s7, 's3', { a: 'shield', take: 'yes' }, 12).ok === false && J(s7) === b8, 'a malformed answer: refused');
  eq(R.input(s7, 's3', { a: 'shield', take: true }, 12).ok, true, 'the asked seat takes it'); eq(R.result(s7).shield, 's3', 'result.shield');
  ok(R.input(s7, 's3', { a: 'shield', take: false }, 13).ok === false, 'and cannot answer twice');
  const s8 = dark(mk(4, { shield: true })); R.tick(s8, 12); s8.sh.ask = 1;
  R.input(s8, 's2', { a: 'shield', take: false }, 12); eq(R.result(s8).shield, null, 'left: nobody holds it');
});

section('carrying: one piece at a time, banked at the gatehouse', () => {
  const st = dark(mk(4)); R.tick(st, 12);
  const c = st.caches.find(k => k.kind === 0), ci = st.caches.indexOf(c), W = st.W, H = st.H;
  let nb = null;
  for (let k = 0; k < 4; k++) { const x = c.x - L.DX[k], y = c.y - L.DY[k]; if (x >= 0 && y >= 0 && x < W && y < H && st.g[y][x] === '.') nb = { x, y, d: L.DKEY[k], back: L.DKEY[(k + 2) % 4] }; }
  st.P[0].x = nb.x; st.P[0].y = nb.y;
  const had = c.left;
  eq(R.input(st, 's1', { a: 'move', d: nb.d }, 12).ok, true, 'step onto the chest');
  eq(st.P[0].c, ci, 'now carrying'); eq(c.left, had - 1, 'the chest has one less');
  R.input(st, 's1', { a: 'move', d: nb.back }, 12.3); R.input(st, 's1', { a: 'move', d: nb.d }, 12.6);
  eq(c.left, had - 1, 'cannot take a second piece while carrying'); eq(st.P[0].c, ci, 'still carrying one');
  /* walk it home along a shortest path */
  const homeCells = []; for (let x = 0; x < W; x++) if (st.g[H - 1][x] === 'h') homeCells.push((H - 1) * W + x);
  const dist = L.bfs(W, H, (x, y) => openCell(st.g[y][x]) && st.g[y][x] !== 'x', homeCells);
  let t = 13, guard = 0;
  while (st.g[st.P[0].y][st.P[0].x] !== 'h' && guard++ < 80) {
    const p = st.P[0];
    for (let k = 0; k < 4; k++) { const x = p.x + L.DX[k], y = p.y + L.DY[k]; if (x >= 0 && y >= 0 && x < W && y < H && dist[y * W + x] >= 0 && dist[y * W + x] < dist[p.y * W + p.x]) { R.input(st, 's1', { a: 'move', d: L.DKEY[k] }, t); break; } }
    t += 0.25;
  }
  eq(st.banked, 1, 'banked on reaching the gatehouse'); eq(st.P[0].b, 1, 'credited to the carrier'); eq(st.P[0].c, -1, 'hands empty again');
  const pb = R.pub(st, t); eq(pb.bank, 1, 'pub shows it'); ok(pb.ev.some(e => e[1] === 'bank' && e[2] === 0), 'and announces it');
  eq(R.result(st).fund, Math.round(6000 / st.total), 'one piece is worth max / pieces');
  /* players may share a square */
  const s2 = dark(mk(4)); R.tick(s2, 12);
  s2.P[1].x = s2.P[0].x; s2.P[1].y = s2.P[0].y;
  eq(R.input(s2, 's1', { a: 'move', d: 'n' }, 12).ok, true, 'first into the square'); eq(R.input(s2, 's2', { a: 'move', d: 'n' }, 12).ok, true, 'second into the same square');
  ok(s2.P[0].x === s2.P[1].x && s2.P[0].y === s2.P[1].y, 'they share it');
});

section('being seen costs exactly what the briefing says', () => {
  /* find a lantern and a square it will light at its next turn but does not light now */
  const setup = o => {
    const st = mk(4, o); R.tick(st, 10);
    const l = st.lamps[0], cells = L.ray(st.g, st.W, st.H, l.x, l.y, l.pat[1]).filter(c => st.g[(c - c % st.W) / st.W][c % st.W] === '.');
    const now = L.litMap(st.g, st.W, st.H, st.lamps.map(q => [q.x, q.y, q.pat[0]]));
    const nxt = L.litMap(st.g, st.W, st.H, st.lamps.map(q => [q.x, q.y, q.pat[1 % q.pat.length]]));
    const cell = cells.find(c => !now[c] && nxt[c]);
    return { st, x: cell % st.W, y: (cell - cell % st.W) / st.W, nxt };
  };
  const a = setup({});
  const st = a.st, ci = st.caches.findIndex(c => c.kind === 0), left = st.caches[ci].left;
  st.P[0].x = a.x; st.P[0].y = a.y; st.P[0].c = ci; st.caches[ci].left = left - 1;
  const others = J(st.P.slice(1)), turn = st.turn;
  advance(st, turn - 0.01);
  eq(st.P[0].seen, 0, 'not seen before the lanterns turn');
  advance(st, turn);
  eq(st.P[0].seen, 1, 'seen when the lanterns turn onto the square');
  eq(st.P[0].c, -1, 'what was carried is dropped'); eq(st.caches[ci].left, left, 'and is back in its chest');
  eq(st.P[0].stun, turn + 4, 'the wait is 4 seconds');
  ok(st.P[0].x === a.x && st.P[0].y === a.y, 'the player stays where they are'); eq(st.P[0].b, 0, 'nothing banked is lost'); eq(st.banked, 0, 'the bank is untouched');
  eq(J(st.P.slice(1)), others, 'nobody else is affected'); eq(st.over, false, 'the mission goes on: nobody is put out');
  ok(R.pub(st, turn).ev.some(e => e[1] === 'seen' && e[2] === 0), 'it is announced');
  const dirs = L.DKEY.filter((d, k) => { const x = a.x + L.DX[k], y = a.y + L.DY[k]; return x >= 0 && y >= 0 && x < st.W && y < st.H && openCell(st.g[y][x]) && st.g[y][x] !== 'x'; });
  eq(R.input(st, 's1', { a: 'move', d: dirs[0] }, turn + 3.9).why, 'seen', 'cannot move during the wait');
  eq(R.input(st, 's1', { a: 'move', d: dirs[0] }, turn + 4).ok, true, 'can move as soon as it ends');
  ok(R.priv(st, 's1', turn + 1).stun === turn + 4 && R.priv(st, 's2', turn + 1).stun === 0, 'priv shows the wait to that player only');
  /* stepping into light */
  const b = setup({});
  advance(b.st, b.st.turn);            // the square is lit now
  let from = null;
  for (let k = 0; k < 4; k++) { const x = b.x - L.DX[k], y = b.y - L.DY[k]; if (x >= 0 && y >= 0 && x < b.st.W && y < b.st.H && openCell(b.st.g[y][x]) && b.st.g[y][x] !== 'x') from = { x, y, d: L.DKEY[k] }; }
  b.st.P[1].x = from.x; b.st.P[1].y = from.y; b.st.P[1].seen = 0; b.st.P[1].stun = 0;
  const tb = b.st.turn - 1;
  eq(R.input(b.st, 's2', { a: 'move', d: from.d }, tb).ok, true, 'the step into light is allowed');
  eq(b.st.P[1].seen, 1, 'and the player is seen'); eq(b.st.P[1].stun, tb + 4, 'with the same 4 second wait');
  /* arbours and the gatehouse are safe */
  const c = setup({});
  c.st.g = c.st.g.map((row, y) => y === c.y ? row.slice(0, c.x) + 'a' + row.slice(c.x + 1) : row);
  c.st.P[0].x = c.x; c.st.P[0].y = c.y;
  advance(c.st, c.st.turn + 0.01);
  eq(c.st.P[0].seen, 0, 'safe in an arbour');
  const idle = mk(8); advance(idle, 200);
  eq(idle.seenN, 0, 'nobody is ever seen standing in the gatehouse');
  /* assist.slow: only if still there 1.5 s later, and then a 2.5 s wait */
  const d = setup({ assist: { s1: { slow: true } } });
  d.st.P[0].x = d.x; d.st.P[0].y = d.y;
  const td = d.st.turn;
  advance(d.st, td);
  eq(d.st.P[0].seen, 0, 'slow assist: not seen at once'); eq(R.priv(d.st, 's1', td).pend, td + 1.5, 'the phone is warned');
  eq(R.next(d.st), td + 1.5, 'the check is scheduled');
  const d2 = clone(d.st);
  advance(d.st, td + 1.5);
  eq(d.st.P[0].seen, 1, 'slow assist: seen if still there 1.5 s later'); eq(d.st.P[0].stun, td + 1.5 + 2.5, 'slow assist: the wait is 2.5 s');
  const out = L.DKEY.find((dd, k) => { const x = d.x + L.DX[k], y = d.y + L.DY[k]; return x >= 0 && y >= 0 && x < d2.W && y < d2.H && openCell(d2.g[y][x]) && d2.g[y][x] !== 'x' && !d.nxt[y * d2.W + x]; });
  if (out) { R.input(d2, 's1', { a: 'move', d: out }, td + 1); advance(d2, td + 1.6); eq(d2.P[0].seen, 0, 'slow assist: stepping out in time is not seen'); }
  /* practice: seen costs nothing */
  const e = setup({ practice: true, seconds: 45 });
  e.st.P[0].x = e.x; e.st.P[0].y = e.y; e.st.P[0].c = 0; e.st.caches[0].left = 0;
  advance(e.st, e.st.turn);
  eq(e.st.P[0].seen, 1, 'practice: the lantern still sees you'); eq(e.st.P[0].stun, 0, 'practice: no wait'); eq(e.st.P[0].c, 0, 'practice: nothing dropped');
});

section('the winch: held by another player, and never twice running by the same one', () => {
  const st = dark(mk(4)); R.tick(st, 12);
  const q = st.gates[0], W = st.W, H = st.H;
  const sides = [];
  for (let k = 0; k < 4; k++) { const x = q.x - L.DX[k], y = q.y - L.DY[k]; if (x >= 0 && y >= 0 && x < W && y < H && openCell(st.g[y][x])) sides.push({ x, y, d: L.DKEY[k] }); }
  let wn = null;
  for (let k = 0; k < 4; k++) { const x = q.wx - L.DX[k], y = q.wy - L.DY[k]; if (x >= 0 && y >= 0 && x < W && y < H && openCell(st.g[y][x]) && st.g[y][x] !== 'x') wn = { x, y, d: L.DKEY[k], back: L.DKEY[(k + 2) % 4] }; }
  let t = 12;
  const put = (i, s) => { st.P[i].x = s.x; st.P[i].y = s.y; };
  const go = (i, d) => { t += 0.3; return R.input(st, 's' + (i + 1), { a: 'move', d }, t); };
  const cross = i => { put(i, sides[0]); return go(i, sides[0].d); };
  eq(cross(1).ok, false, 'shut with nobody on the winch');
  put(0, wn); eq(go(0, wn.d).ok, true, 'player 1 steps onto the winch');
  eq(q.hold, 0, 'player 1 is working it'); eq(R.pub(st, t).G[0][4], 1, 'pub shows the gate open'); ok(R.pub(st, t).ev.some(e => e[1] === 'open'), 'and announces it');
  eq(R.priv(st, 's1', t).hold, 0, 'their phone knows');
  put(0, wn); st.P[0].x = q.wx; st.P[0].y = q.wy;
  const selfSide = sides[0];
  /* the holder cannot be in two places: once off the winch the gate is shut */
  eq(cross(1).ok, true, 'player 2 passes while player 1 holds'); eq(st.P[0].pass, 1, 'player 1 is credited with the crossing'); eq(st.P[0].held, 1, 'and with working the gate');
  eq(go(0, wn.back).ok, true, 'player 1 steps off'); eq(q.hold, -1, 'the gate shuts'); eq(q.last, 0, 'player 1 has had a turn');
  eq(go(0, wn.d).ok, true, 'player 1 steps back on'); eq(q.hold, -1, 'but may not work it twice running');
  eq(cross(2).ok, false, 'so the gate stays shut'); ok(R.priv(st, 's1', t).tired.indexOf(0) >= 0, 'and their phone says why');
  put(3, wn); eq(go(3, wn.d).ok, true, 'player 4 takes a turn'); eq(q.hold, 3, 'player 4 is working it');
  eq(cross(2).ok, true, 'player 3 passes');
  eq(go(3, wn.back).ok, true, 'player 4 steps off'); eq(q.last, 3, 'player 4 has had a turn'); eq(q.hold, 0, 'and player 1, still standing there, may work it again');
  eq(cross(1).ok, true, 'player 2 passes again'); eq(st.P[0].pass, 2, 'second crossing credited');
  /* a hold that nobody used is not a turn */
  eq(go(0, wn.back).ok, true, 'player 1 off again'); eq(q.last, 0, 'that was a used turn');
  put(2, wn); go(2, wn.d); eq(q.hold, 2, 'player 3 holds'); go(2, wn.back); eq(q.last, 0, 'an unused hold does not count as a turn'); go(2, wn.d); eq(q.hold, 2, 'so player 3 may come straight back');
  /* the holder cannot pass their own gate */
  const s2 = dark(mk(4)); R.tick(s2, 12);
  const g2 = s2.gates[0]; g2.hold = 0; s2.P[0].x = sides[0].x; s2.P[0].y = sides[0].y;
  eq(R.input(s2, 's1', { a: 'move', d: sides[0].d }, 12).ok, false, 'the holder cannot walk through their own gate');
  /* half credit in the result */
  const r = R.result(st);
  ok(r.contributions[0].value > 0 && /gate/.test(r.contributions[0].note), 'holding a gate earns a share of the credit');
  ok(/gate was worked by 2 different players/.test(r.facts.join(' ')), 'and is reported: ' + r.facts.join(' | '));
  void selfSide;
});

section('pub never holds a lantern\'s future, and stays small', () => {
  let maxBytes = 0, leaks = 0, checks = 0;
  const g = botGame({ n: 16, seed: 5, long: true, shield: true }, (st, t) => {
    if (Math.round(t * 100) % 100 !== 0) return;
    const p = R.pub(st, t), s = J(p);
    maxBytes = Math.max(maxBytes, Buffer.byteLength(s));
    /* change every lantern's future (but not its present): pub must not notice */
    const alt = clone(st);
    alt.lamps.forEach(l => { const now = st.k % l.pat.length; l.pat = l.pat.map((d, i) => i === now ? d : (d + 1) % 4); });
    checks++;
    if (J(R.pub(alt, t)) !== s) leaks++;
    if (/pat|next|wk/.test(Object.keys(p).join(','))) leaks++;
  });
  ok(checks > 50, 'checked through a whole 16 player game (' + checks + ' times)');
  eq(leaks, 0, 'pub is the same whatever the lanterns will do next');
  ok(maxBytes < 3000, 'pub stays under 3 KB at 16 players with long seat ids (largest ' + maxBytes + ' bytes)');
  console.log('     largest pub at 16 players: ' + maxBytes + ' bytes');
  const st = mk(16, { seats: seatsOf(16, true), shield: true });
  const p = R.pub(st, 10);
  ok(!('seed' in p) && !J(p).includes('"pat"'), 'no seed, no patterns');
  eq(p.C.filter(c => c[3] === 1).length, st.gates.length, 'rich chests are marked');
  ok(p.C.every(c => c.length === 4), 'the shield chest looks like any other');
  void g;
});

section('priv holds only that seat\'s watch, the watches cover every lantern, and the watch changes', () => {
  for (const n of [2, 3, 4, 5, 6, 9, 12, 16]) {
    const st = mk(n), Ln = st.lamps.length, tag = 'n=' + n + ': ';
    R.tick(st, 11);
    const sets = st.ids.map(id => R.priv(st, id, 11).watch.map(w => w[0]));
    ok(sets.every(s => s.length >= 1 && s.length <= 2), tag + 'everyone watches one or two lanterns');
    eq(new Set([].concat.apply([], sets)).size, Ln, tag + 'every lantern is watched');
    if (Ln >= n) eq([].concat.apply([], sets).length, Ln, tag + 'each lantern has one watcher'); else ok(sets.every(s => s.length === 1), tag + 'one lantern each');
    /* the watch tells the truth */
    st.ids.forEach(id => R.priv(st, id, 11).watch.forEach(w => { const l = st.lamps[w[0]]; eq(w[1], l.pat[(st.k + 1) % l.pat.length], tag + 'watch shows the real next direction'); }));
    /* changing the future of a lantern a seat does not watch changes nothing on that seat's phone */
    st.ids.forEach((id, i) => {
      const before = J(R.priv(st, id, 11));
      for (let j = 0; j < Ln; j++) {
        const alt = clone(st);
        alt.lamps[j].pat = alt.lamps[j].pat.map((d, k) => k === st.k % alt.lamps[j].pat.length ? d : (d + 1) % 4);
        const same = J(R.priv(alt, id, 11)) === before;
        if (sets[i].indexOf(j) >= 0) ok(!same, tag + 'own watch reflects its lantern'); else ok(same, tag + 'seat ' + i + ' learns nothing of lantern ' + j);
      }
    });
    /* the watch changes every 90 seconds, and everyone gets a different lantern */
    advance(st, 10 + 90);
    const after = st.ids.map(id => R.priv(st, id, 100).watch.map(w => w[0]));
    ok(after.every((s, i) => s.every(j => sets[i].indexOf(j) < 0)), tag + 'after 90 s everyone has a different lantern');
    ok(R.pub(st, 100).ev.some(e => e[1] === 'watch'), tag + 'the change is announced');
    eq(st.wt, 10 + 180, tag + 'and comes round again');
  }
  const st = mk(4);
  eq(R.priv(st, 'stranger', 11), null, 'no priv for a seat that is not in the mission');
  const pr = R.priv(st, 's2', 11);
  ok(!('P' in pr) && pr.i === 1, 'priv is about that seat');
});

section('pausing (not advancing t) changes nothing', () => {
  const g = botGame({ n: 5, seed: 12, seconds: 60 });
  const st = mk(5); advance(st, 47.3);
  R.input(st, 's1', { a: 'move', d: 'n' }, 47.3);
  const before = J(st), nx = R.next(st), p = J(R.pub(st, 47.3)), v = J(R.priv(st, 's1', 47.3));
  for (let i = 0; i < 50; i++) { R.tick(st, 47.3); R.done(st, 47.3); R.pub(st, 47.3); R.priv(st, 's3', 47.3); R.next(st); R.result(st); }
  eq(J(st), before, 'the state is untouched'); eq(R.next(st), nx, 'the next event has not moved'); eq(J(R.pub(st, 47.3)), p, 'pub is the same'); eq(J(R.priv(st, 's1', 47.3)), v, 'priv is the same');
  ok(nx > 47.3, 'next is in the future'); eq(R.done(st, 47.3), false, 'not done');
  /* and the clock then carries on from where it stopped */
  R.tick(st, nx); ok(J(st) !== before, 'time moving on does change it');
  /* lanterns turn on the beat */
  const s2 = mk(4, { difficulty: 2 });
  eq(R.next(s2), 12, 'first turn one period after the start'); advance(s2, 20); eq(s2.k, 5, 'five turns in ten seconds at two seconds each'); eq(R.next(s2), 22, 'and the next is due');
  eq(R.next(g.st), null, 'nothing is scheduled after the end');
});

console.log('\n' + passed + ' checks passed, ' + failed + ' failed');
if (failed) { fails.forEach(f => console.log('  FAIL: ' + f)); process.exit(1); }
