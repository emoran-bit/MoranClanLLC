/* The game's one server function. All the work is in server/game.js. */
'use strict';
const { handle } = require('../server/game');
module.exports = async (req, res) => {
  let out;
  try { out = await handle({ method: req.method, headers: req.headers || {}, query: req.query || {}, body: typeof req.body === 'string' ? safe(req.body) : req.body }); }
  catch (e) { console.error('game', e && e.message); out = { status: 500, body: { ok: false, error: 'server' } }; }
  res.statusCode = out.status;
  res.setHeader('content-type', 'application/json; charset=utf-8');
  res.setHeader('cache-control', 'no-store');
  res.end(JSON.stringify(out.body));
};
function safe(s) { try { return JSON.parse(s); } catch (e) { return {}; } }
