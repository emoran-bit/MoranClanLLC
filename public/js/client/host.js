/* House of Traitors: the shared screen. It is the stage: it conducts every scene and shows only what is public.
   Development build: this page also runs the season and relays each phone its own private view, so the computer
   behind the television must be treated as the game master's. Nothing confidential is ever drawn on this screen:
   no roles, no private letters, no council talk, no shield, and no sign of who has finished a secret task. */
(function () {
  'use strict';
  const C = window.CASTLE, U = C.util, E = C.engine, A = C.agents, D = C.season, L = C.lines, P = C.portraits, N = C.net, AU = C.audio, BD = C.backdrop, K = C.crest;
  const $ = s => document.querySelector(s), esc = U.esc;
  const MISSIONS = ['maze', 'chests', 'vault', 'clockwork', 'gallery', 'cipher', 'bells', 'map'];
  let S = null, link = null, net = N.settings(), room = '', players = {}, prompts = {}, answers = {}, got = {}, acks = {}, notes = {}, hooks = {};
  let paused = false, skipNow = null, seq = 0, waiting = null, voice = true, timer = null, saved = null, testSeed = 0, night = null, stageHooks = null;
  const settings = { size: 16, minutes: 180, difficulty: 1, stakes: 'Play money' };
  const q = new URLSearchParams(location.search);
  /* ?fast=20 runs every wait twenty times faster. It exists for automated tests. */
  const FAST = Math.max(1, +q.get('fast') || 1);

  /* ---------- small helpers ---------- */
  const nm = id => E.name(S, id), who = id => E.who(S, id);
  const pidOf = seat => { const c = who(seat); return c && c.pid && S.control[c.pid] === seat ? c.pid : null; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function wait(seconds) { return new Promise(res => { let left = seconds / FAST; const done = () => { clearInterval(iv); skipNow = null; res(); }; const iv = setInterval(() => { if (paused) return; left -= 0.1; if (left <= 0) done(); }, 100); skipNow = done; }); }
  function note(pid, text) { if (!pid || !text) return; (notes[pid] = notes[pid] || []).push({ day: S ? S.day : 0, text }); if (notes[pid].length > 30) notes[pid].shift(); }
  function meta(text) {
    const parts = String(text).split(' · ');
    $('#tvMeta').innerHTML = parts.length > 1 ? `<span class="day">${esc(parts[0])}</span><span class="dot"> · </span><span class="what">${esc(parts.slice(1).join(' · '))}</span>` : `<span class="what">${esc(text)}</span>`;
  }
  let shownFund = null;
  function fund() {
    const el = $('#tvFund'), purse = $('.tv-purse');
    purse.hidden = !S; $('#tvStakes').textContent = settings.stakes || '';
    if (!S) { el.textContent = ''; shownFund = null; return; }
    const to = S.fund, from = shownFund == null ? to : shownFund; shownFund = to;
    if (from === to) { el.textContent = U.money(to); return; }
    const t0 = performance.now(); el.classList.add('up');
    (function step(now) { const k = Math.min(1, (now - t0) / 1500), e = 1 - Math.pow(1 - k, 3); el.textContent = U.money(Math.round((from + (to - from) * e) / 100) * 100); if (k < 1) requestAnimationFrame(step); else { el.textContent = U.money(to); el.classList.remove('up'); } })(t0);
  }
  const plate = name => { if (BD.plate) BD.plate(name); };
  const stage = name => { if (BD.scene) BD.scene(name || ''); };
  const VEIL = { 'lobby-scene': 0.2, gallery: 0.62, 'roam-scene': 0.66, 'table-scene': 0.7, 'cut-scene': 0.9, center: 0.6 };
  function scene(html, cls, where) {
    const m = $('#tvMain'), base = (cls || '').split(' ')[0], same = base === 'lobby-scene' && m.dataset.cls === cls;
    m.dataset.cls = cls || ''; m.className = 'tv-main ' + (cls || '') + (same ? ' in' : '');
    document.body.classList.toggle('lobbying', base === 'lobby-scene');
    document.body.classList.toggle('nocap', /lobby-scene|table-scene|cut-scene|midnight-scene/.test(cls || ''));
    m.innerHTML = typeof html === 'function' ? html() : html;
    stage(where || (base === 'lobby-scene' ? 'lobby' : base === 'table-scene' ? (/fire/.test(cls) ? 'fire' : 'table') : /midnight-scene/.test(cls || '') ? 'midnight' : ''));
    BD.mood(null, VEIL[base] != null ? VEIL[base] : 0.6);
    if (!same) { void m.offsetWidth; m.classList.add('in'); }
  }
  function cameo(id, opts) {
    opts = opts || {}; const c = who(id), out = E.publicOut(S).find(o => o.id === id), gone = out && !opts.fresh;
    return `<figure class="cam ${opts.cls || ''} ${gone ? 'out' : ''}" data-id="${esc(id)}" style="--i:${opts.i || 0}"><div class="cam-face">${P.svg(c.portrait)}${opts.seal ? '<i class="seal"></i>' : ''}</div><figcaption><b>${esc(c.short)}</b>${opts.job === false ? '' : `<span>${esc(c.playedBy ? 'played by ' + c.playedBy : c.job)}</span>`}${opts.tag ? `<em>${esc(opts.tag)}</em>` : gone && opts.fate !== false ? `<em>${out.how === 'murdered' ? 'Murdered' : 'Banished'}</em>` : ''}</figcaption></figure>`;
  }
  function grid(ids, opts) {
    const n = ids.length, cols = n > 6 ? Math.ceil(n / 2) : Math.max(1, n), w = (opts && opts.w) || (n > 12 ? 8.2 : n > 6 ? 9.4 : Math.min(12.5, 80 / Math.max(1, n)));
    return `<div class="cast-grid" style="--cols:${cols};--w:${w}rem">${ids.map((id, i) => cameo(id, Object.assign({ i }, opts))).join('')}</div>`;
  }

  /* ---------- the Round Table ----------
     The room is a photograph of the table itself, so the seats are set around the table in the picture: the far side smaller,
     the near side larger, and the words above it. If the picture is not there, a drawn table takes its place. */
  let seatAt = {}, G = null;
  function geometry(fire) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, m = $('#tvMain'), W = m.clientWidth / rem, H = m.clientHeight / rem;
    const el = BD.el, f = !fire && el && el.dataset.plate === 'tableroom' ? el.querySelector('.bd-frame.on') : null;
    if (f && f.offsetWidth) {
      const cx = (f.offsetLeft + 0.512 * f.offsetWidth - m.offsetLeft) / rem, cy = (f.offsetTop + 0.655 * f.offsetHeight - m.offsetTop) / rem;
      const ry = Math.min(0.17 * f.offsetHeight / rem, H - cy - 5.6), rx = Math.min(0.27 * f.offsetWidth / rem, W / 2 - 6.5);
      return { photo: true, W, H, cx, cy, rx, ry, midY: Math.max(5.5, (cy - ry - 4.4) / 2 + 0.6) };
    }
    return { photo: false, W, H, cx: W / 2, cy: H / 2 - 0.6, rx: Math.min(40, W / 2 - 6.5), ry: Math.min(16.2, H / 2 - 5.6), midY: H / 2 - 1 };
  }
  function seats(n, rx, ry) {
    const M = 720, acc = [0]; let px = 0, py = -ry, len = 0;
    for (let i = 1; i <= M; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / M, x = rx * Math.cos(a), y = ry * Math.sin(a); len += Math.hypot(x - px, y - py); acc.push(len); px = x; py = y; }
    const out = []; let j = 0;
    for (let k = 0; k < n; k++) { const t = (k + (n % 2 ? 0 : 0.5)) / n * len; while (acc[j] < t) j++; const a = -Math.PI / 2 + j * 2 * Math.PI / M; out.push({ x: rx * Math.cos(a), y: ry * Math.sin(a) }); }
    return out;
  }
  const star = (cx, cy, R) => { let p = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? R * 0.42 : R; p += (cx + r * Math.cos(a)).toFixed(1) + ',' + (cy + r * Math.sin(a)).toFixed(1) + ' '; } return p.trim(); };
  function tableArt(fire) {
    if (fire) return '<svg class="rt-table pit" viewBox="0 0 680 230" aria-hidden="true"><defs><radialGradient id="pitG" cx="50%" cy="56%" r="50%"><stop offset="0" stop-color="#ffb35c" stop-opacity=".5"/><stop offset=".5" stop-color="#b4532a" stop-opacity=".18"/><stop offset="1" stop-color="#b4532a" stop-opacity="0"/></radialGradient><linearGradient id="pitF" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ffd27a"/><stop offset=".55" stop-color="#f08a3a"/><stop offset="1" stop-color="#b3402a" stop-opacity=".2"/></linearGradient></defs>' +
      '<ellipse class="glow" cx="340" cy="120" rx="330" ry="108" fill="url(#pitG)"/><ellipse cx="340" cy="150" rx="118" ry="30" fill="#0b0c0b" stroke="#57504a" stroke-width="6"/><ellipse cx="340" cy="146" rx="96" ry="22" fill="#1a1210"/>' +
      '<path class="tongue" d="M300 148C292 110 318 96 314 62C338 84 346 104 340 148Z" fill="url(#pitF)"/><path class="tongue b" d="M330 150C322 100 356 84 348 40C380 72 392 110 372 150Z" fill="url(#pitF)"/><path class="tongue c" d="M360 148C360 118 384 108 380 84C398 102 402 126 390 148Z" fill="url(#pitF)"/></svg>';
    return '<svg class="rt-table" viewBox="0 0 680 230" aria-hidden="true"><defs>' +
      '<radialGradient id="rtTop" cx="50%" cy="42%" r="62%"><stop offset="0" stop-color="#3a2a22"/><stop offset=".55" stop-color="#241812"/><stop offset="1" stop-color="#120b08"/></radialGradient>' +
      '<radialGradient id="rtGlow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ffc77a" stop-opacity=".5"/><stop offset="1" stop-color="#ffc77a" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="rtBrass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e6d6a6"/><stop offset=".5" stop-color="#8c7647"/><stop offset="1" stop-color="#d8c491"/></linearGradient>' +
      '<radialGradient id="rtShade" cx="50%" cy="50%" r="50%"><stop offset=".6" stop-color="#000" stop-opacity=".6"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>' +
      '<ellipse cx="340" cy="132" rx="338" ry="100" fill="url(#rtShade)"/>' +
      '<ellipse cx="340" cy="118" rx="318" ry="92" fill="#0a0706" stroke="#4f4129" stroke-width="1.2"/>' +
      '<ellipse cx="340" cy="108" rx="318" ry="92" fill="url(#rtTop)" stroke="url(#rtBrass)" stroke-width="2"/>' +
      Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6; return `<path d="M${(340 + 62 * Math.cos(a)).toFixed(1)} ${(108 + 18 * Math.sin(a)).toFixed(1)}L${(340 + 300 * Math.cos(a)).toFixed(1)} ${(108 + 86 * Math.sin(a)).toFixed(1)}" stroke="#b49b65" stroke-opacity=".16" stroke-width="1"/>`; }).join('') +
      '<ellipse cx="340" cy="108" rx="292" ry="83" fill="none" stroke="#b49b65" stroke-opacity=".5" stroke-width="1.1"/>' +
      '<ellipse cx="340" cy="108" rx="64" ry="18.5" fill="#150e0b" stroke="#b49b65" stroke-opacity=".55" stroke-width="1"/>' +
      '<g transform="translate(340 108) scale(1 .3)" fill="#d8c491" fill-opacity=".34">' + [[-24, -14], [24, -14], [0, 26]].map(p => `<polygon points="${star(p[0], p[1], 15)}"/>`).join('') + '</g>' +
      [[120, 96], [560, 96], [232, 150], [448, 150], [340, 44]].map((p, i) => `<g><ellipse class="glow" cx="${p[0]}" cy="${p[1]}" rx="50" ry="17" fill="url(#rtGlow)" style="animation-delay:-${i * 0.6}s"/><rect x="${p[0] - 3.5}" y="${p[1] - 9}" width="7" height="11" rx="1" fill="#e8dfcc" fill-opacity=".8"/><path class="flame${i % 2 ? ' b' : ''}" d="M${p[0]} ${p[1] - 22}C${p[0] + 4.5} ${p[1] - 16} ${p[0] + 3.5} ${p[1] - 10} ${p[0]} ${p[1] - 9}C${p[0] - 3.5} ${p[1] - 10} ${p[0] - 4.5} ${p[1] - 16} ${p[0]} ${p[1] - 22}Z" fill="#ffd98a"/></g>`).join('') +
      '</svg>';
  }
  function ring(ids, opts) {
    opts = opts || {}; G = geometry(opts.fire); seatAt = {};
    const n = ids.length, pts = seats(n, G.rx, G.ry), w = n <= 6 ? 7.4 : n <= 10 ? 6.5 : n <= 13 ? 5.8 : 5.2;
    return `<div class="ring ${G.photo ? 'photo' : 'drawn'}" style="--seat:${w}rem">${G.photo ? '' : tableArt(opts.fire).replace('class="rt-table', `style="left:${G.cx.toFixed(2)}rem;top:${G.cy.toFixed(2)}rem" class="rt-table`)}<svg class="ring-lines" viewBox="0 0 ${G.W.toFixed(2)} ${G.H.toFixed(2)}" preserveAspectRatio="none" aria-hidden="true"><path id="ringLine"/></svg>` +
      ids.map((id, i) => { const p = { x: G.cx + pts[i].x, y: G.cy + pts[i].y }; seatAt[id] = p; return `<div class="seat" style="left:${p.x.toFixed(2)}rem;top:${p.y.toFixed(2)}rem;--s:${(0.84 + 0.3 * (pts[i].y / G.ry + 1) / 2).toFixed(3)};--i:${i};z-index:${Math.round(10 + pts[i].y)}">${cameo(id, { job: false, seal: true, fate: false })}</div>`; }).join('') +
      `<div class="ring-mid" id="ringMid" style="left:${G.cx.toFixed(2)}rem;top:${G.midY.toFixed(2)}rem"></div></div>`;
  }
  function mark(id, cls, on) { document.querySelectorAll('.cam[data-id="' + id + '"]').forEach(el => cls.split(' ').forEach(c => el.classList.toggle(c, on !== false))); }
  function clearMarks() { document.querySelectorAll('.cam.speaking,.cam.target').forEach(el => el.classList.remove('speaking', 'target', 'support', 'query')); pointer(); }
  /* A line across the table from whoever is speaking to whoever they mean. */
  function pointer(from, to, kind) {
    const el = $('#ringLine'); if (!el) return;
    const a = seatAt[from], b = seatAt[to];
    if (!a || !b) { el.setAttribute('class', ''); return; }
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, t = Math.min(0.45, 3.6 / d), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    el.setAttribute('d', `M${(a.x + dx * t).toFixed(2)} ${(a.y - 0.6 + dy * t).toFixed(2)}Q${(G.cx + (mx - G.cx) * 0.45).toFixed(2)} ${(G.cy + (my - G.cy) * 0.45 - 0.6).toFixed(2)} ${(b.x - dx * t).toFixed(2)} ${(b.y - 0.6 - dy * t).toFixed(2)}`);
    el.setAttribute('class', 'on ' + (kind || 'hostile'));
  }
  function seal(id, n, lead) { const el = document.querySelector('.cam[data-id="' + id + '"] .seal'); if (!el) return; el.textContent = n; el.classList.add('on'); el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); el.closest('.cam').classList.toggle('lead', !!lead); }
  const mid = html => { const el = $('#ringMid'); if (el) el.innerHTML = html; return !!el; };

  /* ---------- the host's voice and subtitles ---------- */
  function speakAloud(text) {
    if (!voice || !window.speechSynthesis) return;
    try { const u = new SpeechSynthesisUtterance(text), vs = speechSynthesis.getVoices(); u.voice = vs.find(v => /UK English Female|Serena|Kate|Martha|Sonia|Libby|Fiona|Moira/i.test(v.name)) || vs.find(v => /en-GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; u.rate = 0.94; u.pitch = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }
  async function say(lines) {
    const cap = $('#tvCaption');
    for (const line of [].concat(lines)) {
      if (!line) continue;
      if (!mid(`<p class="who">${esc(C.host.name)}</p><p class="line">${esc(line)}</p>`)) {
        cap.innerHTML = `<span class="who">${esc(C.host.name)}</span><span class="line">${esc(line)}</span>`;
        cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in');
      }
      speakAloud(line);
      await wait(U.clamp(1.6 + line.length * 0.062, 2.4, 9));
    }
  }
  function hush() { $('#tvCaption').innerHTML = ''; mid(''); }
  async function card(big, small, seconds, crest) {
    scene(`<div class="titlecard">${crest ? K.svg({ scroll: false }) + K.lockup() : `<h1 class="${String(big).length > 15 ? 'long' : ''}">${esc(big)}</h1>`}${K.divider()}${small ? `<p>${esc(small)}</p>` : ''}</div>`, 'center');
    BD.mood(null, 0.3); AU.sfx('reveal'); await wait(seconds || 2.8);
  }
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function clock(seconds) {
    stopClock(); const bar = $('#tvClock'), fill = bar.querySelector('i'), num = bar.querySelector('b'), t0 = seconds; let left = seconds;
    bar.hidden = false; fill.style.width = '100%'; num.textContent = mmss(left);
    timer = setInterval(() => { if (paused) return; left -= 0.25 * FAST; fill.style.width = Math.max(0, left / t0 * 100) + '%'; num.textContent = mmss(left); if (left <= 0) stopClock(); }, 250);
  }
  function stopClock() { clearInterval(timer); timer = null; $('#tvClock').hidden = true; }

  /* ---------- what each phone is told ---------- */
  function pub() {
    const pv = S ? E.publicView(S) : null;
    return { t: 'pub', room, started: !!S, phase: $('#tvMeta').textContent, day: S ? S.day : 0, fund: S ? S.fund : 0, stakes: settings.stakes,
      players: Object.keys(players).map(pid => ({ pid, name: players[pid].name, seat: S ? S.control[pid] || null : null })),
      cast: S ? S.cast.map(c => ({ id: c.id, name: c.name, short: c.short, job: c.job, portrait: c.portrait, playedBy: c.playedBy || null })) : null,
      alive: pv ? pv.alive : [], out: pv ? pv.out.map(o => ({ id: o.id, how: o.how, role: o.role || null })) : [],
      waiting: waiting && !waiting.quiet ? Object.keys(waiting.want).filter(pid => answers[waiting.key][pid] === undefined) : [], over: S ? !!S.over : false };
  }
  /* A seat's letters, built from the events that seat may see. At night new post is held and released to every phone at the same moment. */
  const holdUntil = {};
  function line(e, seat) {
    const d = e.data, f = d.from === 'host' ? 'host' : d.from || 'host';
    if (e.type === 'council' && d.decided) return { n: e.n, f: 'host', t: d.kind === 'recruit' ? `It is decided. ${nm(d.target)} is offered a place.` : d.kind === 'murder' ? `It is decided: ${nm(d.target)}.` : 'It is decided: nobody tonight.' };
    if (e.type === 'council' && d.mark) return f === seat ? null : { n: e.n, f, t: d.kind === 'recruit' ? `I would offer ${nm(d.target)} a place.` : `I name ${nm(d.target)}.` };
    return { n: e.n, f: e.type === 'file' ? 'host' : f, t: d.text || '', d: e.day };
  }
  function threadsFor(seat, v) {
    const out = {}, now = Date.now(), gate = night ? night.gate : Infinity;
    v.events.forEach(e => {
      if (e.type !== 'letter' && e.type !== 'council' && e.type !== 'file' && e.type !== 'confess') return;
      const own = e.data.from === seat;
      if (!own && (e.n >= gate || (holdUntil[e.n] || 0) > now)) return;
      const id = e.type === 'letter' ? (own ? e.data.to : e.data.from) : 'room';
      const ln = line(e, seat); if (ln) (out[id] = out[id] || []).push(ln);
    });
    Object.keys(out).forEach(k => { if (out[k].length > 40) out[k] = out[k].slice(-40); });
    return out;
  }
  function mine(pid) {
    const m = { t: 'me', to: pid, room, prompt: prompts[pid] || null, got: got[pid] || null, ack: acks[pid] || null, notes: (notes[pid] || []).slice(-14), seat: null };
    if (S && S.control[pid]) {
      const seat = S.control[pid], v = E.viewFor(S, seat), c = who(seat);
      Object.assign(m, { seat, name: c.short, job: c.job, bio: c.playedBy ? c.bio : '', role: v.role, fellows: v.fellows.map(nm), shield: v.shield, alive: v.alive.includes(seat), threads: threadsFor(seat, v) });
    } else if (S) m.watching = true;
    return m;
  }
  /* Send only what changed, and repeat unchanged state every eight seconds in case a message was lost. */
  const sentAt = {}, sentWhat = {};
  function push(key, msg) { const j = JSON.stringify(msg), now = Date.now(); if (sentWhat[key] === j && now - (sentAt[key] || 0) < 8000) return; sentWhat[key] = j; sentAt[key] = now; link.send(msg); }
  function sync(only) { if (!link) return; if (!only) push('pub', pub()); Object.keys(players).forEach(pid => { if (!only || only === pid) push('me:' + pid, mine(pid)); }); }
  function resend(pid) { delete sentWhat.pub; delete sentWhat['me:' + pid]; sync(); }
  const lastPost = {}, seenPost = {};
  function onMessage(m) {
    if (!m || m.room !== room) return;
    if (m.t === 'join' && m.pid) {
      if (!S) { players[m.pid] = { pid: m.pid, name: String(m.name || 'Guest').slice(0, 16), portrait: m.portrait || null }; lobby(); }
      resend(m.pid);
    } else if (m.t === 'hello' && m.pid) { resend(m.pid); }
    else if (m.t === 'leave' && m.pid && !S) { delete players[m.pid]; lobby(); sync(); }
    else if (m.t === 'post' && m.pid && S && S.control[m.pid]) {
      /* A letter. Accepted from any player at any hour, one every second or so, each only once. */
      const seat = S.control[m.pid], now = Date.now(), seen = seenPost[m.pid] = seenPost[m.pid] || [];
      if (!m.id || seen.includes(m.id)) return sync(m.pid);
      if (now - (lastPost[m.pid] || 0) < 900) return;
      lastPost[m.pid] = now; seen.push(m.id); if (seen.length > 30) seen.shift();
      const msg = { to: String(m.to || ''), text: m.text, intent: m.intent && typeof m.intent === 'object' ? { kind: String(m.intent.kind || ''), x: m.intent.x ? String(m.intent.x) : null } : null };
      const added = stageHooks && stageHooks.post ? (stageHooks.post(seat, msg) || []) : D.post(S, seat, msg);
      /* An AI contestant takes a few seconds to write back by day; at night the reply waits for the next delivery. */
      if (!night) added.forEach(e => { if (e && e.data && e.data.from !== seat && !E.isHuman(S, e.data.from)) holdUntil[e.n] = now + (3500 + Math.random() * 4500) / FAST; });
      if (night) sync(m.pid); else sync();
    }
    else if (m.t === 'input' && m.pid && prompts[m.pid] && prompts[m.pid].key === m.key) {
      const pr = prompts[m.pid];
      if (pr.keep) {
        /* A ritual stage: the answer may change until the stage ends, the prompt stays, and nothing anywhere shows that it was given. */
        answers[m.key] = answers[m.key] || {};
        if (!(pr.once && answers[m.key][m.pid] !== undefined)) { answers[m.key][m.pid] = m.value; if (hooks[m.key]) hooks[m.key](m.pid, m.value); }
        acks[m.pid] = { key: m.key, n: +m.n || 0 }; sync(m.pid); return;
      }
      if (pr.kind === 'rt') { if (hooks.rt) hooks.rt(m.pid, m.value); delete prompts[m.pid]; got[m.pid] = m.key; sync(m.pid); return; }
      answers[m.key] = answers[m.key] || {}; answers[m.key][m.pid] = m.value; got[m.pid] = m.key; delete prompts[m.pid];
      if (hooks[m.key]) hooks[m.key](m.pid, m.value);
      sync(m.pid); showWaiting();
    } else if (m.t === 'input' && m.pid) resend(m.pid);
  }
  /* Put a prompt on some phones and wait for every answer, a timeout, or the host's skip. Resolves { seat: value }. */
  function ask(seats, kind, make, opts) {
    opts = opts || {};
    const key = kind + '-' + (++seq), want = {};
    seats.forEach(seat => { const pid = pidOf(seat); if (pid) { want[pid] = seat; prompts[pid] = Object.assign({ key, kind, buzz: !!opts.all }, make(seat)); } });
    answers[key] = {}; if (opts.onAnswer) hooks[key] = opts.onAnswer;
    return new Promise(resolve => {
      let waited = 0;
      const finish = () => {
        clearInterval(iv); skipNow = null; delete hooks[key];
        Object.keys(want).forEach(pid => { if (prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
        const out = {}; Object.keys(want).forEach(pid => { out[want[pid]] = answers[key][pid] !== undefined ? answers[key][pid] : (opts.def !== undefined ? opts.def : null); });
        waiting = null; showWaiting(); sync(); resolve(out);
      };
      waiting = { key, want, label: opts.label || 'Waiting for', seconds: opts.seconds || 0, quiet: !!opts.quiet };
      sync(); showWaiting();
      const iv = setInterval(() => { if (paused) return; waited += 0.25 * FAST; const all = Object.keys(want).every(pid => answers[key][pid] !== undefined); if (all || !Object.keys(want).length || (opts.seconds && waited >= opts.seconds)) finish(); }, 250);
      skipNow = finish;
    });
  }
  function showWaiting() {
    const el = $('#tvWait');
    if (!waiting || waiting.quiet) { el.innerHTML = ''; return; }
    const left = Object.keys(waiting.want).filter(pid => answers[waiting.key][pid] === undefined);
    el.innerHTML = left.length ? `<span>${esc(waiting.label)}</span> ${left.map(pid => `<b>${esc(players[pid] ? players[pid].name : '?')}</b>`).join(' ')}` : '';
  }

  /* ---------- the lobby ---------- */
  function qr(text) { try { const c = window.qrcode(0, 'M'); c.addData(text); c.make(); return c.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; } }
  const greeted = {};
  function lobby() {
    if (S) return;
    meta('Lobby'); fund(); plate('exterior'); BD.mood('night');
    const url = N.joinLink(net), list = Object.keys(players), n = list.length, total = Math.max(settings.size, n), w = Math.min(5.8, 90 / (n + 2) - 1.1);
    const seg = (key, opts) => `<span class="seg" data-set="${key}">${opts.map(o => `<button class="${settings[key] === o[0] ? 'on' : ''}" data-v="${o[0]}">${o[1]}</button>`).join('')}</span>`;
    scene(`<div class="lobby">
      <section class="lobby-stage">${K.lockup()}<p class="lobby-sub">A season of trust and betrayal, for one evening</p>
        <div class="terms">
          <div class="term"><span class="term-k">At the table</span>${seg('size', [8, 10, 12, 16].map(x => [x, x]))}</div>
          <div class="term"><span class="term-k">Length</span>${seg('minutes', [[60, '1 hour'], [90, '1½'], [120, '2 hours'], [180, '3 hours'], [240, '4 hours']])}</div>
          <div class="term"><span class="term-k">Temper</span>${seg('difficulty', [[0, 'Gentle'], [1, 'Standard'], [2, 'Ruthless']])}</div>
          <div class="term"><span class="term-k">Playing for</span><input id="stakes" value="${esc(settings.stakes)}" maxlength="40" aria-label="What you are playing for"></div>
        </div>
        <p class="lobby-note">${total - n > 0 ? (total - n) + ' house guests will fill the empty chairs. ' : ''}About ${E.daysFor(total)} days and a finale.</p>
        <div class="lobby-go"><button class="btn primary" id="begin" ${n ? '' : 'disabled'}>Begin the season</button>${saved ? '<button class="btn" id="resume">Resume the saved season</button>' : ''}</div>
      </section>
      <aside class="invite"><p class="eyebrow">An invitation</p><h2>Take your seat</h2><div class="qr">${qr(url)}</div>
        <p class="invite-how">Point your phone’s camera here</p><p class="invite-code"><span>Table</span><b>${esc(room)}</b></p>
        <p class="invite-net" id="lobbyNet">${esc(netText())}</p><p class="invite-links"><button id="copyLink">Copy the link</button><button id="setNet">Own server</button></p>${K.wax()}</aside>
      <section class="lobby-players"><p class="eyebrow">${n ? n + (n === 1 ? ' guest' : ' guests') + ' at the door' : 'Waiting for the first guest'}</p>
        <div class="guests" style="--w:${w.toFixed(2)}rem;--g:${Math.min(1.2, w * 0.2).toFixed(2)}rem">${list.map(pid => { const fresh = !greeted[pid]; greeted[pid] = 1; return `<figure class="cam ${fresh ? 'new' : ''}"><div class="cam-face">${P.svg(players[pid].portrait || P.random(C.rng(hash(pid))))}</div><figcaption><b>${esc(players[pid].name)}</b></figcaption></figure>`; }).join('')}${n < 16 ? '<div class="chair"><i></i><b>' + (n ? 'Who else?' : 'Scan to join') + '</b></div>' : ''}</div></section></div>`, 'lobby-scene');
  }
  function netText() {
    if (!link) return 'Connecting…';
    if (link.kind === 'relay') return link.up ? 'Phones can join now.' : 'Connecting… phones cannot join yet.';
    if (link.kind === 'supabase') return link.status() === 'online' ? 'Phones can join through your own server.' : 'Connecting to your server…';
    if (link.kind === 'local') return 'Test mode: only tabs in this browser can join.';
    return 'No connection is available in this browser.';
  }
  const hostId = 'host-' + Math.random().toString(36).slice(2, 8);
  function connect() {
    if (link) link.close();
    link = null;
    N.ensure(net).then(() => {
      link = N.open(net, hostId, onMessage, (st, api) => {
        if (api) link = api;
        const el = $('#tvNet'); el.textContent = st === 'online' ? 'Phones connected' : 'Phones connecting'; el.className = st === 'online' ? 'ok' : '';
        const ln = $('#lobbyNet'); if (ln) ln.textContent = netText();
        if (st === 'online') { Object.keys(sentWhat).forEach(k => delete sentWhat[k]); sync(); }
      });
    });
  }
  function askNet() {
    scene(`<div class="titlecard"><h1 class="long">Your own server</h1><p>Paste the two values from your Supabase project (Project Settings, API). They stay in this browser and travel to phones inside the join code.</p>
      <div class="netform"><input id="nUrl" placeholder="Project URL, https://xxxx.supabase.co" value="${esc(net.url)}"><input id="nKey" placeholder="anon or publishable key" value="${esc(net.key)}"><button class="btn primary" id="nSave">Connect</button><button class="btn quiet" id="nSkip">Not now</button></div></div>`, 'center');
  }

  /* ---------- the Midnight Hour on the television: one clock, four stages, and no sign of who is doing what ---------- */
  function midnightView() {
    const el = $('#midClock'); if (!el || !night) return;
    el.textContent = mmss((night.endsAll - Date.now()) / 1000 * FAST);
    document.querySelectorAll('.midnight-stages li').forEach((li, i) => { li.classList.toggle('on', i + 1 === night.stage); li.classList.toggle('done', i + 1 < night.stage); });
  }
  const MARK = { suspect: 'I suspect', trust: 'I trust', name: 'Tonight’s name', offer: 'Offer a place', spare: 'Leave be' };
  function pagesFor(seat) {
    const v = E.viewFor(S, seat), out = [];
    v.events.forEach(e => { if (e.n < night.from || e.data.from === seat) return; if (e.type === 'file') out.push({ from: 'The Castellan', text: e.data.text }); else if (e.type === 'letter') out.push({ from: nm(e.data.from), text: e.data.text }); else if (e.type === 'council' && !e.data.decided) out.push({ from: e.data.from === 'host' ? 'The Castellan' : nm(e.data.from), text: e.data.text || (e.data.kind === 'recruit' ? `I would offer ${nm(e.data.target)} a place.` : `I name ${nm(e.data.target)}.`) }); });
    return out.length ? out : [{ from: 'The Castellan', text: 'No post has come for you tonight. Use the quiet: look again at who has voted with whom, and write down what you believe.' }];
  }

  /* ---------- the season, scene by scene ---------- */
  const io = {
    async checkpoint(S2, st) {
      try { localStorage.setItem('castle-host', JSON.stringify({ room, secret: net.secret, players, settings, seq, notes, state: E.serialize(S2) })); } catch (e) {}
      fund(); sync();
    },
    async arrival() {
      meta('Arrival'); AU.music('title'); AU.ambience('rain'); BD.mood('night'); plate('exterior');
      await card(K.title(), 'A season begins', 4.4, true);
      plate('hall'); scene(grid(S.order, {}), 'gallery');
      await say(L.host.welcome(S));
      await say(L.host.privacy());
      await ask(S.humans, 'role', () => ({}), { seconds: 120, label: 'Opening their letters', all: true });
      await say(L.host.sealed());
    },
    async breakfast(S2, info) {
      meta('Day ' + S.day + ' · Breakfast'); AU.music('castle'); AU.ambience('hall'); BD.mood('dawn'); plate('hall');
      await card('Day ' + S.day, 'Breakfast', 2.6);
      scene(grid(E.publicAlive(S), { fresh: true }), 'gallery');
      if (info.murdered) mark(info.murdered, 'pending');
      const lines = L.host.breakfast(S, info);
      await say(lines.slice(0, -1));
      if (info.murdered) { if (info.reveal) info.reveal(); AU.sfx('reveal'); mark(info.murdered, 'pending', false); mark(info.murdered, 'out'); sync(); }
      await say(lines.slice(-1));
      await wait(2);
    },
    async freeRoam(S2, o) {
      const morning = o.phase === 'morning';
      meta('Day ' + S.day + ' · ' + (morning ? 'Morning in the castle' : 'Before the Round Table')); AU.music('castle'); AU.ambience('fire'); BD.mood(morning ? 'dawn' : 'night'); plate(morning ? 'library' : 'cloister');
      scene(`<div class="roam"><div>${grid(S.alive, { job: false, w: S.alive.length > 8 ? 6 : 7.4 })}</div><div class="feed"><p class="eyebrow">Seen and overheard</p><ul id="feed"></ul><p class="hint">Talk in the room. Write to anyone from your phone: every letter is private.</p></div></div>`, 'roam-scene');
      await say(morning ? L.host.morning() : L.host.strategy()); hush();
      clock(o.seconds);
      const ticks = Math.max(2, Math.min(5, Math.round(o.seconds / 55))), each = o.seconds / ticks;
      for (let i = 0; i < ticks; i++) {
        const hs = U.shuffle(o.tick(), Math.random).slice(0, 3);
        /* Every living player is as likely as any other to be sought out, so a new note says nothing about a role. */
        E.livingHumans(S).forEach(seat => { if (Math.random() < 0.4) { const a = A.approach(S, seat); if (a) note(pidOf(seat), L.approach(S, a)); } });
        sync();
        for (const h of hs) { const li = document.createElement('li'); li.textContent = L.overheard(S, h); const f = $('#feed'); if (f) { f.prepend(li); while (f.children.length > 5) f.lastChild.remove(); } AU.sfx('page'); await wait(each / (hs.length + 1)); }
        await wait(each / (hs.length + 1));
      }
      stopClock();
    },
    async playMission(S2, m) {
      const people = E.livingHumans(S), playId = C.missions.get(m.id) ? m.id : MISSIONS.find(id => C.missions.get(id));
      meta((S.day > S.settings.days ? 'Finale' : 'Day ' + S.day) + ' · Mission'); AU.music('mission'); BD.mood('dawn'); plate('cloister');
      if (!playId || !people.length) { await say(L.host.missionNone()); return A.simMission(S, m.id, m.max, m.shield); }
      const def = C.missions.get(playId);
      await card(def.title, def.tagline, 3.2);
      const rows = () => people.map((seat, i) => `<li data-seat="${esc(seat)}" style="--i:${i}"><b>${esc(nm(seat))}</b><span class="track"><i></i></span><em>playing</em></li>`).join('');
      scene(`<div class="board"><p class="eyebrow">The mission</p><h2>${esc(def.title)}</h2><p>${esc(def.tagline || '')}</p><ul class="rows" id="board">${rows()}</ul></div>`, 'center');
      await say(L.host.mission(def)); hush();
      clock(m.seconds + 60);
      const res = await ask(people, 'mission', seat => ({ id: playId, title: def.title, tagline: def.tagline, howTo: def.howTo || [], seconds: m.seconds, difficulty: m.difficulty, max: m.max, seed: (S.seed ^ hash(seat) ^ (S.day * 7919)) >>> 0 }),
        { seconds: m.seconds + 75, label: 'Still playing', all: true, onAnswer: (pid, v) => { const li = document.querySelector('#board li[data-seat="' + S.control[pid] + '"]'); if (li) { li.querySelector('i').style.width = Math.round((v && v.score || 0) * 100) + '%'; li.querySelector('em').textContent = v && v.score != null ? Math.round(v.score * 100) + '%' : 'done'; AU.sfx('coin'); } } });
      stopClock();
      const perHuman = {}; Object.keys(res).forEach(seat => { if (res[seat]) perHuman[seat] = res[seat]; });
      return { perHuman };
    },
    async missionResult(S2, rec) {
      fund(); AU.sfx('success');
      const top = rec.contributions.slice().sort((x, y) => y.value - x.value).slice(0, 6);
      scene(`<div class="board won"><p class="eyebrow">Added to the prize fund</p><h1 class="money">${U.money(rec.fund)}</h1><p>of a possible ${U.money(rec.max)}</p><ul class="rows">${top.map((c, i) => `<li style="--i:${i}"><b>${esc(nm(c.id))}</b><span class="track"><i style="width:${Math.round(c.value * 100)}%"></i></span><em>${Math.round(c.value * 100)}%</em></li>`).join('')}</ul></div>`, 'center');
      /* The shield is private to whoever holds it. */
      E.livingHumans(S).forEach(seat => { const v = E.viewFor(S, seat); if (v.shield) note(pidOf(seat), 'You carry the shield. You cannot be murdered tonight. Tell nobody, or tell everybody: that is yours to decide.'); });
      await say(L.host.result(S, rec)); await wait(2);
    },
    async roundTable(S2, t) {
      meta(t.fire ? 'The fire' : 'Day ' + S.day + ' · The Round Table'); AU.music('roundtable'); AU.ambience('fire'); BD.mood('ember'); plate(t.fire ? 'exterior' : 'tableroom');
      if (!t.fire) await card('The Round Table', 'One of you will not leave this room a contestant', 3);
      scene(() => ring(S.alive, { fire: t.fire }), 'table-scene' + (t.fire ? ' fire' : ''));
      await say(t.fire ? L.host.fireAgain() : L.host.table()); hush();
      const total = t.seconds * (t.fire ? 0.85 : 0.62), gap = U.clamp(total / Math.max(1, t.statements) - 7, 3, 14), t0 = Date.now();
      const KIND = { accuse: 'hostile', pile: 'hostile', counter: 'hostile', bus: 'hostile', defend_other: 'support', question: 'query' };
      const bubble = (id, text, target, act) => {
        clearMarks(); mark(id, 'speaking');
        const kind = KIND[act] || null;
        if (target && kind) { mark(target, 'target' + (kind === 'hostile' ? '' : ' ' + kind)); pointer(id, target, kind); }
        mid(`<p class="who">${esc(nm(id))}</p><p class="line">${esc(text)}</p>`); AU.sfx('page');
      };
      const people = E.livingHumans(S), key = 'rt-' + (++seq);
      people.forEach(seat => { const pid = pidOf(seat); if (pid) prompts[pid] = { key, kind: 'rt', buzz: true, candidates: S.alive.filter(x => x !== seat) }; });
      hooks.rt = (pid, value) => { const seat = S.control[pid]; if (!seat || !E.isAlive(S, seat) || !E.isAlive(S, value) || seat === value) return; const st = t.human(seat, 'accuse', value, { k: 'gut' }); bubble(seat, 'I am pointing at ' + nm(st.target) + '.', st.target, 'accuse'); };
      sync(); clock(total);
      for (let n = 0; n < t.statements && (Date.now() - t0) / 1000 * FAST < total; n++) {
        const st = t.next();
        if (st && st.act !== 'pass') { const text = L.rt(S, st); bubble(st.speaker, text, st.target, st.act); await wait(U.clamp(2.5 + text.length * 0.06, 4, 10)); }
        await wait(gap);
      }
      const left = total - (Date.now() - t0) / 1000 * FAST;
      if (left > 4) { clearMarks(); mid('<p class="who">The floor is open</p><p class="line">Say it aloud, or point the finger from your phone.</p>'); await wait(left); }
      delete hooks.rt; people.forEach(seat => { const pid = pidOf(seat); if (pid && prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
      stopClock(); clearMarks();
    },
    async ballots(S2, o) {
      await say(o.revote ? L.host.revote() : L.host.vote()); AU.sfx('quill');
      mid('<p class="who">The ballot</p><p class="line">Write one name on your phone and seal it. Nobody sees it until it is read.</p>');
      clock(75);
      const res = await ask(o.voters, 'ballot', seat => ({ candidates: o.candidates.filter(c => c !== seat), revote: !!o.revote }), { seconds: 75, label: 'Still to seal a ballot', all: true });
      stopClock(); return res;
    },
    async voteReveal(S2, rec) {
      const fire = S.day > S.settings.days;
      meta((fire ? 'The fire' : 'Day ' + S.day) + ' · The votes');
      scene(() => ring(S.alive, { fire }), 'table-scene' + (fire ? ' fire' : ''));
      const pace = U.clamp(26 / Math.max(1, rec.ballots.length), 1, 2.3), tally = {};
      await wait(0.8);
      for (const b of rec.ballots) {
        tally[b.target] = (tally[b.target] || 0) + 1;
        const top = Math.max(...Object.keys(tally).map(k => tally[k]));
        clearMarks(); mark(b.voter, 'speaking'); mark(b.target, 'target'); pointer(b.voter, b.target, 'hostile');
        mid(`<p class="who">${esc(nm(b.voter))} votes for</p><p class="name">${esc(nm(b.target))}</p>`); AU.sfx('vote');
        Object.keys(tally).forEach(id => { const el = document.querySelector('.cam[data-id="' + id + '"]'); if (el) el.classList.toggle('lead', tally[id] === top); });
        seal(b.target, tally[b.target], tally[b.target] === top);
        await wait(pace);
      }
      clearMarks();
      if (rec.banished) { mark(rec.banished, 'target'); mid(`<p class="who">The most votes</p><p class="name">${esc(nm(rec.banished))}</p>`); }
      else mid(`<p class="who">A tie between</p><p class="name small">${esc(U.list(rec.tie.map(nm)))}</p>`);
      await wait(2.6);
    },
    async banishment(S2, info) {
      if (info.byLots) await say(L.host.lots());
      scene(`<div class="banish">${cameo(info.id, { fresh: true })}<h1 id="verdict">&nbsp;</h1></div>`, 'center'); BD.mood(null, 0.86);
      await say(L.host.banished(S, info)); hush();
      AU.sfx('heartbeat'); await wait(2.4);
      const v = $('#verdict');
      if (info.role) { v.textContent = info.role === 'T' ? 'A Traitor' : 'Faithful'; v.className = 'shown'; AU.sfx(info.role === 'T' ? 'success' : 'fail'); }
      else { v.textContent = 'Gone, without a word'; v.className = 'shown'; AU.sfx('door'); }
      await wait(3.2); mark(info.id, 'out'); await wait(1.6);
    },

    /* The Midnight ritual. Four stages of equal length for every player; the same clock on this screen for everyone. */
    async midnightBegin(S2, o) {
      meta('Day ' + S.day + ' · Midnight'); AU.music('night'); AU.ambience('wind'); BD.mood('night'); plate('exterior');
      await card('Midnight', 'Retire to your private chambers', 3.2);
      const people = E.livingHumans(S), per = people.length ? o.seconds / o.stages : 1;
      night = { from: o.from, gate: S.log.length, stage: 0, stages: o.stages, per, people, endsAll: Date.now() + per * o.stages * 1000 / FAST };
      scene(`<div class="midnight"><p class="eyebrow">The Midnight Hour</p><p class="midnight-clock" id="midClock">${mmss(per * o.stages)}</p><ol class="midnight-stages">${L.stages.map((s, i) => `<li><i></i>${['I', 'II', 'III', 'IV'][i]} · ${esc(s)}</li>`).join('')}</ol><p class="midnight-line">Every chamber is busy tonight. Phones close, faces still, and not a word.</p></div>`, 'center midnight-scene');
      BD.mood(null, 0.2);
      night.endsAll = Date.now() + (per * o.stages) * 1000 / FAST;
      await say(L.host.night()); hush();
      night.endsAll = Date.now() + (per * o.stages) * 1000 / FAST; midnightView();
    },
    async midnightStage(S2, n, make, hk) {
      hk = hk || {};
      const key = 'night-' + (++seq), per = night.per, ends = Date.now() + per * 1000 / FAST, want = {};
      night.stage = n; night.endsAll = Date.now() + per * (night.stages - n + 1) * 1000 / FAST; midnightView();
      night.gate = S.log.length;
      night.people.forEach(seat => {
        const pid = pidOf(seat); if (!pid) return;
        const p = make(seat) || {}, base = { key, kind: 'night', keep: true, once: n === 4, buzz: true, stage: n, stages: night.stages, title: L.stages[n - 1], seconds: per, left: per };
        if (n === 1 || n === 3) Object.assign(base, { candidates: p.candidates || [], labels: (p.kinds || []).map(k => MARK[k] || k), max: p.max || 3, now: p.now || null, thread: p.thread || null });
        if (n === 2) base.pages = pagesFor(seat);
        if (n === 4) base.text = p.text || 'Is everything in order?';
        want[pid] = seat; prompts[pid] = base;
      });
      answers[key] = {}; stageHooks = hk;
      hooks[key] = (pid, value) => { if ((n === 1 || n === 3) && hk.change && S.control[pid]) hk.change(S.control[pid], value); };
      waiting = { key, want, label: '', quiet: true }; showWaiting(); sync();
      /* The stage lasts exactly as long for everyone. Post is delivered to every phone together at each quarter. */
      for (let k = 1; k <= 4; k++) {
        await wait(per / 4);
        if (hk.tick) hk.tick(k / 4);
        night.gate = S.log.length;
        Object.keys(want).forEach(pid => { if (prompts[pid] && prompts[pid].key === key) prompts[pid].left = Math.max(0, Math.round((ends - Date.now()) / 1000 * FAST)); });
        if (k < 4) sync();
      }
      const out = {};
      Object.keys(want).forEach(pid => { out[want[pid]] = answers[key][pid] !== undefined ? answers[key][pid] : null; if (prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
      delete hooks[key]; stageHooks = null; waiting = null;
      return out;
    },
    async midnightEnd(S2, o) {
      /* One closing note each, on the same card, at the same moment. Nothing about the night is shown here. */
      const key = 'nightend-' + (++seq), want = {};
      night.gate = Infinity; night.stage = night.stages + 1; midnightView();
      Object.keys(o.notes).forEach(seat => { const pid = pidOf(seat); if (!pid) return; note(pid, o.notes[seat]); want[pid] = seat; prompts[pid] = { key, kind: 'nightend', buzz: true, text: o.notes[seat] }; });
      sync();
      scene(`<div class="titlecard"><h1 class="long">The night is sealed</h1>${K.divider()}<p>What was decided, you will learn at breakfast.</p></div>`, 'center'); BD.mood(null, 0.3);
      await say(L.host.done());
      await wait(Object.keys(want).length ? 6 : 1);
      Object.keys(want).forEach(pid => { if (prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
      night = null; sync();
    },

    async intermission() { meta('Intermission'); AU.music('title'); plate('library'); await card('Intermission', 'The season resumes when you press Skip, or in three minutes', 2); await say(L.host.intermission()); clock(180); await wait(180); stopClock(); },
    async finaleIntro(S2, info) {
      meta('Finale'); AU.music('finale'); BD.mood('night'); plate('hall');
      await card('The Finale', E.publicAlive(S).length - (info.murdered ? 1 : 0) + ' remain', 3.4);
      scene(grid(E.publicAlive(S), { fresh: true }), 'gallery');
      if (info.murdered) mark(info.murdered, 'pending');
      const lines = L.host.finale(S, info);
      await say(lines.slice(0, 1));
      if (info.reveal) info.reveal();
      if (info.murdered) { AU.sfx('reveal'); mark(info.murdered, 'pending', false); mark(info.murdered, 'out'); }
      sync(); await say(lines.slice(1));
    },
    async fireIntro() { meta('The fire'); AU.music('finale'); AU.ambience('fire'); AU.sfx('flame'); BD.mood('ember'); plate('exterior'); await card('The Fire', 'End it, or banish again', 3); scene(() => ring(S.alive, { fire: true }), 'table-scene fire'); await say(L.host.fire()); },
    async fireChoices(S2, o) { mid('<p class="who">The fire</p><p class="line">End the game, or banish again? Choose on your phones.</p>'); return ask(o.humans, 'fire', () => ({ round: o.round }), { seconds: 60, def: 'banish', label: 'Still deciding', all: true }); },
    async fireReveal(S2, info) {
      scene(() => ring(S.alive, { fire: true }), 'table-scene fire'); await wait(0.6);
      for (const c of info.choices) {
        clearMarks(); mark(c.id, 'speaking');
        mid(`<p class="who">${esc(nm(c.id))} chooses</p><p class="name small">${c.choice === 'end' ? 'End the game' : 'Banish again'}</p>`);
        const cap = document.querySelector('.cam[data-id="' + c.id + '"] figcaption'); if (cap) cap.insertAdjacentHTML('beforeend', `<em>${c.choice === 'end' ? 'End' : 'Banish'}</em>`);
        AU.sfx('vote'); await wait(1.9);
      }
      clearMarks(); await wait(1.5);
    },
    async ending(S2, r) {
      meta('The end'); AU.music('finale'); hush(); plate('exterior'); BD.mood('dawn');
      await card(r.side === 'F' ? 'The Faithful win' : 'The Traitors win', '', 3.8);
      scene(`<div class="ending"><p class="eyebrow">${r.side === 'F' ? 'The Faithful share' : 'The Traitors take'} ${U.money(r.fund)}${settings.stakes ? ' · ' + esc(settings.stakes) : ''}</p>${grid(r.winners, { fresh: true, tag: U.money(r.share) + ' each' })}</div>`, 'center');
      await say(L.host.end(S, r)); await wait(5);
    },
    async directorsCut(S2, recap) {
      meta("The Director's Cut"); AU.music('castle'); hush(); BD.mood('night'); plate('library');
      const role = id => recap.traitorHistory.some(h => h.id === id) ? 'T' : 'F';
      const rows = recap.timeline.map(t => `<li><span>${t.day > S.settings.days ? 'Finale' : 'Day ' + t.day}</span>${esc(t.text)}</li>`).join('');
      const acc = S.order.filter(id => recap.accuracy[id].total).map(id => ({ id, a: recap.accuracy[id] })).sort((x, y) => y.a.right / y.a.total - x.a.right / x.a.total).slice(0, 6);
      const seers = {}; (recap.predictions || []).forEach(p => { const s = seers[p.id] = seers[p.id] || { right: 0, total: 0 }; s.total++; if (p.right) s.right++; });
      const seen = Object.keys(seers).map(id => ({ id, s: seers[id] })).sort((x, y) => y.s.right - x.s.right);
      scene(`<div class="cut"><h1>The Director's Cut</h1><div class="cut-cols"><div><p class="eyebrow">Who they were</p><div class="cast-grid" style="--cols:6;--w:6rem">${S.order.map((id, i) => cameo(id, { i, fresh: true, job: false, tag: role(id) === 'T' ? (recap.traitorHistory.find(h => h.id === id).from === 'start' ? 'Traitor' : 'Recruited') : 'Faithful', cls: role(id) === 'T' ? 'isT' : 'isF' })).join('')}</div></div>
        <div><p class="eyebrow">What really happened</p><ul class="timeline">${rows}</ul><p class="eyebrow">Sharpest noses: votes that landed on a Traitor</p><ul class="rows">${acc.map((x, i) => `<li style="--i:${i}"><b>${esc(nm(x.id))}</b><span class="track"><i style="width:${Math.round(x.a.right / x.a.total * 100)}%"></i></span><em>${x.a.right} of ${x.a.total}</em></li>`).join('')}</ul>
        ${seen.length ? `<p class="eyebrow">Sealed predictions, opened</p><ul class="rows">${seen.map((x, i) => `<li style="--i:${i}"><b>${esc(nm(x.id))}</b><span class="track"><i style="width:${Math.round(x.s.right / x.s.total * 100)}%"></i></span><em>${x.s.right} of ${x.s.total}</em></li>`).join('')}</ul>` : ''}
        <button class="btn primary" id="again">Play another season</button></div></div></div>`, 'cut-scene');
      try { localStorage.removeItem('castle-host'); } catch (e) {}
      Object.keys(players).forEach(pid => { delete prompts[pid]; }); sync();
      await new Promise(() => {});
    },
    async eliminated(S2, o) { const res = await ask([o.id], 'out', () => ({ how: o.how, canTakeover: o.canTakeover }), { seconds: 40, def: o.canTakeover ? 'takeover' : 'spectate', label: 'Deciding what comes next' }); return res[o.id] || (o.canTakeover ? 'takeover' : 'spectate'); },
    async takeover(S2, o) {
      const c = who(o.id), pid = c.pid;
      note(pid, `You return to the castle as ${c.name}, ${c.job.toLowerCase()}. ${c.bio} You know only what ${c.short} knows. Open your sealed letter to read your role.`);
      o.entries.forEach(e => note(pid, e.text));
      await say([`${c.playedBy} returns to the castle, and will now speak for ${c.name}.`]);
    }
  };

  async function begin(resumeState) {
    AU.init(); AU.resume();
    if (resumeState) { S = E.guard(E.restore(resumeState)); }
    else {
      const list = Object.keys(players).map(pid => players[pid]);
      S = E.guard(E.newSeason({ players: list.map(p => ({ pid: p.pid, name: p.name, portrait: p.portrait || undefined })), size: Math.max(settings.size, list.length), minutes: settings.minutes, difficulty: settings.difficulty, seed: testSeed || undefined }));
    }
    window.__S = S; fund(); sync();
    try { await D.run(S, io); } catch (e) { console.error(e); document.body.classList.remove('nocap'); $('#tvCaption').innerHTML = '<span class="who">Something went wrong</span><span class="line">' + esc(e.message) + '. Reload this page to resume from the last scene.</span>'; }
  }

  /* ---------- controls ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const seg = t.closest('[data-set]');
    if (seg) { settings.stakes = ($('#stakes') || {}).value || settings.stakes; settings[seg.dataset.set] = +t.dataset.v; lobby(); return; }
    if (t.id === 'begin') { settings.stakes = ($('#stakes') || {}).value || ''; begin(); }
    else if (t.id === 'resume' && saved) { players = saved.players; Object.assign(settings, saved.settings); seq = saved.seq || 0; notes = saved.notes || {}; begin(saved.state); }
    else if (t.id === 'setNet') askNet();
    else if (t.id === 'copyLink') { if (navigator.clipboard) navigator.clipboard.writeText(N.joinLink(net)).then(() => { t.textContent = 'Copied'; }, () => { t.textContent = 'Could not copy'; }); }
    else if (t.id === 'nSave') { net.url = $('#nUrl').value.trim().replace(/\/+$/, ''); net.key = $('#nKey').value.trim(); N.remember(net); connect(); lobby(); }
    else if (t.id === 'nSkip') lobby();
    else if (t.id === 'tvSkip') { if (skipNow) skipNow(); }
    else if (t.id === 'tvPause') { paused = !paused; t.classList.toggle('off', paused); t.title = paused ? 'Resume (space)' : 'Pause (space)'; document.body.classList.toggle('paused', paused); if (paused) AU.suspend(); else AU.resume(); }
    else if (t.id === 'tvVoice') { voice = !voice; t.classList.toggle('off', !voice); t.title = voice ? 'The host speaks aloud' : 'The host is silent'; if (!voice && window.speechSynthesis) speechSynthesis.cancel(); }
    else if (t.id === 'tvSound') { AU.mute(!AU.muted); t.classList.toggle('off', !!AU.muted); t.title = AU.muted ? 'Sound is off' : 'Sound is on'; }
    else if (t.id === 'again') { S = null; prompts = {}; answers = {}; notes = {}; got = {}; acks = {}; night = null; lobby(); sync(); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'stakes') { settings.stakes = e.target.value; fund(); } });
  document.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'n' || e.key === 'N') { if (skipNow) skipNow(); } if (e.key === ' ') { e.preventDefault(); $('#tvPause').click(); } });
  let awake = 0;
  const stir = () => { document.body.classList.add('awake'); clearTimeout(awake); awake = setTimeout(() => document.body.classList.remove('awake'), 3200); };
  document.addEventListener('mousemove', stir); document.addEventListener('keydown', stir);
  setInterval(midnightView, 500);

  /* ---------- start ---------- */
  BD.mount(document.querySelector('.tv'), { plate: 'exterior' });
  if (BD.preload) BD.preload(['hall', 'library', 'cloister', 'tableroom']);
  $('.tv-brand').innerHTML = K.svg() + '<span>' + esc(K.title()) + '</span>';
  try { saved = JSON.parse(localStorage.getItem('castle-host') || 'null'); } catch (e) { saved = null; }
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  room = net.room || (saved && saved.room) || U.range(4).map(() => letters[Math.floor(Math.random() * letters.length)]).join('');
  net.room = room; net.secret = net.secret || (saved && saved.room === room && saved.secret) || N.newSecret();
  connect(); lobby();
  setInterval(() => { if (!paused) sync(); }, 2500);
  /* Hooks for the automated tests. sent() is the last message put on the wire for each phone, exactly as sent. */
  window.__host = { io, ask, card, state: () => S, players: () => players, skip: () => skipNow && skipNow(), link: () => N.joinLink(net), net: () => link, setSeed: n => { testSeed = n >>> 0; }, sent: () => Object.assign({}, sentWhat), night: () => night && { stage: night.stage } };
})();
