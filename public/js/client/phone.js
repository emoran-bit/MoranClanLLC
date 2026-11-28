/* The Castle: a player's phone. It shows only what the shared screen sends for this seat:
   the sealed role, private notes, ballots, night decisions and the missions this player plays. */
(function () {
  'use strict';
  const C = window.CASTLE, U = C.util, P = C.portraits, N = C.net, AU = C.audio, esc = U.esc;
  const $ = s => document.querySelector(s), app = $('#app');
  const net = N.settings();
  let room = net.room, link = null, pub = null, me = null, pending = null, lastKey = '', running = null, picked = null, extra = {}, lastMe = 0;
  let pid = '', name = '', faceSeed = Math.floor(Math.random() * 1e9), joined = false, status = 'connecting';
  try { const s = JSON.parse(localStorage.getItem('castle-me') || '{}'); pid = s.pid || ''; name = s.name || ''; faceSeed = s.faceSeed || faceSeed; if (s.room && s.room === room) joined = true; } catch (e) {}
  /* ?pid=x&name=y gives a tab its own identity without touching storage. It exists for automated tests. */
  const q = new URLSearchParams(location.search), testId = q.get('pid');
  if (testId) { pid = testId; name = q.get('name') || ''; joined = false; faceSeed = 1 + [...testId].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7); }
  if (!pid) pid = Math.random().toString(36).slice(2, 10);
  const keep = () => { if (testId) return; try { localStorage.setItem('castle-me', JSON.stringify({ pid, name, faceSeed, room: joined ? room : '' })); } catch (e) {} };
  const face = () => P.random(C.rng(faceSeed));
  const cast = id => (pub && pub.cast || []).find(c => c.id === id) || { id, short: '?', name: '?', portrait: {} };
  const send = m => link && link.send(Object.assign({ room, pid }, m));

  function connect() {
    if (link) link.close();
    link = null; net.room = room;
    N.ensure(net).then(() => { link = N.open(net, pid, onMessage, (st, api) => { if (api) link = api; status = st; if (st === 'online' && joined) send({ t: 'join', name, portrait: face() }); render(true); }); });
  }
  function onMessage(m) {
    if (!m || m.room !== room) return;
    if (m.t === 'pub') { pub = m; if (joined && !m.players.some(p => p.pid === pid) && !m.started) send({ t: 'join', name, portrait: face() }); render(); }
    if (m.t === 'me' && m.to === pid) { me = m; lastMe = Date.now(); if (pending && (m.got === pending.key || !m.prompt || m.prompt.key !== pending.key)) pending = null; render(); }
  }
  function answer(key, value) { pending = { key, value }; send({ t: 'input', key, value }); render(true); }
  setInterval(() => { if (!joined || !link) return; if (pending) send({ t: 'input', key: pending.key, value: pending.value }); else if (Date.now() - lastMe > 13000) send({ t: 'hello' }); }, 1800);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && joined) send({ t: 'hello' }); });

  /* ---------- pieces ---------- */
  const cameo = (spec, cls) => `<span class="pcam ${cls || ''}">${P.svg(spec || {})}</span>`;
  const people = (ids, sel) => `<div class="choices">${ids.map(id => { const c = cast(id); return `<button class="choice ${sel === id ? 'on' : ''}" data-pick="${esc(id)}">${cameo(c.portrait)}<span><b>${esc(c.short)}</b><small>${esc(c.playedBy ? 'played by ' + c.playedBy : c.job || '')}</small></span></button>`; }).join('')}</div>`;
  const page = (title, body, foot) => `<section class="sheet"><h1>${title}</h1>${body}</section>${foot ? `<footer class="act">${foot}</footer>` : ''}`;
  const roleWord = r => r === 'T' ? 'a Traitor' : 'Faithful';

  const screens = {
    join() {
      if (!room || !(net.secret || net.local || (net.url && net.key))) return page('Castle ' + esc(C.crest.house()), '<div class="pcrest">' + C.crest.svg({ scroll: true }) + '</div><p class="lead">Point your camera at the code on the big screen to take your seat.</p><p class="dim">This page needs the link inside that code.</p>');
      return page('Castle ' + esc(C.crest.house()), `<div class="pcrest">${C.crest.svg({ scroll: true })}</div><p class="lead">Take a seat at the table.</p><p class="dim">Room ${esc(room)}</p>
        <label class="fld">Your name<input id="jName" value="${esc(name)}" maxlength="16" autocomplete="off" placeholder="First name"></label>
        <div class="facepick">${cameo(face(), 'big')}<button class="btn small" id="jFace">Another face</button></div>
        <p class="err" id="jErr">${status === 'error' ? 'Cannot reach the game yet. Check your connection.' : ''}</p>`,
        '<button class="btn primary" id="jGo">Take your seat</button>');
    },
    wait() { return page('You are in', `<div class="pcrest">${C.crest.svg()}</div><div class="center">${cameo(face(), 'big')}<p class="lead">${esc(name)}</p><p>Watch the big screen. The season begins when everyone has arrived.</p><p class="dim">${status === 'online' ? 'Connected' : 'Connecting…'} to room ${esc(room)}</p></div>`, '<button class="btn quiet" id="jLeave">Change my name</button>'); },
    sent() { return page('Sent', '<div class="center"><p class="lead">Eyes on the big screen.</p><p class="dim">Keep your phone to yourself.</p></div>'); },
    idle() {
      if (me.watching || !me.seat) return page('Watching', '<div class="center"><p class="lead">You are watching this season from the gallery.</p></div>');
      const c = cast(me.seat), notes = (me.notes || []).slice().reverse();
      return page(esc(c.short), `<div class="center">${cameo(c.portrait, 'big')}<p class="dim">${esc(pub.phase || '')}</p>
        ${me.alive ? '' : '<p class="lead">You are out of the game. Stay and watch, and keep your secrets.</p>'}
        ${me.bio ? `<p class="dim">${esc(me.bio)}</p>` : ''}
        <button class="btn hold" id="hold">Hold to see your role</button><p class="secret" id="secret" hidden>You are <b>${roleWord(me.role)}</b>.${me.role === 'T' && me.fellows.length ? ' With you: ' + esc(U.list(me.fellows)) + '.' : ''}${me.shield ? ' You carry the shield tonight.' : ''}</p></div>
        ${notes.length ? `<h2>Private notes</h2><ul class="notes">${notes.map(n => `<li>${esc(n.text)}</li>`).join('')}</ul>` : ''}`);
    },
    role(p) {
      if (!extra.open) return page('A sealed letter', `<div class="center"><div class="letter sealed"><span class="wax"></span></div><p>Make sure nobody can see your screen.</p></div>`, '<button class="btn primary" id="open">Break the seal</button>');
      return page('Your fate', `<div class="letter"><p>By order of the Castellan, you are</p><p class="fate ${me.role === 'T' ? 'bad' : 'good'}">${me.role === 'T' ? 'A Traitor' : 'Faithful'}</p>${me.role === 'T' ? `<p>${me.fellows.length ? 'Your fellow Traitors: <b>' + esc(U.list(me.fellows)) + '</b>.' : 'You stand alone.'} Murder by night. Smile by day.</p>` : '<p>Find the Traitors and banish them before they finish you.</p>'}</div>`, `<button class="btn primary" data-answer="seen">I have read it</button>`);
    },
    mission(p) {
      const def = C.missions.get(p.id);
      if (!def) return page(esc(p.title || 'The mission'), '<p class="lead">This mission is not ready on your phone yet. Your result will be decided by the house.</p>', `<button class="btn primary" data-answer-json='{"score":null}'>Continue</button>`);
      return page(esc(def.title), `<p class="lead">${esc(def.tagline || '')}</p><ul class="how">${(def.howTo || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul><p class="dim">You have ${Math.round(p.seconds / 60 * 10) / 10} minutes. Everything you earn goes into the shared fund.</p>`, '<button class="btn primary" id="play">Begin</button>');
    },
    rt(p) { return page('The Round Table', `<p class="lead">Speak up in the room. You may also point the finger once: everyone will see it.</p>${people(p.candidates, picked)}`, `<button class="btn primary" id="confirm" ${picked ? '' : 'disabled'}>${picked ? 'Accuse ' + esc(cast(picked).short) : 'Choose someone, or say nothing'}</button>`); },
    ballot(p) { return page(p.revote ? 'Vote again' : 'Your vote', `<p class="lead">Who should be banished? Nobody sees this until the votes are read.</p>${people(p.candidates, picked)}`, `<button class="btn primary" id="confirm" ${picked ? '' : 'disabled'}>${picked ? 'Seal my vote for ' + esc(cast(picked).short) : 'Choose a name'}</button>`); },
    night(p) {
      if (!p.traitor) return page('Before you sleep', `<p class="lead">Whom do you trust most tonight? This stays with you.</p>${people(p.candidates, picked)}`, `<button class="btn primary" id="confirm" ${picked ? '' : 'disabled'}>Goodnight</button>`);
      const mode = extra.mode === 'recruit' && p.canRecruit ? 'recruit' : 'murder', list = mode === 'recruit' ? p.recruitable : p.targets;
      return page('The turret', `<p class="lead">${p.fellows.length ? 'With you: ' + esc(U.list(p.fellows)) + '.' : 'You are the last Traitor.'}</p>${p.proposals.length ? `<ul class="notes">${p.proposals.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        ${p.canRecruit ? `<div class="seg"><button class="${mode === 'murder' ? 'on' : ''}" data-mode="murder">Murder</button><button class="${mode === 'recruit' ? 'on' : ''}" data-mode="recruit">Recruit</button></div>` : ''}
        <p>${mode === 'recruit' ? 'Offer a place among you to:' : 'Who dies tonight?'}</p>${people(list, picked)}`, `<button class="btn primary" id="confirm" ${picked ? '' : 'disabled'}>${picked ? (mode === 'recruit' ? 'Recruit ' : 'Murder ') + esc(cast(picked).short) : 'Choose a name'}</button>`);
    },
    offer(p) { return page('A sealed offer', `<div class="letter"><p>${p.from === 'host' ? 'The Castellan has an offer for you.' : 'The Traitors have chosen you.'}</p><p class="fate bad">Join the Traitors</p><p>Accept, and you become one of them tonight. Refuse, and nobody will ever know you were asked.</p></div>`, '<button class="btn primary" data-answer-json="true">Accept</button><button class="btn" data-answer-json="false">Refuse</button>'); },
    fire(p) { return page('The fire', '<p class="lead">End the game now, or banish again?</p><p>It ends only if every one of you chooses to end it. If a Traitor is still among you then, the Traitors take everything.</p>', '<button class="btn primary" data-answer="end">End the game</button><button class="btn" data-answer="banish">Banish again</button>'); },
    out(p) { return page(p.how === 'murdered' ? 'You have been murdered' : 'You have been banished', `<p class="lead">${p.how === 'murdered' ? 'The Traitors came for you in the night.' : 'The table has spoken.'}</p>${p.canTakeover ? '<p>You may return to the castle as one of the other guests, chosen by lot. You will know only what they know.</p>' : '<p>You know too much to return. Watch the rest from the gallery, and keep your secrets.</p>'}`, p.canTakeover ? '<button class="btn primary" data-answer="takeover">Return as another guest</button><button class="btn" data-answer="spectate">Watch from the gallery</button>' : '<button class="btn primary" data-answer="spectate">Watch from the gallery</button>'); }
  };

  function render(force) {
    if (running) return;
    let view, key;
    if (!joined) { view = 'join'; key = 'join' + status + faceSeed; }
    else if (!pub || !pub.started || !me) { view = 'wait'; key = 'wait' + status; }
    else if (pending) { view = 'sent'; key = 'sent' + pending.key; }
    else if (me.prompt) { const p = me.prompt; view = p.kind; key = p.key + '|' + (picked || '') + '|' + JSON.stringify(extra) + '|' + me.role; }
    else { view = 'idle'; key = 'idle' + JSON.stringify([me.seat, me.role, me.alive, me.shield, me.notes, pub.phase, me.watching]); }
    if (me && me.prompt && me.prompt.key !== lastPrompt) { lastPrompt = me.prompt.key; picked = null; extra = {}; if (navigator.vibrate) try { navigator.vibrate(60); } catch (e) {} key += 'new'; }
    if (!force && key === lastKey) return;
    lastKey = key;
    app.innerHTML = (screens[view] || screens.idle)(me && me.prompt);
  }
  let lastPrompt = '';

  function play(p) {
    const def = C.missions.get(p.id); if (!def) return;
    AU.init(); AU.resume();
    app.innerHTML = '<div class="mission-root" id="mroot"></div>';
    const seat = me.seat, c = cast(seat);
    const ctx = {
      root: $('#mroot'), rng: C.rng(p.seed), difficulty: p.difficulty, seconds: p.seconds, maxFund: p.max, stage: false,
      team: [{ id: seat, name: c.short, initials: c.short.slice(0, 2), skill: 0.6, nerve: 0.6, isHuman: true }], human: seat,
      audio: AU, reducedMotion: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), timeScale: 1, paused: () => false,
      finish(res) {
        const mine = (res.contributions || []).find(x => x.id === seat);
        try { if (running && running.destroy) running.destroy(); } catch (e) {}
        running = null;
        answer(p.key, { score: res.score, success: !!res.success, shield: res.shield === seat, note: mine && mine.note || res.summary || '', at: Date.now() });
      }
    };
    try { running = def.start(ctx) || {}; } catch (e) { console.error(e); running = null; answer(p.key, { score: null }); }
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const p = me && me.prompt;
    if (t.id === 'jFace') { const el = $('#jName'); if (el) name = el.value.trim().slice(0, 16); faceSeed = Math.floor(Math.random() * 1e9); render(true); }
    else if (t.id === 'jGo') {
      const n = $('#jName').value.trim();
      if (!n) { $('#jErr').textContent = 'Enter your name.'; return; }
      name = n.slice(0, 16); joined = true; keep(); N.remember(net); AU.init();
      if (!link) connect(); else send({ t: 'join', name, portrait: face() });
      render(true);
    }
    else if (t.id === 'jLeave') { send({ t: 'leave' }); joined = false; keep(); render(true); }
    else if (t.id === 'open') { extra.open = true; AU.init(); AU.sfx('seal'); render(true); }
    else if (t.id === 'play' && p) play(p);
    else if (t.dataset.pick) { picked = t.dataset.pick; render(true); }
    else if (t.dataset.mode) { extra.mode = t.dataset.mode; picked = null; render(true); }
    else if (t.id === 'confirm' && p && picked) { const v = p.kind === 'night' ? (p.traitor ? { kind: extra.mode === 'recruit' && p.canRecruit ? 'recruit' : 'murder', target: picked } : { trust: picked }) : picked; answer(p.key, v); }
    else if (t.dataset.answer && p) answer(p.key, t.dataset.answer);
    else if (t.dataset.answerJson && p) answer(p.key, JSON.parse(t.dataset.answerJson));
  });
  const hold = on => { const s = $('#secret'); if (s) s.hidden = !on; };
  document.addEventListener('pointerdown', e => { if (e.target.closest('#hold')) hold(true); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => document.addEventListener(ev, () => hold(false)));
  document.addEventListener('input', e => { if (e.target.id === 'jRoom') e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, ''); });

  if (room) connect();
  render(true);
  window.__phone = { state: () => ({ pub, me, pending, joined, status }), answer, running: () => running };
})();
