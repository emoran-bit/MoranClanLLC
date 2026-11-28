/* The Castle: the shared screen. This page runs the season: it owns the engine, conducts every scene,
   and tells each phone only what that seat may know. Development build: the screen's browser holds the game state. */
(function () {
  'use strict';
  const C = window.CASTLE, U = C.util, E = C.engine, A = C.agents, D = C.season, L = C.lines, P = C.portraits, N = C.net, AU = C.audio, BD = C.backdrop, K = C.crest;
  const $ = s => document.querySelector(s), esc = U.esc;
  const MISSIONS = ['maze', 'chests', 'vault', 'clockwork', 'gallery', 'cipher', 'bells', 'map'];
  let S = null, link = null, net = N.settings(), room = '', players = {}, prompts = {}, answers = {}, got = {}, notes = {}, hooks = {};
  let paused = false, skipNow = null, seq = 0, waiting = null, voice = true, timer = null, saved = null;
  const settings = { size: 16, minutes: 180, difficulty: 1, stakes: 'Play money' };
  /* ?fast=20 runs every wait twenty times faster. It exists for automated tests. */
  const FAST = Math.max(1, +(new URLSearchParams(location.search).get('fast')) || 1);

  /* ---------- small helpers ---------- */
  const nm = id => E.name(S, id), who = id => E.who(S, id);
  const pidOf = seat => { const c = who(seat); return c && c.pid && S.control[c.pid] === seat ? c.pid : null; };
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function wait(seconds) { return new Promise(res => { let left = seconds / FAST; const done = () => { clearInterval(iv); skipNow = null; res(); }; const iv = setInterval(() => { if (paused) return; left -= 0.1; if (left <= 0) done(); }, 100); skipNow = done; }); }
  function note(pid, text) { if (!pid) return; (notes[pid] = notes[pid] || []).push({ day: S ? S.day : 0, text }); if (notes[pid].length > 12) notes[pid].shift(); }
  function meta(text) { $('#tvMeta').textContent = text; }
  function fund() { $('#tvFund').textContent = S ? U.money(S.fund) : ''; }
  const VEIL = { 'lobby-scene': 0.35, gallery: 0.84, 'roam-scene': 0.82, 'table-scene': 0.86, 'table-scene fire': 0.8, 'cut-scene': 0.93, center: 0.84 };
  function scene(html, cls) {
    const m = $('#tvMain'), same = cls === 'lobby-scene' && m.dataset.cls === cls;
    m.dataset.cls = cls || ''; m.className = 'tv-main ' + (cls || '') + (same ? ' in' : ''); m.innerHTML = html;
    document.body.classList.toggle('lobbying', cls === 'lobby-scene');
    BD.mood(null, VEIL[cls] != null ? VEIL[cls] : 0.84);
    if (!same) { void m.offsetWidth; m.classList.add('in'); }
  }
  function cameo(id, opts) {
    opts = opts || {}; const c = who(id), out = S.out.find(o => o.id === id);
    return `<figure class="cam ${opts.cls || ''} ${out && !opts.fresh ? 'out' : ''}" data-id="${esc(id)}">${P.svg(c.portrait)}<figcaption><b>${esc(c.short)}</b>${opts.job === false ? '' : `<span>${esc(c.playedBy ? 'played by ' + c.playedBy : c.job)}</span>`}${opts.tag ? `<em>${esc(opts.tag)}</em>` : ''}</figcaption></figure>`;
  }
  const grid = (ids, opts) => `<div class="cast-grid n${Math.min(16, ids.length)}">${ids.map(id => cameo(id, opts)).join('')}</div>`;
  function ring(ids) {
    return `<div class="ring">${ids.map((id, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / ids.length; return `<div class="seat" style="left:${50 + 44 * Math.cos(a)}%;top:${50 + 42 * Math.sin(a)}%">${cameo(id, { job: false })}</div>`; }).join('')}<div class="ring-mid" id="ringMid"></div></div>`;
  }
  function mark(id, cls, on) { document.querySelectorAll('.cam[data-id="' + id + '"]').forEach(el => el.classList.toggle(cls, on !== false)); }
  function clearMarks(cls) { document.querySelectorAll('.cam.' + cls).forEach(el => el.classList.remove(cls)); }

  /* ---------- the host's voice and captions ---------- */
  function speakAloud(text) {
    if (!voice || !window.speechSynthesis) return;
    try { const u = new SpeechSynthesisUtterance(text), vs = speechSynthesis.getVoices(); u.voice = vs.find(v => /UK English Female|Serena|Kate|Martha|Sonia|Libby/i.test(v.name)) || vs.find(v => /en-GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; u.rate = 0.94; u.pitch = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }
  async function say(lines, speaker) {
    const cap = $('#tvCaption');
    for (const line of [].concat(lines)) {
      if (!line) continue;
      cap.innerHTML = `<span class="who">${esc(speaker ? nm(speaker) : C.host.name)}</span><span class="line">${esc(line)}</span>`;
      cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in');
      if (!speaker) speakAloud(line);
      await wait(U.clamp(1.6 + line.length * 0.062, 2.4, 9));
    }
  }
  function hush() { $('#tvCaption').innerHTML = ''; }
  async function card(big, small, seconds, crest) { scene(`<div class="titlecard">${crest ? K.svg({ scroll: true }) : ''}<h1>${esc(big)}</h1>${K.divider()}${small ? `<p>${esc(small)}</p>` : ''}</div>`, 'center'); BD.mood(null, 0.28); AU.sfx('reveal'); await wait(seconds || 2.8); }
  function clock(seconds) { stopClock(); const bar = $('#tvClock'), t0 = seconds; let left = seconds; bar.hidden = false; timer = setInterval(() => { if (paused) return; left -= 0.25 * FAST; bar.firstElementChild.style.width = Math.max(0, left / t0 * 100) + '%'; bar.dataset.left = Math.ceil(Math.max(0, left)); if (left <= 0) stopClock(); }, 250); }
  function stopClock() { clearInterval(timer); timer = null; $('#tvClock').hidden = true; }

  /* ---------- talking to the phones ---------- */
  function pub() {
    return { t: 'pub', room, started: !!S, phase: $('#tvMeta').textContent, day: S ? S.day : 0, fund: S ? S.fund : 0, stakes: settings.stakes,
      players: Object.keys(players).map(pid => ({ pid, name: players[pid].name, seat: S ? S.control[pid] || null : null })),
      cast: S ? S.cast.map(c => ({ id: c.id, name: c.name, short: c.short, job: c.job, portrait: c.portrait, playedBy: c.playedBy || null })) : null,
      alive: S ? S.alive.slice() : [], out: S ? S.out.map(o => ({ id: o.id, how: o.how, role: E.revealedRole(S, o.id) || null })) : [],
      waiting: waiting ? Object.keys(waiting.want).filter(pid => answers[waiting.key][pid] === undefined) : [], over: S ? !!S.over : false };
  }
  function mine(pid) {
    const m = { t: 'me', to: pid, room, prompt: prompts[pid] || null, got: got[pid] || null, notes: (notes[pid] || []).slice(-6), seat: null };
    if (S && S.control[pid]) {
      const seat = S.control[pid], v = E.viewFor(S, seat), c = who(seat);
      Object.assign(m, { seat, name: c.short, job: c.job, bio: c.playedBy ? c.bio : '', role: v.role, fellows: v.fellows.map(nm), shield: v.shield, alive: E.isAlive(S, seat) });
    } else if (S) m.watching = true;
    return m;
  }
  /* Send only what changed, and repeat unchanged state every eight seconds in case a message was lost. */
  const sentAt = {}, sentWhat = {};
  function push(key, msg) { const j = JSON.stringify(msg), now = Date.now(); if (sentWhat[key] === j && now - (sentAt[key] || 0) < 8000) return; sentWhat[key] = j; sentAt[key] = now; link.send(msg); }
  function sync(only) { if (!link) return; if (!only) push('pub', pub()); Object.keys(players).forEach(pid => { if (!only || only === pid) push('me:' + pid, mine(pid)); }); }
  function resend(pid) { delete sentWhat.pub; delete sentWhat['me:' + pid]; sync(); }
  function onMessage(m) {
    if (!m || m.room !== room) return;
    if (m.t === 'join' && m.pid) {
      if (!S) { players[m.pid] = { pid: m.pid, name: String(m.name || 'Guest').slice(0, 16), portrait: m.portrait || null }; lobby(); }
      resend(m.pid);
    } else if (m.t === 'hello' && m.pid) { resend(m.pid); }
    else if (m.t === 'leave' && m.pid && !S) { delete players[m.pid]; lobby(); sync(); }
    else if (m.t === 'input' && m.pid && prompts[m.pid] && prompts[m.pid].key === m.key) {
      const pr = prompts[m.pid];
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
    seats.forEach(seat => { const pid = pidOf(seat); if (pid) { want[pid] = seat; prompts[pid] = Object.assign({ key, kind }, make(seat)); } });
    answers[key] = {}; if (opts.onAnswer) hooks[key] = opts.onAnswer;
    return new Promise(resolve => {
      let waited = 0;
      const finish = () => {
        clearInterval(iv); skipNow = null; delete hooks[key];
        Object.keys(want).forEach(pid => { if (prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
        const out = {}; Object.keys(want).forEach(pid => { out[want[pid]] = answers[key][pid] !== undefined ? answers[key][pid] : (opts.def !== undefined ? opts.def : null); });
        waiting = null; showWaiting(); sync(); resolve(out);
      };
      waiting = { key, want, label: opts.label || 'Waiting for', seconds: opts.seconds || 0 };
      sync(); showWaiting();
      const iv = setInterval(() => { if (paused) return; waited += 0.25 * FAST; const all = Object.keys(want).every(pid => answers[key][pid] !== undefined); if (all || !Object.keys(want).length || (opts.seconds && waited >= opts.seconds)) finish(); else if (opts.seconds) $('#tvWait').dataset.left = Math.ceil(opts.seconds - waited); }, 250);
      skipNow = finish;
    });
  }
  function showWaiting() {
    const el = $('#tvWait');
    if (!waiting) { el.innerHTML = ''; return; }
    const left = Object.keys(waiting.want).filter(pid => answers[waiting.key][pid] === undefined);
    el.innerHTML = left.length ? `<span>${esc(waiting.label)}</span> ${left.map(pid => `<b>${esc(players[pid] ? players[pid].name : '?')}</b>`).join(' ')}` : '';
  }

  /* ---------- the lobby ---------- */
  function qr(text) { try { const q = window.qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; } }
  function lobby() {
    if (S) return;
    meta('Lobby'); const url = N.joinLink(net), list = Object.keys(players);
    scene(`<div class="lobby">
      <div class="lobby-join"><div class="lobby-head">${K.svg({ scroll: true })}<div><h1 class="house">Castle ${esc(K.house())}</h1><p class="small">A season of trust and betrayal</p></div></div>
        <div class="join-row"><div class="qr">${qr(url)}</div><div><p class="eyebrow">Join on your phone</p><h2 class="code">${esc(room)}</h2></div></div>
        <p class="small">Point your phone's camera at the code and open the link.</p>
        <p class="small" id="lobbyNet">${esc(netText())}</p><p class="lobby-links"><button class="btn small quiet" id="copyLink">Copy the join link</button><button class="btn small quiet" id="setNet">Use my own Supabase</button></p></div>
      <div class="lobby-players"><p class="eyebrow">${list.length ? list.length + ' at the door' : 'Waiting for the first guest'}</p><div class="cast-grid n${Math.max(4, Math.min(16, list.length))}">${list.map(pid => `<figure class="cam">${P.svg(players[pid].portrait || P.random(C.rng(hash(pid))))}<figcaption><b>${esc(players[pid].name)}</b></figcaption></figure>`).join('')}</div></div>
      <div class="lobby-set">
        <label>Contestants<span class="seg" data-set="size">${[8, 10, 12, 16].map(n => `<button class="${settings.size === n ? 'on' : ''}" data-v="${n}">${n}</button>`).join('')}</span></label>
        <label>Length<span class="seg" data-set="minutes">${[60, 90, 120, 180, 240].map(n => `<button class="${settings.minutes === n ? 'on' : ''}" data-v="${n}">${n < 120 ? n + ' min' : n / 60 + ' h'}</button>`).join('')}</span></label>
        <label>Difficulty<span class="seg" data-set="difficulty">${['Gentle', 'Standard', 'Ruthless'].map((n, i) => `<button class="${settings.difficulty === i ? 'on' : ''}" data-v="${i}">${n}</button>`).join('')}</span></label>
        <label>Playing for<input id="stakes" value="${esc(settings.stakes)}" maxlength="40" aria-label="What you are playing for"></label>
        <p class="small">${Math.max(0, Math.max(settings.size, list.length) - list.length)} AI guests will fill the empty chairs. About ${E.daysFor(Math.max(settings.size, list.length))} days and a finale.</p>
        <button class="btn primary" id="begin" ${list.length ? '' : 'disabled'}>Begin the season</button>${saved ? '<button class="btn" id="resume">Resume the saved season</button>' : ''}
      </div></div>`, 'lobby-scene');
  }
  function netText() {
    if (!link) return 'Connecting…';
    if (link.kind === 'relay') return link.up ? `Phones can join. Relay connected (${link.up} of ${link.total}).` : 'Connecting to the relay… phones cannot join yet.';
    if (link.kind === 'supabase') return link.status() === 'online' ? 'Phones can join through your Supabase project.' : 'Connecting to Supabase…';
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
        $('#tvNet').textContent = st === 'online' ? 'Phones: connected' : 'Phones: connecting…';
        const el = $('#lobbyNet'); if (el) el.textContent = netText();
        if (st === 'online') { Object.keys(sentWhat).forEach(k => delete sentWhat[k]); sync(); }
      });
    });
  }
  function askNet() {
    scene(`<div class="titlecard"><h1>Connect the phones</h1><p>Paste the two values from your Supabase project (Project Settings, API). They stay in this browser and travel to phones inside the join code.</p>
      <div class="netform"><input id="nUrl" placeholder="Project URL, https://xxxx.supabase.co" value="${esc(net.url)}"><input id="nKey" placeholder="anon or publishable key" value="${esc(net.key)}"><button class="btn primary" id="nSave">Connect</button><button class="btn quiet" id="nSkip">Not now</button></div></div>`, 'center');
  }

  /* ---------- the season, scene by scene ---------- */
  const io = {
    async checkpoint(S2, st) {
      try { localStorage.setItem('castle-host', JSON.stringify({ room, secret: net.secret, players, settings, seq, notes, state: E.serialize(S2) })); } catch (e) {}
      fund(); sync();
    },
    async arrival() {
      meta('Arrival'); AU.music('title'); AU.ambience('rain'); BD.mood('night');
      await card('Castle ' + K.house(), 'A season begins', 4, true);
      scene(grid(S.order, {}), 'gallery');
      await say(L.host.welcome(S));
      await ask(S.humans, 'role', () => ({}), { seconds: 90, label: 'Opening their letters:' });
      await say(L.host.sealed());
    },
    async breakfast(S2, info) {
      meta('Day ' + S.day + ' · Breakfast'); AU.music('castle'); AU.ambience('hall'); BD.mood('dawn');
      await card('Day ' + S.day, 'Breakfast', 2.4);
      scene(grid(S.alive.concat(info.murdered ? [info.murdered] : []), { fresh: true }), 'gallery');
      if (info.murdered) mark(info.murdered, 'pending');
      const lines = L.host.breakfast(S, info);
      await say(lines.slice(0, -1));
      if (info.murdered) { AU.sfx('reveal'); mark(info.murdered, 'pending', false); mark(info.murdered, 'out'); }
      await say(lines.slice(-1));
      await wait(2);
    },
    async freeRoam(S2, o) {
      meta('Day ' + S.day + ' · ' + (o.phase === 'morning' ? 'Morning in the castle' : 'Before the Round Table')); AU.music('castle'); AU.ambience('fire'); BD.mood(o.phase === 'morning' ? 'dawn' : 'night');
      scene(`<div class="roam"><div>${grid(S.alive, { job: false })}</div><div class="feed"><p class="eyebrow">Seen and overheard</p><ul id="feed"></ul></div></div>`, 'roam-scene');
      await say(o.phase === 'morning' ? L.host.morning() : L.host.strategy()); hush();
      clock(o.seconds);
      const ticks = Math.max(2, Math.min(5, Math.round(o.seconds / 55))), each = o.seconds / ticks;
      for (let i = 0; i < ticks; i++) {
        const hs = U.shuffle(o.tick(), Math.random).slice(0, 3);
        E.livingHumans(S).forEach(seat => { if (Math.random() < 0.4) { const a = A.approach(S, seat); if (a) note(pidOf(seat), L.approach(S, a)); } });
        sync();
        for (const h of hs) { const li = document.createElement('li'); li.textContent = L.overheard(S, h); const f = $('#feed'); if (f) { f.prepend(li); while (f.children.length > 7) f.lastChild.remove(); } AU.sfx('page'); await wait(each / (hs.length + 1)); }
        await wait(each / (hs.length + 1));
      }
      stopClock();
    },
    async playMission(S2, m) {
      const people = E.livingHumans(S), playId = C.missions.get(m.id) ? m.id : MISSIONS.find(id => C.missions.get(id));
      meta((S.day > S.settings.days ? 'Finale' : 'Day ' + S.day) + ' · Mission'); AU.music('mission'); BD.mood('dawn');
      if (!playId || !people.length) { await say(L.host.missionNone()); return A.simMission(S, m.id, m.max, m.shield); }
      const def = C.missions.get(playId);
      await card(def.title, def.tagline, 3);
      const rows = () => people.map(seat => `<li data-seat="${esc(seat)}"><b>${esc(nm(seat))}</b><span class="track"><i></i></span><em>playing</em></li>`).join('');
      scene(`<div class="board"><h2>${esc(def.title)}</h2><p>${esc(def.tagline || '')}</p><ul class="rows" id="board">${rows()}</ul></div>`, 'center');
      await say(L.host.mission(def)); hush();
      clock(m.seconds + 60);
      const res = await ask(people, 'mission', seat => ({ id: playId, title: def.title, tagline: def.tagline, howTo: def.howTo || [], seconds: m.seconds, difficulty: m.difficulty, max: m.max, seed: (S.seed ^ hash(seat) ^ (S.day * 7919)) >>> 0 }),
        { seconds: m.seconds + 75, label: 'Still playing:', onAnswer: (pid, v) => { const li = document.querySelector('#board li[data-seat="' + S.control[pid] + '"]'); if (li) { li.querySelector('i').style.width = Math.round((v && v.score || 0) * 100) + '%'; li.querySelector('em').textContent = v && v.score != null ? Math.round(v.score * 100) + '%' : 'done'; AU.sfx('coin'); } } });
      stopClock();
      const perHuman = {}; Object.keys(res).forEach(seat => { if (res[seat]) perHuman[seat] = res[seat]; });
      return { perHuman };
    },
    async missionResult(S2, rec) {
      fund(); AU.sfx('success');
      const top = rec.contributions.slice().sort((x, y) => y.value - x.value).slice(0, 8);
      scene(`<div class="board"><p class="eyebrow">Added to the fund</p><h1 class="money">${U.money(rec.fund)}</h1><p>of a possible ${U.money(rec.max)}</p><ul class="rows">${top.map(c => `<li><b>${esc(nm(c.id))}</b><span class="track"><i style="width:${Math.round(c.value * 100)}%"></i></span><em>${Math.round(c.value * 100)}%</em></li>`).join('')}</ul></div>`, 'center');
      E.livingHumans(S).forEach(seat => { const v = E.viewFor(S, seat); if (v.shield) note(pidOf(seat), 'You carry the shield. The Traitors cannot murder you tonight.'); });
      await say(L.host.result(S, rec)); await wait(2);
    },
    async roundTable(S2, t) {
      meta(t.fire ? 'The fire' : 'Day ' + S.day + ' · The Round Table'); AU.music('roundtable'); AU.ambience('fire'); BD.mood('ember');
      scene(ring(S.alive), 'table-scene');
      await say(t.fire ? L.host.fireAgain() : L.host.table()); hush();
      const total = t.seconds * (t.fire ? 0.85 : 0.62), gap = U.clamp(total / Math.max(1, t.statements) - 7, 3, 14), t0 = Date.now();
      const bubble = (id, text, target) => { clearMarks('speaking'); clearMarks('target'); mark(id, 'speaking'); if (target) mark(target, 'target'); const mid = $('#ringMid'); if (mid) mid.innerHTML = `<p class="who">${esc(nm(id))}</p><p class="line">${esc(text)}</p>`; AU.sfx('page'); };
      const people = E.livingHumans(S), key = 'rt-' + (++seq);
      people.forEach(seat => { const pid = pidOf(seat); if (pid) prompts[pid] = { key, kind: 'rt', candidates: S.alive.filter(x => x !== seat) }; });
      hooks.rt = (pid, value) => { const seat = S.control[pid]; if (!seat || !E.isAlive(S, seat) || !E.isAlive(S, value) || seat === value) return; const st = t.human(seat, 'accuse', value, { k: 'gut' }); bubble(seat, 'I am pointing at ' + nm(st.target) + '.', st.target); };
      sync(); clock(total);
      for (let n = 0; n < t.statements && (Date.now() - t0) / 1000 * FAST < total; n++) {
        const st = t.next();
        if (st && st.act !== 'pass') { const text = L.rt(S, st); bubble(st.speaker, text, st.target); await wait(U.clamp(2.5 + text.length * 0.06, 4, 10)); }
        await wait(gap);
      }
      const left = total - (Date.now() - t0) / 1000 * FAST;
      if (left > 4) { clearMarks('speaking'); clearMarks('target'); const mid = $('#ringMid'); if (mid) mid.innerHTML = '<p class="line">The floor is open.</p>'; await wait(left); }
      delete hooks.rt; people.forEach(seat => { const pid = pidOf(seat); if (pid && prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
      stopClock(); clearMarks('speaking'); clearMarks('target');
    },
    async ballots(S2, o) {
      await say(o.revote ? L.host.revote() : L.host.vote()); AU.sfx('quill');
      const mid = $('#ringMid'); if (mid) mid.innerHTML = '<p class="line">Voting on your phones.</p>';
      clock(75);
      const res = await ask(o.voters, 'ballot', seat => ({ candidates: o.candidates.filter(c => c !== seat), revote: !!o.revote }), { seconds: 75, label: 'Still to vote:' });
      stopClock(); return res;
    },
    async voteReveal(S2, rec) {
      meta((S.day > S.settings.days ? 'The fire' : 'Day ' + S.day) + ' · The votes');
      const names = rec.candidates.filter(c => rec.counts[c]).concat(rec.candidates.filter(c => !rec.counts[c])), tally = {};
      scene(`<div class="votes"><ul class="tally" id="tally">${names.map(c => `<li data-id="${esc(c)}"><b>${esc(nm(c))}</b><span class="track"><i></i></span><em>0</em></li>`).join('')}</ul><div class="ballot" id="ballot"></div></div>`, 'center');
      const pace = U.clamp(26 / Math.max(1, rec.ballots.length), 0.9, 2.2), max = Math.max(1, rec.max || 1, ...Object.keys(rec.counts).map(k => rec.counts[k]));
      for (const b of rec.ballots) {
        tally[b.target] = (tally[b.target] || 0) + 1;
        $('#ballot').innerHTML = `<p class="who">${esc(nm(b.voter))} votes for</p><p class="name">${esc(nm(b.target))}</p>`; AU.sfx('vote');
        const li = document.querySelector('#tally li[data-id="' + b.target + '"]'); if (li) { li.querySelector('i').style.width = tally[b.target] / max * 100 + '%'; li.querySelector('em').textContent = tally[b.target]; }
        await wait(pace);
      }
      $('#ballot').innerHTML = rec.banished ? `<p class="who">The most votes</p><p class="name">${esc(nm(rec.banished))}</p>` : `<p class="who">A tie between</p><p class="name">${esc(U.list(rec.tie.map(nm)))}</p>`;
      await wait(2.4);
    },
    async banishment(S2, info) {
      if (info.byLots) await say(L.host.lots());
      scene(`<div class="banish">${cameo(info.id, { fresh: true })}<h1 id="verdict">&nbsp;</h1></div>`, 'center');
      await say(L.host.banished(S, info)); hush();
      AU.sfx('heartbeat'); await wait(2.2);
      const v = $('#verdict');
      if (info.role) { v.textContent = info.role === 'T' ? 'A Traitor.' : 'Faithful.'; v.className = info.role === 'T' ? 'bad' : 'good'; AU.sfx(info.role === 'T' ? 'success' : 'fail'); }
      else { v.textContent = 'Gone, without a word.'; AU.sfx('door'); }
      mark(info.id, 'out'); await wait(4);
    },
    async nightfall(S2, m) {
      meta('Day ' + S.day + ' · Night'); AU.music('night'); AU.ambience('wind'); BD.mood('night');
      scene(`<div class="titlecard night"><h1>Night</h1>${K.divider()}<p>The castle sleeps. Most of it.</p></div>`, 'center'); BD.mood(null, 0.25);
      await say(L.host.night()); hush();
      const people = E.livingHumans(S);
      const res = await ask(people, 'night', seat => m.humanTraitors.includes(seat)
        ? { traitor: true, proposals: m.proposals.map(p => L.proposal(S, p)), targets: m.targets, canRecruit: m.canRecruit, recruitable: m.recruitable, fellows: E.knowledge(S, seat).fellows.map(nm) }
        : { traitor: false, candidates: S.alive.filter(x => x !== seat) }, { seconds: 70, label: 'Awake:' });
      return m.humanTraitors.map(seat => { const v = res[seat]; return v && v.target ? { voter: seat, kind: v.kind, target: v.target } : null; }).filter(Boolean);
    },
    async recruitOffer(S2, o) { const res = await ask([o.id], 'offer', () => ({ from: o.from }), { seconds: 50, def: false, label: 'A letter is being read by' }); return !!res[o.id]; },
    async night(S2, info) {
      E.traitorsAlive(S).filter(t => E.isHuman(S, t)).forEach(t => {
        const x = info.target ? nm(info.target) : '';
        const text = info.outcome === 'murdered' ? `It is done. ${x} will not come down to breakfast.` : info.outcome === 'shielded' ? `A shield turned the blade. ${x} lives.` : info.outcome === 'recruited' ? (t === info.target ? 'You have joined the Traitors. Look at your role.' : `${x} has joined you.`) : info.outcome === 'refused' ? `${x} refused the offer.` : '';
        if (text) note(pidOf(t), text);
      });
      await say(L.host.done()); await wait(1.5);
    },
    async intermission() { meta('Intermission'); AU.music('title'); await card('Intermission', 'The season resumes when you press Skip, or in three minutes', 2); await say(L.host.intermission()); clock(180); await wait(180); stopClock(); },
    async finaleIntro(S2, info) { meta('Finale'); AU.music('finale'); BD.mood('night'); await card('The Finale', S.alive.length + ' remain', 3.4, true); scene(grid(S.alive, {}), 'gallery'); await say(L.host.finale(S, info)); },
    async fireIntro() { meta('The fire'); AU.music('finale'); AU.ambience('fire'); AU.sfx('flame'); BD.mood('ember'); scene(ring(S.alive), 'table-scene fire'); await say(L.host.fire()); },
    async fireChoices(S2, o) { const mid = $('#ringMid'); if (mid) mid.innerHTML = '<p class="line">End the game, or banish again? Choose on your phones.</p>'; return ask(o.humans, 'fire', () => ({ round: o.round }), { seconds: 60, def: 'banish', label: 'Still deciding:' }); },
    async fireReveal(S2, info) {
      scene(`<div class="votes"><div class="ballot" id="ballot"></div><ul class="tally">${info.choices.map(c => `<li data-id="${esc(c.id)}"><b>${esc(nm(c.id))}</b><em id="fc-${esc(c.id)}">…</em></li>`).join('')}</ul></div>`, 'center');
      for (const c of info.choices) { const el = document.getElementById('fc-' + c.id); if (el) { el.textContent = c.choice === 'end' ? 'End the game' : 'Banish again'; el.className = c.choice === 'end' ? 'good' : 'bad'; } AU.sfx('vote'); await wait(1.8); }
      await wait(1.5); scene(ring(S.alive), 'table-scene fire');
    },
    async ending(S2, r) {
      meta('The end'); AU.music('finale'); hush();
      await card(r.side === 'F' ? 'The Faithful win' : 'The Traitors win', '', 3.6, true);
      scene(`<div class="ending"><p class="eyebrow">${r.side === 'F' ? 'The Faithful share' : 'The Traitors take'} ${U.money(r.fund)}${settings.stakes ? ' · ' + esc(settings.stakes) : ''}</p>${grid(r.winners, { fresh: true, tag: U.money(r.share) + ' each' })}</div>`, 'center');
      await say(L.host.end(S, r)); await wait(5);
    },
    async directorsCut(S2, recap) {
      meta("The Director's Cut"); AU.music('castle'); hush(); BD.mood('night');
      const role = id => recap.traitorHistory.some(h => h.id === id) ? 'T' : 'F';
      const rows = recap.timeline.map(t => `<li><span>Day ${t.day > S.settings.days ? 'F' : t.day}</span>${esc(t.text)}</li>`).join('');
      const acc = S.order.filter(id => recap.accuracy[id].total).map(id => ({ id, a: recap.accuracy[id] })).sort((x, y) => y.a.right / y.a.total - x.a.right / x.a.total).slice(0, 8);
      scene(`<div class="cut"><h1>The Director's Cut</h1><div class="cut-cols"><div><p class="eyebrow">Who they were</p>${`<div class="cast-grid n16">${S.order.map(id => cameo(id, { fresh: true, job: false, tag: role(id) === 'T' ? (recap.traitorHistory.find(h => h.id === id).from === 'start' ? 'Traitor' : 'Recruited') : 'Faithful', cls: role(id) === 'T' ? 'isT' : 'isF' })).join('')}</div>`}</div>
        <div><p class="eyebrow">What really happened</p><ul class="timeline">${rows}</ul><p class="eyebrow">Sharpest noses: votes that landed on a Traitor</p><ul class="rows">${acc.map(x => `<li><b>${esc(nm(x.id))}</b><span class="track"><i style="width:${Math.round(x.a.right / x.a.total * 100)}%"></i></span><em>${x.a.right} of ${x.a.total}</em></li>`).join('')}</ul>
        <button class="btn primary" id="again">Play another season</button></div></div></div>`, 'cut-scene');
      try { localStorage.removeItem('castle-host'); } catch (e) {}
      Object.keys(players).forEach(pid => { delete prompts[pid]; }); sync();
      await new Promise(() => {});
    },
    async eliminated(S2, o) { const res = await ask([o.id], 'out', () => ({ how: o.how, canTakeover: o.canTakeover }), { seconds: 40, def: o.canTakeover ? 'takeover' : 'spectate', label: 'Deciding their fate:' }); return res[o.id] || (o.canTakeover ? 'takeover' : 'spectate'); },
    async takeover(S2, o) {
      const c = who(o.id), pid = c.pid;
      note(pid, `You return to the castle as ${c.name}, ${c.job.toLowerCase()}. ${c.bio} You know only what ${c.short} knows. Check your role.`);
      o.entries.forEach(e => note(pid, e.text));
      await say([`${c.playedBy} returns to the castle, and will now speak for ${c.name}.`]);
    }
  };

  async function begin(resumeState) {
    AU.init(); AU.resume();
    if (resumeState) { S = E.guard(E.restore(resumeState)); }
    else {
      const list = Object.keys(players).map(pid => players[pid]);
      S = E.guard(E.newSeason({ players: list.map(p => ({ pid: p.pid, name: p.name, portrait: p.portrait || undefined })), size: Math.max(settings.size, list.length), minutes: settings.minutes, difficulty: settings.difficulty }));
    }
    window.__S = S; fund(); sync();
    try { await D.run(S, io); } catch (e) { console.error(e); $('#tvCaption').innerHTML = '<span class="who">Something went wrong</span><span class="line">' + esc(e.message) + '. Reload this page to resume from the last scene.</span>'; }
  }

  /* ---------- controls ---------- */
  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const seg = t.closest('[data-set]');
    if (seg) { settings[seg.dataset.set] = +t.dataset.v; lobby(); return; }
    if (t.id === 'begin') { settings.stakes = ($('#stakes') || {}).value || ''; begin(); }
    else if (t.id === 'resume' && saved) { players = saved.players; Object.assign(settings, saved.settings); seq = saved.seq || 0; notes = saved.notes || {}; begin(saved.state); }
    else if (t.id === 'setNet') askNet();
    else if (t.id === 'copyLink') { if (navigator.clipboard) navigator.clipboard.writeText(N.joinLink(net)).then(() => { t.textContent = 'Link copied'; }, () => { t.textContent = 'Could not copy'; }); }
    else if (t.id === 'nSave') { net.url = $('#nUrl').value.trim().replace(/\/+$/, ''); net.key = $('#nKey').value.trim(); N.remember(net); connect(); lobby(); }
    else if (t.id === 'nSkip') lobby();
    else if (t.id === 'tvSkip') { if (skipNow) skipNow(); }
    else if (t.id === 'tvPause') { paused = !paused; t.textContent = paused ? 'Resume' : 'Pause'; document.body.classList.toggle('paused', paused); if (paused) AU.suspend(); else AU.resume(); }
    else if (t.id === 'tvVoice') { voice = !voice; t.textContent = voice ? 'Voice on' : 'Voice off'; if (!voice && window.speechSynthesis) speechSynthesis.cancel(); }
    else if (t.id === 'tvSound') { AU.mute(!AU.muted); t.textContent = AU.muted ? 'Sound off' : 'Sound on'; }
    else if (t.id === 'again') { S = null; prompts = {}; answers = {}; notes = {}; got = {}; lobby(); sync(); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'stakes') settings.stakes = e.target.value; });
  document.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'n' || e.key === 'N') { if (skipNow) skipNow(); } if (e.key === ' ') { e.preventDefault(); $('#tvPause').click(); } });

  /* ---------- start ---------- */
  BD.mount(document.querySelector('.tv'));
  $('.tv-brand').innerHTML = K.svg() + '<span>Castle ' + esc(K.house()) + '</span>';
  try { saved = JSON.parse(localStorage.getItem('castle-host') || 'null'); } catch (e) { saved = null; }
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  room = net.room || (saved && saved.room) || U.range(4).map(() => letters[Math.floor(Math.random() * letters.length)]).join('');
  net.room = room; net.secret = net.secret || (saved && saved.room === room && saved.secret) || N.newSecret();
  connect(); lobby();
  setInterval(() => { if (!paused) sync(); }, 2500);
  window.__host = { io, ask, card, state: () => S, players: () => players, skip: () => skipNow && skipNow(), link: () => N.joinLink(net), net: () => link };
})();
