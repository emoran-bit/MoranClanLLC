/* The Castle: cameo portraits.
   Every contestant is a profile silhouette in a gilded oval: a period form that suits a game where nobody's identity is certain.
   portraits.svg(spec) returns SVG markup; portraits.random(rng) invents a spec; portraits.vary(spec, rng) changes one feature. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util;
  const P = C.portraits = {};
  let uid = 0;

  P.HAIR = ['crop', 'bald', 'bob', 'long', 'bun', 'topknot', 'ponytail', 'curls', 'waves', 'quiff', 'braid', 'cloud'];
  P.NECK = ['plain', 'collar', 'pearls', 'brooch', 'high'];
  P.TINTS = {
    burgundy: ['#7a2238', '#2a0a14'], forest: ['#2c6150', '#0b1d18'], slate: ['#4d5a70', '#141821'], umber: ['#73512e', '#20150a'],
    plum: ['#5b3561', '#1a0e1d'], teal: ['#2d6470', '#0a1c20'], ochre: ['#8f6f30', '#291e0a'], rose: ['#84414d', '#261118']
  };

  /* The profile, facing right, in a 100 x 130 box. f holds four 0..1 shape values. */
  function face(f) {
    const b = f.brow * 1.6, nx = 78 + f.nose * 5, ny = 57 + f.nose * 1.5, cx = 72 + f.chin * 3.6, cy = 79.5, j = f.jaw * 2;
    return {
      front: `M46 17C56 17 65 22 68.5 31C70 36 ${71 + b} 40 ${71.5 + b} 43Q${71 + b} 45.5 70 47.5L${nx} ${ny}Q${nx + 0.6} ${ny + 2.6} 73 61Q72 62.6 74.5 65Q75.6 66.5 72.8 67.6Q75.2 68.8 74.2 70.8Q73.4 72.8 71.6 73.6Q71.4 76.6 ${cx} ${cy}Q${cx - 0.4} ${cy + 4} 67 ${84.5 + j * 0.6}`,
      rest: `Q62 ${86 + j * 0.7} 57.5 ${86.8 + j}C56.5 91 56.5 95 58 100C62 107 74 109 86 121L96 134L4 134C6 120 18 112 30 107C34 104 ${35 - j} 99 ${34.5 - j} 92C34 87 30 84 26 78C17 68 15 50 21 36C26 24 36 17 46 17Z`
    };
  }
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
    cloud: '<circle cx="40" cy="38" r="31"/>'
  };

  P.svg = function (spec, opts) {
    opts = opts || {};
    const id = 'cm' + (++uid), f = Object.assign({ nose: 0.5, chin: 0.5, brow: 0.5, jaw: 0.5 }, spec.face || {}), tint = P.TINTS[spec.tint] || P.TINTS.slate, shape = face(f);
    let extra = HAIRS[spec.hair] != null ? HAIRS[spec.hair] : HAIRS.crop, line = '';
    if (spec.beard === 'short') extra += '<path d="M71.6 73.6Q79 80 74 88Q66 93 57 90.5L57.5 84Q66 84 71.6 73.6Z"/>';
    if (spec.beard === 'full') extra += '<path d="M71.6 72Q82 82 75 95Q66 104 55 97L56 84Q66 84 71.6 72Z"/>';
    if (spec.moustache) extra += '<path d="M72.5 63.2Q79.5 63.5 79.5 68.5Q75.5 66.6 72.2 67Z"/>';
    if (spec.neck === 'high') extra += '<path d="M56 88L64.5 92.5L62 102L34 100L33.5 90Z"/>';
    if (spec.glasses) line += '<circle cx="64.5" cy="46.5" r="4.7"/><path d="M59.8 46.2L43 48.5"/>';
    if (spec.earring) line += '<circle cx="42" cy="63.5" r="1.3" fill="#ecd296" stroke="none"/>';
    if (spec.neck === 'pearls') line += dots([[57, 101.5], [53, 104], [48.5, 105.5], [44, 106], [39.5, 105.5], [35.5, 104]], c => `<circle cx="${c[0]}" cy="${c[1]}" r="1.25" fill="#ecd296" stroke="none"/>`);
    if (spec.neck === 'collar') line += '<path d="M58.5 101Q57 112 66 124M58.5 101Q48 110 44 126"/>';
    if (spec.neck === 'brooch') line += '<path d="M58.5 101.5L61 105L58.5 108.5L56 105Z" fill="#ecd296" stroke="none"/>';
    const flip = 'translate(8 21.4) scale(.84)' + (spec.flip ? ' translate(100 0) scale(-1 1)' : '');
    return '<svg class="cameo" viewBox="0 0 100 130" ' + (opts.title ? 'role="img" aria-label="' + U.esc(opts.title) + '"' : 'aria-hidden="true"') + '>' +
      '<defs><radialGradient id="' + id + 'b" cx="62%" cy="36%" r="75%"><stop offset="0" stop-color="' + tint[0] + '"/><stop offset="1" stop-color="' + tint[1] + '"/></radialGradient>' +
      '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f1dca4"/><stop offset=".45" stop-color="#b08a44"/><stop offset=".7" stop-color="#e6cb8a"/><stop offset="1" stop-color="#7a6233"/></linearGradient>' +
      '<linearGradient id="' + id + 's" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1d1920"/><stop offset="1" stop-color="#070608"/></linearGradient>' +
      '<clipPath id="' + id + 'c"><ellipse cx="50" cy="65" rx="43" ry="58"/></clipPath></defs>' +
      '<ellipse cx="50" cy="65" rx="43" ry="58" fill="url(#' + id + 'b)"/>' +
      '<g clip-path="url(#' + id + 'c)"><g transform="' + flip + '"><g fill="url(#' + id + 's)"><path d="' + shape.front + shape.rest + '"/>' + extra + '</g>' +
      '<path d="' + shape.front + '" fill="none" stroke="#f3dfae" stroke-opacity=".5" stroke-width=".7" stroke-linecap="round"/>' +
      (line ? '<g fill="none" stroke="#ecd296" stroke-opacity=".85" stroke-width=".8" stroke-linecap="round" stroke-linejoin="round">' + line + '</g>' : '') + '</g></g>' +
      '<ellipse cx="50" cy="65" rx="43" ry="58" fill="none" stroke="#000" stroke-opacity=".5" stroke-width="5"/>' +
      '<ellipse cx="50" cy="65" rx="45" ry="60" fill="none" stroke="url(#' + id + 'g)" stroke-width="3.4"/>' +
      '<ellipse cx="50" cy="65" rx="47.4" ry="62.4" fill="none" stroke="#5c4a25" stroke-width=".8"/></svg>';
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
