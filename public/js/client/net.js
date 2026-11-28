/* The Castle: the wire between the shared screen and the phones.
   By default every device talks through free public message relays, so a game needs no account and no setup.
   Each device connects to all the relays and sends every message through each one that answered, so the game
   keeps going if one relay is slow or down. Messages are encrypted on the device with a key carried in the join
   code, which the relays never see. A Supabase project can be used instead; tabs of one browser can use ?local=1. */
(function (root) {
  'use strict';
  const C = root.CASTLE;
  const N = C.net = {};
  const b64 = { enc: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => { try { return decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))); } catch (e) { return ''; } } };
  N.b64 = b64;
  N.RELAYS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];

  N.settings = function () {
    const h = new URLSearchParams(location.hash.replace(/^#/, '')), q = new URLSearchParams(location.search), cfg = root.CASTLE_CONFIG || {};
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('castle-net') || '{}'); } catch (e) {}
    const room = (h.get('r') || q.get('r') || '').toUpperCase();
    const url = (h.get('u') ? b64.dec(h.get('u')) : '') || q.get('u') || saved.url || cfg.supabaseUrl || '';
    const key = (h.get('k') ? b64.dec(h.get('k')) : '') || q.get('k') || saved.key || cfg.supabaseKey || '';
    const secret = h.get('s') || q.get('s') || (room && saved.room === room ? saved.secret : '') || '';
    return { room, secret, url: url.trim().replace(/\/+$/, ''), key: key.trim(), relays: q.get('relays') ? q.get('relays').split(',') : N.RELAYS, relayParam: q.get('relays') || '', local: q.get('local') === '1' };
  };
  N.remember = function (s) { try { localStorage.setItem('castle-net', JSON.stringify({ url: s.url, key: s.key, room: s.room, secret: s.secret })); } catch (e) {} };
  N.newSecret = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('');
  N.joinLink = function (s) {
    const q = s.relayParam ? '?relays=' + encodeURIComponent(s.relayParam) : s.local ? '?local=1' : '';
    return location.origin + location.pathname.replace(/[^/]*$/, '') + 'play.html' + q + '#r=' + s.room + '&s=' + s.secret + (s.url && s.key ? '&u=' + b64.enc(s.url) + '&k=' + b64.enc(s.key) : '');
  };
  /* Supabase is optional, so its library is fetched only when a project has been entered. */
  N.ensure = function (s) {
    if (!(s.url && s.key) || (root.supabase && root.supabase.createClient)) return Promise.resolve();
    return new Promise(res => { const el = document.createElement('script'); el.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'; el.onload = res; el.onerror = res; document.head.appendChild(el); });
  };

  /* ---------- encryption: AES-GCM with a key derived from the secret in the join code ---------- */
  const te = new TextEncoder(), td = new TextDecoder();
  const hex = buf => Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
  async function derive(s) {
    const k = await crypto.subtle.digest('SHA-256', te.encode('castle-key:' + s.secret + ':' + s.room)), t = await crypto.subtle.digest('SHA-256', te.encode('castle-topic:' + s.secret + ':' + s.room));
    return { key: await crypto.subtle.importKey('raw', k, 'AES-GCM', false, ['encrypt', 'decrypt']), topic: 'castle/' + hex(t).slice(0, 32) };
  }
  async function seal(key, obj) {
    const iv = crypto.getRandomValues(new Uint8Array(12)), ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, te.encode(JSON.stringify(obj))));
    const all = new Uint8Array(12 + ct.length); all.set(iv); all.set(ct, 12);
    let bin = ''; for (let i = 0; i < all.length; i += 8192) bin += String.fromCharCode.apply(null, all.subarray(i, i + 8192));
    return btoa(bin);
  }
  async function unseal(key, text) {
    const bin = atob(text), all = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) all[i] = bin.charCodeAt(i);
    return JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12))));
  }

  /* Open the room. me is this device's id. onMessage(msg) gets each new message once; onStatus(status, link) reports the connection. */
  N.open = function (s, me, onMessage, onStatus) {
    let status = 'connecting', n = 0, api = null;
    const last = {};
    const report = st => { status = st; if (onStatus) try { onStatus(st, api); } catch (e) { console.error(e); } };
    const stamp = m => ({ f: me, n: (n = Math.max(n + 1, Date.now())), m });
    /* Drop our own echoes, duplicates that came through a second relay, and anything older than what we already have. */
    const take = env => {
      if (!env || env.f === me || !env.m) return;
      const k = env.f + '|' + env.m.t + '|' + (env.m.to || '');
      if (last[k] != null && env.n <= last[k]) return;
      last[k] = env.n;
      try { onMessage(env.m); } catch (e) { console.error(e); }
    };
    const name = 'castle-' + s.room + '-' + String(s.secret).slice(0, 8);

    if (s.local) {
      const bc = new BroadcastChannel(name);
      bc.onmessage = e => take(e.data);
      api = { kind: 'local', up: 1, total: 1, status: () => status, send(msg) { bc.postMessage(stamp(msg)); return true; }, close() { bc.close(); } };
      setTimeout(() => report('online'), 0);
      return api;
    }
    if (s.url && s.key && root.supabase && root.supabase.createClient) {
      const client = root.supabase.createClient(s.url, s.key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 30 } } });
      const ch = client.channel(name, { config: { broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event: 'm' }, e => take(e.payload));
      api = { kind: 'supabase', up: 0, total: 1, status: () => status, send(msg) { if (status !== 'online') return false; ch.send({ type: 'broadcast', event: 'm', payload: stamp(msg) }); return true; }, close() { client.removeChannel(ch); } };
      ch.subscribe(st => { api.up = st === 'SUBSCRIBED' ? 1 : 0; report(st === 'SUBSCRIBED' ? 'online' : st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' ? 'error' : 'connecting'); });
      return api;
    }
    if (!(root.mqtt && root.mqtt.connect && root.crypto && crypto.subtle && s.secret)) {
      api = { kind: 'none', up: 0, total: 0, status: () => 'error', send() { return false; }, close() {} };
      setTimeout(() => report('error'), 0);
      return api;
    }
    const ready = derive(s), clients = [];
    let chain = Promise.resolve();
    const update = () => { api.up = clients.filter(c => c.connected).length; report(api.up ? 'online' : 'connecting'); };
    api = { kind: 'relay', up: 0, total: s.relays.length, status: () => status,
      send(msg) {
        const env = stamp(msg);
        chain = chain.then(() => ready).then(k => seal(k.key, env).then(text => { clients.forEach(c => { if (c.connected) c.publish(k.topic, text, { qos: 0 }); }); })).catch(() => {});
        return status === 'online';
      },
      close() { clients.forEach(c => { try { c.end(true); } catch (e) {} }); } };
    s.relays.forEach(url => {
      let c;
      try { c = root.mqtt.connect(url, { clientId: 'castle_' + Math.random().toString(16).slice(2, 14), clean: true, keepalive: 30, reconnectPeriod: 3000, connectTimeout: 9000 }); } catch (e) { return; }
      clients.push(c);
      c.on('connect', () => { ready.then(k => c.subscribe(k.topic, { qos: 0 }, () => update())); });
      c.on('close', update); c.on('offline', update); c.on('error', () => {});
      c.on('message', (topic, payload) => { ready.then(k => unseal(k.key, typeof payload === 'string' ? payload : td.decode(payload))).then(take).catch(() => {}); });
    });
    return api;
  };
})(typeof window !== 'undefined' ? window : globalThis);
