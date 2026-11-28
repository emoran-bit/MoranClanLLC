/* House of Traitors: the conductor. It runs on the server and nowhere else.

   A season is its seed, its roster and the ordered list of what people did. replay() runs the real season director
   over that list on a game clock and returns three separate things:
     pub    what everyone may know (also what the television is given)
     stage  the television's cues: public words, scenes and results, each stamped with the moment it is shown
     mine   one private view per player, holding only what that seat is entitled to see
   Nothing else leaves this file. The season state itself (roles, ballots before they are read, council talk, shields)
   stays on the server.

   Time is a number of seconds on the room's game clock, which stops during a pause. Nothing here reads a wall clock
   or Math.random, so the same list of inputs always produces the same season. */
'use strict';
const C = require('./load');
const U = C.util, E = C.engine, A = C.agents, D = C.season, L = C.lines;

const SNAP_EVERY = 40;      /* mission moves between restart points */
const MARK = { suspect: 'I suspect', trust: 'I trust', name: 'Tonight’s name', offer: 'Offer a place', spare: 'Leave be' };
const hash = s => { let h = 2166136261; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
const sayFor = line => U.clamp(1.6 + String(line).length * 0.062, 2.4, 9);
const tidy = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n || 240);

/* The moderator: short cues, rules and verified results. It never speaks for a player. */
const MOD = {
  welcome: S => [`Welcome. ${S.order.length} of you sit at this table.`, `${S.settings.traitors === 1 ? 'One of you is a Traitor' : S.settings.traitors + ' of you are Traitors'}. The rest are Faithful.`, 'Your role is in a sealed letter on your phone. Keep your screen to yourself, all evening.'],
  sealed: () => ['The letters are read. Tell no one what yours said.'],
  breakfast: (S, i) => i.first ? ['Day one. Everyone is here.'] : i.murdered ? ['The Traitors met in the night.', `${E.name(S, i.murdered)} has been murdered.`] : ['The Traitors met in the night.', 'Nobody was murdered.'],
  talk: (before, mins) => [`${before ? 'Before the mission' : 'Before the Round Table'}: ${mins} to talk. The floor is yours.`],
  talkEnd: () => ['Time. Take your seats.'],
  table: () => ['The Round Table. Speak freely. One of you will be banished.'],
  vote: () => ['Discussion is closed. Seal your ballots.'],
  revote: () => ['A tie. Those who are tied sit out; the rest vote again.'],
  lots: () => ['Still tied. It is decided by lot.'],
  banished: (S, i) => [`${E.name(S, i.id)} has the most votes and is banished.`],
  night: () => ['Midnight. Everyone to their phone, in silence. Every phone has the same four tasks, and they take each of you the same time.'],
  done: () => ['The night is sealed. You will learn what happened at breakfast.'],
  finale: (S, i) => (i.murdered ? [`In the night, ${E.name(S, i.murdered)} was murdered.`] : ['Nobody was murdered in the night.']).concat(['This is the last day: one mission, then the fire.']),
  fire: () => ['The fire. Each of you chooses: end the game, or banish again.', 'The game ends only if every one of you chooses to end it. If a Traitor is still here when it ends, the Traitors take the fund.'],
  fireAgain: () => ['Not everyone chose to end it. You will banish again.'],
  end: (S, r) => r.reason === 'no_traitors' ? ['No Traitor remains. The Faithful have won.'] : r.side === 'F' ? ['There is no Traitor among you.', 'The Faithful have won.'] : ['A Traitor was among you at the end.', 'The Traitors take the fund.'],
  result: (S, rec) => [`${U.money(rec.fund)} of a possible ${U.money(rec.max)} added. The fund stands at ${U.money(S.fund)}.`],
  rest: mins => [`A break of ${mins} minutes. Phones down. Nothing in the game moves until you return.`]
};

/* opts: { room, seed, settings, players: [{ pid, name, character }], inputs: [{ seq, at, pid, op, d }], now, snap }
   Returns { pub, stage, mine, wake, snap, over, problems }. */
