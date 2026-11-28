/* The Castle: mission "The Bells".
   Five bells play a pattern and the player rings it back in order. Contract: js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;

  const FREQ = [293.66, 349.23, 392, 440, 523.25];   /* bell I (largest, lowest) to bell V */
  const NUMERAL = ['I', 'II', 'III', 'IV', 'V'];
  const SIZE = [1, 0.94, 0.88, 0.82, 0.76];
  const ROUNDS = [6, 7, 8], STAGE_ROUNDS = 4, BEAT = [0.75, 0.6, 0.48], ROPES = 3;
  let serial = 0;
  const f = v => Math.round(v * 10) / 10;

  const GRAIN = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' seed='4'/%3E%3CfeColorMatrix values='0 0 0 0 .36 0 0 0 0 .25 0 0 0 0 .1 0 0 0 .55 -.15'/%3E%3C/filter%3E%3Crect width='200' height='200' filter='url(%23n)'/%3E%3C/svg%3E\")";

  const CSS = `
.m-bells .bl-root{position:absolute;inset:2px;display:flex;flex-direction:column;align-items:center;gap:8px}
.m-bells .bl-scene{position:relative;flex:1 1 auto;min-height:0;width:100%;max-width:var(--bl-w,1060px);overflow:hidden;background:#06070d;border:1px solid #000;box-shadow:0 0 0 1px var(--gold-lo),0 10px 28px #000b}
.m-bells .bl-scene>svg,.m-bells .bl-clouds{position:absolute;left:0;top:0;width:100%;height:100%;display:block;pointer-events:none}
.m-bells .bl-fg{will-change:transform}
.m-bells .bl-clouds{overflow:hidden}
.m-bells .bl-clouds i{position:absolute;border-radius:50%;background:radial-gradient(closest-side,rgba(160,170,204,.5),rgba(160,170,204,.2) 55%,transparent);animation:bl-drift 60s ease-in-out infinite alternate}
.m-bells.bl-rm .bl-clouds i{animation:none}
@keyframes bl-drift{from{transform:translateX(-22px)}to{transform:translateX(30px)}}
.m-bells .bl-lintel{position:absolute;left:0;right:0;top:0;height:40px;z-index:3;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:10px;padding:0 14px;background:linear-gradient(#2e2934,#1d1a22 55%,#141218);border-bottom:1px solid var(--gold-lo);box-shadow:inset 0 1px 0 #ffffff14,inset 0 -4px 0 -3px #c9a45c55,0 3px 10px #000c;font:600 16px/1 var(--display);letter-spacing:.1em;text-transform:uppercase;font-variant-numeric:lining-nums;color:var(--ash);white-space:nowrap}
.m-bells .bl-round b{color:var(--gold-hi);font-weight:600}
.m-bells .bl-status{font-size:19px;letter-spacing:.18em;color:var(--bone)}
.m-bells .bl-status.go{color:var(--gold-hi)}
.m-bells .bl-status.bad{color:var(--blood)}
.m-bells .bl-ropes{justify-self:end;display:flex;align-items:center;gap:5px}
.m-bells .bl-ropes-label{margin-right:4px}
.m-bells .bl-coil{display:block}
.m-bells .bl-bell{position:absolute;z-index:2;padding:0;margin:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.m-bells .bl-bell:focus-visible{outline:2px solid var(--gold-hi);outline-offset:-4px}
.m-bells .bl-scene.locked .bl-bell{cursor:default}
.m-bells .bl-num{font-family:var(--display);font-weight:700;text-anchor:middle}
.m-bells .bl-key{font-family:var(--display);font-weight:600;text-anchor:middle;fill:#806a3c}
.m-bells .bl-glow,.m-bells .bl-shine{opacity:0;transition:opacity .24s ease-out}
.m-bells .bl-b.lit .bl-glow{opacity:1;transition-duration:.04s}
.m-bells .bl-b.lit .bl-shine{opacity:.92;transition-duration:.04s}
.m-bells .bl-b.lit .bl-edge{stroke:#fff3c9}
.m-bells .bl-desk{flex:none;width:100%;max-width:var(--bl-w,1060px);display:flex;align-items:stretch;gap:10px}
.m-bells .bl-strip{flex:1;display:flex;align-items:center;gap:12px;min-height:50px;padding:4px 14px;color:var(--ink);background:${GRAIN},radial-gradient(130% 220% at 8% 0%,#f3e8ca,#e2d2aa 55%,#cdb98a);border:1px solid #8b744a;border-radius:2px;box-shadow:inset 0 0 16px #7a5a2a55,0 2px 8px #000a}
.m-bells .bl-slots{flex:1;display:flex;justify-content:center;align-items:center;height:40px}
.m-bells .bl-slot{position:relative;flex:none;width:var(--cell,40px);height:100%;display:grid;place-items:center}
.m-bells .bl-slot i{width:11px;height:11px;border:1.5px solid var(--ink-soft);opacity:.55;transform:rotate(45deg);transition:transform .12s,background .12s}
.m-bells .bl-slot.heard i{border-color:var(--ink);opacity:1}
.m-bells .bl-slot.done i{background:var(--ink);border-color:var(--ink);opacity:1}
.m-bells .bl-slot.now i{background:var(--wine);border-color:var(--wine);opacity:1;transform:rotate(45deg) scale(1.3)}
.m-bells .bl-slot b{position:absolute;inset:0;display:grid;place-items:center;font:700 var(--fs,26px)/1 var(--display);color:var(--ink)}
.m-bells .bl-slot.num i{display:none}
.m-bells .bl-slot.now b{color:var(--wine);text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:4px}
.m-bells .bl-count{flex:none;min-width:66px;text-align:right;font:600 18px/1 var(--display);font-variant-numeric:lining-nums;white-space:nowrap}
.m-bells .bl-ctrl{flex:none;display:flex;gap:10px;align-items:stretch}
.m-bells .bl-again{min-height:50px;padding:0 16px}
.m-bells .bl-toggle{display:inline-flex;align-items:center;gap:10px;min-height:50px;padding:0 14px 0 12px;background:linear-gradient(#1c1821,#121015);border:1px solid var(--seam);border-radius:2px;color:var(--bone);font:16px/1.15 var(--text);text-align:left;cursor:pointer;-webkit-tap-highlight-color:transparent}
.m-bells .bl-toggle:hover{border-color:var(--gold-lo)}
.m-bells .bl-toggle:focus-visible{outline:2px solid var(--gold-hi);outline-offset:3px}
.m-bells .bl-toggle[aria-checked="true"]{border-color:var(--gold);color:#fff3d6}
.m-bells .bl-box{flex:none;width:20px;height:20px;border:1px solid var(--gold-lo);background:#0009;display:grid;place-items:center}
.m-bells .bl-box::after{content:"";width:9px;height:9px;background:var(--gold-hi);transform:rotate(45deg) scale(0);transition:transform .12s}
.m-bells .bl-toggle[aria-checked="true"] .bl-box::after{transform:rotate(45deg) scale(1)}
.m-bells .bl-root.narrow .bl-desk{flex-direction:column;gap:8px}
.m-bells .bl-root.narrow .bl-toggle{flex:1}
.m-bells .bl-root.narrow .bl-lintel{height:38px;padding:0 10px;font-size:15px;letter-spacing:.05em;gap:6px}
.m-bells .bl-root.narrow .bl-status{font-size:17px;letter-spacing:.1em}
.m-bells .bl-root.narrow .bl-ropes-label{display:none}
.m-bells .bl-root.narrow .bl-strip{padding:4px 10px;gap:8px}
`;

  /* ---------- the belfry, drawn to the size it is given ---------- */
  function geometry(W, H, lint) {
    const sill = U.clamp(H * 0.07, 20, 34), yb = H - sill, ya = lint + U.clamp(H * 0.035, 8, 18), oh = yb - ya;
    const ow = Math.min(W - 2 * U.clamp(W * 0.055, 14, 60), oh * 1.75);
    const x0 = (W - ow) / 2, x1 = W - x0, cx = W / 2;
    const rise = Math.min(ow * 0.78, oh * 0.4), ys = ya + rise;
    const beamH = U.clamp(H * 0.048, 13, 22), beamY = ys + 2, pivY = beamY + beamH;
    const side = U.clamp(ow * 0.028, 5, 30), colW = (ow - 2 * side) / 5, drop = yb - pivY;
    const bw0 = Math.min(colW * 0.9, drop * 0.46, 150);
    const bells = SIZE.map((s, i) => ({ x: x0 + side + colW * (i + 0.5), w: bw0 * s }));
    const open = `M${f(x0)} ${f(yb)}V${f(ys)}C${f(x0)} ${f(ys - rise * 0.58)} ${f(cx - ow * 0.15)} ${f(ya + rise * 0.24)} ${f(cx)} ${f(ya)}C${f(cx + ow * 0.15)} ${f(ya + rise * 0.24)} ${f(x1)} ${f(ys - rise * 0.58)} ${f(x1)} ${f(ys)}V${f(yb)}Z`;
    const mr = U.clamp(rise * 0.19, 13, 30);
    return { W, H, lint, sill, yb, ya, oh, ow, x0, x1, cx, rise, ys, beamH, beamY, pivY, side, colW, drop, bells, open, mr, mx: cx + ow * 0.17, my: ya + rise * 0.6, band: U.clamp(W * 0.02, 8, 18) };
  }

  function skyArt(g, id, rnd) {
    const { x0, x1, ow, ya, yb, oh, mx, my, mr } = g;
    let s = `<defs><linearGradient id="${id}sk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05070f"/><stop offset=".45" stop-color="#0d1430"/><stop offset=".85" stop-color="#22274a"/><stop offset="1" stop-color="#3a3152"/></linearGradient>` +
      `<radialGradient id="${id}ha"><stop offset="0" stop-color="#dfe7ff" stop-opacity=".5"/><stop offset=".24" stop-color="#b9c6f2" stop-opacity=".2"/><stop offset="1" stop-color="#b9c6f2" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="${id}mn" cx=".4" cy=".38" r=".75"><stop offset="0" stop-color="#fbf6e4"/><stop offset=".7" stop-color="#e3dcc2"/><stop offset="1" stop-color="#b4ae96"/></radialGradient></defs>`;
    s += `<rect x="${f(x0 - 2)}" y="${f(ya - 2)}" width="${f(ow + 4)}" height="${f(oh + 4)}" fill="url(#${id}sk)"/>`;
    const n = U.clamp(Math.round(ow * oh / 2600), 24, 110);
    for (let i = 0; i < n; i++) {
      const x = x0 + rnd() * ow, y = ya + rnd() * rnd() * oh * 0.9, r = 0.45 + rnd() * 0.85, o = 0.3 + rnd() * 0.65;
      if (Math.hypot(x - mx, y - my) < mr * 2.4) continue;
      s += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${rnd() < 0.25 ? '#ffeccc' : '#dfe6ff'}" opacity="${f(o)}"/>`;
    }
    s += `<circle cx="${f(mx)}" cy="${f(my)}" r="${f(mr * 4.4)}" fill="url(#${id}ha)"/><circle cx="${f(mx)}" cy="${f(my)}" r="${f(mr)}" fill="url(#${id}mn)"/>` +
      `<ellipse cx="${f(mx - mr * 0.3)}" cy="${f(my - mr * 0.25)}" rx="${f(mr * 0.26)}" ry="${f(mr * 0.2)}" fill="#a9a48d" opacity=".32"/><ellipse cx="${f(mx + mr * 0.28)}" cy="${f(my + mr * 0.2)}" rx="${f(mr * 0.2)}" ry="${f(mr * 0.26)}" fill="#a9a48d" opacity=".26"/><circle cx="${f(mx - mr * 0.1)}" cy="${f(my + mr * 0.45)}" r="${f(mr * 0.13)}" fill="#a9a48d" opacity=".24"/>`;
    /* far hills, a far wall with towers, a near tree line */
    const hh = oh * 0.11, k = U.clamp(oh / 380, 0.7, 1.35);
    let hill = `M${f(x0)} ${f(yb)}V${f(yb - hh * 0.7)}`;
    for (let i = 1; i <= 8; i++) { const x = x0 + ow * i / 8, y = yb - hh * (0.35 + rnd() * 0.75); hill += `Q${f(x - ow / 16)} ${f(y - hh * 0.25)} ${f(x)} ${f(y)}`; }
    s += `<path d="${hill}V${f(yb)}Z" fill="#111733"/>`;
    const fx = x0 + ow * 0.3, fb = yb - hh * 0.5;
    s += `<path d="M${f(fx - 30 * k)} ${f(yb)}V${f(fb - 14 * k)}h${f(4 * k)}v${f(-4 * k)}h${f(4 * k)}v${f(4 * k)}h${f(4 * k)}V${f(fb)}h${f(30 * k)}V${f(fb - 24 * k)}l${f(6 * k)} ${f(-10 * k)}l${f(6 * k)} ${f(10 * k)}V${f(yb)}Z" fill="#0a0e22"/>` +
      `<rect x="${f(fx - 25 * k)}" y="${f(fb - 8 * k)}" width="${f(2 * k)}" height="${f(3 * k)}" fill="#f2b25a" opacity=".85"/><rect x="${f(fx + 17 * k)}" y="${f(fb - 16 * k)}" width="${f(2 * k)}" height="${f(3 * k)}" fill="#f2b25a" opacity=".7"/>`;
    let trees = `M${f(x0)} ${f(yb)}V${f(yb - hh * 0.3)}`;
    for (let x = x0; x < x1; x += 9 + rnd() * 9) trees += `Q${f(x + 4)} ${f(yb - hh * (0.25 + rnd() * 0.45))} ${f(x + 9)} ${f(yb - hh * (0.12 + rnd() * 0.2))}`;
    return s + `<path d="${trees}V${f(yb)}Z" fill="#06080f"/>`;
  }

  function wallArt(g, id, rnd, wide) {
    const { W, H, x0, x1, ys, yb, ya, rise, open, band, sill } = g;
    const lx = x0 * 0.5, ly = ys + (yb - ys) * 0.3;
    let s = `<defs><clipPath id="${id}wc"><path clip-rule="evenodd" d="M0 0H${W}V${H}H0Z${open}"/></clipPath><clipPath id="${id}oc"><path d="${open}"/></clipPath>` +
      `<filter id="${id}gr" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".75" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .62 0 0 0 0 .58 0 0 0 0 .7 0 0 0 .5 -.2"/></filter>` +
      `<filter id="${id}bl" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="${f(band * 0.45)}"/></filter>` +
      `<radialGradient id="${id}wm" gradientUnits="userSpaceOnUse" cx="${f(lx)}" cy="${f(ly)}" r="${f(Math.max(W, H) * 0.62)}"><stop offset="0" stop-color="#ffb466" stop-opacity=".4"/><stop offset=".3" stop-color="#ff9a4a" stop-opacity=".15"/><stop offset="1" stop-color="#ff9a4a" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="${id}cl" gradientUnits="userSpaceOnUse" cx="${f(x1 + 6)}" cy="${f(ya + rise * 0.5)}" r="${f(W * 0.3)}"><stop offset="0" stop-color="#9db2ea" stop-opacity=".16"/><stop offset="1" stop-color="#9db2ea" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="${id}vg" cx=".5" cy=".5" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></radialGradient>` +
      `<linearGradient id="${id}sl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#322d39"/><stop offset="1" stop-color="#16131a"/></linearGradient></defs>`;
    s += `<g clip-path="url(#${id}wc)"><rect width="${W}" height="${H}" fill="#0b090e"/>`;
    const ch = U.clamp(H / 12, 22, 36), shades = ['#211d27', '#25212c', '#1e1b24', '#29242f', '#231f2a', '#1c1921'];
    let hi = '';
    for (let y = 0, row = 0; y < yb; y += ch, row++) {
      let x = -rnd() * ch * 1.4 - (row % 2 ? ch * 1.1 : 0);
      while (x < W) {
        const w = ch * (1.7 + rnd() * 1.1), shade = shades[Math.floor(rnd() * shades.length)];
        if (!(x > x0 + band && x + w < x1 - band && y > ys && y + ch < yb)) { s += `<rect x="${f(x + 0.8)}" y="${f(y + 0.8)}" width="${f(w - 1.6)}" height="${f(ch - 1.6)}" rx="1.5" fill="${shade}"/>`; hi += `M${f(x + 2)} ${f(y + 1.6)}h${f(w - 4)}`; }
        x += w;
      }
    }
    s += `<path d="${hi}" stroke="#fff" stroke-opacity=".055" fill="none"/>`;
    /* dressed stones round the opening: a wide stroke, with a dashed copy of itself for the joints */
    s += `<path d="${open}" fill="none" stroke="#09070b" stroke-width="${f(band * 2 + 3)}"/><path d="${open}" fill="none" stroke="#2e2936" stroke-width="${f(band * 2)}"/>` +
      `<path d="${open}" fill="none" stroke="#09070b" stroke-width="${f(band * 2)}" stroke-dasharray="1.6 ${f(band * 1.8)}"/>` +
      `<path d="${open}" fill="none" stroke="#fff" stroke-opacity=".06" stroke-width="${f(band * 2)}" stroke-dasharray="1 ${f(band * 1.8 + 0.6)}" stroke-dashoffset="-1.8"/>`;
    s += `<rect width="${W}" height="${H}" filter="url(#${id}gr)" opacity=".5"/><rect width="${W}" height="${H}" fill="url(#${id}wm)"/><rect width="${W}" height="${H}" fill="url(#${id}cl)"/></g>`;
    s += `<g clip-path="url(#${id}oc)"><path d="${open}" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="${f(band * 1.5)}" filter="url(#${id}bl)"/></g>` +
      `<path d="${open}" fill="none" stroke="#806a3c" stroke-opacity=".75" stroke-width="1"/>`;
    /* sill */
    s += `<rect x="0" y="${f(yb)}" width="${W}" height="${f(sill)}" fill="url(#${id}sl)"/><path d="M0 ${f(yb + 0.5)}H${W}" stroke="#fff" stroke-opacity=".16"/><path d="M0 ${f(yb + 4.5)}H${W}" stroke="#000" stroke-opacity=".4"/>`;
    for (let x = rnd() * 60 + 30; x < W; x += 90 + rnd() * 70) s += `<path d="M${f(x)} ${f(yb + 5)}V${H}" stroke="#000" stroke-opacity=".45"/>`;
    if (wide) g.bells.forEach((b, i) => { s += `<text class="bl-key" x="${f(b.x)}" y="${f(yb + sill * 0.5)}" dy=".36em" font-size="16">${i + 1}</text>`; });
    /* a lantern on the left wall when there is wall enough to hang it on */
    if (x0 >= 78) {
      s += `<path d="M${f(lx - 22)} ${f(ly - 34)}h14q12 0 12 12v6" fill="none" stroke="#0a090c" stroke-width="3" stroke-linecap="round"/><path d="M${f(lx - 22)} ${f(ly - 40)}v14" stroke="#0a090c" stroke-width="5" stroke-linecap="round"/>` +
        `<path d="M${f(lx - 5)} ${f(ly - 14)}h18l-3 -7h-12z" fill="#131116" stroke="#3a3540" stroke-width=".8"/><rect x="${f(lx - 4)}" y="${f(ly - 14)}" width="16" height="24" fill="#ffb459" fill-opacity=".3" stroke="#131116" stroke-width="2.2"/>` +
        `<path d="M${f(lx + 4)} ${f(ly + 6)}c-5 -4 -3 -9 0 -15c3 6 5 11 0 15z" fill="#ffe2a0"/><path d="M${f(lx + 4)} ${f(ly + 5)}c-2 -2 -1.5 -5 0 -8c1.5 3 2 6 0 8z" fill="#fff8e0"/>` +
        `<path d="M${f(lx + 4)} ${f(ly - 14)}v24" stroke="#131116" stroke-width="1.2"/><rect x="${f(lx - 6)}" y="${f(ly + 10)}" width="20" height="4" fill="#131116"/>`;
    }
    return s + `<rect width="${W}" height="${H}" fill="url(#${id}vg)"/>`;
  }

  const BODY = 'M0 13C13 13 23 14.5 26 20C28.5 30 29.5 46 32.5 62C35 74 40 84 49 91.5Q50.8 93.5 50 96L48 97A48 6.5 0 0 0 -48 97L-50 96Q-50.8 93.5 -49 91.5C-40 84 -35 74 -32.5 62C-29.5 46 -28.5 30 -26 20C-23 14.5 -13 13 0 13Z';
  const band = (hw, y) => `<path d="M${-hw} ${y}A${hw} ${f(hw * 0.14)} 0 0 1 ${hw} ${y}" fill="none" stroke="#2a1608" stroke-opacity=".6" stroke-width="1.5"/><path d="M${-hw} ${y + 1.5}A${hw} ${f(hw * 0.14)} 0 0 1 ${hw} ${y + 1.5}" fill="none" stroke="#ffe6ad" stroke-opacity=".34" stroke-width="1"/>`;

  function frontArt(g, id) {
    const { x0, x1, ow, yb, beamY, beamH, pivY, bells } = g;
    let s = `<defs><linearGradient id="${id}br" gradientUnits="userSpaceOnUse" x1="-50" y1="0" x2="50" y2="0"><stop offset="0" stop-color="#1f1208"/><stop offset=".07" stop-color="#4a3018"/><stop offset=".22" stop-color="#8f6630"/><stop offset=".34" stop-color="#c79a52"/><stop offset=".42" stop-color="#ecd08c"/><stop offset=".49" stop-color="#d2a65c"/><stop offset=".63" stop-color="#946a33"/><stop offset=".8" stop-color="#58391a"/><stop offset=".95" stop-color="#2c1a0c"/><stop offset="1" stop-color="#3a2a1c"/></linearGradient>` +
      `<linearGradient id="${id}bv" gradientUnits="userSpaceOnUse" x1="0" y1="10" x2="0" y2="100"><stop offset="0" stop-color="#000" stop-opacity=".5"/><stop offset=".2" stop-color="#000" stop-opacity=".12"/><stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset=".8" stop-color="#201000" stop-opacity=".1"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>` +
      `<linearGradient id="${id}sh" gradientUnits="userSpaceOnUse" x1="-50" y1="0" x2="50" y2="0"><stop offset="0" stop-color="#7a4f12"/><stop offset=".25" stop-color="#e9b84f"/><stop offset=".42" stop-color="#fff6d2"/><stop offset=".62" stop-color="#f3c65e"/><stop offset=".86" stop-color="#a8731f"/><stop offset="1" stop-color="#6a4310"/></linearGradient>` +
      `<radialGradient id="${id}gl"><stop offset="0" stop-color="#ffd98a" stop-opacity=".75"/><stop offset=".45" stop-color="#ffb347" stop-opacity=".28"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>` +
      `<linearGradient id="${id}mo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#090503"/><stop offset="1" stop-color="#3a2210"/></linearGradient>` +
      `<linearGradient id="${id}ir" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0b0e"/><stop offset=".35" stop-color="#4d4853"/><stop offset=".6" stop-color="#24212a"/><stop offset="1" stop-color="#09080b"/></linearGradient>` +
      `<linearGradient id="${id}ok" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a4a2b"/><stop offset=".18" stop-color="#4a3220"/><stop offset=".75" stop-color="#2e1d11"/><stop offset="1" stop-color="#1a0f08"/></linearGradient>` +
      `<linearGradient id="${id}sy" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".4" stop-color="#fff" stop-opacity=".12"/><stop offset="1" stop-color="#000" stop-opacity=".6"/></linearGradient>` +
      `<clipPath id="${id}bc"><path d="${BODY}"/></clipPath></defs>`;
    /* ropes hang behind the bells */
    bells.forEach((b, i) => {
      const top = pivY + b.w * 0.8, end = Math.min(yb - 7, pivY + b.w * 1.08 + 150), rw = U.clamp(b.w * 0.055, 2.6, 5);
      const sl = U.clamp((end - top) * 0.3, 20, 46), sw = U.clamp(b.w * 0.2, 9, 15), sy = top + (end - top) * 0.52;
      const cols = ['#7a1c30', '#c9a45c', '#7a1c30', '#e6d9b9', '#7a1c30', '#c9a45c', '#7a1c30'];
      s += `<g class="bl-rope" data-b="${i}"><path d="M${f(b.x)} ${f(top)}V${f(end)}" stroke="#7b6238" stroke-width="${f(rw)}"/><path d="M${f(b.x)} ${f(top)}V${f(end)}" stroke="#d9c28c" stroke-width="${f(rw * 0.5)}" stroke-dasharray="2.4 2.6" opacity=".8"/>` +
        `<clipPath id="${id}s${i}"><rect x="${f(b.x - sw / 2)}" y="${f(sy)}" width="${f(sw)}" height="${f(sl)}" rx="${f(sw / 2)}"/></clipPath><g clip-path="url(#${id}s${i})">` +
        cols.map((c, k) => `<rect x="${f(b.x - sw / 2)}" y="${f(sy + sl * k / 7)}" width="${f(sw)}" height="${f(sl / 7 + 0.5)}" fill="${c}"/>`).join('') +
        `<rect x="${f(b.x - sw / 2)}" y="${f(sy)}" width="${f(sw)}" height="${f(sl)}" fill="url(#${id}sy)"/></g>` +
        `<ellipse cx="${f(b.x)}" cy="${f(end)}" rx="${f(rw * 0.95)}" ry="${f(rw * 1.2)}" fill="#8f7445" stroke="#3c2c14" stroke-width=".8"/></g>`;
    });
    bells.forEach((b, i) => {
      const sc = b.w / 100, fs = U.clamp(b.w * 0.27, 16, 34), ny = b.w * 0.6;
      s += `<g transform="translate(${f(b.x)} ${f(pivY)})"><g class="bl-b" data-b="${i}"><ellipse class="bl-glow" cx="0" cy="${f(b.w * 0.56)}" rx="${f(b.w * 0.98)}" ry="${f(b.w * 0.9)}" fill="url(#${id}gl)"/>` +
        `<g class="bl-swing"><g transform="scale(${f(sc * 1000) / 1000})">` +
        `<ellipse cx="0" cy="97" rx="48" ry="6.5" fill="url(#${id}mo)"/>` +
        `<g transform="translate(0 60)"><g class="bl-clap"><path d="M0 10V41" stroke="#120c08" stroke-width="3.2" stroke-linecap="round"/><circle cx="0" cy="46" r="6.4" fill="url(#${id}ir)" stroke="#0b0705" stroke-width=".8"/><circle cx="-2" cy="44" r="1.6" fill="#d9b77a" opacity=".55"/></g></g>` +
        `<path d="M-48 97A48 6.5 0 0 0 48 97" fill="none" stroke="#9c7238" stroke-width="1.3" opacity=".85"/>` +
        `<path d="M-13 14C-13 7.5 -7.5 5.5 0 5.5S13 7.5 13 14Z" fill="#553a1b" stroke="#1d1007"/>` +
        `<rect x="-4.6" y="-3" width="9.2" height="13" rx="1.4" fill="url(#${id}ir)" stroke="#060506" stroke-width=".8"/><circle cx="0" cy="5" r="1.7" fill="#77717c"/>` +
        `<g clip-path="url(#${id}bc)"><rect x="-52" y="10" width="104" height="92" fill="url(#${id}br)"/><rect x="-52" y="10" width="104" height="92" fill="url(#${id}bv)"/>` +
        band(27.5, 24) + band(28.2, 28.5) + band(37, 75.5) + band(40.2, 81.5) + band(44.4, 87) +
        `<path d="M-15 19C-18.5 40 -19.5 58 -25 74C-28 82 -33 88 -38 92" fill="none" stroke="#fff6d6" stroke-width="4.5" stroke-linecap="round" opacity=".26"/><ellipse cx="-13" cy="23.5" rx="5" ry="2.8" fill="#fffbe8" opacity=".5"/>` +
        `<rect class="bl-shine" x="-52" y="10" width="104" height="92" fill="url(#${id}sh)"/></g>` +
        `<path class="bl-edge" d="${BODY}" fill="none" stroke="#1a0e06" stroke-width="1.3" stroke-linejoin="round"/>` +
        `<path d="M25.6 21C27.8 31 28.8 46 31.8 62C34.2 74 39 84 47.6 91" fill="none" stroke="#b7c6e6" stroke-width="1.4" stroke-linecap="round" opacity=".36"/></g>` +
        `<text class="bl-num" x=".7" y="${f(ny + 0.9)}" dy=".34em" font-size="${f(fs)}" fill="#ffe9b8" opacity=".5">${NUMERAL[i]}</text><text class="bl-num" x="0" y="${f(ny)}" dy=".34em" font-size="${f(fs)}" fill="#22120a">${NUMERAL[i]}</text>` +
        `</g></g></g>`;
    });
    /* the oak beam, its iron straps and the corbels that carry it */
    const bx0 = x0 - Math.min(12, x0 - 2), bw = ow + 2 * (x0 - bx0), cw = U.clamp(ow * 0.04, 10, 26);
    s += `<path d="M${f(x0 - 1)} ${f(pivY)}h${f(cw)}q-1 ${f(cw * 0.7)} ${f(-cw)} ${f(cw * 0.95)}z" fill="#332e3b" stroke="#09070b"/><path d="M${f(x1 + 1)} ${f(pivY)}h${f(-cw)}q1 ${f(cw * 0.7)} ${f(cw)} ${f(cw * 0.95)}z" fill="#2a2631" stroke="#09070b"/>` +
      `<rect x="${f(bx0)}" y="${f(beamY)}" width="${f(bw)}" height="${f(beamH)}" rx="2" fill="url(#${id}ok)" stroke="#0e0905"/>` +
      `<path d="M${f(bx0 + 3)} ${f(beamY + 1.4)}h${f(bw - 6)}" stroke="#b08453" stroke-opacity=".4"/>`;
    for (let k = 1; k <= 3; k++) { const y = beamY + beamH * k / 4; s += `<path d="M${f(bx0 + 4)} ${f(y)}q${f(bw * 0.25)} ${k % 2 ? 2.2 : -2.2} ${f(bw * 0.5)} 0t${f(bw * 0.5 - 8)} 0" fill="none" stroke="#150c06" stroke-opacity=".55"/>`; }
    bells.forEach(b => { const sw = U.clamp(b.w * 0.2, 9, 20); s += `<rect x="${f(b.x - sw / 2)}" y="${f(beamY - 1.5)}" width="${f(sw)}" height="${f(beamH + 3)}" fill="url(#${id}ir)" stroke="#000" stroke-width=".8"/><circle cx="${f(b.x)}" cy="${f(beamY + 3.6)}" r="1.3" fill="#7a7480"/><circle cx="${f(b.x)}" cy="${f(beamY + beamH - 3.6)}" r="1.3" fill="#7a7480"/>`; });
    return s;
  }

  const coil = on => '<svg class="bl-coil" viewBox="0 0 18 28" width="18" height="28" aria-hidden="true"><path d="M9 1v4" stroke="#6f6a76" stroke-width="2" stroke-linecap="round"/>' + (on
    ? '<ellipse cx="9" cy="15.5" rx="5.4" ry="9" fill="none" stroke="#b7985a" stroke-width="2.6"/><ellipse cx="9" cy="15.5" rx="2.4" ry="6.2" fill="none" stroke="#7d6638" stroke-width="1.3"/><path d="M3.2 13.6h11.6v3.6H3.2z" fill="#8d1f37" stroke="#3d0b18" stroke-width=".6"/>'
    : '<path d="M9 5v5M9 10l-2.4 3.4M9 10l.4 4M9 10l2.6 2.8" stroke="#7d766e" stroke-width="1.3" stroke-linecap="round" fill="none"/><ellipse cx="9" cy="15.5" rx="5.4" ry="9" fill="none" stroke="#7d766e" stroke-dasharray="1.5 3" opacity=".45"/>') + '</svg>';

  const def = {
    id: 'bells', title: 'The Bells', tagline: 'Listen. Then ring them back in order.', location: 'belfry', shield: false,
    hostIntro: ['The belfry has stood silent since my last guests left.', 'Tonight the bells will sing you a pattern, and you will ring it back to me.', 'You have three ropes. Every round rung true is money in the fund.'],
    howTo: ['Listen while the bells play a pattern. Each round it is one bell longer.', 'Ring it back in the same order: click or tap the bells, or press keys 1 to 5.', 'A wrong bell costs one of your three ropes and the round starts again.', 'Hear it again replays the pattern once a round. You can also show the pattern as numerals.'],
    start(ctx) {
      kit.css('m-bells-css', CSS);
      const id = 'bl' + (++serial) + '-';
      const d = U.clamp(Math.round(ctx.difficulty || 0), 0, 2);
      const R = ctx.stage ? STAGE_ROUNDS : ROUNDS[d], beat = BEAT[d], total = ctx.seconds || 240, rm = !!ctx.reducedMotion;
      const audio = ctx.audio || {};
      const sfx = n => { if (audio.sfx) audio.sfx(n); };

      /* every random draw happens here, so nothing the player does changes what comes next */
      const grow = n => { const s = []; while (s.length < n) { const b = Math.floor(ctx.rng() * 5); if (s.length >= 2 && s[s.length - 1] === b && s[s.length - 2] === b) continue; s.push(b); } return s; };
      let seqs;
      if (d === 2) seqs = U.range(R).map(i => grow(3 + i));
      else { const master = grow(2 + R); seqs = U.range(R).map(i => master.slice(0, 3 + i)); }
      const artSeed = Math.floor(ctx.rng() * 4294967296) >>> 0;

      const hud = kit.hud(ctx, def);
      hud.wrap.classList.toggle('bl-rm', rm);
      const team = kit.team(ctx, hud);
      const mates = team.mates.map(m => ({ m, pace: kit.pace(ctx, m), rounds: 0 }));

      const rootEl = kit.el('div', 'bl-root');
      rootEl.innerHTML = '<div class="bl-scene locked" role="group" aria-label="The belfry">' +
        '<svg class="bl-sky" aria-hidden="true"></svg><div class="bl-clouds" aria-hidden="true"><i></i><i></i><i></i></div><svg class="bl-wall" aria-hidden="true"></svg><svg class="bl-fg" aria-hidden="true"></svg>' +
        '<div class="bl-lintel"><span class="bl-round"></span><span class="bl-status" aria-hidden="true"></span><span class="bl-ropes" role="img"></span></div>' +
        NUMERAL.map((n, i) => `<button type="button" class="bl-bell" data-bell="${i + 1}" aria-label="Bell ${i + 1}" aria-keyshortcuts="${i + 1}"></button>`).join('') + '</div>' +
        '<div class="bl-desk"><div class="bl-strip" role="img"><div class="bl-slots"></div><span class="bl-count"></span></div>' +
        '<div class="bl-ctrl"><button type="button" class="btn bl-again" disabled>Hear it again</button>' +
        '<button type="button" class="bl-toggle" role="switch" aria-checked="false"><i class="bl-box"></i><span>Show the pattern as numerals</span></button></div></div>';
      hud.stage.appendChild(rootEl);
      const q = s => rootEl.querySelector(s);
      const scene = q('.bl-scene'), sky = q('.bl-sky'), wall = q('.bl-wall'), fg = q('.bl-fg'), clouds = q('.bl-clouds'), desk = q('.bl-desk');
      const roundEl = q('.bl-round'), statusEl = q('.bl-status'), ropesEl = q('.bl-ropes'), strip = q('.bl-strip'), slotsEl = q('.bl-slots'), countEl = q('.bl-count'), again = q('.bl-again'), toggle = q('.bl-toggle');
      const buttons = [...rootEl.querySelectorAll('.bl-bell')];

      let round = 1, done = 0, pos = 0, ropes = ROPES, phase = 'pause', playIdx = -1, replayUsed = false, numerals = false;
      let over = false, dead = false, why = '', teamT = 0, advance = null, closing = null;
      const flow = new Set(), fx = new Set(), lit = [false, false, false, false, false], litOff = [null, null, null, null, null], anims = new Set();
      const wait = (set, sec, fn) => { let c = null; c = kit.after(ctx, sec, () => { set.delete(c); fn(); }); set.add(c); return c; };
      const cancel = set => { set.forEach(c => c()); set.clear(); };

      /* ---------- drawing ---------- */
      function layout() {
        const W = hud.stage.clientWidth, H = hud.stage.clientHeight;
        if (W < 40 || H < 40) return;
        rootEl.classList.toggle('narrow', W < 720);
        const sceneH = Math.max(140, H - desk.offsetHeight - 14);
        rootEl.style.setProperty('--bl-w', Math.round(Math.min(W - 6, 1060, Math.max(sceneH * 1.95, 520))) + 'px');
        const w = scene.clientWidth, h = scene.clientHeight;
        if (w < 40 || h < 40) return;
        const g = geometry(w, h, q('.bl-lintel').offsetHeight);
        [sky, wall, fg].forEach(el => el.setAttribute('viewBox', `0 0 ${w} ${h}`));
        sky.innerHTML = skyArt(g, id, C.rng(artSeed));
        wall.innerHTML = wallArt(g, id, C.rng(artSeed + 1), w >= 720);
        fg.innerHTML = frontArt(g, id);
        const cl = clouds.children, m = g.mr;
        cl[0].style.cssText = `left:${f(g.mx - m * 3.4)}px;top:${f(g.my + m * 0.05)}px;width:${f(m * 6.8)}px;height:${f(m * 0.85)}px`;
        cl[1].style.cssText = `left:${f(g.cx - g.ow * 0.36)}px;top:${f(g.ya + g.rise * 0.62)}px;width:${f(g.ow * 0.36)}px;height:${f(m * 0.7)}px;opacity:.55;animation-duration:85s`;
        cl[2].style.cssText = `left:${f(g.cx - g.ow * 0.05)}px;top:${f(g.ys + (g.yb - g.ys) * 0.3)}px;width:${f(g.ow * 0.5)}px;height:${f(m * 0.9)}px;opacity:.4;animation-duration:110s`;
        buttons.forEach((b, i) => { b.style.cssText = `left:${f(g.bells[i].x - g.colW / 2)}px;width:${f(g.colW)}px;top:${g.lint}px;height:${f(h - g.lint)}px`; });
        lit.forEach((on, i) => { if (on) bellEl(i).classList.add('lit'); });
        paintSlots();
      }
      const bellEl = i => fg.querySelector('.bl-b[data-b="' + i + '"]');

      function paintSlots() {
        const seq = seqs[round - 1], n = seq.length, playing = phase === 'playback';
        if (slotsEl.childElementCount !== n) slotsEl.innerHTML = seq.map(() => '<span class="bl-slot"><i></i><b></b></span>').join('');
        const cell = U.clamp(Math.floor((slotsEl.clientWidth || 280) / n), 18, 54);
        slotsEl.style.setProperty('--cell', cell + 'px');
        slotsEl.style.setProperty('--fs', U.clamp(Math.floor(cell * 0.7), 15, 34) + 'px');
        [...slotsEl.children].forEach((el, i) => {
          const played = playing && i <= playIdx, num = played && numerals;
          el.className = 'bl-slot' + (num ? ' num' : '') + (playing ? (i === playIdx ? ' now' : played ? ' heard' : '') : i < pos ? ' done' : '');
          el.lastChild.textContent = num ? NUMERAL[seq[i]] : '';
        });
        countEl.textContent = playing ? n + ' bells' : pos + ' of ' + n;
        strip.setAttribute('aria-label', playing ? 'The pattern has ' + n + ' bells' : 'Rung ' + pos + ' of ' + n);
      }
      function paintHead() {
        roundEl.innerHTML = 'Round <b>' + Math.min(round, R) + '</b> of ' + R;
        ropesEl.setAttribute('aria-label', ropes + ' of ' + ROPES + ' ropes left');
        ropesEl.innerHTML = '<span class="bl-ropes-label">Ropes</span>' + U.range(ROPES).map(i => coil(i < ropes)).join('');
        again.disabled = phase !== 'input' || replayUsed;
        scene.classList.toggle('locked', phase !== 'input');
      }
      const say = (text, cls) => { statusEl.textContent = text; statusEl.className = 'bl-status' + (cls ? ' ' + cls : ''); };

      /* ---------- score and teammates ---------- */
      const score = () => { const h = done / R; return mates.length ? 0.5 * h + 0.5 * U.sum(mates.map(x => x.rounds)) / mates.length / R : h; };
      const paintScore = () => hud.setScore(kit.money(kit.roundFund(score() * ctx.maxFund)));
      function syncTeam() {
        mates.forEach(x => {
          const r = Math.min(R, Math.floor(x.pace(teamT) * R + 1e-9));
          if (r !== x.rounds || !x.shown) { x.rounds = r; x.shown = true; team.set(x.m.id, r / R, r + '/' + R); team.flag(x.m.id, 'done', r >= R); }
        });
        paintScore();
      }

      /* ---------- sound and motion ---------- */
      function strike(i, hold) {
        if (audio.bellAt) audio.bellAt(FREQ[i]);
        const el = bellEl(i);
        lit[i] = true; buttons[i].classList.add('lit'); if (el) el.classList.add('lit');
        if (litOff[i]) { litOff[i](); fx.delete(litOff[i]); }
        litOff[i] = wait(fx, hold, () => { litOff[i] = null; lit[i] = false; buttons[i].classList.remove('lit'); const e = bellEl(i); if (e) e.classList.remove('lit'); });
        if (rm || !el || !el.animate) return;
        const run = (node, frames, ms) => { if (!node) return; const a = node.animate(frames, { duration: ms, easing: 'ease-out' }); anims.add(a); a.onfinish = a.oncancel = () => anims.delete(a); };
        const rot = a => a.map(v => ({ transform: 'rotate(' + v + 'deg)' }));
        run(el.querySelector('.bl-swing'), rot([0, -11, 8, -5, 2.5, -1, 0]), 950);
        run(el.querySelector('.bl-clap'), rot([0, 15, -12, 7, -3, 0]), 950);
        run(fg.querySelector('.bl-rope[data-b="' + i + '"]'), [0, 9, -2, 0].map(v => ({ transform: 'translateY(' + v + 'px)' })), 520);
      }

      /* ---------- the round ---------- */
      function play() {
        phase = 'playback'; playIdx = -1; pos = 0;
        hud.note('Listen'); say('Listen'); paintHead(); paintSlots();
        const seq = seqs[round - 1];
        const step = () => {
          playIdx++;
          if (playIdx >= seq.length) { playIdx = seq.length; wait(flow, beat * 0.4, beginInput); return; }
          strike(seq[playIdx], beat * 0.6); paintSlots();
          wait(flow, beat, step);
        };
        wait(flow, 0.55, step);
      }
      function beginInput() {
        phase = 'input'; pos = 0; playIdx = -1;
        hud.note('Your turn'); say('Your turn', 'go'); paintHead(); paintSlots();
      }
      /* The one action: ring bell i (0 to 4). Pointer, keys and the debug hooks all come through here. */
      function ring(i) {
        if (over || phase !== 'input' || !(i >= 0 && i < 5) || (ctx.paused && ctx.paused())) return false;
        strike(i, 0.28);
        const seq = seqs[round - 1];
        if (i === seq[pos]) {
          pos++; paintSlots();
          if (pos === seq.length) {
            done = round; phase = 'pause'; teamT = Math.max(teamT, done / R); syncTeam(); paintHead();
            if (done >= R) return end('clean'), true;
            sfx('coin'); say('Rung true', 'go'); hud.note('Round ' + done + ' rung true. ' + (R - done) + ' to go.');
            advance = () => { round++; replayUsed = false; };
            wait(flow, 1.15, () => { settle(); play(); });
          }
        } else {
          ropes--; phase = 'pause'; sfx('thud'); paintHead();
          if (ropes <= 0) return end('ropes'), true;
          say('Wrong bell', 'bad'); hud.note('Wrong bell. A rope is lost: ' + ropes + ' left. Listen again.');
          wait(flow, 1.3, play);
        }
        return true;
      }
      const settle = () => { if (advance) { advance(); advance = null; } };
      function skipToInput() { cancel(flow); settle(); if (!over) beginInput(); }
      function hearAgain() { if (over || phase !== 'input' || replayUsed) return false; replayUsed = true; play(); return true; }
      function setNumerals(on) { numerals = !!on; toggle.setAttribute('aria-checked', String(numerals)); paintSlots(); }

      /* ---------- the end ---------- */
      function end(reason) {
        if (over) return;
        over = true; phase = 'over'; why = reason; advance = null;
        clock.stop(); cancel(flow); paintHead(); paintSlots();
        say(reason === 'clean' ? 'A clean peal' : reason === 'time' ? 'Time is up' : 'Ropes spent', reason === 'clean' ? 'go' : 'bad');
        hud.note(reason === 'clean' ? 'Every round rung true.' : reason === 'time' ? 'Time is up.' : 'The last rope is gone.');
        if (reason === 'clean') NUMERAL.forEach((_, k) => wait(fx, 0.13 * k, () => strike(4 - k, 0.3)));
        const from = teamT, span = rm ? 0.3 : 0.9;
        closing = kit.timer(ctx, span, { onTick(left) { teamT = U.lerp(from, 1, 1 - left / span); syncTeam(); }, onEnd() { closing = null; teamT = 1; syncTeam(); mates.forEach(x => team.flag(x.m.id, 'out', x.rounds < R)); conclude(); } });
      }
      async function conclude() {
        const h = done / R, success = done >= Math.ceil(0.6 * R - 1e-9), sc = score(), fund = kit.money(kit.roundFund(sc * ctx.maxFund));
        const rung = done + ' of ' + R + ' rounds';
        const title = why === 'clean' ? 'A clean peal' : success ? 'A fair peal' : why === 'time' ? 'Time is up' : 'The ropes are spent';
        const sub = (why === 'clean' ? 'All ' + R + ' rounds rung true. ' : 'You rang ' + rung + (why === 'time' ? ' before time ran out. ' : ' before the last rope went. ')) + fund + ' for the fund.';
        await kit.endPlate(ctx, hud, title, sub, success);
        if (dead) return;
        ctx.finish(kit.result(ctx, {
          success, score: sc, shield: null,
          contributions: ctx.team.map(m => { if (m.isHuman || m.id === ctx.human) return { id: m.id, value: h, note: 'completed ' + rung }; const x = mates.find(y => y.m.id === m.id), r = x ? x.rounds : 0; return { id: m.id, value: r / R, note: 'completed ' + r + ' of ' + R + ' rounds' }; }),
          summary: why === 'clean' ? 'The belfry rang a clean peal, all ' + R + ' rounds.' : why === 'time' ? 'Time ran out in the belfry with ' + rung + ' rung.' : success ? 'The peal held for ' + rung + ' before the last rope went.' : 'The peal fell apart after ' + rung + '.',
          detail: { rounds: R, completed: done, ropesLeft: ropes, reason: why, difficulty: d, stage: !!ctx.stage, mates: mates.map(x => ({ id: x.m.id, rounds: x.rounds })) }
        }));
      }

      /* ---------- input ---------- */
      const onDown = e => { const b = e.target.closest('.bl-bell'); if (b && !e.button) ring(+b.dataset.bell - 1); };
      const onClick = e => { const b = e.target.closest('.bl-bell'); if (b && e.detail === 0) ring(+b.dataset.bell - 1); };
      const onToggle = () => setNumerals(!numerals);
      scene.addEventListener('pointerdown', onDown); scene.addEventListener('click', onClick);
      again.addEventListener('click', hearAgain); toggle.addEventListener('click', onToggle);
      const offKeys = kit.keys((key, e) => { if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return; if (key.length === 1 && key >= '1' && key <= '5') { e.preventDefault(); ring(+key - 1); } });
      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(layout) : null;
      if (ro) ro.observe(hud.stage);

      hud.setTime(total, total); paintHead(); say('Listen'); hud.note('Listen'); layout(); syncTeam();
      const clock = kit.timer(ctx, total, {
        onTick(left) { hud.setTime(left, total); const t = Math.max(teamT, 1 - left / total, done / R); if (t !== teamT) { teamT = t; syncTeam(); } },
        onEnd() { end('time'); }
      });
      wait(flow, 0.7, play);

      const tick = () => new Promise(r => setTimeout(r, 0));
      return {
        destroy() {
          dead = true; over = true; clock.stop(); if (closing) closing.stop(); cancel(flow); cancel(fx); anims.forEach(a => a.cancel()); anims.clear();
          offKeys(); if (ro) ro.disconnect();
          scene.removeEventListener('pointerdown', onDown); scene.removeEventListener('click', onClick); again.removeEventListener('click', hearAgain); toggle.removeEventListener('click', onToggle);
          if (hud.wrap.parentNode) hud.wrap.parentNode.removeChild(hud.wrap);
        },
        debug: {
          async win() { while (!over) { if (phase !== 'input') skipToInput(); ring(seqs[round - 1][pos]); await tick(); } },
          async lose() { while (!over) { if (phase !== 'input') skipToInput(); ring((seqs[round - 1][pos] + 1) % 5); await tick(); } },
          /* sequence lists the current round's bells by number, 1 to 5, the same numbers as the keys */
          state: () => ({ round, sequence: seqs[round - 1].map(b => b + 1), ropes, phase, pos, completed: done, rounds: R, replayUsed, numerals, over, beat, mates: mates.map(x => ({ id: x.m.id, rounds: x.rounds })) }),
          ring: n => ring(n - 1), hearAgain, setNumerals
        }
      };
    }
  };
  C.missions.register(def);
})(typeof window !== 'undefined' ? window : globalThis);
