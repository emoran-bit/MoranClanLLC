/* The whole server, for real: sign-in service, database, realtime and the game function, with six signed-in devices.
   node test/server.test.js [players] [speed]
   Needs the local stack (supabase start) and the local server (node server/dev.js) running.
   It plays a complete season through the public interface, and all the way through it tries to cheat. */
'use strict';
const fs = require('fs');
const STATUS = JSON.parse(fs.readFileSync(process.env.HOUSE_STATUS, 'utf8'));
const SITE = process.env.HOUSE_SITE || 'http://127.0.0.1:8140', SB = STATUS.API_URL, KEY = STATUS.PUBLISHABLE_KEY || STATUS.ANON_KEY;
const N = +process.argv[2] || 6, SPEED = +process.argv[3] || 40;
const results = []; let failed = 0;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: detail || '' }); if (!ok) { failed++; console.log('FAIL', name, detail || ''); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function signIn() { const r = await fetch(SB + '/auth/v1/signup', { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: '{"data":{}}' }); const j = await r.json(); if (!j.access_token) throw new Error('anonymous sign-in failed: ' + JSON.stringify(j).slice(0, 200)); return { token: j.access_token, uid: j.user.id }; }
async function api(dev, body) { const r = await fetch(SITE + '/api/game', { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, dev ? { authorization: 'Bearer ' + dev.token } : {}), body: JSON.stringify(body) }); return Object.assign({ status: r.status }, await r.json()); }
async function view(dev, code) { const r = await fetch(SB + '/rest/v1/rpc/mc_view', { method: 'POST', headers: { apikey: KEY, authorization: 'Bearer ' + dev.token, 'content-type': 'application/json' }, body: JSON.stringify({ p_code: code }) }); const raw = await r.text(); let j = null; try { j = JSON.parse(raw); } catch (e) {} if (j && typeof j.me === 'string') { j.meBytes = j.me.length; j.me = JSON.parse(j.me); } return { status: r.status, raw, j }; }
async function rest(dev, path, opts) { const r = await fetch(SB + path, Object.assign({ headers: Object.assign({ apikey: KEY, 'content-type': 'application/json' }, dev ? { authorization: 'Bearer ' + dev.token } : {}, (opts && opts.headers) || {}) }, opts && opts.body ? { method: 'POST', body: JSON.stringify(opts.body) } : {})); return { status: r.status, text: await r.text() }; }
function listen(dev, roomId) {
  /* the realtime service's own protocol, spoken by hand so the test depends on nothing */
  return new Promise(resolve => {
    const ws = new WebSocket(SB.replace('http', 'ws') + '/realtime/v1/websocket?apikey=' + KEY + '&vsn=1.0.0'), got = { joined: null, pokes: [], ws, reason: '' };
    const done = () => resolve(got); const timer = setTimeout(done, 4000);
    ws.onopen = () => ws.send(JSON.stringify({ topic: 'realtime:room:' + roomId, event: 'phx_join', payload: { config: { broadcast: { self: false }, private: true }, access_token: dev ? dev.token : undefined }, ref: '1' }));
    ws.onmessage = ev => { const m = JSON.parse(ev.data); if (m.event === 'phx_reply' && m.ref === '1') { got.joined = m.payload.status === 'ok'; got.reason = JSON.stringify(m.payload.response || '').slice(0, 120); clearTimeout(timer); done(); } if (m.event === 'broadcast') got.pokes.push(m.payload); };
    ws.onerror = () => { got.joined = false; clearTimeout(timer); done(); };
  });
}

