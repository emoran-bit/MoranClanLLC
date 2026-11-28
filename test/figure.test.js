/* Checks for CASTLE.figure that need no browser.   node test/figure.test.js */
const path = require('path');
require(path.join(__dirname, '../public/js/core/ns.js'));
require(path.join(__dirname, '../public/js/client/figure.js'));
const F = globalThis.CASTLE.figure, rng = globalThis.CASTLE.rng;
let pass = 0, fail = 0;
const ok = (cond, what) => { if (cond) pass++; else { fail++; console.log('FAIL: ' + what); } };
const KEYS = Object.keys(F.OPTIONS), allowed = k => F.OPTIONS[k].map(o => o.id);
const valid = L => L && L.v === F.VERSION && Object.keys(L).sort().join() === ['v'].concat(KEYS).sort().join() && KEYS.every(k => allowed(k).includes(L[k]));

/* the contract's surface */
ok(F.VERSION === 1, 'VERSION is 1');
ok(F.VIEWS.join() === 'bust,standing,seated,seatedBack,token', 'VIEWS');
ok(F.EXPRESSIONS.join() === 'neutral,thoughtful,surprised', 'EXPRESSIONS');
ok(['build', 'height', 'skin', 'face', 'hair', 'hairColor', 'eyes', 'brows', 'facialHair', 'glasses', 'age', 'outfit', 'missionOutfit'].every(k => Array.isArray(F.OPTIONS[k]) && F.OPTIONS[k].length > 1 && F.OPTIONS[k].every(o => typeof o.id === 'string' && typeof o.label === 'string' && o.label)), 'OPTIONS has every group, each with id and label');
ok(F.SUPPORT && F.SUPPORT.views && F.VIEWS.every(v => typeof F.SUPPORT.views[v] === 'string') && Array.isArray(F.SUPPORT.animations) && Array.isArray(F.SUPPORT.notSupported) && ['rotation', 'lip sync', 'rigged limbs'].every(w => F.SUPPORT.notSupported.some(x => x.includes(w))), 'SUPPORT is honest plain data');
ok(JSON.stringify(F.SUPPORT) === JSON.stringify(JSON.parse(JSON.stringify(F.SUPPORT))), 'SUPPORT is plain JSON');

/* normalize never throws and never lets anything through */
const hostile = { get build() { throw new Error('boom'); }, skin: 's1' };
const garbage = [undefined, null, 0, 1, '', 'look', true, [], [1, 2], {}, () => 1, NaN, { v: 99 }, { build: 7, skin: null, hair: {}, outfit: ['tweed'] }, { build: '<script>alert(1)</script>', outfit: 'javascript:1', hair: '"><svg onload=1>', extra: 'x', __proto__: { evil: 1 } },
  { build: 'constructor', skin: '__proto__', face: 'toString', hair: 'hasOwnProperty' }, hostile, Object.create(null), new Proxy({}, { get() { throw new Error('proxy'); } }), JSON.parse('{"__proto__":{"build":"stocky"},"build":"nope"}')];
garbage.forEach((g, i) => { let L, threw = false; try { L = F.normalize(g); } catch (e) { threw = true; } ok(!threw, 'normalize does not throw on garbage #' + i); ok(valid(L), 'normalize returns only allowed values for garbage #' + i); });
ok(JSON.stringify(F.normalize({})) === JSON.stringify(F.normalize(null)), 'missing values fall back to the same defaults');
const good = F.PRESETS[3].look; ok(JSON.stringify(F.normalize(good)) === JSON.stringify(good), 'a valid look passes through unchanged');
ok(F.normalize(good) !== good, 'normalize returns a new object');
ok(!('extra' in F.normalize({ extra: 1, role: 'traitor' })) && !('role' in F.normalize({ role: 'traitor' })), 'unknown keys are dropped');
ok(F.normalize(hostile).skin === 's1', 'good values survive beside a hostile one');

