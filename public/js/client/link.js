/* House of Traitors: this device's line to the house.
   Each device signs in by itself (no account, no password: the sign-in service issues it a private session) and from then on
   is known to the server only by that session. It can do three things: ask the server to act for it, read its own view,
   and listen for the room's "something changed" signal. It holds no key that opens anything else. */
(function (root) {
  'use strict';
  const C = root.CASTLE = root.CASTLE || {};
  const q = new URLSearchParams(location.search);
  /* ?who=name gives a tab its own session, kept for that tab only. It exists so one browser can hold several test devices. */
  const who = q.get('who'), store = who ? sessionStorage : localStorage, KEY = 'house-session' + (who ? '-' + who : '');
  let cfg = null, sess = null, signing = null;
  const J = async (url, opts) => { const r = await fetch(url, opts); let j = null; try { j = await r.json(); } catch (e) {} return { ok: r.ok, status: r.status, j }; };

  async function config() {
    if (cfg) return cfg;
    const r = await J('/api/game?op=config');
    if (!r.ok || !r.j) throw new Error('offline');
    cfg = r.j; return cfg;
  }
  const keep = s => { sess = s; try { store.setItem(KEY, JSON.stringify(s)); } catch (e) {} return s; };
  async function session() {
    await config();
    if (!cfg.ready) throw new Error('not_configured');
    if (!sess) { try { sess = JSON.parse(store.getItem(KEY) || 'null'); } catch (e) { sess = null; } }
    const nowS = Date.now() / 1000;
    if (sess && sess.url === cfg.url && sess.expires_at - 90 > nowS) return sess;
    if (signing) return signing;
    signing = (async () => {
      const h = { apikey: cfg.key, 'content-type': 'application/json' };
      if (sess && sess.url === cfg.url && sess.refresh_token) {
        const r = await J(cfg.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: h, body: JSON.stringify({ refresh_token: sess.refresh_token }) });
        if (r.ok && r.j.access_token) return keep({ url: cfg.url, access_token: r.j.access_token, refresh_token: r.j.refresh_token, expires_at: nowS + (r.j.expires_in || 3600), uid: r.j.user && r.j.user.id });
      }
      const r = await J(cfg.url + '/auth/v1/signup', { method: 'POST', headers: h, body: '{"data":{}}' });
      if (!r.ok || !r.j || !r.j.access_token) throw new Error(r.status === 422 || r.status === 400 ? 'signin_off' : r.status === 429 ? 'signin_busy' : 'signin_failed');
      return keep({ url: cfg.url, access_token: r.j.access_token, refresh_token: r.j.refresh_token, expires_at: nowS + (r.j.expires_in || 3600), uid: r.j.user && r.j.user.id });
    })();
    try { return await signing; } finally { signing = null; }
  }
  /* Requests are padded to one size, so a letter and a ballot look alike on the wire. */
  async function api(body) {
    const s = await session(), b = Object.assign({}, body), raw = JSON.stringify(b);
    if (raw.length < 900) b._ = 'x'.repeat(900 - raw.length);
    const r = await J('/api/game', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + s.access_token }, body: JSON.stringify(b) });
    return Object.assign({ status: r.status }, r.j || { ok: false, error: 'offline' });
  }
  async function view(code) {
    const s = await session();
    const r = await J(cfg.url + '/rest/v1/rpc/mc_view', { method: 'POST', headers: { apikey: cfg.key, authorization: 'Bearer ' + s.access_token, 'content-type': 'application/json' }, body: JSON.stringify({ p_code: code }) });
    if (!r.ok || !r.j) return null;
    if (typeof r.j.me === 'string') { try { r.j.me = JSON.parse(r.j.me); } catch (e) { r.j.me = null; } }
    return r.j;
  }

  /* Follow a room. onView(view) is called with every new view; the returned object keeps the shared game clock. */
  function watch(code, onView, onStatus) {
    let cur = null, at = 0, stopped = false, ws = null, joined = false, fetching = false, again = false, lastFetch = 0, tickAt = 0, ref = 0, beat = null, lastPoke = 0;
    const status = () => { if (onStatus) onStatus(joined ? 'live' : cur ? 'polling' : 'connecting'); };
    const now = () => !cur || !cur.clock ? 0 : cur.clock.g + (cur.clock.running ? (performance.now() - at) / 1000 * cur.clock.speed : 0);
    async function pull() {
      if (stopped) return; if (fetching) { again = true; return; }
      fetching = true; lastFetch = Date.now();
      try { const v = await view(code); if (v && !stopped) { const t = performance.now(); if (!cur || v.v >= cur.v || v.member !== cur.member) { cur = v; at = t; onView(v); if (v.room && !ws) listen(v.room); } } } catch (e) {}
      fetching = false; status();
      if (again) { again = false; pull(); }
    }
    function listen(roomId) {
      if (stopped || !cfg) return;
      try { ws = new WebSocket(cfg.url.replace(/^http/, 'ws') + '/realtime/v1/websocket?apikey=' + encodeURIComponent(cfg.key) + '&vsn=1.0.0'); } catch (e) { ws = null; return; }
      const sock = ws, topic = 'realtime:room:' + roomId;
      sock.onopen = async () => { const s = await session(); sock.send(JSON.stringify({ topic, event: 'phx_join', payload: { config: { broadcast: { self: false }, private: true }, access_token: s.access_token }, ref: String(++ref) })); beat = setInterval(() => { if (sock.readyState === 1) sock.send(JSON.stringify({ topic: 'phoenix', event: 'heartbeat', payload: {}, ref: String(++ref) })); }, 25000); };
      sock.onmessage = ev => {
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.topic !== topic) return;
        if (m.event === 'phx_reply' && m.payload && m.payload.status === 'ok') { joined = true; status(); }
        if (m.event === 'phx_reply' && m.payload && m.payload.status === 'error') { joined = false; status(); }
        if (m.event === 'broadcast' && m.payload && m.payload.event === 'poke') {
          const p = m.payload.payload || {}; lastPoke = Date.now();
          /* A mission's public state rides on the signal itself, so the picture moves at once. Everything else is fetched: each device its own view. */
          if (p.m && cur && cur.pub && p.v > cur.v && w.inline) { cur.pub.m = p.m; if (w.onMission) w.onMission(p.m); if (Date.now() - lastFetch > 700) pull(); else { clearTimeout(w._late); w._late = setTimeout(pull, 700); } }
          else pull();
        }
      };
      sock.onclose = () => { joined = false; clearInterval(beat); if (ws === sock) ws = null; status(); if (!stopped) setTimeout(() => { if (!ws && cur && cur.room) listen(cur.room); }, 2000); };
      sock.onerror = () => { try { sock.close(); } catch (e) {} };
    }
    const loop = setInterval(() => {
      if (stopped) return;
      const idle = Date.now() - lastFetch;
      if (idle > (joined ? 9000 : 2200)) pull();
      /* When the game clock reaches the next thing that happens by itself, ask the server to move on. Any device may ask; the server decides. */
      if (cur && cur.clock && cur.clock.running && cur.wake != null && now() >= cur.wake + w.lag && Date.now() - tickAt > 900) { tickAt = Date.now(); api({ op: 'tick', code }).then(() => pull()); }
    }, 200);
    const w = { now, view: () => cur, pull, lag: 0.05, inline: false, onMission: null, live: () => joined, stop() { stopped = true; clearInterval(loop); clearInterval(beat); if (ws) try { ws.close(); } catch (e) {} } };
    pull();
    return w;
  }

  C.link = { config, session, api, view, watch, forget() { sess = null; try { store.removeItem(KEY); } catch (e) {} } };
})(typeof window !== 'undefined' ? window : globalThis);
