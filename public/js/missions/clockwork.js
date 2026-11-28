/* The Castle mission: The Clockwork.
   A grid of shaft pieces cut from one spanning tree and then turned at random. Turn the pieces until the drive
   gear at the centre reaches every tile and no shaft is left pointing at nothing. Leaf tiles are bells.
   AI teammates each work a mechanism of their own off-screen (kit.pace).
   Contract: js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;
  const TAU = Math.PI * 2, DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];      /* N E S W are bits 1 2 4 8 */
  const rotMask = (m, k) => { k = ((k % 4) + 4) % 4; return ((m << k) | (m >> (4 - k))) & 15; };
  const bitCount = m => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1);
  const KIND = ['blank', 'end', '', 'tee', 'cross'];
  const kindOf = m => bitCount(m) === 2 ? ((m === 5 || m === 10) ? 'straight' : 'elbow') : KIND[bitCount(m)];

  /* A random spanning tree grown from the centre. Mixing "newest" and "any" frontier cells gives both runs and branches. */
  function generate(n, rng) {
    const N = n * n, centre = Math.floor(n / 2) * n + Math.floor(n / 2), mask = new Array(N).fill(0), seen = new Array(N).fill(false), active = [centre];
    seen[centre] = true;
    while (active.length) {
      const k = rng() < 0.5 ? active.length - 1 : Math.floor(rng() * active.length), i = active[k], x = i % n, y = (i - x) / n, opts = [];
      for (let d = 0; d < 4; d++) { const nx = x + DIRS[d][0], ny = y + DIRS[d][1]; if (nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny * n + nx]) opts.push(d); }
      if (!opts.length) { active.splice(k, 1); continue; }
      const d = U.pick(opts, rng), j = (y + DIRS[d][1]) * n + x + DIRS[d][0];
      mask[i] |= 1 << d; mask[j] |= 1 << ((d + 2) % 4); seen[j] = true; active.push(j);
    }
    return { mask, centre };
  }
  /* Which tiles the drive reaches: a link counts only when both tiles have a connector on the shared side. */
  function flood(n, cur, centre) {
    const on = new Array(n * n).fill(false), stack = [centre];
    on[centre] = true;
    while (stack.length) {
      const i = stack.pop(), x = i % n, y = (i - x) / n;
      for (let d = 0; d < 4; d++) {
        if (!(cur[i] >> d & 1)) continue;
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const j = ny * n + nx;
        if (!on[j] && (cur[j] >> ((d + 2) % 4) & 1)) { on[j] = true; stack.push(j); }
      }
    }
    return on;
  }
  /* True when no connector points off the grid or at a side with no connector to meet it. */
  function whole(n, cur) {
    for (let i = 0; i < cur.length; i++) {
      const x = i % n, y = (i - x) / n;
      for (let d = 0; d < 4; d++) {
        if (!(cur[i] >> d & 1)) continue;
        const nx = x + DIRS[d][0], ny = y + DIRS[d][1];
        if (nx < 0 || ny < 0 || nx >= n || ny >= n || !(cur[ny * n + nx] >> ((d + 2) % 4) & 1)) return false;
      }
    }
    return true;
  }

  /* ---------- drawing: every tile is a 100 x 100 drawing ---------- */
  function gear(r1, r0, teeth) {
    let d = '';
    const step = TAU / teeth, pt = (r, a) => (50 + r * Math.cos(a)).toFixed(2) + ' ' + (50 + r * Math.sin(a)).toFixed(2);
    for (let i = 0; i < teeth; i++) { const a = i * step; d += (i ? 'L' : 'M') + pt(r0, a - step * 0.27) + 'L' + pt(r1, a - step * 0.15) + 'L' + pt(r1, a + step * 0.15) + 'L' + pt(r0, a + step * 0.27); }
    return d + 'Z';
  }
  const GEAR_S = gear(17.5, 13.4, 9), GEAR_B = gear(34, 28, 14), GEAR_D = gear(46, 40, 22);
  const SPOKES = U.range(6).map(k => { const a = k * TAU / 6; return 'M' + (50 + 7 * Math.cos(a)).toFixed(2) + ' ' + (50 + 7 * Math.sin(a)).toFixed(2) + 'L' + (50 + 21 * Math.cos(a)).toFixed(2) + ' ' + (50 + 21 * Math.sin(a)).toFixed(2); }).join('');
  const stops = list => list.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"' + (s[2] != null ? ' stop-opacity="' + s[2] + '"' : '') + '/>').join('');
  const DEFS = '<svg class="cw-defs" width="0" height="0" aria-hidden="true" focusable="false"><defs>' +
    '<linearGradient id="cw-iron">' + stops([[0, '#0d0b10'], [.34, '#544f5d'], [.5, '#918b9b'], [.7, '#3d3945'], [1, '#0b0a0d']]) + '</linearGradient>' +
    '<linearGradient id="cw-gold">' + stops([[0, '#3a2a0c'], [.3, '#bb944c'], [.5, '#fff0bf'], [.68, '#c9a45c'], [1, '#4a3611']]) + '</linearGradient>' +
    '<linearGradient id="cw-iron2">' + stops([[0, '#17151b'], [.36, '#6a6474'], [.5, '#a39dad'], [.72, '#4a4552'], [1, '#121015']]) + '</linearGradient>' +
    '<linearGradient id="cw-gold2">' + stops([[0, '#4a3611'], [.32, '#d2ac60'], [.5, '#fff6d6'], [.7, '#dcb86c'], [1, '#5c4416']]) + '</linearGradient>' +
    '<radialGradient id="cw-cogi" cx=".36" cy=".3" r=".8">' + stops([[0, '#8a8494'], [.5, '#454049'], [1, '#1c1920']]) + '</radialGradient>' +
    '<radialGradient id="cw-cogg" cx=".36" cy=".3" r=".8">' + stops([[0, '#fff3c8'], [.42, '#dcb766'], [1, '#7d5f25']]) + '</radialGradient>' +
    '<radialGradient id="cw-hubi" cx=".36" cy=".3" r=".8">' + stops([[0, '#b5afbf'], [.6, '#4a4552'], [1, '#17151b']]) + '</radialGradient>' +
    '<radialGradient id="cw-hubg" cx=".36" cy=".3" r=".8">' + stops([[0, '#fffbe6'], [.5, '#e2c078'], [1, '#8a6a2a']]) + '</radialGradient>' +
    '<linearGradient id="cw-belli" x1=".2" y1="0" x2=".9" y2="1">' + stops([[0, '#6b5d4c'], [.5, '#3d342b'], [1, '#1c1611']]) + '</linearGradient>' +
    '<linearGradient id="cw-bellg" x1=".2" y1="0" x2=".9" y2="1">' + stops([[0, '#fff0c0'], [.4, '#d9a94e'], [1, '#6f4b17']]) + '</linearGradient>' +
    '<linearGradient id="cw-bedi">' + stops([[0, '#040305', 0], [.2, '#040305', 0], [.25, '#040305', .82], [.75, '#040305', .82], [.8, '#040305', 0], [1, '#040305', 0]]) + '</linearGradient>' +
    '<linearGradient id="cw-bedg">' + stops([[0, '#ecd296', 0], [.5, '#ecd296', .46], [1, '#ecd296', 0]]) + '</linearGradient>' +
    '<radialGradient id="cw-halog">' + stops([[0, '#ecd296', .55], [.55, '#ecd296', .2], [1, '#ecd296', 0]]) + '</radialGradient>' +
    '</defs></svg>';
  /* Each tile is a stack of small drawings so that every moving part is its own layer: the browser can turn
     the shafts, spin the gears and swing the bells without repainting anything (it matters on a phone). */
  function tileSVG(shape, kind) {
    const open = cls => '<svg class="' + cls + '" viewBox="0 0 100 100" aria-hidden="true" focusable="false">';
    let s = open('cw-rot');
    for (let d = 0; d < 4; d++) if (shape >> d & 1) s += '<g transform="rotate(' + d * 90 + ' 50 50)"><rect class="cw-bed" x="30" y="-1" width="40" height="52"/><rect class="cw-shaft" x="43.5" y="-1" width="13" height="52"/><rect class="cw-collar" x="40.5" y="15" width="19" height="4.6" rx="1"/><rect class="cw-flange" x="36.5" y="-1" width="27" height="7.6" rx="1.4"/></g>';
    if (kind === 'bell') s += '<circle class="cw-hub" cx="50" cy="50" r="9.5"/>';
    s += '</svg>';
    if (kind === 'drive') s += open('cw-glow') + '<circle class="cw-halo" cx="50" cy="50" r="49"/></svg>' + open('cw-gear') + '<path class="cw-cog" d="' + GEAR_B + '"/><circle class="cw-web" cx="50" cy="50" r="22.5"/><path class="cw-spoke" d="' + SPOKES + '"/><circle class="cw-hub" cx="50" cy="50" r="8"/><circle class="cw-pin" cx="50" cy="50" r="2.6"/></svg>';
    else if (kind === 'bell') s += open('cw-glow') + '<circle class="cw-halo" cx="50" cy="52" r="33"/><path class="cw-waves" d="M29.5 45q-4 7.5 0 15M70.5 45q4 7.5 0 15M23.5 41q-6 11.5 0 23M76.5 41q6 11.5 0 23"/></svg>' +
      open('cw-bell') + '<circle class="cw-loop" cx="50" cy="35.5" r="3"/><path class="cw-body" d="M37.5 60C38 47 41.5 38.5 50 38.5C58.5 38.5 62 47 62.5 60L65.5 64.5H34.5Z"/><path class="cw-lip" d="M38.5 57.5H61.5"/><circle class="cw-clap" cx="50" cy="68" r="3.2"/></svg>';
    else s += open('cw-glow') + '<circle class="cw-halo" cx="50" cy="50" r="29"/></svg>' + open('cw-gear') + '<path class="cw-cog" d="' + GEAR_S + '"/><circle class="cw-hub" cx="50" cy="50" r="6"/><circle class="cw-pin" cx="50" cy="50" r="1.9"/></svg>';
    return s;
  }

  const CSS = `
.m-clockwork.m-wrap{overflow:hidden}
.m-clockwork .cw-board{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:34px}
.m-clockwork .cw-board.tall{flex-direction:column;gap:8px}
.m-clockwork .cw-defs{position:absolute}
.m-clockwork .cw-deco{position:absolute;pointer-events:none;color:#806a3c;opacity:.2;animation:cw-spin 90s linear infinite}
.m-clockwork .cw-deco.b{animation-duration:64s;animation-direction:reverse;opacity:.15}
.m-clockwork .tall .cw-deco{display:none}
.m-clockwork .cw-frame{position:relative;flex:none;width:var(--B);height:var(--B);padding:var(--pad);border-radius:3px;
  background:linear-gradient(145deg,#454050,#1c1921 46%,#0c0a0f);
  box-shadow:inset 0 0 0 1px #000,inset 0 0 0 2px #8a7240,inset 0 0 0 3px #000,inset 2px 2px 0 3px #ffffff14,0 0 0 1px #000,0 22px 60px #000e,0 0 80px #c9a45c12}
.m-clockwork .cw-grid{position:relative;display:grid;grid-template-columns:repeat(var(--n),1fr);width:100%;height:100%;outline:0;box-shadow:0 0 0 1px #000,0 0 0 2px #5d4c2a}
.m-clockwork .cw-tile{position:relative;aspect-ratio:1;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;
  background:radial-gradient(circle at 9% 9%,#8d8695 0 2.2%,#060507 2.7% 3.9%,transparent 4.4%),radial-gradient(circle at 91% 9%,#8d8695 0 2.2%,#060507 2.7% 3.9%,transparent 4.4%),
    radial-gradient(circle at 9% 91%,#6f6878 0 2.2%,#060507 2.7% 3.9%,transparent 4.4%),radial-gradient(circle at 91% 91%,#6f6878 0 2.2%,#060507 2.7% 3.9%,transparent 4.4%),
    radial-gradient(circle closest-side,transparent 0 86.6%,var(--cw-ring,#806a3c80) 87.4% 88.4%,transparent 89.2%),radial-gradient(circle closest-side,#0b090d 0 91.5%,#000 92% 94%,transparent 94.8%),
    linear-gradient(145deg,#35303d,#201d26 55%,#141217);
  box-shadow:inset 0 0 0 1px #000,inset 2px 2px 0 0 #ffffff17,inset -2px -2px 0 0 #00000094}
.m-clockwork .cw-tile svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.m-clockwork .cw-tile.turning{z-index:2}
.m-clockwork .cw-tile.on{--cw-ring:#ecd296b8}
.m-clockwork .cw-rot{transition:transform .17s cubic-bezier(.3,.8,.35,1)}
.m-clockwork .cw-bed{fill:url(#cw-bedi)}
.m-clockwork .cw-halo{fill:url(#cw-halog)}
.m-clockwork .cw-glow{opacity:0;transition:opacity .25s}
.m-clockwork .on>.cw-glow{opacity:1}
.m-clockwork .cw-shaft{fill:url(#cw-iron);stroke:#000;stroke-width:.9}
.m-clockwork .cw-collar,.m-clockwork .cw-flange{fill:url(#cw-iron2);stroke:#000;stroke-width:.9}
.m-clockwork .cw-cog{fill:url(#cw-cogi);stroke:#000;stroke-width:1;stroke-linejoin:round}
.m-clockwork .cw-hub{fill:url(#cw-hubi);stroke:#000;stroke-width:.9}
.m-clockwork .cw-pin{fill:#0a080c}
.m-clockwork .cw-web{fill:#15121a;stroke:#000;stroke-width:.9}
.m-clockwork .cw-spoke{fill:none;stroke:url(#cw-hubg);stroke-width:4.2;stroke-linecap:round}
.m-clockwork .on .cw-shaft{fill:url(#cw-gold)}
.m-clockwork .on .cw-collar,.m-clockwork .on .cw-flange{fill:url(#cw-gold2)}
.m-clockwork .on .cw-cog{fill:url(#cw-cogg)}
.m-clockwork .on .cw-hub{fill:url(#cw-hubg)}
.m-clockwork .on .cw-bed{fill:url(#cw-bedg)}
.m-clockwork .on>.cw-gear{animation:cw-spin 7s linear infinite}
.m-clockwork .on.alt>.cw-gear{animation-direction:reverse}
.m-clockwork .drive>.cw-gear{animation:cw-spin 16s linear infinite}
@keyframes cw-spin{to{transform:rotate(360deg)}}
.m-clockwork .cw-bell{transform-origin:50% 36%}
.m-clockwork .cw-body{fill:url(#cw-belli);stroke:#0d0a07;stroke-width:1.1;stroke-linejoin:round}
.m-clockwork .cw-loop{fill:none;stroke:#57493a;stroke-width:1.8}
.m-clockwork .cw-lip{fill:none;stroke:#0d0a07;stroke-width:.9;opacity:.7}
.m-clockwork .cw-clap{fill:#3d342b;stroke:#0d0a07;stroke-width:1}
.m-clockwork .cw-waves{fill:none;stroke:#ecd296;stroke-width:1.5;stroke-linecap:round}
.m-clockwork .on .cw-body{fill:url(#cw-bellg)}
.m-clockwork .on .cw-loop{stroke:#e2c078}
.m-clockwork .on .cw-clap{fill:#e2c078}
.m-clockwork .on>.cw-bell{animation:cw-swing .62s ease-in-out infinite alternate}
@keyframes cw-swing{from{transform:rotate(-13deg)}to{transform:rotate(13deg)}}
.m-clockwork .cw-tile.cur::after{content:"";position:absolute;inset:2px;z-index:3;pointer-events:none;border:2px solid var(--gold-hi);box-shadow:0 0 12px #ecd29699,inset 0 0 10px #ecd29640;opacity:0}
.m-clockwork .kbd .cw-tile.cur::after{opacity:1}
.m-clockwork .cw-grid:focus-visible .cw-tile.cur::after{opacity:1}
@media(hover:hover){.m-clockwork .cw-tile:hover{filter:brightness(1.18)}}
.m-clockwork .solved .cw-grid{animation:cw-glow 1.1s ease-out}
@keyframes cw-glow{30%{filter:brightness(1.5)}}
.m-clockwork .cw-info{flex:none;display:grid;gap:22px;width:var(--iw);align-content:center}
.m-clockwork .cw-stat{display:grid;gap:7px;padding:14px 16px 15px;border:1px solid var(--gold-lo);background:linear-gradient(160deg,#211d27,#121015);box-shadow:inset 0 0 0 1px #000a,inset 0 1px 0 1px #ffffff0f,0 10px 26px #000a}
.m-clockwork .cw-k{font:600 15px/1 var(--display);letter-spacing:.16em;text-transform:uppercase;color:var(--ash)}
.m-clockwork .cw-v{font:600 38px/1 var(--display);color:var(--gold-hi);font-variant-numeric:tabular-nums lining-nums}
.m-clockwork .cw-help{margin:0;color:var(--ash);font:16px/1.4 var(--text)}
.m-clockwork .tall .cw-info{width:var(--B);display:flex;justify-content:space-between;align-items:center;gap:10px}
.m-clockwork .tall .cw-stat{display:flex;align-items:baseline;gap:8px;padding:0;border:0;background:none;box-shadow:none}
.m-clockwork .tall .cw-k{letter-spacing:.1em}
.m-clockwork .tall .cw-v{font-size:24px}
.m-clockwork .tall .cw-help{display:none}
.m-clockwork .paused *{animation-play-state:paused!important}
.m-clockwork .rm *,.m-clockwork .rm *::after{animation:none!important;transition:none!important}
`;

  const DEF = {
    id: 'clockwork',
    title: 'The Clockwork',
    tagline: 'Turn the pieces until every bell is driven.',
    location: 'clocktower',
    shield: false,
    hostIntro: ['The tower clock has not struck in forty years. Someone turned every shaft out of true.', 'One gear at the heart still turns. Carry its motion to every bell.', 'Each of you has a mechanism of your own to mend, and the clock is running.'],
    howTo: ['Tap a piece to turn it a quarter turn.', 'Shafts must meet end to end. Everything linked to the great gear glows gold.', 'Drive every bell and leave no shaft pointing at nothing.', 'The faster you finish, the more goes to the Fund.'],
    start
  };

  function start(ctx) {
    kit.css('m-clockwork-css', CSS);
    const rng = ctx.rng, d = U.clamp(Math.round(ctx.difficulty) || 0, 0, 2), n = ctx.stage ? 4 : [5, 6, 7][d], N = n * n, total = ctx.seconds;
    const gen = generate(n, rng), sol = gen.mask, centre = gen.centre;
    const shape = sol.map(m => rotMask(m, Math.floor(rng() * 4))), turns = new Array(N).fill(0);
    const cur = () => shape.map((m, i) => rotMask(m, turns[i]));
    if (whole(n, cur())) { const i = sol.findIndex((m, k) => k !== centre && m !== 15 && m !== 5 && m !== 10); shape[i] = rotMask(shape[i], 1); }
    const isBell = sol.map((m, i) => i !== centre && bitCount(m) === 1), bellIds = U.range(N).filter(i => isBell[i]), bells = bellIds.length;
    const NOTES = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
    const mates = ctx.team.filter(m => !m.isHuman), paces = mates.map(m => ({ m, f: kit.pace(ctx, m), done: false, shown: '' }));
    let on = new Array(N).fill(false), moves = 0, over = false, dead = false, done = false, cursor = centre, timer = null, raf = 0, wasPaused = false, lastRing = -1;
    const waits = [];

    const hud = kit.hud(ctx, DEF, {});
    const team = kit.team(ctx, hud);
    const board = kit.el('div', 'cw-board' + (ctx.reducedMotion ? ' rm' : ''));
    board.style.setProperty('--n', n);
    const deco = (cls, path) => '<svg class="cw-deco ' + cls + '" viewBox="0 0 100 100" aria-hidden="true"><path d="' + path + '" fill="none" stroke="currentColor" stroke-width=".7"/><circle cx="50" cy="50" r="33" fill="none" stroke="currentColor" stroke-width=".5"/><circle cx="50" cy="50" r="9" fill="none" stroke="currentColor" stroke-width=".7"/><path d="' + SPOKES.replace(/M/g, 'M') + '" stroke="currentColor" stroke-width=".7" transform="translate(-25 -25) scale(1.5)"/></svg>';
    board.innerHTML = DEFS + deco('a', GEAR_D) + deco('b', GEAR_D) +
      '<div class="cw-frame"><div class="cw-grid" tabindex="0" role="application" aria-label="Clockwork, ' + n + ' by ' + n + '. Arrow keys move, Space turns a piece, Shift and Space turns it back.">' +
      U.range(N).map(i => { const kind = i === centre ? 'drive' : isBell[i] ? 'bell' : 'gear'; return '<div class="cw-tile ' + kind + (((i % n) + Math.floor(i / n)) % 2 ? ' alt' : '') + '" data-i="' + i + '" role="button">' + tileSVG(shape[i], kind) + '</div>'; }).join('') +
      '</div></div><div class="cw-info"><div class="cw-stat"><span class="cw-k">Bells ringing</span><span class="cw-v cw-bells">0/' + bells + '</span></div><div class="cw-stat"><span class="cw-k">Moves</span><span class="cw-v cw-moves">0</span></div>' +
      '<p class="cw-help">Turn a piece with a click or a tap. Arrow keys move, Space turns, Shift and Space turns back.</p></div>';
    hud.stage.appendChild(board);
    const grid = board.querySelector('.cw-grid'), tiles = Array.from(board.querySelectorAll('.cw-tile')), rots = tiles.map(t => t.querySelector('.cw-rot'));
    const bellsEl = board.querySelector('.cw-bells'), movesEl = board.querySelector('.cw-moves'), decos = Array.from(board.querySelectorAll('.cw-deco'));
    const wait = (s, fn) => { waits.push(kit.after(ctx, s, fn)); };
    const drivenBells = () => bellIds.filter(i => on[i]).length;
    const t01 = () => timer ? U.clamp(timer.elapsed() / total, 0, 1) : 0;

    /* ---------- scoring ---------- */
    const humanPart = solved => solved ? 0.6 + 0.4 * (timer.left() / total) : 0.5 * (drivenBells() / bells);
    const teamPart = t => paces.length ? U.sum(paces.map(p => p.f(t))) / paces.length : 0;
    const blend = (h, t) => paces.length ? 0.5 * h + 0.5 * t : h;
    function meters() {
      bellsEl.textContent = drivenBells() + '/' + bells; movesEl.textContent = moves;
      if (!over) hud.setScore(kit.money(kit.roundFund(blend(humanPart(false), teamPart(t01())) * ctx.maxFund)));
    }
    function showMates(t) {
      paces.forEach(p => {
        const v = p.f(t), text = 'bells ' + Math.round(v * bells) + '/' + bells;
        if (text !== p.shown) { p.shown = text; team.set(p.m.id, v, text); }
        if (v >= 0.98 && !p.done) { p.done = true; team.flag(p.m.id, 'done', true); }
      });
    }

    /* ---------- state changes ---------- */
    function ring(list) {
      if (!ctx.audio || !list.length) return;
      list.slice(0, 3).forEach((i, k) => wait(0.02 + k * 0.11, () => { if (!dead) ctx.audio.bellAt(NOTES[bellIds.indexOf(i) % NOTES.length], 0.7); }));
    }
    function refresh(quiet) {
      const was = on; on = flood(n, cur(), centre);
      const fresh = [];
      tiles.forEach((t, i) => {
        if (on[i] !== was[i] || quiet) t.classList.toggle('on', on[i]);
        if (on[i] && !was[i] && isBell[i]) fresh.push(i);
        const m = rotMask(shape[i], turns[i]), x = i % n, y = (i - x) / n;
        t.setAttribute('aria-label', 'Row ' + (y + 1) + ', column ' + (x + 1) + ': ' + (i === centre ? 'the drive gear' : isBell[i] ? 'bell' : kindOf(m)) + ', ' + (on[i] ? 'driven' : 'still') + ', open ' + ['up', 'right', 'down', 'left'].filter((s, k) => m >> k & 1).join(' and '));
      });
      if (!quiet) ring(fresh);
      meters();
      return fresh;
    }
    function rotate(i, dir) {
      if (over || i < 0 || i >= N) return;
      dir = dir < 0 ? -1 : 1;
      turns[i] += dir; moves++;
      rots[i].style.transform = 'rotate(' + turns[i] * 90 + 'deg)';
      if (!ctx.reducedMotion) { const t = tiles[i]; t.classList.add('turning'); wait(0.2, () => t.classList.remove('turning')); }
      if (ctx.audio) ctx.audio.sfx('tick');
      const fresh = refresh(false), all = on.every(Boolean), nb = drivenBells();
      if (all && whole(n, cur())) return end(true);
      if (fresh.length) hud.note(fresh.length === 1 ? 'A bell rings. ' + nb + ' of ' + bells + ' ringing.' : fresh.length + ' bells ring. ' + nb + ' of ' + bells + ' ringing.');
      else if (all) hud.note('Every bell is ringing, but a shaft still points at nothing.');
    }
    function moveCursor(dx, dy) {
      const x = U.clamp(cursor % n + dx, 0, n - 1), y = U.clamp(Math.floor(cursor / n) + dy, 0, n - 1);
      tiles[cursor].classList.remove('cur'); cursor = y * n + x; tiles[cursor].classList.add('cur'); board.classList.add('kbd');
    }

    /* ---------- ending ---------- */
    function end(solved) {
      if (over) return;
      const h = humanPart(solved), left = timer.left(), nb = drivenBells();
      over = true; timer.stop();
      const finals = paces.map(p => p.f(1)), t = finals.length ? U.sum(finals) / finals.length : 0, score = blend(h, t);
      showMates(1);
      const res = kit.result(ctx, {
        success: solved, score, shield: null,
        contributions: ctx.team.map(m => {
          if (m.isHuman) return { id: m.id, value: h, note: solved ? 'restored the mechanism with ' + kit.fmt(left) + ' to spare' : nb + ' of ' + bells + ' bells ringing' };
          const v = finals[mates.indexOf(m)];
          return { id: m.id, value: v, note: v >= 0.98 ? 'restored their mechanism' : Math.round(v * bells) + ' of ' + bells + ' bells ringing' };
        }),
        summary: solved ? 'The clockwork was restored with ' + kit.fmt(left) + ' to spare.' : 'Time ran out with ' + nb + ' of ' + bells + ' bells ringing, so only part of the prize reached the Fund.',
        detail: { size: n, solved, bells, driven: nb, moves, timeLeft: Math.round(left), human: h, team: t }
      });
      hud.setScore(kit.money(res.fund));
      board.classList.toggle('solved', solved);
      hud.note(solved ? 'The mechanism runs. Every bell is ringing.' : 'Time is up. ' + nb + ' of ' + bells + ' bells ringing.');
      if (solved && ctx.audio) [0, 2, 4, 5].forEach((s, k) => wait(0.25 + k * 0.14, () => { if (!dead) ctx.audio.bellAt(NOTES[s], 1.2); }));
      wait(solved ? 1.1 : 0.5, () => {
        if (dead) return;
        kit.endPlate(ctx, hud, solved ? 'The clock strikes' : 'Time is up', solved ? 'Restored with ' + kit.fmt(left) + ' to spare. ' + kit.money(res.fund) + ' for the Fund.' : nb + ' of ' + bells + ' bells ringing. ' + kit.money(res.fund) + ' for the Fund.', solved)
          .then(() => { if (dead || done) return; done = true; ctx.finish(res); });
      });
    }

    /* ---------- input ---------- */
    const live = () => !over && !(ctx.paused && ctx.paused());
    const onClick = e => {
      const t = e.target.closest('.cw-tile');
      if (!t || !live()) return;
      const i = +t.dataset.i;
      tiles[cursor].classList.remove('cur'); cursor = i; tiles[cursor].classList.add('cur'); board.classList.remove('kbd');
      rotate(i, e.shiftKey ? -1 : 1);
    };
    const onMenu = e => { if (e.target.closest('.cw-tile')) e.preventDefault(); };
    grid.addEventListener('click', onClick); grid.addEventListener('contextmenu', onMenu);
    const offKeys = kit.keys((key, e) => {
      if (!live() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (key === 'ArrowLeft') moveCursor(-1, 0); else if (key === 'ArrowRight') moveCursor(1, 0);
      else if (key === 'ArrowUp') moveCursor(0, -1); else if (key === 'ArrowDown') moveCursor(0, 1);
      else if (key === ' ' || key === 'Spacebar' || key === 'Enter') { board.classList.add('kbd'); rotate(cursor, e.shiftKey ? -1 : 1); }
      else return;
      e.preventDefault();
    });

    /* ---------- layout ---------- */
    function layout() {
      const W = hud.stage.clientWidth, H = hud.stage.clientHeight;
      if (W < 60 || H < 60) return;
      const wide = W >= 720 && W / H >= 1.3, iw = wide ? U.clamp(W * 0.2, 190, 250) : 0;
      const B = Math.max(200, Math.floor(wide ? Math.min(H - 4, W - iw - 34 - 20, 680) : Math.min(W, H - 40)));
      board.classList.toggle('tall', !wide);
      const st = board.style;
      st.setProperty('--B', B + 'px'); st.setProperty('--pad', (B < 420 ? 6 : 10) + 'px'); st.setProperty('--iw', Math.round(iw) + 'px');
      if (wide) {
        const left = (W - B - 34 - iw) / 2, g = B * 0.9;
        decos[0].style.cssText = 'width:' + g + 'px;height:' + g + 'px;left:' + (left - g * 0.56) + 'px;top:' + (H / 2 - g * 0.2) + 'px';
        decos[1].style.cssText = 'width:' + g * 0.62 + 'px;height:' + g * 0.62 + 'px;left:' + (left + B + 34 + iw * 0.4) + 'px;top:' + (H / 2 - g * 0.64) + 'px';
      }
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(layout) : null;
    if (ro) ro.observe(hud.stage);
    layout();

    tiles[cursor].classList.add('cur');
    refresh(true); showMates(0);
    hud.setTime(total, total);
    timer = kit.timer(ctx, total, {
      onTick(left) { hud.setTime(left, total); showMates(t01()); if (!over) hud.setScore(kit.money(kit.roundFund(blend(humanPart(false), teamPart(t01())) * ctx.maxFund))); },
      onEnd() { hud.setTime(0, total); end(false); }
    });
    /* the turning gears are CSS animations, so the pause flag has to be watched and passed on */
    const watch = () => { const p = !!(ctx.paused && ctx.paused()); if (p !== wasPaused) { wasPaused = p; board.classList.toggle('paused', p); } raf = requestAnimationFrame(watch); };
    raf = requestAnimationFrame(watch);

    return {
      destroy() {
        dead = true; over = true;
        if (timer) timer.stop(); cancelAnimationFrame(raf); waits.forEach(c => c()); offKeys(); if (ro) ro.disconnect();
        grid.removeEventListener('click', onClick); grid.removeEventListener('contextmenu', onMenu);
        if (hud.wrap.parentNode) hud.wrap.parentNode.removeChild(hud.wrap);
      },
      debug: {
        win() { for (let i = 0; i < N && !over; i++) { let g = 0; while (!over && rotMask(shape[i], turns[i]) !== sol[i] && g++ < 4) rotate(i, 1); } },
        lose() { if (!over) timer.add(-timer.left()); },
        state() { const c = cur(); return { size: n, solved: over && on.every(Boolean) && whole(n, c), bells, driven: drivenBells(), moves, centre, masks: c, solution: sol.slice(), drivenTiles: on.filter(Boolean).length, over }; }
      }
    };
  }

  C.missions.register(DEF);
})(typeof window !== 'undefined' ? window : globalThis);
