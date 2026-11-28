/* Loads the rules, the wording and the mission rules into this process. The same files run in the browser. */
'use strict';
const path = require('path');
globalThis.CASTLE = globalThis.CASTLE || {};
const pub = f => require(path.join(__dirname, '..', 'public', 'js', f));
pub('core/ns.js'); pub('content/cast.js'); pub('client/portraits.js'); pub('core/engine.js'); pub('ai/agents.js'); pub('core/season.js'); pub('content/lines.js'); pub('shared/registry.js');
try { pub('client/figure.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
try { pub('shared/lantern.js'); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
module.exports = globalThis.CASTLE;
