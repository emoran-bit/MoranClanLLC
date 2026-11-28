/* House of Traitors: a player's phone. A confidential controller.
   Every player sees the same outer design whatever their role: the same frame, colours, brightness, type, motion and timing.
   What differs between two players is only ever words on the same paper. Nothing here plays a sound, and the phone buzzes
   only when every phone buzzes. The eye at the top hides the screen at once; it also falls by itself when the page loses focus. */
(function () {
  'use strict';
  const C = window.CASTLE, U = C.util, AU = C.audio, K = C.crest, F = C.figure, LK = C.link, esc = U.esc;
  const $ = s => document.querySelector(s), app = $('#app');
  const room = ((location.hash.match(/r=([A-Za-z]{4})/) || [])[1] || (new URLSearchParams(location.search).get('r') || '')).toUpperCase();
  let W = null, V = null, pub = null, me = null, pending = null, keep = null, keepN = 0, lastKey = '', running = null, picked = null, extra = {}, lastPrompt = '';
  let pid = '', name = '', joined = false, status = 'connecting', problem = '', myChar = null, studio = null, shared = null;
  let lastView = '', place = 'chamber', thread = null, draft = '', tapMode = false, revealed = false, marks = { a: [], b: [] }, outbox = [], seen = {};
  try { const s = JSON.parse(localStorage.getItem('house-me') || '{}'); name = s.name || ''; tapMode = !!s.tapMode; myChar = s.character || null; } catch (e) {}
  const who = new URLSearchParams(location.search).get('who');
  const keepMe = () => { if (who) return; try { localStorage.setItem('house-me', JSON.stringify({ name, tapMode, character: myChar })); } catch (e) {} };
  const chars = {};
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const cast = id => (pub && pub.cast || []).find(c => c.id === id) || { id, short: id === 'host' ? 'The house' : '?', name: '?' };
  /* One character per contestant, the same person on this phone as on the big screen. */
  const character = c => (c.character && c.character.look) ? c.character : (chars[c.id] || (chars[c.id] = { id: 'ai_' + c.id, v: 1, route: 'preset', look: F.random(C.rng(hash(String(c.id)))), art: null }));
  const isPerson = id => !cast(id).ai;
  const started = () => !!(pub && pub.started && me);
  const seated = () => started() && !!me.seat && !me.watching;
  const now = () => (W ? W.now() : 0);
  const paused = () => !!(V && pub && pub.started && V.clock && !V.clock.running);

  function onView(v) {
    V = v; status = 'online';
    if (!v || v.error === 'gone') { problem = 'This table is no longer open. Scan the invitation on the big screen again.'; joined = false; pub = null; me = null; return render(true); }
    joined = !!v.member && v.kind === 'player'; pid = v.pid || '';
    pub = v.pub || null; me = v.me && pub && pub.started ? v.me : null;
    if (v.member && v.character) { myChar = v.character; name = v.name || name; }
    if (!v.member && v.status !== 'lobby') problem = 'This season has already begun. Ask the host to start a new table to join.';
    if (me) {
      if (pending && (me.got === pending.key || !me.prompt || me.prompt.key !== pending.key)) pending = null;
      if (keep && (!me.prompt || me.prompt.key !== keep.key || (me.ack && me.ack.key === keep.key && me.ack.n >= keep.n))) keep = null;
      const th = me.threads || {};
      outbox = outbox.filter(o => Date.now() - o.at < 15000 && !(th[o.to] || []).some(x => x.f === me.seat && x.n > o.after));
    }
    render();
  }
  function connect() { if (W || !room) return; W = LK.watch(room, onView, st => { if (st === 'connecting' && status !== 'online') status = 'connecting'; }); }
  const call = async body => { try { const r = await LK.api(Object.assign({ code: room }, body)); if (r && r.me && pub && pub.started) { me = r.me; if (V) V.me = r.me; } return r; } catch (e) { return { ok: false, error: e.message }; } };
  async function answer(key, value) { pending = { key, value }; render(true); const r = await call({ op: 'input', key, value }); if (!r.ok && r.error !== 'paused') { pending = null; } if (W) W.pull(); render(true); }
  /* An answer that may be changed until its stage ends. Nothing shows that it was sent. */
  async function answerKeep(key, value) { const k = keep = { key, value, n: ++keepN }; const r = await call({ op: 'input', key, value, n: k.n }); if (!r.ok) setTimeout(() => { if (keep === k) call({ op: 'input', key, value, n: k.n }); }, 1500); }
  async function post(to, text, intent) {
    const id = Math.random().toString(36).slice(2, 10), th = (me && me.threads && me.threads[to]) || [];
    const shown = text || (intent ? phrase(intent) : '');
    if (!shown) return;
    const m = { op: 'post', id, to, text: text || (intent && (to === 'room' || isPerson(to)) ? shown : ''), intent: to === 'room' ? null : intent || null };
    outbox.push({ id, to, text: shown, at: Date.now(), after: th.length ? th[th.length - 1].n : -1 });
    const r = await call(m); if (!r.ok) outbox = outbox.filter(o => o.id !== id);
    render(true);
  }

  /* ---------- pieces ---------- */
  const ICON = {
    eye: '<svg viewBox="0 0 24 24"><path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.6"/><path d="M4 4l16 16"/></svg>',
    door: '<svg viewBox="0 0 24 24"><path d="M6 21V6a6 6 0 0 1 12 0v15M4 21h16M14.5 13.5h.01"/></svg>',
    quill: '<svg viewBox="0 0 24 24"><path d="M4 20l3-1 11-11a2.8 2.8 0 0 0-4-4L3 15l1 5zM13 6l4 4M4 20h10"/></svg>',
    book: '<svg viewBox="0 0 24 24"><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3V4zM5 17a3 3 0 0 1 3-3h11M9 8h6"/></svg>',
    left: '<svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>', right: '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    send: '<svg viewBox="0 0 24 24"><path d="M4 12h15M13 6l6 6-6 6"/></svg>'
  };
  const cameo = (c, cls) => `<span class="pcam ${cls || ''}">${F.html(character(c), 'bust')}</span>`;
  const standing = ch => `<div class="pstand">${F.html(ch, 'standing')}</div>`;
  const others = () => (pub && pub.alive || []).filter(id => !me || id !== me.seat);
  const INTENTS = [['ask_suspect', 'Who do you suspect?'], ['ask_about', 'What of …?', 1], ['accuse', 'I suspect …', 1], ['vouch', 'I trust …', 1], ['ally', 'Stand with me?'], ['ask_vote', 'Your vote?'], ['pact', 'Vote with me on …', 1]];
  function phrase(i) {
    const X = i.x ? cast(i.x).short : 'someone';
    return ({ ask_suspect: 'Who do you suspect?', ask_about: `What do you make of ${X}?`, accuse: `I think ${X} is a Traitor.`, vouch: `I trust ${X}. I think you should too.`, ally: 'Shall we look out for each other?', ask_vote: 'How will you vote at the Round Table?', pact: `Vote with me against ${X}?` })[i.kind] || '';
  }
  const tiles = (ids, opts) => {
    opts = opts || {};
    return `<div class="choices ${ids.length <= 4 ? 'few' : ''} ${opts.sel ? 'has' : ''}">${ids.map(id => { const c = cast(id), mk = opts.marks ? (opts.marks.a.includes(id) ? '●' : opts.marks.b.includes(id) ? '◆' : '') : ''; return `<button class="choice ${opts.sel === id || mk ? 'on' : ''}" ${opts.marks ? 'data-mark="' + esc(id) + '"' : 'data-pick="' + esc(id) + '"'}>${cameo(c)}<span><b>${esc(c.short)}</b><small>${esc(c.ai ? 'Computer-played' : '')}</small></span>${opts.marks ? `<i class="mark">${mk}</i>` : ''}</button>`; }).join('')}</div>`;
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
    if (opts.bare) return body;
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
      if (!room) return shell(`<div class="join-hero">${K.lockup()}</div><p class="lead">Point your camera at the invitation on the big screen to take your seat.</p><p class="dim">This page opens from the code on that invitation.</p>`, '', { cls: 'mid' });
      if (problem) return shell(`<div class="join-hero">${K.lockup()}</div><p class="lead">${esc(problem)}</p>`, '<button class="btn" id="retry">Try again</button>', { cls: 'mid' });
      if (status !== 'online') return shell(`<div class="join-hero">${K.lockup()}</div><p class="lead">Finding table ${esc(room)}…</p>`, '', { cls: 'mid' });
      return '<div id="studioRoot" class="studio-root"></div>';
    },
    wait() {
      const names = (pub && pub.players || []).filter(p => p.pid !== pid).map(p => p.name), cn = (pub && pub.counts) || {};
      return shell(`<p class="seated-ok"><i></i>Seated: the house has your place</p><h1>${esc(name)}</h1>${myChar ? standing(myChar) : ''}<p class="me-job">Table ${esc(room)} · ${cn.humans || 1} ${cn.humans === 1 ? 'person' : 'people'} seated${cn.ai ? ' · ' + cn.ai + ' computer-played' : ''}</p>
        ${names.length ? `<div class="arrived">${names.map(n => `<span>${esc(n)}</span>`).join('')}</div>` : ''}
        <div class="panel"><p class="eyebrow">Check the big screen</p><p>Your name and your character should now be standing in the line there. If they are not, you are not seated yet.</p><ul class="rules"><li>Keep this screen to yourself, all evening.</li><li>Turn off message previews.</li><li>The eye at the top hides your screen at once.</li></ul></div>`,
        '<button class="btn quiet" id="jLeave">Change my character or name</button>');
    },
    paused() {
      const ready = V.pause && V.pause.ready && V.pause.ready[pid];
      return shell(`<div class="stamp">${K.wax()}</div><h1>Paused</h1><p class="lead">The game is paused for everyone. Nothing moves until the big screen resumes: no clocks, no ballots, no letters.</p>`, seated() && me.alive ? `<button class="btn ${ready ? '' : 'primary'}" id="ready" ${ready ? 'disabled' : ''}>${ready ? 'You are marked ready' : 'I am back and ready'}</button>` : '', { cls: 'mid' });
    },
    shared() { return '<div id="sharedRoot" class="shared-root"></div>'; },
    sent() { return shell(`<div class="stamp">${K.wax()}</div><h1>Sealed</h1><p class="lead">Eyes on the big screen.</p>`, '', { cls: 'mid' }); },
    idle() {
      if (me.watching || !me.seat) return shell('<h1>The gallery</h1><p class="lead">You are watching the rest of this season. Keep what you know to yourself.</p>', '', { cls: 'mid' });
      const c = cast(me.seat);
      return shell(`<div class="me">${cameo(c, 'big')}<p class="me-name">${esc(c.short)}</p><p class="me-job">${esc('Prize fund ' + U.money(pub.fund || 0))}</p></div>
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
      const top = pips(p.stage, p.stages) + `<p class="stageline">${['I', 'II', 'III', 'IV'][p.stage - 1]} of IV · ${esc(p.title)} <b id="left">${mmss(p.until - now())}</b></p>`;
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
    const chips = id === 'room' || isPerson(id) ? '' : `<div class="chips">${INTENTS.map(i => `<button class="chip ${extra.chip === i[0] ? 'on' : ''}" data-chip="${i[0]}" data-needs="${i[2] ? 1 : 0}">${esc(i[1])}</button>`).join('')}</div>`;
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
    return shell(`<h1>Letters</h1><div class="threads">${row('room', 'The Sealed Room', K.wax())}${ids.map(id => row(id, cast(id).short, cameo(cast(id)))).join('')}</div>`, '');
  }
  function journal() {
    const notes = (me.notes || []).slice().reverse();
    return shell(`<h1>Journal</h1><div class="panel"><p class="eyebrow">Prize fund ${U.money(pub.fund || 0)}${pub.stakes ? ' · ' + esc(pub.stakes) : ''}</p>${notes.length ? `<ul class="notes">${notes.map(n => `<li><small>${n.day ? 'Day ' + n.day : 'Arrival'}</small>${esc(n.text)}</li>`).join('')}</ul>` : '<p>Nothing is written here yet. What you are told in private will be kept on these pages.</p>'}</div>`, '');
  }

  function render(force) {
    if (running) return;
    if (shared && me && me.prompt && me.prompt.kind === 'shared' && me.prompt.key === shared.key && !paused() && place === 'chamber' && !force) { mountShared(me.prompt); return; }
    let view, key;
    const p = me && me.prompt;
    if (p && p.key !== lastPrompt) {
      /* A new task. Every phone that receives one receives it at the same moment, and buzzes only if every phone does. */
      lastPrompt = p.key; picked = null; extra = {}; place = 'chamber'; thread = null;
      if (p.kind === 'night') { if (p.now && typeof p.now === 'object') marks = { a: (p.now.a || []).slice(), b: (p.now.b || []).slice() }; else if (p.stage === 1) marks = { a: [], b: [] }; }
      if (p.buzz && navigator.vibrate) try { navigator.vibrate(40); } catch (e) {}
      force = true;
    }
    if (!joined) { view = 'join'; key = 'join' + status + problem + room; }
    else if (!started()) { view = 'wait'; key = 'wait' + status + JSON.stringify(pub && pub.players) + JSON.stringify(myChar); }
    else if (paused()) { view = 'paused'; key = 'paused' + JSON.stringify(V.pause); }
    else if (p && p.kind === 'shared' && place === 'chamber') { view = 'shared'; key = 'shared' + p.key; }
    else if (seated() && place === 'letters') { view = 'letters'; key = 'letters|' + thread + '|' + JSON.stringify(me.threads) + outbox.length + JSON.stringify(extra) + pub.alive.length; }
    else if (seated() && place === 'journal') { view = 'journal'; key = 'journal|' + JSON.stringify(me.notes) + pub.fund; }
    else if (pending) { view = 'sent'; key = 'sent' + pending.key; }
    else if (p) { view = p.kind; key = p.key + '|' + (picked || '') + '|' + JSON.stringify(extra) + '|' + me.role + '|' + (p.kind === 'night' ? JSON.stringify([marks, p.stage === 3 ? me.threads && me.threads[p.thread || 'room'] : 0, outbox.length, p.pages ? p.pages.length : 0]) : '') + revealed + tapMode; }
    else { view = 'idle'; key = 'idle' + JSON.stringify([me.seat, me.role, me.alive, me.shield, pub.phase, pub.fund, me.watching, revealed, extra.open, tapMode, anyUnread()]); }
    if (seated() && (view === 'journal' || view === 'letters')) key += '|' + (p ? p.key : '') + anyUnread();
    if (!force && key === lastKey) return;
    lastKey = key;
    if (view !== 'join' && studio) { try { studio.destroy(); } catch (e) {} studio = null; }
    if (view !== 'shared' && shared) { try { shared.h.destroy(); } catch (e) {} shared = null; }
    const hadFocus = document.activeElement && document.activeElement.id === 'draft';
    app.innerHTML = view === 'letters' ? letters() : view === 'journal' ? journal() : (screens[view] || screens.idle)(p);
    /* a screen fades in once, when it first appears; redrawing the same screen never flickers */
    const vk = view + '|' + (p && view !== 'letters' && view !== 'journal' ? p.key : '') + '|' + (thread || '') + '|' + !!extra.names + !!extra.opened + !!extra.sealed;
    if (vk !== lastView) { lastView = vk; const sh = app.querySelector('.sheet'); if (sh) sh.classList.add('in'); }
    const th = $('#thread'); if (th) th.scrollTop = th.scrollHeight;
    if (hadFocus) { const d = $('#draft'); if (d) { d.focus(); try { d.setSelectionRange(d.value.length, d.value.length); } catch (e) {} } }
    document.body.classList.toggle('ingame', started());
    if (view === 'join' && $('#studioRoot') && !studio) openStudio();
    if (view === 'shared' && $('#sharedRoot')) mountShared(p);
  }
  /* The character studio: choose a contestant, create one, or use a photograph. Joining happens only when the server says so. */
  function openStudio() {
    const cfg = LK.config ? null : null; void cfg;
    LK.config().then(c => {
      if (!$('#studioRoot') || studio) return;
      studio = C.studio.open($('#studioRoot'), { name, character: myChar, photo: { available: false, reason: c.portrait ? 'Photo portraits are being prepared for this house.' : 'This house has no portrait service switched on yet, so a photo cannot be turned into a character tonight. Choose or create a contestant instead.' },
        onPhoto: async () => ({ ok: false, why: 'The portrait service is not switched on.' }), onCancel() {},
        async onApprove(res) {
          name = String(res.name || name).slice(0, 16);
          const r = await call({ op: 'join', name, character: { route: res.route, look: res.look } });
          if (r.ok && r.seated) { myChar = r.character; joined = true; pid = r.pid; keepMe(); if (W) W.pull(); render(true); return; }
          problem = { name_taken: 'Someone at this table already has that name. Choose another.', started: 'This season has already begun.', full: 'This table is full.', name: 'Write your name first.', sign_in: 'This phone could not sign in to the house.', not_configured: 'The house is not connected to its server yet.' }[r.error] || 'The house did not answer (' + (r.error || 'offline') + '). You are not seated yet.';
          render(true);
        } });
    });
  }
  /* A shared mission: this phone is a controller; the game itself is on the big screen and its rules run on the server. */
  function mountShared(p) {
    const def = C.shared.get(p.id), st = pub.m && pub.m.id === p.id ? pub.m.s : null, mine = me.m ? me.m.s : null;
    if (!def || !st || !mine) return;
    if (shared && shared.key !== p.key) { try { shared.h.destroy(); } catch (e) {} shared = null; }
    const env = { me: me.seat, cast: id => { const x = cast(id); return { id, short: x.short, name: x.name }; }, token: (id, cls) => `<span class="mtoken ${cls || ''}">${F.html(character(cast(id)), 'token', { outfit: 'mission' })}</span>`, now, paused, reducedMotion: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches),
      async send(action) { const r = await LK.api({ op: 'm', code: room, id: Math.random().toString(36).slice(2, 9), action }); if (r && r.m && me) { me.m = r.m; if (shared) try { shared.h.update(pub.m.s, me.m.s, env); } catch (e) {} } return r && r.ok ? (r.last || { ok: true }) : { ok: false, why: (r && r.error) || 'offline' }; } };
    if (!shared) { $('#sharedRoot').innerHTML = `<header class="ptop"><span class="ptop-net online"></span>${K.svg()}<button class="icon-btn" id="curtainOn" aria-label="Hide my screen">${ICON.eye}</button></header><p class="phase">${esc(pub.phase || '')}${p.practice ? ' · practice' : ''}</p><div id="sharedPad" class="shared-pad"></div>`; try { shared = { key: p.key, h: def.phone.mount($('#sharedPad'), env), env }; } catch (e) { console.error(e); return; } }
    try { shared.h.update(st, mine, shared.env); } catch (e) { console.error(e); }
  }
  setInterval(() => { const el = $('#left'), p = me && me.prompt; if (el && p && p.until) el.textContent = mmss(p.until - now()); }, 500);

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
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (seated()) curtain(true); } else if (W) W.pull(); });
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
    if (t.id === 'retry') { problem = ''; if (W) W.pull(); return render(true); }
    else if (t.id === 'ready') { call({ op: 'ready' }).then(() => W && W.pull()); }
    else if (t.id === 'jLeave') { call({ op: 'leave' }).then(() => { joined = false; if (W) W.pull(); render(true); }); }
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
  LK.session().then(() => connect(), e => { status = 'error'; problem = { not_configured: 'This house is not connected to its server yet.', signin_off: 'Sign-in is switched off on the house server.' }[e.message] || 'This phone cannot reach the house.'; render(true); });
  render(true);
  /* For the automated tests. */
  window.__phone = { state: () => ({ joined, pid, name, seat: me && me.seat, role: me && me.role, prompt: me && me.prompt, character: myChar, view: lastView, status, paused: paused() }), view: () => V, answer, answerKeep, post, curtain, now };
})();
