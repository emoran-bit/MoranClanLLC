/* House of Traitors: the game server. One entry point, handle(req), used by the Vercel function and by the local test server.

   Every request that changes anything must carry the caller's own sign-in token. The server asks the sign-in service who
   that is, and from then on acts only for that one device. The secret key that lets this code reach the database is read
   from the server's environment and is never sent anywhere else. */
'use strict';
const crypto = require('crypto');
const C = require('./load');
const { replay } = require('./conductor');
const E = C.engine;

const env = (...names) => { for (const n of names) if (process.env[n]) return process.env[n].trim(); return ''; };
const cfg = () => ({
  url: env('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, ''),
  pub: env('SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY', 'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  secret: env('SUPABASE_SECRET_KEY', 'SUPABASE_SERVICE_ROLE_KEY'),
  testSpeed: env('HOUSE_TEST_SPEED') === '1',
  portrait: !!env('PORTRAIT_API_KEY')
});
const BUCKET = 2048;
const pad = obj => { const s = JSON.stringify(obj), need = BUCKET - ((s.length + 7) % BUCKET); return s.slice(0, -1) + (s.length > 2 ? ',' : '') + '"_":"' + crypto.randomBytes(Math.ceil(need * 0.75) + 3).toString('base64').slice(0, need) + '"}'; };
const tidy = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const fail = (status, error, extra) => ({ status, body: Object.assign({ ok: false, error }, extra || {}) });

async function rpc(name, args) {
  const c = cfg(), headers = { 'content-type': 'application/json', apikey: c.secret };
  if (c.secret.startsWith('eyJ')) headers.authorization = 'Bearer ' + c.secret;
  const res = await fetch(c.url + '/rest/v1/rpc/' + name, { method: 'POST', headers, body: JSON.stringify(args) });
  const text = await res.text();
  if (!res.ok) { const e = new Error('database ' + name + ' ' + res.status); e.detail = text.slice(0, 300); throw e; }
  return text ? JSON.parse(text) : null;
}

/* Who is calling? The answer comes from the sign-in service, never from anything the caller says about itself. */
const known = new Map();
async function whoIs(token) {
  if (!token || token.length > 4096) return null;
  const key = crypto.createHash('sha256').update(token).digest('hex'), hit = known.get(key), nowS = Date.now() / 1000;
  if (hit && hit.until > nowS) return hit.uid;
  const c = cfg(), res = await fetch(c.url + '/auth/v1/user', { headers: { apikey: c.pub, authorization: 'Bearer ' + token } });
  if (!res.ok) return null;
  const u = await res.json(); if (!u || !u.id) return null;
  let exp = nowS + 60; try { exp = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).exp || exp; } catch (e) {}
  if (known.size > 5000) known.clear();
  known.set(key, { uid: u.id, until: Math.min(exp, nowS + 300) });
  return u.id;
}

const pidFor = (uid, room) => 'p' + crypto.createHash('sha256').update(uid + ':' + room).digest('hex').slice(0, 10);
function cleanSettings(s, old) {
  s = Object.assign({}, old || {}, s || {});
  const mode = s.mode === 'mixed' ? 'mixed' : 'people';
  return { mode, ai: mode === 'mixed' ? Math.max(0, Math.min(11, s.ai | 0)) : 0, minutes: [0, 45, 60, 90, 120, 180, 240].includes(+s.minutes) ? +s.minutes : 0, difficulty: [0, 1, 2].includes(+s.difficulty) ? +s.difficulty : 1,
    stakes: tidy(s.stakes == null ? 'Play money' : s.stakes, 40), recruit: !!s.recruit, takeover: false, format: 'season' };
}
function cleanCharacter(ch, old, pid) {
  const F = C.figure, route = ch && ['preset', 'custom', 'photo'].includes(ch.route) ? ch.route : 'preset';
  const look = F && F.normalize ? F.normalize(ch && ch.look) : null;
  const same = old && JSON.stringify(old.look) === JSON.stringify(look) && old.route === route;
  return { id: 'c_' + pid, v: same ? old.v : ((old && old.v) || 0) + 1, route: route === 'photo' ? 'custom' : route, look, art: null };
}
function lobbyPub(room, members, settings) {
  const players = members.filter(m => m.kind === 'player'), total = players.length + settings.ai, rs = E.ruleset(total);
  return { started: false, code: room.code, settings, players: players.map(m => ({ pid: m.pid, name: m.name, character: m.character })),
    counts: { humans: players.length, ai: settings.ai, total }, ruleset: rs,
    canStart: rs.ok, why: total < rs.min ? `A season needs at least ${rs.min} at the table. ${players.length} ${players.length === 1 ? 'person has' : 'people have'} joined.` : total > rs.max ? `A table seats at most ${rs.max}.` : '' };
}

/* Work out the room's state at this moment from what was recorded, and store it. */
async function materialize(L, extra) {
  const room = L.room, roster = room.settings.roster || [];
  const byPid = {}; L.members.forEach(m => { byPid[m.pid] = m; });
  const players = roster.map(p => ({ pid: p.pid, name: p.name, character: (byPid[p.pid] || {}).character || p.character || null }));
  const out = await replay({ seed: Number(room.seed), settings: room.settings, players, inputs: L.inputs || [], now: L.now, snap: L.snap || null });
  const views = {}; Object.keys(out.mine).forEach(pid => { views[pid] = pad(out.mine[pid]); });
  out.pub.code = room.code;
  const seq = Math.max(Number(room.mat_seq) || 0, out.used || 0, ...(L.inputs || []).map(i => i.seq));
  const poke = out.pub.m ? { m: out.pub.m } : null;
  const res = await rpc('mc_commit', { p_room: room.id, p_season: room.season, p_mat_seq: seq, p_at: L.now, p_pub: out.pub, p_stage: out.stage, p_views: views, p_wake: out.wake, p_snap: out.snap ? { S: out.snap.S, K: out.snap.K } : null, p_snap_used: out.snap ? out.snap.used : 0, p_status: null, p_poke: Object.assign({}, poke, extra || {}) });
  return { out, res };
}

async function handle(req) {
  const c = cfg(), body = req.body && typeof req.body === 'object' ? req.body : {}, op = tidy(body.op || req.query.op || '', 20);
  if (op === 'config' || (!op && req.method === 'GET')) return { status: 200, body: { ok: true, url: c.url, key: c.pub, ready: !!(c.url && c.pub && c.secret), portrait: c.portrait, version: C.version } };
  if (op === 'health') return { status: 200, body: await health() };
  if (!(c.url && c.pub && c.secret)) return fail(503, 'not_configured');
  if (req.method !== 'POST') return fail(405, 'post_only');
  if (JSON.stringify(body).length > 6000) return fail(413, 'too_large');
  const uid = await whoIs(String(req.headers.authorization || '').replace(/^Bearer\s+/i, ''));
  if (!uid) return fail(401, 'sign_in');
  const code = tidy(body.code, 8).toUpperCase();

  if (op === 'create') {
    const settings = cleanSettings(body.settings), speed = c.testSpeed ? Math.max(1, Math.min(60, +body.speed || 1)) : 1, letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    for (let i = 0; i < 6; i++) {
      const code2 = Array.from(crypto.randomBytes(4), b => letters[b % letters.length]).join('');
      const r = await rpc('mc_create', { p_uid: uid, p_code: code2, p_settings: settings, p_speed: speed, p_pub: lobbyPub({ code: code2 }, [], settings) });
      if (r && r.id) return { status: 200, body: { ok: true, code: r.code, room: r.id } };
    }
    return fail(500, 'no_code');
  }
  if (!/^[A-Z]{4}$/.test(code)) return fail(400, 'bad_code');

  if (['input', 'post', 'm', 'skip'].includes(op)) {
    const d = op === 'input' ? { key: tidy(body.key, 40), value: body.value === undefined ? null : body.value, n: +body.n || 0 } : op === 'post' ? { id: tidy(body.id, 24), to: tidy(body.to, 40), text: tidy(body.text, 240), intent: body.intent || null } : op === 'm' ? { id: tidy(body.id, 24), action: body.action || {} } : {};
    const L = await rpc('mc_act', { p_code: code, p_uid: uid, p_op: op, p_d: d });
    if (!L || L.error) return fail(L && L.error === 'stranger' ? 403 : 409, (L && L.error) || 'gone');
    const { out, res } = await materialize(L);
    const me = out.mine[L.pid] || null;
    return { status: 200, body: { ok: true, v: res && res.version, last: me && me.m ? me.m.last : null, m: op === 'm' && me ? me.m || null : undefined, me: op === 'm' ? null : me } };
  }

  const L = await rpc('mc_load', { p_code: code, p_inputs: op === 'tick' || op === 'start' });
  if (!L) return fail(404, 'gone');
  const room = L.room, me = L.members.find(m => m.uid === uid) || null, screen = !!me && me.kind === 'screen';
  const relobby = async (settings, version) => rpc('mc_room_update', { p_room: room.id, p_version: version == null ? null : version, p_patch: { settings, pub: lobbyPub(room, (await rpc('mc_load', { p_code: code, p_inputs: false })).members, settings) }, p_poke: null });

  if (op === 'join') {
    const name = tidy(body.name, 16);
    if (!name) return fail(400, 'name');
    if (me && me.kind === 'screen') return fail(409, 'screen');
    if (room.status !== 'lobby' && !me) return fail(409, 'started');
    if (room.status !== 'lobby') return { status: 200, body: { ok: true, pid: me.pid, seated: true } };
    if (!me && L.members.filter(m => m.kind === 'player').length >= E.MAX_TABLE) return fail(409, 'full');
    const pid = me ? me.pid : pidFor(uid, room.id);
    if (L.members.some(m => m.kind === 'player' && m.pid !== pid && m.name.toLowerCase() === name.toLowerCase())) return fail(409, 'name_taken');
    const character = cleanCharacter(body.character, me && me.character, pid);
    await rpc('mc_member_put', { p_room: room.id, p_uid: uid, p_pid: pid, p_name: name, p_character: character });
    await relobby(cleanSettings(room.settings));
    return { status: 200, body: { ok: true, pid, seated: true, character } };
  }
  if (!me) return fail(403, 'stranger');
  if (op === 'leave' && !screen && room.status === 'lobby') { await rpc('mc_member_drop', { p_room: room.id, p_pid: me.pid }); await relobby(cleanSettings(room.settings)); return { status: 200, body: { ok: true } }; }
  if (op === 'ready' && !screen) { await rpc('mc_ready', { p_room: room.id, p_pid: me.pid }); return { status: 200, body: { ok: true } }; }
  if (op === 'tick') {
    if (room.status !== 'season' || !room.running) return { status: 200, body: { ok: true, idle: true } };
    if (room.wake != null && L.now < room.wake && !body.force) return { status: 200, body: { ok: true, early: true, wake: room.wake } };
    const { res } = await materialize(L);
    return { status: 200, body: { ok: true, v: res && res.version } };
  }

  /* ----- from here on, only the room's own screen ----- */
  if (!screen) return fail(403, 'screen_only');
  if (op === 'settings' && room.status === 'lobby') { await relobby(cleanSettings(body.settings, room.settings)); return { status: 200, body: { ok: true } }; }
  if (op === 'kick' && room.status === 'lobby') { await rpc('mc_member_drop', { p_room: room.id, p_pid: tidy(body.pid, 16) }); await relobby(cleanSettings(room.settings)); return { status: 200, body: { ok: true } }; }
  if (op === 'start' && room.status === 'lobby') {
    const settings = cleanSettings(room.settings), players = L.members.filter(m => m.kind === 'player'), lp = lobbyPub(room, L.members, settings);
    if (!lp.canStart) return fail(409, 'table', { why: lp.why });
    settings.roster = players.map(m => ({ pid: m.pid, name: m.name }));
    const seed = (c.testSpeed && +body.seed) ? (+body.seed >>> 0) : crypto.randomBytes(4).readUInt32BE(0) || 1;
    const u = await rpc('mc_room_update', { p_room: room.id, p_version: room.version, p_patch: { settings, status: 'season', seed, begin: true }, p_poke: null });
    if (!u || u.error) return fail(409, 'busy');
    const L2 = await rpc('mc_load', { p_code: code, p_inputs: true });
    await materialize(L2);
    return { status: 200, body: { ok: true } };
  }
  if ((op === 'pause' || op === 'resume') && room.status === 'season') {
    const on = op === 'pause';
    if (on === !room.running) return { status: 200, body: { ok: true } };
    await rpc('mc_room_update', { p_room: room.id, p_version: null, p_patch: { running: !on, pause: on ? { at: L.now, ready: {}, why: tidy(body.why, 20) || 'pause' } : null }, p_poke: null });
    return { status: 200, body: { ok: true } };
  }
  if (op === 'again') {
    const settings = cleanSettings(room.settings);
    await rpc('mc_room_update', { p_room: room.id, p_version: null, p_patch: { status: 'lobby', running: false, pause: null, stage: {}, settings }, p_poke: null });
    await relobby(settings);
    return { status: 200, body: { ok: true } };
  }
  return fail(400, 'unknown');
}

/* A plain report of what is configured, with no values in it. */
async function health() {
  const c = cfg(), out = { ok: false, url: !!c.url, publishable: !!c.pub, secret: !!c.secret, database: false, signin: null, portrait: c.portrait };
  if (!(c.url && c.pub && c.secret)) return out;
  try { await rpc('mc_load', { p_code: 'ZZZZ', p_inputs: false }); out.database = true; } catch (e) { out.database = false; out.databaseWhy = /404|PGRST202/.test((e.detail || '') + e.message) ? 'tables_missing' : 'unreachable'; }
  try { const r = await fetch(c.url + '/auth/v1/settings', { headers: { apikey: c.pub } }); if (r.ok) { const s = await r.json(); out.signin = !!(s.external && s.external.anonymous_users); } } catch (e) {}
  out.ok = out.database && out.signin !== false;
  return out;
}

module.exports = { handle, health, cfg };
