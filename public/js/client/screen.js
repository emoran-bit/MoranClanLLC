/* House of Traitors: the shared screen.
   This page runs nothing and knows nothing private. It signs in as the room's screen, is sent the public state and the
   public cues (words, scenes, results, each stamped with the moment it is shown), and draws them. The season itself runs
   on the server. Opening this page's developer tools shows exactly what is on the screen and no more. */
(function () {
  'use strict';
  const C = window.CASTLE, U = C.util, P = C.portraits, AU = C.audio, BD = C.backdrop, K = C.crest, F = C.figure, LK = C.link;
  const $ = s => document.querySelector(s), esc = U.esc;
  const q = new URLSearchParams(location.search), SPEED = Math.max(1, +q.get('speed') || 1), SEED = +q.get('seed') || 0;
  let code = '', W = null, V = null, voice = true, scene = null, missionView = null, applied = new Map(), lastSceneKey = '', seatAt = {}, G = null, clockCue = null, nightCue = null, shownFund = null, problem = '';
  const hash = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  const pub = () => (V && V.pub) || {};
  const cast = id => (pub().cast || []).find(c => c.id === id) || { id, short: '?', name: '?' };
  /* Every contestant is one character, the same person in every scene. A computer-played contestant is given one by the house and is marked as such. */
  const chars = {};
  function character(c) {
    if (c.character && c.character.look) return c.character;
    return chars[c.id] || (chars[c.id] = { id: 'ai_' + c.id, v: 1, route: 'preset', look: F.random(C.rng(hash(String(c.id || c.pid || c.name)))), art: null });
  }
  const fig = (c, view, opts) => F.html(character(c), view, opts || {});
  const nm = id => cast(id).short;
  const mmss = s => { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ---------- chrome ---------- */
  function meta(text) { const parts = String(text || '').split(' · '); $('#tvMeta').innerHTML = parts.length > 1 ? `<span class="day">${esc(parts[0])}</span><span class="dot"> · </span><span class="what">${esc(parts.slice(1).join(' · '))}</span>` : `<span class="what">${esc(text || '')}</span>`; }
  function fund(to) {
    const el = $('#tvFund'), purse = $('.tv-purse'); purse.hidden = !pub().started; $('#tvStakes').textContent = pub().stakes || '';
    if (to == null) to = pub().fund || 0;
    const from = shownFund == null ? to : shownFund; shownFund = to;
    if (from === to) { el.textContent = U.money(to); return; }
    const t0 = performance.now(); el.classList.add('up');
    (function step(n) { const k = Math.min(1, (n - t0) / 1500), e = 1 - Math.pow(1 - k, 3); el.textContent = U.money(Math.round((from + (to - from) * e) / 100) * 100); if (k < 1) requestAnimationFrame(step); else { el.textContent = U.money(to); el.classList.remove('up'); } })(t0);
  }
  const VEIL = { lobby: 0.25, lineup: 0.55, breakfast: 0.55, talk: 0.6, table: 0.7, cut: 0.9, mission: 0.92, center: 0.6 };
  function setScene(html, cls) {
    const m = $('#tvMain'), base = (cls || '').split(' ')[0];
    if (missionView) { try { missionView.destroy(); } catch (e) {} missionView = null; }
    m.className = 'tv-main s-' + base + ' ' + (cls || '');
    document.body.classList.toggle('lobbying', base === 'lobby');
    document.body.classList.toggle('nocap', /^(lobby|table|cut|mission)$/.test(base));
    m.innerHTML = html;
    if (BD.scene) BD.scene(base === 'lobby' ? 'lobby' : base === 'table' ? (/fire/.test(cls) ? 'fire' : 'table') : base === 'midnight' ? 'midnight' : '');
    BD.mood(null, VEIL[base] != null ? VEIL[base] : 0.6);
    void m.offsetWidth; m.classList.add('in');
  }
  function person(p, view, opts) {
    opts = opts || {}; const c = cast(p.id), gone = p.out && !opts.fresh;
    return `<figure class="who ${gone ? 'out' : ''} ${opts.cls || ''}" data-id="${esc(p.id)}" style="--i:${opts.i || 0}">${fig(c, view, opts.fig)}<figcaption><b>${esc(c.short)}</b>${c.ai ? '<span class="ai">Computer-played</span>' : ''}${opts.tag ? `<em>${esc(opts.tag)}</em>` : gone ? `<em>${p.out === 'murdered' ? 'Murdered' : 'Banished'}</em>` : ''}</figcaption></figure>`;
  }
  function lineup(ids, opts) { const n = ids.length, h = n > 12 ? 17 : n > 8 ? 21 : n > 5 ? 25 : 29; return `<div class="lineup" style="--h:${(opts && opts.h) || h}rem;--n:${n}">${ids.map((p, i) => person(p, 'standing', Object.assign({ i }, opts))).join('')}</div>`; }

  /* ---------- the Round Table: the far side faces us, the near side sits with its back to us ---------- */
  function geometry(fire) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16, m = $('#tvMain'), Wd = m.clientWidth / rem, H = m.clientHeight / rem;
    const el = BD.el, f = !fire && el && el.dataset.plate === 'tableroom' ? el.querySelector('.bd-frame.on') : null;
    if (f && f.offsetWidth) { const cx = (f.offsetLeft + 0.512 * f.offsetWidth - m.offsetLeft) / rem, cy = (f.offsetTop + 0.655 * f.offsetHeight - m.offsetTop) / rem; return { W: Wd, H, cx, cy, rx: Math.min(0.3 * f.offsetWidth / rem, Wd / 2 - 7), ry: Math.min(0.2 * f.offsetHeight / rem, H - cy - 4), midY: Math.max(5, (cy - 0.2 * f.offsetHeight / rem - 9) / 2 + 1) }; }
    return { W: Wd, H, cx: Wd / 2, cy: H / 2 + 3, rx: Math.min(34, Wd / 2 - 7), ry: Math.min(11, H / 2 - 6), midY: 5 };
  }
  function ring(ids, fire) {
    G = geometry(fire); seatAt = {};
    const n = ids.length, size = n <= 6 ? 12.5 : n <= 10 ? 10.5 : n <= 13 ? 9.4 : 8.6;
    const seats = ids.map((p, i) => { const a = -Math.PI / 2 + (i + (n % 2 ? 0 : 0.5)) / n * 2 * Math.PI, x = G.cx + G.rx * Math.cos(a), y = G.cy + G.ry * Math.sin(a), far = Math.sin(a) < 0.25, s = 0.8 + 0.34 * (Math.sin(a) + 1) / 2; seatAt[p.id] = { x, y: y - (far ? size * s * 0.55 : size * s * 0.3) }; return { p, x, y, far, s, z: Math.round(20 + 10 * Math.sin(a)) }; });
    return `<div class="rt ${fire ? 'fire' : ''}" style="--seat:${size}rem"><div class="rt-top" style="left:${G.cx}rem;top:${G.cy}rem;width:${(G.rx * 1.72).toFixed(2)}rem;height:${(G.ry * 1.5).toFixed(2)}rem"></div><svg class="ring-lines" viewBox="0 0 ${G.W.toFixed(2)} ${G.H.toFixed(2)}" preserveAspectRatio="none" aria-hidden="true"><path id="ringLine"/></svg>` +
      seats.map(s => `<div class="rt-seat ${s.far ? 'far' : 'near'}" style="left:${s.x.toFixed(2)}rem;top:${s.y.toFixed(2)}rem;--s:${s.s.toFixed(3)};z-index:${s.far ? 5 : s.z + 20}">${person(s.p, s.far ? 'seated' : 'seatedBack', {})}<i class="seal"></i></div>`).join('') +
      `<div class="ring-mid" id="ringMid" style="left:${G.cx.toFixed(2)}rem;top:${G.midY.toFixed(2)}rem"></div></div>`;
  }
  const whoEl = id => document.querySelectorAll('.who[data-id="' + id + '"]');
  function mark(id, cls, on) { whoEl(id).forEach(el => cls.split(' ').forEach(c => c && el.classList.toggle(c, on !== false))); }
  function clearMarks() { document.querySelectorAll('.who.speaking,.who.target').forEach(el => el.classList.remove('speaking', 'target', 'support', 'query')); pointer(); }
  function pointer(from, to, kind) {
    const el = $('#ringLine'); if (!el) return; const a = seatAt[from], b = seatAt[to];
    if (!a || !b) { el.setAttribute('class', ''); return; }
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, t = Math.min(0.4, 3 / d);
    el.setAttribute('d', `M${(a.x + dx * t).toFixed(2)} ${(a.y + dy * t).toFixed(2)}Q${G.cx.toFixed(2)} ${(G.cy - 2).toFixed(2)} ${(b.x - dx * t).toFixed(2)} ${(b.y - dy * t).toFixed(2)}`);
    el.setAttribute('class', 'on ' + (kind || 'hostile'));
  }
  const mid = html => { const el = $('#ringMid'); if (el) el.innerHTML = html; return !!el; };

  /* ---------- the moderator's voice and subtitles ---------- */
  function speakAloud(text) {
    if (!voice || !window.speechSynthesis) return;
    try { const u = new SpeechSynthesisUtterance(text), vs = speechSynthesis.getVoices(); u.voice = vs.find(v => /UK English Female|Serena|Kate|Martha|Sonia|Libby|Fiona|Moira/i.test(v.name)) || vs.find(v => /en-GB/i.test(v.lang)) || vs.find(v => /^en/i.test(v.lang)) || null; u.rate = 0.96; u.pitch = 0.85; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) {}
  }
  function caption(whoName, line) { const cap = $('#tvCaption'); if (!mid(`<p class="who-l">${esc(whoName)}</p><p class="line">${esc(line)}</p>`)) { cap.innerHTML = `<span class="who">${esc(whoName)}</span><span class="line">${esc(line)}</span>`; cap.classList.remove('in'); void cap.offsetWidth; cap.classList.add('in'); } }
  function hush() { $('#tvCaption').innerHTML = ''; mid(''); }

  /* ---------- scenes ---------- */
  const SCENES = {
    lineup: c => setScene(lineup(c.ids, {}), 'lineup'),
    breakfast: c => setScene(lineup(c.ids, { fresh: true }), 'breakfast'),
    talk: c => setScene(`<div class="talk"><p class="eyebrow">The floor is yours</p>${lineup(c.ids, { h: c.ids.length > 8 ? 15 : 19 })}<p class="hint">Talk in the room. Every phone can also write a private letter to anyone.</p>${c.feed ? '<ul id="feed" class="feed-line"></ul>' : ''}</div>`, 'talk'),
    brief: c => setScene(`<div class="brief"><p class="eyebrow">The mission</p><h1>${esc(c.title)}</h1><p class="tag">${esc(c.tagline)}</p><div class="brief-cols"><ol>${c.brief.map(b => `<li>${esc(b)}</li>`).join('')}</ol><ul>${c.jobs.map(j => `<li><b>${esc(j.label)}</b>${esc(j.what)}</li>`).join('')}</ul></div></div>`, 'center'),
    mission: c => {
      const def = C.shared.get(c.id); setScene(`<div class="mission-stage ${c.practice ? 'practice' : ''}" id="mstage"></div>${c.practice ? '<p class="practice-flag">Practice: nothing counts yet</p>' : ''}`, 'mission');
      if (!def) return;
      const env = { cast: id => { const x = cast(id); return { id, short: x.short, name: x.name }; }, token: (id, cls) => `<span class="mtoken ${cls || ''}">${fig(cast(id), 'token', { outfit: 'mission' })}</span>`, now: () => W.now(), paused: () => !(V && V.clock && V.clock.running), reducedMotion: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) };
      try { missionView = def.tv.mount($('#mstage'), env); if (pub().m && pub().m.id === c.id) missionView.update(pub().m.s, env); } catch (e) { console.error(e); }
    },
    result: c => setScene(`<div class="board won"><p class="eyebrow">${c.success ? 'Added to the prize fund' : 'The mission fell short'}</p><h1 class="money">${U.money(c.fund)}</h1><p>of a possible ${U.money(c.max)}. ${esc(c.summary)}</p><ul class="rows">${c.rows.map((r, i) => `<li style="--i:${i}"><b>${esc(nm(r.id))}</b><span class="track"><i style="width:${Math.round(r.value * 100)}%"></i></span><em>${esc(r.note || Math.round(r.value * 100) + '%')}</em></li>`).join('')}</ul>${c.facts.length ? `<p class="facts">${c.facts.map(esc).join(' · ')}</p>` : ''}</div>`, 'center'),
    table: c => setScene(ring(c.ids, c.fire), 'table' + (c.fire ? ' fire' : '')),
    banish: c => setScene(`<div class="banish">${person({ id: c.id }, 'standing', { fresh: true })}<h1 id="verdict">&nbsp;</h1></div>`, 'center banishing'),
    midnight: c => setScene(`<div class="midnight"><p class="eyebrow">The Midnight Hour</p><p class="midnight-clock" id="midClock"></p><ol class="midnight-stages">${c.stages.map((s, i) => `<li><i></i>${['I', 'II', 'III', 'IV'][i]} · ${esc(s)}</li>`).join('')}</ol><p class="midnight-line">Every phone is busy tonight. Screens close, faces still, and not a word.</p></div>`, 'center midnight'),
    ending: c => setScene(`<div class="ending"><p class="eyebrow">${c.side === 'F' ? 'The Faithful share' : 'The Traitors take'} ${U.money(c.fund)}${c.stakes ? ' · ' + esc(c.stakes) : ''}</p>${lineup(c.winners, { fresh: true, tag: U.money(c.share) + ' each', h: 24 })}</div>`, 'center'),
    cut: c => setScene(`<div class="cut"><h1>What happened</h1><div class="cut-cols"><div><p class="eyebrow">Who they were</p><div class="cut-cast">${c.cast.map((x, i) => `<figure class="who ${x.t ? 'isT' : 'isF'}" style="--i:${i}">${fig(cast(x.id), 'bust')}<figcaption><b>${esc(nm(x.id))}</b><em>${esc(x.tag)}</em></figcaption></figure>`).join('')}</div></div>
      <div><p class="eyebrow">From the record</p><ul class="timeline">${c.timeline.map(t => `<li><span>${esc(t.day)}</span>${esc(t.text)}</li>`).join('')}</ul>${c.acc.length ? `<p class="eyebrow">Ballots that landed on a Traitor</p><ul class="rows">${c.acc.map((x, i) => `<li style="--i:${i}"><b>${esc(nm(x.id))}</b><span class="track"><i style="width:${Math.round(x.right / x.total * 100)}%"></i></span><em>${x.right} of ${x.total}</em></li>`).join('')}</ul>` : ''}
      ${c.seers.length ? `<p class="eyebrow">Sealed predictions, opened</p><ul class="rows">${c.seers.map((x, i) => `<li style="--i:${i}"><b>${esc(nm(x.id))}</b><span class="track"><i style="width:${Math.round(x.right / x.total * 100)}%"></i></span><em>${x.right} of ${x.total}</em></li>`).join('')}</ul>` : ''}<button class="btn primary" id="again">Back to the lobby</button></div></div></div>`, 'cut')
  };

  /* ---------- cues: each is applied once, at its moment. A cue older than a moment ago is applied without sound or delay, which is how a reloaded screen catches up. ---------- */
  function apply(c, old) {
    const sfx = n => { if (!old) AU.sfx(n); };
    switch (c.k) {
      case 'meta': meta(c.text); break;
      case 'music': AU.music(c.name === 'quiet' ? 'castle' : c.name); if (AU.duck) AU.duck(c.name === 'quiet'); break;
      case 'amb': AU.ambience(c.name); break;
      case 'mood': BD.mood(c.name || null, c.veil); break;
      case 'plate': if (BD.plate) BD.plate(c.name); break;
      case 'sfx': sfx(c.name); break;
      case 'fund': fund(c.value); break;
      case 'card': setScene(`<div class="titlecard">${c.crest ? K.svg({ scroll: false }) + K.lockup() : `<h1 class="${String(c.big).length > 15 ? 'long' : ''}">${esc(c.big)}</h1>`}${K.divider()}${c.small ? `<p>${esc(c.small)}</p>` : ''}</div>`, 'center'); BD.mood(null, 0.3); break;
      case 'scene': scene = c; (SCENES[c.kind] || (() => {}))(c); if (c.kind === 'midnight' || c.kind === 'table') hush(); break;
      case 'say': caption(c.who, c.text); if (!old) speakAloud(c.text); break;
      case 'hush': hush(); break;
      case 'mark': mark(c.id, c.cls, c.on); break;
      case 'clear': clearMarks(); mid(''); break;
      case 'mid': clearMarks(); if (c.target) mark(c.target, 'target'); mid(`<p class="who-l">${esc(c.who)}</p>${c.name ? `<p class="name ${c.small ? 'small' : ''}">${esc(c.name)}</p>` : `<p class="line">${esc(c.line || '')}</p>`}`); break;
      case 'point': case 'speak': { const from = c.from || c.id; clearMarks(); mark(from, 'speaking'); if (c.to) { mark(c.to, 'target' + (c.kind && c.kind !== 'hostile' ? ' ' + c.kind : '')); pointer(from, c.to, c.kind || 'hostile'); } mid(`<p class="who-l">${esc(nm(from))}</p><p class="line">${esc(c.line)}</p>`); sfx('page'); break; }
      case 'vote': { clearMarks(); mark(c.voter, 'speaking'); mark(c.target, 'target'); pointer(c.voter, c.target, 'hostile'); mid(`<p class="who-l">${esc(nm(c.voter))} votes for</p><p class="name">${esc(nm(c.target))}</p>`); sfx('vote');
        document.querySelectorAll('.who.lead').forEach(el => el.classList.remove('lead')); c.lead.forEach(id => mark(id, 'lead'));
        whoEl(c.target).forEach(el => { const s = el.parentElement.querySelector('.seal'); if (s) { s.textContent = c.n; s.classList.add('on'); s.classList.remove('bump'); void s.offsetWidth; s.classList.add('bump'); } }); break; }
      case 'choice': clearMarks(); mark(c.id, 'speaking'); mid(`<p class="who-l">${esc(nm(c.id))}</p><p class="name small">${esc(c.text)}</p>`); whoEl(c.id).forEach(el => { const f = el.querySelector('figcaption'); if (f && !f.querySelector('em')) f.insertAdjacentHTML('beforeend', `<em>${esc(c.tag)}</em>`); }); sfx('vote'); break;
      case 'verdict': { const v = $('#verdict'); if (v) { v.textContent = c.text; v.className = 'shown ' + (c.role === 'T' ? 'isT' : c.role === 'F' ? 'isF' : ''); } break; }
      case 'feed': { const f = $('#feed'); if (f) { const li = document.createElement('li'); li.textContent = c.text; f.prepend(li); while (f.children.length > 3) f.lastChild.remove(); sfx('page'); } break; }
      case 'clock': clockCue = c; break;
      case 'clockoff': clockCue = null; break;
      case 'night': nightCue = c; break;
    }
  }
  const keyOf = (c, n) => c.k + '|' + JSON.stringify(Object.assign({}, c, { t: 0 })) + '|' + n;
  function play() {
    if (!V || !V.stage || !pub().started) return;
    const now = W.now(), cues = V.stage.cues || [], seen = {}, live = new Set();
    const first = cues.length ? keyOf(cues[0], 0) : '';
    if (first !== lastSceneKey) { lastSceneKey = first; applied = new Map(); clockCue = null; const b = V.stage.base || {}; ['meta', 'music', 'amb', 'mood', 'plate', 'fund', 'clock'].forEach(k => { if (b[k]) apply(b[k], true); }); }
    for (const c of cues) {
      const base = c.k + JSON.stringify(Object.assign({}, c, { t: 0 })); seen[base] = (seen[base] || 0) + 1; const key = base + '|' + seen[base]; live.add(key);
      if (c.t > now + 0.02) continue;
      if (applied.has(key)) continue;
      applied.set(key, 1); apply(c, now - c.t > 2.5 * (V.clock.speed || 1));
    }
  }
  function frame() {
    try { play(); } catch (e) { console.error(e); }
    const bar = $('#tvClock'), now = W ? W.now() : 0;
    if (clockCue && pub().started) { const left = clockCue.t + clockCue.seconds - now; bar.hidden = left <= 0; bar.querySelector('i').style.width = Math.max(0, left / clockCue.seconds * 100) + '%'; bar.querySelector('b').textContent = mmss(left); } else bar.hidden = true;
    const mc = $('#midClock'); if (mc && nightCue) { mc.textContent = mmss(nightCue.all - now); document.querySelectorAll('.midnight-stages li').forEach((li, i) => { li.classList.toggle('on', i + 1 === nightCue.stage); li.classList.toggle('done', i + 1 < nightCue.stage); }); }
    requestAnimationFrame(frame);
  }

  /* ---------- the lobby: who has actually joined, and what the host has chosen ---------- */
  function qr(text) { try { const c = window.qrcode(0, 'M'); c.addData(text); c.make(); return c.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; } }
  const joinUrl = () => location.origin + location.pathname.replace(/[^/]*$/, '') + 'play' + (location.pathname.endsWith('.html') ? '.html' : '') + '#r=' + code;
  let lobbyKey = '';
  function lobby() {
    const p = pub(), s = p.settings || {}, list = p.players || [], n = list.length, rs = p.ruleset || {}, cn = p.counts || { humans: 0, ai: 0, total: 0 };
    const key = JSON.stringify([p.players, s, problem, W && W.live()]); if (key === lobbyKey) return; lobbyKey = key;
    meta('Lobby'); fund(); if (BD.plate) BD.plate('exterior'); BD.mood('night'); lastSceneKey = '';
    const seg = (k, opts) => `<span class="seg" data-set="${k}">${opts.map(o => `<button class="${String(s[k]) === String(o[0]) ? 'on' : ''}" data-v="${o[0]}">${o[1]}</button>`).join('')}</span>`;
    setScene(`<div class="lobby2">
      <section class="lobby-stage">${K.lockup()}
        <div class="terms">
          <div class="term"><span class="term-k">Who plays</span>${seg('mode', [['people', 'People only'], ['mixed', 'People + computer']])}</div>
          ${s.mode === 'mixed' ? `<div class="term"><span class="term-k">Computer-played</span>${seg('ai', [1, 2, 3, 4, 6, 8].map(x => [x, x]))}</div>` : ''}
          <div class="term"><span class="term-k">Length</span>${seg('minutes', [[0, 'To fit the table'], [60, '1 hour'], [120, '2 hours'], [240, '4 hours']])}</div>
          <div class="term"><span class="term-k">Missions</span>${seg('difficulty', [[0, 'Gentle'], [1, 'Standard'], [2, 'Hard']])}</div>
          <div class="term"><span class="term-k">Recruiting</span>${seg('recruit', [[false, 'Off'], [true, 'On']])}</div>
          <div class="term"><span class="term-k">Playing for</span><input id="stakes" value="${esc(s.stakes || '')}" maxlength="40" aria-label="What you are playing for"></div>
        </div>
        <p class="counts"><b>${cn.humans}</b> ${cn.humans === 1 ? 'person' : 'people'}${cn.ai ? ` · <b>${cn.ai}</b> computer-played` : ''} · <b>${cn.total}</b> at the table</p>
        <p class="lobby-note">${rs.ok ? `This table plays ${rs.days} ${rs.days === 1 ? 'day' : 'days'} and a finale, with ${rs.traitors} ${rs.traitors === 1 ? 'Traitor' : 'Traitors'}: about ${s.minutes || rs.minutes} minutes.` : esc(p.why || '')}</p>
        ${problem ? `<p class="lobby-err">${esc(problem)}</p>` : ''}
        <div class="lobby-go"><button class="btn primary" id="begin" ${p.canStart ? '' : 'disabled'}>Begin the season</button></div>
      </section>
      <aside class="invite"><p class="eyebrow">An invitation</p><h2>Take your seat</h2><div class="qr">${qr(joinUrl())}</div><p class="invite-how">Point your phone’s camera here</p><p class="invite-code"><span>Table</span><b>${esc(code)}</b></p><p class="invite-net ${W && W.live() ? 'ok' : ''}">${W && W.live() ? 'Connected to the house' : 'Connecting…'}</p>${K.wax()}</aside>
      <section class="lobby-players"><p class="eyebrow">${n ? 'Seated: confirmed by the house' : 'Waiting for the first guest'}</p>${lineup(list.map(x => ({ id: x.pid })), { h: n > 10 ? 11 : 14 })}</section></div>`, 'lobby');
  }
  /* in the lobby the cast list is the people who have joined */
  const lobbyCast = () => (pub().players || []).map(x => ({ id: x.pid, short: x.name, name: x.name, character: x.character }));

  /* ---------- pause ---------- */
  function pauseView() {
    const el = $('#tvPauseCard'), on = !!(V && pub().started && V.clock && !V.clock.running);
    document.body.classList.toggle('paused', on); el.hidden = !on; $('#tvPause').classList.toggle('off', on);
    if (!on) return;
    const ready = (V.pause && V.pause.ready) || {}, humans = (pub().players || []).filter(p => p.seat && (pub().alive || []).includes(p.seat));
    el.innerHTML = `<h1>Paused</h1><p>Nothing moves until the screen resumes: no clocks, no ballots, no letters.</p><p class="ready">${humans.map(p => `<span class="${ready[p.pid] ? 'on' : ''}">${esc(p.name)}</span>`).join('')}</p><p class="hint">Tap “Ready” on your phone when you are back. Press the pause button here to resume.</p>`;
  }

  function onView(v) {
    V = v; if (!v || v.error === 'gone' || v.member === false) { open(true); return; }
    if (!v.pub.started) { v.pub.cast = lobbyCast(); lobby(); $('#tvWait').innerHTML = ''; pauseView(); return; }
    if (lobbyKey) { lobbyKey = ''; AU.init(); AU.resume(); }
    fund(); pauseView();
    const wait = v.pub.waiting || []; $('#tvWait').innerHTML = wait.length ? `<span>${esc(v.pub.waitingFor || 'Waiting for')}</span> ${wait.map(pid => `<b>${esc(((v.pub.players || []).find(p => p.pid === pid) || {}).name || '?')}</b>`).join(' ')}` : '';
    if (missionView && v.pub.m) try { missionView.update(v.pub.m.s); } catch (e) { console.error(e); }
  }
  async function open(fresh) {
    try {
      await LK.session();
      if (fresh || !code) { const r = await LK.api({ op: 'create', speed: SPEED }); if (!r.ok) throw new Error(r.error); code = r.code; try { localStorage.setItem('house-room', code); } catch (e) {} }
      if (W) W.stop();
      W = LK.watch(code, onView, () => { if (V && !pub().started) lobby(); $('#tvNet').textContent = W.live() ? 'Connected' : 'Connecting'; $('#tvNet').className = W.live() ? 'ok' : ''; });
      W.inline = true; W.onMission = m => { if (missionView) try { missionView.update(m.s); } catch (e) {} };
    } catch (e) {
      const why = { not_configured: 'This house is not connected to its server yet. Open the set-up page to see what is missing.', signin_off: 'Sign-in is switched off on the server. Open the set-up page to see how to turn it on.', offline: 'Cannot reach the server.' }[e.message] || 'Cannot reach the server (' + e.message + ').';
      setScene(`<div class="titlecard"><h1 class="long">Not connected</h1><p>${esc(why)}</p><p><a class="btn" href="setup">Open the set-up page</a></p></div>`, 'center');
    }
  }

  /* ---------- controls ---------- */
  const act = (op, more) => LK.api(Object.assign({ op, code }, more || {}));
  document.addEventListener('click', async e => {
    const t = e.target.closest('button'); if (!t) return;
    const seg = t.closest('[data-set]');
    if (seg) { const k = seg.dataset.set, raw = t.dataset.v, val = raw === 'true' ? true : raw === 'false' ? false : isNaN(+raw) ? raw : +raw; const patch = { [k]: val, stakes: ($('#stakes') || {}).value }; if (k === 'mode' && val === 'mixed' && !(pub().settings || {}).ai) patch.ai = 2; await act('settings', { settings: patch }); W.pull(); return; }
    if (t.id === 'begin') { AU.init(); AU.resume(); t.disabled = true; problem = ''; await act('settings', { settings: { stakes: ($('#stakes') || {}).value } }); const r = await act('start', SEED ? { seed: SEED } : {}); if (!r.ok) { problem = r.why || 'The season could not start (' + r.error + ').'; lobbyKey = ''; } W.pull(); }
    else if (t.id === 'tvSkip') { await act('skip'); W.pull(); }
    else if (t.id === 'tvPause') { await act(V && V.clock && V.clock.running ? 'pause' : 'resume'); W.pull(); }
    else if (t.id === 'tvVoice') { voice = !voice; t.classList.toggle('off', !voice); if (!voice && window.speechSynthesis) speechSynthesis.cancel(); }
    else if (t.id === 'tvSound') { AU.mute(!AU.muted); t.classList.toggle('off', !!AU.muted); }
    else if (t.id === 'again') { await act('again'); lastSceneKey = ''; W.pull(); }
  });
  document.addEventListener('change', e => { if (e.target.id === 'stakes') act('settings', { settings: { stakes: e.target.value } }); });
  document.addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'n' || e.key === 'N') $('#tvSkip').click(); if (e.key === ' ') { e.preventDefault(); $('#tvPause').click(); } });
  let awake = 0; const stir = () => { document.body.classList.add('awake'); clearTimeout(awake); awake = setTimeout(() => document.body.classList.remove('awake'), 3200); };
  document.addEventListener('mousemove', stir); document.addEventListener('keydown', stir);

  BD.mount(document.querySelector('.tv'), { plate: 'exterior' });
  if (BD.preload) BD.preload(['hall', 'library', 'cloister', 'tableroom']);
  $('.tv-brand').innerHTML = K.svg() + '<span>' + esc(K.title()) + '</span>';
  try { code = (location.hash.match(/r=([A-Z]{4})/) || [])[1] || localStorage.getItem('house-room') || ''; } catch (e) {}
  open(false); requestAnimationFrame(frame);
  /* For the automated tests: what this page was sent, exactly. */
  window.__screen = { view: () => V, code: () => code, now: () => (W ? W.now() : 0), scene: () => scene };
})();
