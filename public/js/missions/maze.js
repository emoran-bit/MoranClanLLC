/* The Castle: mission "The Hedge Maze".
   A lantern-lit walk through a seeded hedge maze: gather the gold, find the gate on the far side before it closes.
   The contract is in js/missions/API.md.
   Game logic works in maze cells. Drawing works in a "view" grid, which is the maze itself or the maze turned a
   quarter (tall screens), so the gate arch always stands in the top wall. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;

  /* Directions are bit flags, so the open sides of a cell fit in one number. */
  const N = 1, E = 2, S = 4, W = 8, DIRS = [N, E, S, W], TAU = Math.PI * 2;
  const DX = { 1: 0, 2: 1, 4: 0, 8: -1 }, DY = { 1: -1, 2: 0, 4: 1, 8: 0 }, OPP = { 1: S, 2: W, 4: N, 8: E };
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
  const word = n => NUM[n] || String(n);
  const SIZES = [[11, 9, 10], [13, 11, 12], [17, 13, 14]], STAGE_SIZE = [9, 7, 6];   /* columns, rows, coins */
  /* Drawing proportions, as fractions of one cell: hedge thickness, hedge height, margins round the maze. */
  const G = { tx: 0.30, ty: 0.25, hh: 0.13, ml: 0.26, mr: 0.26, mt: 0.76, mb: 0.32 };
  const STEP = 0.135, FOG = '#04060c', MEMORY = 0.36, SIDE = 204, GAP = 20, PAD_H = 152, FRAME = 10;

  const CSS = `
.m-maze .mz{position:absolute;inset:0;margin:0 auto;display:grid;align-content:center;justify-items:center;gap:10px 20px}
.m-maze .mz.wide{grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}
.m-maze .mz.tall{grid-template-columns:minmax(0,1fr) auto}
.m-maze .mz.tall .mz-frame{grid-row:1;grid-column:1 / -1}
.m-maze .mz.tall .mz-info{grid-row:2;grid-column:1}
.m-maze .mz.tall .mz-pad{grid-row:2;grid-column:2}
.m-maze .m-note{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m-maze .mz-frame{position:relative;padding:4px;border:1px solid var(--gold-lo);background:#050506;box-shadow:0 0 0 1px #000,0 18px 48px #000b}
.m-maze .mz-frame::before{content:"";position:absolute;inset:3px;border:1px solid #c9a45c3d;pointer-events:none;z-index:1}
.m-maze .mz-frame canvas{display:block;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.m-maze .mz-c{position:absolute;width:7px;height:7px;background:var(--gold);transform:rotate(45deg);box-shadow:0 0 0 1px #000;z-index:2}
.m-maze .mz-c.tl{left:-4px;top:-4px}.m-maze .mz-c.tr{right:-4px;top:-4px}.m-maze .mz-c.bl{left:-4px;bottom:-4px}.m-maze .mz-c.br{right:-4px;bottom:-4px}
.m-maze .mz-info{align-self:start;display:grid;gap:10px;width:min(100%,224px);padding:16px 18px 14px;border:1px solid var(--seam);border-top-color:var(--gold-lo);background:linear-gradient(#17141b,#0e0c11);box-shadow:inset 0 0 0 1px #0009,0 10px 30px #0008}
.m-maze .mz-cap{font:600 15px/1 var(--display);letter-spacing:.2em;text-transform:uppercase;color:var(--smoke)}
.m-maze .mz-count{display:flex;align-items:baseline;gap:8px;font:500 19px/1 var(--display);color:var(--ash)}
.m-maze .mz-count b{font:600 46px/.9 var(--display);color:var(--gold-hi);font-variant-numeric:lining-nums tabular-nums}
.m-maze .mz-pips{display:flex;flex-wrap:wrap;gap:5px}
.m-maze .mz-pips i{width:13px;height:13px;border-radius:50%;border:1px solid var(--gold-lo);background:#0006;box-shadow:inset 0 1px 2px #000}
.m-maze .mz-pips i.on{border-color:#7a5a20;background:radial-gradient(circle at 35% 30%,#fff1c0,#e2bd62 45%,#9a742c 80%);box-shadow:0 0 6px #e2bd6266}
.m-maze .mz-rule{height:1px;background:linear-gradient(90deg,var(--gold-lo),transparent);opacity:.6}
.m-maze .mz-shield{display:grid;grid-template-columns:auto 1fr;gap:10px;align-items:center;color:var(--ash);font-size:16px;line-height:1.25}
.m-maze .mz-shield svg{width:24px;height:28px;opacity:.55}
.m-maze .mz-shield.won{color:var(--gold-hi)}.m-maze .mz-shield.won svg{opacity:1}
.m-maze .mz-shield.gone{color:var(--smoke)}.m-maze .mz-shield.gone svg{opacity:.25}
.m-maze .mz-hint{color:var(--smoke);font-size:15px;line-height:1.3}
.m-maze .mz-pad{align-self:end;display:grid;grid-template-columns:repeat(3,52px);grid-template-rows:repeat(3,52px);gap:4px;touch-action:none;user-select:none;-webkit-user-select:none}
.m-maze .mz-key{padding:0;min-height:0;width:52px;height:52px;touch-action:none}
.m-maze .mz-key svg{width:20px;height:20px;pointer-events:none}
.m-maze .mz-key.on{border-color:var(--gold-hi);color:#fff3d6;background:linear-gradient(#2c2431,#1b1720)}
.m-maze .mz-key[data-d="1"]{grid-area:1/2}.m-maze .mz-key[data-d="8"]{grid-area:2/1}.m-maze .mz-key[data-d="2"]{grid-area:2/3}.m-maze .mz-key[data-d="4"]{grid-area:3/2}
.m-maze .mz-hub{grid-area:2/2;place-self:center;width:14px;height:14px;transform:rotate(45deg);border:1px solid var(--gold-lo);background:#0006}
.m-maze .mz.tall .mz-pad{grid-template-columns:repeat(3,48px);grid-template-rows:repeat(3,48px)}
.m-maze .mz.tall .mz-key{width:48px;height:48px}
.m-maze .mz-top{display:grid;gap:10px}
.m-maze .mz.tall .mz-info{align-self:stretch;align-content:center;width:100%;max-height:152px;overflow:hidden;padding:8px 12px;gap:7px}
.m-maze .mz.tall .mz-top{display:flex;align-items:baseline;gap:10px}
.m-maze .mz.tall .mz-count b{font-size:32px}
.m-maze .mz.tall .mz-pips{gap:4px}
.m-maze .mz.tall .mz-pips i{width:11px;height:11px}
.m-maze .mz.tall .mz-rule,.m-maze .mz.tall .mz-hint{display:none}
.m-maze .mz.tall .mz-shield{font-size:15px;line-height:1.2;gap:8px}
`;

  /* Recursive backtracker (with its own stack), then about 8% of the standing walls are opened to make loops. */
  function carve(cols, rows, from, rng) {
    const n = cols * rows, open = new Uint8Array(n), done = new Uint8Array(n), stack = [from];
    done[from] = 1;
    while (stack.length) {
      const i = stack[stack.length - 1], x = i % cols, y = (i - x) / cols, opts = [];
      for (const d of DIRS) { const nx = x + DX[d], ny = y + DY[d]; if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !done[ny * cols + nx]) opts.push(d); }
      if (!opts.length) { stack.pop(); continue; }
      const d = opts[Math.floor(rng() * opts.length)], j = (y + DY[d]) * cols + x + DX[d];
      open[i] |= d; open[j] |= OPP[d]; done[j] = 1; stack.push(j);
    }
    const shut = [];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) { const i = y * cols + x; if (x + 1 < cols && !(open[i] & E)) shut.push([i, E]); if (y + 1 < rows && !(open[i] & S)) shut.push([i, S]); }
    U.shuffle(shut, rng).slice(0, Math.max(1, Math.round(shut.length * 0.08))).forEach(p => { open[p[0]] |= p[1]; open[p[0] + (p[1] === E ? 1 : cols)] |= OPP[p[1]]; });
    return open;
  }
  /* Breadth-first distances through open passages. allow(i) limits which cells may be entered. */
  function flood(open, cols, from, allow) {
    const dist = new Int16Array(open.length).fill(-1), prev = new Int16Array(open.length).fill(-1), q = [from];
    dist[from] = 0;
    for (let h = 0; h < q.length; h++) { const i = q[h]; for (const d of DIRS) if (open[i] & d) { const j = i + DX[d] + DY[d] * cols; if (dist[j] < 0 && (!allow || allow(j))) { dist[j] = dist[i] + 1; prev[j] = i; q.push(j); } } }
    return { dist, prev };
  }
  /* The directions that lead from one cell to another along a flood, or null. */
  function trail(prev, cols, from, to) {
    const out = [];
    for (let i = to; i !== from;) { const p = prev[i]; if (p < 0) return null; const d = i - p; out.push(d === 1 ? E : d === -1 ? W : d === cols ? S : N); i = p; }
    return out.reverse();
  }
  /* Line of sight between two cell centres. A line through a corner passes if either way round it is open. */
  function sees(open, cols, x0, y0, x1, y1) {
    const ax = Math.abs(x1 - x0), ay = Math.abs(y1 - y0), sx = Math.sign(x1 - x0), sy = Math.sign(y1 - y0), dh = sx > 0 ? E : W, dv = sy > 0 ? S : N;
    let x = x0, y = y0, kx = 0, ky = 0;
    while (x !== x1 || y !== y1) {
      const tx = ax ? (kx + 0.5) / ax : Infinity, ty = ay ? (ky + 0.5) / ay : Infinity, here = open[y * cols + x];
      if (Math.abs(tx - ty) < 1e-9) {
        const viaH = (here & dh) && (open[y * cols + x + sx] & dv), viaV = (here & dv) && (open[(y + sy) * cols + x] & dh);
        if (!viaH && !viaV) return false;
        x += sx; y += sy; kx++; ky++;
      } else if (tx < ty) { if (!(here & dh)) return false; x += sx; kx++; }
      else { if (!(here & dv)) return false; y += sy; ky++; }
    }
    return true;
  }
  /* Turn a set of direction flags with the view: 1 is a quarter turn anticlockwise, 2 a quarter turn clockwise. */
  const turn = (m, rot) => rot === 1 ? ((m >> 1) | (m << 3)) & 15 : rot === 2 ? ((m << 1) | (m >> 3)) & 15 : m;
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  function rrect(g, x, y, w, h, r) {
    g.moveTo(x + r[0], y);
    if (r[1]) { g.lineTo(x + w - r[1], y); g.arcTo(x + w, y, x + w, y + r[1], r[1]); } else g.lineTo(x + w, y);
    if (r[2]) { g.lineTo(x + w, y + h - r[2]); g.arcTo(x + w, y + h, x + w - r[2], y + h, r[2]); } else g.lineTo(x + w, y + h);
    if (r[3]) { g.lineTo(x + r[3], y + h); g.arcTo(x, y + h, x, y + h - r[3], r[3]); } else g.lineTo(x, y + h);
    if (r[0]) { g.lineTo(x, y + r[0]); g.arcTo(x, y, x + r[0], y, r[0]); } else g.lineTo(x, y);
    g.closePath();
  }
  const SHIELD_SVG = '<svg viewBox="0 0 24 28" aria-hidden="true"><path d="M12 1.5L22 4.5V13C22 20 17 24.5 12 26.5C7 24.5 2 20 2 13V4.5Z" fill="#5a1123" stroke="#ecd296" stroke-width="1.6"/><path d="M6.5 16L12 9.5L17.5 16" fill="none" stroke="#ecd296" stroke-width="1.8"/></svg>';
  const ARROW = d => '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 13L10 6L16 13" fill="none" stroke="currentColor" stroke-width="2" transform="rotate(' + ({ 1: 0, 2: 90, 4: 180, 8: 270 })[d] + ' 10 10)"/></svg>';

  const DEF = {
    id: 'maze', title: 'The Hedge Maze', tagline: 'Gather the gold and reach the gate before it closes.', location: 'gardens', shield: true,
    hostIntro: [
      'The gardens were planted to keep people in. Tonight they hold my gold.',
      'Each of you goes in alone, with one lantern.',
      'Bring out what you can carry. Gold left inside when the gate closes stays inside.',
      'And there is something else among the hedges, for whoever finds it first.'
    ],
    howTo: [
      'Walk with the arrow keys, W A S D or the pad. Tap a path you have seen to walk there.',
      'Walk over gold to pick it up.',
      'Reach the gate on the far side before time runs out, or your gold is lost.',
      'A shield lies in a far dead end. Whoever reaches it first keeps it.'
    ],

    start(ctx) {
      kit.css('m-maze-css', CSS);
      const rng = ctx.rng, reduced = !!ctx.reducedMotion;
      const sfx = (n, o) => { try { if (ctx.audio) ctx.audio.sfx(n, o); } catch (e) { /* sound is optional */ } };
      const size = ctx.stage ? STAGE_SIZE : SIZES[U.clamp(ctx.difficulty | 0, 0, 2)];
      const cols = size[0], rows = size[1], COINS = size[2], cells = cols * rows, total = Math.max(1, +ctx.seconds || 240);
      const idx = (x, y) => y * cols + x, cx = i => i % cols, cy = i => (i - i % cols) / cols;

      /* ----- everything the seed decides, in a fixed order ----- */
      const fromLeft = rng() < 0.5;
      const sx = fromLeft ? Math.floor(rng() * 2) : cols - 1 - Math.floor(rng() * 2), sy = rows - 1 - Math.floor(rng() * 2);
      const gx = fromLeft ? cols - 1 : 0, gy = 0, startI = idx(sx, sy), gateI = idx(gx, gy);
      const open = carve(cols, rows, startI, rng);
      const fromStart = flood(open, cols, startI).dist, fromGate = flood(open, cols, gateI).dist;
      const ends = [];
      for (let i = 0; i < cells; i++) { const m = open[i]; if ((m & (m - 1)) === 0 && i !== startI && i !== gateI) ends.push(i); }
      let shieldI = -1;
      if (!ctx.stage) {   /* the shield waits in a dead end that is a long way off the road to the gate */
        const pool = (ends.length ? ends : U.range(cells).filter(i => i !== startI && i !== gateI))
          .map(i => [i, fromStart[i] + fromGate[i] - fromStart[gateI] + 0.5 * fromStart[i]]).sort((a, b) => b[1] - a[1]).slice(0, 3);
        shieldI = pool[Math.floor(rng() * pool.length)][0];
      }
      const used = new Set([startI, gateI]);
      if (shieldI >= 0) used.add(shieldI);
      const coinCells = U.shuffle(ends.filter(i => !used.has(i)), rng).slice(0, Math.round(COINS * 0.65));   /* most of the gold hides in dead ends */
      coinCells.forEach(i => used.add(i));
      while (coinCells.length < COINS && used.size < cells) {
        let best = -1, bestD = -1;
        for (let k = 0; k < 8; k++) {
          const i = Math.floor(rng() * cells);
          if (used.has(i)) continue;
          let d = Math.abs(cx(i) - sx) + Math.abs(cy(i) - sy);
          for (const c of coinCells) d = Math.min(d, Math.abs(cx(i) - cx(c)) + Math.abs(cy(i) - cy(c)));
          if (d > bestD) { bestD = d; best = i; }
        }
        for (let i = 0; i < cells && best < 0; i++) if (!used.has(i)) best = i;
        used.add(best); coinCells.push(best);
      }
      const artSeed = Math.floor(rng() * 4294967296) || 1;
      let art = C.rng(artSeed);

      const hud = kit.hud(ctx, DEF), team = kit.team(ctx, hud), people = Math.max(1, ctx.team.length);
      /* Each teammate walks a maze of their own, off-screen: a pace curve for the gold and a seeded time at the gate. */
      const ai = team.mates.map(m => {
        const pace = kit.pace(ctx, m), late = rng() < 0.3 * (1 - m.nerve), j = rng();
        return { m, pace, late, exit: late ? 1.03 + 0.22 * j : 0.55 + 0.45 * U.clamp(0.75 * (1 - m.skill) + 0.45 * j - 0.1, 0, 1), coins: 0, banked: 0, state: 'in' };
      });
      let rival = null, rivalAt = Infinity;
      if (shieldI >= 0 && ai.length) {
        const able = ai.filter(a => !a.late), pick = U.weighted((able.length ? able : ai).map(a => [a, 0.05 + a.m.skill]), rng), fated = rng() < 0.5, when = 0.35 + 0.45 * rng();
        if (fated) { rival = pick; rivalAt = Math.min(when, pick.late ? 1 : pick.exit * 0.96) * total; }
      }

      /* ----- state ----- */
      let phase = 'play';                 /* play, exit (through the gate), shut (time ran out), over */
      let px = sx, py = sy, carried = 0, shieldBy = null, shieldHere = shieldI >= 0, steps = 0;
      let mv = null, cool = 0, queued = 0, route = null, routeTo = -1, haste = false, facing = fromLeft ? 1 : -1, bump = null;
      let clock = 0, lamp = 0, lampTo = 1, gateP = 0, gatePTo = 0, exitT = 0, noteLevel = 0, noteUntil = 0, warned = 0;
      let destroyed = false, done = false, raf = 0, last = performance.now(), V = null, resolveDone;
      const whenDone = new Promise(r => { resolveDone = r; });
      const held = [], pops = [], cancels = [];
      const seen = new Uint8Array(cells), lit = new Uint8Array(cells), seenA = new Float32Array(cells), litA = new Float32Array(cells);
      const coins = coinCells.map(i => ({ i, x: cx(i), y: cy(i), taken: false, ph: art() * TAU }));
      const coinAt = new Int16Array(cells).fill(-1);
      coins.forEach((c, k) => { coinAt[c.i] = k; });
      const after = (s, fn) => { cancels.push(kit.after(ctx, s, fn)); };
      const perCoin = ctx.maxFund / (COINS * people);
      const live = v => perCoin >= 100 ? kit.roundFund(v) : Math.max(0, Math.round(v / 10) * 10);

      /* ----- the page: a plaque for what is carried, the framed garden, a four-way pad ----- */
      const wrap = kit.el('div', 'mz wide');
      wrap.innerHTML = '<div class="mz-info"><div class="mz-top"><span class="mz-cap">Gold</span><div class="mz-count"><b>0</b><span>of ' + COINS + '</span></div></div>' +
        '<div class="mz-pips" aria-hidden="true">' + U.range(COINS).map(() => '<i></i>').join('') + '</div>' +
        (shieldI >= 0 ? '<div class="mz-rule"></div><div class="mz-shield">' + SHIELD_SVG + '<span>A shield lies in the maze.</span></div>' : '') +
        '<div class="mz-hint">Arrow keys or W A S D. Click a path you have seen to walk there.</div></div>' +
        '<div class="mz-frame"><i class="mz-c tl"></i><i class="mz-c tr"></i><i class="mz-c bl"></i><i class="mz-c br"></i><canvas role="img" aria-label="The hedge maze, seen from above by lantern light."></canvas></div>' +
        '<div class="mz-pad" role="group" aria-label="Walk">' + [[N, 'up'], [W, 'left'], [E, 'right'], [S, 'down']].map(k => '<button type="button" class="btn mz-key" data-d="' + k[0] + '" aria-label="Walk ' + k[1] + '">' + ARROW(k[0]) + '</button>').join('') + '<i class="mz-hub"></i></div>';
      hud.stage.appendChild(wrap);
      const canvas = wrap.querySelector('canvas'), g = canvas.getContext('2d'), frameEl = wrap.querySelector('.mz-frame');
      const countEl = wrap.querySelector('.mz-count b'), pipEls = wrap.querySelectorAll('.mz-pips i'), shieldEl = wrap.querySelector('.mz-shield');

      function say(text, level, hold) { if ((level || 0) < noteLevel && clock < noteUntil) return; hud.note(text); noteLevel = level || 0; noteUntil = clock + (hold || 0); }
      function showGold() { countEl.textContent = carried; pipEls.forEach((p, k) => p.classList.toggle('on', k < carried)); showFund(); }
      function showFund() { hud.setScore(kit.money(live((U.sum(ai.map(a => a.banked)) + (phase === 'shut' ? 0 : carried)) * perCoin))); }
      function showShield() {
        if (!shieldEl) return;
        const mine = shieldBy === ctx.human;
        shieldEl.classList.toggle('won', mine); shieldEl.classList.toggle('gone', !!shieldBy && !mine);
        shieldEl.querySelector('span').textContent = mine ? 'The shield is yours.' : shieldBy ? 'Someone has already been here.' : 'A shield lies in the maze.';
      }

      /* ----- light and memory ----- */
      function look() {
        lit.fill(0);
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const x = px + dx, y = py + dy;
          if (x < 0 || y < 0 || x >= cols || y >= rows || dx * dx + dy * dy > 6.25 || !sees(open, cols, px, py, x, y)) continue;
          const i = idx(x, y);
          lit[i] = 1;
          if (!seen[i]) { seen[i] = 1; if (i === gateI && steps) say('There is the gate.', 2, 3); }
        }
      }

      /* ----- moving: every input ends in step() ----- */
      const toL = d => V ? turn(d, V.rot === 1 ? 2 : V.rot === 2 ? 1 : 0) : d;      /* a view direction as a maze direction */
      function step(d) {
        if (phase !== 'play' || mv || cool > 0 || !(open[idx(px, py)] & d)) return false;
        const fx = px, fy = py, vd = V ? turn(d, V.rot) : d;
        px += DX[d]; py += DY[d]; steps++;
        if (vd === E) facing = 1; else if (vd === W) facing = -1;
        look();
        if (steps % 2 === 0) sfx('step');
        if (reduced || haste) { cool = haste ? 0.02 : STEP; land(); } else mv = { fx, fy, t: 0, dur: STEP };
        return true;
      }
      function land() {
        if (phase !== 'play') return;
        const i = idx(px, py), k = coinAt[i];
        if (k >= 0 && !coins[k].taken) {
          coins[k].taken = true; carried++; sfx('coin'); pops.push({ x: px, y: py, t: 0 }); showGold();
          say(carried === COINS ? 'That is all of the gold. Find the gate.' : 'Gold: ' + carried + ' of ' + COINS + '.', 1, 1.5);
        }
        if (i === shieldI) {
          if (shieldHere) { shieldHere = false; shieldBy = ctx.human; sfx('bell', { freq: 587, long: 1.4 }); showShield(); say('You have the shield. Now find the gate.', 3, 5); }
          else if (shieldBy && shieldBy !== ctx.human) say('Someone has already been here.', 3, 4);
        }
        if (i === gateI) return reachGate();
        if (route && !route.length) { route = null; routeTo = -1; }
      }
      function drive() {
        const fresh = queued;
        queued = 0;
        if (fresh && step(toL(fresh))) return;
        for (let k = held.length - 1; k >= 0; k--) if (step(toL(held[k].d))) return;
        if (fresh) { bump = { d: fresh, t: 0 }; return; }
        if (route && (!route.length || !step(route.shift()))) { route = null; routeTo = -1; }
      }
      function press(d, src) { if (phase !== 'play') return; release(d, src); held.push({ d, src }); queued = d; route = null; routeTo = -1; }
      function release(d, src) { for (let k = held.length - 1; k >= 0; k--) if (held[k].src === src && (!d || held[k].d === d)) held.splice(k, 1); }
      /* Walk to a cell along the shortest path through what has been seen; an unseen cell means the nearest known one. */
      function walkTo(tx, ty) {
        if (phase !== 'play') return;
        const here = idx(px, py), f = flood(open, cols, here, j => seen[j]);
        let to = idx(tx, ty);
        if (f.dist[to] < 0) { let bd = 1e9; to = -1; for (let i = 0; i < cells; i++) if (f.dist[i] >= 0) { const d = Math.hypot(cx(i) - tx, cy(i) - ty) + f.dist[i] * 0.001; if (d < bd) { bd = d; to = i; } } }
        if (to < 0 || to === here) return;
        route = trail(f.prev, cols, here, to); routeTo = route ? to : -1; held.length = 0; queued = 0;
      }

      /* ----- the clock, the teammates and the rival for the shield ----- */
      const timer = kit.timer(ctx, total, {
        onTick(left) { hud.setTime(left, total); tick(total - left, left); },
        onEnd() { hud.setTime(0, total); timeUp(); }
      });
      function tick(el, left) {
        if (phase !== 'play') return;
        for (const a of ai) {
          if (a.state !== 'in') continue;
          const c = Math.round(a.pace(U.clamp(el / (a.exit * total), 0, 1)) * COINS);
          if (c !== a.coins) { a.coins = c; team.set(a.m.id, c / COINS, c + '/' + COINS); }
          if (!a.late && el >= a.exit * total) { a.state = 'done'; a.banked = a.coins; team.flag(a.m.id, 'done'); showFund(); say(a.m.name + ' is through the gate with ' + a.coins + '.', 1, 2.5); }
        }
        if (rival && shieldHere && el >= rivalAt) { shieldHere = false; shieldBy = rival.m.id; showShield(); sfx('whoosh'); say('Someone has already been here.', 3, 5); }
        gatePTo = 0.8 * U.clamp(1 - left / (0.2 * total), 0, 1);      /* the grille starts to come down in the last fifth */
        if (left <= 30 && warned < 1 && total > 45) { warned = 1; say('The gate is closing. Thirty seconds.', 3, 3); sfx('bell', { freq: 294, long: 1.2 }); }
        if (left <= 10 && warned < 2) { warned = 2; say('Ten seconds.', 3, 3); sfx('heartbeat'); }
      }
      function settle() {   /* the others finish their own runs as the seed laid them down */
        for (const a of ai) {
          if (a.state !== 'in') continue;
          a.coins = Math.round(a.pace(a.late ? U.clamp(1 / a.exit, 0, 1) : 1) * COINS);
          a.state = a.late ? 'out' : 'done'; a.banked = a.late ? 0 : a.coins;
          team.set(a.m.id, a.coins / COINS, a.late ? 'lost' : a.coins + '/' + COINS); team.flag(a.m.id, a.state);
        }
        if (rival && shieldHere) { shieldHere = false; shieldBy = rival.m.id; }
      }
      function reachGate() {
        phase = 'exit'; timer.stop(); route = null; routeTo = -1; held.length = 0; queued = 0;
        sfx('door'); noteLevel = 0; say('You are through the gate.', 4, 9);
        after(reduced ? 0.1 : 0.7, () => conclude(true));
      }
      function timeUp() {
        if (phase !== 'play') return;
        phase = 'shut'; route = null; routeTo = -1; held.length = 0; queued = 0; gatePTo = 1; lampTo = 0.5;
        sfx('lock'); noteLevel = 0; say('The gate has closed.', 4, 9); showFund();
        after(reduced ? 0.1 : 0.9, () => conclude(false));
      }
      function conclude(won) {
        if (destroyed) return;
        settle();
        const banked = (won ? carried : 0) + U.sum(ai.map(a => a.banked)), score = banked / (COINS * people);
        const contributions = ctx.team.map(m => {
          const a = ai.find(q => q.m.id === m.id);
          if (!a) return { id: m.id, value: won ? carried / COINS : 0, note: won ? 'banked ' + carried + ' of ' + COINS : 'did not get out' };
          return { id: m.id, value: a.banked / COINS, note: a.state === 'done' ? 'banked ' + a.banked + ' of ' + COINS : 'did not get out' };
        });
        const stuck = contributions.filter(c => c.note === 'did not get out').length;
        const summary = people === 1
          ? (won ? 'The maze gave up ' + banked + ' of its ' + COINS + ' coins before the gate closed.' : 'The gate closed with the gold still inside the maze.')
          : 'The team carried ' + banked + ' of ' + COINS * people + ' coins out of the maze; ' + (stuck ? word(stuck) + ' of the ' + word(people) + (stuck === 1 ? ' was' : ' were') + ' still inside when the gate closed.' : 'everyone got out.');
        const res = kit.result(ctx, { success: won, score, shield: shieldBy, contributions, summary,
          detail: { cols, rows, coins: COINS, carried, banked, reachedGate: won, timeLeft: Math.round(timer.left()), steps, shieldBy: shieldBy === ctx.human ? 'human' : shieldBy ? 'rival' : null } });
        phase = 'over'; hud.setScore(kit.money(res.fund));
        const sub = won
          ? (carried === COINS ? 'You carried every coin through the gate.' : carried ? 'You carried ' + word(carried) + ' of ' + word(COINS) + ' coins through the gate.' : 'You are out, with empty hands.') + (shieldBy === ctx.human ? ' The shield is yours.' : '')
          : (carried ? (carried === 1 ? 'The one coin you carried stays' : 'The ' + word(carried) + ' coins you carried stay') + ' in the maze.' : 'You never found the way out.');
        kit.endPlate(ctx, hud, won ? 'You are out' : 'The gate has closed', sub, won).then(() => { if (destroyed || done) return; done = true; ctx.finish(res); resolveDone(res); });
      }

      /* ----- the view: which way up, how big, and all the art that does not change ----- */
      const altRot = fromLeft ? 1 : 2;
      const viewXY = (rot, x, y) => rot === 1 ? [y, cols - 1 - x] : rot === 2 ? [rows - 1 - y, x] : [x, y];
      function spot(v, x, y) { const p = viewXY(v.rot, x, y); return { x: v.ox + (p[0] + 0.5) * v.u, y: v.oy + (p[1] + 0.5) * v.u - v.hh / 2 }; }
      function choose(Wd, Hd) {
        let best = null;
        for (const mode of ['wide', 'tall']) for (const rot of [0, altRot]) {
          const vc = rot ? rows : cols, vr = rot ? cols : rows;
          const aw = mode === 'wide' ? Wd - 2 * (SIDE + GAP) : Wd, ah = mode === 'wide' ? Hd : Hd - PAD_H - 12;
          const s = Math.min((aw - FRAME) / (vc + G.ml + G.mr), (ah - FRAME) / (vr + G.mt + G.mb)), rank = s * (rot ? 0.93 : 1);
          if (!best || rank > best.rank) best = { mode, rot, s, rank };
        }
        return best;
      }
      function layout() {
        const Wd = hud.stage.clientWidth, Hd = hud.stage.clientHeight;
        if (Wd < 60 || Hd < 60) return;
        const dpr = U.clamp(root.devicePixelRatio || 1, 1, 2), pick = choose(Wd, Hd), u = Math.round(U.clamp(Math.floor(pick.s), 12, 64) * dpr);
        if (V && V.u === u && V.rot === pick.rot && V.mode === pick.mode) return;
        V = build(pick.rot, u, pick.mode);
        canvas.width = V.W; canvas.height = V.H; canvas.style.width = V.W / dpr + 'px'; canvas.style.height = V.H / dpr + 'px';
        wrap.className = 'mz ' + pick.mode;
        wrap.style.width = pick.mode === 'tall' ? Math.max(300, Math.ceil(V.W / dpr) + FRAME) + 'px' : '';
        draw();
      }
      function build(rot, u, mode) {
        const vc = rot ? rows : cols, vr = rot ? cols : rows, v = { rot, u, mode, vc, vr };
        art = C.rng(artSeed);
        const tx = v.tx = Math.max(4, Math.round(u * G.tx)), ty = v.ty = Math.max(3, Math.round(u * G.ty)), hh = v.hh = Math.max(2, Math.round(u * G.hh));
        const ox = v.ox = Math.round(u * G.ml), oy = v.oy = Math.round(u * G.mt);
        const Wp = v.W = ox + vc * u + Math.round(u * G.mr), Hp = v.H = oy + vr * u + Math.round(u * G.mb);
        const vopen = new Uint8Array(cells);
        v.v2l = new Int16Array(cells);
        for (let i = 0; i < cells; i++) { const p = viewXY(rot, cx(i), cy(i)), vi = p[1] * vc + p[0]; vopen[vi] = turn(open[i], rot); v.v2l[vi] = i; }
        const gv = viewXY(rot, gx, gy);          /* always in the top row */
        const hWall = (x, line) => line === 0 ? x !== gv[0] : line === vr ? true : !(vopen[line * vc + x] & N);
        const vWall = (line, y) => line === 0 || line === vc ? true : !(vopen[y * vc + line] & W);
        /* The hedges as tiles that do not overlap: a square at each crossing and a run along each wall. */
        const tiles = [], X = i => ox + i * u - (tx >> 1), Y = j => oy + j * u - (ty >> 1), rr = Math.min(tx, ty) * 0.45;
        for (let j = 0; j <= vr; j++) for (let i = 0; i <= vc; i++) {
          const up = j > 0 && vWall(i, j - 1), dn = j < vr && vWall(i, j), lf = i > 0 && hWall(i - 1, j), rt = i < vc && hWall(i, j);
          if (up || dn || lf || rt) tiles.push({ x: X(i), y: Y(j), w: tx, h: ty, r: [!up && !lf ? rr : 0, !up && !rt ? rr : 0, !dn && !rt ? rr : 0, !dn && !lf ? rr : 0], rim: i === 0 || j === 0 || i === vc || j === vr });
        }
        for (let j = 0; j <= vr; j++) for (let i = 0; i < vc; i++) if (hWall(i, j)) tiles.push({ x: X(i) + tx, y: Y(j), w: u - tx, h: ty, rim: j === 0 || j === vr });
        for (let j = 0; j < vr; j++) for (let i = 0; i <= vc; i++) if (vWall(i, j)) tiles.push({ x: X(i), y: Y(j) + ty, w: tx, h: u - ty, rim: i === 0 || i === vc });
        const trace = (q, list, dx, dy) => { for (const t of list) { if (t.r && (t.r[0] || t.r[1] || t.r[2] || t.r[3])) rrect(q, t.x + dx, t.y + dy, t.w, t.h, t.r); else q.rect(t.x + dx, t.y + dy, t.w, t.h); } };

        /* gravel */
        const tile = mk(192, 192), tg = tile.getContext('2d');
        tg.fillStyle = '#b4aa92'; tg.fillRect(0, 0, 192, 192);
        for (let k = 0; k < 4200; k++) {
          tg.fillStyle = art() < 0.5 ? 'rgba(58,52,42,' + (0.1 + art() * 0.22) + ')' : 'rgba(240,232,210,' + (0.07 + art() * 0.2) + ')';
          tg.beginPath(); tg.arc(art() * 192, art() * 192, 0.4 + art() * u / 38, 0, TAU); tg.fill();
        }
        const base = v.base = mk(Wp, Hp), b = base.getContext('2d');
        b.fillStyle = '#0a110c'; b.fillRect(0, 0, Wp, Hp);
        b.fillStyle = b.createPattern(tile, 'repeat'); b.fillRect(ox, oy, vc * u, vr * u);
        b.fillRect(ox + gv[0] * u, oy - ty, u, ty);                                   /* the threshold under the arch */
        for (let k = 0; k < vc * vr / 5; k++) {                                         /* broad drifts of tone, so the gravel is not flat */
          const bx = ox + art() * vc * u, by = oy + art() * vr * u, br = u * (0.8 + art() * 1.8), gr = b.createRadialGradient(bx, by, 0, bx, by, br);
          gr.addColorStop(0, art() < 0.5 ? 'rgba(40,34,26,0.16)' : 'rgba(255,246,222,0.09)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
          b.fillStyle = gr; b.fillRect(bx - br, by - br, br * 2, br * 2);
        }
        /* the shadow the hedges throw on the gravel (the moon is high on the left), then a tight contact shadow */
        b.save(); b.fillStyle = '#060a07'; b.beginPath(); trace(b, tiles, 0, 0);
        b.shadowColor = 'rgba(0,0,0,0.62)'; b.shadowBlur = u * 0.2; b.shadowOffsetX = u * 0.07; b.shadowOffsetY = u * 0.1; b.fill();
        b.shadowColor = 'rgba(0,0,0,0.55)'; b.shadowBlur = u * 0.07; b.shadowOffsetX = 0; b.shadowOffsetY = u * 0.02; b.fill(); b.restore();
        /* the hedge sides: the footprint drawn again and again, rising to the top face */
        for (let k = 0; k <= hh; k++) { const t = k / hh; b.fillStyle = 'rgb(' + Math.round(7 + 13 * t) + ',' + Math.round(14 + 24 * t) + ',' + Math.round(10 + 16 * t) + ')'; b.beginPath(); trace(b, tiles, 0, -k); b.fill(); }
        /* the top faces: a slightly lighter green, a leaf texture, a moonlit edge and a shaded edge */
        b.save(); b.beginPath(); trace(b, tiles, 0, -hh); b.clip();
        const top = b.createLinearGradient(0, 0, Wp, Hp);
        top.addColorStop(0, '#335f41'); top.addColorStop(1, '#234430'); b.fillStyle = top; b.fillRect(0, 0, Wp, Hp);
        for (const t of tiles) {
          for (let k = Math.round(t.w * t.h / (u * u) * 240); k > 0; k--) {
            const a = (0.022 + 0.03 * art()) * u, q = art();
            b.fillStyle = q < 0.5 ? 'rgba(98,146,100,0.3)' : q < 0.92 ? 'rgba(6,16,10,0.36)' : 'rgba(176,208,160,0.3)';
            b.beginPath(); b.ellipse(t.x + art() * t.w, t.y - hh + art() * t.h, a, a * 0.55, art() * Math.PI, 0, TAU); b.fill();
          }
        }
        const OFF = Wp + 400, edge = (color, blur, dx, dy) => {
          b.shadowColor = color; b.shadowBlur = blur; b.shadowOffsetX = OFF + dx; b.shadowOffsetY = dy; b.fillStyle = '#000';
          b.beginPath(); b.rect(-OFF - 60, -60, Wp + 120, Hp + 120); trace(b, tiles, -OFF, -hh); b.fill('evenodd');
        };
        edge('rgba(170,214,170,0.55)', Math.max(1, u * 0.03), u * 0.03, u * 0.035);
        edge('rgba(0,0,0,0.65)', Math.max(1, u * 0.06), -u * 0.04, -u * 0.045);
        b.restore();

        /* the outer hedge alone, faint and cold: laid over the dark so the garden has a shape before it is explored */
        const moon = v.moon = mk(Wp, Hp), mo = moon.getContext('2d'), rim = tiles.filter(t => t.rim);
        mo.fillStyle = 'rgb(4,8,9)'; for (let k = 0; k <= hh; k++) { mo.beginPath(); trace(mo, rim, 0, -k); mo.fill(); }
        mo.fillStyle = 'rgb(14,25,27)'; mo.beginPath(); trace(mo, rim, 0, -hh); mo.fill();

        /* the gate: a pointed stone arch seen from the front, standing in the top hedge */
        const ow = u * 0.56, pw = u * 0.15, sh = u * 0.16, ar = ow * 0.8, aR = ar + pw, ai0 = Math.acos((ar - ow / 2) / ar), ao0 = Math.acos((ar - ow / 2) / aR);
        const inner = (q, ax, by) => { q.moveTo(ax - ow / 2, by); q.lineTo(ax - ow / 2, by - sh); q.arc(ax - ow / 2 + ar, by - sh, ar, Math.PI, Math.PI + ai0); q.arc(ax + ow / 2 - ar, by - sh, ar, TAU - ai0, TAU); q.lineTo(ax + ow / 2, by); q.closePath(); };
        const outer = (q, ax, by) => { q.moveTo(ax - ow / 2 - pw, by); q.lineTo(ax - ow / 2 - pw, by - sh); q.arc(ax - ow / 2 + ar, by - sh, aR, Math.PI, Math.PI + ao0); q.arc(ax + ow / 2 - ar, by - sh, aR, TAU - ao0, TAU); q.lineTo(ax + ow / 2 + pw, by); q.closePath(); };
        const gw = Math.ceil(u * 1.3), gh = Math.ceil(u * 1.0), gbase = gh - Math.round(u * 0.08), apexIn = sh + ar * Math.sin(ai0), apexOut = sh + aR * Math.sin(ao0), lift = Math.max(2, Math.round(u * 0.06));
        const paintGate = pal => {
          const c = mk(gw, gh), q = c.getContext('2d'), ax = gw / 2, by = gbase;
          for (let k = lift; k >= 0; k--) { q.fillStyle = pal.top; q.beginPath(); outer(q, ax, by - k); q.fill(); }
          const fg = q.createLinearGradient(0, by - apexOut, 0, by); fg.addColorStop(0, pal.face1); fg.addColorStop(1, pal.face2);
          q.fillStyle = fg; q.beginPath(); outer(q, ax, by); q.fill();
          q.save(); q.beginPath(); outer(q, ax, by); inner(q, ax, by); q.clip('evenodd'); q.strokeStyle = pal.joint; q.lineWidth = Math.max(1, u * 0.02);
          for (let yy = by - u * 0.085; yy > by - sh - 1; yy -= u * 0.085) { q.beginPath(); q.moveTo(0, yy); q.lineTo(gw, yy); q.stroke(); }
          for (let k = 0; k <= 4; k++) for (const sd of [-1, 1]) { const an = (k / 4.6) * ao0, ccx = ax + sd * (ar - ow / 2); q.beginPath(); q.moveTo(ccx - sd * Math.cos(an) * ar, by - sh - Math.sin(an) * ar); q.lineTo(ccx - sd * Math.cos(an) * (aR + 2), by - sh - Math.sin(an) * (aR + 2)); q.stroke(); }
          q.restore();
          q.fillStyle = pal.jamb; q.beginPath(); inner(q, ax, by); q.fill();
          q.save(); q.beginPath(); inner(q, ax, by); q.clip();
          const ng = q.createLinearGradient(0, by - apexIn, 0, by); ng.addColorStop(0, pal.night1); ng.addColorStop(1, pal.night2);
          q.fillStyle = ng; q.beginPath(); inner(q, ax + u * 0.045, by); q.fill(); q.restore();
          q.strokeStyle = pal.line; q.lineWidth = Math.max(1, u * 0.025); q.beginPath(); outer(q, ax, by); q.stroke();
          const ky0 = by - apexIn + u * 0.02, ky1 = by - apexOut - lift - u * 0.02, kg = q.createLinearGradient(0, ky1, 0, ky0);     /* the gold keystone */
          kg.addColorStop(0, pal.gold1); kg.addColorStop(1, pal.gold2); q.fillStyle = kg;
          q.beginPath(); q.moveTo(ax - u * 0.045, ky0); q.lineTo(ax - u * 0.085, ky1); q.lineTo(ax + u * 0.085, ky1); q.lineTo(ax + u * 0.045, ky0); q.closePath(); q.fill(); q.strokeStyle = pal.line; q.stroke();
          return c;
        };
        v.gateLit = paintGate({ top: '#b9b09a', face1: '#9a917c', face2: '#6d6658', joint: 'rgba(40,36,28,0.55)', jamb: '#3c382f', night1: '#070b14', night2: '#182233', line: '#26221b', gold1: '#fbe6a8', gold2: '#b98f3e' });
        v.gateMoon = paintGate({ top: '#2c323b', face1: '#232830', face2: '#161a20', joint: 'rgba(0,0,0,0.5)', jamb: '#0c0e12', night1: '#04060a', night2: '#0b111b', line: '#090b0e', gold1: '#a88f52', gold2: '#6a5428' });
        v.gcx = ox + (gv[0] + 0.5) * u; v.gby = oy - (ty >> 1) + ty; v.gx0 = Math.round(v.gcx - gw / 2); v.gy0 = v.gby - gbase;
        v.inner = inner; v.gOpen = apexIn; v.gKey = v.gby - (apexIn + apexOut) / 2 - lift / 2; v.ow = ow;

        /* small things: a coin, the shield, the pool of light */
        const cr = Math.max(3, u * 0.135), cs = Math.ceil(cr * 3.6), coin = v.coin = mk(cs, cs), cq = coin.getContext('2d'), cm = cs / 2;
        cq.fillStyle = 'rgba(0,0,0,0.45)'; cq.beginPath(); cq.ellipse(cm + cr * 0.25, cm + cr * 0.55, cr * 0.95, cr * 0.5, 0, 0, TAU); cq.fill();
        cq.fillStyle = '#6b4c17'; cq.beginPath(); cq.ellipse(cm, cm + cr * 0.16, cr, cr * 0.86, 0, 0, TAU); cq.fill();
        const cg = cq.createRadialGradient(cm - cr * 0.35, cm - cr * 0.4, cr * 0.1, cm, cm, cr);
        cg.addColorStop(0, '#fff6cf'); cg.addColorStop(0.35, '#efcf78'); cg.addColorStop(0.8, '#c0943c'); cg.addColorStop(1, '#8a6524');
        cq.fillStyle = cg; cq.beginPath(); cq.ellipse(cm, cm, cr, cr * 0.86, 0, 0, TAU); cq.fill();
        cq.strokeStyle = 'rgba(60,40,8,0.8)'; cq.lineWidth = Math.max(1, cr * 0.12); cq.stroke();
        cq.strokeStyle = 'rgba(120,84,24,0.7)'; cq.lineWidth = Math.max(0.75, cr * 0.1); cq.beginPath(); cq.ellipse(cm, cm, cr * 0.6, cr * 0.5, 0, 0, TAU); cq.stroke();
        v.cr = cr; v.cs = cs;
        const sw = u * 0.4, shh = u * 0.48, sc = v.shield = mk(sw + 8, shh + 10), sq = sc.getContext('2d'), sm = (sw + 8) / 2;
        const shape = q => { q.beginPath(); q.moveTo(sm, 3); q.lineTo(sm + sw / 2, 3 + shh * 0.1); q.lineTo(sm + sw / 2, 3 + shh * 0.45); q.bezierCurveTo(sm + sw / 2, 3 + shh * 0.72, sm + sw * 0.22, 3 + shh * 0.9, sm, 3 + shh); q.bezierCurveTo(sm - sw * 0.22, 3 + shh * 0.9, sm - sw / 2, 3 + shh * 0.72, sm - sw / 2, 3 + shh * 0.45); q.lineTo(sm - sw / 2, 3 + shh * 0.1); q.closePath(); };
        sq.save(); sq.shadowColor = 'rgba(0,0,0,0.6)'; sq.shadowBlur = u * 0.08; sq.shadowOffsetX = u * 0.03; sq.shadowOffsetY = u * 0.05;
        const sg = sq.createLinearGradient(0, 0, sw, shh); sg.addColorStop(0, '#8d1f37'); sg.addColorStop(1, '#3d0b18'); sq.fillStyle = sg; shape(sq); sq.fill(); sq.restore();
        sq.strokeStyle = '#ecd296'; sq.lineWidth = Math.max(1.2, u * 0.045); shape(sq); sq.stroke();
        sq.lineWidth = Math.max(1.2, u * 0.05); sq.beginPath(); sq.moveTo(sm - sw * 0.24, 3 + shh * 0.6); sq.lineTo(sm, 3 + shh * 0.34); sq.lineTo(sm + sw * 0.24, 3 + shh * 0.6); sq.stroke();
        v.shape = shape; v.sw = sw + 8; v.sh = shh + 10;
        const R = v.R = Math.round(u * 3.15), disc = stops => { const c = mk(R * 2, R * 2), q = c.getContext('2d'), gr = q.createRadialGradient(R, R, 0, R, R, R); stops.forEach(s => gr.addColorStop(s[0], s[1])); q.fillStyle = gr; q.fillRect(0, 0, R * 2, R * 2); return c; };
        v.light = disc([[0, 'rgba(255,255,255,1)'], [0.3, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.9)'], [0.68, 'rgba(255,255,255,0.62)'], [0.82, 'rgba(255,255,255,0.3)'], [0.93, 'rgba(255,255,255,0.1)'], [1, 'rgba(255,255,255,0)']]);
        v.glow = disc([[0, 'rgba(255,178,94,0.34)'], [0.3, 'rgba(255,170,84,0.2)'], [0.62, 'rgba(255,160,70,0.07)'], [1, 'rgba(255,150,60,0)']]);
        v.fog = mk(Wp, Hp); v.fogG = v.fog.getContext('2d'); v.lightCv = mk(Wp, Hp); v.lightG = v.lightCv.getContext('2d');
        /* the fog masks: four pixels a cell, stretched soft, with a ring of cells round the edge for the outer hedge */
        const K = 4, mw = (vc + 2) * K, mh = (vr + 2) * K;
        v.K = K; v.mw = mw; v.mh = mh; v.memCv = mk(mw, mh); v.litCv = mk(mw, mh); v.memG = v.memCv.getContext('2d'); v.litG = v.litCv.getContext('2d');
        v.memImg = v.memG.createImageData(mw, mh); v.litImg = v.litG.createImageData(mw, mh);
        v.memImg.data.fill(255); v.litImg.data.fill(255);
        v.mcell = new Int16Array((vc + 2) * (vr + 2));
        for (let my = 0; my < vr + 2; my++) for (let mx = 0; mx < vc + 2; mx++) v.mcell[my * (vc + 2) + mx] = v.v2l[U.clamp(my - 1, 0, vr - 1) * vc + U.clamp(mx - 1, 0, vc - 1)];
        v.mx = ox - u; v.my = oy - u - Math.round(hh / 2); v.mW = (vc + 2) * u; v.mH = (vr + 2) * u;
        v.vig = g.createRadialGradient(Wp / 2, Hp / 2, Math.min(Wp, Hp) * 0.34, Wp / 2, Hp / 2, Math.hypot(Wp, Hp) * 0.56);
        v.vig.addColorStop(0, 'rgba(0,0,0,0)'); v.vig.addColorStop(1, 'rgba(0,0,0,0.62)');
        return v;
      }
      function mask(v, img, mg, levels) {
        const d = img.data, K = v.K, mw = v.mw, wide = v.vc + 2, tall = v.vr + 2;
        for (let my = 0; my < tall; my++) for (let mx = 0; mx < wide; mx++) {
          const a = Math.round(levels[v.mcell[my * wide + mx]] * 255);
          for (let yy = 0; yy < K; yy++) { let o = ((my * K + yy) * mw + mx * K) * 4 + 3; for (let xx = 0; xx < K; xx++, o += 4) d[o] = a; }
        }
        mg.putImageData(img, 0, 0);
      }

      /* ----- one frame ----- */
      function update(dt) {
        clock += dt;
        if (cool > 0) cool -= dt;
        if (mv) { mv.t += dt; if (mv.t >= mv.dur) { mv = null; land(); } }
        if (phase === 'play' && !mv && cool <= 0) drive();
        if (bump) { bump.t += dt; if (bump.t > 0.14) bump = null; }
        if (phase === 'exit') exitT = Math.min(1, exitT + dt / 0.6);
        const kl = reduced ? 1 : Math.min(1, dt / 0.16), ks = reduced ? 1 : Math.min(1, dt / 0.32), ke = reduced ? 1 : Math.min(1, dt / 0.25);
        for (let i = 0; i < cells; i++) { litA[i] += (lit[i] - litA[i]) * kl; seenA[i] += (seen[i] - seenA[i]) * ks; }
        lamp += (lampTo - lamp) * (reduced ? 1 : Math.min(1, dt / 0.4)); gateP += (gatePTo - gateP) * ke;
        for (let k = pops.length - 1; k >= 0; k--) { pops[k].t += dt / 0.45; if (pops[k].t >= 1) pops.splice(k, 1); }
      }
      function star(q, x, y, r, a) {
        if (a <= 0.01) return;
        q.globalAlpha = a; q.fillStyle = '#fff6d8'; q.beginPath();
        q.moveTo(x, y - r); q.lineTo(x + r * 0.16, y - r * 0.16); q.lineTo(x + r, y); q.lineTo(x + r * 0.16, y + r * 0.16); q.lineTo(x, y + r); q.lineTo(x - r * 0.16, y + r * 0.16); q.lineTo(x - r, y); q.lineTo(x - r * 0.16, y - r * 0.16); q.closePath(); q.fill();
        q.globalAlpha = 1;
      }
      function walker(v, x, y, alpha) {
        const s = v.u, bob = mv && !reduced ? Math.abs(Math.sin(mv.t / mv.dur * Math.PI)) * s * 0.03 : 0, yy = y - bob, f = facing;
        g.save(); g.globalAlpha = alpha;
        g.fillStyle = 'rgba(0,0,0,0.5)'; g.beginPath(); g.ellipse(x + s * 0.03, y + s * 0.06, s * 0.21, s * 0.085, 0, 0, TAU); g.fill();
        const cg = g.createLinearGradient(x - f * s * 0.22, 0, x + f * s * 0.22, 0); cg.addColorStop(0, '#1b060d'); cg.addColorStop(1, '#5b1a2e');
        g.fillStyle = cg; g.strokeStyle = '#0b0306'; g.lineWidth = Math.max(1, s * 0.022);
        g.beginPath(); g.moveTo(x - s * 0.09, yy - s * 0.37); g.bezierCurveTo(x - s * 0.21, yy - s * 0.28, x - s * 0.25, yy - s * 0.02, x - s * 0.2, yy + s * 0.05);
        g.quadraticCurveTo(x, yy + s * 0.11, x + s * 0.2, yy + s * 0.05); g.bezierCurveTo(x + s * 0.25, yy - s * 0.02, x + s * 0.21, yy - s * 0.28, x + s * 0.09, yy - s * 0.37); g.closePath(); g.fill(); g.stroke();
        const hg = g.createRadialGradient(x + f * s * 0.04, yy - s * 0.44, s * 0.01, x, yy - s * 0.41, s * 0.12); hg.addColorStop(0, '#7a2a41'); hg.addColorStop(1, '#2c0c17');
        g.fillStyle = hg; g.beginPath(); g.arc(x, yy - s * 0.41, s * 0.11, 0, TAU); g.fill(); g.stroke();
        const lx = x + f * s * 0.27, ly = yy - s * 0.2;                               /* the arm and the lantern */
        g.strokeStyle = '#431322'; g.lineWidth = Math.max(1.5, s * 0.06); g.lineCap = 'round'; g.beginPath(); g.moveTo(x + f * s * 0.1, yy - s * 0.25); g.lineTo(lx, ly - s * 0.1); g.stroke();
        g.strokeStyle = '#c9a45c'; g.lineWidth = Math.max(1, s * 0.022); g.beginPath(); g.arc(lx, ly - s * 0.07, s * 0.035, Math.PI, TAU); g.stroke();
        g.fillStyle = '#fff3c4'; g.beginPath(); g.rect(lx - s * 0.045, ly - s * 0.07, s * 0.09, s * 0.12); g.fill(); g.stroke();
        g.restore();
        return { x: lx, y: ly };
      }
      function draw() {
        const v = V;
        if (!v) return;
        const u = v.u, e = mv ? mv.t / mv.dur : 1, p = spot(v, mv ? mv.fx + (px - mv.fx) * e : px, mv ? mv.fy + (py - mv.fy) * e : py);
        if (bump && !reduced) { const k = Math.sin(bump.t / 0.14 * Math.PI) * u * 0.07; p.x += (bump.d === E ? k : bump.d === W ? -k : 0); p.y += (bump.d === S ? k : bump.d === N ? -k : 0); }
        if (phase === 'exit') { const k = reduced ? 1 : exitT; p.x += (v.gcx - p.x) * k; p.y += (v.gby - u * 0.1 - p.y) * k; }
        const fl = reduced ? 1 : 1 + 0.03 * Math.sin(clock * 11.3) + 0.022 * Math.sin(clock * 17.7 + 1.3) + 0.018 * Math.sin(clock * 5.1 + 0.7);
        const R = v.R * (1 + (fl - 1) * 0.8), Lx = p.x + facing * u * 0.1, Ly = p.y - u * 0.2;
        g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
        g.drawImage(v.base, 0, 0);
        if (shieldI >= 0 && seen[shieldI]) {
          const q = spot(v, cx(shieldI), cy(shieldI));
          if (shieldHere) {
            const pulse = reduced ? 0.5 : 0.5 + 0.25 * Math.sin(clock * 2.2), hg = g.createRadialGradient(q.x, q.y - u * 0.12, 0, q.x, q.y - u * 0.12, u * 0.5);
            hg.addColorStop(0, 'rgba(236,210,150,' + 0.5 * pulse + ')'); hg.addColorStop(1, 'rgba(236,210,150,0)');
            g.globalCompositeOperation = 'lighter'; g.fillStyle = hg; g.fillRect(q.x - u * 0.5, q.y - u * 0.62, u, u); g.globalCompositeOperation = 'source-over';
            g.drawImage(v.shield, Math.round(q.x - v.sw / 2), Math.round(q.y - v.sh * 0.62));
          } else if (shieldBy !== ctx.human) {   /* the mark where it lay */
            g.save(); g.translate(Math.round(q.x - v.sw / 2), Math.round(q.y - v.sh * 0.62)); g.strokeStyle = 'rgba(40,34,26,0.5)'; g.lineWidth = Math.max(1, u * 0.03); g.setLineDash([u * 0.06, u * 0.05]); v.shape(g); g.stroke(); g.restore();
          }
        }
        for (const c of coins) {
          if (c.taken || !seen[c.i]) continue;
          const q = spot(v, c.x, c.y);
          g.drawImage(v.coin, Math.round(q.x - v.cs / 2), Math.round(q.y - v.cs / 2));
          g.globalCompositeOperation = 'lighter'; star(g, q.x - v.cr * 0.4, q.y - v.cr * 0.45, v.cr * 1.1, litA[c.i] * (reduced ? 0.5 : Math.pow(Math.max(0, Math.sin(clock * 1.9 + c.ph)), 6))); g.globalCompositeOperation = 'source-over';
        }
        const lan = walker(v, p.x, p.y, phase === 'exit' ? 1 - U.clamp((exitT - 0.5) * 2, 0, 1) : 1);
        g.globalCompositeOperation = 'lighter'; g.globalAlpha = U.clamp(0.9 * lamp * fl, 0, 1); g.drawImage(v.glow, Lx - R, Ly - R, R * 2, R * 2);
        /* the dark: opaque where nothing has been seen, thinner over what is remembered, cut away by the lantern */
        mask(v, v.memImg, v.memG, seenA); mask(v, v.litImg, v.litG, litA);
        const f = v.fogG, l = v.lightG;
        f.globalCompositeOperation = 'source-over'; f.globalAlpha = 1; f.fillStyle = FOG; f.fillRect(0, 0, v.W, v.H);
        f.globalCompositeOperation = 'destination-out'; f.globalAlpha = MEMORY; f.drawImage(v.memCv, v.mx, v.my, v.mW, v.mH);
        l.globalCompositeOperation = 'source-over'; l.globalAlpha = 1; l.clearRect(0, 0, v.W, v.H);
        l.globalAlpha = U.clamp(lamp * (0.97 + (fl - 1)), 0, 1); l.drawImage(v.light, Lx - R, Ly - R, R * 2, R * 2);
        l.globalAlpha = 1; l.globalCompositeOperation = 'destination-in'; l.drawImage(v.litCv, v.mx, v.my, v.mW, v.mH);
        f.globalAlpha = 1; f.drawImage(v.lightCv, 0, 0);
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.drawImage(v.fog, 0, 0);
        g.globalCompositeOperation = 'lighter'; g.drawImage(v.moon, 0, 0);
        /* the gate shows faintly from anywhere, and fully by lantern light */
        const gl = litA[gateI] * U.clamp(1.2 - Math.hypot(Lx - v.gcx, Ly - v.gby) / (v.R * 0.95), 0, 1) * lamp;
        g.globalCompositeOperation = 'source-over'; g.drawImage(v.gateMoon, v.gx0, v.gy0);
        if (gl > 0.01) { g.globalAlpha = gl; g.drawImage(v.gateLit, v.gx0, v.gy0); g.globalAlpha = 1; }
        if (gateP > 0.01) {   /* the iron grille */
          g.save(); g.beginPath(); v.inner(g, v.gcx, v.gby); g.clip();
          const drop = (gateP - 1) * v.gOpen, x0 = v.gcx - v.ow / 2, bw = Math.max(1.5, u * 0.035);
          g.fillStyle = gl > 0.3 ? '#3a3d45' : '#1c1f25';
          for (let k = 0; k <= 4; k++) { const bx = x0 + v.ow * (k + 0.5) / 5; g.fillRect(bx - bw / 2, v.gby - v.gOpen + drop - 2, bw, v.gOpen); g.beginPath(); g.moveTo(bx - bw, v.gby + drop - 2); g.lineTo(bx, v.gby + drop + bw * 1.6); g.lineTo(bx + bw, v.gby + drop - 2); g.fill(); }
          for (let k = 1; k <= 3; k++) g.fillRect(x0, v.gby + drop - v.gOpen * k / 3.4, v.ow, bw);
          g.restore();
        }
        g.globalCompositeOperation = 'lighter';
        const tw = reduced ? 0.6 : 0.55 + 0.25 * Math.sin(clock * 1.7), kg = g.createRadialGradient(v.gcx, v.gKey, 0, v.gcx, v.gKey, u * 0.34);
        kg.addColorStop(0, 'rgba(240,206,128,' + 0.55 * tw + ')'); kg.addColorStop(1, 'rgba(240,206,128,0)'); g.fillStyle = kg; g.fillRect(v.gcx - u * 0.34, v.gKey - u * 0.34, u * 0.68, u * 0.68);
        star(g, v.gcx, v.gKey, u * 0.13, tw * 0.8);
        for (const c of coins) {   /* gold that has been seen stays as a faint glint in the memory of the place */
          if (c.taken || !seen[c.i] || litA[c.i] > 0.6) continue;
          const q = spot(v, c.x, c.y);
          g.globalAlpha = 0.5 * (1 - litA[c.i]); g.fillStyle = '#c9a45c'; g.beginPath(); g.arc(q.x, q.y, Math.max(1.5, v.cr * 0.55), 0, TAU); g.fill();
        }
        g.globalAlpha = 1;
        if (routeTo >= 0) {   /* where a tap is taking you */
          const q = spot(v, cx(routeTo), cy(routeTo)), a = reduced ? 0.7 : 0.55 + 0.25 * Math.sin(clock * 6);
          g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(236,210,150,' + a + ')'; g.lineWidth = Math.max(1.2, u * 0.035);
          g.beginPath(); g.ellipse(q.x, q.y, u * 0.2, u * 0.15, 0, 0, TAU); g.stroke(); g.globalCompositeOperation = 'lighter';
        }
        if (phase !== 'exit' || exitT < 0.75) {   /* the flame itself */
          const bg = g.createRadialGradient(lan.x, lan.y, 0, lan.x, lan.y, u * 0.3);
          bg.addColorStop(0, 'rgba(255,238,190,' + 0.95 * lamp + ')'); bg.addColorStop(0.3, 'rgba(255,200,120,' + 0.42 * lamp + ')'); bg.addColorStop(1, 'rgba(255,170,80,0)');
          g.fillStyle = bg; g.fillRect(lan.x - u * 0.3, lan.y - u * 0.3, u * 0.6, u * 0.6);
        }
        for (const o of pops) {
          const q = spot(v, o.x, o.y), t = o.t;
          g.strokeStyle = 'rgba(255,236,170,' + (1 - t) * 0.8 + ')'; g.lineWidth = Math.max(1, u * 0.03); g.beginPath(); g.arc(q.x, q.y, u * (0.12 + 0.3 * t), 0, TAU); g.stroke();
          star(g, q.x, q.y - u * 0.5 * t, u * 0.2 * (1 - t * 0.5), 1 - t);
        }
        g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.fillStyle = v.vig; g.fillRect(0, 0, v.W, v.H);
      }
      function frame(now) {
        raf = requestAnimationFrame(frame);
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
        last = now;
        if (ctx.paused && ctx.paused()) return;
        update(dt); draw();
      }

      /* ----- input ----- */
      const KEYS = { ArrowUp: N, ArrowRight: E, ArrowDown: S, ArrowLeft: W, w: N, d: E, s: S, a: W, W: N, D: E, S: S, A: W };
      const offKeys = kit.keys((key, ev) => { const d = KEYS[key]; if (!d || ev.ctrlKey || ev.metaKey || ev.altKey) return; ev.preventDefault(); if (!ev.repeat) press(d, 'key'); });
      const onKeyUp = ev => { const d = KEYS[ev.key]; if (d) release(d, 'key'); };
      const onBlur = () => { held.length = 0; wrap.querySelectorAll('.mz-key.on').forEach(b => b.classList.remove('on')); };
      document.addEventListener('keyup', onKeyUp); root.addEventListener('blur', onBlur);
      const padEl = wrap.querySelector('.mz-pad'), keyOf = ev => ev.target && ev.target.closest ? ev.target.closest('.mz-key') : null;
      const padDown = ev => { const b = keyOf(ev); if (!b) return; ev.preventDefault(); try { b.setPointerCapture(ev.pointerId); } catch (e) { /* not capturable */ } b.classList.add('on'); press(+b.dataset.d, 'pad'); };
      const padUp = ev => { const b = keyOf(ev); if (!b) return; b.classList.remove('on'); release(+b.dataset.d, 'pad'); };
      const padClick = ev => { const b = keyOf(ev); if (b && ev.detail === 0) { press(+b.dataset.d, 'tap'); release(0, 'tap'); } };   /* Enter or Space on a focused arrow */
      padEl.addEventListener('pointerdown', padDown); padEl.addEventListener('pointerup', padUp); padEl.addEventListener('pointercancel', padUp); padEl.addEventListener('lostpointercapture', padUp);
      padEl.addEventListener('click', padClick); padEl.addEventListener('contextmenu', ev => ev.preventDefault());
      const onTap = ev => {
        if (!V) return;
        const r = canvas.getBoundingClientRect(), k = canvas.width / r.width, vx = U.clamp(Math.floor(((ev.clientX - r.left) * k - V.ox) / V.u), 0, V.vc - 1), vy = U.clamp(Math.floor(((ev.clientY - r.top) * k - V.oy + V.hh / 2) / V.u), 0, V.vr - 1), li = V.v2l[vy * V.vc + vx];
        walkTo(cx(li), cy(li));
      };
      canvas.addEventListener('click', onTap);
      const ro = new ResizeObserver(() => layout());
      ro.observe(hud.stage);

      /* ----- begin ----- */
      ai.forEach(a => team.set(a.m.id, 0, '0/' + COINS));
      hud.setTime(total, total); showGold(); look(); layout();
      say('Use the pad, or tap a path you have seen.', 0, 0);
      raf = requestAnimationFrame(frame);

      return {
        destroy() {
          destroyed = true; cancelAnimationFrame(raf); timer.stop(); cancels.forEach(c => c()); offKeys(); ro.disconnect();
          document.removeEventListener('keyup', onKeyUp); root.removeEventListener('blur', onBlur);
          if (hud.wrap.parentNode) hud.wrap.parentNode.removeChild(hud.wrap);
        },
        debug: {
          /* Walks to a few coins that are nearly on the way and then to the gate, through step(), at a run. */
          win() {
            if (phase !== 'play') return whenDone;
            haste = true; held.length = 0; queued = 0; mv = null; cool = 0;
            let at = idx(px, py);
            const plan = [], pool = coins.filter(c => !c.taken).map(c => c.i), notGate = j => j !== gateI;
            for (let k = 0; k < 3 && pool.length; k++) {
              const f = flood(open, cols, at, notGate);
              let best = -1, bd = 1e9;
              pool.forEach((i, n) => { if (f.dist[i] < 0) return; const d = f.dist[i] + fromGate[i] - fromGate[at]; if (d < bd) { bd = d; best = n; } });
              if (best < 0) break;
              const to = pool.splice(best, 1)[0];
              plan.push(...trail(f.prev, cols, at, to)); at = to;
            }
            plan.push(...trail(flood(open, cols, at).prev, cols, at, gateI));
            route = plan; routeTo = gateI;
            return whenDone;
          },
          lose() { if (phase === 'play') timer.add(-timer.left() - 0.01); return whenDone; },
          state() {
            return { cols, rows, pos: { x: px, y: py }, gate: { x: gx, y: gy }, coinsLeft: coins.filter(c => !c.taken).length, shieldAt: shieldHere ? { x: cx(shieldI), y: cy(shieldI) } : null,
              start: { x: sx, y: sy }, coins: coins.filter(c => !c.taken).map(c => ({ x: c.x, y: c.y })), carried, total: COINS, phase, moving: !!mv, open: Array.from(open), seen: Array.from(seen),
              shieldBy, rival: rival ? { id: rival.m.id, at: rivalAt } : null, mates: ai.map(a => ({ id: a.m.id, exit: a.exit, late: a.late, coins: a.coins, state: a.state })), view: V ? { rot: V.rot, mode: V.mode, cell: V.u } : null };
          },
          /* Page coordinates of the middle of a cell, for tests that click. */
          point(x, y) { if (!V) return null; const r = canvas.getBoundingClientRect(), k = r.width / canvas.width, p = spot(V, x, y); return { x: r.left + p.x * k, y: r.top + p.y * k }; }
        }
      };
    }
  };
  C.missions.register(DEF);
})(typeof window !== 'undefined' ? window : globalThis);
