/* House of Traitors: shared-screen missions.
   A shared mission is one game that everybody plays together: the television shows it, every phone is a controller,
   and the rules run on the server. Each mission file calls CASTLE.shared.register(def). See public/js/shared/CONTRACT.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE = root.CASTLE || {};
  const REQUIRED = ['init', 'next', 'tick', 'input', 'done', 'pub', 'priv', 'result'];
  C.shared = {
    _all: {},
    register(def) {
      if (!def || !def.id || !def.rules) throw new Error('A shared mission needs an id and rules');
      REQUIRED.forEach(k => { if (typeof def.rules[k] !== 'function') throw new Error('Shared mission ' + def.id + ' is missing rules.' + k); });
      this._all[def.id] = def; return def;
    },
    get(id) { return this._all[id]; },
    list() { return Object.keys(this._all).map(k => this._all[k]); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