/* presets */
ok(F.PRESETS.length === 16, 'sixteen presets');
ok(F.PRESETS.every((p, i) => p.id === 'p' + String(i + 1).padStart(2, '0') && typeof p.label === 'string' && p.label && valid(p.look) && JSON.stringify(F.normalize(p.look)) === JSON.stringify(p.look)), 'every preset is valid and already normal');
ok(new Set(F.PRESETS.map(p => JSON.stringify(p.look))).size === 16 && new Set(F.PRESETS.map(p => p.label)).size === 16, 'presets are all different');
const spread = k => new Set(F.PRESETS.map(p => p.look[k])).size;
ok(spread('skin') >= 6 && spread('age') === 3 && spread('build') >= 5 && spread('hair') >= 10 && spread('outfit') >= 10 && F.PRESETS.some(p => p.look.glasses !== 'none'), 'presets vary in skin, age, build, hair, outfit and glasses');

/* random */
const r = rng(42); let rv = true; const seen = new Set();
for (let i = 0; i < 400; i++) { const L = F.random(r); rv = rv && valid(L); seen.add(JSON.stringify(L)); }
ok(rv, 'random looks are valid'); ok(seen.size > 380, 'random looks vary');
ok(JSON.stringify(F.random(rng(7))) === JSON.stringify(F.random(rng(7))), 'random is seeded');

