/* House of Traitors: shared mission M07, "The Lantern Garden".
   Everybody moves their own figure through a formal garden on the television, carrying treasure from chests back to
   the gatehouse while lantern towers sweep the paths. The television shows where each lantern points now; each phone
   privately shows where one lantern turns next, so the table has to call out to each other.
   One file: rules (server and browser), tv view and phone view (browser only). See CONTRACT.md in this folder. */
(function (root) {
  'use strict';
  const C = root.CASTLE = root.CASTLE || {};

  /* ---------------------------------------------------------------- numbers */
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const DKEY = ['n', 'e', 's', 'w'], DWORD = ['north', 'east', 'south', 'west'];
  const LAMPS = ['Rose', 'Thistle', 'Ivy', 'Marigold', 'Bluebell', 'Lily'];
  const LAMP_TINT = ['#d9788f', '#a48ad6', '#6fb588', '#e39a3c', '#6aa3dc', '#efe9d6'];
  const PERIOD = [3.2, 2.6, 2.0];      // seconds between turns, by difficulty
  const MOVE_GAP = 0.22;               // one move per seat per this many seconds
  const STUN = 4, STUN_SLOW = 2.5;     // the wait after being seen
  const GRACE_SLOW = 1.5;              // a player with assist.slow is only seen if still there this much later
  const MERCY = 1.5;                   // after the wait ends, this long before a lantern can see you again
  const WATCH = 90;                    // the watch changes this often
  const PIECES = 2, RICH = 4;          // pieces in an ordinary chest, and in a rich one behind a gate
  const SUCCESS = 0.6;                 // share of the pieces that counts as a success
  const EPS = 1e-6;

  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const solid = ch => ch === '#' || ch === 'T';
  const safe = ch => ch === 'a' || ch === 'h';
  const gateName = (count, i) => count <= 1 ? 'iron' : count === 2 ? ['west', 'east'][i] : ['west', 'middle', 'east'][i];
  const lampCount = n => clamp(Math.ceil(n / 2) + 1, 3, 6);
  const gateCount = n => n >= 2 ? clamp(Math.floor(n / 3), 1, 3) : 0;
  const sizeFor = (n, practice) => practice ? [11, 6] : n <= 6 ? [13, 7] : n <= 10 ? [15, 8] : [17, 9];

  /* The squares a lantern at (x, y) lights when it points in direction d. Light stops at a hedge, a tower or the gatehouse;
     it passes through iron gates and over arbours (which shelter whoever stands in them). */
  function ray(g, W, H, x, y, d) {
    const out = [];
    let cx = x + DX[d], cy = y + DY[d];
    while (cx >= 0 && cy >= 0 && cx < W && cy < H) {
      const ch = g[cy][cx];
      if (solid(ch) || ch === 'h') break;
      out.push(cy * W + cx);
      cx += DX[d]; cy += DY[d];
    }
    return out;
  }
  /* lamps: [[x, y, dir]] -> array of W*H flags */
  function litMap(g, W, H, lamps) {
    const m = new Array(W * H).fill(0);
    lamps.forEach(l => ray(g, W, H, l[0], l[1], l[2]).forEach(c => { m[c] = 1; }));
    return m;
  }
  function bfs(W, H, pass, sources) {
    const d = new Array(W * H).fill(-1), q = [];
    sources.forEach(s => { if (d[s] < 0) { d[s] = 0; q.push(s); } });
    for (let i = 0; i < q.length; i++) {
      const c = q[i], x = c % W, y = (c - x) / W;
      for (let k = 0; k < 4; k++) {
        const nx = x + DX[k], ny = y + DY[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const n = ny * W + nx;
        if (d[n] >= 0 || !pass(nx, ny)) continue;
        d[n] = d[c] + 1; q.push(n);
      }
    }
    return d;
  }

  /* ---------------------------------------------------------------- the garden */
  function attempt(n, seed, a, o) {
    const r = C.rng(seed);
    const pick = arr => arr[Math.floor(r() * arr.length)];
    const [W, H] = sizeFor(n, o.practice);
    const g = [];
    for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
    const hw = W <= 13 ? 3 : 5, hx0 = (W - hw) / 2, hy = H - 1;
    const home = [], prot = {};
    for (let x = 0; x < W; x++) {
      if (x >= hx0 && x < hx0 + hw) { g[hy][x] = 'h'; home.push(hy * W + x); prot[(hy - 1) * W + x] = 1; }
      else g[hy][x] = '#';
    }
    const pass = (x, y) => !solid(g[y][x]) && g[y][x] !== 'x';
    const connected = () => {
      const d = bfs(W, H, pass, home);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (pass(x, y) && d[y * W + x] < 0) return false;
      return true;
    };
    const block = (x, y) => { // would (x, y) complete a 2x2 block of hedge?
      for (let oy = -1; oy <= 0; oy++) for (let ox = -1; ox <= 0; ox++) {
        let all = true;
        for (let j = 0; j < 2 && all; j++) for (let i = 0; i < 2 && all; i++) {
          const cx = x + ox + i, cy = y + oy + j;
          if (cx < 0 || cy < 0 || cx >= W || cy >= H || g[cy][cx] !== '#') all = false;
        }
        if (all) return true;
      }
      return false;
    };

    /* hedges: clipped runs, mirrored left to right like a formal garden */
    const dens = (o.practice ? 0.17 : 0.27) - Math.min(a, 120) * 0.0007;
    const area = W * (H - 1);
    let hedge = 0, tries = 0;
    while (hedge < dens * area && tries++ < 420) {
      const hor = r() < 0.5, len = 2 + Math.floor(r() * (hor ? 3 : 2));
      const x0 = Math.floor(r() * Math.ceil(W / 2)), y0 = Math.floor(r() * (H - 1));
      const cells = {}; let bad = false;
      for (let i = 0; i < len; i++) {
        const cx = x0 + (hor ? i : 0), cy = y0 + (hor ? 0 : i);
        if (cx >= W || cy >= H - 1) { bad = true; break; }
        cells[cy * W + cx] = 1; cells[cy * W + (W - 1 - cx)] = 1;
      }
      if (bad) continue;
      const list = Object.keys(cells).map(Number);
      if (list.some(c => prot[c] || g[(c - c % W) / W][c % W] !== '.')) continue;
      list.forEach(c => { g[(c - c % W) / W][c % W] = '#'; });
      if (list.some(c => block(c % W, (c - c % W) / W)) || !connected()) { list.forEach(c => { g[(c - c % W) / W][c % W] = '.'; }); continue; }
      hedge += list.length;
    }

    /* lantern towers: where they can see down at least two long paths, well apart */
    const Ln = o.practice ? 1 : lampCount(n);
    const lamps = [];
    for (let li = 0; li < Ln; li++) {
      let placed = false;
      for (let minD = 4; minD >= 2 && !placed; minD--) {
        const cands = [];
        for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) {
          if (g[y][x] === 'T' || prot[y * W + x]) continue;
          if (y >= H - 2 || (y >= H - 3 && x >= hx0 - 1 && x <= hx0 + hw)) continue; // never on the walk in front of the gatehouse
          if (lamps.some(l => Math.abs(l.x - x) + Math.abs(l.y - y) < minD)) continue;
          let cnt = 0, sum = 0;
          for (let d = 0; d < 4; d++) { const len = ray(g, W, H, x, y, d).length; if (len >= 2) { cnt++; sum += Math.min(len, 6); } }
          if (cnt < 2) continue;
          cands.push({ x, y, s: cnt * 3 + sum * 0.5 + r() * 4 - (o.practice ? 3 * (Math.abs(x - (W - 1) / 2) + Math.abs(y - (H - 2) / 2)) : 0) });
        }
        cands.sort((p, q) => q.s - p.s);
        for (let i = 0; i < cands.length && i < 12 && !placed; i++) {
          const c = cands[i], was = g[c.y][c.x];
          g[c.y][c.x] = 'T';
          if (was === '.' && !connected()) { g[c.y][c.x] = was; continue; }
          lamps.push({ x: c.x, y: c.y }); placed = true;
        }
      }
      if (!placed) return null;
    }
    lamps.sort((p, q) => p.x - q.x || p.y - q.y);
    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i], valid = [];
      for (let d = 0; d < 4; d++) if (ray(g, W, H, l.x, l.y, d).length >= 2) valid.push(d);
      if (valid.length < 2) return null;
      let len = o.practice ? 4 : 4 + Math.floor(r() * 3);
      if (valid.length === 2 && len % 2) len++;
      let pat = null;
      for (let t = 0; t < 40 && !pat; t++) {
        const p = [];
        for (let k = 0; k < len; k++) {
          const ch = valid.filter(d => d !== p[k - 1] && !(k === len - 1 && d === p[0]));
          if (!ch.length) break;
          p.push(pick(ch));
        }
        if (p.length === len) pat = p;
      }
      if (!pat) { pat = []; for (let k = 0; k < (len % 2 ? len + 1 : len); k++) pat.push(valid[k % 2]); }
      l.nm = i; l.pat = pat;
    }

    /* arbours: cover, set where the light falls */
    const cover = new Array(W * H).fill(0);
    lamps.forEach(l => { for (let d = 0; d < 4; d++) ray(g, W, H, l.x, l.y, d).forEach(c => { cover[c]++; }); });
    const An = o.practice ? 1 : W <= 13 ? 3 : W <= 15 ? 4 : 5;
    const arbs = [];
    for (let i = 0; i < An; i++) {
      let best = null;
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) {
        const c = y * W + x;
        if (g[y][x] !== '.' || prot[c] || !cover[c]) continue;
        if (arbs.some(q => Math.abs(q % W - x) + Math.abs((q - q % W) / W - y) < 3)) continue;
        const s = cover[c] * 2 + r() * 3;
        if (!best || s > best.s) best = { c, s };
      }
      if (!best) break;
      arbs.push(best.c); g[(best.c - best.c % W) / W][best.c % W] = 'a';
    }

    /* chests: spread through the far parts of the garden */
    const d0 = bfs(W, H, pass, home);
    const minHome = o.practice ? 3 : 4;
    const pool = [];
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) if (g[y][x] === '.' && !prot[y * W + x] && d0[y * W + x] >= minHome) pool.push(y * W + x);
    const nc = o.practice ? 2 : n + 3 + (o.shield ? 1 : 0);
    if (pool.length < nc + 3) return null;
    const man = (p, q) => Math.abs(p % W - q % W) + Math.abs((p - p % W) / W - (q - q % W) / W);
    const chosen = [];
    for (let i = 0; i < nc; i++) {
      let best = null;
      for (let j = 0; j < pool.length; j++) {
        const c = pool[j];
        if (chosen.indexOf(c) >= 0) continue;
        let near = 99;
        chosen.forEach(q => { near = Math.min(near, man(c, q)); });
        const s = Math.min(near, 5) + d0[c] * 0.12 + r() * 1.5 - (near < 2 ? 50 : 0);
        if (!best || s > best.s) best = { c, s };
      }
      chosen.push(best.c);
    }
    const caches = chosen.map(c => ({ x: c % W, y: (c - c % W) / W, left: o.practice ? 1 : PIECES, kind: 0 }));
    let shield = -1;
    if (o.shield && !o.practice) {
      caches.forEach((c, i) => { if (shield < 0 || d0[c.y * W + c.x] > d0[caches[shield].y * W + caches[shield].x]) shield = i; });
      caches[shield].kind = 2; caches[shield].left = 1;
    }

    /* gates: the hedge squares that, opened, save the longest walk to a chest. That chest becomes a rich one. */
    const Gn = o.practice ? 0 : gateCount(n);
    const gates = [];
    if (Gn) {
      const cands = [];
      for (let y = 0; y < H - 1; y++) for (let x = 0; x < W; x++) {
        if (g[y][x] !== '#') continue;
        const op = (ax, ay) => ax >= 0 && ay >= 0 && ax < W && ay < H - 1 && (g[ay][ax] === '.' || g[ay][ax] === 'a');
        const ns = op(x, y - 1) && op(x, y + 1), ew = op(x - 1, y) && op(x + 1, y);
        if (!ns && !ew) continue;
        g[y][x] = '.';
        const d1 = bfs(W, H, pass, home);
        g[y][x] = '#';
        let best = -1, save = 0;
        caches.forEach((c, i) => { if (c.kind !== 0) return; const s = d0[c.y * W + c.x] - d1[c.y * W + c.x]; if (s > save) { save = s; best = i; } });
        if (best < 0 || save < (a > 60 ? 2 : 3)) continue;
        const sides = ns ? [[x, y - 1], [x, y + 1]] : [[x - 1, y], [x + 1, y]];
        sides.sort((p, q) => d0[p[1] * W + p[0]] - d0[q[1] * W + q[0]]);
        cands.push({ x, y, best, hs: sides[0], s: save + r() });
      }
      cands.sort((p, q) => q.s - p.s);
      const winches = {};
      cands.forEach(c => {
        if (gates.length >= Gn) return;
        if (gates.some(q => q.best === c.best || Math.abs(q.x - c.x) + Math.abs(q.y - c.y) < 3)) return;
        /* the winch: a plain square a step or two from the gate on the gatehouse side */
        const near = bfs(W, H, (x, y) => pass(x, y) && !(x === c.x && y === c.y), [c.hs[1] * W + c.hs[0]]);
        const plain = q => g[(q - q % W) / W][q % W] === '.' && !prot[q] && !winches[q] && chosen.indexOf(q) < 0;
        let opts = [];
        for (let dist = 1; dist <= 2 && !opts.length; dist++) near.forEach((v, q) => { if (v === dist && plain(q)) opts.push(q); });
        if (!opts.length && plain(c.hs[1] * W + c.hs[0])) opts = [c.hs[1] * W + c.hs[0]];
        if (!opts.length) return;
        const w = pick(opts);
        winches[w] = 1;
        gates.push({ x: c.x, y: c.y, wx: w % W, wy: (w - w % W) / W, best: c.best });
      });
      if (gates.length < (a < 14 ? Gn : a < 28 ? Math.min(Gn, 2) : 1)) return null;
      gates.sort((p, q) => p.x - q.x || p.y - q.y);
      gates.forEach((q, i) => { g[q.y][q.x] = 'x'; caches[q.best].kind = 1; caches[q.best].left = RICH; q.nm = i; delete q.best; });
    }

    if (!solvable(g, W, H, lamps, caches, home)) return null;
    return { W, H, g: g.map(row => row.join('')), lamps, caches, gates, shield };
  }

  /* Can every chest be reached from the gatehouse and its treasure brought home without ever being seen, with every gate
     shut, by somebody who moves only three squares a beat? Searched over (square, beat of the combined lantern cycle). */
  function solvable(g, W, H, lamps, caches, home) {
    const gcd = (p, q) => q ? gcd(q, p % q) : p;
    let L = 1;
    lamps.forEach(l => { L = L * l.pat.length / gcd(L, l.pat.length); });
    const N = W * H, lit = [];
    for (let p = 0; p < L; p++) lit.push(litMap(g, W, H, lamps.map(l => [l.x, l.y, l.pat[p % l.pat.length]])));
    const ok = (c, p) => { const ch = g[(c - c % W) / W][c % W]; return !solid(ch) && ch !== 'x' && (safe(ch) || !lit[p][c]); };
    const reach = (c, p, dist) => { // squares within three steps through squares that are dark in beat p
      const out = [c];
      let edge = [c];
      if (dist) dist.push(0);
      for (let step = 1; step <= 3; step++) {
        const nextEdge = [];
        edge.forEach(e => {
          for (let k = 0; k < 4; k++) {
            const x1 = e % W + DX[k], y1 = (e - e % W) / W + DY[k];
            if (x1 < 0 || y1 < 0 || x1 >= W || y1 >= H) continue;
            const c1 = y1 * W + x1;
            if (ok(c1, p) && out.indexOf(c1) < 0) { out.push(c1); nextEdge.push(c1); if (dist) dist.push(step); }
          }
        });
        edge = nextEdge;
      }
      return out;
    };
    const F = new Uint8Array(N * L), B = new Uint8Array(N * L);
    let q = [];
    home.forEach(c => { F[c * L] = 1; q.push(c * L); });
    for (let i = 0; i < q.length; i++) {
      const s = q[i], p = s % L, c = (s - p) / L, p1 = (p + 1) % L;
      reach(c, p).forEach(c1 => { if (ok(c1, p1) && !F[c1 * L + p1]) { F[c1 * L + p1] = 1; q.push(c1 * L + p1); } });
    }
    q = [];
    home.forEach(c => { for (let p = 0; p < L; p++) { B[c * L + p] = 1; q.push(c * L + p); } });
    for (let i = 0; i < q.length; i++) {
      const s = q[i], p1 = s % L, c1 = (s - p1) / L, p = (p1 + L - 1) % L;
      if (!ok(c1, p)) continue;
      reach(c1, p).forEach(c => { if (!B[c * L + p]) { B[c * L + p] = 1; q.push(c * L + p); } });
    }
    /* a chest is fair if, in some beat, you can step to it from a square you could be standing on and be somewhere
       dark, with a way home, before the lanterns turn again */
    return caches.every(k => {
      const c = k.y * W + k.x;
      for (let p = 0; p < L; p++) {
        if (!ok(c, p)) continue;
        const p1 = (p + 1) % L, dist = [], near = reach(c, p, dist);
        for (let i = 0; i < near.length; i++) {
          if (!F[near[i] * L + p]) continue;
          for (let j = 0; j < near.length; j++) if (dist[i] + dist[j] <= 3 && ok(near[j], p1) && B[near[j] * L + p1]) return true;
        }
      }
      return false;
    });
  }

  function build(n, seed, o) {
    const s = (seed >>> 0) || 1;
    for (let a = 0; a < 400; a++) {
      const lay = attempt(n, (Math.imul(s, 2654435761) + Math.imul(a + 1, 40503) + n * 97) >>> 0, a, o);
      if (lay) return lay;
    }
    /* Never reached in testing; a plain lawn so that init can never throw. */
    const [W, H] = sizeFor(n, o.practice), g = [];
    for (let y = 0; y < H; y++) g.push(new Array(W).fill('.'));
    const hw = W <= 13 ? 3 : 5, hx0 = (W - hw) / 2;
    for (let x = 0; x < W; x++) g[H - 1][x] = x >= hx0 && x < hx0 + hw ? 'h' : '#';
    g[1][1] = 'T';
    const caches = [];
    for (let i = 0; i < (o.practice ? 2 : n + 3); i++) caches.push({ x: 2 + (i * 2) % (W - 3), y: i * 2 < W - 3 ? 0 : 2, left: o.practice ? 1 : PIECES, kind: 0 });
    return { W, H, g: g.map(row => row.join('')), lamps: [{ x: 1, y: 1, nm: 0, pat: [1, 2] }], caches, gates: [], shield: -1 };
  }

  /* ---------------------------------------------------------------- rules */
  function init(o) {
    o = o || {};
    const seats = (o.seats || []).slice(0, 16);
    const n = seats.length, practice = !!o.practice;
    const lay = build(Math.max(1, n), o.seed, { practice, shield: !!o.shield });
    const diff = clamp(o.difficulty | 0, 0, 2);
    const t0 = +o.t0 || 0, per = PERIOD[diff];
    const home = [];
    for (let x = 0; x < lay.W; x++) if (lay.g[lay.H - 1][x] === 'h') home.push(x);
    const total = lay.caches.reduce((s, c) => s + (c.kind === 2 ? 0 : c.left), 0);
    return {
      m: 'lantern', v: 1, W: lay.W, H: lay.H, g: lay.g,
      ids: seats.map(s => String(s.id)), names: seats.map(s => String(s.name == null ? s.id : s.name)),
      slow: seats.map(s => !!(o.assist && o.assist[s.id] && o.assist[s.id].slow)),
      t0, end: t0 + (+o.seconds || (practice ? 45 : 300)), max: practice ? 0 : Math.max(0, +o.max || 0), per, diff, practice,
      k: 0, turn: t0 + per, wk: 0, wt: lay.lamps.length > 1 ? t0 + WATCH : null,
      lamps: lay.lamps, caches: lay.caches,
      gates: lay.gates.map(q => ({ x: q.x, y: q.y, wx: q.wx, wy: q.wy, nm: q.nm, hold: -1, used: false, last: -1, by: [] })),
      P: seats.map((s, i) => ({ x: home[i % home.length], y: lay.H - 1, c: -1, stun: 0, mv: -9, pend: null, b: 0, seen: 0, pass: 0, held: 0 })),
      total, banked: 0, seenN: 0, over: false, endT: null, seq: 0, ev: [],
      sh: lay.shield >= 0 ? { c: lay.shield, ask: -1, taken: -1, open: false } : null
    };
  }
  const lampsNow = st => st.lamps.map(l => [l.x, l.y, l.pat[st.k % l.pat.length]]);
  const litNow = st => litMap(st.g, st.W, st.H, lampsNow(st));
  const note = (st, kind, a, b) => { st.ev.push(b == null ? [++st.seq, kind, a == null ? -1 : a] : [++st.seq, kind, a, b]); if (st.ev.length > 5) st.ev.shift(); };

  function seen(st, i, t) {
    const p = st.P[i];
    p.seen++; st.seenN++; p.pend = null;
    note(st, 'seen', i);
    if (st.practice) return;                       // practice: being seen costs nothing
    if (p.c >= 0) { st.caches[p.c].left++; p.c = -1; }
    p.stun = t + (st.slow[i] ? STUN_SLOW : STUN);
  }
  /* Is this player standing in the light? Called when the lanterns turn and when the player steps. */
  function look(st, i, t, lit) {
    const p = st.P[i];
    if (p.stun + MERCY > t + EPS && p.stun > 0) return;
    if (safe(st.g[p.y][p.x]) || !lit[p.y * st.W + p.x]) return;
    if (st.slow[i]) { if (!p.pend || p.pend.x !== p.x || p.pend.y !== p.y) p.pend = { t: t + GRACE_SLOW, x: p.x, y: p.y }; }
    else seen(st, i, t);
  }
  function gatesUpdate(st) {
    st.gates.forEach((q, gi) => {
      const on = i => st.P[i].x === q.wx && st.P[i].y === q.wy;
      const was = q.hold;
      if (q.hold >= 0 && !on(q.hold)) { if (q.used) q.last = q.hold; q.hold = -1; q.used = false; }
      if (q.hold < 0) for (let i = 0; i < st.P.length; i++) if (on(i) && i !== q.last) { q.hold = i; break; }
      if (q.hold !== was) { if (q.hold >= 0) note(st, 'open', gi, q.hold); else note(st, 'shut', gi); }
    });
  }
  function upcoming(st) {
    if (st.over) return null;
    let t = st.turn, kind = 1, who = -1;
    st.P.forEach((p, i) => { if (p.pend && p.pend.t < t - EPS) { t = p.pend.t; kind = 0; who = i; } });
    if (st.wt != null && st.wt < t - EPS) { t = st.wt; kind = 2; }
    if (st.end <= t + EPS) return { t: st.end, kind: 3 };
    return { t, kind, who };
  }
  function next(st) { const e = upcoming(st); return e ? e.t : null; }
  function tick(st, t) {
    for (let guard = 0; guard < 100000; guard++) {
      const e = upcoming(st);
      if (!e || e.t > t + EPS) return;
      if (e.kind === 3) { st.over = true; st.endT = st.end; return; }
      if (e.kind === 0) {
        const p = st.P[e.who], pd = p.pend;
        p.pend = null;
        if (p.x === pd.x && p.y === pd.y && !(p.stun > 0 && p.stun + MERCY > e.t + EPS) && litNow(st)[p.y * st.W + p.x]) seen(st, e.who, e.t);
      } else if (e.kind === 1) {
        st.k++; st.turn = Math.round((st.turn + st.per) * 1000) / 1000;
        const lit = litNow(st);
        for (let i = 0; i < st.P.length; i++) look(st, i, e.t, lit);
      } else {
        st.wk++; st.wt += WATCH; note(st, 'watch');
      }
    }
  }
  const no = why => ({ ok: false, why });
  function input(st, seatId, action, t) {
    if (!st || !Array.isArray(st.ids)) return no('no mission');
    const i = st.ids.indexOf(String(seatId));
    if (i < 0) return no('not in this mission');
    if (typeof t !== 'number' || !isFinite(t)) return no('bad time');
    tick(st, t);
    if (st.over || t >= st.end) return no('over');
    if (t < st.t0 - EPS) return no('not started');
    if (!action || typeof action !== 'object') return no('malformed');
    const p = st.P[i];
    if (action.a === 'shield') {
      if (!st.sh || st.sh.ask !== i) return no('nothing to answer');
      if (typeof action.take !== 'boolean') return no('malformed');
      st.sh.ask = -1; st.sh.taken = action.take ? i : -1;
      return { ok: true };
    }
    if (action.a !== 'move') return no('malformed');
    const d = typeof action.d === 'string' ? DKEY.indexOf(action.d) : -1;
    if (d < 0) return no('malformed');
    if (p.stun > t + EPS) return no('seen');
    if (t - p.mv < MOVE_GAP - EPS) return no('too fast');
    const x = p.x + DX[d], y = p.y + DY[d];
    if (x < 0 || y < 0 || x >= st.W || y >= st.H) return no('hedge');
    const ch = st.g[y][x];
    if (solid(ch)) return no('hedge');
    let gate = null;
    if (ch === 'x') {
      gate = st.gates.find(q => q.x === x && q.y === y);
      if (!gate || gate.hold < 0 || gate.hold === i) return no('gate shut');
    }
    p.x = x; p.y = y; p.mv = t; p.pend = null;
    if (gate) {
      const h = st.P[gate.hold];
      if (!gate.used) { gate.used = true; h.held++; if (gate.by.indexOf(gate.hold) < 0) gate.by.push(gate.hold); }
      h.pass++;
    }
    if (ch === 'h') {
      if (p.c >= 0) { p.c = -1; p.b++; st.banked++; note(st, 'bank', i); }
    } else {
      const ci = st.caches.findIndex(c => c.x === x && c.y === y);
      if (ci >= 0) {
        const c = st.caches[ci];
        if (c.kind === 2) { if (c.left > 0) { c.left = 0; st.sh.open = true; st.sh.ask = i; note(st, 'chest', i); } }
        else if (c.left > 0 && p.c < 0) { c.left--; p.c = ci; }
      }
    }
    look(st, i, t, litNow(st));
    gatesUpdate(st);
    if (st.banked >= st.total) { st.over = true; st.endT = t; }
    return { ok: true };
  }
  function done(st, t) { return !!st.over || t >= st.end; }
  const r2 = x => Math.round(x * 100) / 100;
  function pub(st, t) {
    const o = {
      m: 'lantern', w: st.W, h: st.H, g: st.g, ids: st.ids,
      t0: st.t0, end: st.end, per: st.per, turn: st.turn, k: st.k, wt: st.wt,
      L: st.lamps.map(l => [l.x, l.y, l.pat[st.k % l.pat.length], l.nm]),
      C: st.caches.map(c => [c.x, c.y, c.left, c.kind === 1 ? 1 : 0]),
      G: st.gates.map(q => [q.x, q.y, q.wx, q.wy, q.hold >= 0 ? 1 : 0, q.hold]),
      P: st.P.map(p => [p.x, p.y, p.c >= 0 ? 1 : 0, p.stun > t ? r2(p.stun) : 0, p.b]),
      bank: st.banked, total: st.total, max: st.max, ev: st.ev, over: st.over || t >= st.end ? 1 : 0
    };
    if (st.practice) o.prac = 1;
    if (st.sh) o.sh = 1;
    return o;
  }
  function watchOf(st, i) {
    const L = st.lamps.length, n = st.ids.length, out = [];
    if (L >= n) { for (let j = 0; j < L; j++) if ((j + st.wk) % n === i) out.push(j); }
    else out.push((i + st.wk) % L);
    return out;
  }
  function priv(st, seatId, t) {
    const i = st.ids.indexOf(String(seatId));
    if (i < 0) return null;
    const p = st.P[i];
    const o = {
      i, watch: watchOf(st, i).map(j => { const l = st.lamps[j]; return [j, l.pat[(st.k + 1) % l.pat.length]]; }),
      c: p.c >= 0 ? 1 : 0, stun: p.stun > t ? r2(p.stun) : 0, b: p.b, seen: p.seen,
      tired: st.gates.map((q, gi) => q.last === i ? gi : -1).filter(x => x >= 0),
      hold: st.gates.findIndex(q => q.hold === i)
    };
    if (p.pend) o.pend = r2(p.pend.t);
    if (st.sh && st.sh.ask === i) o.ask = 1;
    if (st.slow[i]) o.slow = 1;
    return o;
  }
  function result(st) {
    const n = st.ids.length, total = Math.max(1, st.total);
    const score = st.practice ? 0 : clamp(st.banked / total, 0, 1);
    const fund = st.practice ? 0 : Math.round(st.max * st.banked / total);
    const fair = Math.max(1, total / Math.max(1, n));
    const plural = (k, w) => k + ' ' + w + (k === 1 ? '' : 's');
    const contributions = st.ids.map((id, i) => {
      const p = st.P[i], credit = p.b + 0.5 * p.pass, bits = [];
      bits.push(plural(p.b, 'piece') + ' banked');
      if (p.pass) bits.push('held a gate for ' + plural(p.pass, 'crossing'));
      if (p.seen) bits.push('seen ' + (p.seen === 1 ? 'once' : p.seen + ' times'));
      return { id, value: st.practice ? 0 : clamp(Math.round(credit / fair * 100) / 100, 0, 1), note: bits.join(', ') };
    });
    const facts = [];
    if (st.practice) {
      facts.push('Practice: ' + plural(st.banked, 'piece') + ' carried home, nothing scored.');
    } else {
      facts.push(plural(st.banked, 'piece') + ' of ' + st.total + ' reached the gatehouse.');
      let top = -1;
      st.P.forEach((p, i) => { if (p.b > 0 && (top < 0 || p.b > st.P[top].b)) top = i; });
      if (top >= 0) {
        const tied = st.P.filter(p => p.b === st.P[top].b).length;
        facts.push(tied > 1 ? tied + ' players each banked ' + plural(st.P[top].b, 'piece') + ', the most at the table.' : st.names[top] + ' banked the most: ' + plural(st.P[top].b, 'piece') + '.');
      }
      if (st.seenN) {
        let w = 0;
        st.P.forEach((p, i) => { if (p.seen > st.P[w].seen) w = i; });
        const often = st.P.filter(p => p.seen === st.P[w].seen).length === 1 && st.P[w].seen > 1;
        facts.push('The lanterns caught players ' + (st.seenN === 1 ? 'once' : st.seenN + ' times') + (often ? '; ' + st.names[w] + ' most often (' + st.P[w].seen + ').' : '.'));
      } else facts.push('Nobody was seen by a lantern.');
      st.gates.forEach((q, gi) => {
        const nm = 'The ' + gateName(st.gates.length, gi) + ' gate';
        facts.push(q.by.length ? nm + ' was worked by ' + (q.by.length === 1 ? st.names[q.by[0]] + ' alone.' : q.by.length + ' different players.') : nm + ' was never opened.');
      });
    }
    const all = st.banked >= st.total;
    const summary = st.practice ? 'Practice over: nothing was scored.'
      : 'The table carried ' + st.banked + ' of ' + st.total + ' pieces to the gatehouse' + (all ? ', every one,' : '') + ' and earned ' + money(fund) + ' of ' + money(st.max) + '.';
    return {
      fund, max: st.max, success: !st.practice && st.banked / total >= SUCCESS - EPS, score: Math.round(score * 1000) / 1000,
      contributions, summary, facts: facts.slice(0, 6), shield: st.sh && st.sh.taken >= 0 ? st.ids[st.sh.taken] : null
    };
  }

  /* ---------------------------------------------------------------- words */
  const BRIEF = [
    'Move your figure with the arrows. Carry treasure from the chests to the gatehouse, one piece at a time.',
    'Stay out of the lantern light. If you are seen, what you carry goes back to its chest and you wait 4 seconds. That is the whole penalty.',
    'The television shows where each lantern points now. Your phone shows where one lantern turns next: call it out.',
    'A gate opens only while someone else stands on its winch. Take turns at the winch. Arbours and the gatehouse are always safe.'
  ];
  const SHIELD_BRIEF = 'One chest holds a shield, not gold. Whoever opens it chooses on their own phone, in private, to take it or leave it.';
  const PRACTICE_BRIEF = 'Practice: try the arrows and read your watch. Being seen costs nothing and nothing is scored.';
  function jobs(n) {
    const L = lampCount(n), G = gateCount(n);
    const watch = L > n ? 'Each of you watches one or two of the ' + L + ' lanterns'
      : L === n ? 'Each of you watches one of the ' + L + ' lanterns'
        : 'Each of the ' + L + ' lanterns has ' + (n % L === 0 ? n / L : Math.floor(n / L) + ' or ' + Math.ceil(n / L)) + ' watchers';
    return [
      { key: 'carry', label: 'Carrier (everyone)', what: 'Move your own figure with four arrows. Fetch one piece at a time from the ' + (n + 3) + ' chests and bring it to the gatehouse.' },
      { key: 'watch', label: 'Lantern watch (everyone)', what: watch + ': your phone alone shows where it turns next. Call it out. The watch changes every 90 seconds.' },
      { key: 'winch', label: 'Winch (taken in turns)', what: G ? 'Stand on a winch to hold ' + (G === 1 ? 'the iron gate' : 'one of the ' + G + ' gates') + ' open for the others. Nobody works the same winch twice running.' : 'No gates at this table.' }
    ];
  }

  /* ---------------------------------------------------------------- television */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function rr(x, y, w, h, r) { // rounded rectangle with a radius per corner: tl, tr, br, bl
    return 'M' + (x + r[0]) + ' ' + y + 'H' + (x + w - r[1]) + (r[1] ? 'a' + r[1] + ' ' + r[1] + ' 0 0 1 ' + r[1] + ' ' + r[1] : '') +
      'V' + (y + h - r[2]) + (r[2] ? 'a' + r[2] + ' ' + r[2] + ' 0 0 1 ' + (-r[2]) + ' ' + r[2] : '') +
      'H' + (x + r[3]) + (r[3] ? 'a' + r[3] + ' ' + r[3] + ' 0 0 1 ' + (-r[3]) + ' ' + (-r[3]) : '') +
      'V' + (y + r[0]) + (r[0] ? 'a' + r[0] + ' ' + r[0] + ' 0 0 1 ' + r[0] + ' ' + (-r[0]) : '') + 'Z';
  }
  function fmtTime(s) { s = Math.max(0, Math.ceil(s - 1e-6)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function chestSvg(left, rich) {
    const s = rich ? 1.38 : 1.18;
    if (left <= 0) {
      return '<g class="lg-chest empty" transform="scale(' + s + ')"><ellipse cx="0" cy="17" rx="27" ry="7" fill="#000" opacity=".35"/>' +
        '<path d="M-23 -6h46v24h-46z" fill="#3b2a18" stroke="#1a120a" stroke-width="3"/><path d="M-19 -2h38v9h-38z" fill="#120d08"/>' +
        '<path d="M-23 -6l5 -17h36l5 17z" fill="#4a3620" stroke="#1a120a" stroke-width="3"/></g>';
    }
    return '<g class="lg-chest" transform="scale(' + s + ')"><circle r="' + (rich ? 44 : 38) + '" fill="url(#lgGold)"/><ellipse cx="0" cy="19" rx="28" ry="7" fill="#000" opacity=".4"/>' +
      '<path d="M-24 -4h48v23h-48z" fill="#7a5329" stroke="#1f150b" stroke-width="3"/>' +
      '<path d="M-24 -4v-8a14 14 0 0 1 14 -14h20a14 14 0 0 1 14 14v8z" fill="#96683a" stroke="#1f150b" stroke-width="3"/>' +
      '<path d="M-15 -25v44M15 -25v44" stroke="#D8C491" stroke-width="5"/><path d="M-24 -4h48" stroke="#1f150b" stroke-width="3"/>' +
      '<rect x="-6" y="-9" width="12" height="13" rx="2" fill="#E9D69C" stroke="#1f150b" stroke-width="2"/></g>' +
      (left > 1 ? '<g class="lg-rich"><rect x="14" y="-56" width="42" height="30" rx="15" fill="#141615" stroke="#D8C491" stroke-width="2.5"/><text x="35" y="-33" text-anchor="middle">×' + left + '</text></g>' : '');
  }

  function tvMount(el, env) {
    const doc = el.ownerDocument, win = doc.defaultView;
    el.classList.add('lg-tv');
    if (env.reducedMotion) el.classList.add('lg-still');
    el.innerHTML =
      '<div class="lg-hud">' +
        '<div class="lg-hud-side">' +
          '<div class="lg-stat"><span class="lg-lab">Time left</span><b class="lg-time">0:00</b></div>' +
          '<div class="lg-beat"><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="42" class="lg-beat-track"/><circle cx="50" cy="50" r="42" class="lg-beat-arc" pathLength="100" transform="rotate(-90 50 50)"/><path class="lg-beat-flame" d="M50 22c12 15 17 22 17 33a17 17 0 0 1 -34 0c0 -7 4 -12 9 -17 1 7 4 9 6 9 3 -6 3 -14 2 -25z"/></svg>' +
          '<div class="lg-stat"><span class="lg-lab">Lanterns turn in</span><b class="lg-beat-n">0</b></div></div>' +
        '</div>' +
        '<div class="lg-news" aria-live="polite"></div>' +
        '<div class="lg-hud-side lg-hud-r">' +
          '<div class="lg-stat"><span class="lg-lab">In the gatehouse</span><b class="lg-bank">0 / 0</b><span class="lg-pips"></span></div>' +
          '<div class="lg-stat"><span class="lg-lab lg-fund-lab">Earned</span><b class="lg-fund">$0</b></div>' +
        '</div>' +
      '</div>' +
      '<div class="lg-fit"><div class="lg-board"><svg class="lg-svg" xmlns="' + SVGNS + '" preserveAspectRatio="none"></svg><div class="lg-figs"></div><div class="lg-plate" hidden></div></div></div>';
    const q = s => el.querySelector(s);
    const svg = q('.lg-svg'), board = q('.lg-board'), figs = q('.lg-figs'), news = q('.lg-news'), plate = q('.lg-plate');
    const tTime = q('.lg-time'), tBeat = q('.lg-beat-n'), arc = q('.lg-beat-arc'), tBank = q('.lg-bank'), tFund = q('.lg-fund'), pips = q('.lg-pips'), beatBox = q('.lg-beat');
    let P = null, sig = '', lightSig = '', dynSig = '', lastSeq = 0, first = true, raf = 0, dead = false;
    const figEls = {}, timers = [];
    let rings = [];

    function buildStatic(p) {
      const W = p.w, H = p.h, g = p.g;
      board.style.setProperty('--w', W); board.style.setProperty('--h', H);
      svg.setAttribute('viewBox', '0 0 ' + W * 100 + ' ' + H * 100);
      const hedge = (x, y) => x < 0 || y < 0 || x >= W || y >= H || g[y][x] === '#';
      let ground = '', lines = '', skirts = '', tops = '', home = '', arb = '', towers = '';
      let hx0 = W, hx1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const ch = g[y][x], X = x * 100, Y = y * 100;
        if (ch === '#') {
          const n = hedge(x, y - 1), e = hedge(x + 1, y), s = hedge(x, y + 1), w = hedge(x - 1, y), i = 9, r = 20;
          const x0 = X + (w ? 0 : i), y0 = Y + (n ? 0 : i), x1 = X + 100 - (e ? 0 : i), y1 = Y + 100 - (s ? 0 : i + 5);
          const d = rr(x0, y0, x1 - x0, y1 - y0, [!n && !w ? r : 0, !n && !e ? r : 0, !s && !e ? r : 0, !s && !w ? r : 0]);
          skirts += '<path d="' + d + '" transform="translate(0 12)"/>';
          tops += '<path d="' + d + '"/>';
        } else {
          lines += 'M' + X + ' ' + Y + 'h100v100h-100z';
          if (ch === 'h') { hx0 = Math.min(hx0, x); hx1 = Math.max(hx1, x); }
          if (ch === 'a') {
            arb += '<g transform="translate(' + (X + 50) + ' ' + (Y + 50) + ')"><rect x="-44" y="-44" width="88" height="88" rx="16" fill="#0d1210" opacity=".55"/>' +
              '<rect x="-41" y="-41" width="82" height="82" rx="13" fill="#1d2a22" stroke="#8a744a" stroke-width="5"/>' +
              '<path d="M-41 -14h82M-41 14h82M-14 -41v82M14 -41v82" stroke="#8a744a" stroke-width="5"/>' +
              '<path d="M-41 -41l82 82M41 -41l-82 82" stroke="#5d4f33" stroke-width="3"/>' +
              '<g fill="#4f8266"><circle cx="-28" cy="-27" r="9"/><circle cx="27" cy="-29" r="8"/><circle cx="-29" cy="28" r="8"/><circle cx="29" cy="27" r="9"/><circle cx="0" cy="-33" r="6"/><circle cx="1" cy="33" r="6"/></g>' +
              '<g fill="#7fb292"><circle cx="-25" cy="-30" r="4"/><circle cx="30" cy="-26" r="3.5"/><circle cx="-26" cy="25" r="3.5"/><circle cx="26" cy="30" r="4"/></g></g>';
          }
        }
      }
      /* the gatehouse: flagstones between two stone piers */
      if (hx1 >= 0) {
        const X = hx0 * 100, Y = (H - 1) * 100, w = (hx1 - hx0 + 1) * 100;
        home += '<rect x="' + X + '" y="' + Y + '" width="' + w + '" height="100" fill="#a59d8b"/>';
        for (let i = 0; i < (hx1 - hx0 + 1) * 2; i++) for (let j = 0; j < 2; j++) if ((i + j) % 2 === 0) home += '<rect x="' + (X + i * 50) + '" y="' + (Y + j * 50) + '" width="50" height="50" fill="#8f8776"/>';
        home += '<rect x="' + X + '" y="' + Y + '" width="' + w + '" height="100" fill="url(#lgHomeGlow)"/>' +
          '<rect x="' + (X + 4) + '" y="' + (Y + 4) + '" width="' + (w - 8) + '" height="100" fill="none" stroke="#D8C491" stroke-width="7"/>' +
          '<rect x="' + (X - 34) + '" y="' + (Y - 12) + '" width="40" height="116" rx="6" fill="#b9b1a1" stroke="#141615" stroke-width="4"/><rect x="' + (X + w - 6) + '" y="' + (Y - 12) + '" width="40" height="116" rx="6" fill="#b9b1a1" stroke="#141615" stroke-width="4"/>' +
          '<text class="lg-home-t" x="' + (X + w / 2) + '" y="' + (Y + 91) + '" text-anchor="middle">GATEHOUSE</text>';
      }
      p.L.forEach((l, i) => {
        const cx = l[0] * 100 + 50, cy = l[1] * 100 + 50, nm = LAMPS[l[3]] || 'Lantern';
        const tw = nm.length * 15 + 40;
        towers += '<g transform="translate(' + cx + ' ' + cy + ')"><circle r="74" fill="url(#lgGlow)"/><ellipse cx="4" cy="8" rx="43" ry="42" fill="#000" opacity=".45"/>' +
          '<path d="M-17 -41h34l24 24v34l-24 24h-34l-24 -24v-34z" fill="#b9b1a1" stroke="#141615" stroke-width="4"/>' +
          '<path d="M-12 -30h24l18 18v24l-18 18h-24l-18 -18v-24z" fill="#8c8474" stroke="#5f594d" stroke-width="2"/>' +
          '<circle r="21" fill="#191511"/><circle class="lg-ring" data-i="' + i + '" r="21" fill="none" stroke="#ffd98a" stroke-width="5" pathLength="100" stroke-dasharray="100" transform="rotate(-90)"/>' +
          '<g class="lg-head" data-i="' + i + '"><path d="M-13 -20l13 -30l13 30z" fill="#ffc869" stroke="#141615" stroke-width="3" stroke-linejoin="round"/></g>' +
          '<circle r="13" fill="#ffe2a0"/><circle r="7" fill="#fff6dc"/>' +
           '<g class="lg-plaque" transform="translate(0 -7)"><rect x="' + (-tw / 2) + '" y="30" width="' + tw + '" height="32" rx="16" fill="#141615" stroke="' + LAMP_TINT[l[3]] + '" stroke-width="3.5"/>' +
          '<circle cx="' + (-tw / 2 + 17) + '" cy="46" r="7" fill="' + LAMP_TINT[l[3]] + '"/><text x="9" y="55" text-anchor="middle">' + esc(nm.toUpperCase()) + '</text></g></g>';
      });
      svg.innerHTML =
        '<defs>' +
          '<filter id="lgNoise" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".28" numOctaves="2" seed="4"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.5 -.62"/></filter>' +
          '<filter id="lgSoft" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="7"/></filter>' +
          '<pattern id="lgLeaf" width="34" height="34" patternUnits="userSpaceOnUse"><circle cx="6" cy="7" r="6" fill="#3d6452"/><circle cx="23" cy="5" r="5" fill="#244034"/><circle cx="15" cy="20" r="7" fill="#335646"/><circle cx="30" cy="24" r="5" fill="#40695a"/><circle cx="4" cy="28" r="4.5" fill="#22392f"/></pattern>' +
          '<radialGradient id="lgGlow"><stop offset="0" stop-color="#ffd27a" stop-opacity=".62"/><stop offset=".55" stop-color="#ffb347" stop-opacity=".18"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>' +
          '<radialGradient id="lgGold"><stop offset="0" stop-color="#ffe08a" stop-opacity=".6"/><stop offset=".6" stop-color="#e2b04a" stop-opacity=".16"/><stop offset="1" stop-color="#e2b04a" stop-opacity="0"/></radialGradient>' +
          '<linearGradient id="lgBeam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffe6a8" stop-opacity=".95"/><stop offset=".4" stop-color="#ffcf72" stop-opacity=".8"/><stop offset="1" stop-color="#f6b651" stop-opacity=".56"/></linearGradient>' +
          '<linearGradient id="lgHomeGlow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#141615" stop-opacity=".0"/><stop offset="1" stop-color="#141615" stop-opacity=".45"/></linearGradient>' +
          '<radialGradient id="lgVig" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#050706" stop-opacity="0"/><stop offset="1" stop-color="#050706" stop-opacity=".5"/></radialGradient>' +
        '</defs>' +
        '<rect width="100%" height="100%" fill="#686150"/><rect width="100%" height="100%" filter="url(#lgNoise)" opacity=".55"/>' +
        '<path d="' + lines + '" fill="none" stroke="#141615" stroke-opacity=".3" stroke-width="2.5"/>' +
        '<g>' + home + '</g>' +
        '<g class="lg-light"></g>' +
        '<g fill="#050807" opacity=".5" filter="url(#lgSoft)">' + skirts.replace(/translate\(0 12\)/g, 'translate(7 20)') + '</g>' +
        '<g fill="#111c17">' + skirts + '</g><g fill="#2b4a3c">' + tops + '</g><g fill="url(#lgLeaf)" opacity=".85" stroke="#6f9c82" stroke-opacity=".5" stroke-width="2.5">' + tops + '</g>' +
        '<g>' + arb + '</g><g class="lg-dyn"></g><g class="lg-gates"></g><g>' + towers + '</g>' +
        '<rect width="100%" height="100%" fill="url(#lgVig)" pointer-events="none"/>';
      /* gates and winches keep their elements so that they can swing */
      let gs = '';
      p.G.forEach((q, gi) => {
        const x = q[0], y = q[1], vertical = !hedge(x, y - 1) && !hedge(x, y + 1); // the path runs north to south
        const cx = x * 100 + 50, cy = y * 100 + 50, wx = q[2] * 100 + 50, wy = q[3] * 100 + 50;
        let bars = '';
        for (let b = 0; b < 6; b++) bars += '<path d="M' + (-30 + b * 12) + ' -32v64"/>';
        gs += '<path class="lg-chain" d="M' + wx + ' ' + wy + 'L' + cx + ' ' + cy + '"/>' +
          '<g class="lg-winch" data-g="' + gi + '" transform="translate(' + wx + ' ' + wy + ')"><circle r="37" fill="#141615" opacity=".6"/><circle r="32" fill="#231d14" stroke="#B49B65" stroke-width="5"/>' +
          '<g class="lg-spokes"><path d="M0 -29v58M-29 0h58M-20 -20l40 40M20 -20l-40 40" stroke="#D8C491" stroke-width="5" stroke-linecap="round"/><circle r="10" fill="#D8C491" stroke="#141615" stroke-width="3"/></g></g>' +
          '<g class="lg-gate" data-g="' + gi + '" transform="translate(' + cx + ' ' + cy + ')' + (vertical ? '' : ' rotate(90)') + '">' +
          '<rect x="-58" y="-40" width="20" height="80" rx="5" fill="#b9b1a1" stroke="#141615" stroke-width="3.5"/><rect x="38" y="-40" width="20" height="80" rx="5" fill="#b9b1a1" stroke="#141615" stroke-width="3.5"/>' +
          '<g class="lg-bars"><rect x="-38" y="-34" width="76" height="68" fill="#0c0e0d" opacity=".62"/><g stroke="#0c0e0d" stroke-width="10" stroke-linecap="round">' + bars + '<path d="M-36 -20h72M-36 20h72"/></g><g stroke="#9a9da1" stroke-width="4.5" stroke-linecap="round">' + bars + '<path d="M-36 -20h72M-36 20h72"/></g></g>' +
          '<g class="lg-gate-tag"' + (vertical ? '' : ' transform="rotate(-90)"') + '><text y="' + (vertical ? -46 : -62) + '" text-anchor="middle">' + esc(gateName(p.G.length, gi).toUpperCase()) + ' GATE</text></g></g>';
      });
      svg.querySelector('.lg-gates').innerHTML = gs;
      rings = Array.prototype.slice.call(svg.querySelectorAll('.lg-ring'));
      lightSig = ''; dynSig = '';
    }

    function drawLight(p) {
      const W = p.w, H = p.h;
      let s = '';
      p.L.forEach(l => {
        const cells = ray(p.g, W, H, l[0], l[1], l[2]);
        if (!cells.length) return;
        const len = cells.length * 100 + 6, cx = l[0] * 100 + 50, cy = l[1] * 100 + 50;
        s += '<g transform="rotate(' + l[2] * 90 + ' ' + cx + ' ' + cy + ') translate(' + cx + ' ' + cy + ')">' +
          '<path d="M-20 -30L-47 -56V' + (-len - 25) + 'a16 16 0 0 1 16 -16h62a16 16 0 0 1 16 16V-56L20 -30Z" fill="url(#lgBeam)"/></g>';
        cells.forEach(c => { const x = c % W, y = (c - x) / W; s += '<rect x="' + (x * 100 + 5) + '" y="' + (y * 100 + 5) + '" width="90" height="90" rx="8" fill="#fff0c2" fill-opacity=".1" stroke="#fff3cf" stroke-opacity=".75" stroke-width="3"/>'; });
      });
      const lg = svg.querySelector('.lg-light');
      lg.innerHTML = s;
      if (!first && !env.reducedMotion) { lg.classList.remove('in'); void lg.getBoundingClientRect(); lg.classList.add('in'); }
      Array.prototype.forEach.call(svg.querySelectorAll('.lg-head'), h => { h.setAttribute('transform', 'rotate(' + p.L[+h.getAttribute('data-i')][2] * 90 + ')'); });
    }
    function drawDyn(p) {
      let s = '';
      p.C.forEach(c => { s += '<g transform="translate(' + (c[0] * 100 + 50) + ' ' + (c[1] * 100 + 52) + ')">' + chestSvg(c[2], c[3]) + '</g>'; });
      svg.querySelector('.lg-dyn').innerHTML = s;
      p.G.forEach((q, gi) => {
        const ge = svg.querySelector('.lg-gate[data-g="' + gi + '"]'), we = svg.querySelector('.lg-winch[data-g="' + gi + '"]');
        if (ge) ge.classList.toggle('open', !!q[4]);
        if (we) we.classList.toggle('held', !!q[4]);
      });
    }
    function nameOf(p, i) { const c = env.cast ? env.cast(p.ids[i]) : null; return c ? (c.short || c.name || String(p.ids[i])) : String(p.ids[i]); }
    function drawFigs(p) {
      const W = p.w, H = p.h, cells = {};
      p.P.forEach((f, i) => { const k = f[1] * W + f[0]; (cells[k] = cells[k] || []).push(i); });
      p.ids.forEach((id, i) => {
        let e = figEls[id];
        if (!e) {
          e = figEls[id] = doc.createElement('div');
          e.className = 'lg-fig';
          e.innerHTML = '<div class="lg-fig-in"><div class="lg-fig-art">' + (env.token ? env.token(id, 'lg-token') : '') + '</div><i class="lg-coin"></i><i class="lg-eye"></i><span class="lg-fig-n">' + esc(nameOf(p, i)) + '</span></div>';
          figs.appendChild(e);
        }
        const f = p.P[i], mates = cells[f[1] * W + f[0]], k = mates.length, j = mates.indexOf(i);
        let ox = 0, oy = 0, sc = 1;
        if (k > 1) {
          const rad = k === 2 ? 0.23 : k <= 4 ? 0.25 : 0.3, a = (j / k) * Math.PI * 2 + (k === 2 ? 0 : -Math.PI / 2) + (k === 2 ? Math.PI : 0);
          ox = Math.cos(a) * (k === 2 ? 0.27 : rad); oy = Math.sin(a) * rad * (k === 2 ? 0 : 1); sc = k === 2 ? 0.78 : k <= 4 ? 0.62 : 0.5;
        }
        e.style.left = ((f[0] + 0.5 + ox) / W * 100) + '%';
        e.style.top = ((f[1] + 0.5 + oy) / H * 100) + '%';
        e.style.setProperty('--s', sc);
        e.style.zIndex = String(10 + f[1] * 2 + (f[2] ? 1 : 0));
        e.classList.toggle('crowd', k > 2);
        e.classList.toggle('pair', k === 2);
        e.classList.toggle('carry', !!f[2]);
        e._stun = f[3];
      });
    }
    function say(p, e) {
      const k = e[1], nm = i => esc(nameOf(p, i)), gn = gi => gateName(p.G.length, gi);
      if (k === 'seen') return ['bad', '<b>' + nm(e[2]) + '</b> was seen' + (p.prac ? ' (no cost in practice)' : '')];
      if (k === 'bank') return ['good', '<b>' + nm(e[2]) + '</b> banked a piece'];
      if (k === 'open') return ['', 'The ' + gn(e[2]) + ' gate is open: <b>' + nm(e[3]) + '</b> has the winch'];
      if (k === 'shut') return ['', 'The ' + gn(e[2]) + ' gate is shut'];
      if (k === 'watch') return ['gold', 'The watch changes: look at your phone'];
      if (k === 'chest') return ['gold', '<b>' + nm(e[2]) + '</b> opened the sealed chest'];
      return null;
    }
    function drawNews(p) {
      (p.ev || []).forEach(e => {
        if (e[0] <= lastSeq) return;
        lastSeq = e[0];
        if (first) return;
        const t = say(p, e);
        if (!t) return;
        const line = doc.createElement('p');
        line.className = 'lg-line ' + t[0];
        line.innerHTML = t[1];
        news.insertBefore(line, news.firstChild);
        while (news.children.length > 3) news.removeChild(news.lastChild);
        timers.push(win.setTimeout(() => { line.classList.add('old'); }, 5200));
        timers.push(win.setTimeout(() => { if (line.parentNode) line.parentNode.removeChild(line); }, 9000));
      });
      if (first && !news.children.length) {
        const line = doc.createElement('p');
        line.className = 'lg-line gold';
        line.textContent = p.prac ? 'Practice: nothing is scored' : p.sh ? 'A shield is hidden in one chest' : 'Call out your lantern';
        news.appendChild(line);
        timers.push(win.setTimeout(() => { if (line.parentNode) line.parentNode.removeChild(line); }, 9000));
      }
    }
    function drawHud(p) {
      tBank.textContent = p.bank + ' / ' + p.total;
      tFund.textContent = p.prac ? 'Practice' : money(p.total ? p.max * p.bank / p.total : 0);
      let s = '';
      for (let i = 0; i < p.total; i++) s += '<i' + (i < p.bank ? ' class="on"' : '') + '></i>';
      if (pips.innerHTML !== s) pips.innerHTML = s;
      if (p.over) {
        const all = p.bank >= p.total;
        plate.hidden = false;
        plate.innerHTML = '<span class="lg-lab">' + (p.prac ? 'Practice over' : all ? 'Every piece is home' : 'The lanterns go out') + '</span><h3>' + p.bank + ' of ' + p.total + ' pieces</h3>' +
          (p.prac ? '<p>Nothing was scored.</p>' : '<p>' + money(p.total ? p.max * p.bank / p.total : 0) + ' for the prize fund</p>');
      } else plate.hidden = true;
    }
    function frame() {
      if (dead) return;
      raf = win.requestAnimationFrame(frame);
      if (!P) return;
      const now = env.now(), left = P.over ? 0 : P.end - now;
      const tt = fmtTime(Math.min(left, P.end - P.t0));
      if (tTime.textContent !== tt) { tTime.textContent = tt; tTime.classList.toggle('low', left <= 20); }
      const started = now >= P.t0;
      const rem = P.over ? 0 : clamp(P.turn - now, 0, P.per), frac = started ? rem / P.per : 1;
      const bn = P.over ? '0' : String(Math.ceil(rem - 1e-6));
      if (tBeat.textContent !== bn) tBeat.textContent = bn;
      const off = String(Math.round((1 - frac) * 1000) / 10);
      arc.setAttribute('stroke-dasharray', (100 - off) + ' 100');
      rings.forEach(r => r.setAttribute('stroke-dasharray', (100 - off) + ' 100'));
      beatBox.classList.toggle('soon', !P.over && rem < 0.8);
      for (const id in figEls) { const e = figEls[id], on = e._stun > now && !P.over; if (e._on !== on) { e._on = on; e.classList.toggle('seen', on); } }
    }
    function update(p) {
      if (!p || p.m !== 'lantern') return;
      P = p;
      const s = p.g.join('') + '|' + p.L.map(l => l[0] + ',' + l[1]).join(';') + '|' + p.G.length;
      if (s !== sig) { sig = s; buildStatic(p); }
      const ls = p.L.map(l => l[2]).join('');
      if (ls !== lightSig) { lightSig = ls; drawLight(p); }
      const ds = JSON.stringify([p.C, p.G]);
      if (ds !== dynSig) { dynSig = ds; drawDyn(p); }
      drawFigs(p); drawNews(p); drawHud(p);
      first = false;
    }
    raf = win.requestAnimationFrame(frame);
    return {
      update,
      destroy() { dead = true; win.cancelAnimationFrame(raf); timers.forEach(t => win.clearTimeout(t)); el.classList.remove('lg-tv', 'lg-still'); el.innerHTML = ''; }
    };
  }

  /* ---------------------------------------------------------------- phone */
  const ARROW = '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7L41 27H30V41H18V27H7Z"/></svg>';
  const REFUSED = { hedge: 'A hedge is in the way', 'gate shut': 'That gate is shut: someone else must stand on its winch', seen: 'You were seen: wait', 'too fast': '', over: '', 'not started': 'Wait for the start' };
  function phoneMount(el, env) {
    const doc = el.ownerDocument, win = doc.defaultView;
    el.classList.add('lg-phone');
    if (env.reducedMotion) el.classList.add('lg-still');
    el.tabIndex = 0;
    el.innerHTML =
      '<div class="lg-p-top"><span class="lg-p-carry"></span><span class="lg-p-time"></span></div>' +
      '<div class="lg-p-watch"></div>' +
      '<div class="lg-p-ask" hidden><p><b>You have found the shield.</b> Nobody else can see this.</p><div><button type="button" class="lg-p-btn take" data-take="1">Take the shield</button><button type="button" class="lg-p-btn" data-take="0">Leave it</button></div></div>' +
      '<p class="lg-p-job" aria-live="polite"></p>' +
      '<div class="lg-p-pad">' +
        [['n', 'North'], ['w', 'West'], ['e', 'East'], ['s', 'South']].map(d => '<button type="button" class="lg-p-arrow d-' + d[0] + '" data-d="' + d[0] + '" aria-label="Move ' + d[1].toLowerCase() + '">' + ARROW + '<small></small></button>').join('') +
        '<div class="lg-p-mid"><b></b><span></span></div>' +
      '</div>';
    const q = s => el.querySelector(s);
    const carry = q('.lg-p-carry'), time = q('.lg-p-time'), watch = q('.lg-p-watch'), ask = q('.lg-p-ask'), job = q('.lg-p-job'), mid = q('.lg-p-mid'), pad = q('.lg-p-pad');
    const btn = {};
    Array.prototype.forEach.call(el.querySelectorAll('.lg-p-arrow'), b => { btn[b.getAttribute('data-d')] = b; });
    let P = null, V = null, pending = false, pendT = 0, flash = '', flashT = 0, raf = 0, dead = false, watchSig = '', watchSet = null, changedT = 0, askBusy = false;

    function move(d) {
      if (dead || !P || !V || pending || P.over) return;
      if (V.stun > env.now()) return;
      pending = true;
      const b = btn[d];
      b.classList.add('sent');
      const clear = () => { pending = false; b.classList.remove('sent'); };
      pendT = win.setTimeout(clear, 2500);
      let pr;
      try { pr = env.send({ a: 'move', d }); } catch (e) { pr = null; }
      Promise.resolve(pr).then(r => {
        win.clearTimeout(pendT); clear();
        if (r && r.ok === false) {
          const msg = REFUSED[r.why];
          if (msg) { flash = msg; win.clearTimeout(flashT); flashT = win.setTimeout(() => { flash = ''; render(); }, 1600); render(); }
          if (!env.reducedMotion) { b.classList.add('no'); win.setTimeout(() => b.classList.remove('no'), 260); }
        }
      }, () => { win.clearTimeout(pendT); clear(); });
    }
    function onClick(ev) {
      const a = ev.target.closest ? ev.target.closest('.lg-p-arrow') : null;
      if (a) { move(a.getAttribute('data-d')); return; }
      const s = ev.target.closest ? ev.target.closest('[data-take]') : null;
      if (s && !askBusy) {
        askBusy = true;
        Promise.resolve(env.send({ a: 'shield', take: s.getAttribute('data-take') === '1' })).then(() => { askBusy = false; }, () => { askBusy = false; });
      }
    }
    function onKey(ev) {
      const d = { ArrowUp: 'n', ArrowRight: 'e', ArrowDown: 's', ArrowLeft: 'w' }[ev.key];
      if (d) { ev.preventDefault(); move(d); }
    }
    el.addEventListener('click', onClick);
    el.addEventListener('keydown', onKey);

    function render() {
      if (!P) return;
      if (!V) { carry.textContent = ''; watch.innerHTML = ''; job.textContent = 'You are watching this one. Follow the television.'; pad.hidden = true; return; }
      pad.hidden = false;
      const W = P.w, H = P.h, me = P.P[V.i], lit = litMap(P.g, W, H, P.L);
      carry.innerHTML = V.c ? '<i class="lg-coin"></i> Carrying 1 piece' : '<i class="lg-coin off"></i> Hands empty';
      carry.classList.toggle('on', !!V.c);
      /* the watch cards */
      const ws = V.watch.map(w => w[0] + ':' + w[1]).join(',');
      const set = V.watch.map(w => w[0]).join(',');
      if (watchSet !== null && set !== watchSet) changedT = Date.now();
      watchSet = set;
      if (ws !== watchSig) {
        watchSig = ws;
        watch.className = 'lg-p-watch n' + V.watch.length;
        watch.innerHTML = V.watch.map(w => {
          const l = P.L[w[0]], nm = LAMPS[l[3]];
          return '<div class="lg-p-card" style="--tint:' + LAMP_TINT[l[3]] + '"><div class="lg-p-card-t"><span class="lg-p-eyebrow">Your watch</span>' +
            '<span class="lg-p-lamp"><i></i>The ' + esc(nm) + ' lantern</span><span class="lg-p-next">turns <b>' + DWORD[w[1]].toUpperCase() + '</b> next</span></div>' +
            '<div class="lg-p-glyph" style="--rot:' + w[1] * 90 + 'deg">' + ARROW + '</div><div class="lg-p-count"><b></b><span>sec</span></div></div>';
        }).join('');
      }
      ask.hidden = !V.ask;
      watch.hidden = !!V.ask;
      /* the arrows: where a hedge blocks, where the light is */
      DKEY.forEach((d, k) => {
        const x = me[0] + DX[k], y = me[1] + DY[k], b = btn[d];
        let st = '', tag = '';
        if (x < 0 || y < 0 || x >= W || y >= H || solid(P.g[y][x])) st = 'wall';
        else if (P.g[y][x] === 'x') { const g = P.G.find(z => z[0] === x && z[1] === y); if (!g || !g[4] || g[5] === V.i) { st = 'shut'; tag = 'gate'; } }
        else if (lit[y * W + x] && !safe(P.g[y][x])) { st = 'lit'; tag = 'light'; }
        else if (P.g[y][x] === 'a') tag = 'arbour';
        else if (P.g[y][x] === 'h' && V.c) tag = 'bank';
        else if (P.C.some(c => c[0] === x && c[1] === y && c[2] > 0) && !V.c) tag = 'chest';
        else if (P.G.some(g => g[2] === x && g[3] === y)) tag = 'winch';
        b.className = 'lg-p-arrow d-' + d + (st ? ' ' + st : '') + (b.classList.contains('sent') ? ' sent' : '') + (b.classList.contains('no') ? ' no' : '');
        b.querySelector('small').textContent = tag;
      });
      /* the line for the job you can do now */
      const here = P.g[me[1]][me[0]], onW = P.G.findIndex(g => g[2] === me[0] && g[3] === me[1]);
      const gname = gi => gateName(P.G.length, gi);
      let j = '', cls = '';
      if (P.over) j = P.prac ? 'Practice over.' : 'Over. Look at the television.';
      else if (flash) { j = flash; cls = 'warn'; }
      else if (V.ask) j = 'Choose in private. You can keep moving.';
      else if (V.stun > env.now()) { j = 'You were seen.' + (V.c ? '' : ' Anything you carried is back in its chest.'); cls = 'warn'; }
      else if (V.pend) { j = 'The light is on you. Step out of it now.'; cls = 'warn'; }
      else if (V.hold >= 0) { j = 'You are holding the ' + gname(V.hold) + ' gate open. Stay until they are through.'; cls = 'good'; }
      else if (onW >= 0 && V.tired.indexOf(onW) >= 0) j = 'You worked this winch last. Someone else must take a turn.';
      else if (V.c) j = 'Carry it to the gatehouse.';
      else {
        let near = -1, best = 99;
        P.G.forEach((g, gi) => { const d = Math.abs(g[2] - me[0]) + Math.abs(g[3] - me[1]); if (!g[4] && V.tired.indexOf(gi) < 0 && d < best && d <= 4) { best = d; near = gi; } });
        if (near >= 0) j = 'Fetch a piece, or stand on the winch to hold the ' + gname(near) + ' gate.';
        else j = here === 'h' ? 'Fetch a piece from any chest.' : here === 'a' ? 'You are safe in the arbour. Fetch a piece.' : 'Fetch a piece from any chest.';
      }
      if (P.prac && !P.over && !cls) j = 'Practice. ' + j;
      job.textContent = j; job.className = 'lg-p-job ' + cls;
      tickFrame();
    }
    function tickFrame() {
      if (!P || !V) return;
      const now = env.now();
      const left = P.over ? 0 : Math.min(P.end - now, P.end - P.t0);
      const tt = fmtTime(left);
      if (time.textContent !== tt) time.textContent = tt;
      const rem = P.over ? 0 : clamp(P.turn - now, 0, P.per), n = String(Math.ceil(rem - 1e-6));
      Array.prototype.forEach.call(watch.querySelectorAll('.lg-p-count b'), b => { if (b.textContent !== n) b.textContent = n; });
      watch.classList.toggle('soon', rem < 0.8 && !P.over);
      const stun = !P.over && V.stun > now ? Math.ceil(V.stun - now - 1e-6) : 0;
      const sig = stun ? 's' + stun : 'ok';
      if (mid._sig !== sig) {
        mid._sig = sig;
        mid.querySelector('b').textContent = stun ? String(stun) : '';
        mid.querySelector('span').textContent = stun ? 'You were seen: wait' : '';
        pad.classList.toggle('stun', !!stun);
        if (!stun && job.className.indexOf('warn') >= 0 && !flash) render();
      }
      const ch = P.wt != null && !P.over ? P.wt - now : 99;
      const tagTxt = Date.now() - changedT < 5000 ? 'The watch has changed' : ch <= 10 ? 'The watch changes in ' + Math.max(0, Math.ceil(ch)) : '';
      if (watch.getAttribute('data-note') !== tagTxt) watch.setAttribute('data-note', tagTxt);
    }
    function frame() { if (dead) return; raf = win.requestAnimationFrame(frame); tickFrame(); }
    raf = win.requestAnimationFrame(frame);
    return {
      update(p, v) { if (!p || p.m !== 'lantern') return; P = p; V = v || null; render(); },
      destroy() { dead = true; win.cancelAnimationFrame(raf); win.clearTimeout(pendT); win.clearTimeout(flashT); el.removeEventListener('click', onClick); el.removeEventListener('keydown', onKey); el.classList.remove('lg-phone', 'lg-still'); el.innerHTML = ''; }
    };
  }

  /* ---------------------------------------------------------------- register */
  const def = {
    id: 'lantern',
    code: 'M07',
    title: 'The Lantern Garden',
    tagline: 'Carry the treasure home through the garden, and keep out of the lantern light.',
    brief: BRIEF,
    shieldBrief: SHIELD_BRIEF,
    practiceBrief: PRACTICE_BRIEF,
    /* the briefing for one particular run: the standing four lines, plus the shield rule when a shield is hidden */
    briefFor: o => (o && o.practice ? [PRACTICE_BRIEF] : []).concat(BRIEF, o && o.shield && !o.practice ? [SHIELD_BRIEF] : []),
    jobs,
    players: { min: 2, max: 16 },
    seconds: { practice: 45, play: 300 },
    rules: { init, next, tick, input, done, pub, priv, result },
    tv: { mount: tvMount },
    phone: { mount: phoneMount },
    /* shared helpers, used by the views, the test harness bots and the tests */
    lib: { ray, litMap, bfs, gateName, lampCount, gateCount, sizeFor, solvable, LAMPS, DKEY, DX, DY, PERIOD, MOVE_GAP, STUN, STUN_SLOW, GRACE_SLOW, MERCY, WATCH, PIECES, RICH, SUCCESS }
  };
  if (!C.shared) throw new Error('lantern.js needs shared/registry.js loaded first');
  C.shared.register(def);
  if (typeof module !== 'undefined' && module.exports) module.exports = def;
})(typeof window !== 'undefined' ? window : globalThis);
