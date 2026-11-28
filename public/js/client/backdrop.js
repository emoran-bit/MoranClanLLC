/* The Castle: the backdrop and the heraldry.
   An original night scene drawn in SVG: a tower-house castle on a headland, a high cross, a tall ship at anchor,
   and three gold stars standing over the keep, after the three gold stars on black of the family arms.
   backdrop.mount(el) draws it; backdrop.mood(name) shifts the light. crest.svg() and crest.divider() give the shield and the knot rule. */
(function (root) {
  'use strict';
  const C = root.CASTLE;
  const B = C.backdrop = {}, K = C.crest = {};
  const house = () => (root.CASTLE_CONFIG && root.CASTLE_CONFIG.house) || 'Moran';
  K.house = house;
  K.title = () => (root.CASTLE_CONFIG && root.CASTLE_CONFIG.title) || 'The Castle';

  const star = (cx, cy, R, r) => { r = r || R * 0.42; let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r : R; p += (cx + q * Math.cos(a)).toFixed(1) + ',' + (cy + q * Math.sin(a)).toFixed(1) + ' '; } return p.trim(); };
  let uid = 0;

  /* The arms: sable, three mullets or. Drawn here from the blazon. */
  K.svg = function (opts) {
    opts = opts || {}; const id = 'cr' + (++uid), scroll = !!opts.scroll, h = scroll ? 178 : 144;
    return '<svg class="crest" viewBox="0 0 120 ' + h + '" role="img" aria-label="The arms of ' + house() + ': three gold stars on black">' +
      '<defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0a8"/><stop offset=".45" stop-color="#e9b720"/><stop offset=".75" stop-color="#f7d254"/><stop offset="1" stop-color="#a87412"/></linearGradient>' +
      '<linearGradient id="' + id + 'f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c1a15"/><stop offset="1" stop-color="#040404"/></linearGradient>' +
      '<radialGradient id="' + id + 's" cx="50%" cy="38%" r="70%"><stop offset="0" stop-color="#fff3b0"/><stop offset=".55" stop-color="#f2c12e"/><stop offset="1" stop-color="#c98d10"/></radialGradient></defs>' +
      '<path d="M9 7H111V62C111 101 85 125 60 139C35 125 9 101 9 62Z" fill="url(#' + id + 'f)" stroke="url(#' + id + 'g)" stroke-width="4" stroke-linejoin="round"/>' +
      '<path d="M16 14H104V62C104 96 82 117 60 130C38 117 16 96 16 62Z" fill="none" stroke="#e9b720" stroke-opacity=".35" stroke-width="1"/>' +
      '<path d="M16 14H104V40C80 30 40 30 16 40Z" fill="#fff" fill-opacity=".05"/>' +
      [[38, 46], [82, 46], [60, 92]].map(p => '<polygon points="' + star(p[0], p[1], 16) + '" fill="url(#' + id + 's)" stroke="#8a5f0c" stroke-width=".8" stroke-linejoin="round"/>').join('') +
      (scroll ? '<path d="M6 150C20 143 100 143 114 150L109 170C96 164 24 164 11 170Z" fill="#efe6cf" stroke="#3a3122" stroke-width="1"/><path d="M6 150L0 158L11 170ZM114 150L120 158L109 170Z" fill="#cfc3a3" stroke="#3a3122" stroke-width="1" stroke-linejoin="round"/><text x="60" y="163" text-anchor="middle" font-family="\'Uncial Antiqua\',\'Cormorant Garamond\',Georgia,serif" font-size="13" fill="#231c10">' + C.util.esc(house()) + '</text>' : '') +
      '</svg>';
  };
  /* A rule with a trinity knot at its centre. */
  K.divider = function () {
    const v = [0, 1, 2].map(i => { const a = -Math.PI / 2 + i * 2 * Math.PI / 3; return [(200 + 10 * Math.cos(a)).toFixed(2), (13 + 10 * Math.sin(a)).toFixed(2)]; });
    return '<svg class="knot-rule" viewBox="0 0 400 26" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"><path d="M34 13H170M230 13H366"/>' +
      '<path d="M' + v[0] + 'A17.3 17.3 0 0 0 ' + v[1] + 'A17.3 17.3 0 0 0 ' + v[2] + 'A17.3 17.3 0 0 0 ' + v[0] + '"/><circle cx="200" cy="13.6" r="6.2"/></g>' +
      '<g fill="currentColor"><path d="M26 13l5-4 5 4-5 4zM374 13l-5-4-5 4 5 4zM170 13l4-3 4 3-4 3zM230 13l-4-3-4 3 4 3z"/></g></svg>';
  };

  /* ---------- the scene ---------- */
  function crenels(x0, x1, y, mw, gw, mh, step) {
    let d = 'L' + x0 + ' ' + y, x = x0;
    while (x + mw <= x1 + 0.01) {
      d += step ? `L${x} ${y - mh}L${x + mw * 0.3} ${y - mh}L${x + mw * 0.3} ${y - mh - step}L${x + mw * 0.7} ${y - mh - step}L${x + mw * 0.7} ${y - mh}L${x + mw} ${y - mh}L${x + mw} ${y}` : `L${x} ${y - mh}L${x + mw} ${y - mh}L${x + mw} ${y}`;
      x += mw + gw;
    }
    return d + 'L' + x1 + ' ' + y;
  }
  const smooth = pts => { let d = 'M' + pts[0][0] + ' ' + pts[0][1]; for (let i = 1; i < pts.length - 1; i++) d += `Q${pts[i][0]} ${pts[i][1]} ${(pts[i][0] + pts[i + 1][0]) / 2} ${(pts[i][1] + pts[i + 1][1]) / 2}`; const l = pts[pts.length - 1]; return d + 'L' + l[0] + ' ' + l[1]; };
  const lit = (x, y, w, h, i, arch) => `<g class="lit l${i % 5}"><ellipse cx="${x + w / 2}" cy="${y + h / 2}" rx="${w * 2.6}" ry="${h * 1.9}" fill="url(#bdGlow)"/><path d="${arch ? `M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z` : `M${x} ${y}h${w}v${h}h${-w}Z`}" fill="#ffd98a"/></g>`;
  const slit = (x, y) => `<rect x="${x}" y="${y}" width="3" height="13" fill="#04050a"/>`;

  B.markup = function () {
    const r = C.rng(1701); let stars = '';
    for (let i = 0; i < 190; i++) { const x = r() * 1600, y = r() * r() * 600, s = 0.5 + r() * r() * 1.5, near = Math.hypot(x - 1250, y - 170) < 150; if (near) continue; stars += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${s.toFixed(2)}" opacity="${(0.25 + r() * 0.7).toFixed(2)}"${r() < 0.28 ? ' class="tw t' + (i % 4) + '"' : ''}/>`; }
    const three = [[386, 232], [474, 232], [430, 298]];
    let grass = 'M0 900L0 862'; for (let x = 0; x <= 1600; x += 9) grass += `L${x} ${(866 - r() * 16 - (x < 420 ? 26 : 0)).toFixed(0)}L${x + 4} ${(872 - (x < 420 ? 22 : 0)).toFixed(0)}`; grass += 'L1600 900Z';
    const reflect = '<ellipse cx="1250" cy="770" rx="64" ry="150" fill="url(#bdRefl)"/>' + Array.from({ length: 30 }, (_, i) => { const y = 662 + i * 6.4 + r() * 4, spread = 8 + i * 2.6, w = 5 + r() * (10 + i * 1.5); return `<rect class="glint g${i % 3}" x="${(1250 + (r() - 0.5) * 2 * spread - w / 2).toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="1.2" rx=".6" opacity="${(0.12 + r() * 0.26).toFixed(2)}"/>`; }).join('');
    const tower = 'M580 590' + crenels(580, 700, 266, 16, 10, 13, 6) + 'L700 590Z';
    const turret = 'M686 300' + crenels(686, 722, 226, 9, 4.5, 9, 0) + 'L722 300L714 312L686 312Z';
    const bawn = 'M700 590' + crenels(700, 858, 528, 11, 8, 9, 0) + 'L858 590Z';
    return '<svg class="bd-svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
      '<defs>' +
      '<linearGradient id="bdSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04050b"/><stop offset=".45" stop-color="#0a1020"/><stop offset=".74" stop-color="#1c2648"/><stop offset=".8" stop-color="#33335c"/><stop offset=".84" stop-color="#4b3e60"/></linearGradient>' +
      '<radialGradient id="bdHalo"><stop offset="0" stop-color="#f4e3ad" stop-opacity=".55"/><stop offset=".22" stop-color="#ecd9a0" stop-opacity=".2"/><stop offset=".5" stop-color="#e3cf96" stop-opacity=".07"/><stop offset="1" stop-color="#e3cf96" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdMoon" cx="42%" cy="40%"><stop offset="0" stop-color="#fffbe9"/><stop offset=".7" stop-color="#f1e2b4"/><stop offset="1" stop-color="#d9c68d"/></radialGradient>' +
      '<radialGradient id="bdGlow"><stop offset="0" stop-color="#ffc76a" stop-opacity=".55"/><stop offset="1" stop-color="#ffc76a" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdStar"><stop offset="0" stop-color="#ffe9a0" stop-opacity=".85"/><stop offset=".3" stop-color="#f6cd4e" stop-opacity=".28"/><stop offset="1" stop-color="#f2c12e" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdCloud"><stop offset="0" stop-color="#27304a" stop-opacity=".95"/><stop offset=".6" stop-color="#1a2136" stop-opacity=".6"/><stop offset="1" stop-color="#141a2c" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdRefl"><stop offset="0" stop-color="#f3e2ad" stop-opacity=".3"/><stop offset="1" stop-color="#f3e2ad" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdWisp"><stop offset="0" stop-color="#5a6690" stop-opacity=".4"/><stop offset="1" stop-color="#5a6690" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdHaze"><stop offset="0" stop-color="#55639a" stop-opacity=".42"/><stop offset="1" stop-color="#55639a" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="bdFog"><stop offset="0" stop-color="#c9d2e6" stop-opacity=".2"/><stop offset="1" stop-color="#c9d2e6" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="bdSea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3760"/><stop offset=".25" stop-color="#131c36"/><stop offset="1" stop-color="#04060b"/></linearGradient>' +
      '<linearGradient id="bdStone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0f17"/><stop offset=".7" stop-color="#1c2234"/><stop offset="1" stop-color="#38425f"/></linearGradient>' +
      '<linearGradient id="bdLand" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c0f18"/><stop offset=".4" stop-color="#06070c"/><stop offset="1" stop-color="#020203"/></linearGradient>' +
      '<linearGradient id="bdGold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe89a"/><stop offset="1" stop-color="#d59a14"/></linearGradient>' +
      '</defs>' +
      '<rect width="1600" height="900" fill="url(#bdSky)"/>' +
      '<g class="bd-stars" fill="#eef1ff">' + stars + '</g>' +
      '<g class="bd-three">' + three.map((p, i) => `<g class="s${i}"><circle cx="${p[0]}" cy="${p[1]}" r="50" fill="url(#bdStar)"/><polygon points="${star(p[0], p[1], 13)}" fill="#ffd96b"/></g>`).join('') + '</g>' +
      '<circle cx="1250" cy="170" r="360" fill="url(#bdHalo)"/><circle cx="1250" cy="170" r="54" fill="url(#bdMoon)"/>' +
      '<g fill="#c9b67e" opacity=".22"><ellipse cx="1234" cy="152" rx="13" ry="10"/><ellipse cx="1268" cy="186" rx="15" ry="10"/><ellipse cx="1262" cy="144" rx="6" ry="4"/><ellipse cx="1230" cy="192" rx="8" ry="5"/></g>' +
      '<g class="bd-clouds a"><ellipse cx="300" cy="250" rx="430" ry="40" fill="url(#bdCloud)"/><ellipse cx="1400" cy="330" rx="380" ry="30" fill="url(#bdCloud)"/><ellipse cx="900" cy="400" rx="470" ry="34" fill="url(#bdCloud)" opacity=".7"/><ellipse cx="1210" cy="206" rx="210" ry="11" fill="url(#bdWisp)"/></g>' +
      '<g class="bd-clouds b"><ellipse cx="1020" cy="92" rx="260" ry="20" fill="url(#bdCloud)" opacity=".5"/><ellipse cx="520" cy="480" rx="520" ry="38" fill="url(#bdCloud)" opacity=".6"/><ellipse cx="1500" cy="500" rx="340" ry="32" fill="url(#bdCloud)" opacity=".6"/><ellipse cx="1310" cy="140" rx="170" ry="8" fill="url(#bdWisp)"/></g>' +
      '<g transform="translate(0 82)">' +
      '<path d="' + smooth([[0, 612], [110, 566], [230, 592], [350, 528], [470, 580], [610, 548], [770, 596], [910, 566], [1050, 606], [1190, 574], [1330, 616], [1460, 586], [1600, 620]]) + 'L1600 680L0 680Z" fill="#141b2e"/>' +
      '<path d="' + smooth([[0, 640], [160, 612], [300, 634], [470, 600], [640, 630], [820, 610], [990, 644], [1160, 624], [1330, 648], [1480, 630], [1600, 646]]) + 'L1600 690L0 690Z" fill="#0e1322"/>' +
      '<rect y="652" width="1600" height="340" fill="url(#bdSea)"/><rect y="646" width="1600" height="12" fill="#4a567e" opacity=".5"/>' +
      '<g fill="#f3e4b3">' + reflect + '</g>' +
      /* the ship at anchor */
      '<g transform="translate(1452 655)" fill="#070910" stroke="#070910" stroke-linecap="round">' +
      '<path d="M-58 0Q-52 15 -32 17L36 17Q54 13 64 -7L46 -5L-50 -5Z"/><path d="M60 -8L92 -20" stroke-width="2" fill="none"/>' +
      '<g stroke-width="2.4" fill="none"><path d="M-30 -5V-92M4 -5V-112M34 -5V-86"/></g>' +
      '<g stroke-width="1.6" fill="none"><path d="M-46 -34H-14M-44 -60H-16M-40 -82H-20M-14 -38H22M-12 -68H20M-8 -98H16M20 -32H48M22 -56H46M26 -78H42"/></g>' +
      '<g fill="#0c101b" stroke="none" opacity=".95"><path d="M-45 -58L-15 -58L-13 -36L-47 -36Z"/><path d="M-41 -80L-19 -80L-16 -62L-44 -62Z"/><path d="M-13 -66L21 -66L23 -40L-15 -40Z"/><path d="M-9 -96L17 -96L20 -70L-12 -70Z"/><path d="M21 -54L47 -54L49 -34L19 -34Z"/><path d="M25 -76L43 -76L46 -58L22 -58Z"/></g>' +
      '<g stroke-width=".7" fill="none" opacity=".8"><path d="M-30 -92L-58 -4M4 -112L-30 -92M4 -112L34 -86M34 -86L64 -8M4 -112L90 -19"/></g>' +
      '<circle cx="-50" cy="-10" r="2" fill="#ffd98a" stroke="none"/><rect x="-53" y="20" width="6" height="1.5" fill="#ffd98a" stroke="none" opacity=".5"/></g>' +
      /* the headland, with moonlit haze behind it so the castle stands out */
      '<ellipse cx="430" cy="600" rx="500" ry="160" fill="url(#bdHaze)"/><g transform="translate(-210 34)">' +
      '<path d="' + smooth([[0, 668], [120, 648], [300, 622], [430, 600], [520, 590], [760, 590], [900, 594], [985, 612], [1050, 648], [1110, 676], [1150, 700]]) + 'L1180 1000L0 1000Z" fill="url(#bdLand)"/>' +
      '<path d="' + smooth([[300, 622], [430, 600], [520, 590], [760, 590], [900, 594], [985, 612], [1050, 648], [1110, 676]]) + '" fill="none" stroke="#2d3550" stroke-width="1.6" opacity=".7"/></g>' +
      /* the castle */
      '<g transform="translate(-210 34) translate(640 590) scale(.78) translate(-640 -590)"><g class="bd-castle">' +
      '<path d="M482 590V440L530 398L580 440V590Z" fill="url(#bdStone)"/><rect x="498" y="386" width="11" height="36" fill="#0b0d14"/>' +
      '<path d="' + bawn + '" fill="url(#bdStone)"/>' +
      '<path d="M852 590V494Q872 478 892 494V590Z" fill="url(#bdStone)"/><path d="M846 496L872 452L898 496Z" fill="#0a0c13"/>' +
      '<path d="' + tower + '" fill="url(#bdStone)"/><path d="' + turret + '" fill="url(#bdStone)"/>' +
      '<path d="M562 300H584V268H562ZM562 300L584 318V300Z" fill="#0c0e15"/>' +
      '<rect x="694" y="266" width="6" height="324" fill="#39415c" opacity=".55"/><rect x="718" y="228" width="4" height="72" fill="#39415c" opacity=".5"/><rect x="574" y="442" width="6" height="148" fill="#2b3249" opacity=".4"/>' +
      '<path d="M704 226V178" stroke="#0a0c13" stroke-width="2"/><path class="bd-flag" d="M705 180Q722 176 742 186Q724 190 705 198Z" fill="url(#bdGold)"/>' +
      '<path d="M762 590V560A14 14 0 0 1 790 560V590Z" fill="#030407"/>' +
      slit(604, 296) + slit(668, 318) + slit(600, 500) + slit(676, 400) + slit(812, 548) + slit(730, 548) +
      '<g><rect x="627" y="380" width="26" height="62" fill="#050505" stroke="#d6a21c" stroke-width="1.2"/><path d="M627 442L640 452L653 442Z" fill="#050505" stroke="#d6a21c" stroke-width="1.2"/>' + [[634, 396], [646, 396], [640, 416]].map(p => `<polygon points="${star(p[0], p[1], 4.6)}" fill="#f2c12e"/>`).join('') + '</g>' +
      lit(634, 330, 9, 18, 0, true) + lit(606, 440, 7, 15, 1, true) + lit(664, 478, 9, 18, 2, true) + lit(634, 552, 14, 38, 3, true) + lit(504, 482, 10, 20, 4, true) + lit(546, 482, 10, 20, 1, true) + lit(868, 520, 6, 12, 2, true) +
      '</g>' +
      /* cottages below the wall */
      '<g><path d="M918 598V574Q946 548 978 574V598Z" fill="#0a0c12"/><path d="M910 578Q946 540 986 578Q946 562 910 578Z" fill="#161a26"/>' + lit(940, 580, 7, 8, 3, false) + '<path d="M1000 616V598Q1020 580 1042 598V616Z" fill="#090b11"/><path d="M994 601Q1020 572 1048 601Q1020 588 994 601Z" fill="#151925"/>' + lit(1016, 602, 6, 7, 0, false) + '</g></g></g>' +
      /* the high cross */
      '<g class="bd-cross" transform="translate(-34 46)"><circle cx="220" cy="560" r="66" fill="none" stroke="#040507" stroke-width="20"/><circle cx="220" cy="560" r="76" fill="none" stroke="#4a4633" stroke-width="1.4" opacity=".55" stroke-dasharray="120 358" stroke-dashoffset="-388"/>' +
      '<path d="M196 470L244 470L248 536L300 532L300 588L248 584L254 834L186 834L192 584L140 588L140 532L192 536Z" fill="#040507"/><path d="M190 470L220 448L250 470Z" fill="#040507"/>' +
      '<path d="M166 834H274V862H166ZM144 862H296V900H144Z" fill="#030405"/>' +
      '<path d="M244 470L248 536L300 532M300 588L248 584L254 834M274 834V862M296 862V900" fill="none" stroke="#5a5540" stroke-width="1.4" opacity=".6"/>' +
      '<g fill="none" stroke="#3b3829" stroke-width="1.2" opacity=".7"><circle cx="220" cy="560" r="15"/><circle cx="220" cy="560" r="6"/><path d="M204 612H238V700H204ZM204 716H238V812H204ZM212 620L230 692M230 620L212 692M212 724L230 804M230 724L212 804"/></g></g>' +
      '<path d="' + grass + '" fill="#020203"/>' +
      '<g class="bd-fog f1"><ellipse cx="520" cy="706" rx="760" ry="56" fill="url(#bdFog)"/></g><g class="bd-fog f2"><ellipse cx="1150" cy="790" rx="700" ry="52" fill="url(#bdFog)"/></g><g class="bd-fog f3"><ellipse cx="300" cy="850" rx="620" ry="60" fill="url(#bdFog)"/></g>' +
      '</svg>';
  };
  B.mount = function (el) {
    const d = document.createElement('div'); d.className = 'backdrop'; d.dataset.mood = 'night';
    d.innerHTML = B.markup() + '<div class="bd-tint"></div><div class="bd-embers">' + Array.from({ length: 14 }, (_, i) => `<i style="left:${30 + (i * 37) % 26}%;animation-delay:${(i * 0.9).toFixed(1)}s;animation-duration:${7 + (i % 5)}s"></i>`).join('') + '</div><div class="bd-veil"></div><div class="bd-vignette"></div>';
    el.insertBefore(d, el.firstChild); B.el = d; return d;
  };
  /* mood: 'night' | 'dawn' | 'ember'. veil: 0 (show the scene) to 1 (dark behind dense content). */
  B.mood = function (name, veil) { if (!B.el) return; if (name) B.el.dataset.mood = name; if (veil != null) B.el.style.setProperty('--veil', veil); };
})(typeof window !== 'undefined' ? window : globalThis);