/* drawing: deterministic, safe, well formed */
const looks = F.PRESETS.map(p => p.look).concat([F.normalize(null)]); const r2 = rng(9); for (let i = 0; i < 60; i++) looks.push(F.random(r2));
F.OPTIONS.outfit.forEach(o => looks.push(F.normalize({ outfit: o.id }))); F.OPTIONS.missionOutfit.forEach(o => looks.push(F.normalize({ missionOutfit: o.id }))); F.OPTIONS.hair.forEach(o => looks.push(F.normalize({ hair: o.id, facialHair: 'fullBeard' })));
let same = true, safe = true, formed = true, sized = 0, numbers = true, ids = true;
const unsafe = /<script|<foreignObject|<iframe|javascript:|\son[a-z]+\s*=|<image|href\s*=/i;
for (const L of looks) for (const v of F.VIEWS) for (const e of F.EXPRESSIONS) for (const of of ['everyday', 'mission']) {
  if (e !== 'neutral' && of === 'mission') continue;
  const a = F.svg(L, v, { expr: e, outfit: of }), b = F.svg(JSON.parse(JSON.stringify(L)), v, { expr: e, outfit: of });
  same = same && a === b; safe = safe && !unsafe.test(a); numbers = numbers && !/NaN|undefined|Infinity/.test(a);
  formed = formed && a.startsWith('<svg ') && a.endsWith('</svg>') && (a.match(/<g[ >]/g) || []).length === (a.match(/<\/g>/g) || []).length && (a.match(/<svg/g) || []).length === 1;
  const defined = new Set((a.match(/ id="[^"]+"/g) || []).map(s => s.slice(5, -1))), used = (a.match(/url\(#[^)]+\)/g) || []).map(s => s.slice(5, -1));
  ids = ids && used.every(u => defined.has(u)) && defined.size === (a.match(/ id="/g) || []).length;
  sized = Math.max(sized, a.length);
}
ok(same, 'the same look gives byte-identical SVG in every view, expression and outfit');
ok(safe, 'no SVG contains script, event-handler attributes, links or embedded content');
ok(numbers, 'no NaN or undefined in any drawing'); ok(formed, 'every drawing is one balanced svg'); ok(ids, 'every gradient, pattern and clip that is used is defined once');
ok(sized < 60000, 'drawings stay small (largest ' + sized + ' bytes)');
ok(F.svg({ outfit: '"><script>' }, 'bust') === F.svg(null, 'bust'), 'a bad look draws the default person');
ok(F.svg(good, 'no-such-view') === F.svg(good, 'bust'), 'an unknown view falls back to the bust');
ok(F.svg(good, 'bust', { expr: 'thoughtful' }) !== F.svg(good, 'bust') && F.svg(good, 'bust', { expr: 'surprised' }) !== F.svg(good, 'bust'), 'expressions change the bust');
ok(F.svg(good, 'standing', { outfit: 'mission' }) !== F.svg(good, 'standing') && F.svg(good, 'token', { outfit: 'mission' }) !== F.svg(good, 'token'), 'the mission outfit changes standing and token');
const titled = F.svg(good, 'bust', { title: '"><script>alert(1)</script><x onload="1' });
ok(!/<script|<x /.test(titled) && titled.includes('aria-label="&quot;&gt;&lt;script&gt;') && F.svg(good, 'bust', { title: 'A & B' }).includes('A &amp; B'), 'titles are escaped');
ok(new Set(F.VIEWS.map(v => F.svg(good, v))).size === 5, 'the five views are different drawings');

/* key */
const ch = { id: 'a1', v: 3, route: 'custom', look: good, art: null };
ok(typeof F.key(ch) === 'string' && F.key(ch).length > 0 && F.key(ch).length <= 12 && /^[a-z0-9]+$/.test(F.key(ch)), 'key is a short plain string');
ok(F.key(ch) === F.key(JSON.parse(JSON.stringify(ch))), 'key is stable');
ok(F.key(ch) !== F.key(Object.assign({}, ch, { v: 4 })), 'key changes with the version');
ok(F.key(ch) !== F.key(Object.assign({}, ch, { id: 'a2' })), 'key changes with the id');
ok(KEYS.every(k => { const other = allowed(k).find(x => x !== good[k]); return F.key(ch) !== F.key(Object.assign({}, ch, { look: Object.assign({}, good, { [k]: other }) })); }), 'key changes when any part of the look changes');
ok(F.key(ch) === F.key(Object.assign({}, ch, { look: Object.assign({ junk: 1 }, good) })), 'key ignores unknown keys in the look');
let kt = false; try { F.key(null); F.key({}); F.key({ look: 5 }); } catch (e) { kt = true; } ok(!kt, 'key does not throw');

/* html */
const h = F.html(ch, 'seated');
ok(h.startsWith('<span class="fig fig-seated" data-char="a1:3" data-look="' + F.key(ch) + '">') && h.endsWith('</svg></span>'), 'html wraps the drawing as the contract says');
ok(F.VIEWS.every(v => F.html(ch, v).includes('data-look="' + F.key(ch) + '"')), 'every view of a character carries the same key');
const art = Object.assign({}, ch, { route: 'photo', art: { views: { standing: 'https://cdn.example/x/standing.png', bust: '/art/b.png', 'bust-surprised': 'https://cdn.example/x/bs.png', seated: 'javascript:alert(1)', token: '" onerror="alert(1)' } } });
ok(/<img src="https:\/\/cdn\.example\/x\/standing\.png"/.test(F.html(art, 'standing')) && !F.html(art, 'standing').includes('<svg'), 'art is shown when the view has it');
ok(F.html(art, 'bust', { expr: 'surprised' }).includes('bs.png') && F.html(art, 'bust', { expr: 'thoughtful' }).includes('/art/b.png'), 'expression art is used, falling back to the plain bust');
ok(F.html(art, 'seatedBack').includes('<svg'), 'a view without art falls back to the drawing');
ok(F.html(art, 'seated').includes('<svg') && !F.html(art, 'seated').includes('javascript:'), 'a javascript: URL is refused');
ok(F.html(art, 'token').includes('<svg') && !/onerror/.test(F.html(art, 'token')), 'a URL that tries to break out of the attribute is refused');
ok(!/<script/.test(F.html({ id: '"><script>x</script>', v: '"><b>', look: null }, 'bust')), 'ids are escaped');
let ht = false; try { F.html(null, 'bust'); F.html({}, 'x'); F.html({ art: { views: null } }, 'bust'); F.html({ art: 'x' }, 'bust'); } catch (e) { ht = true; } ok(!ht, 'html does not throw on a broken character');

console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'all ' + pass + ' figure checks passed');
process.exit(fail ? 1 : 0);
