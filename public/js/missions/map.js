/* The Castle: mission "The Map".
   A parchment map of the grounds: every dig that misses is marked with its distance to the buried cache.
   Contract: js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;

  const GRID = [[9, 7], [10, 8], [12, 9]], STAGE_GRID = [8, 6], DIGS = [6, 5, 4];
  /* The two distance rules. a and b are [col, row]. */
  const METRICS = {
    king: (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])),   /* king's moves: the larger difference */
    steps: (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])            /* along rows and columns: the sum */
  };
  const LANDS = [
    { id: 'keep', name: 'the keep', label: 'The Keep', w: 2, h: 2 }, { id: 'chapel', name: 'the chapel', label: 'Chapel', w: 2, h: 1 },
    { id: 'stables', name: 'the stables', label: 'Stables', w: 2, h: 1 }, { id: 'pond', name: 'the pond', label: 'Pond', w: 2, h: 1 },
    { id: 'well', name: 'the well', label: 'Well', w: 1, h: 1 }, { id: 'oak', name: 'the oak', label: 'Oak', w: 1, h: 1 }
  ];
  let serial = 0;
  const f = v => Math.round(v * 10) / 10;

  const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='240'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.7' numOctaves='3' seed='9'/%3E%3CfeColorMatrix values='0 0 0 0 .36 0 0 0 0 .25 0 0 0 0 .1 0 0 0 .6 -.17'/%3E%3C/filter%3E%3Crect width='240' height='240' filter='url(%23n)'/%3E%3C/svg%3E\")";
  const STAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='600' height='500'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.006 .009' numOctaves='3' seed='5'/%3E%3CfeColorMatrix values='0 0 0 0 .42 0 0 0 0 .28 0 0 0 0 .1 0 0 0 1.5 -.62'/%3E%3C/filter%3E%3Crect width='600' height='500' filter='url(%23n)'/%3E%3C/svg%3E\")";
  const LEATHER = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='1.1' numOctaves='2' seed='2'/%3E%3CfeColorMatrix values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 .7 -.2'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E\")";

  const CSS = `
.m-map .mp-root{position:absolute;inset:2px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:8px 2px;overflow:hidden;background:radial-gradient(75% 85% at 0% 0%,rgba(255,176,92,.3),rgba(255,150,64,.1) 42%,transparent 72%),${LEATHER},linear-gradient(135deg,#17231f,#0c1512 60%,#080d0b);border:1px solid #000;box-shadow:0 0 0 1px var(--gold-lo),inset 0 0 50px #000c}
.m-map .mp-root.wide{box-shadow:0 0 0 1px var(--gold-lo),inset 0 0 0 5px #120c08,inset 0 0 0 6px #806a3c88,inset 0 0 60px #000c}
.m-map .mp-root:not(.wide) .mp-status,.m-map .mp-root:not(.wide) .mp-help,.m-map .mp-root:not(.wide) .mp-call{width:calc(100% - 12px)}
.m-map .mp-root.wide{flex-direction:row;gap:22px;padding:12px}
.m-map .mp-root.wide .mp-viewwrap{order:0}
.m-map .mp-root.wide .mp-side{order:1}
.m-map .mp-side{display:contents}
.m-map .mp-root.wide .mp-side{display:flex;flex-direction:column;gap:12px;width:300px;flex:none}
.m-map .mp-status{order:0;flex:none;display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;min-height:40px;padding:4px 12px;background:linear-gradient(#1f1a24,#131016);border:1px solid var(--gold-lo);box-shadow:inset 0 0 0 1px #0009,0 2px 8px #0009;font:600 16px/1 var(--display);letter-spacing:.06em;font-variant-numeric:lining-nums;color:var(--bone);white-space:nowrap}
.m-map .mp-root.wide .mp-status{flex-direction:column;align-items:stretch;gap:10px;padding:12px 14px}
.m-map .mp-stat{display:flex;align-items:center;gap:8px}
.m-map .mp-root.wide .mp-stat{justify-content:space-between}
.m-map .mp-icons{display:flex;gap:3px;align-items:center}
.m-map .mp-icons svg{display:block}
.m-map .mp-viewwrap{order:1;position:relative;flex:none;max-width:100%}
.m-map .mp-view{overflow:auto;max-width:100%;scrollbar-width:thin;scrollbar-color:#806a3c #0006;filter:drop-shadow(0 8px 14px #000c);outline:none;-webkit-overflow-scrolling:touch}
.m-map .mp-view:focus-visible{outline:2px solid var(--gold-hi);outline-offset:3px}
.m-map .mp-viewwrap.more-r::after,.m-map .mp-viewwrap.more-l::before{content:"";position:absolute;top:0;bottom:0;width:22px;pointer-events:none;z-index:2}
.m-map .mp-viewwrap.more-r::after{right:0;background:linear-gradient(90deg,transparent,#000a)}
.m-map .mp-viewwrap.more-l::before{left:0;background:linear-gradient(270deg,transparent,#000a)}
.m-map .mp-sheet{position:relative;background:linear-gradient(135deg,rgba(255,214,150,.2),transparent 45%,rgba(40,22,6,.3)),${STAIN},${GRAIN},radial-gradient(120% 120% at 30% 20%,#efe3c3,#e0d0a8 60%,#c9b384);background-size:auto,100% 100%,auto,auto;box-shadow:inset 0 0 34px #6b4a1a70,inset 0 0 4px #4a2f0c}
.m-map .mp-sheet svg{position:absolute;left:0;top:0;width:100%;height:100%;display:block}
.m-map .mp-art{pointer-events:none}
.m-map .mp-ink path,.m-map .mp-ink ellipse,.m-map .mp-ink circle{vector-effect:non-scaling-stroke}
.m-map .mp-title{font:italic 500 20px var(--display);fill:var(--ink)}
.m-map .mp-lab{font:italic 500 15px var(--display);fill:var(--ink);text-anchor:middle}
.m-map .mp-n{font:700 15px var(--display);fill:var(--ink);text-anchor:middle}
.m-map .mp-dist{font-family:var(--display);font-weight:700;font-variant-numeric:lining-nums;text-anchor:middle;fill:var(--wine);paint-order:stroke;stroke:#eadcb8;stroke-width:3.5px;stroke-linejoin:round}
.m-map .mp-plot{fill:transparent;cursor:pointer}
.m-map .mp-plot.no{cursor:not-allowed}
.m-map .mp-live.locked .mp-plot{cursor:default}
.m-map .mp-x{stroke-dasharray:60;stroke-dashoffset:0;animation:mp-draw .28s ease-out}
.m-map .mp-pop{animation:mp-pop .45s cubic-bezier(.2,1.5,.4,1)}
.m-map.mp-rm .mp-x,.m-map.mp-rm .mp-pop{animation:none}
@keyframes mp-draw{from{stroke-dashoffset:60}}
@keyframes mp-pop{from{opacity:0;transform:scale(.4)}}
.m-map .mp-help,.m-map .mp-call{flex:none;width:100%;color:var(--ink);background:${GRAIN},radial-gradient(130% 200% at 8% 0%,#f1e6c8,#e0d0a8 55%,#cdb98a);border:1px solid #8b744a;box-shadow:inset 0 0 16px #7a5a2a55,0 3px 10px #000a;font:16px/1.25 var(--text)}
.m-map .mp-help{order:2;display:flex;align-items:center;gap:10px;padding:6px 10px}
.m-map .mp-help svg{flex:none;display:block}
.m-map .mp-help b{font:600 17px/1.1 var(--display);display:block;margin-bottom:2px}
.m-map .mp-root.wide .mp-help{flex-direction:column;align-items:flex-start;padding:12px 14px}
.m-map .mp-call{order:3;padding:6px 10px;font-style:italic;color:var(--ink-soft);min-height:34px;display:flex;align-items:center;gap:8px}
.m-map .mp-root.wide .mp-call{padding:10px 14px;min-height:58px}
.m-map .mp-call.on{color:#4a0e1c;font-style:normal}
.m-map .mp-call i{flex:none;width:30px;height:30px;border-radius:50%;border:1px solid #5a1123;display:grid;place-items:center;font:600 15px/1 var(--display);font-style:normal;color:#5a1123}
.m-map .mp-root.tight .mp-help{display:none}
.m-map .mp-root:not(.wide) .mp-status{padding:4px 8px;letter-spacing:.01em;gap:6px}
.m-map .mp-root:not(.wide) .mp-stat{gap:6px}
.m-map .mp-root:not(.wide) .mp-cache-i svg{width:21px;height:18px}
.m-map .mp-root:not(.wide) .mp-digs-i{gap:1px}
.m-map .mp-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
`;

  /* ---------- ink drawings, each in its own small box ---------- */
  const DRAW = {
    keep: [100, 80, '<path class="w" d="M8 78V17h4v4h4v-4h4v4h4v-4h4V78ZM72 78V17h4v4h4v-4h4v4h4v-4h4V78Z"/><path class="w" d="M22 78V31h6v5h7v-5h8v5h7v-5h8v5h7v-5h7v5h6V78Z"/><path class="k" d="M44 78V66q0-7 6-7t6 7v12Z"/><path d="M18 34v8M82 34v8M35 47v7M65 47v7M50 31V7M50 8l13 4l-13 4M84 32l6-6M84 43l6-6M84 54l6-6M84 65l6-6M2 78h96"/>'],
    chapel: [100, 62, '<path class="w" d="M10 60V26h18V60Z"/><path class="r" d="M8 26L19 9L30 26Z"/><path class="w" d="M28 60V38h62V60Z"/><path class="r" d="M26 38L32 24H86L94 38Z"/><path class="k" d="M16 60v-9q0-4 3-4t3 4v9Z"/><path d="M19 9V1M15.5 4h7M40 54v-7q0-3 2-3t2 3v7ZM56 54v-7q0-3 2-3t2 3v7ZM72 54v-7q0-3 2-3t2 3v7ZM42 24l-3 14M54 24l-3 14M66 24l-3 14M78 24l-3 14M2 60h96"/>'],
    stables: [100, 50, '<path class="w" d="M8 48V26h84V48Z"/><path class="r" d="M4 26L12 12H88L96 26Z"/><path d="M18 48V34h12V48M44 48V34h12V48M70 48V34h12V48M18 41h12M44 41h12M70 41h12M24 12l-4 14M40 12l-4 14M56 12l-4 14M72 12l-4 14M2 48h96"/>'],
    pond: [100, 50, '<path class="p" d="M10 28C8 14 30 8 50 10C72 6 94 14 90 30C88 44 62 46 44 44C24 46 12 40 10 28Z"/><path d="M28 24q8-4 16 0M54 30q8-4 16 0M36 36q6-3 12 0M15 20V7M19 22V5M23 21V9"/>'],
    well: [60, 50, '<path class="w" d="M12 34v10a18 6 0 0 0 36 0V34a18 6 0 0 0-36 0Z"/><path class="k" d="M12 34a18 6 0 0 0 36 0a18 6 0 0 0-36 0Z"/><path class="r" d="M8 14L30 3L52 14Z"/><path d="M15 33V14M45 33V14M30 14v10"/>'],
    oak: [60, 56, '<path class="w" d="M26 34C27 42 25 48 20 54H40C35 48 33 42 34 34Z"/><path class="g" d="M14 30C4 28 4 16 13 14C12 6 24 2 30 7C36 1 49 5 47 14C56 15 57 28 47 30C44 37 34 37 30 33C26 38 16 37 14 30Z"/><path d="M19 20q4-4 8 0M32 15q4-4 8 0M26 26q4-4 8 0M38 24q3-3 6 0M12 54h36"/>']
  };
  function drawing(kind, x, y, w, h) {
    const d = DRAW[kind], s = Math.min(w / d[0], h / d[1]);
    return `<g class="mp-ink" transform="translate(${f(x + (w - d[0] * s) / 2)} ${f(y + h - d[1] * s)}) scale(${f(s * 1000) / 1000})">${d[2]}</g>`;
  }
  /* a small chest, 40 by 32 units, centred on (x, y) */
  function chest(id, x, y, s, kind, cls) {
    const gold = kind === 'gold';
    return `<g transform="translate(${f(x)} ${f(y)})"><g class="${cls || ''}"><g transform="scale(${f(s)}) translate(-20 -17)">` +
      (gold ? `<ellipse cx="20" cy="18" rx="27" ry="23" fill="url(#${id}gw)"/>` : '') +
      `<path d="M4 15q0-11 16-11t16 11Z" fill="${gold ? 'url(#' + id + 'gd)' : '#d9c9a2'}" stroke="${gold ? '#3a2508' : '#5a4a36'}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="M4 15h32v15H4Z" fill="${gold ? 'url(#' + id + 'gd)' : '#d9c9a2'}" stroke="${gold ? '#3a2508' : '#5a4a36'}" stroke-width="1.6" stroke-linejoin="round"/>` +
      `<path d="M11 5.5v24M29 5.5v24" stroke="${gold ? '#6a4310' : '#5a4a36'}" stroke-width="2.4"/><rect x="17.2" y="12.5" width="5.6" height="7" rx="1" fill="${gold ? '#3a2508' : '#5a4a36'}"/>` +
      (gold ? '<path d="M7 9q5-4 12-4" stroke="#fff6d2" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".8"/>' : '<path d="M3 4L37 31M37 4L3 31" stroke="#8d1f37" stroke-width="2.6" stroke-linecap="round"/>') +
      '</g></g></g>';
  }
  const spade = on => `<svg viewBox="0 0 12 24" width="12" height="24" aria-hidden="true"><path d="M6 2v11" stroke="${on ? '#ecd296' : '#5d5446'}" stroke-width="1.8" stroke-linecap="round"/><path d="M3.4 2h5.2" stroke="${on ? '#ecd296' : '#5d5446'}" stroke-width="1.8" stroke-linecap="round"/><path d="M1.6 13h8.8v4.5q0 4.5-4.4 5q-4.4-.5-4.4-5Z" fill="${on ? '#c9a45c' : 'none'}" stroke="${on ? '#ecd296' : '#5d5446'}" stroke-width="1.1"/></svg>`;
  const mini = k => `<svg viewBox="0 0 26 22" width="26" height="22" aria-hidden="true"><path d="M3 10.5q0-7.500 10-7.500t10 7.500Z M3 10.500h20v9.500H3Z" fill="${k === 'found' ? '#c9a45c' : 'none'}" stroke="${k === 'found' ? '#ecd296' : k === 'now' ? '#ecd296' : '#806a3c'}" stroke-width="1.3" stroke-linejoin="round"/>${k === 'lost' ? '<path d="M3 3L23 20M23 3L3 20" stroke="#d0465c" stroke-width="1.8" stroke-linecap="round"/>' : k === 'found' ? '<rect x="11" y="9" width="4" height="5" fill="#3a2508"/>' : k === 'now' ? '<circle cx="13" cy="12" r="1.8" fill="#ecd296"/>' : ''}</svg>`;

  const def = {
    id: 'map', title: 'The Map', tagline: 'Each dig tells you how far the treasure lies.', location: 'grounds', shield: false,
    metrics: METRICS,
    hostIntro: ['Somewhere in my grounds lies buried gold, and this old map is all the help you will get.', 'Dig where you like. The ground itself will tell you how far off you are.', 'Shovels are few. Waste them and the gold stays mine.'],
    howTo: ['Click or tap a plot to dig it, or move the cursor with the arrow keys and press Enter.', 'A miss is marked with its distance to the cache: steps along rows and columns, or king\'s moves (a diagonal counts as one) on the gentle setting.', 'Example: a dig two plots east and one north of the cache reads 3 in steps, or 2 in king\'s moves.', 'Landmarks cannot be dug. Each cache allows only a few digs, and digs you do not need earn a little extra.'],
    start(ctx) {
      kit.css('m-map-css', CSS);
      const id = 'mp' + (++serial) + '-';
      const d = U.clamp(Math.round(ctx.difficulty || 0), 0, 2), rm = !!ctx.reducedMotion, total = ctx.seconds || 240;
      const [cols, rows] = ctx.stage ? STAGE_GRID : GRID[d];
      const N = ctx.stage ? 1 : 3, D = DIGS[d], need = N === 1 ? 1 : 2;
      const metric = d === 0 ? 'king' : 'steps', dist = METRICS[metric], unit = metric === 'king' ? 'move' : 'step';
      const audio = ctx.audio || {}, sfx = n => { if (audio.sfx) audio.sfx(n); };
      const rng = ctx.rng, key = (c, r) => c + ',' + r;

      /* ---------- everything random is decided here ---------- */
      const lands = [];
      const clash = (a, b, gap) => a.c < b.c + b.w + gap && b.c < a.c + a.w + gap && a.r < b.r + b.h + gap && b.r < a.r + a.h + gap;
      LANDS.forEach(L => { for (let t = 0; t < 500; t++) { const cand = Object.assign({}, L, { c: Math.floor(rng() * (cols - L.w + 1)), r: Math.floor(rng() * (rows - L.h + 1)) }); if (!lands.some(o => clash(cand, o, t < 380 ? 1 : 0))) { lands.push(cand); return; } } });
      const landAt = (c, r) => lands.find(L => c >= L.c && c < L.c + L.w && r >= L.r && r < L.r + L.h) || null;
      const open = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!landAt(c, r)) open.push([c, r]);
      const caches = U.sample(open, N, rng);
      const hud = kit.hud(ctx, def, { objective: metric === 'king' ? 'A miss shows the king\'s moves to the cache: one plot any way, diagonals included.' : 'A miss shows the steps to the cache, counted along rows and columns, never diagonally.' });
      hud.wrap.classList.toggle('mp-rm', rm);
      const team = kit.team(ctx, hud);
      const mates = team.mates.map(m => ({ m, pace: kit.pace(ctx, m), jitter: 0.45 * rng(), found: 0 }));
      const sharp = mates.length ? U.argmax(mates, x => x.m.skill, rng) : null;
      const calls = caches.map((cache, i) => {
        if (!sharp || rng() >= sharp.m.skill) { rng(); rng(); rng(); return null; }
        const pool = open.filter(p => !caches.slice(0, i).some(q => q[0] === p[0] && q[1] === p[1])), opts = [];
        lands.forEach(L => [['north', p => p[1] < L.r], ['south', p => p[1] > L.r + L.h - 1], ['west', p => p[0] < L.c], ['east', p => p[0] > L.c + L.w - 1]].forEach(o => { if (o[1](cache)) opts.push({ L, dir: o[0], test: o[1], keep: pool.filter(o[1]).length / pool.length }); }));
        const good = opts.filter(o => o.keep >= 0.2 && o.keep <= 0.7), pick = U.pick(good.length ? good : opts, rng);
        return Object.assign(pick, { text: (rng() < 0.5 ? 'It lies ' : 'It is ') + pick.dir + ' of ' + pick.L.name + '.', delay: 2.5 + 3.5 * rng() });
      });
      const artSeed = Math.floor(rng() * 4294967296) >>> 0;

      /* ---------- state ---------- */
      let ci = 0, digsLeft = D, marks = [], phase = 'dig', cursor = open[Math.floor(open.length / 2)].slice(), call = null, reveal = null;
      const found = [], lost = [];          /* found: { at, used }, lost: plots */
      let over = false, dead = false, why = '', teamT = 0, closing = null, geo = null, hinted = false;
      const flow = new Set(), fx = new Set();
      const wait = (set, sec, fn) => { let c = null; c = kit.after(ctx, sec, () => { set.delete(c); fn(); }); set.add(c); return c; };
      const cancel = set => { set.forEach(c => c()); set.clear(); };
      let pendingNext = null;

      const spent = (c, r) => found.some(x => x.at[0] === c && x.at[1] === r) || lost.some(p => p[0] === c && p[1] === r);
      const markAt = (c, r) => marks.find(m => m.c === c && m.r === r);
      /* plots that could still hold the cache, given every reading and any bearing called */
      const candidates = () => open.filter(p => !spent(p[0], p[1]) && !markAt(p[0], p[1]) && marks.every(m => dist([m.c, m.r], p) === m.d) && (!call || call.test(p)));

      /* ---------- DOM ---------- */
      const rootEl = kit.el('div', 'mp-root');
      rootEl.innerHTML = '<div class="mp-viewwrap"><div class="mp-view" tabindex="0" role="application" aria-label="Map of the castle grounds, ' + cols + ' by ' + rows + ' plots. Arrow keys move the cursor, Enter digs."><div class="mp-sheet"><svg class="mp-art" aria-hidden="true"></svg><svg class="mp-live"><g class="mp-dyn"></g><g class="mp-hits"></g></svg></div></div></div>' +
        '<div class="mp-side"><div class="mp-status"><span class="mp-stat"><span class="mp-cache-t"></span><span class="mp-icons mp-cache-i"></span></span><span class="mp-stat"><span class="mp-digs-t"></span><span class="mp-icons mp-digs-i"></span></span></div>' +
        '<div class="mp-help"></div><div class="mp-call"' + (mates.length ? '' : ' hidden') + '></div></div><p class="mp-sr" aria-live="polite"></p>';
      hud.stage.appendChild(rootEl);
      const q = s => rootEl.querySelector(s);
      const wrap = q('.mp-viewwrap'), view = q('.mp-view'), sheet = q('.mp-sheet'), art = q('.mp-art'), live = q('.mp-live'), dyn = q('.mp-dyn'), hits = q('.mp-hits'), statusEl = q('.mp-status'), help = q('.mp-help'), callEl = q('.mp-call'), sr = q('.mp-sr');

      /* the worked example, in the instructions corner */
      (function () {
        const k = metric === 'king', c = 18;
        let s = `<svg viewBox="0 0 ${c * 4 + 2} ${c * 3 + 2}" width="${c * 4 + 2}" height="${c * 3 + 2}" aria-hidden="true"><g transform="translate(1 1)">`;
        for (let i = 0; i <= 4; i++) s += `<path d="M${i * c} 0V${c * 3}" stroke="#5a4a36" stroke-opacity=".5" stroke-dasharray="2 3"/>`;
        for (let i = 0; i <= 3; i++) s += `<path d="M0 ${i * c}H${c * 4}" stroke="#5a4a36" stroke-opacity=".5" stroke-dasharray="2 3"/>`;
        s += `<path d="M${c * 0.5} ${c * 2.5}${k ? `L${c * 1.5} ${c * 1.5}H${c * 2.5}` : `H${c * 2.5}V${c * 1.5}`}" fill="none" stroke="#8d1f37" stroke-width="1.6" stroke-dasharray="1 4" stroke-linecap="round"/>` +
          `<path d="M${c * 0.2} ${c * 2.2}l${c * 0.6} ${c * 0.6}m0 ${-c * 0.6}l${-c * 0.6} ${c * 0.6}" stroke="#2b2117" stroke-width="1.8" stroke-linecap="round"/><path d="M${c * 2.12} ${c * 1.3}q0-.5 ${c * 0.38}-.5t${c * 0.38} .5v${c * 0.45}h${-c * 0.76}Z" fill="#c9a45c" stroke="#3a2508" stroke-width="1.2"/></g></svg>`;
        help.innerHTML = s + '<span><b>Reading a dig</b>' + (k ? 'The cache lies 2 plots east and 1 north of this dig, so it reads 2: a diagonal counts as one move.' : 'The cache lies 2 plots east and 1 north of this dig, so it reads 3: 2 across plus 1 up.') + '</span>';
      })();

      /* ---------- drawing ---------- */
      function layout() {
        const W = hud.stage.clientWidth, H = hud.stage.clientHeight;
        if (W < 40 || H < 40) return;
        const wide = W >= 820;
        rootEl.classList.toggle('wide', wide); rootEl.classList.remove('tight');
        const m = wide ? 16 : 8, tb = wide ? 54 : 44;
        const room = () => { const cw = rootEl.clientWidth, chh = rootEl.clientHeight; if (wide) return [cw - 24 - 322, chh - 24]; let used = 16; [statusEl, help, callEl].forEach(el => { if (el.offsetHeight) used += el.offsetHeight + 8; }); return [cw - 4, chh - used]; };
        let [aw, ah] = room();
        if (!wide && ah < rows * 34 + 2 * m + tb) { rootEl.classList.add('tight'); [aw, ah] = room(); }
        const p = U.clamp(Math.floor(Math.min((aw - 2 * m) / cols, (ah - 2 * m - tb) / rows)), 34, 64);
        const sw = cols * p + 2 * m, sh = rows * p + 2 * m + tb;
        geo = { p, m, tb, gx: m, gy: m + tb, sw, sh };
        sheet.style.width = sw + 'px'; sheet.style.height = sh + 'px';
        view.style.width = Math.min(sw, Math.max(120, aw)) + 'px'; view.style.height = Math.min(sh, Math.max(120, ah)) + 'px';
        [art, live].forEach(el => el.setAttribute('viewBox', `0 0 ${sw} ${sh}`));
        let h = '';
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) h += `<rect class="mp-plot" data-c="${c}" data-r="${r}" x="${geo.gx + c * p}" y="${geo.gy + r * p}" width="${p}" height="${p}"/>`;
        hits.innerHTML = h;
        art.innerHTML = artSVG(); paint(); edges();
        if (view.scrollWidth > view.clientWidth + 2 && !hinted) { hinted = true; hud.note('Slide the map sideways to see all of it.'); }
      }
      function edges() { wrap.classList.toggle('more-r', view.scrollLeft + view.clientWidth < view.scrollWidth - 2); wrap.classList.toggle('more-l', view.scrollLeft > 2); }

      function artSVG() {
        const { p, m, tb, gx, gy, sw } = geo, gw = cols * p, gh = rows * p, rnd = C.rng(artSeed), ink = '#2b2117';
        let s = `<defs><pattern id="${id}hb" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke="${ink}" stroke-opacity=".5"/></pattern></defs>`;
        /* title and compass */
        const ty = m + tb * 0.5, cr = Math.min(tb * 0.3, 17), ccx = sw - m - cr - 6, ccy = m + tb * 0.56;
        s += `<text class="mp-title" x="${gx + 2}" y="${f(ty)}" dy=".3em" font-size="${p >= 46 ? 24 : 20}">The Castle Grounds</text><path d="M${gx + 2} ${f(ty + 15)}h${p >= 46 ? 150 : 118}m5 0l3 -3l3 3l-3 3z" fill="none" stroke="${ink}" stroke-opacity=".6"/>`;
        s += `<g transform="translate(${f(ccx)} ${f(ccy)})"><circle r="${f(cr)}" fill="none" stroke="${ink}" stroke-width="1.1"/><circle r="${f(cr * 0.72)}" fill="none" stroke="${ink}" stroke-width=".6"/>`;
        [45, 135, 225, 315].forEach(a => { s += `<path transform="rotate(${a})" d="M0 ${f(-cr * 0.78)}L${f(cr * 0.14)} 0L${f(-cr * 0.14)} 0Z" fill="${ink}" fill-opacity=".35"/>`; });
        [0, 90, 180, 270].forEach(a => { const L = a ? cr * 1.05 : cr * 1.25; s += `<g transform="rotate(${a})"><path d="M0 ${f(-L)}L${f(cr * 0.2)} 0H0Z" fill="${ink}"/><path d="M0 ${f(-L)}L${f(-cr * 0.2)} 0H0Z" fill="#e6d9b9" stroke="${ink}" stroke-width=".7"/></g>`; });
        s += `</g><text class="mp-n" x="${f(ccx - cr - 12)}" y="${f(ccy - cr * 0.5)}" dy=".34em">N</text><path d="M${f(ccx - cr - 12)} ${f(ccy + 3)}v${f(cr * 0.7)}m-3 ${f(-cr * 0.7 + 4)}l3 -4l3 4" fill="none" stroke="${ink}" stroke-width="1.1"/>`;
        /* neatline with a hatched band */
        s += `<path fill-rule="evenodd" d="M${gx - 5} ${gy - 5}h${gw + 10}v${gh + 10}h${-gw - 10}ZM${gx - 1.5} ${gy - 1.5}v${gh + 3}h${gw + 3}v${-gh - 3}Z" fill="url(#${id}hb)"/>` +
          `<rect x="${gx - 5}" y="${gy - 5}" width="${gw + 10}" height="${gh + 10}" fill="none" stroke="${ink}" stroke-width="1.5"/><rect x="${gx - 1.5}" y="${gy - 1.5}" width="${gw + 3}" height="${gh + 3}" fill="none" stroke="${ink}" stroke-width=".8"/>`;
        /* faint ground detail */
        let tuft = '';
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!landAt(c, r) && rnd() < 0.3) { const x = gx + (c + 0.2 + rnd() * 0.6) * p, y = gy + (r + 0.3 + rnd() * 0.55) * p; tuft += `M${f(x - 3)} ${f(y)}l1.5 -4M${f(x)} ${f(y)}v-5M${f(x + 3)} ${f(y)}l-1.5 -4`; }
        s += `<path d="${tuft}" stroke="${ink}" stroke-opacity=".22" fill="none"/>`;
        /* the dashed plot grid, broken where a landmark stands */
        let grid = '';
        for (let c = 1; c < cols; c++) for (let r = 0; r < rows; r++) { const a = landAt(c - 1, r), b = landAt(c, r); if (!(a && a === b)) grid += `M${gx + c * p} ${gy + r * p}v${p}`; }
        for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) { const a = landAt(c, r - 1), b = landAt(c, r); if (!(a && a === b)) grid += `M${gx + c * p} ${gy + r * p}h${p}`; }
        s += `<path d="${grid}" stroke="#5a4a36" stroke-opacity=".5" stroke-dasharray="2.5 4" fill="none"/>`;
        /* landmarks */
        s += `<g fill="none" stroke="${ink}" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round"><style>.mp-ink .w{fill:#d6c59b}.mp-ink .r{fill:#8d1f37;fill-opacity:.3}.mp-ink .k{fill:#2b2117}.mp-ink .p{fill:#8fbfa6;fill-opacity:.45}.mp-ink .g{fill:#2d5c4b;fill-opacity:.3}</style>`;
        let labels = '';
        lands.forEach(L => {
          const x = gx + L.c * p, y = gy + L.r * p, w = L.w * p, h = L.h * p, small = p < 44;
          s += `<rect x="${x + 1.5}" y="${y + 1.5}" width="${w - 3}" height="${h - 3}" fill="${ink}" fill-opacity=".05" stroke="none"/>`;
          if (L.h === 2) { s += drawing(L.id, x + 4, y + 3, w - 8, h - 24); labels += `<text class="mp-lab" x="${x + w / 2}" y="${y + h - 6}" font-size="${small ? 15 : 17}">${L.label}</text>`; }
          else if (L.w === 2 && small) { s += drawing(L.id, x + 2, y + 3, p - 2, h - 6); labels += `<text class="mp-lab" x="${x + p * 1.5}" y="${y + h / 2}" dy=".32em">${L.label}</text>`; }
          else if (small) s += drawing(L.id, x + 3, y + 3, w - 6, h - 6);
          else { s += drawing(L.id, x + 4, y + 3, w - 8, h - 22); labels += `<text class="mp-lab" x="${x + w / 2}" y="${y + h - 5}" font-size="16">${L.label}</text>`; }
        });
        return s + '</g>' + labels;
      }

      function paint() {
        if (!geo) return;
        const { p, gx, gy } = geo, cx = c => gx + (c + 0.5) * p, cy = r => gy + (r + 0.5) * p, fs = U.clamp(p * 0.5, 17, 30);
        let s = `<defs><pattern id="${id}hs" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><path d="M0 0V5" stroke="#2b2117" stroke-opacity=".34"/></pattern>` +
          `<linearGradient id="${id}gd" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6dc92"/><stop offset=".5" stop-color="#c9983f"/><stop offset="1" stop-color="#8a6220"/></linearGradient>` +
          `<radialGradient id="${id}gw"><stop offset="0" stop-color="#ffd76a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient></defs>`;
        if (d === 0 && marks.length && phase === 'dig') { const ok = new Set(candidates().map(q => key(q[0], q[1]))); open.forEach(q => { if (!ok.has(key(q[0], q[1])) && !markAt(q[0], q[1]) && !spent(q[0], q[1])) s += `<rect class="mp-shade" x="${gx + q[0] * p + 1}" y="${gy + q[1] * p + 1}" width="${p - 2}" height="${p - 2}" fill="url(#${id}hs)"/><rect x="${gx + q[0] * p + 1}" y="${gy + q[1] * p + 1}" width="${p - 2}" height="${p - 2}" fill="#2b2117" fill-opacity=".07"/>`; }); }
        if (call) {
          const L = call.L, horiz = call.dir === 'north' || call.dir === 'south';
          const at = call.dir === 'north' ? gy + L.r * p : call.dir === 'south' ? gy + (L.r + L.h) * p : call.dir === 'west' ? gx + L.c * p : gx + (L.c + L.w) * p, sign = call.dir === 'north' || call.dir === 'west' ? -1 : 1;
          s += horiz ? `<path d="M${gx} ${at}h${cols * p}" stroke="#8d1f37" stroke-width="1.8" stroke-dasharray="7 5"/>` : `<path d="M${at} ${gy}v${rows * p}" stroke="#8d1f37" stroke-width="1.8" stroke-dasharray="7 5"/>`;
          for (let k = 1; k <= 3; k++) { const t = k / 4; s += horiz ? `<path d="M${f(gx + cols * p * t - 5)} ${at + sign * 3}l5 ${sign * 8}l5 ${-sign * 8}Z" fill="#8d1f37"/>` : `<path d="M${at + sign * 3} ${f(gy + rows * p * t - 5)}l${sign * 8} 5l${-sign * 8} 5Z" fill="#8d1f37"/>`; }
          s += `<rect x="${gx + L.c * p + 2}" y="${gy + L.r * p + 2}" width="${L.w * p - 4}" height="${L.h * p - 4}" rx="4" fill="none" stroke="#8d1f37" stroke-width="1.6"/>`;
        }
        found.forEach((x, i) => { s += chest(id, cx(x.at[0]), cy(x.at[1]), p / 46, 'gold', i === found.length - 1 && reveal === 'found' ? 'mp-pop' : ''); });
        lost.forEach((q, i) => { s += chest(id, cx(q[0]), cy(q[1]), p / 46, 'lost', i === lost.length - 1 && reveal === 'lost' ? 'mp-pop' : ''); });
        marks.forEach((mk, i) => {
          const x = cx(mk.c), y = cy(mk.r), a = p * 0.3, fresh = i === marks.length - 1 ? ' class="mp-x"' : '';
          s += `<g class="mp-mark" data-c="${mk.c}" data-r="${mk.r}" data-d="${mk.d}"><path${fresh} d="M${f(x - a)} ${f(y - a)}L${f(x + a)} ${f(y + a)}M${f(x + a)} ${f(y - a)}L${f(x - a)} ${f(y + a)}" stroke="#2b2117" stroke-opacity=".5" stroke-width="2.2" stroke-linecap="round" fill="none"/><text class="mp-dist" x="${f(x)}" y="${f(y)}" dy=".35em" font-size="${f(fs)}">${mk.d}</text></g>`;
        });
        if (cursor && phase !== 'over') { const x = gx + cursor[0] * p, y = gy + cursor[1] * p, k = p * 0.28; s += `<g class="mp-cursor" data-c="${cursor[0]}" data-r="${cursor[1]}"><rect x="${x + 2}" y="${y + 2}" width="${p - 4}" height="${p - 4}" fill="#fff6d2" fill-opacity=".28" stroke="#8d1f37" stroke-width="1" stroke-dasharray="2 3"/><path d="M${x + 1.5} ${y + k}V${y + 1.5}H${x + k}M${x + p - k} ${y + 1.5}H${x + p - 1.5}V${y + k}M${x + p - 1.5} ${y + p - k}V${y + p - 1.5}H${x + p - k}M${x + k} ${y + p - 1.5}H${x + 1.5}V${y + p - k}" fill="none" stroke="#5a1123" stroke-width="2.6" stroke-linecap="square"/></g>`; }
        dyn.innerHTML = s;
        [...hits.children].forEach(el => el.classList.toggle('no', !!(landAt(+el.dataset.c, +el.dataset.r) || spent(+el.dataset.c, +el.dataset.r))));
        live.classList.toggle('locked', phase !== 'dig');
      }
      function paintStatus() {
        q('.mp-cache-t').textContent = N > 1 ? 'Cache ' + Math.min(ci + 1, N) + ' of ' + N : 'The cache';
        q('.mp-cache-i').innerHTML = U.range(N).map(i => { const hit = found.some(x => x.i === i), miss = lost.some(x => x.i === i); return mini(hit ? 'found' : miss ? 'lost' : i === ci && !over ? 'now' : 'wait'); }).join('');
        q('.mp-digs-t').textContent = digsLeft + (digsLeft === 1 ? ' dig left' : ' digs left');
        q('.mp-digs-i').innerHTML = U.range(D).map(i => spade(i < digsLeft)).join('');
        if (mates.length) { callEl.classList.toggle('on', !!call); callEl.innerHTML = call ? '<i>' + U.esc(sharp.m.initials) + '</i><span><b>' + U.esc(sharp.m.name) + ' calls:</b> ' + U.esc(call.text) + '</span>' : '<span>No word from the others yet.</span>'; }
      }

      /* ---------- score and teammates ---------- */
      const humanPart = () => U.clamp((found.length + 0.1 * U.sum(found.map(x => D - x.used))) / N, 0, 1);
      const score = () => { const h = humanPart(); return mates.length ? 0.5 * h + 0.5 * U.sum(mates.map(x => x.found)) / mates.length / N : h; };
      function syncTeam() {
        mates.forEach(x => { const n = U.clamp(Math.floor(x.pace(teamT) * N + x.jitter), 0, N); if (n !== x.found || !x.shown) { x.found = n; x.shown = true; team.set(x.m.id, n / N, n + '/' + N); team.flag(x.m.id, 'done', n >= N); } });
        hud.setScore(kit.money(kit.roundFund(score() * ctx.maxFund)));
      }
      const progress = () => (found.length + lost.length + (phase === 'dig' ? (D - digsLeft) / D * 0.9 : 0)) / N;

      /* ---------- play ---------- */
      function beginCache() {
        marks = []; digsLeft = D; call = null; reveal = null; phase = 'dig';
        const cl = calls[ci];
        if (cl) wait(flow, cl.delay, () => { if (phase !== 'dig') return; call = cl; sfx('quill'); hud.note(sharp.m.name + ' calls: ' + cl.text); paintStatus(); paint(); });
        hud.note(ci ? 'Cache ' + (ci + 1) + ' of ' + N + '. The old marks are wiped away.' : 'Choose a plot and dig.');
        if (ci) sfx('page');
        paintStatus(); paint();
      }
      /* The one action: dig the plot at (c, r). Pointer, keys and the debug hooks all come through here. */
      function dig(c, r) {
        if (over || phase !== 'dig' || (ctx.paused && ctx.paused())) return false;
        if (!(c >= 0 && c < cols && r >= 0 && r < rows)) return false;
        cursor = [c, r];
        const L = landAt(c, r), old = markAt(c, r);
        if (L) { hud.note(U.cap(L.name) + ' stands there. Dig somewhere else.'); paint(); return false; }
        if (spent(c, r)) { hud.note('That ground has already given up its secret.'); paint(); return false; }
        if (old) { hud.note('Already dug: it read ' + old.d + '.'); paint(); return false; }
        digsLeft--;
        const cache = caches[ci], dd = dist([c, r], cache);
        if (dd === 0) {
          found.push({ i: ci, at: [c, r], used: D - digsLeft }); reveal = 'found'; phase = 'between'; sfx('coin');
          hud.note('Gold! The cache is found with ' + digsLeft + (digsLeft === 1 ? ' dig' : ' digs') + ' to spare.');
        } else {
          marks.push({ c, r, d: dd }); sfx('thud');
          if (digsLeft <= 0) { lost.push(Object.assign(cache.slice(), { i: ci })); reveal = 'lost'; phase = 'between'; sfx('door'); hud.note('Out of digs. The cache lay where the crossed chest is drawn.'); }
          else hud.note(dd + ' ' + unit + (dd === 1 ? '' : 's') + ' away. ' + digsLeft + (digsLeft === 1 ? ' dig left.' : ' digs left.'));
        }
        teamT = Math.max(teamT, progress()); syncTeam(); paintStatus(); paint();
        if (phase === 'between') {
          pendingNext = () => { pendingNext = null; ci++; if (ci >= N) end('done'); else beginCache(); };
          wait(flow, reveal === 'found' ? 1.5 : 2.2, () => { if (pendingNext) pendingNext(); });
        }
        return true;
      }
      function skip() { cancel(flow); if (pendingNext) pendingNext(); }
      function moveCursor(dc, dr) {
        if (over) return;
        cursor = [U.clamp(cursor[0] + dc, 0, cols - 1), U.clamp(cursor[1] + dr, 0, rows - 1)];
        const L = landAt(cursor[0], cursor[1]), mk = markAt(cursor[0], cursor[1]);
        sr.textContent = 'Column ' + (cursor[0] + 1) + ', row ' + (cursor[1] + 1) + ': ' + (L ? L.name + ', cannot be dug' : mk ? 'dug, ' + mk.d + ' away' : spent(cursor[0], cursor[1]) ? 'an old cache' : 'not yet dug');
        paint();
        if (geo) { const x = geo.gx + cursor[0] * geo.p, y = geo.gy + cursor[1] * geo.p; if (x < view.scrollLeft) view.scrollLeft = x - 8; else if (x + geo.p > view.scrollLeft + view.clientWidth) view.scrollLeft = x + geo.p - view.clientWidth + 8; if (y < view.scrollTop) view.scrollTop = y - 8; else if (y + geo.p > view.scrollTop + view.clientHeight) view.scrollTop = y + geo.p - view.clientHeight + 8; }
      }

      /* ---------- the end ---------- */
      function end(reason) {
        if (over) return;
        over = true; phase = 'over'; why = reason; pendingNext = null;
        clock.stop(); cancel(flow); paintStatus(); paint();
        const from = teamT, span = rm ? 0.3 : 0.8;
        closing = kit.timer(ctx, span, { onTick(left) { teamT = U.lerp(from, 1, 1 - left / span); syncTeam(); }, onEnd() { closing = null; teamT = 1; syncTeam(); mates.forEach(x => team.flag(x.m.id, 'out', x.found < 1)); conclude(); } });
      }
      async function conclude() {
        const n = found.length, h = humanPart(), success = n >= need, sc = score(), fund = kit.money(kit.roundFund(sc * ctx.maxFund));
        const got = 'found ' + n + ' of ' + N + (N === 1 ? ' cache' : ' caches');
        const title = why === 'time' && !success ? 'Time is up' : n === N ? (N === 1 ? 'The cache is unearthed' : 'Every cache unearthed') : success ? 'Two caches unearthed' : 'The ground keeps its gold';
        await kit.endPlate(ctx, hud, title, 'You ' + got + (why === 'time' ? ' before time ran out. ' : '. ') + fund + ' for the fund.', success);
        if (dead) return;
        ctx.finish(kit.result(ctx, {
          success, score: sc, shield: null,
          contributions: ctx.team.map(m => { if (m.isHuman || m.id === ctx.human) return { id: m.id, value: h, note: got }; const x = mates.find(y => y.m.id === m.id), k = x ? x.found : 0; return { id: m.id, value: k / N, note: 'found ' + k + ' of ' + N + (N === 1 ? ' cache' : ' caches') }; }),
          summary: why === 'time' ? 'Time ran out on the grounds with ' + n + ' of ' + N + (N === 1 ? ' cache' : ' caches') + ' found.' : n === N ? (N === 1 ? 'The cache was dug up from the castle grounds.' : 'All ' + N + ' caches were dug up from the castle grounds.') : 'The diggers ' + got + ' in the castle grounds.',
          detail: { caches: N, found: n, lost: lost.length, digsPerCache: D, unusedDigs: U.sum(found.map(x => D - x.used)), reason: why, metric, grid: [cols, rows], difficulty: d, stage: !!ctx.stage, mates: mates.map(x => ({ id: x.m.id, found: x.found })) }
        }));
      }

      /* ---------- input ---------- */
      const plotOf = e => { if (!geo) return null; const b = live.getBoundingClientRect(), c = Math.floor((e.clientX - b.left - geo.gx) / geo.p), r = Math.floor((e.clientY - b.top - geo.gy) / geo.p); return c >= 0 && c < cols && r >= 0 && r < rows ? [c, r] : null; };
      const onClick = e => { const pl = plotOf(e); if (pl) dig(pl[0], pl[1]); };
      const onMove = e => { if (e.pointerType !== 'mouse' || over) return; const pl = plotOf(e); if (pl && (pl[0] !== cursor[0] || pl[1] !== cursor[1])) { cursor = pl; const cur = live.querySelector('.mp-cursor'); if (cur && geo) cur.setAttribute('transform', `translate(${(pl[0] - +cur.dataset.c) * geo.p} ${(pl[1] - +cur.dataset.r) * geo.p})`); } };
      live.addEventListener('click', onClick); live.addEventListener('pointermove', onMove); view.addEventListener('scroll', edges);
      const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      const offKeys = kit.keys((k, e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || (ctx.paused && ctx.paused())) return;
        if (ARROWS[k]) { e.preventDefault(); moveCursor(ARROWS[k][0], ARROWS[k][1]); }
        else if ((k === 'Enter' || k === ' ') && !e.repeat && !(e.target && /^(BUTTON|A)$/.test(e.target.tagName))) { e.preventDefault(); dig(cursor[0], cursor[1]); }
      });
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(layout) : null;
      if (ro) ro.observe(hud.stage);

      hud.setTime(total, total); layout(); beginCache(); syncTeam();
      const clock = kit.timer(ctx, total, {
        onTick(left) { hud.setTime(left, total); const t = Math.max(teamT, 1 - left / total); if (t !== teamT) { teamT = t; syncTeam(); } },
        onEnd() { end('time'); }
      });

      const tick = () => new Promise(r => setTimeout(r, 0));
      return {
        destroy() {
          dead = true; over = true; clock.stop(); if (closing) closing.stop(); cancel(flow); cancel(fx); offKeys(); if (ro) ro.disconnect();
          live.removeEventListener('click', onClick); live.removeEventListener('pointermove', onMove); view.removeEventListener('scroll', edges);
          if (hud.wrap.parentNode) hud.wrap.parentNode.removeChild(hud.wrap);
        },
        debug: {
          async win() { while (!over) { if (phase !== 'dig') skip(); else dig(caches[ci][0], caches[ci][1]); await tick(); } },
          async lose() { while (!over) { if (phase !== 'dig') skip(); else { const cache = caches[ci], p = open.find(o => !(o[0] === cache[0] && o[1] === cache[1]) && !markAt(o[0], o[1]) && !spent(o[0], o[1])); dig(p[0], p[1]); } await tick(); } },
          state: () => ({ cache: over || ci >= N ? null : caches[ci].slice(), digsLeft, found: found.length, metric, lost: lost.length, cacheIndex: ci, caches: N, digsPerCache: D, cols, rows, phase, over, cursor: cursor.slice(), plot: geo ? geo.p : 0,
            landmarks: lands.map(L => ({ id: L.id, name: L.name, c: L.c, r: L.r, w: L.w, h: L.h })), marks: marks.map(m => ({ c: m.c, r: m.r, d: m.d })), candidates: candidates().map(p => p.slice()),
            bearing: call ? { by: sharp.m.name, dir: call.dir, landmark: call.L.id, text: call.text } : null, willCall: calls.map(c => !!c), mates: mates.map(x => ({ id: x.m.id, found: x.found })) }),
          dig, skip
        }
      };
    }
  };
  C.missions.register(def);
})(typeof window !== 'undefined' ? window : globalThis);