async function replay(opts) {
  const now = +opts.now || 0, players = {}, settings = Object.assign({ minutes: 0, difficulty: 1, stakes: '', ai: 0, recruit: false, takeover: false, breaks: true }, opts.settings || {});
  (opts.players || []).forEach(p => { players[p.pid] = p; });

  /* ---------- state: S is the season; K is everything else the conductor must remember between requests ---------- */
  let S, K, fresh = !opts.snap;
  if (opts.snap) { S = E.guard(E.restore(opts.snap.S)); K = JSON.parse(JSON.stringify(opts.snap.K)); }
  else {
    const list = Object.keys(players).map(pid => players[pid]);
    const size = list.length + (settings.ai | 0), rs = E.ruleset(size);
    S = E.guard(E.newSeason({ players: list.map(p => ({ pid: p.pid, name: p.name })), ai: settings.ai | 0, minutes: settings.minutes || rs.minutes, difficulty: settings.difficulty, seed: opts.seed, recruit: !!settings.recruit, takeover: !!settings.takeover }));
    K = { t: 0, seq: 0, used: 0, notes: {}, holds: {}, cues: [], base: {}, text: (opts.seed ^ 0x51ed270b) >>> 0, dice: (opts.seed ^ 0x2545f491) >>> 0, resume: null, shown: {}, mseq: 0 };
  }
  const text = C.rng(1), dice = C.rng(1); text.setState(K.text); dice.setState(K.dice);
  L.seed(text);

  let t = K.t, park = null, finished = false, failure = null, newSnap = null, used = K.used;
  K.got = K.got || {}; K.acks = K.acks || {};
  let prompts = {}, answers = {}, hooks = {}, waiting = null, night = null, stageHooks = null, mission = null, frozen = false, phase = K.phase || '';
  const got = K.got, acks = K.acks;
  const nm = id => E.name(S, id), who = id => E.who(S, id);
  const pidOf = seat => { const c = who(seat); return c && c.pid && S.control[c.pid] === seat ? c.pid : null; };
  const note = (pid, txt) => { if (!pid || !txt) return; (K.notes[pid] = K.notes[pid] || []).push({ day: S.day, text: txt }); if (K.notes[pid].length > 30) K.notes[pid].shift(); };

  /* ---------- the game clock ---------- */
  const parkOn = (deadline, meta) => new Promise(res => { park = Object.assign({ deadline, res }, meta || {}); });
  async function settle() { for (let i = 0; i < 50000 && !park && !finished && !failure; i++) await Promise.resolve(); if (!park && !finished && !failure) throw new Error('The season did not come to rest'); }
  async function release(why) { const p = park; park = null; p.res(why); await settle(); }
  async function advance(to) { while (park && park.deadline <= to && !finished && !failure) { t = Math.max(t, park.deadline); await release('time'); } t = Math.max(t, to); }
  const wait = (seconds, meta) => parkOn(t + Math.max(0, seconds), meta);

  /* ---------- the television's cues ---------- */
  const PERSIST = ['meta', 'music', 'amb', 'mood', 'plate', 'fund'];
  function fold(at) {
    /* Everything before the scene now showing is folded into one starting state, so the list stays short and a television that reloads can rebuild the picture. */
    let cut = -1; for (let i = 0; i < K.cues.length; i++) if (K.cues[i].t <= at && (K.cues[i].k === 'scene' || K.cues[i].k === 'card')) cut = i;
    if (cut <= 0) return;
    K.cues.slice(0, cut).forEach(c => { if (PERSIST.includes(c.k)) K.base[c.k] = c; if (c.k === 'clock') K.base.clock = c; if (c.k === 'clockoff') delete K.base.clock; });
    K.cues = K.cues.slice(cut);
  }
  /* show(list): put a run of cues on the television and wait until it has played. Numbers in the list are pauses in seconds. */
  async function show(list, meta) {
    fold(t); let at = t;
    [].concat(list).forEach(c => { if (c == null) return; if (typeof c === 'number') { at += c; return; } const q = Object.assign({ t: at }, c); if (q.k === 'meta') phase = q.text; K.cues.push(q); if (q.k === 'say') at += q.dur; });
    if (at > t) { const from = K.cues.length; const why = await parkOn(at, Object.assign({ skippable: true }, meta || {})); if (why === 'skip') K.cues.forEach(c => { if (c.t > t) c.t = t; }); void from; }
  }
  const cue = (k, o) => Object.assign({ k }, o || {});
  const say = lines => [].concat(lines).filter(Boolean).map(line => cue('say', { who: C.host.name, text: line, dur: sayFor(line) }));
  const card = (big, small, seconds, crest) => [cue('sfx', { name: 'reveal' }), cue('card', { big, small: small || '', crest: !!crest }), seconds || 2.8];
  const people = ids => ids.map(id => ({ id, out: (E.publicOut(S).find(o => o.id === id) || {}).how || null }));
  const dayLabel = () => S.day > S.settings.days ? 'Finale' : 'Day ' + S.day;

  /* ---------- prompts on phones ---------- */
  async function ask(seats, kind, make, o) {
    o = o || {};
    const key = kind + '-' + (++K.seq), want = {}, until = o.seconds ? t + o.seconds : null;
    seats.forEach(seat => { const pid = pidOf(seat); if (pid) { want[pid] = seat; prompts[pid] = Object.assign({ key, kind, buzz: !!o.all, until }, make(seat)); } });
    answers[key] = {}; if (o.onAnswer) hooks[key] = o.onAnswer;
    waiting = { key, want, label: o.label || 'Waiting for', quiet: !!o.quiet };
    if (Object.keys(want).length) await parkOn(until == null ? Infinity : until, { ask: key, skippable: true });
    delete hooks[key];
    const out = {};
    Object.keys(want).forEach(pid => { if (prompts[pid] && prompts[pid].key === key) delete prompts[pid]; out[want[pid]] = answers[key][pid] !== undefined ? answers[key][pid] : (o.def !== undefined ? o.def : null); });
    waiting = null;
    return out;
  }
  const allIn = key => waiting && waiting.key === key && Object.keys(waiting.want).every(pid => answers[key][pid] !== undefined);

  /* ---------- one input from one authenticated player ---------- */
  async function apply(inp) {
    const pid = inp.pid, d = inp.d || {};
    if (inp.op === 'skip') { if (park && park.skippable) await release('skip'); return; }
    if (!players[pid] || frozen) return;
    const seat = S.control[pid];
    if (inp.op === 'post' && seat) {
      const msg = { to: tidy(d.to, 40), text: tidy(d.text, 240), intent: d.intent && typeof d.intent === 'object' ? { kind: tidy(d.intent.kind, 20), x: d.intent.x ? tidy(d.intent.x, 40) : null } : null };
      const added = stageHooks && stageHooks.post ? (stageHooks.post(seat, msg) || []) : D.post(S, seat, msg);
      /* A computer-played contestant takes a few seconds to write back by day; at night every reply waits for the next delivery. */
      if (!night) added.forEach(e => { if (e && e.data && e.data.from !== seat && !E.isHuman(S, e.data.from)) K.holds[e.n] = t + 3.5 + dice() * 4.5; });
      return;
    }
    if (inp.op === 'm' && seat && mission && mission.seats.includes(seat) && mission.live) {
      const R = mission.def.rules;
      R.tick(mission.st, t);
      let res; try { res = R.input(mission.st, seat, d.action && typeof d.action === 'object' ? d.action : {}, t); } catch (e) { res = { ok: false, why: 'refused' }; }
      mission.last[pid] = { id: tidy(d.id, 24), ok: !!(res && res.ok), why: res && res.why ? tidy(res.why, 80) : '' };
      mission.n++;
      if (park && park.mission) { if (R.done(mission.st, t)) await release('done'); else { park.deadline = nextOf(mission); if (!mission.practice && mission.n % SNAP_EVERY === 0) snapshot(true); } }
      return;
    }
    if (inp.op !== 'input') return;
    const pr = prompts[pid]; if (!pr || pr.key !== d.key) return;
    if (pr.keep) {
      /* A ritual stage: the answer may change until the stage ends, and nothing anywhere shows that it was given. */
      if (!(pr.once && answers[pr.key][pid] !== undefined)) { answers[pr.key][pid] = d.value; if (hooks[pr.key]) hooks[pr.key](pid, d.value); }
      acks[pid] = { key: pr.key, n: +d.n || 0 }; return;
    }
    if (pr.kind === 'rt') { if (hooks.rt) hooks.rt(pid, d.value); delete prompts[pid]; got[pid] = pr.key; return; }
    answers[pr.key][pid] = d.value; got[pid] = pr.key; delete prompts[pid];
    if (hooks[pr.key]) hooks[pr.key](pid, d.value);
    if (park && park.ask === pr.key && allIn(pr.key)) await release('done');
  }

  /* ---------- restart points ---------- */
  function snapshot(mid) {
    K.t = t; K.used = used; K.phase = phase; K.text = text.state(); K.dice = dice.state();
    K.resume = mid && mission ? { id: mission.id, st: mission.st, seats: mission.seats, n: mission.n, o: mission.o, ends: mission.ends, practice: !!mission.practice } : null;
    fold(t);
    newSnap = { S: E.serialize(S), K: JSON.parse(JSON.stringify(K)), used, at: t, step: S.step };
    K.resume = null;
  }

  /* ---------- a shared-screen mission ---------- */
  const nextOf = m => { const n = m.def.rules.next(m.st); return Math.min(m.ends, n == null ? Infinity : Math.max(n, t)); };
  async function runShared(def, seats, o, resume) {
    const R = def.rules;
    mission = resume ? { id: def.id, def, st: resume.st, seats: resume.seats, n: resume.n, o: resume.o, ends: resume.ends, practice: resume.practice, last: {}, live: true }
      : { id: def.id, def, seats, n: 0, o, ends: t + o.seconds, practice: !!o.practice, last: {}, live: true,
          st: R.init({ seats: seats.map(id => ({ id, name: nm(id) })), seed: o.seed, difficulty: o.difficulty, assist: o.assist || {}, t0: t, seconds: o.seconds, max: o.max, practice: !!o.practice, shield: !!o.shield }) };
    const key = 'shared-' + (resume ? K.mseq : ++K.mseq) + (mission.practice ? 'p' : '');
    mission.seats.forEach(seat => { const pid = pidOf(seat); if (pid) prompts[pid] = { key, kind: 'shared', id: def.id, practice: mission.practice, until: mission.ends, buzz: !resume }; });
    for (;;) {
      R.tick(mission.st, t);
      if (R.done(mission.st, t) || t >= mission.ends) break;
      const why = await parkOn(nextOf(mission), { mission: true, skippable: true });
      if (why === 'skip') break;
    }
    R.tick(mission.st, t);
    const res = R.result(mission.st), m = mission;
    m.live = false;
    m.seats.forEach(seat => { const pid = pidOf(seat); if (pid && prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
    mission = null;
    return res;
  }

  /* ---------- the season, scene by scene ---------- */
  const io = {
    aborted: () => !!failure,
    async checkpoint() { if (!K.resume) snapshot(false); },
    async arrival() {
      await show([cue('meta', { text: 'Arrival' }), cue('music', { name: 'title' }), cue('amb', { name: 'rain' }), cue('mood', { name: 'night' }), cue('plate', { name: 'exterior' }), ...card('', 'A season begins', 3.6, true),
        cue('plate', { name: 'hall' }), cue('scene', { kind: 'lineup', ids: people(S.order) }), ...say(MOD.welcome(S))]);
      await ask(S.humans, 'role', () => ({}), { seconds: 120, label: 'Opening their letters', all: true });
      await show(say(MOD.sealed()));
    },
    async breakfast(S2, info) {
      const lines = MOD.breakfast(S, info);
      await show([cue('meta', { text: 'Day ' + S.day + ' · Breakfast' }), cue('music', { name: 'castle' }), cue('amb', { name: 'hall' }), cue('mood', { name: 'dawn' }), cue('plate', { name: 'hall' }), ...card('Day ' + S.day, 'Breakfast', 2.4),
        cue('scene', { kind: 'breakfast', ids: people(E.publicAlive(S)), pending: info.murdered ? 1 : 0 }), ...say(lines.slice(0, -1))]);
      /* The murder becomes public here, at the moment it is announced, and not a second before. */
      if (info.reveal) info.reveal();
      await show([info.murdered ? cue('sfx', { name: 'reveal' }) : null, info.murdered ? cue('mark', { id: info.murdered, cls: 'out', on: true }) : null, ...say(lines.slice(-1)), 1.5]);
    },
    async freeRoam(S2, o) {
      const morning = o.phase === 'morning', mins = o.seconds >= 90 ? Math.round(o.seconds / 60) + ' minutes' : Math.round(o.seconds) + ' seconds', ai = E.livingAI(S).length;
      await show([cue('meta', { text: 'Day ' + S.day + ' · ' + (morning ? 'Morning: time to talk' : 'Before the Round Table') }), cue('music', { name: 'quiet' }), cue('amb', { name: 'fire' }), cue('mood', { name: morning ? 'dawn' : 'night' }), cue('plate', { name: morning ? 'library' : 'cloister' }),
        cue('scene', { kind: 'talk', ids: people(S.alive), feed: ai > 0 }), ...say(MOD.talk(morning, mins)), cue('hush'), cue('clock', { seconds: o.seconds })]);
      /* A discussion window belongs to the people in the room. The moderator is silent. With computer-played contestants at the table, a few of their doings are noted. */
      const ticks = ai ? Math.max(2, Math.min(4, Math.round(o.seconds / 70))) : 1, each = o.seconds / ticks;
      for (let i = 0; i < ticks; i++) {
        if (ai) {
          const hs = U.shuffle(o.tick(), dice).slice(0, 2);
          E.livingHumans(S).forEach(seat => { if (dice() < 0.4) { const a = A.approach(S, seat); if (a) note(pidOf(seat), L.approach(S, a)); } });
          await show(hs.map(h => cue('feed', { text: L.overheard(S, h) })).concat([each]));
        } else await show([each]);
      }
      await show([cue('clockoff'), cue('sfx', { name: 'bell' }), ...say(MOD.talkEnd())]);
    },
    async playMission(S2, m) {
      const seats = E.livingHumans(S), def = C.shared.get(m.id), resume = K.resume && K.resume.id === m.id ? K.resume : null;
      K.resume = null;
      const label = dayLabel() + ' · Mission';
      if (!def || seats.length < ((def.players || {}).min || 1)) { await show([cue('meta', { text: label }), ...say(['No mission can be played with this table today.'])]); return null; }
      const secs = def.seconds || {}, play = Math.max(60, Math.min(m.seconds, secs.play || m.seconds));
      const seed = (S.seed ^ (S.day * 7919) ^ hash(def.id)) >>> 0, base = { seed, difficulty: m.difficulty, max: m.max, shield: !!m.shield };
      if (!resume) {
        const jobs = def.jobs ? def.jobs(seats.length) : [];
        await show([cue('meta', { text: label }), cue('music', { name: 'mission' }), cue('mood', { name: 'dawn' }), cue('plate', { name: 'cloister' }), ...card(def.title, def.tagline, 3),
          cue('scene', { kind: 'brief', title: def.title, tagline: def.tagline || '', brief: (def.briefFor ? def.briefFor({ shield: !!m.shield, practice: false }) : def.brief || []).slice(0, 5), jobs: jobs.slice(0, 6) }), Math.min(24, 8 + 3 * (def.brief || []).length)]);
        if (secs.practice) {
          await show([cue('scene', { kind: 'mission', id: def.id, practice: true }), cue('clock', { seconds: secs.practice })]);
          await runShared(def, seats, Object.assign({}, base, { seed: seed ^ 0x77, seconds: secs.practice, practice: true }));
          await show([cue('clockoff'), ...card('Now for the fund', def.title, 2.2)]);
        }
        await show([cue('scene', { kind: 'mission', id: def.id, practice: false }), cue('clock', { seconds: play })]);
      }
      const res = await runShared(def, seats, Object.assign({}, base, { seconds: play }), resume && !resume.practice ? resume : null);
      await show([cue('clockoff')]);
      return res;
    },
    async missionResult(S2, rec) {
      const top = rec.contributions.slice().sort((x, y) => y.value - x.value).slice(0, 8).map(c => ({ id: c.id, value: Math.round(U.clamp(c.value, 0, 1) * 100) / 100, note: tidy(c.note, 60) }));
      E.livingHumans(S).forEach(seat => { const v = E.viewFor(S, seat); if (v.shield) note(pidOf(seat), 'You carry the shield. You cannot be murdered tonight.'); });
      await show([cue('fund', { value: S.fund }), cue('sfx', { name: rec.success ? 'success' : 'fail' }), cue('scene', { kind: 'result', fund: rec.fund, max: rec.max, success: !!rec.success, summary: tidy(rec.summary, 160), facts: ((rec.detail && rec.detail.facts) || []).slice(0, 4).map(f => tidy(f, 90)), rows: top }), ...say(MOD.result(S, rec)), 2]);
    },
    async roundTable(S2, tb) {
      const fire = !!tb.fire, ai = E.livingAI(S).length, total = tb.seconds * (fire ? 0.85 : 0.75);
      await show([cue('meta', { text: fire ? 'The fire' : 'Day ' + S.day + ' · The Round Table' }), cue('music', { name: 'roundtable' }), cue('amb', { name: 'fire' }), cue('mood', { name: 'ember' }), cue('plate', { name: fire ? 'exterior' : 'tableroom' }),
        ...(fire ? [] : card('The Round Table', 'One of you will be banished', 2.6)), cue('scene', { kind: 'table', ids: people(S.alive), fire }), ...say(fire ? MOD.fireAgain() : MOD.table()), cue('hush'),
        cue('mid', { who: 'The floor is open', line: 'Speak aloud. You may also point at one name from your phone: everyone will see it.' }), cue('clock', { seconds: total })]);
      const humans = E.livingHumans(S), key = 'rt-' + (++K.seq), ends = t + total;
      humans.forEach(seat => { const pid = pidOf(seat); if (pid) prompts[pid] = { key, kind: 'rt', buzz: true, until: ends, candidates: S.alive.filter(x => x !== seat) }; });
      const pointed = [];
      hooks.rt = (pid, value) => { const seat = S.control[pid]; if (!seat || !E.isAlive(S, seat) || !E.isAlive(S, value) || seat === value) return; const st = tb.human(seat, 'accuse', value, { k: 'gut' }); pointed.push({ from: seat, to: st.target, t }); K.cues.push({ t, k: 'point', from: seat, to: st.target, kind: 'hostile', line: nm(seat) + ' points at ' + nm(st.target) + '.' }); };
      /* The people talk. Computer-played contestants, when there are any, say a few short things and leave the rest of the time to the room. */
      const turns = ai ? Math.min(tb.statements, Math.max(1, Math.round(ai / 2)), 4) : 0, gap = turns ? total / (turns + 1) : total;
      for (let n = 0; n < turns && t < ends - 6; n++) {
        await show([Math.max(3, gap - 6)]);
        const st = tb.next();
        if (st && st.act !== 'pass') { const line = L.rt(S, st); await show([cue('speak', { id: st.speaker, to: st.target || null, kind: { accuse: 'hostile', pile: 'hostile', counter: 'hostile', bus: 'hostile', defend_other: 'support', question: 'query' }[st.act] || null, line }), Math.min(8, sayFor(line))]); }
      }
      if (ends > t) await show([cue('clear'), cue('mid', { who: 'The floor is open', line: 'Speak aloud. You may also point at one name from your phone: everyone will see it.' }), ends - t]);
      delete hooks.rt; humans.forEach(seat => { const pid = pidOf(seat); if (pid && prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
      await show([cue('clockoff'), cue('clear')]);
    },
    async ballots(S2, o) {
      await show([...say(o.revote ? MOD.revote() : MOD.vote()), cue('sfx', { name: 'quill' }), cue('mid', { who: 'The ballot', line: 'Choose one name on your phone and seal it. Nobody sees it until it is read.' }), cue('clock', { seconds: 75 })]);
      const res = await ask(o.voters, 'ballot', seat => ({ candidates: o.candidates.filter(c => c !== seat), revote: !!o.revote }), { seconds: 75, label: 'Still to seal a ballot', all: true });
      /* Only a name that was on that player's ballot paper counts. Anything else is an abstention, never a guess. */
      Object.keys(res).forEach(seat => { if (res[seat] != null && !(typeof res[seat] === 'string' && o.candidates.includes(res[seat]) && res[seat] !== seat)) res[seat] = null; });
      await show([cue('clockoff')]);
      return res;
    },
    async voteReveal(S2, rec) {
      const fire = S.day > S.settings.days, pace = U.clamp(26 / Math.max(1, rec.ballots.length), 1, 2.3), tally = {}, list = [cue('meta', { text: (fire ? 'The fire' : 'Day ' + S.day) + ' · The votes' }), cue('scene', { kind: 'table', ids: people(S.alive), fire }), 0.8];
      const silent = rec.candidates ? S.alive.filter(v => !rec.ballots.some(b => b.voter === v) && E.isHuman(S, v) && (rec.round.indexOf('revote') < 0 || !rec.candidates.includes(v))) : [];
      rec.ballots.forEach(b => { tally[b.target] = (tally[b.target] || 0) + 1; const top = Math.max(...Object.keys(tally).map(k => tally[k])); list.push(cue('vote', { voter: b.voter, target: b.target, n: tally[b.target], lead: Object.keys(tally).filter(k => tally[k] === top) }), pace); });
      if (silent.length) list.push(cue('mid', { who: 'No ballot from', name: U.list(silent.map(nm)), small: true }), 2);
      list.push(cue('clear'), rec.banished ? cue('mid', { who: 'The most votes', name: nm(rec.banished), target: rec.banished }) : cue('mid', { who: 'A tie between', name: U.list(rec.tie.map(nm)), small: true }), 2.6);
      await show(list);
    },
    async banishment(S2, info) {
      await show([...(info.byLots ? say(MOD.lots()) : []), cue('scene', { kind: 'banish', id: info.id }), cue('mood', { veil: 0.86 }), ...say(MOD.banished(S, info)), cue('hush'), cue('sfx', { name: 'heartbeat' }), 2.4]);
      await show([cue('verdict', { text: info.role === 'T' ? 'A Traitor' : info.role === 'F' ? 'Faithful' : 'Gone, without a word', role: info.role || null }), cue('sfx', { name: info.role === 'T' ? 'success' : info.role === 'F' ? 'fail' : 'door' }), 3.2, cue('mark', { id: info.id, cls: 'out', on: true }), 1.6]);
    },

    /* The Midnight ritual: four stages of equal length for every player, one clock on the television, and no sign of who is doing what. */
    async midnightBegin(S2, o) {
      const humans = E.livingHumans(S), per = humans.length ? o.seconds / o.stages : 1;
      night = { from: o.from, gate: S.log.length, stage: 0, stages: o.stages, per, people: humans };
      await show([cue('meta', { text: 'Day ' + S.day + ' · Midnight' }), cue('music', { name: 'night' }), cue('amb', { name: 'wind' }), cue('mood', { name: 'night' }), cue('plate', { name: 'exterior' }), ...card('Midnight', 'To your phones, in silence', 3),
        cue('scene', { kind: 'midnight', stages: L.stages, per }), cue('mood', { veil: 0.2 }), ...say(MOD.night()), cue('hush')]);
    },
    async midnightStage(S2, n, make, hk) {
      hk = hk || {};
      const key = 'night-' + (++K.seq), per = night.per, ends = t + per, want = {};
      night.stage = n; night.gate = S.log.length;
      K.cues.push({ t, k: 'night', stage: n, ends, all: t + per * (night.stages - n + 1) });
      night.people.forEach(seat => {
        const pid = pidOf(seat); if (!pid) return;
        const p = make(seat) || {}, base = { key, kind: 'night', keep: true, once: n === 4, buzz: true, stage: n, stages: night.stages, title: L.stages[n - 1], seconds: per, until: ends };
        if (n === 1 || n === 3) Object.assign(base, { candidates: p.candidates || [], labels: (p.kinds || []).map(k => MARK[k] || k), max: p.max || 3, now: p.now || null, thread: p.thread || null });
        if (n === 2) base.pages = pagesFor(seat);
        if (n === 4) base.text = p.text || 'Is everything in order?';
        want[pid] = seat; prompts[pid] = base;
      });
      answers[key] = {}; stageHooks = hk;
      hooks[key] = (pid, value) => { if ((n === 1 || n === 3) && hk.change && S.control[pid]) hk.change(S.control[pid], value); };
      waiting = { key, want, label: '', quiet: true };
      /* The stage lasts exactly as long for everyone. Post is delivered to every phone together at each quarter. */
      for (let k = 1; k <= 4; k++) { const why = await wait(Math.max(0, ends - per * (4 - k) / 4 - t), { skippable: true }); if (hk.tick) hk.tick(k / 4); night.gate = S.log.length; if (why === 'skip') break; }
      const out = {};
      Object.keys(want).forEach(pid => { out[want[pid]] = answers[key][pid] !== undefined ? answers[key][pid] : null; if (prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
      delete hooks[key]; stageHooks = null; waiting = null;
      return out;
    },
    async midnightEnd(S2, o) {
      const key = 'nightend-' + (++K.seq), want = {};
      night.gate = Infinity; night.stage = night.stages + 1;
      Object.keys(o.notes).forEach(seat => { const pid = pidOf(seat); if (!pid) return; note(pid, o.notes[seat]); want[pid] = seat; prompts[pid] = { key, kind: 'nightend', buzz: true, text: o.notes[seat] }; });
      await show([cue('night', { stage: night.stages + 1, ends: t, all: t }), cue('card', { big: 'The night is sealed', small: 'What was decided, you will learn at breakfast.' }), cue('mood', { veil: 0.3 }), ...say(MOD.done()), Object.keys(want).length ? 6 : 1]);
      Object.keys(want).forEach(pid => { if (prompts[pid] && prompts[pid].key === key) delete prompts[pid]; });
      night = null;
    },

    async intermission() {
      /* A comfort break. Nothing in the competition moves: no post, no prompts, no clocks but this one. */
      const secs = U.clamp(Math.round(E.budget(S, 'intermission')), 120, 600);
      frozen = true;
      await show([cue('meta', { text: 'A break' }), cue('music', { name: 'title' }), cue('plate', { name: 'library' }), ...card('A break', 'Phones down. The game resumes together.', 2), ...say(MOD.rest(Math.round(secs / 60))), cue('clock', { seconds: secs }), secs, cue('clockoff')]);
      frozen = false;
    },
    async finaleIntro(S2, info) {
      const lines = MOD.finale(S, info);
      await show([cue('meta', { text: 'Finale' }), cue('music', { name: 'finale' }), cue('mood', { name: 'night' }), cue('plate', { name: 'hall' }), ...card('The Finale', (E.publicAlive(S).length - (info.murdered ? 1 : 0)) + ' remain', 3),
        cue('scene', { kind: 'breakfast', ids: people(E.publicAlive(S)), pending: info.murdered ? 1 : 0 })]);
      if (info.reveal) info.reveal();
      await show([info.murdered ? cue('sfx', { name: 'reveal' }) : null, info.murdered ? cue('mark', { id: info.murdered, cls: 'out', on: true }) : null, ...say(lines)]);
    },
    async fireIntro() { await show([cue('meta', { text: 'The fire' }), cue('music', { name: 'finale' }), cue('amb', { name: 'fire' }), cue('sfx', { name: 'flame' }), cue('mood', { name: 'ember' }), cue('plate', { name: 'exterior' }), ...card('The Fire', 'End it, or banish again', 2.8), cue('scene', { kind: 'table', ids: people(S.alive), fire: true }), ...say(MOD.fire())]); },
    async fireChoices(S2, o) {
      await show([cue('mid', { who: 'The fire', line: 'End the game, or banish again? Choose on your phones.' }), cue('clock', { seconds: 60 })]);
      const res = await ask(o.humans, 'fire', () => ({ round: o.round }), { seconds: 60, label: 'Still deciding', all: true });
      await show([cue('clockoff')]);
      return res;
    },
    async fireReveal(S2, info) {
      const list = [cue('scene', { kind: 'table', ids: people(S.alive), fire: true }), 0.6];
      info.choices.forEach(c => { const txt = c.choice === 'end' ? 'End the game' : c.choice === 'banish' ? 'Banish again' : 'No answer'; list.push(cue('choice', { id: c.id, text: txt, tag: c.choice === 'end' ? 'End' : c.choice === 'banish' ? 'Banish' : 'No answer' }), 1.9); });
      list.push(cue('clear'), 1.5);
      await show(list);
    },
    async ending(S2, r) {
      await show([cue('meta', { text: 'The end' }), cue('music', { name: 'finale' }), cue('hush'), cue('plate', { name: 'exterior' }), cue('mood', { name: 'dawn' }), ...card(r.side === 'F' ? 'The Faithful win' : 'The Traitors win', '', 3.6),
        cue('scene', { kind: 'ending', side: r.side, fund: r.fund, share: r.share, winners: people(r.winners), stakes: tidy(settings.stakes, 40) }), ...say(MOD.end(S, r)), 5]);
    },
    async directorsCut(S2, recap) {
      /* The recap is built only from what the game recorded: roles, ballots, the night's decisions, mission results and sealed predictions. */
      const role = id => recap.traitorHistory.some(h => h.id === id) ? 'T' : 'F';
      const acc = S.order.filter(id => recap.accuracy[id].total).map(id => ({ id, right: recap.accuracy[id].right, total: recap.accuracy[id].total })).sort((x, y) => y.right / y.total - x.right / x.total).slice(0, 6);
      const seers = {}; (recap.predictions || []).forEach(p => { const s = seers[p.id] = seers[p.id] || { id: p.id, right: 0, total: 0 }; s.total++; if (p.right) s.right++; });
      await show([cue('meta', { text: 'What happened' }), cue('music', { name: 'castle' }), cue('hush'), cue('mood', { name: 'night' }), cue('plate', { name: 'library' }),
        cue('scene', { kind: 'cut', cast: S.order.map(id => ({ id, tag: role(id) === 'T' ? (recap.traitorHistory.find(h => h.id === id).from === 'start' ? 'Traitor' : 'Recruited') : 'Faithful', t: role(id) === 'T' })),
          timeline: recap.timeline.map(x => ({ day: x.day > S.settings.days ? 'Finale' : 'Day ' + x.day, text: x.text })), acc, seers: Object.keys(seers).map(k => seers[k]).sort((x, y) => y.right - x.right) })]);
      prompts = {}; finished = 'cut';
      await parkOn(Infinity, {});
    },
    async eliminated(S2, o) {
      if (!o.canTakeover) return 'spectate';
      const res = await ask([o.id], 'out', () => ({ how: o.how, canTakeover: true }), { seconds: 40, def: 'spectate', label: 'Deciding what comes next' });
      return res[o.id] || 'spectate';
    },
    async takeover(S2, o) {
      const c = who(o.id), pid = c.pid;
      note(pid, `You return as ${c.name}, ${c.job.toLowerCase()}. You know only what ${c.short} knows. Open your sealed letter to read your role.`);
      o.entries.forEach(e => note(pid, e.text));
      await show(say([`${c.playedBy} returns, and now plays ${c.name}.`]));
    }
  };

  /* ---------- what each device is given ---------- */
  function pagesFor(seat) {
    const v = E.viewFor(S, seat), out = [];
    v.events.forEach(e => { if (e.n < night.from || e.data.from === seat) return; if (e.type === 'file') out.push({ from: 'The house record', text: e.data.text }); else if (e.type === 'letter') out.push({ from: nm(e.data.from), text: e.data.text }); else if (e.type === 'council' && !e.data.decided) out.push({ from: e.data.from === 'host' ? 'The house' : nm(e.data.from), text: e.data.text || (e.data.kind === 'recruit' ? `I would offer ${nm(e.data.target)} a place.` : `I name ${nm(e.data.target)}.`) }); });
    return out.length ? out : [{ from: 'The house record', text: 'No post has come for you tonight. Use the quiet: think over who voted with whom, and what you believe.' }];
  }
  function line(e, seat) {
    const d = e.data, f = d.from === 'host' ? 'host' : d.from || 'host';
    if (e.type === 'council' && d.decided) return { n: e.n, f: 'host', t: d.kind === 'recruit' ? `It is decided. ${nm(d.target)} is offered a place.` : d.kind === 'murder' ? `It is decided: ${nm(d.target)}.` : 'It is decided: nobody tonight.' };
    if (e.type === 'council' && d.mark) return f === seat ? null : { n: e.n, f, t: d.kind === 'recruit' ? `I would offer ${nm(d.target)} a place.` : `I name ${nm(d.target)}.` };
    return { n: e.n, f: e.type === 'file' ? 'host' : f, t: d.text || '', d: e.day };
  }
  function threadsFor(seat, v) {
    const out = {}, gate = night ? night.gate : Infinity;
    v.events.forEach(e => {
      if (e.type !== 'letter' && e.type !== 'council' && e.type !== 'file' && e.type !== 'confess') return;
      const own = e.data.from === seat;
      if (!own && (e.n >= gate || (K.holds[e.n] || 0) > t)) return;
      const id = e.type === 'letter' ? (own ? e.data.to : e.data.from) : 'room';
      const ln = line(e, seat); if (ln) (out[id] = out[id] || []).push(ln);
    });
    Object.keys(out).forEach(k => { if (out[k].length > 40) out[k] = out[k].slice(-40); });
    return out;
  }
  function castOf() { return S.cast.map(c => ({ id: c.id, name: c.name, short: c.short, job: c.isHuman ? '' : c.job, ai: !c.isHuman, playedBy: c.playedBy || null, character: c.pid && players[c.pid] ? players[c.pid].character || null : null, portrait: c.portrait })); }
  function buildPub() {
    const pv = E.publicView(S);
    return { started: true, phase, day: S.day, days: S.settings.days, fund: S.fund, stakes: tidy(settings.stakes, 40), frozen, over: !!S.over,
      players: Object.keys(players).map(pid => ({ pid, name: players[pid].name, seat: S.control[pid] || null })),
      cast: castOf(), alive: pv.alive, out: pv.out.map(o => ({ id: o.id, how: o.how, role: o.role || null })),
      counts: { humans: S.humans.length, ai: S.order.length - Object.keys(players).length, total: S.order.length },
      waiting: waiting && !waiting.quiet ? Object.keys(waiting.want).filter(pid => answers[waiting.key][pid] === undefined) : [], waitingFor: waiting && !waiting.quiet ? waiting.label : '',
      m: mission && mission.live ? Object.assign({ id: mission.id, practice: mission.practice, ends: mission.ends }, { s: mission.def.rules.pub(mission.st, t) }) : null };
  }
  function buildMine(pid) {
    const m = { prompt: prompts[pid] || null, got: got[pid] || null, ack: acks[pid] || null, notes: (K.notes[pid] || []).slice(-14), seat: null };
    if (S.control[pid]) {
      const seat = S.control[pid], v = E.viewFor(S, seat), c = who(seat);
      Object.assign(m, { seat, name: c.short, job: c.isHuman ? '' : c.job, bio: c.playedBy ? c.bio : '', role: v.role, fellows: v.fellows.map(nm), shield: v.shield, alive: v.alive.includes(seat), threads: threadsFor(seat, v) });
      if (mission && mission.live && mission.seats.includes(seat)) m.m = { s: mission.def.rules.priv(mission.st, seat, t), last: mission.last[pid] || null };
    } else m.watching = true;
    return m;
  }

  /* ---------- run ---------- */
  D.run(S, io).then(() => { finished = finished || 'end'; }, e => { failure = e; });
  if (fresh) await settle(); else await settle();
  const inputs = (opts.inputs || []).slice().sort((a, b) => a.seq - b.seq);
  for (const inp of inputs) {
    if (failure) break;
    if (inp.seq <= K.used) continue;
    await advance(Math.max(t, +inp.at || 0));
    used = inp.seq;
    await apply(inp);
  }
  if (!failure) await advance(Math.max(t, now));
  L.seed(null);
  if (failure) throw failure;

  fold(t);
  const holds = Object.keys(K.holds).map(k => K.holds[k]).filter(x => x > t);
  const wake = Math.min(park ? park.deadline : Infinity, holds.length ? Math.min(...holds) : Infinity);
  const mine = {}; Object.keys(players).forEach(pid => { mine[pid] = buildMine(pid); });
  return { pub: buildPub(), stage: { base: K.base, cues: K.cues.slice() }, mine, wake: isFinite(wake) ? wake : null, snap: newSnap, used, over: !!S.over, cut: finished === 'cut', at: t, state: opts.debug ? S : undefined };
}

module.exports = { replay, MOD };