(async () => {
  const screen = await signIn(), players = []; for (let i = 0; i < N; i++) players.push(Object.assign(await signIn(), { name: 'Player' + (i + 1) }));
  const stranger = await signIn();

  /* ---- before anything exists ---- */
  check('no token is refused', (await api(null, { op: 'create' })).status === 401);
  check('a made-up token is refused', (await api({ token: 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.x' }, { op: 'create' })).status === 401);
  const made = await api(screen, { op: 'create', speed: SPEED });
  check('the screen can open a room', made.ok && /^[A-Z]{4}$/.test(made.code), JSON.stringify(made));
  const code = made.code, roomId = made.room;

  /* ---- the lobby: exactly the people who joined ---- */
  check('a player cannot start the season', (await api(players[0], { op: 'start', code })).status === 403);
  for (const p of players.slice(0, 3)) { const j = await api(p, { op: 'join', code, name: p.name, character: { route: 'preset', look: { hair: 'x<script>' } } }); check('join is acknowledged with a seat: ' + p.name, j.ok && j.seated && j.pid, JSON.stringify(j)); p.pid = j.pid; }
  let v = (await view(screen, code)).j;
  check('lobby lists exactly the three who joined', v.pub.players.length === 3 && v.pub.counts.humans === 3 && v.pub.counts.ai === 0 && v.pub.counts.total === 3, JSON.stringify(v.pub.counts));
  check('no computer-played contestant is added by default', v.pub.settings.mode === 'people' && v.pub.settings.ai === 0);
  const early = await api(screen, { op: 'start', code });
  check('a table that is too small is refused with the real minimum, not filled', early.status === 409 && /at least 5/.test(early.why || ''), JSON.stringify(early));
  check('the same name is refused', (await api(players[3], { op: 'join', code, name: 'player1' })).error === 'name_taken');
  for (const p of players.slice(3)) { const j = await api(p, { op: 'join', code, name: p.name, character: { route: 'custom', look: {} } }); p.pid = j.pid; }
  await api(screen, { op: 'settings', code, settings: { mode: 'mixed', ai: 2 } });
  v = (await view(screen, code)).j;
  check('mixed mode adds exactly the chosen number', v.pub.counts.ai === 2 && v.pub.counts.total === N + 2, JSON.stringify(v.pub.counts));
  await api(screen, { op: 'settings', code, settings: { mode: 'people', minutes: 45 } });
  v = (await view(screen, code)).j;
  check('back to people only', v.pub.counts.ai === 0 && v.pub.counts.total === N);
  check('a player cannot change the settings', (await api(players[0], { op: 'settings', code, settings: { mode: 'mixed', ai: 9 } })).status === 403);
  check('a player cannot remove another player', (await api(players[0], { op: 'kick', code, pid: players[1].pid })).status === 403);

  /* ---- realtime: only members may listen ---- */
  const inside = await listen(players[0], roomId), outside = await listen(stranger, roomId), nobody = await listen(null, roomId);
  check('a member may listen to the room signal', inside.joined === true, inside.reason);
  check('a signed-in stranger may not listen', outside.joined === false, outside.reason);
  check('a device that is not signed in may not listen', nobody.joined !== true, String(nobody.joined) + ' ' + nobody.reason);
  outside.ws.close(); nobody.ws.close();
  const tv = await listen(screen, roomId);

  /* ---- the database refuses every direct approach ---- */
  for (const t of ['rooms', 'members', 'inputs']) {
    const a = await rest(players[0], '/rest/v1/' + t + '?select=*'), b = await rest(players[0], '/rest/v1/' + t + '?select=*', { headers: { 'accept-profile': 'game' } });
    check('table ' + t + ' cannot be read by a player', a.status >= 400 && b.status >= 400 && !/"view"|"pid"|"host_uid"/.test(a.text + b.text), a.status + ' ' + b.status);
  }
  for (const f of [['mc_load', { p_code: code, p_inputs: true }], ['mc_act', { p_code: code, p_uid: players[1].uid, p_op: 'input', p_d: {} }], ['mc_commit', { p_room: roomId, p_season: 1, p_mat_seq: 9, p_at: 9, p_pub: {}, p_stage: {}, p_views: {}, p_wake: 0, p_snap: null, p_snap_used: 0, p_status: null, p_poke: null }], ['mc_room_update', { p_room: roomId, p_version: null, p_patch: { status: 'ended' }, p_poke: null }], ['mc_member_put', { p_room: roomId, p_uid: stranger.uid, p_pid: 'x', p_name: 'x', p_character: null }]]) {
    const r = await rest(players[0], '/rest/v1/rpc/' + f[0], { body: f[1] }), r2 = await rest(null, '/rest/v1/rpc/' + f[0], { body: f[1] });
    check('server function ' + f[0] + ' cannot be called by a player or a visitor', r.status >= 400 && r2.status >= 400, r.status + ' ' + r2.status + ' ' + r.text.slice(0, 80));
  }
  check('a visitor who is not signed in gets no view', ((await rest(null, '/rest/v1/rpc/mc_view', { body: { p_code: code } })).text || '').length < 200);
  const sv = (await view(stranger, code)).j;
  check('a signed-in stranger learns only that the room exists', sv && sv.member === false && !sv.pub && !sv.me, JSON.stringify(sv).slice(0, 120));

  /* ---- the season ---- */
  const st = await api(screen, { op: 'start', code, seed: 4242 });
  check('the screen starts the season', st.ok, JSON.stringify(st));
  check('nobody can join once it has started', (await api(stranger, { op: 'join', code, name: 'Late' })).error === 'started');
  const roles = {}, seen = { prompts: {}, sizes: new Set(), council: 0, paused: false, phases: new Set(), pokes: 0 };
  const r = (() => { let a = 99; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; })();
  let guard = 0, over = false, pauseDone = false, cheated = false;
  while (!over && guard++ < 6000) {
    const sj = (await view(screen, code)).j, txt = JSON.stringify(sj);
    seen.phases.add(sj.pub.phase);
    if (sj.me !== null) check('the screen is given no private view', false);
    if (!sj.pub.over && /"role":"[TF]"/.test(JSON.stringify(sj.pub.cast))) check('no role in the public cast', false);
    const living = new Set(sj.pub.alive);
    for (const p of players) {
      const pj = (await view(p, code)).j, me = pj.me; if (!me || !me.seat) continue;
      seen.sizes.add(pj.meBytes % 2048);
      if (pj.stage !== null) check('a player is given no television cues', false);
      roles[p.pid] = me.role; p.seat = me.seat; p.me = me;
      /* the television's payload must never show the role of someone still in the game */
      if (!sj.pub.over && living.has(me.seat) && sj.pub.out.every(o => o.id !== me.seat)) { const c = sj.pub.cast.find(x => x.id === me.seat); if (c && (c.role || c.traitor)) check('a living player has a role in public', false); }
      if (me.threads && me.threads.room && me.role === 'F' && me.threads.room.some(l => l.f !== me.seat && l.f !== 'host')) check('a Faithful sees no one else in the Sealed Room', false, JSON.stringify(me.threads.room).slice(0, 200));
      if (me.threads && me.threads.room && me.role === 'T') seen.council += me.threads.room.filter(l => l.f !== me.seat).length;
      const pr = me.prompt; if (!pr) continue;
      seen.prompts[pr.kind] = (seen.prompts[pr.kind] || 0) + 1;
      const send = b => api(p, Object.assign({ code }, b));
      if (pr.kind === 'role') await send({ op: 'input', key: pr.key, value: 'seen' });
      else if (pr.kind === 'ballot') {
        if (!cheated) { /* someone tries to vote as their neighbour, and to vote for a name that is not on the paper */
          cheated = true; const other = players.find(x => x !== p && x.me && x.me.prompt && x.me.prompt.kind === 'ballot');
          const forged = await api(p, { op: 'input', code, key: pr.key, value: pr.candidates[0], pid: other ? other.pid : 'p0', uid: other ? other.uid : 'x', seat: other ? other.seat : 'x' });
          check('a ballot is recorded for the device that sent it, whatever it claims', forged.ok && forged.me && forged.me.got === pr.key);
          if (other) { const oj = (await view(other, code)).j; check('the neighbour still holds their own unsent ballot', oj.me.prompt && oj.me.prompt.kind === 'ballot'); }
          continue;
        }
        await send({ op: 'input', key: pr.key, value: pr.candidates[Math.floor(r() * pr.candidates.length)] });
      }
      else if (pr.kind === 'fire') await send({ op: 'input', key: pr.key, value: r() < 0.5 ? 'end' : 'banish' });
      else if (pr.kind === 'rt' && r() < 0.2) await send({ op: 'input', key: pr.key, value: pr.candidates[0] });
      else if (pr.kind === 'shared' && r() < 0.6) await send({ op: 'm', id: 'a' + guard, action: { a: 'carry', d: 'n' } });
      else if (pr.kind === 'night' && (!me.ack || me.ack.key !== pr.key)) {
        if (pr.stage === 1 || pr.stage === 3) { await send({ op: 'input', key: pr.key, n: 1, value: { a: [pr.candidates[Math.floor(r() * pr.candidates.length)]], b: [] } }); await send({ op: 'post', id: 'n' + guard + p.pid, to: 'room', text: 'private line from ' + p.name + ' ' + guard }); }
        else if (pr.stage === 2) await send({ op: 'input', key: pr.key, n: 1, value: { opened: true } });
        else await send({ op: 'input', key: pr.key, n: 1, value: 'yes' });
      }
    }
    /* a true pause, once, in the middle of the night: every clock stops and every move is refused until the screen resumes */
    if (!pauseDone && /Midnight/.test(sj.pub.phase) && players.some(p => p.me && p.me.prompt && p.me.prompt.kind === 'night' && p.me.prompt.stage === 3)) {
      pauseDone = true;
      check('a player cannot pause the game', (await api(players[0], { op: 'pause', code })).status === 403);
      await api(screen, { op: 'pause', code });
      const a = (await view(players[0], code)).j; await sleep(700); const b = (await view(players[1], code)).j, c = (await view(screen, code)).j;
      check('the pause stops the clock on every device', a.clock.running === false && b.clock.running === false && a.clock.g === b.clock.g && b.clock.g === c.clock.g, a.clock.g + ' ' + b.clock.g + ' ' + c.clock.g);
      const p0 = players.find(p => p.me && p.me.prompt && p.me.prompt.kind === 'night');
      check('a ritual answer during the pause is refused', (await api(p0, { op: 'input', code, key: p0.me.prompt.key, n: 5, value: { a: [], b: [] } })).error === 'paused');
      check('a letter during the pause is refused', (await api(p0, { op: 'post', code, id: 'zz', to: 'room', text: 'during the pause' })).error === 'paused');
      const before = JSON.stringify((await view(p0, code)).j.me);
      await api(players[2], { op: 'ready', code });
      const pz = (await view(players[3], code)).j;
      check('the ready check is public and names no role', pz.pause && pz.pause.ready && pz.pause.ready[players[2].pid] === true && !/role|traitor|council/i.test(JSON.stringify(pz.pause)));
      await sleep(400);
      await api(screen, { op: 'resume', code });
      const d = (await view(players[0], code)).j;
      check('after the pause the clock runs on from where it stopped', d.clock.running === true && d.clock.g >= a.clock.g && d.clock.g < a.clock.g + 3 * SPEED, a.clock.g + ' -> ' + d.clock.g);
      const after = JSON.stringify((await view(p0, code)).j.me); check('nothing private moved during the pause', after === before, before.length + ' ' + after.length);
      seen.paused = true;
    }
    await api(players[guard % N], { op: 'tick', code });
    over = sj.pub.over && (sj.stage.cues || []).some(c => c.k === 'scene' && c.kind === 'cut');
    await sleep(40);
  }
  const fin = (await view(screen, code)).j;
  check('the season reached its end', over, [...seen.phases].join(' | '));
  check('every part of a day was played', ['role', 'shared', 'rt', 'ballot', 'night'].every(k => seen.prompts[k] > 0), JSON.stringify(seen.prompts));
  check('the pause was exercised', seen.paused);
  check('private views are padded to a fixed size', seen.sizes.size === 1 && seen.sizes.has(0), [...seen.sizes].join(','));
  check('the television heard the room signal', tv.pokes.length > 5 && tv.pokes.every(p => p.event === 'poke'), String(tv.pokes.length));
  const leak = tv.pokes.concat(inside.pokes).map(p => JSON.stringify(p)).join('\n');
  check('the room signal carries no role, letter or ballot', !/"role"|private line|threads|prompt|"fellows"/.test(leak));
  const tvText = JSON.stringify(fin.stage) + JSON.stringify(fin.pub);
  check('no private line ever reached the public state', !/private line from/.test(tvText));
  check('a player cannot skip or advance the show', (await api(players[0], { op: 'skip', code })).error === 'not_allowed');
  check('the screen cannot act as a player', (await api(screen, { op: 'input', code, key: 'x', value: 1 })).error === 'not_allowed');
  const T = Object.keys(roles).filter(k => roles[k] === 'T').length;
  check('roles were dealt by the server: at least one Traitor among the players', T >= 1 && T < N, JSON.stringify(roles));
  inside.ws.close(); tv.ws.close();
  console.log(JSON.stringify({ players: N, speed: SPEED, loops: guard, phases: [...seen.phases], prompts: seen.prompts, councilLinesSeenByTraitors: seen.council, pokesHeardByTv: tv.pokes.length, result: fin.pub.over, checks: results.length, failed }, null, 1));
  results.forEach(x => console.log((x.ok ? 'ok   ' : 'FAIL ') + x.name));
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
