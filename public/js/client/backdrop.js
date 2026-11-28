/* House of Traitors: the living plates and the heraldry.
   A scene is a photographic plate (public/art/plate-*.jpg) brought to life with restraint: a slow push-in, mist that
   drifts, window and candle light that breathes at hand-placed points, optional rain, grain, and a colour grade for the hour.
     backdrop.mount(el, { plate })   put the backdrop behind everything in el
     backdrop.plate(name)            cross-fade to another plate: exterior, hall, library, tableroom, cloister, header
     backdrop.preload(names)         fetch plates ahead of the scene that needs them
     backdrop.mood(name, veil)       'night' | 'dawn' | 'ember'; veil 0 (show the scene) to 1 (dark behind dense content)
     backdrop.scene(name)            lets the stylesheet shape the veil for a layout ('lobby', 'home')
     backdrop.rain(on)               light rain
   crest.svg() draws the arms of the house (three stars on black) in antique brass; crest.wax() the oxblood seal;
   crest.divider() a hairline rule; crest.lockup() the title. The styles live in css/scene.css. */
(function (root) {
  'use strict';
  const C = root.CASTLE;
  const B = C.backdrop = {}, K = C.crest = {};
  const doc = typeof document !== 'undefined' ? document : null;
  const BASE = (doc && doc.currentScript && doc.currentScript.src || '').replace(/js\/client\/backdrop\.js.*$/, '');
  const house = () => (root.CASTLE_CONFIG && root.CASTLE_CONFIG.house) || 'Moran';
  K.house = house;
  K.title = () => (root.CASTLE_CONFIG && root.CASTLE_CONFIG.title) || 'The Castle';

  const star = (cx, cy, R, r) => { r = r || R * 0.42; let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; p += (cx + q * Math.cos(a)).toFixed(1) + ',' + (cy + q * Math.sin(a)).toFixed(1) + ' '; } return p.trim(); };
  let uid = 0;

  /* ---------- the arms: sable, three mullets or. Drawn from the blazon, in antique brass on obsidian. ---------- */
  const SHIELD = 'M9 7H111V62C111 101 85 125 60 139C35 125 9 101 9 62Z';
  function shield(id) {
    return '<path d="' + SHIELD + '" fill="url(#' + id + 'f)" stroke="url(#' + id + 'g)" stroke-width="4.4" stroke-linejoin="round"/>' +
      '<path d="M16.5 14.5H103.5V62C103.5 96 82 117 60 130C38 117 16.5 96 16.5 62Z" fill="none" stroke="#B49B65" stroke-opacity=".42" stroke-width=".9"/>' +
      '<path d="M16.5 14.5H103.5V38C80 29 40 29 16.5 38Z" fill="#fff" fill-opacity=".045"/>' +
      [[38, 47], [82, 47], [60, 92]].map(p => '<polygon points="' + star(p[0], p[1], 16) + '" fill="url(#' + id + 's)" stroke="#4f4329" stroke-width=".8" stroke-linejoin="round"/>').join('');
  }
  const defs = id => '<defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EADBAF"/><stop offset=".3" stop-color="#B49B65"/><stop offset=".55" stop-color="#7C6A42"/><stop offset=".78" stop-color="#D8C491"/><stop offset="1" stop-color="#6B5A36"/></linearGradient>' +
    '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#252928"/><stop offset="1" stop-color="#0b0c0c"/></linearGradient>' +
    '<radialGradient id="' + id + 's" cx="42%" cy="34%" r="76%"><stop offset="0" stop-color="#F1E4BC"/><stop offset=".5" stop-color="#C4AC74"/><stop offset="1" stop-color="#8A7444"/></radialGradient></defs>';
  /* One laurel sprig, drawn up the left side of the shield. The right side is its mirror image. */
  function sprig(id) {
    const P = [[88, 164], [46, 162], [9, 128], [16, 60]];
    const at = t => { const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t; return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1]]; };
    let leaves = '';
    for (let i = 0; i < 9; i++) {
      const t = 0.16 + i * 0.103, p = at(t), q = at(t + 0.01), ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI, L = 15.5 - i * 0.62, W = L * 0.27;
      const leaf = 'M0 0C' + (L * 0.3).toFixed(1) + ' ' + (-W).toFixed(1) + ' ' + (L * 0.75).toFixed(1) + ' ' + (-W * 0.85).toFixed(1) + ' ' + L.toFixed(1) + ' 0C' + (L * 0.75).toFixed(1) + ' ' + (W * 0.85).toFixed(1) + ' ' + (L * 0.3).toFixed(1) + ' ' + W.toFixed(1) + ' 0 0Z';
      [-34, 30].forEach((turn, k) => { if (i === 8 && k) return; leaves += '<path d="' + leaf + '" transform="translate(' + p[0].toFixed(1) + ' ' + p[1].toFixed(1) + ') rotate(' + (ang + turn).toFixed(1) + ')"/>'; });
    }
    const tip = at(1.0), near = at(0.985), ta = Math.atan2(tip[1] - near[1], tip[0] - near[0]) * 180 / Math.PI;
    leaves += '<path d="M0 0C3 -2.6 8 -2.4 11 0C8 2.4 3 2.6 0 0Z" transform="translate(' + tip[0].toFixed(1) + ' ' + tip[1].toFixed(1) + ') rotate(' + ta.toFixed(1) + ')"/>';
    return '<path d="M' + P[0] + 'C' + P[1] + ' ' + P[2] + ' ' + P[3] + '" fill="none" stroke="url(#' + id + 'g)" stroke-width="1.5" stroke-linecap="round"/><g fill="url(#' + id + 's)" stroke="#4f4329" stroke-width=".45" stroke-linejoin="round">' + leaves + '</g>';
  }
  /* crest.svg() is the shield alone, for small marks. crest.svg({ scroll: true }) adds laurel and the name of the house, for title pages. */
  K.svg = function (opts) {
    opts = opts || {}; const id = 'cr' + (++uid), full = !!(opts.scroll || opts.laurel), label = 'role="img" aria-label="The arms of ' + C.util.esc(house()) + ': three gold stars on black"';
    if (!full) return '<svg class="crest" viewBox="0 0 120 146" ' + label + '>' + defs(id) + shield(id) + '</svg>';
    const s = sprig(id), named = opts.scroll !== false && opts.name !== false;
    return '<svg class="crest laurelled" viewBox="0 0 184 ' + (named ? 196 : 174) + '" ' + label + '>' + defs(id) +
      s + '<g transform="translate(184 0) scale(-1 1)">' + s + '</g>' +
      '<path d="M92 158.5L96.4 164L92 169.5L87.6 164Z" fill="url(#' + id + 's)" stroke="#4f4329" stroke-width=".5"/>' +
      '<g transform="translate(32 6)">' + shield(id) + '</g>' +
      (named ? '<text x="95" y="190" text-anchor="middle" font-family="Jost,\'Helvetica Neue\',Arial,sans-serif" font-weight="500" font-size="11.5" letter-spacing="6" fill="#C9B27C">' + C.util.esc(house().toUpperCase()) + '</text>' : '') + '</svg>';
  };
  /* The title as a lockup: the last word large, the words before it small above. */
  K.lockup = function () {
    const esc = C.util.esc, words = K.title().trim().split(/\s+/), main = words.pop(), pre = words.join(' ');
    return '<div class="lockup" role="heading" aria-level="1" aria-label="' + esc(K.title()) + '">' + (pre ? '<span class="lockup-pre">' + esc(pre) + '</span>' : '') + '<span class="lockup-main">' + esc(main) + '</span></div>';
  };
  /* An oxblood wax seal pressed with the three stars. The same seal is used for every player and every letter. */
  K.wax = function () {
    const id = 'wx' + (++uid);
    return '<svg class="waxseal" viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="' + id + '" cx="34%" cy="28%" r="86%"><stop offset="0" stop-color="#6a2e3a"/><stop offset=".5" stop-color="#4a232b"/><stop offset="1" stop-color="#1d0b0e"/></radialGradient></defs>' +
      '<path d="M50 4C63 2 71 9 80 14C91 20 95 31 96 43C98 55 95 66 88 76C81 86 72 94 59 96C46 99 34 96 24 89C13 82 5 72 4 59C2 46 5 33 13 23C22 12 36 6 50 4Z" fill="url(#' + id + ')"/>' +
      '<circle cx="50" cy="50" r="33" fill="none" stroke="#241014" stroke-opacity=".6" stroke-width="2.4"/><circle cx="50" cy="49" r="33" fill="none" stroke="#d9a3ad" stroke-opacity=".22" stroke-width="1"/>' +
      [[38, 42], [62, 42], [50, 62]].map(p => '<polygon points="' + star(p[0] + 0.5, p[1] + 1.3, 9.4) + '" fill="#1c0b0e" fill-opacity=".8"/><polygon points="' + star(p[0], p[1], 9) + '" fill="#5d2a34" stroke="#9a5f6a" stroke-opacity=".55" stroke-width=".6" stroke-linejoin="round"/>').join('') +
      '<path d="M22 30C28 18 40 12 52 11" fill="none" stroke="#e7bcc4" stroke-opacity=".2" stroke-width="3" stroke-linecap="round"/></svg>';
  };
  /* A hairline rule with one small lozenge at its centre. */
  K.divider = function () {
    const id = 'dv' + (++uid);
    return '<svg class="knot-rule" viewBox="0 0 400 12" aria-hidden="true"><defs><linearGradient id="' + id + '"><stop offset="0" stop-color="currentColor" stop-opacity="0"/><stop offset=".3" stop-color="currentColor" stop-opacity=".85"/><stop offset=".7" stop-color="currentColor" stop-opacity=".85"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>' +
      '<path d="M6 6H186M214 6H394" fill="none" stroke="url(#' + id + ')" stroke-width="1"/><path d="M200 1.4L204.8 6L200 10.6L195.2 6Z" fill="currentColor"/></svg>';
  };

  /* ---------- the plates ----------
     pos works like a CSS background position: the point at that fraction of the picture stays at that fraction of the screen.
     glows are [x%, y%, size%, kind]: w a lit window, f a flame, h a hearth. soft blurs a plate whose source is too small to show sharp. */
  const PLATES = {
    exterior: { file: 'plate-exterior.jpg', w: 2048, h: 937, pos: [0.14, 0.62], mist: true,
      glows: [[11.5, 25.7, 6, 'w'], [11.5, 39.9, 6, 'w'], [16.4, 38.5, 6, 'w'], [23.7, 24.3, 6, 'w'], [23.7, 39.3, 7, 'w'], [29.9, 30, 5, 'w'], [36.4, 30.9, 5, 'w'], [36.4, 43.7, 6, 'w'], [43.9, 38.3, 5, 'w'], [43.9, 48.6, 5, 'w'], [16.4, 57.7, 7, 'w'], [23.7, 57.7, 7, 'w'], [29.9, 59.9, 6, 'w'], [36.8, 62.3, 7, 'w'],
        [19.2, 66.1, 8, 'f'], [57, 65.6, 8, 'f'], [29.4, 69, 3.4, 'f'], [34.8, 69.1, 3.4, 'f'], [42.8, 66.7, 3, 'f'], [47.9, 64.3, 3, 'f']] },
    hall: { file: 'plate-hall.jpg', w: 1600, h: 594, pos: [0.42, 0.6], soft: 1.1,
      glows: [[23.3, 74, 22, 'h'], [54.1, 48.8, 9, 'f'], [60.9, 62.3, 5, 'f'], [69.7, 59.8, 6, 'f'], [44.9, 39.6, 6, 'f'], [75.3, 31.1, 6, 'f'], [9.2, 56.4, 6, 'f'], [14.7, 6.8, 9, 'f'], [89, 59.8, 5, 'f']] },
    library: { file: 'plate-library.jpg', w: 1600, h: 569, pos: [0.94, 0.55], soft: 1.1,
      glows: [[89.1, 70.3, 24, 'h'], [24.1, 14.9, 14, 'w'], [66.9, 24.6, 7, 'f'], [75.9, 3.5, 6, 'f']] },
    tableroom: { file: 'plate-tableroom.jpg', w: 1600, h: 665, pos: [0.5, 0.6], soft: 1.2,
      glows: [[51.6, 51, 12, 'f'], [38.8, 45.1, 7, 'f'], [65, 45.1, 7, 'f'], [40.5, 30, 5, 'f'], [61.6, 30, 5, 'f'], [16.9, 33.8, 6, 'f'], [85.6, 33.8, 6, 'f'], [20.9, 76, 4, 'f'], [24.5, 78.2, 4, 'f'], [79, 78.2, 4, 'f'], [82.5, 74.4, 4, 'f']] },
    cloister: { file: 'plate-cloister.jpg', w: 1440, h: 913, pos: [0.35, 0.5], soft: 1.8, over: 1.08, glows: [] },
    header: { file: 'phone-header.jpg', w: 1214, h: 934, pos: [0.5, 0.4], mist: true,
      glows: [[3.5, 67.5, 9, 'f'], [67.7, 67.7, 9, 'f'], [60, 39.6, 7, 'w'], [72, 39, 7, 'w'], [80.5, 40, 6, 'w'], [49.4, 30.5, 6, 'w'], [38.5, 31.8, 6, 'w'], [26, 38.3, 6, 'w'], [38.5, 43.9, 6, 'w'], [26, 49, 6, 'w'], [49.3, 60, 7, 'w'], [60, 58.4, 7, 'w'], [72, 58.4, 7, 'w'], [38.3, 62, 7, 'w']] }
  };
  B.PLATES = Object.keys(PLATES);
  B.art = name => BASE + 'art/' + name;

  const loads = {};
  function load(name) {
    const p = PLATES[name]; if (!p || !doc) return Promise.resolve(false);
    if (!loads[name]) loads[name] = new Promise(res => { const img = new Image(); img.decoding = 'async'; img.onload = () => res(true); img.onerror = () => res(false); img.src = B.art(p.file); });
    return loads[name];
  }
  B.preload = names => Promise.all([].concat(names || B.PLATES).map(load));

  let frames = [], active = -1, quiet = false, narrow = false;
  function dress(frame, name) {
    const p = PLATES[name]; frame._plate = p;
    frame.style.backgroundImage = 'url("' + B.art(p.file) + '")';
    frame.innerHTML = p.glows.map((g, i) => '<i class="bd-glow k-' + (g[3] === 'h' ? 'fire' : g[3] === 'f' ? 'flame' : 'window') + '" style="left:' + g[0] + '%;top:' + g[1] + '%;--z:' + g[2] + ';--d:-' + ((i * 1.37) % 6).toFixed(2) + 's"></i>').join('');
  }
  function layout() {
    const el = B.el; if (!el) return;
    const W = el.clientWidth, H = el.clientHeight; if (!W || !H) return;
    frames.forEach(f => {
      const p = f._plate; if (!p) return;
      const ar = p.w / p.h, w = Math.max(W, H * ar) * (p.over || 1.06), h = w / ar;
      f.style.width = w.toFixed(1) + 'px'; f.style.height = h.toFixed(1) + 'px';
      f.style.left = ((W - w) * p.pos[0]).toFixed(1) + 'px'; f.style.top = ((H - h) * p.pos[1]).toFixed(1) + 'px';
      f.style.transformOrigin = (p.pos[0] * 100) + '% ' + (p.pos[1] * 100) + '%';
      f.style.setProperty('--soft', ((p.soft || 0) * Math.max(0.5, w / 1700)).toFixed(2) + 'px');
    });
  }
  /* Cross-fade to a plate. Resolves true once it is showing, false if the picture could not be loaded. */
  B.plate = function (name) {
    if (!B.el || !PLATES[name]) return Promise.resolve(false);
    /* a phone shows the backdrop as a short band at the top of the screen; there the exterior is the night crop made for it */
    if (name === 'exterior' && (narrow || (B.el.clientWidth || 1000) < 640)) name = 'header';
    if (B.current === name) return Promise.resolve(true);
    B.current = name;
    return load(name).then(ok => {
      if (!ok) { if (B.current === name) B.current = null; return false; }
      if (B.current !== name || !B.el) return false;
      const next = frames[active === 0 ? 1 : 0];
      dress(next, name); layout();
      B.el.dataset.plate = name; B.el.classList.toggle('misty', !!PLATES[name].mist);
      void next.offsetWidth; next.classList.add('on');
      if (active >= 0) frames[active].classList.remove('on');
      active = active === 0 ? 1 : 0;
      return true;
    });
  };
  B.mount = function (el, opts) {
    opts = opts || {};
    if (doc && !doc.querySelector('link[href*="scene.css"]')) { const l = doc.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'css/scene.css'; doc.head.appendChild(l); }
    const d = doc.createElement('div'); d.className = 'backdrop plates'; d.dataset.mood = 'night';
    d.innerHTML = '<div class="bd-stage"><div class="bd-frame a"></div><div class="bd-frame b"></div></div><div class="bd-cast"></div>' +
      '<div class="bd-mist m1"><i></i></div><div class="bd-mist m2"><i></i></div><div class="bd-rain"><i></i><i></i></div><div class="bd-tint"></div>' +
      '<div class="bd-embers">' + Array.from({ length: 14 }, (_, i) => '<i style="left:' + (30 + (i * 37) % 26) + '%;animation-delay:' + (i * 0.9).toFixed(1) + 's;animation-duration:' + (7 + (i % 5)) + 's"></i>').join('') + '</div>' +
      '<div class="bd-veil"></div><div class="bd-grain"></div><div class="bd-vignette"></div>';
    el.insertBefore(d, el.firstChild); B.el = d; B.current = null; active = -1;
    frames = Array.from(d.querySelectorAll('.bd-frame'));
    quiet = !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches);
    narrow = opts.align === 'xMin';
    if (opts.rain) d.dataset.rain = '1';
    B.plate(opts.plate && PLATES[opts.plate] ? opts.plate : 'exterior');
    if (root.ResizeObserver) new ResizeObserver(layout).observe(d); else root.addEventListener('resize', layout);
    if (opts.parallax !== false && !quiet && root.matchMedia && root.matchMedia('(pointer: fine)').matches) drift(d);
    return d;
  };
  /* The picture leans a few pixels towards the pointer, the mist a little more. */
  function drift(d) {
    let tx = 0, ty = 0, x = 0, y = 0, raf = 0;
    const step = () => { raf = 0; if (d !== B.el || d.classList.contains('still')) return; x += (tx - x) * 0.06; y += (ty - y) * 0.06; d.style.setProperty('--px', x.toFixed(4)); d.style.setProperty('--py', y.toFixed(4)); if (Math.abs(tx - x) + Math.abs(ty - y) > 0.002) raf = root.requestAnimationFrame(step); };
    root.addEventListener('pointermove', e => { if (e.pointerType && e.pointerType !== 'mouse') return; tx = (e.clientX / root.innerWidth) * 2 - 1; ty = (e.clientY / root.innerHeight) * 2 - 1; if (!raf) raf = root.requestAnimationFrame(step); }, { passive: true });
  }
  /* mood: 'night' | 'dawn' | 'ember'. veil: 0 (show the scene) to 1 (dark behind dense content). */
  B.mood = function (name, veil) { if (!B.el) return; if (name) B.el.dataset.mood = name; if (veil != null) B.el.style.setProperty('--veil', veil); };
  B.scene = function (name) { if (B.el) B.el.dataset.scene = name || ''; };
  B.rain = function (on) { if (B.el) B.el.dataset.rain = on ? '1' : '0'; };
})(typeof window !== 'undefined' ? window : globalThis);
