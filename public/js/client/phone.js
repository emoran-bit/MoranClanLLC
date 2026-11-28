/* House of Traitors: a player's phone. A confidential controller.
   Every player sees the same outer design whatever their role: the same frame, colours, brightness, type, motion and timing.
   What differs between two players is only ever words on the same paper. Nothing here plays a sound, and the phone buzzes
   only when every phone buzzes. The eye at the top hides the screen at once; it also falls by itself when the page loses focus. */
(function () {
  'use strict';
  const C = window.CASTLE, U = C.util, P = C.portraits, N = C.net, AU = C.audio, K = C.crest, esc = U.esc;
  const $ = s => document.querySelector(s), app = $('#app');
  const net = N.settings();
  let room = net.room, link = null, pub = null, me = null, pending = null, keep = null, keepN = 0, lastKey = '', running = null, picked = null, extra = {}, lastMe = 0, lastPrompt = '';
  let pid = '', name = '', faces = [Math.floor(Math.random() * 1e9)], faceAt = 0, tint = '', joined = false, status = 'connecting';
  let lastView = '', place = 'chamber', thread = null, draft = '', tapMode = false, revealed = false, marks = { a: [], b: [] }, stageEnds = 0, outbox = [], seen = {};
  try { const s = JSON.parse(localStorage.getItem('castle-me') || '{}'); pid = s.pid || ''; name = s.name || ''; if (s.faceSeed) faces = [s.faceSeed]; tint = s.tint || ''; tapMode = !!s.tapMode; if (s.room && s.room === room) joined = true; } catch (e) {}
  /* ?pid=x&name=y gives a tab its own identity without touching storage. It exists for automated tests. */
  const q = new URLSearchParams(location.search), testId = q.get('pid');
  if (testId) { pid = testId; name = q.get('name') || ''; joined = false; faces = [1 + [...testId].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7)]; tint = ''; try { const t = JSON.parse(sessionStorage.getItem('castle-test') || '{}'); if (t.pid === pid && t.room === room) { joined = true; name = t.name; } } catch (e) {} }
  if (!pid) pid = Math.random().toString(36).slice(2, 10);
  const keepMe = () => { if (testId) { try { sessionStorage.setItem('castle-test', JSON.stringify(joined ? { pid, name, room } : {})); } catch (e) {} return; } try { localStorage.setItem('castle-me', JSON.stringify({ pid, name, faceSeed: faces[faceAt], tint, tapMode, room: joined ? room : '' })); } catch (e) {} };
  const face = () => Object.assign(P.random(C.rng(faces[faceAt])), tint ? { tint } : {});
  const cast = id => (pub && pub.cast || []).find(c => c.id === id) || { id, short: id === 'host' ? 'The Castellan' : '?', name: '?', portrait: {} };
  const isPerson = id => !!(pub && pub.players || []).some(p => p.seat === id);
  const send = m => link && link.send(Object.assign({ room, pid }, m));
  const started = () => !!(pub && pub.started && me);
  const seated = () => started() && !!me.seat && !me.watching;

  function connect() {
    if (link) link.close();
    link = null; net.room = room;
    N.ensure(net).then(() => { link = N.open(net, pid, onMessage, (st, api) => { if (api) link = api; status = st; if (st === 'online' && joined) send({ t: 'join', name, portrait: face() }); render(true); }); });
  }
  function onMessage(m) {
    if (!m || m.room !== room) return;
    if (m.t === 'pub') { pub = m; if (joined && !m.players.some(p => p.pid === pid) && !m.started) send({ t: 'join', name, portrait: face() }); render(); }
    if (m.t === 'me' && m.to === pid) {
      me = m; lastMe = Date.now();
      if (pending && (m.got === pending.key || !m.prompt || m.prompt.key !== pending.key)) pending = null;
      if (keep && (!m.prompt || m.prompt.key !== keep.key || (m.ack && m.ack.key === keep.key && m.ack.n >= keep.n))) keep = null;
      const th = m.threads || {};
      outbox = outbox.filter(o => Date.now() - o.at < 15000 && !(th[o.to] || []).some(x => x.f === m.seat && x.n > o.after));
      render();
    }
  }
  function answer(key, value) { pending = { key, value }; send({ t: 'input', key, value }); render(true); }
  /* An answer that may be changed until its stage ends. It is repeated until the screen acknowledges it; nothing shows that it was sent. */
  function answerKeep(key, value) { keep = { key, value, n: ++keepN }; send({ t: 'input', key, value, n: keep.n }); }
  function post(to, text, intent) {
    const id = Math.random().toString(36).slice(2, 10), th = (me && me.threads && me.threads[to]) || [];
    const shown = text || (intent ? phrase(intent) : '');
    if (!shown) return;
    const m = { t: 'post', id, to, text: text || (intent && (to === 'room' || isPerson(to)) ? shown : ''), intent: to === 'room' ? null : intent || null };
    outbox.push({ id, to, text: shown, at: Date.now(), after: th.length ? th[th.length - 1].n : -1, m });
    send(m);
  }
  setInterval(() => {
    if (!joined || !link) return;
    if (pending) send({ t: 'input', key: pending.key, value: pending.value });
    else if (keep) send({ t: 'input', key: keep.key, value: keep.value, n: keep.n });
    else if (Date.now() - lastMe > 13000) send({ t: 'hello' });
    outbox.forEach(o => { if (Date.now() - o.at > 2500 && !o.again) { o.again = true; send(o.m); } });
  }, 1800);

  /* ---------- pieces ---------- */
  const ICON = {
    eye: '<svg viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 4l16 16"/></svg>',
    door: '<svg viewBox="0 0 24 24"><path d="M6 21V6a6 6 0 0 1 12 0v15M4 21h16M14.5 13.5h.01"/></svg>',
    quill: '<svg viewBox="0 0 24 24"><path d="M4 20l3-1 11-11a2.8 2.8 0 0 0-4-4L3 15l1 5zM13 6l4 4M4 20h10"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h11M9 8h6"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg>'
  };
  const cameo = (spec, cls) => `<span class="pcam ${cls || ''}">${P.svg(spec || {})}</span>`;
  const others = () => (pub && pub.alive || []).filter(id => !me || id !== me.seat);
  const INTENTS = [['ask_suspect', 'Who do you suspect?'], ['ask_about', 'What of …?', 1], ['accuse', 'I suspect …', 1], ['vouch', 'I trust …', 1], ['ally', 'Stand with me?'], ['ask_vote', 'Your vote?'], ['pact', 'Vote with me on …', 1]];
  function phrase(i) {
    const X = i.x ? cast(i.x).short : 'someone';
    return ({ ask_suspect: 'Who do you suspect?', ask_about: `What do you make of ${X}?`, accuse: `I think ${X} is a Traitor.`, vouch: `I trust ${X}. I think you should too.`, ally: 'Shall we look out for each other?', ask_vote: 'How will you vote at the Round Table?', pact: `Vote with me against ${X}?` })[i.kind] || '';
  }
  const tiles = (ids, opts) => {
    opts = opts || {};
    return `<div class="choices ${ids.length <= 4 ? 'few' : ''} ${opts.sel ? 'has' : ''}">${ids.map(id => { const c = cast(id), mk = opts.marks ? (opts.marks.a.includes(id) ? '●' : opts.marks.b.includes(id) ? '◆' : '') : ''; return `<button class="choice ${opts.sel === id || mk ? 'on' : ''}" ${opts.marks ? 'data-mark="' + esc(id) + '"' : 'data-pick="' + esc(id) + '"'}>${cameo(c.portrait)}<span><b>${esc(c.short)}</b><small>${esc(c.playedBy ? 'played by ' + c.playedBy : c.job || '')}</small></span>${opts.marks ? `<i class="mark">${mk}</i>` : ''}</button>`; }).join('')}</div>`;
  };
  const pips = (n, of) => `<ol class="pips" aria-label="Stage ${n} of ${of}">${U.range(of).map(i => `<li class="${i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''}"></li>`).join('')}</ol>`;
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const unread = id => { const t = me && me.threads && me.threads[id]; if (!t || !t.length) return false; const last = t[t.length - 1]; return last.f !== me.seat && last.n > (seen[id] == null ? -1 : seen[id]); };
  const anyUnread = () => !!(me && me.threads) && Object.keys(me.threads).some(unread);
  function dock() {
    const b = (id, label, icon, dot) => `<button data-go="${id}" class="${place === id ? 'on' : ''}">${icon}<span>${label}</span>${dot ? '<i class="dot"></i>' : ''}</button>`;
    return `<nav class="pdock" aria-label="Rooms">${b('chamber', 'Chamber', ICON.door, place !== 'chamber' && me && me.prompt)}${b('letters', 'Letters', ICON.quill, place !== 'letters' && anyUnread())}${b('journal', 'Journal', ICON.book)}</nav>`;
  }
  function shell(body, foot, opts) {
    opts = opts || {};
    const phase = started() ? (pub.phase || '') : room ? 'Table ' + room : '';
    return `<header class="ptop"><span class="ptop-net ${status === 'online' ? 'online' : ''}" aria-label="${status === 'online' ? 'Connected' : 'Connecting'}"></span>${K.svg()}<button class="icon-btn" id="curtainOn" aria-label="Hide my screen">${ICON.eye}</button></header>
      <main class="pframe"><p class="phase">${esc(phase)}</p>${opts.top || ''}<section class="sheet ${opts.cls || ''}">${body}</section></main>
      <footer class="pfoot"><div class="act">${foot || ''}</div>${seated() ? dock() : ''}</footer>`;
  }
  /* The sealed letter that tells a player what they are. Identical for everyone: same paper, same ink, same length. */
  function roleLetter() {
    const t = me.role === 'T';
    return `<div class="letter"><p class="eyebrow">By order of the Castellan</p><p class="c">You are</p><p class="fate">${t ? 'A Traitor' : 'Faithful'}</p>
      <p class="c">${t ? 'Murder by night and smile by day. Do not be found.' : 'Find the Traitors and banish them before they finish you.'}</p>
      <p class="c">${t ? (me.fellows.length ? 'With you: ' + esc(U.list(me.fellows)) + '.' : 'You stand alone. Tell no one.') : 'Trust carefully. Some at this table are lying.'}${me.shield ? ' You carry the shield tonight.' : ''}</p></div>`;
  }
  const sealedCard = body => `<div class="reveal ${revealed && extra.open ? 'open' : ''}" id="reveal"><div class="reveal-cover"><div class="desk"><span>For your eyes only</span></div></div><div class="reveal-body">${body}</div></div>`;
  const holdBar = label => `<button class="btn hold" id="hold">${tapMode ? (extra.open ? 'Tap to hide' : 'Tap to read') : label}</button>`;
  const comfort = () => `<button class="comfort" id="comfort">${tapMode ? 'Hold to read instead' : 'Cannot press and hold? Tap instead'}</button>`;

  const screens = {
    join() {
      if (!room || !(net.secret || net.local || (net.url && net.key))) return shell(`<div class="join-hero">${K.lockup()}</div><p class="lead">Point your camera at the invitation on the big screen to take your seat.</p><p class="dim">This page opens from the code on that invitation.</p>`, '', { cls: 'mid' });
      return shell(`<div class="join-hero">${K.lockup()}<p class="lead">You are invited to take a seat.</p></div>
        <div class="panel"><label class="fld">Your name<input id="jName" value="${esc(name)}" maxlength="16" autocomplete="off" autocapitalize="words" placeholder="First name"></label>
          <div class="facepick"><button class="arrow" id="jPrev" aria-label="Previous portrait">${ICON.left}</button>${cameo(face(), 'big')}<button class="arrow" id="jFace" aria-label="Next portrait">${ICON.right}</button></div>
          <div class="swatches" role="group" aria-label="Portrait colour">${Object.keys(P.TINTS).map(k => `<button class="swatch ${face().tint === k ? 'on' : ''}" data-tint="${k}" style="background:${P.TINTS[k][0]}" aria-label="${k}"></button>`).join('')}</div>
          <p class="err" id="jErr">${status === 'error' ? 'Cannot reach the game yet. Check your connection.' : ''}</p></div>`,
        '<button class="btn primary" id="jGo">Take your seat</button>');
    },
    wait() {
      const names = (pub && pub.players || []).filter(p => p.pid !== pid).map(p => p.name);
      return shell(`<h1>Your seat is kept</h1><div class="me">${cameo(face(), 'big')}<p class="me-name">${esc(name)}</p><p class="me-job">${status === 'online' ? 'Table ' + esc(room) : 'Connecting'}</p></div>
        ${names.length ? `<div class="arrived">${names.map(n => `<span>${esc(n)}</span>`).join('')}</div>` : ''}
        <div class="panel"><p class="eyebrow">Before the season begins</p><ul class="rules"><li>Keep this screen to yourself, all evening.</li><li>Turn off keyboard clicks and message previews.</li><li>Everybody writes letters, all night. Writing gives nothing away.</li><li>The eye at the top hides your screen at once.</li></ul></div>`,
        '<button class="btn quiet" id="jLeave">Change my name</button>');
    },
    sent() { return shell(`<div class="stamp">${K.wax()}</div><h1>Sealed</h1><p class="lead">Eyes on the big screen.</p>`, '', { cls: 'mid' }); },
    idle() {
      if (me.watching || !me.seat) return shell('<h1>The gallery</h1><p class="lead">You are watching the rest of this season. Keep what you know to yourself.</p>', '', { cls: 'mid' });
      const c = cast(me.seat);
      return shell(`<div class="me">${cameo(c.portrait, 'big')}<p class="me-name">${esc(c.short)}</p><p class="me-job">${esc(c.playedBy ? 'played by ' + c.playedBy : 'Prize fund ' + U.money(pub.fund || 0))}</p></div>
        ${me.alive ? '' : '<p class="lead">You have left the game. Stay, watch, and keep your secrets.</p>'}
        ${sealedCard(roleLetter())}${holdBar('Hold to read your sealed letter')}${comfort()}`, '');
    },
    role() {
      return shell(`<h1>A sealed letter</h1>${sealedCard(roleLetter())}<p class="lead">${tapMode ? 'Tap below to read. Tap again to hide it.' : 'Hold the bar below to read. Let go and it is hidden again.'}</p>${comfort()}`,
        `${holdBar('Hold to read')}<button class="btn primary" data-answer="seen" ${extra.read ? '' : 'disabled'}>I have read it</button>`);
    },
    mission(p) {
      const def = C.missions.get(p.id);
      if (!def) return shell(`<h1>${esc(p.title || 'The mission')}</h1><p class="lead">This mission is played out of sight. Your result will be decided by the house.</p>`, `<button class="btn primary" data-answer-json='{"score":null}'>Continue</button>`);
      return shell(`<h1>${esc(def.title)}</h1><div class="panel"><p>${esc(def.tagline || '')}</p><ul class="how">${(def.howTo || []).map(h => `<li>${esc(h)}</li>`).join('')}</ul><p class="eyebrow">${Math.round(p.seconds / 60 * 10) / 10} minutes · everything you earn joins the fund</p></div>`, '<button class="btn primary" id="play">Begin</button>');
    },
    rt(p) { return shell(`<h1>The Round Table</h1><p class="lead">Speak aloud in the room. You may also point the finger once, and everyone will see it.</p><div class="panel">${tiles(p.candidates, { sel: picked })}</div>`, `<button class="btn primary" id="confirm" ${picked ? '' : 'disabled'}>${picked ? 'Point at ' + esc(cast(picked).short) : 'Choose a name, or say nothing'}</button>`); },
    ballot(p) { return shell(`<h1>${p.revote ? 'Vote again' : 'Your ballot'}</h1><div class="panel"><p class="eyebrow">Write one name. Nobody sees it until it is read aloud</p>${tiles(p.candidates, { sel: picked })}</div>`, `<button class="btn primary" id="confirm" ${picked ? '' : 'disabled'}>${picked ? 'Fold and seal: ' + esc(cast(picked).short) : 'Choose a name'}</button>`); },
    fire() { return shell('<h1>The fire</h1><div class="panel"><p>End the game now, or banish again?</p><p>It ends only if every one of you chooses to end it. If a Traitor is still among you then, the Traitors take everything.</p></div>', '<button class="btn primary" data-answer="end">End the game</button><button class="btn" data-answer="banish">Banish again</button>'); },
    out(p) { return shell(`<h1>${p.how === 'murdered' ? 'Murdered' : 'Banished'}</h1><div class="panel"><p>${p.how === 'murdered' ? 'The Traitors came for you in the night.' : 'The table has spoken.'}</p><p>${p.canTakeover ? 'You may return to the castle as one of the house guests, chosen by lot. You will know only what they know.' : 'You know too much to return. Watch the rest from the gallery, and keep your secrets.'}</p></div>`, p.canTakeover ? '<button class="btn primary" data-answer="takeover">Return as a house guest</button><button class="btn" data-answer="spectate">Watch from the gallery</button>' : '<button class="btn primary" data-answer="spectate">Watch from the gallery</button>'); },

    /* The Midnight ritual: four stages, the same four screens for every player. */
    night(p) {
      const top = pips(p.stage, p.stages) + `<p class="stageline">${['I', 'II', 'III', 'IV'][p.stage - 1]} of IV · ${esc(p.title)} <b id="left">${mmss((stageEnds - Date.now()) / 1000)}</b></p>`;
      const legend = `<p class="legend"><span><i>●</i>${esc(p.labels ? p.labels[0] : '')}</span><span><i>◆</i>${esc(p.labels ? p.labels[1] : '')}</span></p>`;
      const names = () => `<div class="panel"><p class="eyebrow">Tap a name to mark it. Tap again to change the mark</p>${legend}${tiles(p.candidates, { marks })}</div>`;
      if (p.stage === 1) return shell(`<h1>Names</h1><p class="lead">Who is on your mind tonight? Mark up to three of each.</p>${names()}`, '', { top });
      if (p.stage === 2) {
        if (!extra.opened) return shell(`<h1>The letter</h1><div class="desk"><span>Tonight’s post</span></div><p class="lead">A sealed letter has been left at your door.</p>`, '<button class="btn primary" id="openLetter">Break the seal</button>', { top });
        return shell(`<h1>The letter</h1><div class="letter fixed">${(p.pages || []).map(g => `<p class="from">${esc(g.from)}</p><p>${esc(g.text)}</p>`).join('')}</div>`, '', { top });
      }
      if (p.stage === 3) {
        if (extra.names) return shell(`<h1>Your names</h1>${names()}`, '<button class="btn" id="namesDone">Back to the letter</button>', { top });
        return shell(`<h1>The reply</h1>${threadView(p.thread || 'room', 10)}`, composer(p.thread || 'room') + '<button class="btn" id="namesOpen">Change my names</button>', { top });
      }
      if (extra.sealed) return shell(`<div class="stamp">${K.wax()}</div><h1>Sealed</h1><p class="lead">Stay in your chamber until the bell. Write a line for the Sealed Room if you wish.</p>`, composer('room'), { top, cls: 'mid' });
      return shell(`<h1>The seal</h1><div class="panel"><p>${esc(p.text)}</p><div class="rows2"><button class="row ${extra.yn === 'yes' ? 'on' : ''}" data-yn="yes">Yes</button><button class="row ${extra.yn === 'no' ? 'on' : ''}" data-yn="no">No</button></div></div>`,
        `<button class="btn primary" id="setSeal" ${extra.yn ? '' : 'disabled'}>Set my seal</button>`, { top });
    },
    nightend(p) { return shell(`<div class="stamp">${K.wax()}</div><h1>The night is sealed</h1><div class="letter"><p class="c">${esc(p.text || 'Sleep, if you can.')}</p></div>`, '', { cls: 'mid' }); }
  };

  /* ---------- correspondence ---------- */
  function threadView(id, max) {
    const th = ((me && me.threads && me.threads[id]) || []).slice(-(max || 40)), waitg = outbox.filter(o => o.to === id);
    if (th.length) seen[id] = th[th.length - 1].n;
    /* One sheet of paper, the same size on every phone however much has been written on it. */
    if (!th.length && !waitg.length) return `<div class="thread" id="thread"><p class="thread-empty">${id === 'room' ? 'The Sealed Room. What is written here stays within these walls.' : 'Nothing has passed between you yet.'}</p></div>`;
    return `<div class="thread" id="thread">${th.map(x => `<p class="msg ${x.f === me.seat ? 'mine' : 'them'}"><small>${esc(x.f === me.seat ? 'You' : cast(x.f).short)}</small>${esc(x.t)}</p>`).join('')}${waitg.map(o => `<p class="msg mine wait"><small>You</small>${esc(o.text)}</p>`).join('')}</div>`;
  }
  function composer(id) {
    const chips = `<div class="chips">${INTENTS.map(i => `<button class="chip ${extra.chip === i[0] ? 'on' : ''}" data-chip="${i[0]}" data-needs="${i[2] ? 1 : 0}">${esc(i[1])}</button>`).join('')}</div>`;
    const pickName = extra.chip && extra.needName ? `<div class="panel"><p class="eyebrow">About whom?</p>${tiles(others().filter(x => x !== id), {})}</div>` : '';
    return `${pickName}${chips}<div class="composer" data-to="${esc(id)}"><textarea id="draft" rows="1" maxlength="240" placeholder="${id === 'room' ? 'Write a line' : 'Write in your own words'}">${esc(draft)}</textarea><button class="send" id="send" aria-label="Send">${ICON.send}</button></div>`;
  }
  function letters() {
    if (thread) {
      const title = thread === 'room' ? 'The Sealed Room' : cast(thread).short;
      return shell(`<button class="back" id="back">${ICON.left}All letters</button><h1>${esc(title)}</h1>${threadView(thread)}`, composer(thread));
    }
    const th = (me && me.threads) || {}, last = id => { const t = th[id]; return t && t.length ? t[t.length - 1] : null; };
    const ids = others().sort((x, y) => ((last(y) || { n: -1 }).n) - ((last(x) || { n: -1 }).n));
    const row = (id, title, icon) => { const l = last(id); return `<button class="thr" data-thread="${esc(id)}">${icon}<span><b>${esc(title)}</b><small>${esc(l ? (l.f === me.seat ? 'You: ' : '') + l.t : id === 'room' ? 'A private room. Write here at any hour.' : 'Write to ' + title)}</small></span>${unread(id) ? '<i></i>' : '<span></span>'}</button>`; };
    return shell(`<h1>Letters</h1><div class="threads">${row('room', 'The Sealed Room', K.wax())}${ids.map(id => row(id, cast(id).short, cameo(cast(id).portrait))).join('')}</div>`, '');
  }
  function journal() {
    const notes = (me.notes || []).slice().reverse();
    return shell(`<h1>Journal</h1><div class="panel"><p class="eyebrow">Prize fund ${U.money(pub.fund || 0)}${pub.stakes ? ' · ' + esc(pub.stakes) : ''}</p>${notes.length ? `<ul class="notes">${notes.map(n => `<li><small>${n.day ? 'Day ' + n.day : 'Arrival'}</small>${esc(n.text)}</li>`).join('')}</ul>` : '<p>Nothing is written here yet. What you are told in private will be kept on these pages.</p>'}</div>`, '');
  }

  function render(force) {
    if (running) return;
    let view, key;
    const p = me && me.prompt;
    if (p && p.key !== lastPrompt) {
      /* A new task. Every phone that receives one receives it at the same moment, and buzzes only if every phone does. */
      lastPrompt = p.key; picked = null; extra = {}; place = 'chamber'; thread = null;
      if (p.kind === 'night') { stageEnds = Date.now() + (p.left || p.seconds || 0) * 1000; if (p.now && typeof p.now === 'object') marks = { a: (p.now.a || []).slice(), b: (p.now.b || []).slice() }; else if (p.stage === 1) marks = { a: [], b: [] }; }
      if (p.buzz && navigator.vibrate) try { navigator.vibrate(40); } catch (e) {}
      force = true;
    }
    if (!joined) { view = 'join'; key = 'join' + status + faces[faceAt] + tint; }
    else if (!started()) { view = 'wait'; key = 'wait' + status + JSON.stringify(pub && pub.players); }
    else if (seated() && place === 'letters') { view = 'letters'; key = 'letters|' + thread + '|' + JSON.stringify(me.threads) + outbox.length + JSON.stringify(extra) + pub.alive.length; }
    else if (seated() && place === 'journal') { view = 'journal'; key = 'journal|' + JSON.stringify(me.notes) + pub.fund; }
    else if (pending) { view = 'sent'; key = 'sent' + pending.key; }
    else if (p) { view = p.kind; key = p.key + '|' + (picked || '') + '|' + JSON.stringify(extra) + '|' + me.role + '|' + (p.kind === 'night' ? JSON.stringify([marks, p.stage === 3 ? me.threads && me.threads[p.thread || 'room'] : 0, outbox.length, p.pages ? p.pages.length : 0]) : '') + revealed + tapMode; }
    else { view = 'idle'; key = 'idle' + JSON.stringify([me.seat, me.role, me.alive, me.shield, pub.phase, pub.fund, me.watching, revealed, extra.open, tapMode, anyUnread()]); }
    if (seated() && (view === 'journal' || view === 'letters')) key += '|' + (p ? p.key : '') + anyUnread();
    if (!force && key === lastKey) return;
    lastKey = key;
    const hadFocus = document.activeElement && document.activeElement.id === 'draft';
    app.innerHTML = view === 'letters' ? letters() : view === 'journal' ? journal() : (screens[view] || screens.idle)(p);
    /* a screen fades in once, when it first appears; redrawing the same screen never flickers */
    const vk = view + '|' + (p && view !== 'letters' && view !== 'journal' ? p.key : '') + '|' + (thread || '') + '|' + !!extra.names + !!extra.opened + !!extra.sealed;
    if (vk !== lastView) { lastView = vk; const sh = app.querySelector('.sheet'); if (sh) sh.classList.add('in'); }
    const th = $('#thread'); if (th) th.scrollTop = th.scrollHeight;
    if (hadFocus) { const d = $('#draft'); if (d) { d.focus(); try { d.setSelectionRange(d.value.length, d.value.length); } catch (e) {} } }
    document.body.classList.toggle('ingame', started());
  }
  setInterval(() => { const el = $('#left'); if (el) el.textContent = mmss((stageEnds - Date.now()) / 1000); }, 500);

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
        running = null; AU.suspend();
        answer(p.key, { score: res.score, success: !!res.success, shield: res.shield === seat, note: mine && mine.note || res.summary || '', at: Date.now() });
      }
    };
    try { running = def.start(ctx) || {}; } catch (e) { console.error(e); running = null; answer(p.key, { score: null }); }
  }

  /* ---------- the privacy curtain ---------- */
  const curtainEl = $('#curtain');
  function curtain(on) {
    if (on && !curtainEl.firstChild) curtainEl.innerHTML = K.svg() + K.lockup() + '<p>Your screen is hidden.</p><button class="btn" id="curtainOff">Return to my chamber</button>';
    curtainEl.hidden = !on;
    if (on) { extra.open = false; reveal(false); }
  }
  function reveal(on) {
    if (on) { revealed = true; extra.open = true; extra.read = true; } else extra.open = false;
    const el = $('#reveal'); if (el) el.classList.toggle('open', !!on);
    const ok = document.querySelector('[data-answer="seen"]'); if (ok && extra.read) ok.disabled = false;
    const h = $('#hold'); if (h && tapMode) h.textContent = on ? 'Tap to hide' : 'Tap to read';
  }
  /* Anything confidential is covered the moment the page is no longer in front of its owner. */
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (seated()) curtain(true); } else if (joined) send({ t: 'hello' }); });
  window.addEventListener('blur', () => { if (seated() && !running) curtain(true); });

  function cycle(id) {
    const p = me.prompt, max = (p && p.max) || 3, inA = marks.a.includes(id), inB = marks.b.includes(id);
    marks.a = marks.a.filter(x => x !== id); marks.b = marks.b.filter(x => x !== id);
    if (!inA && !inB) { if (marks.a.length < max) marks.a.push(id); else if (marks.b.length < max) marks.b.push(id); }
    else if (inA && marks.b.length < max) marks.b.push(id);
    if (p && p.kind === 'night') answerKeep(p.key, { a: marks.a.slice(), b: marks.b.slice() });
  }
  function sendDraft(to) {
    const d = $('#draft'), text = (d ? d.value : draft).trim().slice(0, 240), chip = extra.chip && !extra.needName ? { kind: extra.chip, x: extra.chipX || null } : null;
    if (!text && !chip) return;
    post(to, text, chip);
    draft = ''; extra.chip = null; extra.chipX = null; extra.needName = false; render(true);
  }

  document.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    const p = me && me.prompt;
    if (t.id === 'curtainOn') return curtain(true);
    if (t.id === 'curtainOff') return curtain(false);
    if (t.id === 'jFace' || t.id === 'jPrev') { const el = $('#jName'); if (el) name = el.value.trim().slice(0, 16); if (t.id === 'jFace') { if (faceAt === faces.length - 1) faces.push(Math.floor(Math.random() * 1e9)); faceAt++; } else if (faceAt > 0) faceAt--; tint = ''; render(true); }
    else if (t.dataset.tint) { const el = $('#jName'); if (el) name = el.value.trim().slice(0, 16); tint = t.dataset.tint; render(true); }
    else if (t.id === 'jGo') {
      const n = $('#jName').value.trim();
      if (!n) { $('#jErr').textContent = 'Write your name on the card.'; return; }
      name = n.slice(0, 16); joined = true; keepMe(); N.remember(net);
      if (!link) connect(); else send({ t: 'join', name, portrait: face() });
      render(true);
    }
    else if (t.id === 'jLeave') { send({ t: 'leave' }); joined = false; keepMe(); render(true); }
    else if (t.dataset.go) { place = t.dataset.go; thread = null; extra.chip = null; extra.needName = false; render(true); }
    else if (t.dataset.thread) { thread = t.dataset.thread; render(true); }
    else if (t.id === 'back') { thread = null; render(true); }
    else if (t.id === 'comfort') { tapMode = !tapMode; keepMe(); reveal(false); render(true); }
    else if (t.id === 'hold') { if (tapMode) { reveal(!extra.open); } }
    else if (t.id === 'openLetter' && p) { extra.opened = true; answerKeep(p.key, { opened: true }); render(true); }
    else if (t.id === 'namesOpen') { extra.names = true; render(true); }
    else if (t.id === 'namesDone') { extra.names = false; render(true); }
    else if (t.dataset.yn) { extra.yn = t.dataset.yn; render(true); }
    else if (t.id === 'setSeal' && p && extra.yn) { extra.sealed = true; answerKeep(p.key, extra.yn); render(true); }
    else if (t.id === 'send') { const c = t.closest('.composer'); if (c) sendDraft(c.dataset.to); }
    else if (t.dataset.chip) {
      const d = $('#draft'); if (d) draft = d.value;
      if (extra.chip === t.dataset.chip) { extra.chip = null; extra.needName = false; render(true); return; }
      extra.chip = t.dataset.chip; extra.chipX = null; extra.needName = t.dataset.needs === '1';
      if (!extra.needName) { const c = $('.composer'); if (c) return sendDraft(c.dataset.to); }
      render(true);
    }
    else if (t.dataset.mark) { cycle(t.dataset.mark); render(true); }
    else if (t.id === 'play' && p) play(p);
    else if (t.dataset.pick) {
      if (extra.chip && extra.needName) { extra.chipX = t.dataset.pick; extra.needName = false; const c = $('.composer'); if (c) return sendDraft(c.dataset.to); return; }
      picked = t.dataset.pick; render(true);
    }
    else if (t.id === 'confirm' && p && picked) answer(p.key, picked);
    else if (t.dataset.answer && p) answer(p.key, t.dataset.answer);
    else if (t.dataset.answerJson && p) answer(p.key, JSON.parse(t.dataset.answerJson));
  });
  /* Hold to read: shown only while a finger is down on the bar, hidden the instant it lifts. */
  document.addEventListener('pointerdown', e => { if (!tapMode && e.target.closest('#hold')) { e.preventDefault(); reveal(true); } });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => document.addEventListener(ev, () => { if (!tapMode && extra.open) reveal(false); }));
  document.addEventListener('contextmenu', e => { if (e.target.closest('#hold')) e.preventDefault(); });
  document.addEventListener('input', e => { if (e.target.id === 'draft') draft = e.target.value; });
  document.addEventListener('keydown', e => { if (e.target.id === 'draft' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const c = e.target.closest('.composer'); if (c) sendDraft(c.dataset.to); } });

  if (C.backdrop && C.backdrop.mount) try { C.backdrop.mount($('#pbg'), { plate: 'phone', align: 'xMin', gl: false }); } catch (e) {}
  if (room) connect();
  render(true);
  window.__phone = { state: () => ({ pub, me, pending, keep, joined, status, place, marks, tapMode }), answer, answerKeep, post, running: () => running, go: (where, th) => { place = where; thread = th || null; render(true); }, curtain };
})();
