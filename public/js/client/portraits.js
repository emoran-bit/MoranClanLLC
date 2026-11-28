/* House of Traitors: portrait miniatures.
   Interim portraits, until photographic avatars can be made by an image service. Every contestant is a profile in
   parchment relief, set in an antique brass oval on a ground of hunter green, oxblood, walnut or stone, with the hair
   cut from a second, darker layer and a dark garment below the collar.
   portraits.svg(spec) returns SVG markup; portraits.random(rng) invents a spec; portraits.vary(spec, rng) changes one feature. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util;
  const P = C.portraits = {};
  let uid = 0;

  P.HAIR = ['crop', 'bald', 'bob', 'long', 'bun', 'topknot', 'ponytail', 'curls', 'waves', 'quiff', 'braid', 'cloud'];
  P.NECK = ['plain', 'collar', 'pearls', 'brooch', 'high'];
  /* The grounds, [light, dark]: oxblood, hunter green, stone, walnut, heather, loch, moss and dusty rose. The names are the keys older portraits use. */
  P.TINTS = {
    burgundy: ['#8a4a58', '#2f171c'], forest: ['#47775f', '#16261f'], slate: ['#9a958a', '#383630'], umber: ['#946b4c', '#2f2016'],
    plum: ['#7a5f84', '#281d2c'], teal: ['#4a7b85', '#16282e'], ochre: ['#a08c4c', '#332d17'], rose: ['#b0868a', '#3a2a2c']
  };
  /* Hair is a second layer of stone: [light, mid, line]. */
  const TONES = {
    silver: ['#dedcd6', '#8e8b84', '#55524c'], sand: ['#d8c28f', '#96794a', '#614b27'], russet: ['#b4733f', '#74401f', '#48250f'],
    brown: ['#7d5c46', '#412c1f', '#22150d'], black: ['#4a4a4d', '#1c1c1e', '#080809']
  };
  P.HAIRTONES = Object.keys(TONES);
  /* A spec may name its hair tone. When it does not, the tone follows from the shape of the face, which never changes. */
  P.hairTone = function (spec) {
    if (spec.hairTone && TONES[spec.hairTone]) return spec.hairTone;
    const f = spec.face || {}, v = (n, d) => (typeof n === 'number' ? n : d);
    return P.HAIRTONES[Math.floor((v(f.nose, 0.5) * 7.3 + v(f.chin, 0.5) * 13.7 + v(f.brow, 0.5) * 17.9 + v(f.jaw, 0.5) * 23.3) * 10) % P.HAIRTONES.length];
  };

  /* The profile, facing right, in a 100 x 134 box. f holds four 0..1 shape values. */
  function face(f) {
    const b = f.brow * 1.6, nx = 78 + f.nose * 5, ny = 57 + f.nose * 1.5, cx = 72 + f.chin * 3.6, cy = 79.5, j = f.jaw * 2;
    return {
      front: `M46 17C56 17 65 22 68.5 31C70 36 ${71 + b} 40 ${71.5 + b} 43Q${71 + b} 45.5 70 47.5L${nx} ${ny}Q${nx + 0.6} ${ny + 2.6} 73 61Q72 62.6 74.5 65Q75.6 66.5 72.8 67.6Q75.2 68.8 74.2 70.8Q73.4 72.8 71.6 73.6Q71.4 76.6 ${cx} ${cy}Q${cx - 0.4} ${cy + 4} 67 ${84.5 + j * 0.6}`,
      rest: `Q62 ${86 + j * 0.7} 57.5 ${86.8 + j}C56.5 91 56.5 95 58 100C62 107 74 109 86 121L96 134L4 134C6 120 18 112 30 107C34 104 ${35 - j} 99 ${34.5 - j} 92C34 87 30 84 26 78C17 68 15 50 21 36C26 24 36 17 46 17Z`
    };
  }
  /* The garment: everything below a scooped neckline from the nape to the hollow of the throat. */
  const GARMENT = 'M58 100C62 107 74 109 86 121L96 134L4 134C6 120 18 112 30 107Q44 114 58 100Z';
  const NECKLINE = [[35.6, 109], [39.8, 109.3], [44, 108.8], [48.2, 107.2], [52.4, 104.8], [55.8, 102.1]];
  const CAP = '<path d="M67.5 28.5C62 13 30 9 18.5 34C12.5 50 15.5 68 25 80L31.5 76C27 66 27 50 34 40C44 30 58 31 67.5 28.5Z"/>';
  const dots = (list, fn) => list.map(fn).join('');
  const HAIRS = {
    bald: '',
    crop: CAP,
    bob: '<path d="M68.5 27.5C60 9 25 7 15 36C9 54 13 78 21 91L45 91C40 79 42 60 46 48C52 38 62 34 68.5 27.5Z"/>',
    long: '<path d="M68.5 27.5C60 8 23 6 13 38C5 62 7 100 11 126L41 119C38 100 40 70 46 50C52 38 62 34 68.5 27.5Z"/>',
    bun: CAP + '<circle cx="17.5" cy="31" r="11"/>',
    topknot: CAP + '<ellipse cx="41" cy="10.5" rx="9.5" ry="7.5"/>',
    ponytail: CAP + '<path d="M23 33C5 37 0 66 9 96C12 82 14 62 27 49Z"/>',
    curls: CAP + dots([[63, 22, 7], [53, 14, 8], [40, 11, 8.5], [27, 16, 8.5], [17.5, 27, 8], [13, 40, 8], [13, 54, 7.5], [16.5, 67, 7.5], [22, 78, 7]], c => `<circle cx="${c[0]}" cy="${c[1]}" r="${c[2]}"/>`),
    waves: '<path d="M68.5 27.5C60 8 22 5 12 38C8 52 14 60 9 72C5 84 12 92 8 104C6 112 9 120 10 126L40 119C36 104 44 96 40 84C37 74 44 66 44 56C46 46 60 36 68.5 27.5Z"/>',
    quiff: CAP + '<path d="M52 20C54 6 76 8 73 25C71 31 60 31 52 20Z"/>',
    braid: CAP + dots([[22, 78], [19.5, 87], [18, 96], [17, 105], [16.5, 114], [16, 123]], (c, i) => `<ellipse cx="${c[0]}" cy="${c[1]}" rx="${6 - i * 0.3}" ry="5.6"/>`),
    cloud: '<path d="M68.5 27.5C71 15 55 5.5 38 6.5C20 7.5 8.5 24 9.5 44C10 58 16 70 24.5 77L32 73C27 63 29 50 36 43C46 36 60 34 68.5 27.5Z"/>' +
      dots([[62, 13, 6.5], [51, 8.5, 7], [39, 7.5, 7.5], [27.5, 10.5, 7.5], [18, 18.5, 7.5], [12.5, 29.5, 7.5], [11, 42, 7], [13, 55, 7], [18.5, 67, 6.5]], c => `<circle cx="${c[0]}" cy="${c[1]}" r="${c[2]}"/>`)
  };
  /* A few carved strands, so that the larger heads of hair are not flat shapes. */
  const SWEEP = 'M62 25.5C48 21 32 26 25 44M56 30.5C45 30 36 38 31 51';
  const STRANDS = {
    crop: SWEEP, braid: SWEEP,
    bob: 'M60 22C42 20 26 34 23 58C22 70 24 82 28 89M52 31C40 38 35 56 35 74C35 82 37 87 38 90',
    long: 'M60 22C40 20 24 36 21 62C19 84 20 106 22 121M52 31C40 40 34 60 33 82C32 98 33 110 34 119',
    waves: 'M60 22C40 20 22 36 20 56C19 66 23 72 19 84C16 94 21 102 19 112M52 31C42 40 40 52 38 62C36 74 42 82 36 94C33 102 34 110 34 118',
    ponytail: SWEEP + 'M21 40C10 50 7 70 10 88', bun: SWEEP + 'M10.5 27.5C13 22 20 21 24.5 26', topknot: SWEEP + 'M34.5 8.5C38.5 5 45 6 47.5 10.5', quiff: SWEEP + 'M56 17C60 11 68 12 70 20'
  };

  P.svg = function (spec, opts) {
    opts = opts || {};
    const id = 'cm' + (++uid), f = Object.assign({ nose: 0.5, chin: 0.5, brow: 0.5, jaw: 0.5 }, spec.face || {}), tint = P.TINTS[spec.tint] || P.TINTS.slate, shape = face(f);
    const tone = TONES[P.hairTone(spec)], head = shape.front + shape.rest, u = n => 'url(#' + id + n + ')';
    let hair = HAIRS[spec.hair] != null ? HAIRS[spec.hair] : HAIRS.crop, dress = '', wear = '';
    if (spec.beard === 'short') hair += '<path d="M71.6 73.6Q79 80 74 88Q66 93 57 90.5L57.5 84Q66 84 71.6 73.6Z"/>';
    if (spec.beard === 'full') hair += '<path d="M71.6 72Q82 82 75 95Q66 104 55 97L56 84Q66 84 71.6 72Z"/>';
    if (spec.moustache) hair += '<path d="M72.5 63.2Q79.5 63.5 79.5 68.5Q75.5 66.6 72.2 67Z"/>';
    /* what is worn at the neck, drawn over the garment and under the hair */
    if (spec.neck === 'high') dress += '<path d="M56 87.5L64.5 92.5L62 103L33 101L33 90Z" fill="' + u('d') + '" stroke="#B9B1A1" stroke-opacity=".5" stroke-width=".6" stroke-linejoin="round"/>';
    if (spec.neck === 'collar') dress += '<path d="M58 100L63.4 109.6L54.6 107.4Z" fill="#f6f0e1" stroke="#8a7f6a" stroke-width=".4" stroke-linejoin="round"/><path d="M58.6 103Q58 113 66 125M54.8 106.6Q48 113 45 127" fill="none" stroke="#cfc6b3" stroke-opacity=".8" stroke-width=".9" stroke-linecap="round"/>';
    if (spec.neck === 'pearls') dress += dots(NECKLINE, c => `<circle cx="${c[0]}" cy="${c[1]}" r="1.75" fill="#fbf8ef" stroke="#7d735f" stroke-width=".45"/>`);
    if (spec.neck === 'brooch') dress += '<path d="M57 99.6L60.6 104.6L57 109.6L53.4 104.6Z" fill="' + u('j') + '" stroke="#4f4329" stroke-width=".5" stroke-linejoin="round"/><circle cx="57" cy="104.6" r="1" fill="#fbf3d6"/>';
    /* what is worn on the face */
    if (spec.glasses) wear += '<circle cx="64.5" cy="46.5" r="4.7" fill="#fff" fill-opacity=".3" stroke="#2b2418" stroke-width="1.15"/><path d="M59.8 46.2L43 48.5" fill="none" stroke="#2b2418" stroke-width="1.05" stroke-linecap="round"/>';
    if (spec.earring) wear += '<circle cx="45.6" cy="63.6" r="1.8" fill="' + u('j') + '" stroke="#4f4329" stroke-width=".5"/>';
    const place = 'translate(5 9.5) scale(.9)' + (spec.flip ? ' translate(100 0) scale(-1 1)' : '');
    return '<svg class="cameo" viewBox="0 0 100 130" ' + (opts.title ? 'role="img" aria-label="' + U.esc(opts.title) + '"' : 'aria-hidden="true"') + '>' +
      '<defs><radialGradient id="' + id + 'b" cx="60%" cy="34%" r="80%"><stop offset="0" stop-color="' + tint[0] + '"/><stop offset=".7" stop-color="' + tint[1] + '"/><stop offset="1" stop-color="#0b0c0b"/></radialGradient>' +
      '<radialGradient id="' + id + 'v"><stop offset=".66" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".62"/></radialGradient>' +
      '<linearGradient id="' + id + 'i" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8f3e6"/><stop offset=".5" stop-color="#E8DFCC"/><stop offset="1" stop-color="#c2b69d"/></linearGradient>' +
      '<linearGradient id="' + id + 'h" x1=".8" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="' + tone[0] + '"/><stop offset="1" stop-color="' + tone[1] + '"/></linearGradient>' +
      '<linearGradient id="' + id + 'd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3c423e"/><stop offset="1" stop-color="#141615"/></linearGradient>' +
      '<linearGradient id="' + id + 'j" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F1E4BC"/><stop offset=".5" stop-color="#B49B65"/><stop offset="1" stop-color="#7C6A42"/></linearGradient>' +
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F3E8C4"/><stop offset=".2" stop-color="#C9B27C"/><stop offset=".46" stop-color="#7C6A42"/><stop offset=".7" stop-color="#D8C491"/><stop offset="1" stop-color="#5E4F30"/></linearGradient>' +
      '<linearGradient id="' + id + 'r" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#B49B65"/><stop offset=".5" stop-color="#4f4329"/><stop offset="1" stop-color="#A38C5A"/></linearGradient>' +
      '<clipPath id="' + id + 'c"><ellipse cx="50" cy="65" rx="43" ry="58"/></clipPath></defs>' +
      '<ellipse cx="50" cy="65" rx="43" ry="58" fill="' + u('b') + '"/>' +
      '<g clip-path="' + u('c') + '"><g transform="' + place + '">' +
      '<path d="' + head + '" fill="#000" fill-opacity=".42" transform="translate(-1.6 2)"/>' +
      '<path d="' + head + '" fill="' + u('i') + '" stroke="#8a7f6a" stroke-opacity=".7" stroke-width=".6" stroke-linejoin="round"/>' +
      '<path d="M48.6 51.6C44.4 50.8 43.4 57.2 46.6 60.8" fill="none" stroke="#8a7f6a" stroke-opacity=".6" stroke-width=".8" stroke-linecap="round"/>' +
      '<path d="M67 85Q61 87 57.5 87.4C56.6 91 56.6 95 58 100L46 104C44 97 40 92 37 88C46 90.5 57 89.5 67 85Z" fill="#9b8f77" fill-opacity=".28"/>' +
      '<path d="' + GARMENT + '" fill="' + u('d') + '"/><path d="M30 107C18 112 6 120 4 134M58 100C62 107 74 109 86 121L96 134" fill="none" stroke="#B9B1A1" stroke-opacity=".38" stroke-width=".7"/>' + dress +
      (hair ? '<g fill="' + u('h') + '" stroke="' + tone[2] + '" stroke-opacity=".7" stroke-width=".55" stroke-linejoin="round">' + hair + '</g>' + (STRANDS[spec.hair in HAIRS ? spec.hair : 'crop'] ? '<path d="' + STRANDS[spec.hair in HAIRS ? spec.hair : 'crop'] + '" fill="none" stroke="' + tone[2] + '" stroke-opacity=".4" stroke-width=".7" stroke-linecap="round"/>' : '') : '') +
      '<circle cx="65.3" cy="46.3" r="1.1" fill="#3d382c" fill-opacity=".85"/><g fill="none" stroke-linecap="round"><path d="M61.7 45.7Q64.8 43.5 67.9 45.3" stroke="#57503f" stroke-opacity=".85" stroke-width=".9"/><path d="M62.6 47.6Q65 48.4 67 47.4" stroke="#6b6350" stroke-opacity=".4" stroke-width=".5"/><path d="M61.2 42.3Q65 40.3 68.8 41.6" stroke="' + tone[2] + '" stroke-opacity=".5" stroke-width="1.05"/><path d="M70.4 67.5L73.2 67.7" stroke="#8a7f6a" stroke-opacity=".7" stroke-width=".7"/></g>' + wear +
      '</g><ellipse cx="50" cy="65" rx="43" ry="58" fill="' + u('v') + '"/></g>' +
      '<ellipse cx="50" cy="65" rx="48" ry="63" fill="none" stroke="#17130a" stroke-width="1.2"/>' +
      '<ellipse cx="50" cy="65" rx="46" ry="61" fill="none" stroke="' + u('g') + '" stroke-width="3.5"/>' +
      '<ellipse cx="50" cy="65" rx="43.3" ry="58.3" fill="none" stroke="' + u('r') + '" stroke-width="2"/>' +
      '<ellipse cx="50" cy="65" rx="42.2" ry="57.2" fill="none" stroke="#000" stroke-opacity=".55" stroke-width=".9"/>' +
      '<ellipse cx="50" cy="65" rx="46.4" ry="61.4" fill="none" stroke="#FFF8E0" stroke-opacity=".7" stroke-width=".9" stroke-linecap="round" stroke-dasharray="46 293" stroke-dashoffset="-186"/></svg>';
  };

  P.random = function (r) {
    const beard = r() < 0.22 ? (r() < 0.5 ? 'short' : 'full') : null, hair = U.pick(P.HAIR, r);
    return {
      face: { nose: r(), chin: r(), brow: r(), jaw: r() }, hair, beard, moustache: !beard && r() < 0.1,
      glasses: r() < 0.25, earring: r() < 0.3, neck: U.pick(P.NECK, r), tint: U.pick(Object.keys(P.TINTS), r), flip: r() < 0.5
    };
  };
  /* Change exactly one visible feature. Returns { spec, what } where what names the change in plain words. */
  P.vary = function (spec, r) {
    const s = JSON.parse(JSON.stringify(spec)), kind = U.pick(['hair', 'glasses', 'neck', 'tint', 'flip', 'earring', 'beard'], r);
    if (kind === 'hair') { s.hair = U.pick(P.HAIR.filter(h => h !== spec.hair), r); return { spec: s, what: 'hair' }; }
    if (kind === 'glasses') { s.glasses = !spec.glasses; return { spec: s, what: 'spectacles' }; }
    if (kind === 'neck') { s.neck = U.pick(P.NECK.filter(n => n !== spec.neck), r); return { spec: s, what: 'collar' }; }
    if (kind === 'tint') { s.tint = U.pick(Object.keys(P.TINTS).filter(t => t !== spec.tint), r); return { spec: s, what: 'background' }; }
    if (kind === 'flip') { s.flip = !spec.flip; return { spec: s, what: 'direction' }; }
    if (kind === 'earring') { s.earring = !spec.earring; return { spec: s, what: 'earring' }; }
    s.beard = spec.beard ? null : 'short'; s.moustache = false; return { spec: s, what: 'beard' };
  };
})(typeof window !== 'undefined' ? window : globalThis);
