/* The Castle: the rules engine.
   Deterministic and seeded. It owns the season state, every rule outcome, the pacing budgets, the event log
   and the two functions that decide who may know what: knowledge(S, id) and viewFor(S, id).
   It runs unchanged in the browser and in Node. The director (season.js) drives it; agents decide inside it only through views. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util;
  const E = C.engine = {};

  E.MAX_FUND = 250000;
  E.DAYS = 6;
  E.MISSION_MAX = 35000;
  E.FINALE_MAX = 40000;
  /* Seconds per step in the default 240-minute season. They sum to 14,400. */
  E.BASE = { arrival: 720, breakfast: 120, morning: 300, mission: 600, strategy: 300, roundtable: 300, night: 240, intermission: 600, finale_mission: 900, fire: 600, cut: 420 };
  /* The Midnight ritual: four synchronised stages, the same length for every player whatever their role. */
  E.NIGHT_STAGES = 4;
  E.NIGHT_MIN = 96;
  E.DAILY_POOL = ['maze', 'vault', 'gallery', 'cipher', 'clockwork', 'chests'];

  /* ---------- season set-up ---------- */
  /* One day is one banishment and one night. The number of days is set by the table: 5 to 7 contestants play one day, then two more
     contestants add a day, to six days at sixteen. The finale begins with three to five still in the game. */
  E.MIN_TABLE = 5;
  E.MAX_TABLE = 16;
  E.daysFor = size => U.clamp(Math.floor((size - 4) / 2), 1, 6);
  E.traitorsFor = size => Math.max(1, Math.round(size * 3 / 16));
  /* What a table of this size will play, for the host to see before starting. */
  E.ruleset = function (size) {
    const days = E.daysFor(size), traitors = E.traitorsFor(size);
    return { size, ok: size >= E.MIN_TABLE && size <= E.MAX_TABLE, min: E.MIN_TABLE, max: E.MAX_TABLE, days, traitors, finalists: size - 2 * days, minutes: 20 + days * 30 + 25 };
  };
  E.newSeason = function (opts) {
    opts = opts || {};
    const seed = (opts.seed >>> 0) || (Math.floor(Math.random() * 4294967295) + 1);
    const rng = C.rng(seed);
    /* players: [{ pid, name, portrait }] are the humans. A bare `humans` count makes test players. */
    let players = opts.players || U.range(opts.humans == null ? 1 : opts.humans).map(i => ({ pid: 'p' + (i + 1), name: opts.playerName && i === 0 ? opts.playerName : 'Player ' + (i + 1) }));
    /* The table is the people who joined plus exactly the number of computer-played contestants the host asked for. `size` is the old way of asking and fills the table up. */
    const size = opts.ai != null ? players.length + Math.max(0, opts.ai | 0) : Math.max(opts.size || 16, players.length, 5), days = opts.days || E.daysFor(size);
    const cast = U.shuffle(C.cast, rng).slice(0, Math.max(0, size - players.length)).map(c => Object.assign(JSON.parse(JSON.stringify(c)), { isHuman: false }));
    const control = {}, humans = [];
    players.forEach(p => {
      const name = String(p.name || 'Guest').trim().slice(0, 16) || 'Guest', id = 'h_' + p.pid;
      cast.push({ id, name, short: name.split(/\s+/)[0], age: null, job: 'Guest', voice: 'player', bio: '', tic: [], isHuman: true, pid: p.pid,
        traits: { si: .6, ei: .6, per: .6, dec: .6, loy: .6, par: .4, obs: .6, rea: .4, sp: .6, con: .4, imp: .4, risk: .5, gru: .5, conf: .6 },
        portrait: p.portrait || C.portraits.random(rng) });
      control[p.pid] = id; humans.push(id);
    });
    const order = U.shuffle(cast.map(c => c.id), rng);
    const pool = U.shuffle(E.DAILY_POOL, rng), plan = U.range(days).map(i => pool[i % pool.length]);
    const S = {
      v: 2, seed, rng,
      settings: { minutes: opts.minutes || 240, difficulty: opts.difficulty == null ? 1 : opts.difficulty, untimed: !!opts.untimed, rolePref: opts.rolePref || 'fate', days, traitors: opts.traitors || E.traitorsFor(order.length), revealOnBanish: true, revealInFinale: false,
        /* recruit: may the Traitors, or the house when none is left, offer a Faithful a place. Off: when the last Traitor is banished the Faithful have won. */
        recruit: opts.recruit == null ? true : !!opts.recruit, takeover: opts.takeover == null ? true : !!opts.takeover,
        /* How the Traitors' council decides. rule: 'majority' (most votes among those who voted) or 'unanimous' (all who voted must agree, else the tie rule).
           tie: 'senior' (the longest-serving living Traitor's choice among the tied) or 'lot'. empty: what happens if nobody votes, 'lot' or 'none'. */
        council: Object.assign({ rule: 'majority', tie: 'senior', empty: 'lot' }, opts.council || {}) },
      humans, control, pendingOut: [],
      cast, order, roles: {}, alive: order.slice(), out: [],
      day: 0, step: 0, steps: E.steps(days), over: false, result: null,
      fund: 0, missions: [], missionPlan: plan, shield: null,
      votes: [], nights: [], traitorHistory: [], recruitRefusals: [],
      log: [], journal: { notes: {}, marks: {}, entries: [] },
      clock: { elapsed: 0, planned: 0, extensions: {} },
      ai: null
    };
    E.assignRoles(S);
    E.log(S, 'season_start', 'public', { size: order.length, traitors: S.settings.traitors, days });
    return S;
  };

  E.assignRoles = function (S) {
    const ids = U.shuffle(S.order, S.rng), n = S.settings.traitors, pref = S.settings.rolePref, h = S.humans.length === 1 ? S.humans[0] : null;
    let traitors = ids.slice(0, n);
    if (h && pref === 'traitor' && !traitors.includes(h)) traitors[0] = h;
    if (h && pref === 'faithful' && traitors.includes(h)) traitors = traitors.filter(x => x !== h).concat(ids.filter(x => x !== h && !traitors.includes(x)).slice(0, 1));
    S.order.forEach(id => { S.roles[id] = traitors.includes(id) ? 'T' : 'F'; });
    traitors.forEach(id => S.traitorHistory.push({ id, from: 'start', day: 0 }));
    E.log(S, 'roles_drawn', 'secret', { traitors: traitors.slice() });
  };

  /* ---------- the order of play ---------- */
  E.steps = function (days) {
    days = days || E.DAYS;
    const s = [{ k: 'arrival', day: 0 }];
    for (let d = 1; d <= days; d++) {
      ['breakfast', 'morning', 'mission', 'strategy', 'roundtable', 'night'].forEach(k => s.push({ k, day: d }));
      if (d === 3 && days >= 5) s.push({ k: 'intermission', day: d });
    }
    s.push({ k: 'finale_mission', day: days + 1 }, { k: 'fire', day: days + 1 }, { k: 'cut', day: days + 1 });
    return s;
  };
  E.STEPS = E.steps(E.DAYS);

  /* ---------- small accessors ---------- */
  E.who = (S, id) => S.cast.find(c => c.id === id);
  E.name = (S, id) => { const c = E.who(S, id); return c ? c.short : '?'; };
  E.isAlive = (S, id) => S.alive.includes(id);
  E.living = S => S.alive.slice();
  E.isHuman = (S, id) => S.humans.includes(id);
  E.livingAI = S => S.alive.filter(id => !S.humans.includes(id));
  E.livingHumans = S => S.alive.filter(id => S.humans.includes(id));
  E.traitorsAlive = S => S.alive.filter(id => S.roles[id] === 'T');
  E.faithfulAlive = S => S.alive.filter(id => S.roles[id] === 'F');

  /* ---------- the event log: everything that happens, tagged with who may see it ----------
     vis: 'public' | 'traitors' | 'secret' | 'private:<id>' | 'room:<id,id,...>' (witnesses) */
  E.log = function (S, type, vis, data) {
    const e = { n: S.log.length, day: S.day, step: S.step, type, vis: vis || 'public', data: data || {} };
    S.log.push(e);
    return e;
  };
  E.canSee = function (S, id, e) {
    if (e.vis === 'public') return true;
    if (e.vis === 'secret') return false;
    if (e.vis === 'traitors') { const h = S.traitorHistory.find(x => x.id === id), o = S.out.find(x => x.id === id); return S.roles[id] === 'T' && !!h && e.n >= (h.since || 0) && (!o || o.n == null || e.n < o.n); }
    if (e.vis.startsWith('private:')) return e.vis.slice(8) === id;
    if (e.vis.startsWith('room:')) return e.vis.slice(5).split(',').includes(id);
    return false;
  };

  /* ---------- knowledge: the only way anyone, human or AI, learns a role ---------- */
  E.revealedRole = function (S, id) { const o = S.out.find(x => x.id === id); return o && o.roleShown && !o.hidden ? S.roles[id] : undefined; };
  /* A murder is decided at night and announced at breakfast. Until then the public lists show the victim as still in the game. */
  E.publicAlive = S => S.order.filter(id => S.alive.includes(id) || S.out.some(o => o.id === id && o.hidden));
  E.publicOut = S => S.out.filter(o => !o.hidden);
  E.revealNight = function (S) { let any = false; S.out.forEach(o => { if (o.hidden) { delete o.hidden; any = true; } }); return any; };
  E.knowledge = function (S, me) {
    const mine = S.roles[me], known = {};
    S.order.forEach(id => {
      const shown = E.revealedRole(S, id);
      if (id === me) known[id] = mine;
      else if (shown) known[id] = shown;
      else if (mine === 'T' && S.roles[id] === 'T') known[id] = 'T';
      else if (mine === 'T') known[id] = 'F';
    });
    return { me, role: mine, known, role_of: id => known[id], fellows: mine === 'T' ? S.alive.filter(id => id !== me && S.roles[id] === 'T') : [] };
  };
  /* Everything one seat is entitled to see. Screens and agents are built on this. */
  E.viewFor = function (S, me) {
    const k = E.knowledge(S, me);
    return {
      me, day: S.day, step: S.step, role: k.role, fellows: k.fellows, known: k.known,
      alive: E.publicAlive(S), out: E.publicOut(S).map(o => ({ id: o.id, how: o.how, day: o.day, role: o.roleShown ? S.roles[o.id] : null })),
      fund: S.fund, missions: S.missions.map(m => ({ day: m.day, id: m.id, fund: m.fund, max: m.max, summary: m.summary, contributions: m.contributions })),
      shield: S.shield && S.shield.holder === me ? true : false,
      votes: S.votes.map(v => ({ day: v.day, round: v.round, ballots: v.secret ? null : v.ballots.slice(), banished: v.banished, tie: v.tie })),
      events: S.log.filter(e => E.canSee(S, me, e))
    };
  };
  E.publicView = function (S) {
    return { day: S.day, step: S.step, alive: E.publicAlive(S), out: E.publicOut(S).map(o => ({ id: o.id, how: o.how, day: o.day, role: o.roleShown ? S.roles[o.id] : null })), fund: S.fund, events: S.log.filter(e => e.vis === 'public') };
  };

  /* ---------- pacing ---------- */
  E.totalSeconds = S => S.settings.minutes * 60;
  E.scale = S => E.totalSeconds(S) / U.sum(S.steps.map(st => E.BASE[st.k]));
  E.plannedThrough = function (S, stepIndex) { let t = 0; for (let i = 0; i < stepIndex; i++) t += E.BASE[S.steps[i].k] * E.scale(S); return t; };
  /* Seconds allowed for the step about to start, after catch-up. Missions and votes are never shortened. */
  E.budget = function (S, k) {
    const f = E.scale(S); let b = E.BASE[k] * f;
    if (k === 'mission' || k === 'finale_mission') return Math.max(k === 'mission' ? 240 : 360, b);
    if (k === 'night') return Math.max(E.NIGHT_MIN, b);
    if (k === 'morning' || k === 'strategy') {
      const behind = S.clock.elapsed - E.plannedThrough(S, S.step);
      if (behind > 0.05 * E.totalSeconds(S)) { let rest = 0; for (let i = S.step; i < S.steps.length; i++) if (S.steps[i].k === 'morning' || S.steps[i].k === 'strategy') rest += E.BASE[S.steps[i].k] * f; b *= U.clamp(1 - behind / Math.max(1, rest), 0.6, 1); }
    }
    return Math.max(20, b);
  };
  /* Play time inside a mission: the step budget less the host's introduction and the results. Never under 2.5 minutes. */
  E.missionSeconds = function (S, k) { return Math.round(Math.max(150, E.budget(S, k) - 90 * Math.max(0.5, E.scale(S)))); };
  E.canExtend = function (S) { return (S.clock.extensions[S.day] || 0) < 3; };
  E.extend = function (S) { if (!E.canExtend(S)) return false; S.clock.extensions[S.day] = (S.clock.extensions[S.day] || 0) + 1; return true; };

  /* ---------- missions ---------- */
  E.missionFor = function (S, day) {
    /* Shared-screen missions, when any are installed, are what a season plays. */
    const shared = C.shared ? C.shared.list().filter(d => !d.finaleOnly).map(d => d.id) : [];
    if (shared.length) return shared[(day - 1 + (S.seed % shared.length)) % shared.length];
    return day > S.settings.days ? 'finale' : S.missionPlan[(day - 1) % S.missionPlan.length];
  };
  E.team = function (S, missionId) {
    return S.alive.map(id => { const c = E.who(S, id), a = C.missionAbility(c.traits, missionId); return { id, name: c.short, initials: c.short.slice(0, 2), skill: a.skill, nerve: a.nerve, isHuman: S.humans.includes(id) }; });
  };
  E.applyMission = function (S, missionId, result, max) {
    const fund = U.clamp(Math.round(result.fund / 100) * 100, 0, max);
    S.fund = Math.min(E.MAX_FUND, S.fund + fund);
    const rec = { day: S.day, id: missionId, fund, max, success: !!result.success, score: result.score, shieldTo: result.shield && E.isAlive(S, result.shield) ? result.shield : null, contributions: result.contributions || [], summary: result.summary || '', detail: result.detail || {} };
    S.missions.push(rec);
    E.log(S, 'mission', 'public', { id: missionId, fund, max, success: rec.success, summary: rec.summary, contributions: rec.contributions });
    if (rec.shieldTo) { S.shield = { holder: rec.shieldTo, day: S.day }; E.log(S, 'shield_won', 'private:' + rec.shieldTo, { id: rec.shieldTo }); }
    return rec;
  };

  /* ---------- voting ---------- */
  E.tally = function (ballots) {
    const counts = {};
    ballots.forEach(b => { if (b.target) counts[b.target] = (counts[b.target] || 0) + 1; });
    const max = Math.max(0, ...Object.keys(counts).map(k => counts[k]));
    return { counts, max, top: Object.keys(counts).filter(k => counts[k] === max && max > 0) };
  };
  E.legalBallot = function (S, voter, target, candidates) { return E.isAlive(S, voter) && voter !== target && (candidates || S.alive).includes(target); };
  /* Record one round of ballots. Returns { banished } or { tie: [...] }. Illegal ballots are dropped (abstentions). */
  E.recordVote = function (S, round, ballots, candidates, secret) {
    const legal = ballots.filter(b => E.legalBallot(S, b.voter, b.target, candidates));
    const t = E.tally(legal), rec = { day: S.day, round, ballots: legal, candidates: (candidates || S.alive).slice(), counts: t.counts, banished: null, tie: null, secret: !!secret };
    if (t.top.length === 1) rec.banished = t.top[0]; else rec.tie = t.top.length ? t.top : (candidates || S.alive).slice();
    S.votes.push(rec);
    E.log(S, 'vote', 'public', { round, ballots: secret ? null : legal, counts: t.counts, banished: rec.banished, tie: rec.tie });
    return rec;
  };
  E.drawLots = function (S, ids) { const id = U.pick(ids, S.rng); E.log(S, 'lots', 'public', { among: ids.slice(), drawn: id }); return id; };

  /* ---------- leaving the game ---------- */
  E.banish = function (S, id, opts) {
    opts = opts || {};
    if (!E.isAlive(S, id)) throw new Error('Cannot banish someone who is not in the game');
    const show = opts.reveal == null ? S.settings.revealOnBanish : opts.reveal;
    S.alive = S.alive.filter(x => x !== id);
    S.out.push({ id, how: 'banished', day: S.day, roleShown: !!show, n: S.log.length });
    if (S.shield && S.shield.holder === id) S.shield = null;
    E.log(S, 'banished', 'public', { id, role: show ? S.roles[id] : null });
    if (S.humans.includes(id)) S.pendingOut.push(id);
    return { id, role: show ? S.roles[id] : null };
  };
  E.murder = function (S, id) {
    if (!E.isAlive(S, id)) throw new Error('Cannot murder someone who is not in the game');
    if (S.roles[id] === 'T') throw new Error('Traitors cannot be murdered');
    S.alive = S.alive.filter(x => x !== id);
    S.out.push({ id, how: 'murdered', day: S.day, roleShown: true, hidden: true, n: S.log.length });
    E.log(S, 'murdered', 'secret', { id });
    if (S.humans.includes(id)) S.pendingOut.push(id);
  };

  /* ---------- the night ---------- */
  /* Recruiting is allowed only if a Traitor was banished today, at least 7 remain, and the new Traitor would leave Traitors under half. */
  E.canRecruit = function (S) {
    const lost = S.out.some(o => o.how === 'banished' && o.day === S.day && S.roles[o.id] === 'T');
    return lost && E.recruitSafe(S);
  };
  E.recruitSafe = function (S) { return S.settings.recruit !== false && S.alive.length >= 7 && (E.traitorsAlive(S).length + 1) * 2 < S.alive.length && S.day <= S.settings.days - 1; };
  E.murderTargets = S => E.faithfulAlive(S);
  /* decision: { kind: 'murder' | 'recruit' | 'none', target, votes, accepted } */
  E.resolveNight = function (S, decision) {
    const rec = { day: S.day, kind: decision.kind, target: decision.target || null, votes: decision.votes || [], outcome: 'none', talk: decision.talk || [] };
    if (decision.kind === 'murder' && decision.target) {
      if (S.roles[decision.target] === 'T' || !E.isAlive(S, decision.target)) throw new Error('Illegal murder target');
      if (S.shield && S.shield.holder === decision.target) rec.outcome = 'shielded';
      else { E.murder(S, decision.target); rec.outcome = 'murdered'; }
    } else if (decision.kind === 'recruit' && decision.target) {
      if (!E.recruitSafe(S) || S.roles[decision.target] !== 'F' || !E.isAlive(S, decision.target)) throw new Error('Illegal recruitment');
      if (decision.accepted) { S.roles[decision.target] = 'T'; S.traitorHistory.push({ id: decision.target, from: decision.by || 'recruit', day: S.day, since: S.log.length, aliveThen: S.alive.length, traitorsThen: E.traitorsAlive(S).length }); rec.outcome = 'recruited'; }
      else { S.recruitRefusals.push({ id: decision.target, day: S.day }); rec.outcome = 'refused'; }
    }
    S.nights.push(rec);
    E.log(S, 'night', 'traitors', { kind: rec.kind, target: rec.target, outcome: rec.outcome, votes: rec.votes });
    S.shield = null;
    return rec;
  };
  E.lastNight = S => S.nights.length ? S.nights[S.nights.length - 1] : null;
  /* The Traitors' council. votes: [{ voter, kind: 'murder' | 'recruit', target }], at most one per living Traitor (a later vote replaces an earlier one).
     Votes from anyone who is not a living Traitor, for anyone who cannot be chosen, or to recruit when recruiting is not allowed, are dropped as abstentions.
     Returns { kind, target, votes, how } and never fails: with no valid vote the settings decide between a target drawn by lot and a quiet night. */
  E.councilDecision = function (S, votes) {
    const rule = S.settings.council || { rule: 'majority', tie: 'senior', empty: 'lot' }, traitors = E.traitorsAlive(S), can = E.canRecruit(S);
    const recruitable = E.faithfulAlive(S).filter(b => !S.recruitRefusals.some(x => x.id === b)), last = {};
    (votes || []).forEach(v => { if (!v || !traitors.includes(v.voter)) return; const kind = v.kind === 'recruit' ? 'recruit' : 'murder'; if (kind === 'recruit' ? !(can && recruitable.includes(v.target)) : !E.murderTargets(S).includes(v.target)) return; last[v.voter] = { voter: v.voter, kind, target: v.target }; });
    const valid = traitors.filter(t => last[t]).map(t => last[t]);
    if (!valid.length) {
      const pool = E.murderTargets(S);
      if (rule.empty === 'none' || !pool.length || !traitors.length) return { kind: 'none', target: null, votes: [], how: 'empty' };
      return { kind: 'murder', target: U.pick(pool, S.rng), votes: [], how: 'lot' };
    }
    const count = {}; valid.forEach(v => { const k = v.kind + ':' + v.target; count[k] = (count[k] || 0) + 1; });
    const keys = Object.keys(count), max = Math.max(...keys.map(k => count[k])), top = keys.filter(k => count[k] === max);
    let key = top[0], how = 'majority';
    if (top.length > 1 || (rule.rule === 'unanimous' && keys.length > 1)) {
      const tied = rule.rule === 'unanimous' ? keys : top; how = 'tie';
      if (rule.tie === 'lot') key = U.pick(tied.slice().sort(), S.rng);
      else { key = tied.slice().sort()[0]; const senior = S.traitorHistory.map(h => h.id).filter(id => E.isAlive(S, id)); for (const id of senior) { const v = last[id]; if (v && tied.includes(v.kind + ':' + v.target)) { key = v.kind + ':' + v.target; break; } } }
    }
    const i = key.indexOf(':');
    return { kind: key.slice(0, i), target: key.slice(i + 1), votes: valid, how };
  };

  /* ---------- endings ---------- */
  E.checkCollapse = function (S) {
    /* The season ends at once only if no Faithful remain. Otherwise it runs to the fire. */
    if (!E.faithfulAlive(S).length && S.alive.length) return E.finish(S, 'no_faithful');
    /* With recruiting switched off, a table with no Traitor left has nothing more to find: the Faithful have won, and the season says so at once. */
    if (S.settings.recruit === false && !E.traitorsAlive(S).length && S.alive.length) return E.finish(S, 'no_traitors');
    return null;
  };
  E.finish = function (S, reason) {
    if (S.over) return S.result;
    const t = E.traitorsAlive(S), winners = t.length ? t : S.alive.slice(), side = t.length ? 'T' : 'F';
    const share = winners.length ? Math.floor(S.fund / winners.length) : 0;
    S.over = true;
    S.result = { reason, side, winners, share, fund: S.fund, finalists: S.alive.slice(), roles: Object.assign({}, S.roles) };
    S.out.forEach(o => { o.roleShown = true; delete o.hidden; });
    E.log(S, 'season_end', 'public', { reason, side, winners, share, fund: S.fund });
    return S.result;
  };

  /* ---------- invariants: used by tests after every step ---------- */
  E.check = function (S) {
    const errs = [], seen = new Set();
    S.alive.forEach(id => { if (seen.has(id)) errs.push('duplicate living ' + id); seen.add(id); });
    S.out.forEach(o => { if (seen.has(o.id)) errs.push('in and out ' + o.id); seen.add(o.id); });
    if (seen.size !== S.order.length) errs.push('lost a contestant: ' + seen.size + ' of ' + S.order.length);
    S.out.forEach(o => { if (o.how === 'murdered' && S.traitorHistory.some(h => h.id === o.id && h.day <= o.day)) errs.push('a Traitor was murdered: ' + o.id); });
    if (S.fund < 0 || S.fund > E.MAX_FUND) errs.push('fund out of range ' + S.fund);
    if (S.shield && !E.isAlive(S, S.shield.holder)) errs.push('shield held by someone out of the game');
    S.votes.forEach(v => v.ballots.forEach(b => { if (b.voter === b.target) errs.push('self vote by ' + b.voter); }));
    S.traitorHistory.forEach(h => { if (h.from !== 'start' && h.aliveThen != null && h.traitorsThen * 2 >= h.aliveThen) errs.push('recruitment made Traitors half the table or more'); });
    if (S.over) { const r = S.result; if (!r || !r.winners.length) errs.push('no winner'); else { const sides = new Set(r.winners.map(id => S.roles[id])); if (sides.size !== 1) errs.push('mixed winners'); if (r.side === 'F' && E.traitorsAlive(S).length) errs.push('Faithful win with a Traitor present'); } }
    return errs;
  };

  /* ---------- saving ---------- */
  E.serialize = function (S) { const o = Object.assign({}, S, { rng: S.rng.state(), roles: Object.assign({}, S.roles) }); return JSON.stringify(o); };
  E.restore = function (json) { const o = typeof json === 'string' ? JSON.parse(json) : json; const r = C.rng(1); r.setState(o.rng); o.rng = r; return o; };

  /* ---------- world physics and the tripwire ----------
     physicsRole is for the simulation of tells only (how a liar's nerves show), never for an agent's decision.
     guard(S) makes any read of S.roles from outside the engine throw, which is how the tests prove agents cannot peek. */
  E.physicsRole = (S, id) => S.roles[id];
  E.guard = function (S) {
    const real = S.roles;
    S.roles = new Proxy(real, { get(t, k) { if (!E._trusted && typeof k === 'string' && k in t) throw new Error('Role of ' + k + ' read outside the engine'); return t[k]; } });
    return S;
  };

  /* ---------- the Director's Cut: a recap built only from what was recorded ---------- */
  E.recap = function (S) {
    const nm = id => E.who(S, id).name;
    const timeline = [];
    S.log.forEach(e => {
      if (e.type === 'banished') timeline.push({ day: e.day, kind: 'banished', id: e.data.id, role: S.roles[e.data.id], text: nm(e.data.id) + ' was banished. ' + (S.traitorHistory.some(h => h.id === e.data.id) ? 'A Traitor.' : 'Faithful.') });
      if (e.type === 'night') {
        const d = e.data, who = d.target ? nm(d.target) : null;
        if (d.outcome === 'murdered') timeline.push({ day: e.day, kind: 'murder', id: d.target, text: 'The Traitors murdered ' + who + '.' });
        if (d.outcome === 'shielded') timeline.push({ day: e.day, kind: 'shield', id: d.target, text: 'The Traitors came for ' + who + ', and the shield held.' });
        if (d.outcome === 'recruited') timeline.push({ day: e.day, kind: 'recruit', id: d.target, text: who + ' accepted an offer and became a Traitor.' });
        if (d.outcome === 'refused') timeline.push({ day: e.day, kind: 'refused', id: d.target, text: who + ' was offered a place among the Traitors and refused.' });
      }
      if (e.type === 'mission') timeline.push({ day: e.day, kind: 'mission', text: e.data.summary + ' ' + U.money(e.data.fund) + ' of ' + U.money(e.data.max) + '.' });
    });
    const voteRows = S.votes.map(v => ({ day: v.day, round: v.round, banished: v.banished, ballots: v.ballots.map(b => ({ voter: b.voter, target: b.target, voterRole: S.roles[b.voter], targetRole: S.roles[b.target] })) }));
    const accuracy = {};
    S.order.forEach(id => { accuracy[id] = { right: 0, total: 0 }; });
    S.votes.forEach(v => v.ballots.forEach(b => { if (S.traitorHistory.some(h => h.id === b.voter && h.day <= v.day)) return; accuracy[b.voter].total++; if (S.traitorHistory.some(h => h.id === b.target && h.day <= v.day)) accuracy[b.voter].right++; }));
    /* Sealed predictions made in the Midnight ritual, with whether each was right. */
    const predictions = S.log.filter(e => e.type === 'prediction').map(e => ({ day: e.day, id: e.data.id, about: e.data.about, answer: e.data.answer, right: (S.traitorHistory.some(h => h.id === e.data.about && h.day <= e.day)) === (e.data.answer === 'yes') }));
    return { roles: Object.assign({}, S.roles), traitorHistory: S.traitorHistory.slice(), timeline, nights: S.nights.slice(), votes: voteRows, accuracy, predictions, result: S.result, secret: S.log.filter(e => e.vis !== 'public') };
  };

  /* Every engine function runs trusted; nothing else does. */
  E._trusted = false;
  Object.keys(E).forEach(k => {
    const fn = E[k];
    if (typeof fn !== 'function') return;
    E[k] = function () { const prev = E._trusted; E._trusted = true; try { return fn.apply(this, arguments); } finally { E._trusted = prev; } };
  });
})(typeof window !== 'undefined' ? window : globalThis);
