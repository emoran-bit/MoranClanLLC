/* The Castle: the wire between the shared screen and the phones.
   One room, one channel. With Supabase settings it uses Supabase Realtime broadcast, which works across devices.
   Without them it falls back to BroadcastChannel, which only links tabs of one browser (used for testing and demos).
   Messages are small JSON objects: { t: type, to?: playerId, from?: playerId, ... }. Delivery is best effort, so both
   sides resend state until it is acknowledged. */
(function (root) {
  'use strict';
  const C = root.CASTLE;
  const N = C.net = {};
  const b64 = { enc: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => { try { return decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))); } catch (e) { return ''; } } };
  N.b64 = b64;

  /* Where the connection settings come from, in order: the page link, this browser's memory, the site's config file. */
  N.settings = function () {
    const h = new URLSearchParams(location.hash.replace(/^#/, '')), q = new URLSearchParams(location.search), cfg = root.CASTLE_CONFIG || {};
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('castle-net') || '{}'); } catch (e) {}
    const url = (h.get('u') ? b64.dec(h.get('u')) : '') || q.get('u') || saved.url || cfg.supabaseUrl || '';
    const key = (h.get('k') ? b64.dec(h.get('k')) : '') || q.get('k') || saved.key || cfg.supabaseKey || '';
    return { url: url.trim().replace(/\/+$/, ''), key: key.trim(), room: (h.get('r') || q.get('r') || '').toUpperCase() };
  };
  N.remember = function (url, key) { try { localStorage.setItem('castle-net', JSON.stringify({ url, key })); } catch (e) {} };
  N.joinLink = function (room, s) { const base = location.origin + location.pathname.replace(/[^/]*$/, '') + 'play.html'; return base + '#r=' + room + (s.url && s.key ? '&u=' + b64.enc(s.url) + '&k=' + b64.enc(s.key) : ''); };

  N.open = function (room, s, onMessage, onStatus) {
    const name = 'castle-' + room;
    let status = 'connecting';
    const set = st => { status = st; if (onStatus) onStatus(st); };
    if (s && s.url && s.key && root.supabase && root.supabase.createClient) {
      const client = root.supabase.createClient(s.url, s.key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 30 } } });
      const ch = client.channel(name, { config: { broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event: 'm' }, e => { try { onMessage(e.payload); } catch (err) { console.error(err); } });
      ch.subscribe(st => set(st === 'SUBSCRIBED' ? 'online' : st === 'CLOSED' ? 'closed' : st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' ? 'error' : 'connecting'));
      return { kind: 'supabase', status: () => status, send(msg) { if (status !== 'online') return false; ch.send({ type: 'broadcast', event: 'm', payload: msg }); return true; }, close() { client.removeChannel(ch); } };
    }
    const bc = new BroadcastChannel(name);
    bc.onmessage = e => { try { onMessage(e.data); } catch (err) { console.error(err); } };
    setTimeout(() => set('online'), 0);
    return { kind: 'local', status: () => status, send(msg) { bc.postMessage(msg); return true; }, close() { bc.close(); } };
  };
})(typeof window !== 'undefined' ? window : globalThis);
