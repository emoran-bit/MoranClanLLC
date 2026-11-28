/* The Castle: namespace, seeded randomness and small utilities.
   Loads first, in the browser and in Node (headless simulations). */
(function (root) {
  'use strict';
  const C = root.CASTLE = root.CASTLE || {};
  C.version = '0.1.0';

  /* Seeded generator (mulberry32). Its state is one integer, so a save can restore it exactly. */
  C.rng = function (seed) {
    let a = (seed >>> 0) || 1;
    const f = function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    f.state = () => a;
    f.setState = s => { a = s >>> 0; };
    f.fork = () => C.rng(Math.floor(f() * 4294967296));
    return f;
  };

  const U = C.util = {};
  U.clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  U.lerp = (a, b, t) => a + (b - a) * t;
  U.pick = (arr, r) => arr[Math.floor(r() * arr.length)];
  U.shuffle = (arr, r) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  U.sample = (arr, n, r) => U.shuffle(arr, r).slice(0, n);
  U.sum = arr => arr.reduce((a, b) => a + b, 0);
  U.range = n => Array.from({ length: n }, (_, i) => i);
  U.money = n => '$' + Math.round(n).toLocaleString('en-US');
  U.cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  U.list = names => names.length < 2 ? (names[0] || '') : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1];
  U.esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Weighted choice: items is [[value, weight], ...]. */
  U.weighted = (items, r) => { const total = U.sum(items.map(i => Math.max(0, i[1]))); if (total <= 0) return items[0][0]; let x = r() * total; for (const [v, w] of items) { x -= Math.max(0, w); if (x <= 0) return v; } return items[items.length - 1][0]; };
  /* Index of the largest value; ties broken by the generator so results stay seeded. */
  U.argmax = (arr, fn, r) => { let best = -Infinity, out = []; arr.forEach(x => { const v = fn(x); if (v > best + 1e-9) { best = v; out = [x]; } else if (Math.abs(v - best) <= 1e-9) out.push(x); }); return out.length > 1 && r ? U.pick(out, r) : out[0]; };

  /* Mission registry. Each mission file calls CASTLE.missions.register(def). */
  C.missions = {
    _all: {},
    register(def) { if (!def || !def.id || typeof def.start !== 'function') throw new Error('Mission needs an id and a start(ctx) function'); this._all[def.id] = def; return def; },
    get(id) { return this._all[id]; },
    list() { return Object.keys(this._all).map(k => this._all[k]); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
