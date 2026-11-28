/* House of Traitors: the contestant figure system (CASTLE.figure).
   A contestant's appearance is a small plain-JSON "look". From it this file draws one front-facing adult, about seven and
   a half heads tall, in five views (bust, standing, seated, seatedBack, token) that are all cut from the same geometry,
   so every view is plainly the same person in the same clothes.
   These are DRAWN STAND-INS. Each view is also a slot: when a character carries art.views[view], F.html shows that
   picture instead. Nothing here pretends to be a photograph or a likeness.
   Loads in the browser and in Node (the server validates looks with F.normalize). No DOM is touched in this file. */
(function (root) {
  'use strict';
  const C = root.CASTLE = root.CASTLE || {};
  const F = C.figure = {};
  F.VERSION = 1;
  F.VIEWS = ['bust', 'standing', 'seated', 'seatedBack', 'token'];
  F.EXPRESSIONS = ['neutral', 'thoughtful', 'surprised'];
  F.artBase = 'art/';

  /* ---------- small tools ---------- */
  const n = v => Math.round(v * 10) / 10;
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rgb = c => [1, 3, 5].map(i => parseInt(c.substr(i, 2), 16));
  const mix = (a, b, t) => { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const dk = (c, t) => mix(c, '#0d0b0a', t), lt = (c, t) => mix(c, '#fff4e0', t);
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  const NUM = /-?\d*\.?\d+/g;
  /* Paths are written as offsets from the centre line (x = 0), with M, L, C, Q and Z only.
     P places one on a side (s = 1 is the viewer's right, -1 the viewer's left). */
  function P(d, s) { let i = 0; s = s || 1; return d.replace(NUM, m => (i++ % 2 === 0) ? n(100 + s * +m) : n(+m)); }
  /* S takes the right half of a symmetric outline, from the top of the centre line to the bottom, and closes it with its mirror. */
  function S(d) {
    const segs = []; d.replace(/([MLCQ])([^MLCQZ]*)/g, (_, c, a) => { segs.push({ c, p: (a.match(NUM) || []).map(Number) }); return ''; });
    let out = segs.map(g => g.c + g.p.map((v, i) => i % 2 ? n(v) : n(100 + v)).join(' ')).join('');
    for (let k = segs.length - 1; k > 0; k--) {
      const g = segs[k], end = segs[k - 1].p.slice(-2), ctrl = g.p.slice(0, -2), all = [];
      for (let j = ctrl.length - 2; j >= 0; j -= 2) all.push(ctrl[j], ctrl[j + 1]);
      all.push(end[0], end[1]);
      out += g.c + all.map((v, i) => i % 2 ? n(v) : n(100 - v)).join(' ');
    }
    return out + 'Z';
  }
  const both = fn => fn(-1) + fn(1);

  /* ---------- the options ---------- */
  const BUILD = {
    slender: { label: 'Slender', sh: 43, ch: 33, wa: 27, hp: 33, lw: 0.9, nw: 10.4 },
    medium: { label: 'Medium', sh: 47, ch: 36, wa: 31, hp: 35, lw: 1, nw: 11.4 },
    broad: { label: 'Broad shoulders', sh: 54, ch: 41, wa: 34.5, hp: 36.5, lw: 1.08, nw: 13 },
    curved: { label: 'Curved', sh: 43.5, ch: 35, wa: 28, hp: 39.5, lw: 0.97, nw: 10.4, soft: 1 },
    full: { label: 'Full figure', sh: 48, ch: 41, wa: 39, hp: 45, lw: 1.14, nw: 12, soft: 1 },
    stocky: { label: 'Stocky', sh: 53, ch: 44, wa: 42.5, hp: 42.5, lw: 1.18, nw: 13.4 }
  };
  const HEIGHT = { short: { label: 'Shorter', k: 0.93 }, medium: { label: 'Middling', k: 0.985 }, tall: { label: 'Taller', k: 1.04 } };
  const SKIN = {
    s1: { label: 'Fair', c: '#f1d5c1' }, s2: { label: 'Light', c: '#e8c1a4' }, s3: { label: 'Light medium', c: '#dbab88' }, s4: { label: 'Medium', c: '#c9966d' },
    s5: { label: 'Tan', c: '#b07d55' }, s6: { label: 'Brown', c: '#93633f' }, s7: { label: 'Deep brown', c: '#724930' }, s8: { label: 'Deep', c: '#523424' }
  };
  const FACE = {
    oval: { label: 'Oval', tw: 20.8, cw: 20.6, jw: 16.6, jy: 66, cn: 7.6, cy: 78 },
    round: { label: 'Round', tw: 21.6, cw: 22, jw: 18.8, jy: 66.5, cn: 9.2, cy: 77.2 },
    square: { label: 'Square', tw: 21.4, cw: 21.5, jw: 19.6, jy: 68, cn: 10.6, cy: 77.8 },
    long: { label: 'Long', tw: 20, cw: 19.8, jw: 16, jy: 67.5, cn: 7.8, cy: 80 },
    heart: { label: 'Heart', tw: 21.6, cw: 20.8, jw: 15.4, jy: 65.5, cn: 6.4, cy: 78 },
    strong: { label: 'Strong jaw', tw: 21, cw: 21, jw: 18.8, jy: 68.6, cn: 9.6, cy: 79.4 }
  };
  const HAIRCOL = {
    black: { label: 'Black', c: '#1d1b1c' }, darkBrown: { label: 'Dark brown', c: '#35261d' }, brown: { label: 'Brown', c: '#573c2a' }, chestnut: { label: 'Chestnut', c: '#704229' },
    auburn: { label: 'Auburn', c: '#8a4526' }, ginger: { label: 'Ginger', c: '#b06a34' }, sandy: { label: 'Sandy', c: '#a4855a' }, blonde: { label: 'Blonde', c: '#cdae76' },
    saltPepper: { label: 'Salt and pepper', c: '#5f5c5a', streak: '#d7d4cd' }, grey: { label: 'Grey', c: '#8f8c87' }, silver: { label: 'Silver', c: '#c2c0ba' }, white: { label: 'White', c: '#e4e1da' }
  };
  const EYES = { brown: { label: 'Brown', c: '#5b3c26' }, dark: { label: 'Dark', c: '#30221a' }, hazel: { label: 'Hazel', c: '#7b6a3c' }, green: { label: 'Green', c: '#5e7457' }, blue: { label: 'Blue', c: '#62819a' }, grey: { label: 'Grey', c: '#7c868e' } };
  const BROWS = { soft: { label: 'Soft', th: 1.3, arch: 0.2, op: 0.78 }, straight: { label: 'Straight', th: 1.7, arch: -0.5, op: 0.9 }, arched: { label: 'Arched', th: 1.4, arch: 0.7, op: 0.88 }, heavy: { label: 'Heavy', th: 2.4, arch: 0.1, op: 0.95 } };
  const HAIRS = { crop: 'Short crop', parted: 'Side parting', swept: 'Swept back', thinning: 'Receding', bald: 'Bald', curlsShort: 'Close curls', curlsFull: 'Full curls', pixie: 'Pixie crop', bob: 'Bob', shoulder: 'Shoulder length', long: 'Long, straight', wavy: 'Long waves', bun: 'Bun', ponytail: 'Ponytail' };
  const FACIAL = { none: 'None', stubble: 'Stubble', moustache: 'Moustache', goatee: 'Goatee', shortBeard: 'Short beard', fullBeard: 'Full beard' };
  const GLASSES = { none: 'None', round: 'Round wire', rect: 'Rectangular', tortoise: 'Tortoiseshell', half: 'Half-rim reading' };
  const AGE = { younger: 'Younger adult', middle: 'Middle years', older: 'Older' };

  const fab = (c, pat) => ({ c, pat: pat || '' });
  const TWEED = fab('#7b6a4d', 'herring'), CHARCOAL = fab('#3b3d41'), WALK = fab('#6f6b4b', 'herring'), OILSKIN = fab('#9a8334');
  const EVERYDAY = [
    { id: 'tweed', label: 'Tweed jacket, cords', inner: { t: 'shirt', c: '#e7e0cf', tie: '#5c2f33' }, outer: { t: 'jacket', fab: TWEED, btn: '#3a2b1c' }, bottom: { t: 'trousers', fab: fab('#4b5039', 'cord') }, shoes: { t: 'shoe', c: '#5a3a26' } },
    { id: 'blazer', label: 'Navy blazer, flannels', inner: { t: 'shirt', c: '#d3dce4', open: 1 }, outer: { t: 'jacket', fab: fab('#242d3f'), btn: '#b49b65' }, bottom: { t: 'trousers', fab: fab('#77756f') }, shoes: { t: 'shoe', c: '#4a2c22' } },
    { id: 'suit', label: 'Charcoal three-piece suit', inner: { t: 'shirt', c: '#ece8de', tie: '#542C33' }, mid: { t: 'waistcoat', fab: CHARCOAL, btn: '#1e1f22' }, outer: { t: 'jacket', fab: CHARCOAL, btn: '#1e1f22' }, bottom: { t: 'trousers', fab: CHARCOAL }, shoes: { t: 'shoe', c: '#1b1816' } },
    { id: 'aran', label: 'Cream cable-knit, moleskins', inner: { t: 'crew', fab: fab('#e3d9c2', 'cable') }, bottom: { t: 'trousers', fab: fab('#5a4a3a') }, shoes: { t: 'boot', c: '#3c2a1e' } },
    { id: 'rollneck', label: 'Green roll-neck, tweed trousers', inner: { t: 'roll', fab: fab('#253B32', 'rib') }, bottom: { t: 'trousers', fab: fab('#6f6552', 'herring') }, shoes: { t: 'boot', c: '#2a1d16' } },
    { id: 'cardigan', label: 'Long cardigan, wool skirt', inner: { t: 'blouse', c: '#e9e1d0' }, outer: { t: 'cardigan', fab: fab('#b3a58a', 'rib'), btn: '#6d5c40' }, bottom: { t: 'skirt', fab: fab('#3d3a3a') }, shoes: { t: 'boot', c: '#2b1e18' } },
    { id: 'coat', label: 'Camel wool coat', inner: { t: 'roll', fab: fab('#201f20', 'rib') }, outer: { t: 'coat', fab: fab('#a98658'), btn: '#5a4228' }, bottom: { t: 'trousers', fab: fab('#33312f') }, shoes: { t: 'boot', c: '#1f1714' } },
    { id: 'dressOx', label: 'Oxblood wool dress', dress: { fab: fab('#5a2f37'), neck: 'round', hem: 404, belt: '#2a1418' }, shoes: { t: 'boot', c: '#1f1512' } },
    { id: 'dressGreen', label: 'Green velvet dress', dress: { fab: fab('#24392f', 'velvet'), neck: 'high', hem: 422 }, shoes: { t: 'shoe', c: '#17120f' } },
    { id: 'waistcoat', label: 'Tweed waistcoat, shirtsleeves', inner: { t: 'shirt', c: '#ebe6da', tie: '#253B32' }, mid: { t: 'waistcoat', fab: fab('#6b6350', 'herring'), btn: '#33291d' }, bottom: { t: 'trousers', fab: fab('#3f3a33') }, shoes: { t: 'shoe', c: '#4a2e20' } },
    { id: 'tartan', label: 'Fine knit, long tartan skirt', inner: { t: 'crew', fab: fab('#222826'), tuck: 1 }, bottom: { t: 'skirt', fab: fab('#2f4a3d', 'tartan') }, shoes: { t: 'boot', c: '#201714' } },
    { id: 'blouse', label: 'Silk blouse, wide trousers', inner: { t: 'blouse', c: '#e6dcc8', bow: 1 }, bottom: { t: 'wide', fab: fab('#2c2b2e') }, shoes: { t: 'shoe', c: '#1b1513' } },
    { id: 'fairisle', label: 'Fair Isle jumper, cords', inner: { t: 'crew', fab: fab('#3b4a5a'), yoke: '#d9cfb8', collar: '#e8e2d2' }, bottom: { t: 'trousers', fab: fab('#6a5540', 'cord') }, shoes: { t: 'boot', c: '#3b281c' } },
    { id: 'velvet', label: 'Velvet dinner jacket', inner: { t: 'shirt', c: '#efece4', bowtie: '#17151a' }, outer: { t: 'jacket', fab: fab('#4d2730', 'velvet'), lapel: 'shawl', lapelC: '#2a1418', btn: '#1b1014' }, bottom: { t: 'trousers', fab: fab('#1c1b1e') }, shoes: { t: 'shoe', c: '#121011' } }
  ];
  const MISSION = [
    { id: 'wax', label: 'Waxed field jacket, wellingtons', inner: { t: 'crew', fab: fab('#6a5a3e'), collar: '#d8d2c0' }, outer: { t: 'field', fab: fab('#414733'), collarC: '#5a4026' }, bottom: { t: 'trousers', fab: fab('#3b3a34') }, shoes: { t: 'wellie', c: '#2f3a2c' } },
    { id: 'gilet', label: 'Quilted gilet, checked shirt', inner: { t: 'shirt', c: '#d9d2bd', check: '#7a4a3a', open: 1 }, outer: { t: 'gilet', fab: fab('#253145', 'quilt') }, bottom: { t: 'trousers', fab: fab('#5b5140') }, shoes: { t: 'boot', c: '#3a271b' } },
    { id: 'fisher', label: 'Fisherman knit, waterproofs', inner: { t: 'crew', fab: fab('#e0d6bf', 'cable') }, mid: { t: 'bib', fab: OILSKIN }, bottom: { t: 'trousers', fab: OILSKIN }, shoes: { t: 'wellie', c: '#22241f' } },
    { id: 'tweeds', label: 'Walking tweeds, breeks', inner: { t: 'shirt', c: '#dcd5bf', check: '#5d6a4a', tie: '#4a5236' }, outer: { t: 'jacket', fab: WALK, btn: '#3a3320', high: 1 }, bottom: { t: 'breeks', fab: WALK, sock: '#5a3a2e' }, shoes: { t: 'boot', c: '#4a3020' } },
    { id: 'shell', label: 'Rain jacket, walking trousers', inner: { t: 'roll', fab: fab('#4b4a48') }, outer: { t: 'shell', fab: fab('#2f4a55') }, bottom: { t: 'trousers', fab: fab('#44443f') }, shoes: { t: 'boot', c: '#2b211b' } }
  ];
  const byId = list => list.reduce((m, o) => { m[o.id] = o; return m; }, {});
  const OUTFIT = byId(EVERYDAY), MOUTFIT = byId(MISSION);
  const opt = (map, lab) => Object.keys(map).map(id => ({ id, label: lab ? lab(map[id]) : map[id].label }));
  F.OPTIONS = {
    build: opt(BUILD), height: opt(HEIGHT), skin: opt(SKIN), face: opt(FACE), hair: opt(HAIRS, v => v), hairColor: opt(HAIRCOL), eyes: opt(EYES), brows: opt(BROWS),
    facialHair: opt(FACIAL, v => v), glasses: opt(GLASSES, v => v), age: opt(AGE, v => v),
    outfit: EVERYDAY.map(o => ({ id: o.id, label: o.label })), missionOutfit: MISSION.map(o => ({ id: o.id, label: o.label }))
  };
  /* Colours the studio may show as swatches. Presentation only. */
  F.SWATCH = { skin: Object.keys(SKIN).reduce((m, k) => { m[k] = SKIN[k].c; return m; }, {}), hairColor: Object.keys(HAIRCOL).reduce((m, k) => { m[k] = HAIRCOL[k].c; return m; }, {}), eyes: Object.keys(EYES).reduce((m, k) => { m[k] = EYES[k].c; return m; }, {}) };
  const KEYS = ['build', 'height', 'skin', 'face', 'hair', 'hairColor', 'eyes', 'brows', 'facialHair', 'glasses', 'age', 'outfit', 'missionOutfit'];
  const DEFAULT = { build: 'medium', height: 'medium', skin: 's3', face: 'oval', hair: 'crop', hairColor: 'brown', eyes: 'brown', brows: 'soft', facialHair: 'none', glasses: 'none', age: 'middle', outfit: 'tweed', missionOutfit: 'wax' };
  const ALLOWED = KEYS.reduce((m, k) => { m[k] = F.OPTIONS[k].map(o => o.id); return m; }, {});

  F.normalize = function (look) {
    const out = { v: F.VERSION };
    for (const k of KEYS) {
      let v; try { v = look && typeof look === 'object' ? look[k] : undefined; } catch (e) { v = undefined; }
      out[k] = (typeof v === 'string' && ALLOWED[k].indexOf(v) >= 0) ? v : DEFAULT[k];
    }
    return out;
  };
  F.random = function (rng) {
    const r = typeof rng === 'function' ? rng : Math.random, pick = a => a[Math.min(a.length - 1, Math.floor(r() * a.length))], L = { v: F.VERSION };
    for (const k of KEYS) L[k] = pick(ALLOWED[k]);
    if (r() < 0.62) L.facialHair = 'none';
    if (r() < 0.6) L.glasses = 'none';
    if (L.age === 'older' && r() < 0.75) L.hairColor = pick(['grey', 'silver', 'white', 'saltPepper']);
    if (L.age === 'younger' && r() < 0.85) L.hairColor = pick(['black', 'darkBrown', 'brown', 'chestnut', 'auburn', 'ginger', 'sandy', 'blonde']);
    return F.normalize(L);
  };
  F.key = function (character) {
    const c = character || {};
    return hash(String(c.id == null ? '' : c.id) + '|' + String(c.v == null ? '' : c.v) + '|' + JSON.stringify(F.normalize(c.look)));
  };

  const pre = (label, o) => ({ label, look: F.normalize(o) });
  F.PRESETS = [
    pre('Silver hair, tweed jacket', { build: 'medium', height: 'tall', skin: 's2', face: 'long', hair: 'swept', hairColor: 'silver', eyes: 'blue', brows: 'straight', facialHair: 'none', glasses: 'round', age: 'older', outfit: 'tweed', missionOutfit: 'tweeds' }),
    pre('Dark bob, oxblood dress', { build: 'curved', height: 'medium', skin: 's3', face: 'oval', hair: 'bob', hairColor: 'darkBrown', eyes: 'brown', brows: 'arched', age: 'middle', outfit: 'dressOx', missionOutfit: 'wax' }),
    pre('Close curls, navy blazer', { build: 'broad', height: 'tall', skin: 's7', face: 'strong', hair: 'curlsShort', hairColor: 'black', eyes: 'dark', brows: 'heavy', facialHair: 'shortBeard', age: 'middle', outfit: 'blazer', missionOutfit: 'gilet' }),
    pre('Grey bun, long cardigan', { build: 'full', height: 'short', skin: 's2', face: 'round', hair: 'bun', hairColor: 'grey', eyes: 'grey', brows: 'soft', glasses: 'half', age: 'older', outfit: 'cardigan', missionOutfit: 'shell' }),
    pre('Auburn waves, green velvet', { build: 'slender', height: 'medium', skin: 's1', face: 'heart', hair: 'wavy', hairColor: 'auburn', eyes: 'green', brows: 'arched', age: 'younger', outfit: 'dressGreen', missionOutfit: 'wax' }),
    pre('Salt-and-pepper beard, cable knit', { build: 'stocky', height: 'medium', skin: 's4', face: 'square', hair: 'crop', hairColor: 'saltPepper', eyes: 'hazel', brows: 'heavy', facialHair: 'fullBeard', age: 'middle', outfit: 'aran', missionOutfit: 'fisher' }),
    pre('Full curls, camel coat', { build: 'curved', height: 'tall', skin: 's6', face: 'oval', hair: 'curlsFull', hairColor: 'black', eyes: 'dark', brows: 'soft', age: 'younger', outfit: 'coat', missionOutfit: 'shell' }),
    pre('Bald, charcoal three-piece', { build: 'broad', height: 'medium', skin: 's5', face: 'strong', hair: 'bald', hairColor: 'black', eyes: 'brown', brows: 'straight', facialHair: 'goatee', glasses: 'rect', age: 'middle', outfit: 'suit', missionOutfit: 'wax' }),
    pre('White hair, tartan skirt', { build: 'slender', height: 'short', skin: 's1', face: 'oval', hair: 'shoulder', hairColor: 'white', eyes: 'blue', brows: 'soft', glasses: 'round', age: 'older', outfit: 'tartan', missionOutfit: 'tweeds' }),
    pre('Black ponytail, silk blouse', { build: 'medium', height: 'medium', skin: 's4', face: 'heart', hair: 'ponytail', hairColor: 'black', eyes: 'dark', brows: 'straight', age: 'younger', outfit: 'blouse', missionOutfit: 'gilet' }),
    pre('Ginger parting, Fair Isle jumper', { build: 'slender', height: 'tall', skin: 's1', face: 'long', hair: 'parted', hairColor: 'ginger', eyes: 'green', brows: 'soft', facialHair: 'stubble', age: 'younger', outfit: 'fairisle', missionOutfit: 'fisher' }),
    pre('Receding grey, tweed waistcoat', { build: 'stocky', height: 'short', skin: 's3', face: 'round', hair: 'thinning', hairColor: 'grey', eyes: 'brown', brows: 'heavy', facialHair: 'moustache', glasses: 'tortoise', age: 'older', outfit: 'waistcoat', missionOutfit: 'tweeds' }),
    pre('Long dark hair, green roll-neck', { build: 'medium', height: 'medium', skin: 's5', face: 'oval', hair: 'long', hairColor: 'darkBrown', eyes: 'brown', brows: 'arched', age: 'middle', outfit: 'rollneck', missionOutfit: 'shell' }),
    pre('Silver pixie crop, velvet jacket', { build: 'medium', height: 'tall', skin: 's8', face: 'heart', hair: 'pixie', hairColor: 'silver', eyes: 'dark', brows: 'arched', glasses: 'tortoise', age: 'older', outfit: 'velvet', missionOutfit: 'gilet' }),
    pre('Sandy hair, navy blazer', { build: 'full', height: 'tall', skin: 's2', face: 'square', hair: 'parted', hairColor: 'sandy', eyes: 'blue', brows: 'straight', age: 'middle', outfit: 'blazer', missionOutfit: 'wax' }),
    pre('Chestnut bob, tweed jacket', { build: 'full', height: 'medium', skin: 's6', face: 'round', hair: 'bob', hairColor: 'chestnut', eyes: 'hazel', brows: 'soft', age: 'middle', outfit: 'tweed', missionOutfit: 'fisher' })
  ].map((p, i) => ({ id: 'p' + String(i + 1).padStart(2, '0'), label: p.label, look: p.look }));

  /* ---------- the drawing ---------- */
  function context(L, view, expr, which) {
    const p = 'f' + hash(JSON.stringify(L) + view + expr + which);
    const skin = SKIN[L.skin].c, deep = rgb(skin)[0] < 150;
    const hc = HAIRCOL[L.hairColor];
    const cx = {
      p, L, view, simple: view === 'token', defs: [], pats: {},
      B: BUILD[L.build], Fc: FACE[L.face],
      skin, skinSh: mix(skin, deep ? '#1c0d0a' : '#7a3a2a', deep ? 0.42 : 0.3), skinLt: lt(skin, deep ? 0.16 : 0.3), lip: mix(skin, deep ? '#5a2226' : '#a04a4c', 0.42),
      hair: hc.c, hairD: dk(hc.c, 0.42), hairL: hc.streak || lt(hc.c, 0.3), streak: !!hc.streak,
      pat(f) {
        const k = f.pat + f.c; if (this.pats[k]) return this.pats[k];
        const id = p + 'k' + Object.keys(this.pats).length, d = dk(f.c, 0.4), l = lt(f.c, 0.28); let s = '';
        if (f.pat === 'herring') s = `<pattern id="${id}" width="3.2" height="3.6" patternUnits="userSpaceOnUse"><path d="M0 0L1.6 1.8L3.2 0M0 1.8L1.6 3.6L3.2 1.8" stroke="${l}" stroke-width=".32" stroke-opacity=".42" fill="none"/><path d="M0 .9L1.6 2.7L3.2 .9" stroke="${d}" stroke-width=".34" stroke-opacity=".5" fill="none"/><path d="M1.6 0V3.6" stroke="${d}" stroke-width=".25" stroke-opacity=".3"/></pattern>`;
        else if (f.pat === 'cord') s = `<pattern id="${id}" width="2.4" height="8" patternUnits="userSpaceOnUse"><path d="M.6 0V8" stroke="${d}" stroke-width=".5" stroke-opacity=".5"/><path d="M1.7 0V8" stroke="${l}" stroke-width=".4" stroke-opacity=".3"/></pattern>`;
        else if (f.pat === 'rib') s = `<pattern id="${id}" width="2.8" height="8" patternUnits="userSpaceOnUse"><path d="M.7 0V8" stroke="${d}" stroke-width=".55" stroke-opacity=".42"/><path d="M2 0V8" stroke="${l}" stroke-width=".4" stroke-opacity=".22"/></pattern>`;
        else if (f.pat === 'cable') s = `<pattern id="${id}" width="13" height="9" patternUnits="userSpaceOnUse"><path d="M1.2 0V9M2.6 0V9M10.4 0V9M11.8 0V9" stroke="${d}" stroke-width=".45" stroke-opacity=".4"/><path d="M4.4 0C4.4 3 8.6 3 8.6 4.5C8.6 6 4.4 6 4.4 9M8.6 0C8.6 3 4.4 3 4.4 4.5C4.4 6 8.6 6 8.6 9" stroke="${d}" stroke-width=".7" stroke-opacity=".5" fill="none"/><path d="M5.4 0C5.4 2.6 9.4 3 9.4 4.5" stroke="${l}" stroke-width=".5" stroke-opacity=".6" fill="none"/></pattern>`;
        else if (f.pat === 'quilt') s = `<pattern id="${id}" width="13" height="13" patternUnits="userSpaceOnUse"><path d="M0 6.5L6.5 0L13 6.5L6.5 13Z" stroke="${d}" stroke-width=".6" stroke-opacity=".7" fill="none"/><path d="M.8 6.5L6.5 .8" stroke="${l}" stroke-width=".5" stroke-opacity=".28" fill="none"/></pattern>`;
        else if (f.pat === 'tartan') s = `<pattern id="${id}" width="26" height="26" patternUnits="userSpaceOnUse"><path d="M0 0H9V26H0ZM0 0H26V9H0Z" fill="#101c26" fill-opacity=".42"/><path d="M15 0H19V26H15ZM0 15H26V19H0Z" fill="#542C33" fill-opacity=".5"/><path d="M12 0V26M0 12H26" stroke="#d8c491" stroke-width=".7" stroke-opacity=".55"/><path d="M22.5 0V26M0 22.5H26" stroke="#0c0e0d" stroke-width=".8" stroke-opacity=".5"/></pattern>`;
        else if (f.pat === 'velvet') s = `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="52" y1="0" x2="148" y2="40"><stop offset="0" stop-color="${l}" stop-opacity="0"/><stop offset=".3" stop-color="${l}" stop-opacity=".34"/><stop offset=".46" stop-color="${l}" stop-opacity="0"/><stop offset=".7" stop-color="${l}" stop-opacity=".2"/><stop offset=".86" stop-color="#000" stop-opacity=".2"/></linearGradient>`;
        else if (f.pat === 'check') s = `<pattern id="${id}" width="7" height="7" patternUnits="userSpaceOnUse"><path d="M1.5 0V7M0 1.5H7" stroke="${f.pc}" stroke-width="1" stroke-opacity=".55"/><path d="M5 0V7M0 5H7" stroke="${dk(f.pc, 0.3)}" stroke-width=".45" stroke-opacity=".6"/></pattern>`;
        else if (f.pat === 'fair') s = `<pattern id="${id}" width="8" height="26" patternUnits="userSpaceOnUse"><path d="M0 4L2 2L4 4L6 2L8 4" stroke="#542C33" stroke-width="1.1" fill="none"/><path d="M0 9H8" stroke="#253B32" stroke-width="1.6"/><path d="M0 15L4 11.5L8 15L4 18.5Z" fill="#253B32"/><path d="M0 21H8" stroke="#542C33" stroke-width="1.2"/><path d="M0 24.5L2 23L4 24.5L6 23L8 24.5" stroke="#B49B65" stroke-width=".9" fill="none"/></pattern>`;
        this.defs.push(s); return (this.pats[k] = 'url(#' + id + ')');
      }
    };
    return cx;
  }
  /* A piece of cloth: flat colour, a weave if it has one, then the light. sh: t (torso), c (limb), v (lying forearm), '' (none). */
  function cloth(cx, d, f, sh, extra) {
    let o = `<path d="${d}" fill="${f.c}" stroke="${dk(f.c, 0.5)}" stroke-width=".7" stroke-linejoin="round"${extra || ''}/>`;
    if (f.pat && !cx.simple) o += `<path d="${d}" fill="${cx.pat(f)}"/>`;
    if (sh) o += `<path d="${d}" fill="url(#${cx.p}${sh})"/>`;
    return o;
  }
  const line = (d, c, w, op) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"${op != null ? ` stroke-opacity="${op}"` : ''}/>`;
  const shade = (d, op, c) => `<path d="${d}" fill="${c || '#000'}" fill-opacity="${op}"/>`;
  const dot = (x, y, r, c, op) => `<circle cx="${n(100 + x)}" cy="${n(y)}" r="${r}" fill="${c}"${op != null ? ` fill-opacity="${op}"` : ''}/>`;

  function baseDefs(cx) {
    const p = cx.p, s = cx.skinSh;
    return `<linearGradient id="${p}t" gradientUnits="userSpaceOnUse" x1="38" y1="0" x2="162" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".3"/><stop offset=".2" stop-color="#000" stop-opacity=".06"/><stop offset=".36" stop-color="#fff" stop-opacity=".09"/><stop offset=".56" stop-color="#000" stop-opacity=".02"/><stop offset=".82" stop-color="#000" stop-opacity=".2"/><stop offset="1" stop-color="#000" stop-opacity=".4"/></linearGradient>` +
      `<linearGradient id="${p}c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".26"/><stop offset=".3" stop-color="#fff" stop-opacity=".1"/><stop offset=".55" stop-color="#000" stop-opacity=".03"/><stop offset="1" stop-color="#000" stop-opacity=".36"/></linearGradient>` +
      `<linearGradient id="${p}v" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".1"/><stop offset=".45" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".34"/></linearGradient>` +
      `<linearGradient id="${p}s" gradientUnits="userSpaceOnUse" x1="76" y1="30" x2="124" y2="44"><stop offset="0" stop-color="${s}" stop-opacity=".2"/><stop offset=".22" stop-color="${cx.skinLt}" stop-opacity=".3"/><stop offset=".5" stop-color="${s}" stop-opacity="0"/><stop offset=".8" stop-color="${s}" stop-opacity=".34"/><stop offset="1" stop-color="${s}" stop-opacity=".62"/></linearGradient>` +
      `<radialGradient id="${p}o"><stop offset="0" stop-color="${s}" stop-opacity=".34"/><stop offset=".6" stop-color="${s}" stop-opacity=".16"/><stop offset="1" stop-color="${s}" stop-opacity="0"/></radialGradient><radialGradient id="${p}b"><stop offset="0" stop-color="${mix(cx.skin, '#b0484a', 0.55)}" stop-opacity=".2"/><stop offset="1" stop-color="${mix(cx.skin, '#b0484a', 0.55)}" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="${p}g" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".6"/><stop offset=".6" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`;
  }

  /* ----- head ----- */
  function headOutline(f) {
    return `M0 18C13 18 ${f.tw} 25 ${f.tw} 39C${f.tw} 46 ${f.cw + 0.4} 52 ${f.cw - 0.6} 57.5C${f.cw - 1.5} 61.5 ${f.jw + 1.2} ${f.jy - 3} ${f.jw} ${f.jy}C${f.jw - 2.5} ${f.jy + 5.5} ${f.cn + 4} ${f.cy - 1.4} ${f.cn} ${f.cy - 0.3}C${f.cn - 3} ${f.cy + 0.4} 3 ${f.cy + 0.5} 0 ${f.cy + 0.5}`;
  }
  const EXPR = {
    neutral: { open: 1, gx: 0, gy: 0, brow: 0, tilt: 0, mouth: 'rest' },
    thoughtful: { open: 0.9, gx: 1, gy: -0.4, brow: 0.1, tilt: 1, mouth: 'pressed' },
    surprised: { open: 1.42, gx: 0, gy: 0.1, brow: 2.1, tilt: 0, mouth: 'open' }
  };
  function eye(cx, s, E, idx) {
    const o = E.open, up = 49 - 2.3 * o, lo = 49 + 1.55 * o, id = cx.p + 'e' + idx;
    const almond = P(`M5.6 49.5C7.2 ${up} 11.4 ${up - 0.3} 13.9 48.7C12 ${lo} 8 ${lo + 0.1} 5.6 49.5Z`, s);
    const ix = n(100 + s * 9.75 + E.gx), iy = n(48.55 + E.gy), ic = EYES[cx.L.eyes].c, lash = dk(cx.skinSh, 0.62);
    let h = `<clipPath id="${id}"><path d="${almond}"/></clipPath><path d="${almond}" fill="${mix('#efe8de', cx.skin, 0.12)}"/>`;
    h += `<g clip-path="url(#${id})"><circle cx="${ix}" cy="${iy}" r="2.15" fill="${ic}"/><circle cx="${ix}" cy="${iy}" r="2.15" fill="none" stroke="${dk(ic, 0.55)}" stroke-width=".55"/><circle cx="${ix}" cy="${iy}" r=".95" fill="#120d0b"/><circle cx="${n(ix - 0.8)}" cy="${n(iy - 0.8)}" r=".42" fill="#fff" fill-opacity=".6"/>` +
      shade(P(`M5 49.6C7 ${up - 0.2} 11.6 ${up - 0.6} 14.3 48.5L14.3 ${up + 1.3}C11 ${up + 0.5} 8 ${up + 0.9} 5 ${up + 2.6}Z`, s), 0.2) + '</g>';
    h += line(P(`M4.9 49.7C7 ${up} 11.6 ${up - 0.35} 14.4 48.5`, s), lash, 0.85) + line(P(`M14.1 48.6C12 ${lo} 8 ${lo + 0.1} 5.6 49.7`, s), cx.skinSh, 0.4, 0.8);
    h += line(P(`M5.4 ${47.6 - 1.4 * o}C8 ${up - 2} 11.6 ${up - 2.1} 14.6 ${47.2 - 0.6 * o}`, s), cx.skinSh, 0.45, 0.6);
    /* the lid that closes for a blink */
    h += `<g class="fg-lid" opacity="0"><path d="${P(`M4.9 49.6C7 ${up - 0.6} 11.6 ${up - 0.9} 14.4 48.5C12 ${lo + 0.4} 8 ${lo + 0.5} 4.9 49.6Z`, s)}" fill="${mix(cx.skin, cx.skinSh, 0.3)}"/>${line(P(`M5.2 49.9C8 ${lo + 0.3} 12 ${lo + 0.2} 14.2 48.9`, s), lash, 0.7)}</g>`;
    return h;
  }
  function brow(cx, s, E, col) {
    const b = BROWS[cx.L.brows], th = b.th, lift = E.brow + (E.tilt && s < 0 ? 1.2 : 0), inner = E.tilt && s > 0 ? 0.3 : 0;
    const iy = 43.9 - lift * 0.8 + inner, py = 42.7 - b.arch - lift, ty = 44.2 - lift * 0.55 + (cx.L.age === 'older' ? 0.4 : 0);
    return `<path d="${P(`M4.4 ${iy}C6.6 ${iy - 1.5} 8.6 ${py - 0.2} 10.8 ${py}Q13.6 ${py + 0.2} 16 ${ty}Q13 ${py + th * 0.75 + 0.3} 10.4 ${py + th}C8 ${py + th + 0.1} 6 ${iy + th - 0.3} 4.5 ${iy + th}Z`, s)}" fill="${col}" fill-opacity="${b.op}"/>`;
  }
  function face(cx, expr) {
    const f = cx.Fc, L = cx.L, E = EXPR[expr] || EXPR.neutral, sk = cx.skin, sh = cx.skinSh, old = L.age === 'older', mid = L.age === 'middle';
    const head = S(headOutline(f));
    let h = '';
    /* ears sit behind the face */
    h += both(s => `<path d="${P(`M${f.tw - 0.8} 44.5C${f.tw + 3.2} 42.5 ${f.tw + 4} 48 ${f.tw + 3} 53C${f.tw + 2.3} 57 ${f.tw + 0.6} 59.5 ${f.cw - 1.4} 58Z`, s)}" fill="${mix(sk, sh, s > 0 ? 0.42 : 0.2)}" stroke="${sh}" stroke-width=".4"/>` + line(P(`M${f.tw + 1} 47C${f.tw + 2.4} 47.5 ${f.tw + 2.2} 52 ${f.tw + 0.8} 54.5`, s), sh, 0.4, 0.7));
    h += `<path d="${head}" fill="${sk}"/><path d="${head}" fill="url(#${cx.p}s)"/>`;
    if (cx.simple) {
      h += both(s => dot(s * 9.6, 49, 2, '#1a1310', 0.85));
      return h + facialHair(cx, f) + `<path d="${head}" fill="none" stroke="${sh}" stroke-width=".8" stroke-opacity=".6"/>`;
    }
    /* the planes of the face: sockets, cheeks, temple */
    h += both(s => `<ellipse cx="${n(100 + s * 9.6)}" cy="47.4" rx="8.4" ry="5.6" fill="url(#${cx.p}o)" fill-opacity="${s > 0 ? 1 : 0.7}"/>`);
    h += both(s => `<ellipse cx="${n(100 + s * 12.6)}" cy="59.4" rx="7" ry="5.4" fill="url(#${cx.p}b)"/>`);
    h += shade(P(`M-3 ${f.cy - 6.4}Q0 ${f.cy - 4.8} 3 ${f.cy - 6.4}Q0 ${f.cy - 5.6} -3 ${f.cy - 6.4}Z`), 0.28, sh);
    h += `<ellipse cx="96.5" cy="31" rx="9" ry="5" fill="${cx.skinLt}" fill-opacity=".2"/><ellipse cx="99" cy="${n(f.cy - 3)}" rx="3.6" ry="2" fill="${cx.skinLt}" fill-opacity=".16"/>`;
    /* age */
    if (mid || old) {
      const a = old ? 0.5 : 0.24;
      h += both(s => line(P(`M5.6 61.4C7.6 63.4 8.6 65.6 8.4 68`, s), sh, 0.5, a) + line(P(`M5.4 52.4C8 53.8 11.4 53.8 13.8 52.4`, s), sh, 0.45, a * 0.9));
      if (old) {
        h += both(s => line(P(`M15.6 47.2L17.6 46.3M15.8 48.6L18 48.8M15.5 50L17.4 51.1`, s), sh, 0.35, 0.5) + line(P(`M7.6 70.6C8.2 72.4 8 74 7.2 75.4`, s), sh, 0.45, 0.4) + shade(P(`M5.6 52.6C8 54.6 11.6 54.6 14 52.6C11.6 55.8 8 55.8 5.6 52.6Z`, s), 0.16, sh));
        h += line(P('M-10.5 33.2C-4 32 4 32 10.5 33.2'), sh, 0.4, 0.34) + line(P('M-8.5 36.6C-3 35.6 3 35.6 8.5 36.6'), sh, 0.4, 0.28) + line(P('M-1.3 42.2L-1 45.2M1.4 42.4L1.2 45'), sh, 0.35, 0.36);
      }
    }
    /* nose */
    h += shade(P('M1.6 46.5C2.8 51 3.8 55.5 4.9 58.8C4.2 60.4 2.6 60.6 1.9 59.6C1.5 55 1.2 50 1.6 46.5Z'), 0.2, sh);
    h += `<ellipse cx="99.5" cy="58.4" rx="1.8" ry="1.3" fill="${cx.skinLt}" fill-opacity=".3"/>`;
    h += both(s => line(P('M4.3 61.3C5.6 60.6 5.6 58.4 4.2 57.4', s), sh, 0.5, 0.75) + `<ellipse cx="${n(100 + s * 2.3)}" cy="61.5" rx="1.25" ry=".6" fill="${dk(sh, 0.45)}" fill-opacity=".7"/>`);
    h += shade(P('M-4.6 61.6Q0 64.2 4.6 61.6Q0 63 -4.6 61.6Z'), 0.3, sh);
    h += line(P('M-1.8 61.6Q0 62.6 1.8 61.6'), sh, 0.4, 0.6);
    /* eyes and brows */
    const browC = /grey|silver|white/.test(L.hairColor) ? mix(cx.hair, '#4a4642', 0.45) : (L.hairColor === 'blonde' || L.hairColor === 'sandy' || L.hairColor === 'ginger' ? dk(cx.hair, 0.3) : dk(cx.hair, 0.12));
    h += eye(cx, -1, E, 0) + eye(cx, 1, E, 1) + brow(cx, -1, E, browC) + brow(cx, 1, E, browC);
    h += facialHair(cx, f);
    /* mouth */
    const my = 68.3, mw = old ? 6 : 6.3, lh = old ? 0.8 : 1, lipU = mix(cx.lip, sh, 0.3), lipL = cx.lip, ml = dk(cx.lip, 0.6);
    if (E.mouth === 'open') {
      h += `<path d="${P(`M-${mw - 0.6} ${my + 0.4}C-3 ${my - 0.4} 3 ${my - 0.4} ${mw - 0.6} ${my + 0.4}C3.4 ${my + 3.6} -3.4 ${my + 3.6} -${mw - 0.6} ${my + 0.4}Z`)}" fill="#2a1312"/>`;
      h += `<path d="${P(`M-3.6 ${my + 0.1}Q0 ${my + 1.1} 3.6 ${my + 0.1}Q0 ${my - 0.3} -3.6 ${my + 0.1}Z`)}" fill="#e9e2d6" fill-opacity=".85"/>`;
      h += `<path d="${P(`M-${mw - 0.4} ${my + 0.4}C-4 ${my - 1.5} -1.6 ${my - 2} 0 ${my - 1.4}C1.6 ${my - 2} 4 ${my - 1.5} ${mw - 0.4} ${my + 0.4}C3 ${my - 0.3} -3 ${my - 0.3} -${mw - 0.4} ${my + 0.4}Z`)}" fill="${lipU}"/>`;
      h += `<path d="${P(`M-${mw - 1} ${my + 1.2}C-3.6 ${my + 3.4} 3.6 ${my + 3.4} ${mw - 1} ${my + 1.2}C4 ${my + 5.6 * lh} -4 ${my + 5.6 * lh} -${mw - 1} ${my + 1.2}Z`)}" fill="${lipL}"/>`;
      h += shade(P(`M-4 ${my + 6.2}Q0 ${my + 7.6} 4 ${my + 6.2}Q0 ${my + 6.8} -4 ${my + 6.2}Z`), 0.26, sh);
    } else {
      const pr = E.mouth === 'pressed', k = pr ? 0.7 : 1, ly = pr ? -0.35 : 0, ry = pr ? 0.25 : -0.15, w2 = pr ? mw - 0.5 : mw;
      h += `<path d="${P(`M-${w2} ${my + ly}C-4 ${my - 1.5 * k} -1.6 ${my - 1.9 * k} 0 ${my - 1.3 * k}C1.6 ${my - 1.9 * k} 4 ${my - 1.5 * k} ${w2} ${my + ry}C3 ${my + 0.75} -3 ${my + 0.75} -${w2} ${my + ly}Z`)}" fill="${lipU}"/>`;
      h += `<path d="${P(`M-${w2 - 0.8} ${my + 0.35 + ly}C-3 ${my + 0.95} 3 ${my + 0.95} ${w2 - 0.8} ${my + 0.3 + ry}C4 ${my + 3.4 * lh * k} -4 ${my + 3.4 * lh * k} -${w2 - 0.8} ${my + 0.35 + ly}Z`)}" fill="${lipL}"/>`;
      h += `<ellipse cx="99" cy="${n(my + 1.7 * k)}" rx="2.2" ry=".7" fill="${cx.skinLt}" fill-opacity=".22"/>`;
      h += line(P(`M-${w2 + 0.3} ${my + ly - 0.1}C-3 ${my + 0.85} 3 ${my + 0.85} ${w2 + 0.3} ${my + ry - 0.1}`), ml, 0.55, 0.9);
      h += shade(P(`M-4 ${my + 4.2 * k}Q0 ${my + 5.6 * k} 4 ${my + 4.2 * k}Q0 ${my + 4.9 * k} -4 ${my + 4.2 * k}Z`), 0.26, sh);
    }
    return h + `<path d="${head}" fill="none" stroke="${sh}" stroke-width=".5" stroke-opacity=".55"/>`;
  }
  function facialHair(cx, f) {
    const t = cx.L.facialHair; if (t === 'none') return '';
    const c = cx.hair, d = cx.hairD;
    const jaw = ext => S(`M0 63C3.5 62.8 6.6 64 8.4 66.4C12 65.6 ${f.jw - 2.6} 61 ${f.cw - 2.6} 52L${f.cw - 0.3} 46.5C${f.cw + 0.5} 52 ${f.cw} 55 ${f.cw - 0.5} 57.5C${f.cw - 1.5} 61.5 ${f.jw + 1.5} ${f.jy - 3} ${f.jw + 0.4} ${f.jy + 0.3}C${f.jw - 2.2} ${f.jy + 5.6 + ext * 0.5} ${f.cn + 4.2} ${f.cy - 1 + ext} ${f.cn} ${f.cy + 0.4 + ext}C${f.cn - 3} ${f.cy + 1.2 + ext} 3 ${f.cy + 1.4 + ext} 0 ${f.cy + 1.4 + ext}`);
    const tash = S('M0 63.2C3 62.9 6.6 64 8.8 67.6C6 66.9 3 66.9 0 66.7');
    if (t === 'stubble') return `<path d="${jaw(0)}" fill="${c}" fill-opacity=".22"/>`;
    if (t === 'moustache') return `<path d="${tash}" fill="${c}" stroke="${d}" stroke-width=".3"/>`;
    if (t === 'goatee') return `<path d="${S(`M0 63.2C3.5 63 6.6 64.2 8.2 66.6C9.2 70 8.8 75 ${f.cn - 0.4} ${f.cy + 0.3}C${f.cn - 3} ${f.cy + 1.3} 3 ${f.cy + 1.5} 0 ${f.cy + 1.5}`)}" fill="${c}" stroke="${d}" stroke-width=".3"/>`;
    const ext = t === 'fullBeard' ? 5.5 : 0.5, j = jaw(ext);
    return `<path d="${j}" fill="${c}" stroke="${d}" stroke-width=".4"/>` + (cx.simple ? '' : `<path d="${j}" fill="url(#${cx.p}c)" fill-opacity=".6"/>` + line(P(`M-9 ${f.cy - 4}Q-6 ${f.cy + ext - 1} -3 ${f.cy + ext}M9 ${f.cy - 4}Q6 ${f.cy + ext - 1} 3 ${f.cy + ext}M0 ${f.cy - 3}L0 ${f.cy + ext}`), d, 0.35, 0.5) + (cx.streak ? line(P(`M-5 ${f.cy - 2}Q-3 ${f.cy + ext - 1} -1.5 ${f.cy + ext}M5 ${f.cy - 2}Q3 ${f.cy + ext - 1} 1.5 ${f.cy + ext}M-12 66Q-10 72 -7 ${f.cy}M12 66Q10 72 7 ${f.cy}`), cx.hairL, 0.5, 0.6) : ''));
  }
  function glasses(cx) {
    const t = cx.L.glasses; if (t === 'none' || cx.simple) return '';
    const tw = cx.Fc.tw, wire = t === 'round' || t === 'half', col = t === 'tortoise' ? '#4a2a18' : wire ? '#8f7b4c' : '#1d1a19', w = t === 'tortoise' ? 1.5 : wire ? 0.7 : 1.1;
    let h = both(s => line(P(`M15.6 48.4L${tw + 0.6} 47.2`, s), col, w * 0.8));
    if (t === 'round') h += both(s => `<circle cx="${n(100 + s * 9.8)}" cy="49.4" r="5.9" fill="#fff" fill-opacity=".07" stroke="${col}" stroke-width="${w}"/>`);
    else if (t === 'half') h += both(s => `<path d="${P('M4.4 49.4C4.6 55 15.2 55 15.4 49.4Z', s)}" fill="#fff" fill-opacity=".08" stroke="${col}" stroke-width="${w * 0.6}" stroke-opacity=".7"/>` + line(P('M4.2 49.4L15.6 49.4', s), col, 0.9));
    else h += both(s => `<path d="${P('M4.2 45.6C7 44.8 13 44.8 15.6 45.4C16 48 15.6 52 14.4 53.4C11.5 54.4 8 54.4 5.6 53.6C4.3 52 3.9 48 4.2 45.6Z', s)}" fill="#fff" fill-opacity=".07" stroke="${col}" stroke-width="${w}" stroke-linejoin="round"/>`);
    h += line(P(t === 'half' ? 'M-4.3 49.4Q0 47.6 4.3 49.4' : 'M-4 48.2Q0 46.4 4 48.2'), col, w * 0.9);
    return h + both(s => line(P('M6 46.6L8.6 46', s), '#fff', 0.5, 0.35));
  }

  /* ----- hair: behind the body, between body and head, and over the head ----- */
  const capOut = (t, w) => `M-${w} 47C-${w + 2.6} 28 -18 ${t} 0 ${t}C18 ${t} ${w + 2.6} 28 ${w} 47`;
  function scallops(cx0, cy0, rx, ry, a0, a1, count, r, col) {
    let h = '';
    for (let i = 0; i < count; i++) { const a = (a0 + (a1 - a0) * i / (count - 1)) * Math.PI / 180; h += dot(cx0 + Math.cos(a) * rx, cy0 + Math.sin(a) * ry, r + (i % 3) * 0.35, col); }
    return h;
  }
  function curlMarks(cx, x0, x1, y0, y1, step) {
    let d = '', k = 0;
    for (let y = y0; y <= y1; y += step) for (let x = x0 + ((k++ % 2) ? step / 2 : 0); x <= x1; x += step) {
      const dx = x / 27, dy = (y - 34) / 26; if (dx * dx + dy * dy > 1) continue;
      if (y > 27 && Math.abs(x) < 19 - Math.max(0, y - 30) * 0.2 && y < 60) continue;
      d += `M${n(100 + x - 1.4)} ${n(y)}q1.4 -2.2 2.8 0`;
    }
    return d ? line(d, cx.hairL, 0.6, 0.38) + line(d.replace(/q1\.4 -2\.2 2\.8 0/g, 'm.2 1.3q1.2 1.4 2.4 0'), cx.hairD, 0.5, 0.5) : '';
  }
  function marks(list, w, col, op) { return line(list.map(m => `M${n(100 + m[0])} ${n(m[1])}q${w} -${n(w * 1.5)} ${w * 2} 0`).join(''), col, 0.6, op); }
  function hair(cx) {
    const t = cx.L.hair, c = cx.hair, d = cx.hairD, l = cx.hairL, tw = cx.Fc.tw;
    const fill = (path, extra) => `<path d="${path}" fill="${c}" stroke="${d}" stroke-width=".5" stroke-linejoin="round"${extra || ''}/>`;
    const hi = (path, w, op) => cx.simple ? '' : line(P(path), l, w || 1.1, op == null ? (cx.streak ? 0.6 : 0.34) : op);
    const lo = (path, w, op) => cx.simple ? '' : line(P(path), d, w || 0.5, op == null ? 0.55 : op);
    const R = { behind: '', mid: '', front: '' };
    const side = `L${tw + 0.3} 45.5`;
    if (t === 'bald') { R.front = cx.simple ? '' : `<ellipse cx="95" cy="26" rx="8" ry="4.4" fill="${cx.skinLt}" fill-opacity=".32"/>`; return R; }
    if (t === 'crop') {
      R.front = fill(P(capOut(13.6, 23) + `${side}C${tw + 0.6} 38 19 32 14 29.6C6 27.2 -6 27.2 -14 29.6C-19 32 -${tw + 0.6} 38 -${tw + 0.3} 45.5Z`)) + hi('M-14 20.5C-9 16.4 -2 15.6 5 16.8') + lo('M-17 25C-9 19.5 7 19.5 17 25M-10 16.5C-4 14.8 4 14.8 10 16.5');
    } else if (t === 'parted') {
      R.front = fill(P(`M-23.4 48C-26.4 28 -18 11.4 2 11.4C20 11.4 26.6 28 23.4 48L${tw + 0.3} 46C22 38 20.6 33 17 30C10 31.8 -2 30.4 -9 23.4C-13 27 -19.6 33 -${tw + 0.3} 46Z`)) + hi('M-6 20C0 16 9 16 16 21.5') + hi('M-4 24.4C3 27 10 27.6 16 26.6', 0.8) + lo('M-9 23.4C-10.6 19 -10.4 15.4 -8.6 12.8M-12 26C-16 22 -18 20 -19 19M4 13.5C11 15 17 20 19.6 27');
    } else if (t === 'swept') {
      R.front = fill(P(capOut(10.6, 23.2) + `${side}C${tw + 0.6} 37 19.6 31 15 28C9 24.6 4 25.4 0 27C-4 25.4 -9 24.6 -15 28C-19.6 31 -${tw + 0.6} 37 -${tw + 0.3} 45.5Z`)) + hi('M-10 23C-7 16 -1 13.4 6 13.6') + hi('M2 24.4C5 18 10 15.6 15 17', 0.8) + lo('M-15 27.4C-13 19 -7 13.6 0 12.4M0 27C1 19 6 14 12 13.4M15 28C16.6 23 18.6 21 20.6 21M-19 31C-20 26 -18 20 -15 17');
    } else if (t === 'thinning') {
      R.front = (cx.simple ? '' : `<ellipse cx="95.5" cy="25.5" rx="8" ry="4.2" fill="${cx.skinLt}" fill-opacity=".3"/>`) + both(s => fill(P(`M${tw + 1.6} 50C${tw + 3.4} 40 ${tw + 2.6} 30 17.6 24.6C19.8 31 ${tw - 0.4} 39 ${tw - 0.2} 47.5Z`, s))) + `<path d="${P('M-17 25C-9 17.6 9 17.6 17 25C9 21.6 -9 21.6 -17 25Z')}" fill="${c}" fill-opacity=".3"/>`;
    } else if (t === 'curlsShort') {
      R.front = fill(P(capOut(12, 23.2) + `${side}C${tw + 0.4} 37 19 31.6 14.6 29.2C6 26.8 -6 26.8 -14.6 29.2C-19 31.6 -${tw + 0.4} 37 -${tw + 0.3} 45.5Z`)) + scallops(0, 37, 23.6, 24.6, 186, 354, 22, 2.5, c) + curlMarks(cx, -22, 22, 13, 30, 4.6);
    } else if (t === 'curlsFull') {
      R.behind = `<ellipse cx="100" cy="35" rx="31" ry="29" fill="${c}" stroke="${d}" stroke-width=".5"/>` + scallops(0, 35, 30.6, 28.6, 150, 390, 34, 3.2, c);
      R.front = fill(P(`M-23 50C-27 30 -18 13 0 13C18 13 27 30 23 50L${tw + 0.3} 46C${tw + 0.4} 38 19 32.4 14.6 30C6 27.6 -6 27.6 -14.6 30C-19 32.4 -${tw + 0.4} 38 -${tw + 0.3} 46Z`), ' stroke-opacity="0"') + scallops(0, 36, 28, 27, 168, 372, 24, 3.4, c) + scallops(0, 35, 21, 19.6, 190, 350, 16, 3, c) + curlMarks(cx, -29, 29, 9, 60, 5.2);
    } else if (t === 'pixie') {
      R.front = fill(P(`M-23.6 52C-27 30 -18 11.8 1 11.8C19 11.8 26.6 29 23.6 52L${tw + 0.4} 47.5C22 41 21 36 19 33C12 36.4 2 35 -6 27.6C-11 32 -18 36 -${tw + 0.4} 40L-${tw + 0.6} 50Z`)) + hi('M-4 22C2 17 10 17 17 23') + hi('M-2 27C4 30.6 11 32 17 30.6', 0.8) + lo('M-6 27.6C-7 21 -5 15.6 -1 12.6M6 14C12 17 17 22 19.6 29M-13 30.4C-17 26 -19 23 -20 21');
    } else if (t === 'bob' || t === 'shoulder' || t === 'long' || t === 'wavy') {
      const len = { bob: 75, shoulder: 99, long: 142, wavy: 136 }[t], w = t === 'wavy' ? 30 : t === 'bob' ? 27.5 : 27;
      R.behind = `<path d="${S(`M0 12C20 12 ${w} 26 ${w} 44L${w - 1} ${Math.min(len, 104)}Q${w * 0.5} ${Math.min(len, 104) + 4} 0 ${Math.min(len, 104) + 4}`)}" fill="${dk(c, 0.3)}"/>`;
      const curtain = s => {
        if (t === 'bob') return P(`M0.6 22.4C-2 17 -2.6 12.6 -2.6 10.6C16 9.6 ${w} 22 ${w} 44C${w + 0.6} 56 ${w - 1} 67 ${w - 4} ${len}C${w - 7} ${len + 2.6} 19.4 ${len + 1.6} 18.4 ${len - 2}C20.8 64 ${tw + 1.2} 52 ${tw + 0.4} 42C19.6 33 13 27.4 0.6 22.4Z`, s);
        if (t === 'shoulder') return P(`M0.6 22.4C-2 17 -2.6 12.6 -2.6 10.6C16 9.6 ${w} 22 ${w} 44C${w + 1} 62 ${w + 1} 82 ${w - 1} ${len}C${w - 5} ${len + 3} 18 ${len + 2} 16 ${len - 1}C19.4 84 ${tw + 1.4} 60 ${tw + 0.4} 42C19.6 33 13 27.4 0.6 22.4Z`, s);
        if (t === 'long') return P(`M0.6 22.4C-2 17 -2.6 12.6 -2.6 10.6C16 9.6 ${w} 22 ${w} 44C${w + 1} 66 ${w + 2} 100 ${w} ${len}C${w - 4} ${len + 4} 17 ${len + 3} 14 ${len - 2}C17 110 19 86 ${tw + 0.6} 66C${tw + 1.4} 56 ${tw + 1} 48 ${tw + 0.4} 42C19.6 33 13 27.4 0.6 22.4Z`, s);
        return P(`M0.6 22.4C-2 17 -2.6 12.6 -2.6 10.6C17 9.6 ${w} 22 ${w} 42C${w + 4} 54 ${w - 3} 62 ${w + 1} 74C${w + 5} 86 ${w - 2} 96 ${w + 2} 108C${w + 4} 120 ${w} 130 ${w - 3} ${len}C${w - 8} ${len + 4} 18 ${len + 2} 15 ${len - 4}C19 122 14 112 18 100C21 90 17 80 ${tw + 1} 68C${tw + 2} 58 ${tw + 1.2} 48 ${tw + 0.4} 42C19.6 33 13 27.4 0.6 22.4Z`, s);
      };
      R.front = fill(curtain(1)) + fill(curtain(-1)) + (cx.simple ? '' : `<path d="${curtain(1)}" fill="url(#${cx.p}c)" fill-opacity=".7"/>`) + hi('M-16 17C-21 24 -24 34 -24 46', 1.3) + hi(`M-25 52C-25.6 60 -25 66 -24 ${Math.min(len - 6, 96)}`, 1) + hi('M6 14C14 16 20 24 22 34', 0.9, 0.2) + lo('M0.6 22.4C-1 18 -0.6 13.6 1 10.8') +
        lo(t === 'wavy' ? `M24 48C27 58 22 64 25 76C28 88 22 96 25 108M-24 48C-27 58 -22 64 -25 76C-28 88 -22 96 -25 108M21 80C23 92 19 100 21 112M-21 80C-23 92 -19 100 -21 112` : `M23 46C24 58 23.6 66 22 ${len - 5}M-23 46C-24 58 -23.6 66 -22 ${len - 5}` + (t === 'long' ? `M21 84C22 100 21 120 19 ${len - 6}M-21 84C-22 100 -21 120 -19 ${len - 6}` : ''));
    } else if (t === 'bun') {
      R.behind = `<ellipse cx="100" cy="9.5" rx="10.5" ry="8.6" fill="${c}" stroke="${d}" stroke-width=".5"/>` + (cx.simple ? '' : line(P('M-7 8C-3 4 4 4 7.6 8M-8 12C-3 8.6 4 8.6 8.4 12'), d, 0.45, 0.6) + line(P('M-6 5.6C-2 3 3 3 5.6 5'), l, 0.9, 0.34));
      R.front = fill(P(capOut(13.2, 23) + `${side}C${tw + 0.6} 37.6 19.4 31.6 14.6 29C6 26 -6 26 -14.6 29C-19.4 31.6 -${tw + 0.6} 37.6 -${tw + 0.3} 45.5Z`)) + hi('M-13 22C-9 17.4 -3 15.6 2 15.4') + lo('M-15 28.6C-12 21 -6 15.6 0 13.6M15 28.6C12 21 6 15.6 0 13.6M-20 33C-19 26 -15 20 -11 17M20 33C19 26 15 20 11 17M0 26.6L0 13.6');
    } else if (t === 'ponytail') {
      R.mid = fill(P('M15 62C27 66 31.6 84 28.6 104C27.6 112 24 118 20.6 121C22.6 110 21 96 18.4 86C16.6 78 13.6 70 12 66Z')) + hi('M22 72C26 82 26.6 94 24.6 106', 0.9) + lo('M18 70C22 82 23.6 96 22.4 112');
      R.front = fill(P(capOut(13.2, 23) + `${side}C${tw + 0.6} 37.6 19.4 31.6 14.6 29C6 26 -6 26 -14.6 29C-19.4 31.6 -${tw + 0.6} 37.6 -${tw + 0.3} 45.5Z`)) + hi('M-13 22C-9 17.4 -3 15.6 2 15.4') + lo('M-15 28.6C-11 21 -3 16.4 6 15.4M15 28.6C14 22 11 18 7 15.6M-20 33C-18 25 -12 19 -5 16.4');
    }
    return R;
  }
  /* The same hair from behind, over the back of the skull. */
  function hairBack(cx) {
    const t = cx.L.hair, c = cx.hair, d = cx.hairD, l = cx.hairL;
    const fill = path => `<path d="${path}" fill="${c}" stroke="${d}" stroke-width=".5" stroke-linejoin="round"/><path d="${path}" fill="url(#${cx.p}c)" fill-opacity=".8"/>`;
    const hi = (path, w) => line(P(path), l, w || 1.1, cx.streak ? 0.6 : 0.32), lo = path => line(P(path), d, 0.5, 0.55);
    const cap = S('M0 12.6C19 12.6 26 28 23.4 48C22.6 58 19 66 12 70.4Q6 72.6 0 72.6');
    if (t === 'bald') return `<ellipse cx="95" cy="28" rx="9" ry="5" fill="${cx.skinLt}" fill-opacity=".3"/>` + line(P('M-9 70Q0 73 9 70'), cx.skinSh, 0.5, 0.5);
    if (t === 'thinning') return fill(S('M0 36.4C6 36.4 13 31 18.6 32C22.4 33 23.6 40 23.2 47C22.6 58 19 66 12 70.4Q6 72.6 0 72.6')) + `<ellipse cx="96" cy="24" rx="9" ry="5" fill="${cx.skinLt}" fill-opacity=".3"/>` + lo('M-14 40C-12 52 -9 62 -6 70M14 40C12 52 9 62 6 70M0 38L0 72');
    if (t === 'curlsShort') return fill(cap) + scallops(0, 38, 23.6, 25, 150, 390, 30, 2.5, c) + marks([[-16, 34], [-8, 40], [2, 36], [10, 42], [-12, 52], [-2, 50], [8, 54], [-6, 62], [4, 63], [16, 32], [-18, 44], [15, 48]], 1.4, l, 0.38);
    if (t === 'curlsFull') return `<ellipse cx="100" cy="37" rx="31" ry="30" fill="${c}" stroke="${d}" stroke-width=".5"/><ellipse cx="100" cy="37" rx="31" ry="30" fill="url(#${cx.p}c)" fill-opacity=".8"/>` + scallops(0, 37, 30.6, 29.6, 0, 349, 40, 3.2, c) + marks([[-20, 24], [-10, 16], [2, 14], [13, 20], [-22, 38], [-11, 30], [0, 27], [11, 33], [20, 40], [-16, 50], [-5, 43], [6, 47], [-9, 58], [3, 60], [14, 54], [22, 28], [-24, 50]], 1.6, l, 0.38);
    if (t === 'bob') return fill(S('M0 11C22 11 29 30 28 52C27.6 62 26.6 70 24.6 76Q12 80.6 0 80.6')) + hi('M-16 20C-21 30 -22.6 44 -21.6 60', 1.3) + lo('M0 12L0 80M-10 16C-13 34 -13 56 -12 78M10 16C13 34 13 56 12 78M20 30C22 46 21.6 62 20 76');
    if (t === 'shoulder' || t === 'long' || t === 'wavy') {
      const len = t === 'shoulder' ? 104 : 150, w = t === 'wavy' ? 31 : 28;
      const p = t === 'wavy' ? S(`M0 11C22 11 ${w - 1} 28 ${w} 46C${w + 4} 58 ${w - 3} 66 ${w + 1} 78C${w + 5} 90 ${w - 2} 100 ${w + 2} 112C${w + 4} 126 ${w} 140 ${w - 4} ${len}Q14 ${len + 5} 0 ${len + 5}`) : S(`M0 11C22 11 ${w} 28 ${w} 50C${w + 1} 70 ${w + 1} 88 ${w - 1} ${len}Q14 ${len + 5} 0 ${len + 5}`);
      return fill(p) + hi('M-16 20C-21 30 -22.6 44 -21.6 64', 1.3) + hi('M-12 70C-13 84 -12.6 94 -12 100', 0.9) + lo(t === 'wavy' ? 'M0 12L0 150M-11 16C-16 40 -8 60 -13 84C-17 104 -9 120 -12 146M11 16C16 40 8 60 13 84C17 104 9 120 12 146M22 50C25 64 19 74 22 88C25 102 19 112 21 126M-22 50C-25 64 -19 74 -22 88C-25 102 -19 112 -21 126' : `M0 12L0 ${len}M-10 16C-14 40 -13 70 -12 ${len}M10 16C14 40 13 70 12 ${len}M20 34C22.6 56 22 80 20.6 ${len - 4}M-20 34C-22.6 56 -22 80 -20.6 ${len - 4}`);
    }
    if (t === 'bun') return fill(cap) + lo('M-20 44C-14 36 -8 30 -3 27M20 44C14 36 8 30 3 27M-14 64C-10 52 -6 40 -3 32M14 64C10 52 6 40 3 32') + `<ellipse cx="100" cy="24" rx="11" ry="10" fill="${c}" stroke="${d}" stroke-width=".6"/>` + line(P('M-7 22C-4 16.6 4 16.6 7.4 22C8 27 3 30.6 -1 29C-4 27.6 -4 23.6 -1 22.6'), d, 0.5, 0.6) + hi('M-7 19C-4 15.6 1 14.6 5 16.4', 0.9);
    if (t === 'ponytail') return fill(cap) + lo('M-20 44C-14 38 -8 34 -3 33M20 44C14 38 8 34 3 33M-12 66C-9 54 -6 42 -3 36M12 66C9 54 6 42 3 36') + fill(P('M-4.6 33C-7.6 50 -7.6 84 -5 112Q0 117 5 112C7.6 84 7.6 50 4.6 33Q0 30.6 -4.6 33Z')) + line(P('M-5 35.6Q0 38 5 35.6'), d, 1.4, 0.8) + hi('M-2.4 42C-4 60 -4 86 -2.6 106', 0.9) + lo('M2 42C3.6 62 3.4 88 2.4 108');
    /* crop, parted, swept, pixie */
    return fill(cap) + hi('M-15 20C-19 28 -20.6 38 -20 48', 1.2) + lo(t === 'parted' ? 'M-9 13.6C-10 30 -8 52 -5 70M2 13C3 32 3 54 2 72M12 17C14 34 12 54 8 70' : 'M0 13L0 72M-11 16C-13 34 -11 54 -7 70M11 16C13 34 11 54 7 70');
  }

  /* ----- body ----- */
  function neck(cx) {
    const nw = cx.B.nw, sk = cx.skin;
    const d = S(`M0 66L${nw} 66C${nw} 76 ${nw + 0.6} 84 ${nw + 2} 89C${nw + 8} 93 24 96 30 99L30 112L0 112`);
    return `<path d="${d}" fill="${sk}"/><path d="${d}" fill="url(#${cx.p}t)"/>` + shade(P(`M-${nw} 68C-${nw - 3} 82 ${nw - 3} 82 ${nw} 68L${nw + 0.4} 79C${nw - 4} 88 -${nw - 4} 88 -${nw + 0.4} 79Z`), 0.34, cx.skinSh) + (cx.L.age === 'older' && !cx.simple ? line(P(`M-${nw - 3} 84Q0 86.4 ${nw - 3} 84`), cx.skinSh, 0.4, 0.4) : '');
  }
  function torsoPath(B, e, hem, top) {
    const { sh, ch, wa, hp, nw } = B;
    return S(`M0 ${top || 86}L${nw + 1.5} 87C${nw + 8} 91.6 ${sh - 12} 95 ${sh - 2 + e} 100.2C${sh + 1 + e} 101.8 ${sh + 1 + e} 106 ${sh + e} 111C${sh - 1 + e} 118 ${ch + 1 + e} 124 ${ch + e} 134C${ch + e} 156 ${wa + e} 172 ${wa + e} 192C${wa + e} 210 ${hp + e} 224 ${hp + e} 240L${hp + e} ${hem - 3}Q${hp + e} ${hem} ${hp + e - 4} ${hem}L0 ${hem + 0.6}`);
  }
  function hand(cx, s, hx, y) {
    const sk = cx.skin, sh = cx.skinSh;
    const d = P(`M${hx - 4.4} ${y - 1}L${hx + 4.4} ${y - 1}C${hx + 5.8} ${y + 7} ${hx + 6} ${y + 15} ${hx + 4.6} ${y + 22}C${hx + 3.4} ${y + 27} ${hx - 2} ${y + 27.4} ${hx - 3.4} ${y + 22.6}C${hx - 3.8} ${y + 19} ${hx - 4} ${y + 16} ${hx - 4.4} ${y + 13.4}C${hx - 7} ${y + 12} ${hx - 6.8} ${y + 5.6} ${hx - 4.4} ${y - 1}Z`, s);
    return `<path d="${d}" fill="${sk}" stroke="${sh}" stroke-width=".5" stroke-linejoin="round"/><path d="${d}" fill="url(#${cx.p}c)"/>` + (cx.simple ? '' : line(P(`M${hx - 4.2} ${y + 13.2}C${hx - 3.2} ${y + 11} ${hx - 3} ${y + 8.4} ${hx - 3.4} ${y + 5.6}M${hx + 1.2} ${y + 16.4}L${hx + 0.9} ${y + 25}M${hx + 3.4} ${y + 15.6}L${hx + 3.3} ${y + 23.6}M${hx - 1.1} ${y + 17}L${hx - 1.3} ${y + 25.2}`, s), sh, 0.4, 0.6));
  }
  /* A hanging arm in its sleeve. e is the ease of the garment. */
  function arm(cx, s, f, e, cuff, short) {
    const { sh, lw } = cx.B, ua = 18.5 * lw + e, el = 15.6 * lw + e, wr = 11.6 * lw + e * 0.8;
    const o0 = sh + 2.2 + e * 0.5, o1 = sh + 6 + e * 0.5, o2 = sh + 7.5 + e * 0.3, wy = short ? 244 : 249;
    const d = P(`M${sh - 9} 98.2C${sh - 3} 98.4 ${o0 - 0.4} 101.6 ${o0 + 0.5} 110C${o0 + 2} 130 ${o1} 160 ${o1} 184C${o1 + 0.5} 205 ${o2 + 0.5} 228 ${o2} ${wy}L${o2 - wr} ${wy + 1}C${o2 - wr - 1} 228 ${o1 - el - 1} 205 ${o1 - el} 184C${o1 - el - 1} 168 ${o0 + 1 - ua} 150 ${o0 + 0.5 - ua} 134C${o0 + 0.5 - ua} 122 ${sh - 13} 107 ${sh - 9} 98.2Z`, s);
    let h = hand(cx, s, o2 - wr / 2, wy + (cuff ? 3 : 1.5));
    if (cuff) h += `<path d="${P(`M${o2 - wr + 0.4} ${wy}L${o2 - 0.3} ${wy - 0.6}L${o2 - 0.2} ${wy + 3}L${o2 - wr + 0.6} ${wy + 3.8}Z`, s)}" fill="${cuff}" stroke="${dk(cuff, 0.4)}" stroke-width=".4"/>`;
    h += cloth(cx, d, f, 'c');
    if (!cx.simple) h += line(P(`M${o1 - el + 1.5} 186C${o1 - el + 5} 183 ${o1 - el + 9} 183.6 ${o1 - el + 12} 186M${o1 - 1.5} 178C${o1 - 5} 180 ${o1 - 7} 183 ${o1 - 8} 187`, s), dk(f.c, 0.6), 0.5, 0.4);
    return h;
  }
  /* The arms of someone seated at a table: upper arms down, forearms forward and in, hands folded on the cloth. */
  function seatedArms(cx, f, e, cuff) {
    const { sh, lw } = cx.B, ua = 18.5 * lw + e, fw = 13.5 * lw + e;
    let h = '';
    h += both(s => cloth(cx, P(`M${sh - 9} 98.2C${sh - 3} 98.4 ${sh + 2.6 + e * 0.5} 101.6 ${sh + 3.5 + e * 0.5} 110C${sh + 7 + e * 0.5} 130 ${sh + 10 + e * 0.5} 152 ${sh + 9.5 + e * 0.5} 174C${sh + 9} 186 ${sh + 3} 194 ${sh - 4} 194L${sh + 5 - ua} 172C${sh + 4 - ua} 150 ${sh + 3.5 - ua} 140 ${sh + 3.5 - ua} 134C${sh + 3.5 - ua} 122 ${sh - 13} 107 ${sh - 9} 98.2Z`, s), f, 'c'));
    /* hands folded on the table, the viewer's-right hand on top */
    const sk = cx.skin, sx = cx.skinSh, ty = 195.4, wt = ty - fw + 1.6;
    const hnd = s => { const d = P(`M16 ${wt}C9 ${wt - 1.2} 0 ${wt - 0.4} -6 ${wt + 2.4}C-10.6 ${wt + 4} -11 ${ty - 2.6} -6.6 ${ty - 1}C0 ${ty + 0.2} 9 ${ty} 16 ${ty}Z`, s); return `<path d="${d}" fill="${sk}" stroke="${sx}" stroke-width=".5" stroke-linejoin="round"/><path d="${d}" fill="url(#${cx.p}v)" fill-opacity=".7"/>`; };
    h += hnd(-1) + hnd(1);
    if (!cx.simple) h += line(P(`M-8.4 ${wt + 4.6}L-1.6 ${wt + 3.6}M-9.2 ${wt + 7}L-1.6 ${wt + 6.4}M-8.6 ${wt + 9.4}L-1.6 ${wt + 9.2}M3 ${wt - 0.6}C0.6 ${wt + 0.6} -1.6 ${wt + 1.4} -4 ${wt + 1.6}`), sx, 0.45, 0.7);
    h += both(s => {
      const d = P(`M${sh + 9.5 + e * 0.5} 166C${sh + 10} 180 ${sh + 8} 192 ${sh + 1} ${ty}L15 ${ty}L15 ${wt - 0.6}C26 ${wt - 3} ${sh - 8} ${wt - 9} ${sh - 1} ${wt - 15}Z`, s);
      return (cuff ? `<path d="${P(`M16 ${wt - 0.2}L12.4 ${wt + 0.2}L12.4 ${ty}L16 ${ty}Z`, s)}" fill="${cuff}" stroke="${dk(cuff, 0.4)}" stroke-width=".4"/>` : '') + cloth(cx, d, f, 'v');
    });
    return h;
  }
  function shoe(cx, s, t, c, x) {
    const d = P(`M${x - 8.6} 449C${x - 10} 459 ${x - 10.6} 466 ${x - 6} 469.4L${x + 8.6} 469.4C${x + 12.4} 468 ${x + 11.4} 459 ${x + 8.8} 449Z`, s);
    return `<path d="${d}" fill="${c}" stroke="${dk(c, 0.5)}" stroke-width=".6" stroke-linejoin="round"/><path d="${d}" fill="url(#${cx.p}c)"/>` + (cx.simple ? '' : `<path d="${P(`M${x - 9.4} 466.6L${x + 11} 466.6L${x + 9.6} 469.6L${x - 6.6} 469.6Z`, s)}" fill="#0c0a09" fill-opacity=".7"/><ellipse cx="${n(100 + s * (x - 2))}" cy="458" rx="3.6" ry="2.4" fill="#fff" fill-opacity=".12"/>` + (t === 'shoe' ? line(P(`M${x - 6} 455Q${x + 1} 451.6 ${x + 7.4} 455`, s), dk(c, 0.6), 0.5, 0.7) : line(P(`M${x - 3} 451L${x + 4} 451M${x - 3.4} 455L${x + 4.4} 455`, s), lt(c, 0.3), 0.5, 0.5)));
  }
  function legs(cx, O, dressHem) {
    const B = cx.B, { wa, hp, lw } = B, b = O.bottom, sh = O.shoes, kx = 15 + (hp - 35) * 0.3, ax = 15 + (hp - 35) * 0.12;
    let h = '';
    const skirtHem = dressHem || (b && b.t === 'skirt' ? 426 : 0);
    if (skirtHem) {
      /* lower legs in dark tights, then boots or shoes */
      const tights = '#221f1e', cxl = 13.5, top = skirtHem - 30;
      h += both(s => { const d = P(`M${cxl - 8.4 * lw} ${top}C${cxl - 8.8 * lw} ${top + 16} ${cxl - 5.6} 430 ${cxl - 5} 450L${cxl + 5.4} 450C${cxl + 6.2} 430 ${cxl + 9.2 * lw} ${top + 16} ${cxl + 8.4 * lw} ${top}Z`, s); return `<path d="${d}" fill="${tights}"/><path d="${d}" fill="url(#${cx.p}c)"/>`; });
      if (sh.t !== 'shoe') h += both(s => { const d = P(`M${cxl - 7.4 * lw - 0.6} 426C${cxl - 7} 436 ${cxl - 6.4} 444 ${cxl - 6.4} 452L${cxl + 6.8} 452C${cxl + 7} 444 ${cxl + 7.6} 436 ${cxl + 7.6 * lw + 0.8} 426Z`, s); return `<path d="${d}" fill="${sh.c}" stroke="${dk(sh.c, 0.5)}" stroke-width=".6"/><path d="${d}" fill="url(#${cx.p}c)"/>`; });
      h += both(s => shoe(cx, s, sh.t, sh.c, cxl + 0.6));
      if (b && b.t === 'skirt') {
        const d = S(`M0 187L${wa + 0.6} 188.6C${wa + 2} 206 ${hp + 2} 222 ${hp + 3} 242C${hp + 7} 300 ${hp + 13} 370 ${hp + 16} ${skirtHem - 3}Q${(hp + 16) / 2} ${skirtHem + 5} 0 ${skirtHem + 5}`);
        h += cloth(cx, d, b.fab, 't');
        if (!cx.simple) h += line(P(`M-${hp - 8} 250C-${hp - 2} 310 -${hp + 2} 370 -${hp + 4} ${skirtHem - 2}M${hp - 8} 250C${hp - 2} 310 ${hp + 2} 370 ${hp + 4} ${skirtHem - 2}M-6 262C-7 320 -8 380 -9 ${skirtHem + 2}M9 256C11 320 13 380 15 ${skirtHem + 1}`), '#000', 2.2, 0.13) + `<path d="${P(`M-${wa + 0.8} 187.6L${wa + 0.8} 187.6L${wa + 1.2} 193.6L-${wa + 1.2} 193.6Z`)}" fill="${dk(b.fab.c, 0.3)}" stroke="${dk(b.fab.c, 0.6)}" stroke-width=".4"/>`;
      }
      return h;
    }
    const wide = b.t === 'wide', breeks = b.t === 'breeks', kw = (wide ? 15 : 10.6) * lw, aw = (wide ? 16.5 : 9.2) * lw, hemY = breeks ? 384 : 453;
    const tall = sh.t === 'wellie';
    if (breeks) {
      h += both(s => { const d = P(`M${ax - 7.6 * lw} 380C${ax - 8.6 * lw} 400 ${ax - 6} 430 ${ax - 5.6} 450L${ax + 6} 450C${ax + 6.6} 430 ${ax + 9.4 * lw} 400 ${ax + 8 * lw} 380Z`, s); return `<path d="${d}" fill="${b.sock}" stroke="${dk(b.sock, 0.5)}" stroke-width=".5"/>` + (cx.simple ? '' : `<path d="${d}" fill="${cx.pat({ c: b.sock, pat: 'rib' })}"/>`) + `<path d="${d}" fill="url(#${cx.p}c)"/><path d="${P(`M${ax - 8.4 * lw} 384L${ax + 8.8 * lw} 384L${ax + 9 * lw} 392L${ax - 8.6 * lw} 392Z`, s)}" fill="${dk(b.sock, 0.25)}"/>`; });
      h += both(s => { const d = P(`M${ax - 7} 432C${ax - 6.8} 440 ${ax - 6.6} 446 ${ax - 6.6} 452L${ax + 7} 452C${ax + 7} 446 ${ax + 7.4} 440 ${ax + 7.6} 432Z`, s); return `<path d="${d}" fill="${sh.c}" stroke="${dk(sh.c, 0.5)}" stroke-width=".6"/><path d="${d}" fill="url(#${cx.p}c)"/>`; });
    }
    h += both(s => shoe(cx, s, sh.t, sh.c, ax + 0.6));
    h += both(s => {
      const d = breeks
        ? P(`M0 187L${wa + 0.6} 188.6C${wa + 2} 206 ${hp + 1} 222 ${hp + 1} 242C${hp + 2} 290 ${kx + kw + 5} 330 ${kx + kw + 4} 362C${kx + kw + 3.6} 374 ${ax + 9.6 * lw} 380 ${ax + 8.6 * lw} ${hemY}L${ax - 8.2 * lw} ${hemY}C${ax - 9 * lw} 378 ${kx - kw - 2.6} 372 ${kx - kw - 2} 360C${kx - kw - 2} 330 2.6 292 0.4 268Z`, s)
        : P(`M0 187L${wa + 0.6} 188.6C${wa + 2} 206 ${hp + 1} 222 ${hp + 1} 242C${hp + 1.4} 290 ${kx + kw + 1.6} 330 ${kx + kw} 363C${kx + kw - 0.6} 400 ${ax + aw} 426 ${ax + aw} ${hemY}L${ax - aw} ${hemY + 0.6}C${ax - aw} 426 ${kx - kw - 0.6} 400 ${kx - kw} 363C${kx - kw - 1} 330 2.6 292 0.4 268Z`, s);
      let o = cloth(cx, d, b.fab, 'c');
      if (!cx.simple) o += line(P(breeks ? `M${kx + 1} 250C${kx + 1.6} 300 ${kx + 1} 340 ${kx} 372` : `M${kx + 0.6} 250C${kx + 1.4} 300 ${kx + 0.6} 380 ${ax + 0.4} ${hemY - 4}`, s), dk(b.fab.c, 0.6), 0.5, 0.3) + (breeks ? `<path d="${P(`M${ax - 8.6 * lw} 378L${ax + 9 * lw} 378L${ax + 8.8 * lw} 385L${ax - 8.4 * lw} 385Z`, s)}" fill="${dk(b.fab.c, 0.3)}"/>` : '');
      return o;
    });
    if (tall) h += both(s => { const d = P(`M${ax - 10.6 * lw} 384C${ax - 10 * lw} 410 ${ax - 9} 436 ${ax - 8.8} 453L${ax + 9} 453C${ax + 9.4} 436 ${ax + 11 * lw} 410 ${ax + 11 * lw} 384Z`, s); return `<path d="${d}" fill="${sh.c}" stroke="${dk(sh.c, 0.5)}" stroke-width=".6"/><path d="${d}" fill="url(#${cx.p}c)"/>` + (cx.simple ? '' : line(P(`M${ax - 10.4 * lw} 388L${ax + 10.8 * lw} 388`, s), lt(sh.c, 0.3), 0.8, 0.5) + line(P(`M${ax - 4} 392C${ax - 3.4} 412 ${ax - 3} 430 ${ax - 3} 446`, s), '#fff', 1.6, 0.1)); });
    if (!cx.simple) {
      h += line(P('M0 190L0.2 266'), dk(b.fab.c, 0.65), 0.6, 0.6) + shade(P('M-3 262Q0 300 0.4 268Q1 300 3 262Z'), 0.2);
      /* waistband and belt */
      h += `<path d="${P(`M-${wa + 0.8} 187L${wa + 0.8} 187L${wa + 1.4} 193.4L-${wa + 1.4} 193.4Z`)}" fill="${dk(b.fab.c, 0.22)}" stroke="${dk(b.fab.c, 0.6)}" stroke-width=".4"/>`;
      if (!wide && !O.mid) h += `<path d="${P(`M-${wa + 1} 188L${wa + 1} 188L${wa + 1.3} 192.6L-${wa + 1.3} 192.6Z`)}" fill="#3a2618"/><rect x="97.2" y="187.6" width="5.6" height="5.4" rx=".8" fill="none" stroke="#b49b65" stroke-width=".9"/>`;
      if (wide) h += line(P('M-7 196L-7.6 250M7 196L7.6 250'), dk(b.fab.c, 0.6), 0.5, 0.35) + dot(0, 197, 1, lt(b.fab.c, 0.4), 0.7);
    }
    return h;
  }

  /* inner layers: shirt, knit, blouse */
  function innerTop(cx, O) {
    const B = cx.B, { nw, sh, wa } = B, I = O.inner, simple = cx.simple;
    let h = '';
    if (I.t === 'shirt' || I.t === 'blouse') {
      const f = I.check ? { c: I.c, pat: 'check', pc: I.check } : { c: I.c, pat: '' };
      h += cloth(cx, torsoPath(B, 0.4, 204), f, 't');
      if (I.t === 'blouse') {
        if (!simple) h += line(P(`M0 96L0 190`), dk(I.c, 0.35), 0.5, 0.5) + line(P(`M-${wa - 4} 150C-${wa - 8} 164 -${wa - 9} 176 -${wa - 7} 188M${wa - 4} 150C${wa - 8} 164 ${wa - 9} 176 ${wa - 7} 188M-12 120C-10 140 -9 160 -9 186M13 120C11 140 10 160 10 186`), '#000', 1.6, 0.08);
        /* soft stand collar, with a loose bow if asked */
        h += `<path d="${S(`M0 84L${nw + 2.6} 82.4C${nw + 4} 86 ${nw + 4} 90 ${nw + 2} 93.6Q6 97 0 97.4`)}" fill="${I.c}" stroke="${dk(I.c, 0.4)}" stroke-width=".5"/>` + shade(S(`M0 84L${nw + 2.6} 82.4L${nw + 3} 85Q6 88 0 88.4`), 0.14);
        if (I.bow && !simple) h += `<path d="${P('M0 96C-6 91 -13 92 -14 97C-13 102 -6 102 0 98C6 102 13 102 14 97C13 92 6 91 0 96Z')}" fill="${I.c}" stroke="${dk(I.c, 0.42)}" stroke-width=".5"/><path d="${P('M-2 98C-4 108 -7 118 -9 126L-4 127C-2 118 -0.6 108 0 100C0.6 108 2.6 120 5 130L9.6 128.6C7 118 4 108 2 98Z')}" fill="${I.c}" stroke="${dk(I.c, 0.42)}" stroke-width=".5"/><ellipse cx="100" cy="97" rx="2.4" ry="2.2" fill="${dk(I.c, 0.12)}" stroke="${dk(I.c, 0.42)}" stroke-width=".4"/>`;
        else if (!simple) h += [108, 124, 140, 156, 172].map(y => dot(0, y, 0.9, dk(I.c, 0.25))).join('');
      } else {
        if (!simple) h += line(P('M-2.6 100L-2.6 200M2.6 100L2.6 200'), dk(I.c, 0.35), 0.4, 0.45) + [112, 128, 144, 160, 176].map(y => dot(0, y, 0.8, dk(I.c, 0.3))).join('');
        if (I.tie) h += `<path d="${P('M-3.4 97.4L3.4 97.4L5.6 150L0 204L-5.6 150Z')}" fill="${I.tie}" stroke="${dk(I.tie, 0.5)}" stroke-width=".4"/><path d="${P('M-3.6 96L3.6 96L2.8 103L-2.8 103Z')}" fill="${lt(I.tie, 0.1)}" stroke="${dk(I.tie, 0.5)}" stroke-width=".4"/>` + (simple ? '' : shade(P('M0.6 104L5.6 150L0 204Z'), 0.18));
        if (I.open && !simple) h += `<path d="${P(`M-5 90L0 106L5 90Z`)}" fill="${cx.skin}"/>` + shade(P('M-5 90L0 106L5 90L3 90L0 100L-3 90Z'), 0.3, cx.skinSh);
        /* collar leaves */
        h += both(s => `<path d="${P(I.open ? `M${nw + 1.6} 82.6C${nw + 3.4} 87 ${nw + 2} 96 13.6 106L4.4 98.6L${nw - 3.2} 86.4Z` : `M${nw + 1.6} 82.6C${nw + 3.4} 88 ${nw + 2} 98 12.6 105.4L0.2 96.4L${nw - 3.2} 86.4Z`, s)}" fill="${lt(I.c, 0.12)}" stroke="${dk(I.c, 0.42)}" stroke-width=".5" stroke-linejoin="round"/>`);
        if (I.bowtie) h += `<path d="${P('M0 96.4C-4 93.4 -9.6 92.6 -10.6 94L-10.6 102C-9.6 103.4 -4 102.4 0 99.6C4 102.4 9.6 103.4 10.6 102L10.6 94C9.6 92.6 4 93.4 0 96.4Z')}" fill="${I.bowtie}" stroke="#000" stroke-width=".4"/><rect x="98" y="95.2" width="4" height="5.6" rx="1" fill="${lt(I.bowtie, 0.12)}"/>`;
      }
    } else {
      /* knitwear */
      const hem = I.tuck ? 204 : 251;
      h += cloth(cx, torsoPath(B, 1.2, hem), I.fab, 't');
      if (!I.tuck && !simple) h += `<path d="${P(`M-${B.hp + 1} ${hem - 7}L${B.hp + 1} ${hem - 7}L${B.hp + 0.4} ${hem}L-${B.hp + 0.4} ${hem}Z`)}" fill="${cx.pat({ c: I.fab.c, pat: 'rib' })}"/>` + line(P(`M-${B.hp + 1} ${hem - 7}L${B.hp + 1} ${hem - 7}`), dk(I.fab.c, 0.5), 0.5, 0.5);
      if (I.yoke) {
        const y = S(`M0 96L${nw + 3} 90L${sh - 5} 99.6Q${sh * 0.5} 122 0 124`);
        h += `<path d="${y}" fill="${I.yoke}"/>` + (simple ? '' : `<path d="${y}" fill="${cx.pat({ c: I.yoke, pat: 'fair' })}"/><path d="${y}" fill="url(#${cx.p}t)"/>`);
      }
      if (I.t === 'roll') {
        const r = S(`M0 73L${nw + 2.4} 73.6C${nw + 3.6} 79 ${nw + 4.6} 86 ${nw + 5} 91Q${nw} 96.4 0 96.6`);
        h += cloth(cx, r, I.fab, 't') + (simple ? '' : line(P(`M-${nw + 3.4} 81Q0 86.4 ${nw + 3.4} 81`), dk(I.fab.c, 0.6), 0.6, 0.6) + shade(S(`M0 73L${nw + 2.4} 73.6L${nw + 3} 77Q${nw} 81 0 81`), 0.2));
      } else {
        if (I.collar) h += both(s => `<path d="${P(`M${nw + 1.4} 83C${nw + 3} 88 ${nw + 1.4} 95 10.6 101.6L0.4 95.6L${nw - 3} 86.6Z`, s)}" fill="${I.collar}" stroke="${dk(I.collar, 0.4)}" stroke-width=".5" stroke-linejoin="round"/>`);
        const band = `M-${nw + 3.6} 88.4Q0 104 ${nw + 3.6} 88.4`;
        h += line(P(band), dk(I.fab.c, 0.18), 3.4) + (simple ? '' : line(P(`M-${nw + 4.6} 90.6Q0 107 ${nw + 4.6} 90.6`), dk(I.fab.c, 0.6), 0.5, 0.6));
        if (!I.collar) h += `<path d="${P(`M-${nw + 2.4} 88.4L-${nw} 83L${nw} 83L${nw + 2.4} 88.4Q0 100.6 -${nw + 2.4} 88.4Z`)}" fill="${cx.skin}"/>` + shade(P(`M-${nw + 1} 84L${nw + 1} 84L${nw + 2.4} 88.4Q0 95.6 -${nw + 2.4} 88.4Z`), 0.26, cx.skinSh);
      }
    }
    return h;
  }
  function midLayer(cx, O) {
    const B = cx.B, { nw, sh, ch, wa, hp } = B, M = O.mid; if (!M) return '';
    let h = '';
    if (M.t === 'waistcoat') {
      const panel = s => P(`M${nw + 3} 87.6L${sh - 13} 94.6C${sh - 12} 110 ${ch - 5} 128 ${ch + 1.4} 146C${ch + 1.4} 165 ${wa + 1.4} 178 ${wa + 1.4} 192C${wa + 1.4} 210 ${hp + 0.4} 222 ${hp + 0.4} 236L9 244L-2.4 256L-2.4 150Z`, s);
      h += cloth(cx, panel(-1), M.fab, 't') + cloth(cx, panel(1), M.fab, 't');
      if (!cx.simple) h += [162, 180, 198, 216, 234].map(y => dot(-0.2, y, 1.5, M.btn) + dot(-0.6, y - 0.4, 0.5, '#fff', 0.25)).join('') + both(s => line(P(`M${wa - 13} 206L${wa - 2} 204.6`, s), dk(M.fab.c, 0.65), 0.7, 0.7));
    } else if (M.t === 'bib') {
      const d = S(`M0 124L17 124L18.6 150C${ch - 3} 160 ${wa + 2.4} 176 ${wa + 2.4} 192C${wa + 2.4} 210 ${hp + 1.6} 224 ${hp + 1.6} 240L${hp + 1.6} 262L0 262`);
      h += both(s => cloth(cx, P(`M${nw + 5} 88L${nw + 11} 90L19 126L12 126Z`, s), M.fab, 't')) + cloth(cx, d, M.fab, 't');
      if (!cx.simple) h += both(s => `<rect x="${n(100 + s * 15 - 2.4)}" y="123.4" width="4.8" height="5" rx="1" fill="#b49b65" stroke="#5c4d2c" stroke-width=".4"/>`) + `<path d="${P('M-10 136L10 136L9 156L-9 156Z')}" fill="none" stroke="${dk(M.fab.c, 0.55)}" stroke-width=".6"/>` + line(P('M-18 148L-34 152M18 148L34 152'), '#fff', 1.6, 0.1) + line(P(`M-${wa + 2} 192L${wa + 2} 192`), dk(M.fab.c, 0.5), 0.6, 0.6);
    }
    return h;
  }
  /* outer layers: each returns { body, over } where over is drawn after the sleeves */
  function outerBody(cx, O) {
    const B = cx.B, { nw, sh, ch, wa, hp } = B, X = O.outer, simple = cx.simple; if (!X) return { body: '', over: '' };
    const f = X.fab, edge = dk(f.c, 0.62);
    let h = '', over = '';
    if (X.t === 'jacket' || X.t === 'coat') {
      const coat = X.t === 'coat', hem = coat ? 388 : 263, by = X.high ? 158 : coat ? 168 : 178, e = coat ? 3.6 : 2.4, fl = coat ? 9 : 0;
      const panel = s => P(`M${nw + 2} 85C${nw + 9} 90.4 ${sh - 11} 94 ${sh - 1 + e * 0.4} 99.4C${sh + 1.4 + e * 0.4} 101.2 ${sh + 2 + e * 0.4} 105 ${sh + 1.4} 111C${sh} 120 ${ch + e} 126 ${ch + e} 136C${ch + e} 158 ${wa + e + 0.8} 174 ${wa + e + 0.8} 192C${wa + e + 0.8} 210 ${hp + e} 226 ${hp + e + 0.6} 244L${hp + e + 0.6 + fl} ${hem - 5}Q${hp + e + 0.6 + fl} ${hem} ${hp + e - 4 + fl} ${hem}L${coat ? -2.6 : 7} ${hem}Q-2.2 ${hem} -2.6 ${hem - (coat ? 0 : 10)}L-2.6 ${by}Z`, s);
      h += cloth(cx, panel(-1), f, 't') + shade(P(`M0.6 ${by}L3.4 ${by + 2}L3.6 ${hem}L0.6 ${hem}Z`), 0.22) + cloth(cx, panel(1), f, 't');
      if (!simple) {
        const btns = coat ? [by + 8, by + 44, by + 80] : X.high ? [by + 6, by + 26, by + 46] : [by + 4, by + 22];
        h += btns.map(y => dot(1.4, y, coat ? 2.2 : 1.9, X.btn) + dot(1, y - 0.5, 0.6, '#fff', 0.25)).join('');
        h += both(s => line(P(`M${wa - 12} ${coat ? 236 : 222}L${wa + 1.6} ${coat ? 233 : 219.6}`, s), edge, 0.8, 0.8) + line(P(`M${wa - 12} ${coat ? 237.4 : 223.2}L${wa + 1.6} ${coat ? 234.4 : 221}`, s), '#fff', 0.5, 0.14) + line(P(`M${ch - 8} 140C${ch - 10} 160 ${wa - 9} 180 ${wa - 8} 214`, s), edge, 0.5, 0.3));
        if (X.lapel !== 'shawl') h += line(P(`M15 138L27 136.4`), edge, 0.8, 0.7);
        if (coat) h += line(P(`M-2.6 ${by}L-2.6 ${hem}`, 1), edge, 0.6, 0.8);
      }
      /* collar and lapels sit on top of the sleeves */
      const lc = X.lapelC ? { c: X.lapelC, pat: '' } : f, lw2 = coat ? 26 : 23;
      const lap = s => X.lapel === 'shawl'
        ? P(`M${nw - 0.4} 79.6C${nw + 5} 86 ${nw + 11} 98 15 116C13 140 6 164 -2.6 ${by}L${nw + 2.6} 92C${nw + 1} 88 ${nw - 0.4} 84 ${nw - 0.4} 79.6Z`, s)
        : P(`M${nw + 2.6} 92L16.4 109.6L${lw2} 117.4C${lw2 - 3} 138 9 ${by - 14} -2.6 ${by}Z`, s);
      const col = s => P(`M${nw - 0.4} 79.6C${nw + 3} 84 ${nw + 6} 88 ${nw + 8.4} 92L${lw2 - 0.6} 107.4L16.4 109.6L${nw + 2.6} 92C${nw + 1} 88.6 ${nw - 0.4} 84.6 ${nw - 0.4} 79.6Z`, s);
      over += both(s => shade(P(`M${nw + 3.4} 94L${lw2 + 1.4} 119.4C${lw2 - 2} 140 10 ${by - 12} -1.6 ${by + 2}Z`, s), 0.24) + cloth(cx, lap(s), lc, 't') + (X.lapel === 'shawl' ? '' : cloth(cx, col(s), f, 't')));
    } else if (X.t === 'cardigan') {
      const hem = 304, e = 3;
      const panel = s => P(`M${nw + 2} 85.4C${nw + 9} 90.4 ${sh - 11} 94 ${sh - 1} 99.6C${sh + 2} 101.4 ${sh + 2.6} 105 ${sh + 2} 111C${sh} 120 ${ch + e} 126 ${ch + e} 136C${ch + e} 158 ${wa + e + 1.6} 174 ${wa + e + 1.6} 192C${wa + e + 1.6} 210 ${hp + e + 1} 226 ${hp + e + 1.6} 244L${hp + e + 3} ${hem}L8.6 ${hem}L8 150C8 128 ${nw + 3} 104 ${nw + 2} 85.4Z`, s);
      h += both(s => cloth(cx, panel(s), f, 't') + `<path d="${P(`M${nw + 2} 85.4C${nw + 3} 104 8 128 8 150L8.6 ${hem}L14 ${hem}L13.4 150C13.4 130 ${nw + 8.6} 108 ${nw + 7} 89.4Z`, s)}" fill="${dk(f.c, 0.16)}" stroke="${edge}" stroke-width=".5"/>`);
      if (!simple) h += both(s => `<path d="${P(`M${wa - 8} 232L${hp + 1} 230L${hp + 2} 262L${wa - 7} 263Z`, s)}" fill="${dk(f.c, 0.06)}" stroke="${edge}" stroke-width=".6" stroke-opacity=".8"/>` + `<path d="${P(`M8.6 ${hem - 9}L${hp + e + 2.8} ${hem - 9}L${hp + e + 3} ${hem}L8.6 ${hem}Z`, s)}" fill="${dk(f.c, 0.14)}"/>`) + [170, 200, 230, 260].map(y => dot(10.8, y, 1.7, X.btn)).join('');
    } else if (X.t === 'field' || X.t === 'shell') {
      const fieldJ = X.t === 'field', hem = fieldJ ? 292 : 280, e = 3.6;
      const d = S(`M0 86L${nw + 2} 85C${nw + 9} 90.4 ${sh - 11} 94 ${sh} 99.4C${sh + 2.6} 101.2 ${sh + 3} 105 ${sh + 2.4} 111C${sh} 120 ${ch + e} 126 ${ch + e} 136C${ch + e} 158 ${wa + e + 2.4} 174 ${wa + e + 2.4} 192C${wa + e + 2.4} 210 ${hp + e + 1} 226 ${hp + e + 1.6} 244L${hp + e + 2.6} ${hem - 4}Q${hp + e + 2.6} ${hem} ${hp + e - 2} ${hem}L0 ${hem + 0.6}`);
      h += cloth(cx, d, f, 't');
      if (!simple) {
        if (fieldJ) {
          h += `<path d="${P(`M-5 98L5 98L5.4 ${hem}L-5.4 ${hem}Z`)}" fill="${dk(f.c, 0.1)}" stroke="${edge}" stroke-width=".5"/>` + [112, 142, 172, 202, 232, 262].map(y => dot(0, y, 1.5, '#8f7b4c') + dot(-0.4, y - 0.4, 0.5, '#fff', 0.4)).join('');
          h += both(s => `<path d="${P(`M${wa - 14} 226L${hp + 1} 224L${hp + 2.6} 268L${wa - 13} 270Z`, s)}" fill="${dk(f.c, 0.06)}" stroke="${edge}" stroke-width=".6"/><path d="${P(`M${wa - 15} 224L${hp + 2} 222L${hp + 2.4} 236L${wa - 14.6} 238Z`, s)}" fill="${lt(f.c, 0.04)}" stroke="${edge}" stroke-width=".6"/>` + dot(s * (wa - 3), 233, 1.2, '#8f7b4c') + `<path d="${P(`M14 132L${ch - 6} 130.6L${ch - 5.4} 141L14.4 142.4Z`, s)}" fill="${lt(f.c, 0.04)}" stroke="${edge}" stroke-width=".6"/>`);
          h += line(P(`M-${wa + 5} 196Q0 201 ${wa + 5} 196`), edge, 0.6, 0.5) + line(P('M-30 118C-26 150 -24 180 -24 214M32 120C28 150 27 176 27 206'), '#fff', 2.4, 0.07);
        } else {
          h += line(P(`M0 92L0 ${hem}`), edge, 1.1, 0.9) + line(P(`M1.2 92L1.2 ${hem}`), '#fff', 0.4, 0.2) + `<rect x="98.4" y="96" width="3.2" height="6" rx="1" fill="#9a9a96"/>` + both(s => line(P(`M${wa - 10} 226L${wa + 1} 250`, s), edge, 0.9, 0.8)) + line(P('M12 134L26 131'), edge, 0.9, 0.8) + line(P(`M-${hp + 5} ${hem - 8}L${hp + 5} ${hem - 8}`), edge, 0.5, 0.5) + line(P('M-30 118C-26 150 -24 180 -24 214'), '#fff', 2.4, 0.08);
        }
      }
      if (fieldJ) {
        const cc = { c: X.collarC, pat: 'cord' };
        over += both(s => shade(P(`M${nw + 1} 86L${nw + 12} 93L18 112L1 101Z`, s), 0.22) + cloth(cx, P(`M${nw - 0.4} 79.6C${nw + 4} 84 ${nw + 8} 88 ${nw + 11} 91.6L17 109.6L0.6 98.6L${nw - 3} 87Z`, s), cc, 't'));
      } else {
        over += cloth(cx, S(`M0 78L${nw + 3} 77C${nw + 5} 84 ${nw + 6} 90 ${nw + 6.6} 96Q${nw} 100.6 0 100.8`), f, 't') + (simple ? '' : line(P('M0 79L0 100'), edge, 1, 0.9) + shade(S(`M0 78L${nw + 3} 77L${nw + 3.8} 81Q${nw} 85 0 85`), 0.22));
      }
    } else if (X.t === 'gilet') {
      const hem = 257, e = 2.6;
      const d = S(`M0 86L${nw + 2} 85L${sh - 8} 95.6C${sh - 9} 112 ${ch - 2} 126 ${ch + e} 142C${ch + e} 160 ${wa + e + 1.6} 174 ${wa + e + 1.6} 192C${wa + e + 1.6} 210 ${hp + e + 0.6} 226 ${hp + e + 0.6} 242L${hp + e + 0.6} ${hem - 4}Q${hp + e + 0.6} ${hem} ${hp + e - 3} ${hem}L0 ${hem + 0.6}`);
      h += cloth(cx, d, f, 't');
      if (!simple) h += line(P(`M0 92L0 ${hem}`), edge, 1.1, 0.9) + line(P(`M1.2 92L1.2 ${hem}`), '#fff', 0.4, 0.22) + `<rect x="98.4" y="97" width="3.2" height="6" rx="1" fill="#b49b65"/>` + both(s => line(P(`M${wa - 11} 218L${wa + 1} 238`, s), edge, 1, 0.9)) + `<path d="${P(`M-${hp + e} ${hem - 6}L${hp + e} ${hem - 6}L${hp + e - 1} ${hem}L-${hp + e - 1} ${hem}Z`)}" fill="${dk(f.c, 0.2)}"/>`;
      /* the shoulders of the gilet lie over the shirt sleeves */
      over += both(s => cloth(cx, P(`M${nw + 2} 85L${sh - 6} 95.4C${sh - 4} 100 ${sh - 5} 108 ${sh - 7} 114C${sh - 9} 122 ${ch - 1} 132 ${ch + e} 142L${ch - 8} 142L${nw + 2} 100Z`, s), f, 't') + (simple ? '' : line(P(`M${sh - 6} 95.4C${sh - 4} 100 ${sh - 5} 108 ${sh - 7} 114C${sh - 9} 122 ${ch - 1} 132 ${ch + e} 142`, s), dk(f.c, 0.2), 2.2)));
      over += both(s => cloth(cx, P(`M${nw - 0.6} 78C${nw + 3} 82 ${nw + 5} 88 ${nw + 5} 95L1.4 101.6L1 93.6C${nw - 5} 90 ${nw - 2.4} 85 ${nw - 0.6} 78Z`, s), { c: dk(f.c, 0.12), pat: '' }, 't'));
    }
    return { body: h, over };
  }
  function dress(cx, O) {
    const B = cx.B, { nw, sh, ch, wa, hp } = B, D = O.dress, hem = D.hem, e = 1;
    const d = S(`M0 86L${nw + 1.5} 87C${nw + 8} 91.6 ${sh - 12} 95 ${sh - 1} 100.2C${sh + 2} 101.8 ${sh + 2} 106 ${sh + 1} 111C${sh} 118 ${ch + 1 + e} 124 ${ch + e} 134C${ch + e} 156 ${wa + e} 172 ${wa + e} 190C${wa + e + 1} 208 ${hp + 2} 224 ${hp + 3} 242C${hp + 7} 300 ${hp + 12} 360 ${hp + 14} ${hem - 3}Q${(hp + 14) / 2} ${hem + 5} 0 ${hem + 5}`);
    let h = cloth(cx, d, D.fab, 't');
    if (!cx.simple) {
      h += line(P(`M-${hp - 8} 250C-${hp - 3} 310 -${hp + 1} 360 -${hp + 3} ${hem - 2}M${hp - 8} 250C${hp - 3} 310 ${hp + 1} 360 ${hp + 3} ${hem - 2}M-5 258C-6 310 -7 370 -8 ${hem + 2}M10 252C12 310 13 370 14 ${hem + 1}`), '#000', 2.2, 0.14);
      h += line(P(`M-${ch - 7} 140C-${ch - 9} 158 -${wa - 7} 172 -${wa - 6} 188M${ch - 7} 140C${ch - 9} 158 ${wa - 7} 172 ${wa - 6} 188`), dk(D.fab.c, 0.6), 0.5, 0.4);
    }
    if (D.belt) h += `<path d="${P(`M-${wa + e + 0.6} 186L${wa + e + 0.6} 186L${wa + e + 1} 193L-${wa + e + 1} 193Z`)}" fill="${D.belt}" stroke="#000" stroke-width=".4" stroke-opacity=".6"/>` + (cx.simple ? '' : `<rect x="96.6" y="185.4" width="6.8" height="8.2" rx="1" fill="none" stroke="#b49b65" stroke-width="1"/>`);
    else if (!cx.simple) h += line(P(`M-${wa + e} 190Q0 194 ${wa + e} 190`), dk(D.fab.c, 0.6), 0.6, 0.6);
    if (D.neck === 'high') {
      h += cloth(cx, S(`M0 77L${nw + 2} 77.4C${nw + 3} 82 ${nw + 3.6} 87 ${nw + 4} 91Q${nw} 95.4 0 95.6`), D.fab, 't') + (cx.simple ? '' : shade(S(`M0 77L${nw + 2} 77.4L${nw + 2.6} 80.6Q${nw} 84 0 84`), 0.2) + dot(0, 104, 1.6, '#b49b65') + dot(0, 104, 0.7, '#f1e2b4'));
    } else {
      h += `<path d="${P(`M-${nw + 3} 88L-${nw} 83L${nw} 83L${nw + 3} 88Q0 102 -${nw + 3} 88Z`)}" fill="${cx.skin}"/>` + shade(P(`M-${nw + 1} 84L${nw + 1} 84L${nw + 3} 88Q0 96.5 -${nw + 3} 88Z`), 0.26, cx.skinSh) + line(P(`M-${nw + 3.4} 87.6Q0 103.6 ${nw + 3.4} 87.6`), dk(D.fab.c, 0.3), 1.6);
    }
    return h;
  }

  /* What the sleeves are made of, and what shows at the wrist. */
  function sleeveOf(O) {
    if (O.dress) return { f: O.dress.fab, e: 1, cuff: null };
    const X = O.outer, I = O.inner, shirtF = I && (I.t === 'shirt' || I.t === 'blouse') ? (I.check ? { c: I.c, pat: 'check', pc: I.check } : { c: I.c, pat: '' }) : I.fab;
    if (X && X.t !== 'gilet') return { f: X.fab, e: X.t === 'coat' ? 3.4 : X.t === 'cardigan' ? 2.4 : 2.6, cuff: (X.t === 'jacket' || X.t === 'coat') && I.t === 'shirt' ? I.c : null };
    return { f: shirtF, e: I.t === 'shirt' || I.t === 'blouse' ? 1 : 1.8, cuff: null, soft: I.t === 'blouse' };
  }

  function upperBody(cx, O, pose) {
    const sl = sleeveOf(O), X = O.outer;
    let h = neck(cx);
    if (O.dress) h += dress(cx, O);
    else { h += innerTop(cx, O) + midLayer(cx, O); }
    const ob = O.dress ? { body: '', over: '' } : outerBody(cx, O);
    h += ob.body;
    h += pose === 'table' ? seatedArms(cx, sl.f, sl.e, sl.cuff) : both(s => arm(cx, s, sl.f, sl.e, sl.cuff));
    return h + ob.over;
  }
  function headGroup(cx, expr, H) {
    const inner = face(cx, expr) + H.front + glasses(cx);
    /* the token carries a larger head so that hair and skin still read at 48 px */
    return `<g class="fg-head">${cx.simple ? `<g transform="translate(100 84) scale(1.34 1.4) translate(-100 -84)">${inner}</g>` : inner}</g>`;
  }

  /* The high-backed chair of the Round Table, seen from behind. */
  function chair(cx) {
    const p = cx.p;
    cx.defs.push(`<linearGradient id="${p}w" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1b110c"/><stop offset=".3" stop-color="#4a3021"/><stop offset=".6" stop-color="#2e1c13"/><stop offset="1" stop-color="#140c08"/></linearGradient><linearGradient id="${p}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2f4a3e"/><stop offset=".45" stop-color="#22362e"/><stop offset="1" stop-color="#101a16"/></linearGradient>`);
    const frame = S('M0 124C14 124 28 126 39 131C44 128 49 131 48.6 137L47 262L0 262');
    const pad = S('M0 131.6C13 131.6 26 133.4 36.6 138C39.6 139.6 41 142 41 146L40 262L0 262');
    let h = `<path d="${frame}" fill="url(#${p}w)" stroke="#0c0705" stroke-width=".8"/><path d="${pad}" fill="url(#${p}l)" stroke="#0b120f" stroke-width=".7"/>`;
    h += line(P('M-38 132C-28 127.6 -14 125.6 0 125.6'), '#8a6a4a', 0.7, 0.5);
    let studs = '';
    for (let i = 0; i <= 12; i++) { const t = i / 12, x = -36.6 + 73.2 * t, y = 138 - Math.sin(t * Math.PI) * 5.4; studs += dot(x, y - 0.6, 1.05, '#c9b47c') + dot(x - 0.3, y - 0.9, 0.4, '#fff3cf', 0.8); }
    for (let y = 152; y < 262; y += 12) studs += dot(-39.2, y, 1.05, '#c9b47c') + dot(39.2, y, 1.05, '#a8935e');
    h += studs + both(s => `<ellipse cx="${n(100 + s * 46.4)}" cy="130.6" rx="3.6" ry="4.4" fill="url(#${p}w)" stroke="#0c0705" stroke-width=".6"/>`);
    h += shade(P('M-36 140C-20 135 20 135 36 140L36 150C20 143 -20 143 -36 150Z'), 0.3) + line(P('M-22 150C-24 190 -24 230 -23 262M20 152C22 190 22 230 21 262'), '#fff', 3, 0.04);
    return h;
  }
  function backView(cx, O) {
    const B = cx.B, { nw, sh, ch, wa, hp } = B, sl = sleeveOf(O), X = O.outer, I = O.inner, f0 = cx.Fc;
    const bodyF = O.dress ? O.dress.fab : X ? X.fab : O.mid && O.mid.t === 'waistcoat' ? { c: dk(O.mid.fab.c, 0.25), pat: '' } : sl.f;
    const e = X ? 2.6 : 1;
    let h = '';
    const longHair = /long|wavy|shoulder|curlsFull/.test(cx.L.hair);
    /* neck */
    const nk = S(`M0 62L${nw} 62C${nw} 76 ${nw + 0.6} 84 ${nw + 2} 89L30 99L30 110L0 110`);
    h += `<path d="${nk}" fill="${cx.skin}"/><path d="${nk}" fill="url(#${cx.p}t)"/>`;
    /* back of the garment */
    const back = S(`M0 88L${nw + 2} 87C${nw + 9} 91 ${sh - 11} 94.4 ${sh - 1 + e * 0.4} 99.6C${sh + 2} 101.4 ${sh + 2} 105 ${sh + 1.4} 111C${sh} 120 ${ch + e} 126 ${ch + e} 136C${ch + e} 158 ${wa + e} 174 ${wa + e} 192L${hp + e} 262L0 262`);
    h += cloth(cx, back, bodyF, 't');
    if (O.mid && O.mid.t === 'bib') h += both(s => cloth(cx, P(`M${nw + 5} 88L${nw + 11} 90L4 132L-3 130Z`, s), O.mid.fab, 't'));
    h += line(P('M0 96L0 262'), dk(bodyF.c, 0.6), 0.5, 0.45) + shade(P(`M-${sh - 6} 100Q0 110 ${sh - 6} 100Q0 116 -${sh - 6} 100Z`), 0.1);
    /* arms */
    h += both(s => { const ua = 18.5 * B.lw + sl.e, o0 = sh + 2.2 + sl.e * 0.5; return cloth(cx, P(`M${sh - 9} 98.2C${sh - 3} 98.4 ${o0 - 0.4} 101.6 ${o0 + 0.5} 110C${o0 + 2} 130 ${o0 + 4} 160 ${o0 + 4} 190C${o0 + 4} 220 ${o0 + 2} 245 ${o0} 262L${o0 - ua + 2} 262C${o0 - ua} 220 ${o0 + 0.5 - ua} 160 ${o0 + 0.5 - ua} 134C${o0 + 0.5 - ua} 122 ${sh - 13} 107 ${sh - 9} 98.2Z`, s), sl.f, 'c'); });
    if (X && X.t === 'gilet') h += both(s => cloth(cx, P(`M${nw + 2} 87L${sh - 6} 95.4C${sh - 4} 100 ${sh - 5} 108 ${sh - 7} 114C${sh - 9} 122 ${ch - 1} 132 ${ch + 2.6} 142L${ch - 8} 142L${nw + 2} 100Z`, s), X.fab, 't'));
    /* collar */
    const collar = (c, y0, y1, w) => { const d = S(`M0 ${y0}L${nw + w} ${y0 + 1}C${nw + w + 2} ${y0 + 4} ${nw + w + 3} ${y1 - 3} ${nw + w + 3.4} ${y1}Q${nw} ${y1 + 4} 0 ${y1 + 4}`); return cloth(cx, d, c, 't'); };
    if (O.dress) h += O.dress.neck === 'high' ? collar(O.dress.fab, 76, 90, 1.6) : line(P(`M-${nw + 3} 87Q0 93 ${nw + 3} 87`), dk(O.dress.fab.c, 0.3), 1.6);
    else {
      if (I.t === 'shirt' || I.t === 'blouse') h += collar({ c: lt(I.c, 0.1), pat: '' }, 77, 86, 1.2);
      else if (I.t === 'roll') h += collar(I.fab, 72.6, 90, 2.2) + line(P(`M-${nw + 3} 80Q0 84 ${nw + 3} 80`), dk(I.fab.c, 0.6), 0.6, 0.6);
      else if (I.collar) h += collar({ c: I.collar, pat: '' }, 78, 86, 1.2);
      if (I.yoke && !X) { const y = S(`M0 90L${nw + 3} 88L${sh - 5} 99.6Q${sh * 0.5} 120 0 122`); h += `<path d="${y}" fill="${I.yoke}"/><path d="${y}" fill="${cx.pat({ c: I.yoke, pat: 'fair' })}"/><path d="${y}" fill="url(#${cx.p}t)"/>`; }
      if (X && (X.t === 'jacket' || X.t === 'coat')) h += collar(X.lapelC ? { c: X.lapelC, pat: '' } : X.fab, 80.6, 92, 3.4);
      else if (X && X.t === 'field') h += collar({ c: X.collarC, pat: 'cord' }, 79.6, 94, 4);
      else if (X && X.t === 'gilet') h += collar({ c: dk(X.fab.c, 0.12), pat: '' }, 78, 93, 3);
      else if (X && X.t === 'cardigan') h += collar({ c: dk(X.fab.c, 0.16), pat: '' }, 82, 90, 3);
      else if (X && X.t === 'shell') h += collar(X.fab, 77, 92, 4) + cloth(cx, S(`M0 92L${nw + 8} 92C${nw + 16} 100 ${nw + 16} 118 ${nw + 6} 128Q${nw} 132 0 132`), { c: dk(X.fab.c, 0.08), pat: '' }, 't') + line(P('M0 94L0 130'), dk(X.fab.c, 0.6), 0.6, 0.6);
    }
    /* head */
    const hd = S(headOutline(Object.assign({}, f0, { cn: f0.cn + 2, cy: 73 })));
    let head = (longHair ? '' : both(s => `<path d="${P(`M${f0.tw - 0.8} 44.5C${f0.tw + 3.2} 42.5 ${f0.tw + 4} 48 ${f0.tw + 3} 53C${f0.tw + 2.3} 57 ${f0.tw + 0.6} 59.5 ${f0.cw - 1.4} 58Z`, s)}" fill="${mix(cx.skin, cx.skinSh, s > 0 ? 0.45 : 0.25)}" stroke="${cx.skinSh}" stroke-width=".4"/>`));
    head += `<path d="${hd}" fill="${cx.skin}"/><path d="${hd}" fill="url(#${cx.p}s)"/>` + hairBack(cx);
    if (cx.L.glasses !== 'none' && !longHair) head += both(s => line(P(`M${f0.tw + 0.4} 47.4L${f0.tw + 2.8} 48.6`, s), cx.L.glasses === 'tortoise' ? '#4a2a18' : cx.L.glasses === 'rect' ? '#1d1a19' : '#8f7b4c', 0.9));
    h = `<g class="fg-up">${h}<g class="fg-head">${head}</g></g>`;
    return h + chair(cx);
  }

  const VB = { bust: [30, 2, 140, 150], standing: [24, -24, 152, 500], seated: [20, 2, 160, 193.4], seatedBack: [20, 2, 160, 252], token: [14, -30, 172, 506] };
  F.BOX = VB;
  F.svg = function (look, view, opts) {
    opts = opts || {};
    const L = F.normalize(look); view = F.VIEWS.indexOf(view) >= 0 ? view : 'bust';
    const expr = F.EXPRESSIONS.indexOf(opts.expr) >= 0 ? opts.expr : 'neutral', which = opts.outfit === 'mission' ? 'mission' : 'everyday';
    const O = which === 'mission' ? MOUTFIT[L.missionOutfit] : OUTFIT[L.outfit];
    const cx = context(L, view, expr, which), vb = VB[view];
    let body = '';
    if (view === 'seatedBack') body = backView(cx, O);
    else {
      const H = hair(cx), full = view === 'standing' || view === 'token';
      let lower = '';
      if (full) lower = (O.inner && (O.inner.t === 'shirt' || O.inner.t === 'blouse' || O.inner.tuck)) || O.dress ? '' : legs(cx, O, 0);
      const tucked = full && !lower;
      let h = '';
      if (full) h += `<ellipse cx="100" cy="468" rx="${view === 'token' ? 46 : 52}" ry="${view === 'token' ? 9 : 7}" fill="url(#${cx.p}g)"/>`;
      /* a shell's hood lies behind the neck */
      const hood = O.outer && O.outer.t === 'shell' ? cloth(cx, S(`M0 70L${cx.B.nw + 7} 73C${cx.B.nw + 13} 80 ${cx.B.nw + 15} 90 ${cx.B.nw + 13} 99L0 99`), { c: dk(O.outer.fab.c, 0.18), pat: '' }, 't') : '';
      if (tucked) {
        /* shirts, blouses and tucked knits go under the waistband; a dress hides the legs it needs */
        const U = neck(cx) + (O.dress ? '' : innerTop(cx, O));
        const sl = sleeveOf(O), ob = O.dress ? { body: '', over: '' } : outerBody(cx, O);
        h += `<g class="fg-up">${H.behind}${hood}${U}</g>` + legs(cx, O, O.dress ? O.dress.hem : 0);
        h += `<g class="fg-up">${O.dress ? dress(cx, O) : midLayer(cx, O)}${ob.body}${both(s => arm(cx, s, sl.f, sl.e, sl.cuff))}${ob.over}${H.mid}${headGroup(cx, expr, H)}</g>`;
      } else {
        h += lower + `<g class="fg-up">${H.behind}${hood}${upperBody(cx, O, view === 'seated' ? 'table' : 'hang')}${H.mid}${headGroup(cx, expr, H)}</g>`;
      }
      if (view === 'standing') { const k = HEIGHT[L.height].k; body = `<g transform="translate(100 469.4) scale(${k}) translate(-100 -469.4)">${h}</g>`; }
      else if (view === 'token') body = `<g transform="translate(100 469.4) scale(1.16 1) translate(-100 -469.4)">${h}</g>`;
      else body = h;
    }
    const label = opts.title ? ` role="img" aria-label="${esc(opts.title)}"` : ' aria-hidden="true"';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb.join(' ')}" width="${vb[2]}" height="${vb[3]}" class="fg fg-${view}" data-expr="${expr}" style="--fg-d:-${(parseInt(cx.p.slice(1, 5), 36) % 50) / 10}s"${label}>${opts.title ? `<title>${esc(opts.title)}</title>` : ''}<defs>${baseDefs(cx)}${cx.defs.join('')}</defs>${body}</svg>`;
  };

  const safeUrl = u => typeof u === 'string' && u.length < 200000 && /^(https?:\/\/|\/|\.\.?\/|blob:|data:image\/(png|jpeg|webp);base64,|[A-Za-z0-9_][A-Za-z0-9_\-./%?=&]*$)/.test(u) && !/^\s*javascript:/i.test(u);
  F.html = function (character, view, opts) {
    opts = opts || {};
    const ch = character || {}; view = F.VIEWS.indexOf(view) >= 0 ? view : 'bust';
    const expr = F.EXPRESSIONS.indexOf(opts.expr) >= 0 ? opts.expr : 'neutral';
    const views = ch.art && typeof ch.art === 'object' && ch.art.views && typeof ch.art.views === 'object' ? ch.art.views : null;
    let url = null;
    if (views) {
      const wanted = [];
      if (opts.outfit === 'mission') wanted.push(view + '-mission');
      else { if (expr !== 'neutral') wanted.push(view + '-' + expr); wanted.push(view); }
      for (const k of wanted) if (safeUrl(views[k])) { url = views[k]; break; }
    }
    const inner = url ? `<img src="${esc(url)}" alt="${esc(opts.title || '')}" draggable="false">` : F.svg(ch.look, view, opts);
    return `<span class="fig fig-${view}${url ? ' fig-art' : ''}" data-char="${esc(ch.id == null ? '' : ch.id)}:${esc(ch.v == null ? '' : ch.v)}" data-look="${F.key(ch)}">${inner}</span>`;
  };

  /* What this system really does, so that no screen claims more. */
  F.SUPPORT = {
    kind: 'Drawn 2.5D stand-in: flat front-facing vector drawings with soft shading, built from one shared geometry. Not photographic and not a likeness.',
    views: {
      bust: 'Head and shoulders, front. Three expressions.',
      standing: 'Full body, front, feet on a ground line, transparent background. Everyday or mission outfit. Height option applies here.',
      seated: 'Front view at a table: head, torso and forearms folded on the table, cut at the table line. The scene supplies the table.',
      seatedBack: 'From behind in a high-backed chair: chair back, shoulders, collar and the back of the head with the same hair.',
      token: 'Small simplified full-body figure with a larger head and no cloth weave, for 48 to 90 px on a map. Everyday or mission outfit.'
    },
    expressions: ['neutral', 'thoughtful', 'surprised'],
    expressionsApplyTo: ['bust', 'standing', 'seated'],
    outfits: { everyday: 'all views', mission: 'drawn in every view when asked for; meant for standing and token' },
    animations: [
      'idle: slow breathing and a very slight sway (CSS, on standing, seated, seatedBack and bust)',
      'blink: eyelids close briefly every few seconds (CSS, front views except token)',
      'speaking: add class "speaking" to the .fig wrapper for a gentle lift, glow and nod. It is emphasis, not mouth movement.'
    ],
    reducedMotion: 'All three animations stop when the device asks for reduced motion.',
    artSlots: ['bust', 'bust-thoughtful', 'bust-surprised', 'standing', 'standing-mission', 'seated', 'seatedBack', 'token', 'token-mission'],
    notSupported: ['rotation or any angle other than front and back-seated', 'lip sync', 'rigged limbs or walking', 'gestures or changes of pose', 'side or three-quarter views', 'expressions in the back view or the token', 'photographic rendering', 'a likeness made from a photograph (needs the portrait service; the drawn stand-in is never presented as one)', 'hats, jewellery or props', 'children or teenage figures']
  };
})(typeof window !== 'undefined' ? window : globalThis);
