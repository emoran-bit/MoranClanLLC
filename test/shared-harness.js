/* House of Traitors: a stand-alone table for shared missions. No server: the rules run in this page on a pausable game
   clock, the television view is drawn in a 16:9 frame and every phone view in its own 390-wide frame beside it.
     shared-harness.html?mission=lantern&players=4&speed=1&seed=7&shield=1&practice=0
   Other switches: difficulty=0|1|2, auto=1 (start with the bots playing), slow=2 (seat number given assist.slow),
   seconds=300, max=6000, lead=3 (seconds before play starts), tvw=1600 (television width in px), only=tv.
   This file also loads in Node, where it only exports the bots (see lantern.test.js). */
(function (root) {
  'use strict';

  /* ------------------------------------------------------------------ bots
     A bot sees exactly what a player sees: pub and its own priv. Bots "call out" by writing the next direction of the
     lanterns they watch on a board that the other bots read, which is what the table is meant to do aloud. */
  const BOTS = {};
  BOTS.lantern = function (def, pub, priv, mem, now, board, rnd) {
    const lib = def.lib, W = pub.w, H = pub.h, g = pub.g, me = priv.i, my = pub.P[me];
    priv.watch.forEach(w => { board[w[0]] = { k: pub.k, d: w[1] }; });
    if (priv.ask) return { a: 'shield', take: rnd() < 0.5 };
    if (pub.over || now < pub.t0 || priv.stun > now) return null;
    const safe = (x, y) => g[y][x] === 'a' || g[y][x] === 'h';
    const lit = lib.litMap(g, W, H, pub.L);
    const soon = lib.litMap(g, W, H, pub.L.map((l, j) => [l[0], l[1], board[j] && board[j].k === pub.k ? board[j].d : -1]).filter(l => l[2] >= 0));
    const danger = (x, y) => !safe(x, y) && lit[y * W + x];
    const later = (x, y) => !safe(x, y) && soon[y * W + x];
    const toTurn = pub.turn - now;
    const pass = (x, y) => {
      const ch = g[y][x];
      if (ch === '#' || ch === 'T') return false;
      if (ch === 'x') { const q = pub.G.find(z => z[0] === x && z[1] === y); return !!(q && q[4] && q[5] !== me); }
      return true;
    };
    const dist = lib.bfs(W, H, pass, [my[1] * W + my[0]]);
    const n = pub.P.length;
    let goal = -1;
    if (priv.c) {
      let best = 1e9;
      for (let x = 0; x < W; x++) if (g[H - 1][x] === 'h' && dist[(H - 1) * W + x] >= 0 && dist[(H - 1) * W + x] < best) { best = dist[(H - 1) * W + x]; goal = (H - 1) * W + x; }
    } else {
      /* winch duty goes round the table: ten seconds on the winch at the start of every twenty-four */
      const shift = Math.floor((now - pub.t0) / 24), onDuty = (now - pub.t0) % 24 < 10;
      const work = pub.C.some(c => c[2] > 0);
      pub.G.forEach((q, gi) => {
        if (goal >= 0 || !work || n < 2 || !onDuty) return;
        if ((shift + gi * 2) % n !== me || priv.tired.indexOf(gi) >= 0) return;
        if (q[4] && q[5] !== me) return;
        goal = q[3] * W + q[2];
      });
      if (goal < 0) {
        let best = 1e9;
        pub.C.forEach(c => {
          const cell = c[1] * W + c[0];
          if (c[2] <= 0 || dist[cell] < 0) return;
          let closer = 0;
          pub.P.forEach((p, i) => { if (i !== me && !p[2] && Math.abs(p[0] - c[0]) + Math.abs(p[1] - c[1]) < dist[cell]) closer++; });
          const s = dist[cell] + 3 * Math.max(0, closer - c[2] + 1) + ((me * 7 + cell) % 5) * 0.3;
          if (s < best) { best = s; goal = cell; }
        });
      }
    }
    const here = my[1] * W + my[0];
    const flee = () => { // step somewhere that is dark now and will stay dark
      for (let k = 0; k < 4; k++) {
        const x = my[0] + lib.DX[k], y = my[1] + lib.DY[k];
        if (x < 0 || y < 0 || x >= W || y >= H || !pass(x, y)) continue;
        if (!danger(x, y) && !later(x, y)) return { a: 'move', d: lib.DKEY[k] };
      }
      return null;
    };
    const careless = rnd() < (mem.careless == null ? 0.03 : mem.careless);
    if (((toTurn < 1.1 && later(my[0], my[1])) || danger(my[0], my[1])) && !careless) { const f = flee(); if (f) return f; }
    if (goal < 0 || goal === here) return null;
    /* first step of a shortest path to the goal */
    const back = lib.bfs(W, H, pass, [goal]);
    let step = -1, best = back[here] < 0 ? 1e9 : back[here];
    for (let k = 0; k < 4; k++) {
      const x = my[0] + lib.DX[k], y = my[1] + lib.DY[k];
      if (x < 0 || y < 0 || x >= W || y >= H || !pass(x, y)) continue;
      const d = back[y * W + x];
      if (d >= 0 && d < best) { best = d; step = k; }
    }
    if (step < 0) return null;
    const x = my[0] + lib.DX[step], y = my[1] + lib.DY[step];
    if (!careless) {
      /* do not walk into a stretch that is about to be lit unless there is time to walk out of the far end;
         with empty hands and a long wait behind you, run for it: being seen only costs a few seconds */
      let run = 0, cx = x, cy = y;
      while (later(cx, cy) && run < 12) {
        run++;
        let nk = -1, nb = back[cy * W + cx];
        for (let k = 0; k < 4; k++) { const ax = cx + lib.DX[k], ay = cy + lib.DY[k]; if (ax < 0 || ay < 0 || ax >= W || ay >= H || !pass(ax, ay)) continue; const d = back[ay * W + ax]; if (d >= 0 && d < nb) { nb = d; nk = k; } }
        if (nk < 0) break;
        cx += lib.DX[nk]; cy += lib.DY[nk];
      }
      const bold = !priv.c && mem.wait != null && now - mem.wait > 6;
      const stop = danger(x, y) ? !bold : run > Math.floor((toTurn - 0.3) / (mem.pace || 0.7));
      if (stop && !(bold && run)) { if (mem.wait == null) mem.wait = now; return null; }
    }
    mem.wait = null;
    return { a: 'move', d: lib.DKEY[step] };
  };
  BOTS.random = function (def, pub, priv, mem, now, board, rnd) {
    return rnd() < 0.5 ? { a: 'move', d: ['n', 'e', 's', 'w'][Math.floor(rnd() * 4)] } : null;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = { BOTS };
  if (typeof document === 'undefined') return;

  /* ------------------------------------------------------------------ the page */
  const C = root.CASTLE;
  const qs = new URLSearchParams(location.search);
  const num = (k, d) => { const v = parseFloat(qs.get(k)); return isFinite(v) ? v : d; };
  const missionId = qs.get('mission') || 'lantern';
  const NAMES = ['Aoife', 'Brian', 'Ciara', 'Declan', 'Eimear', 'Fionn', 'Grainne', 'Hugh', 'Isla', 'Jack', 'Kate', 'Liam', 'Maeve', 'Niall', 'Orla', 'Padraig'];
  const HUES = ['#d9788f', '#6aa3dc', '#e39a3c', '#6fb588', '#a48ad6', '#E9D69C', '#cf8590', '#8fd0c8', '#e0b0d8', '#b0c070', '#f0a080', '#90b0e8', '#d8d0c0', '#c0a070', '#a0d0a0', '#e8c8a0'];
  const esc = C.util.esc;

  function load(tag, attrs) {
    return new Promise(res => { const e = document.createElement(tag); Object.keys(attrs).forEach(k => { e[k] = attrs[k]; }); e.onload = () => res(true); e.onerror = () => res(false); document.head.appendChild(e); });
  }
  Promise.all([
    load('link', { rel: 'stylesheet', href: '../public/css/' + missionId + '.css' }),
    load('script', { src: '../public/js/shared/' + missionId + '.js' })
  ]).then(start);

  function start() {
    const def = C.shared.get(missionId);
    const info = document.getElementById('h-info');
    if (!def) { info.textContent = 'No shared mission is registered as "' + missionId + '". Registered: ' + C.shared.list().map(d => d.id).join(', '); return; }
    const practice = qs.get('practice') === '1';
    const n = Math.max(1, Math.min(16, Math.round(num('players', 4))));
    const o = {
      speed: Math.max(0.1, num('speed', 1)), seed: Math.round(num('seed', 7)), shield: qs.get('shield') === '1', practice,
      difficulty: Math.round(num('difficulty', 1)), seconds: num('seconds', practice ? def.seconds.practice : def.seconds.play), max: num('max', 6000), lead: num('lead', 3)
    };
    const seats = NAMES.slice(0, n).map((name, i) => ({ id: 's' + (i + 1), name }));
    const assist = {};
    if (qs.get('slow')) assist['s' + qs.get('slow')] = { slow: true };
    const cast = id => { const s = seats.find(z => z.id === id); return s ? { id, short: s.name, name: s.name } : { id, short: '?', name: '?' }; };
    const token = (id, cls) => { const i = seats.findIndex(z => z.id === id), nm = cast(id).name; return '<div class="h-disc ' + (cls || '') + '" style="background:' + HUES[i % HUES.length] + '"><span>' + esc(nm.slice(0, 2)) + '</span></div>'; };
    const reducedMotion = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);

    const room = document.getElementById('h-room');
    if (qs.get('only') === 'tv') document.body.classList.add('only-tv');
    const tvw = num('tvw', qs.get('only') === 'tv' ? root.innerWidth : Math.max(640, Math.min(1600, root.innerWidth - 24)));
    document.documentElement.style.fontSize = (tvw / 100) + 'px';
    document.body.style.fontSize = '16px';
    document.title = def.title + ': harness';
    const brief = (def.briefFor ? def.briefFor({ shield: o.shield, practice: o.practice }) : def.brief) || [];

    let st, gt, paused, auto = qs.get('auto') === '1', tvView, phones, bots, board, rnd, lastReal, result, sends = [], dirty;
    const now = () => gt;

    function build() {
      (phones || []).forEach(p => p.view.destroy()); if (tvView) tvView.destroy();
      sends.forEach(s => clearTimeout(s.timer)); sends = [];
      room.innerHTML = '<div class="h-tv" style="width:' + tvw + 'px"><div class="h-tv-top"><span>House of Traitors</span><b>' + esc(def.title) + '</b><span>' + esc(def.code || '') + (o.practice ? ' · practice' : '') + '</span></div><div class="h-tv-root"></div></div>';
      gt = 0; paused = false; result = null; dirty = true;
      st = def.rules.init({ seats, seed: o.seed, difficulty: o.difficulty, assist, t0: o.lead, seconds: o.seconds, max: o.max, practice: o.practice, shield: o.shield });
      rnd = C.rng(o.seed * 31 + 5); board = {};
      tvView = def.tv.mount(room.querySelector('.h-tv-root'), { cast, token, now, paused: () => paused, reducedMotion });
      phones = seats.map(s => {
        const f = document.createElement('div');
        f.className = 'h-phone'; f.setAttribute('data-seat', s.id);
        f.innerHTML = '<div class="h-phone-top"><div class="who"><span style="width:30px;height:30px;display:block">' + token(s.id) + '</span>' + esc(s.name) + (assist[s.id] ? ' · slow assist' : '') + '</div><h4>' + esc(def.title) + '</h4><p>' + esc(brief[0] || def.tagline || '') + '</p></div><div class="h-phone-root"></div>';
        room.appendChild(f);
        const send = action => new Promise(res => {
          const s0 = { left: 250, fire: () => { advance(); let r; try { r = def.rules.input(st, s.id, action, gt); } catch (e) { r = { ok: false, why: 'threw: ' + e.message }; console.error(e); } dirty = true; res(r); } };
          sends.push(s0);
        });
        return { id: s.id, view: def.phone.mount(f.querySelector('.h-phone-root'), { cast, token, now, paused: () => paused, reducedMotion, me: s.id, send }) };
      });
      bots = seats.map((s, i) => ({ at: o.lead + 0.2 + i * 0.07, mem: {}, busy: false }));
      document.getElementById('h-result').hidden = true;
      info.innerHTML = 'mission <code>' + esc(def.id) + '</code> · players <code>' + n + '</code> · seed <code>' + o.seed + '</code> · speed <code>' + o.speed + '</code>' + (o.shield ? ' · shield' : '') + (o.practice ? ' · practice' : '');
      push();
    }
    function advance() { // everything the rules have scheduled up to the present game time
      for (let i = 0; i < 10000; i++) { const t = def.rules.next(st); if (t == null || t > gt) break; def.rules.tick(st, t); dirty = true; }
    }
    function push() {
      st = JSON.parse(JSON.stringify(st));      // the server saves and restores the state as JSON between calls
      const pub = def.rules.pub(st, gt);
      root.__harness.pub = pub;
      tvView.update(pub);
      phones.forEach(p => p.view.update(pub, def.rules.priv(st, p.id, gt)));
      dirty = false;
    }
    function loop() {
      const real = performance.now(), dt = Math.min(0.1, (real - lastReal) / 1000); lastReal = real;
      if (!paused && !result) {
        gt += dt * o.speed;
        /* messages from the phones arrive a quarter of a second after they were sent */
        const due = [];
        sends.forEach(s => { s.left -= dt * 1000; if (s.left <= 0) due.push(s); });
        sends = sends.filter(s => s.left > 0);
        advance();
        due.forEach(s => s.fire());
        if (auto) {
          const pub = def.rules.pub(st, gt), think = BOTS[def.id] || BOTS.random;
          seats.forEach((s, i) => {
            const b = bots[i];
            if (b.busy || gt < b.at) return;
            b.at = gt + 0.34 + rnd() * 0.3;
            let a = null;
            try { a = think(def, pub, def.rules.priv(st, s.id, gt), b.mem, gt, board, rnd); } catch (e) { console.error(e); }
            if (!a) return;
            b.busy = true;
            sends.push({ left: 250 / o.speed, fire: () => { advance(); def.rules.input(st, s.id, a, gt); b.busy = false; dirty = true; } });
          });
        }
        if (dirty) push();
        if (def.rules.done(st, gt)) {
          def.rules.tick(st, gt); push();
          result = def.rules.result(st);
          root.__harness.result = result;
          const el = document.getElementById('h-result'); el.hidden = false; el.textContent = JSON.stringify(result, null, 2);
        }
      }
      document.getElementById('h-clock').textContent = gt.toFixed(1) + (paused ? ' (paused)' : '');
      root.requestAnimationFrame(loop);
    }
    const bPause = document.getElementById('h-pause'), bAuto = document.getElementById('h-auto');
    bPause.onclick = () => { paused = !paused; bPause.textContent = paused ? 'Resume' : 'Pause'; };
    bAuto.onclick = () => { auto = !auto; bAuto.setAttribute('aria-pressed', String(auto)); };
    bAuto.setAttribute('aria-pressed', String(auto));
    document.getElementById('h-restart').onclick = () => { build(); bPause.textContent = 'Pause'; };
    root.__harness = {
      def, get state() { return st; }, get time() { return gt; }, get done() { return !!result; }, result: null, pub: null,
      pause(v) { paused = v == null ? !paused : !!v; bPause.textContent = paused ? 'Resume' : 'Pause'; },
      auto(v) { auto = !!v; bAuto.setAttribute('aria-pressed', String(auto)); },
      speed(v) { o.speed = v; }
    };
    build();
    lastReal = performance.now();
    root.requestAnimationFrame(loop);
  }
})(typeof window !== 'undefined' ? window : globalThis);
