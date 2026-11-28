/* The Castle: the season director.
   Runs the steps of a season in order, asking the agents and the io adapter for decisions and applying them through the engine.
   The io adapter is the only thing that differs between a real game (a shared screen, phones, people) and a simulated season (bots).
   Any number of seats may be human. Every io method is async and resolves when the game may continue. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, E = C.engine, A = C.agents;
  const D = C.season = {};

  D.run = async function (S, io) {
    if (!S.ai) A.init(S);
    while (S.step < S.steps.length) {
      if (io.aborted && io.aborted()) return null;
      const st = S.steps[S.step];
      if (S.over && st.k !== 'cut') {
        if (!S.endingShown) { S.endingShown = true; await io.ending(S, S.result); }
        S.step++; continue;
      }
      S.day = st.day;
      await io.checkpoint(S, st);
      await D[st.k](S, io, st);
      S.step++;
    }
    await io.checkpoint(S, null);
    return S.result;
  };

  D.arrival = async function (S, io) { await io.arrival(S); };

  D.breakfast = async function (S, io) {
    A.newDay(S);
    const night = S.day > 1 ? E.lastNight(S) : null, murdered = night && night.outcome === 'murdered' ? night.target : null;
    E.log(S, 'breakfast', 'public', { murdered, first: S.day === 1 });
    if (murdered) A.onMurder(S, murdered);
    /* The murder becomes public at the breakfast ceremony, not before. The screen calls reveal() at the moment it is announced. */
    await io.breakfast(S, { murdered, first: S.day === 1, reveal: () => E.revealNight(S) });
    E.revealNight(S);
    await D.afterElimination(S, io);
  };

  D.morning = async function (S, io) { await io.freeRoam(S, { phase: 'morning', seconds: E.budget(S, 'morning'), tick: () => A.socialTick(S, 'morning') }); };
  D.strategy = async function (S, io) { await io.freeRoam(S, { phase: 'strategy', seconds: E.budget(S, 'strategy'), tick: () => A.socialTick(S, 'strategy') }); };

  async function mission(S, io, id, max, stepKey) {
    const def = (C.shared && C.shared.get(id)) || C.missions.get(id), shield = !!(def && def.shield) && stepKey === 'mission';
    let res = await io.playMission(S, { id, def, max, seconds: E.missionSeconds(S, stepKey), team: E.team(S, id), shield, difficulty: S.settings.difficulty });
    if (res && res.perHuman) res = A.combineMission(S, id, max, res.perHuman, shield);
    if (!res) res = { fund: 0, success: false, score: 0, contributions: [], summary: 'No mission was played.' };
    const rec = E.applyMission(S, id, res, max);
    A.onMission(S, rec);
    await io.missionResult(S, rec);
  }
  D.mission = async function (S, io) { await mission(S, io, E.missionFor(S, S.day), E.MISSION_MAX, 'mission'); };

  function table(S, seconds, fire) {
    return { seconds, fire: !!fire, statements: U.clamp(Math.round(seconds * 0.55 / 14), fire ? 2 : 3, 14), next: () => A.rtNext(S), human: (me, act, target, reason) => A.rtHuman(S, me, act, target, reason), pendingFor: id => A.rtPendingFor(S, id), heat: () => A.rtHeat(S) };
  }

  /* One banishment: ballots, a revote among the tied if needed, lots if still tied. */
  D.banishmentVote = async function (S, io, opts) {
    let candidates = S.alive.slice(), voters = S.alive.slice(), rec = null;
    for (let pass = 0; pass < 2; pass++) {
      const ballots = [], round = pass ? opts.round + '-revote' : opts.round, people = voters.filter(v => E.isHuman(S, v));
      voters.filter(v => !E.isHuman(S, v)).forEach(v => ballots.push({ voter: v, target: A.vote(S, v, candidates) }));
      if (people.length) {
        const got = (await io.ballots(S, { voters: people, candidates: candidates.slice(), round, revote: pass === 1 })) || {};
        people.forEach(v => { if (got[v]) ballots.push({ voter: v, target: got[v] }); });
      }
      ballots.sort((x, y) => S.order.indexOf(x.voter) - S.order.indexOf(y.voter));
      rec = E.recordVote(S, round, ballots, candidates, false);
      if (pass === 0) A.onVote(S, Object.assign({}, rec, { round: 'main' }));
      await io.voteReveal(S, rec);
      if (rec.banished) break;
      if (pass === 0) { candidates = rec.tie.slice(); voters = S.alive.filter(v => !candidates.includes(v)); if (!voters.length) break; }
    }
    const id = rec.banished || E.drawLots(S, rec.tie);
    const out = E.banish(S, id, { reveal: opts.reveal });
    A.onBanished(S, id, out.role, rec);
    await io.banishment(S, { id, role: out.role, byLots: !rec.banished, fire: !!opts.fire });
    await D.afterElimination(S, io);
    E.checkCollapse(S);
    return id;
  };

  D.roundtable = async function (S, io) {
    A.rtBegin(S);
    await io.roundTable(S, table(S, E.budget(S, 'roundtable'), false));
    await D.banishmentVote(S, io, { round: 'main', reveal: S.settings.revealOnBanish });
  };

  const lines = () => C.lines;
  const tidy = t => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 240);
  D.INTENTS = ['greet', 'smalltalk', 'ask_suspect', 'ask_about', 'accuse', 'vouch', 'ally', 'ask_vote', 'pact', 'ask_role'];

  /* A human writes a letter, at any hour. m: { to, text, intent: { kind, x } }. to is a contestant's id, or 'room' for the Sealed Room:
     the Traitors' council for a living Traitor, a private confessional for everyone else. Every player has both, so writing reveals nothing.
     An AI contestant understands the intent, not the free text, and writes back. Returns the entries added to the log. */
  D.post = function (S, me, m) {
    const L = lines(), out = [], text = tidy(m && m.text);
    if (!m || !E.isHuman(S, me) || !E.publicAlive(S).includes(me)) return out;
    if (m.to === 'room') {
      if (!text) return out;
      const council = E.isAlive(S, me) && E.knowledge(S, me).role === 'T';
      out.push(council ? E.log(S, 'council', 'traitors', { from: me, text }) : E.log(S, 'confess', 'private:' + me, { from: me, text }));
      return out;
    }
    if (m.to === me || !E.isAlive(S, m.to)) return out;
    const vis = 'room:' + me + ',' + m.to;
    if (E.isHuman(S, m.to)) { if (text) out.push(E.log(S, 'letter', vis, { from: me, to: m.to, text })); return out; }
    const kind = m.intent && D.INTENTS.includes(m.intent.kind) ? m.intent.kind : 'greet', x = m.intent && m.intent.x && E.isAlive(S, m.intent.x) && m.intent.x !== me ? m.intent.x : null, intent = { kind, x };
    out.push(E.log(S, 'letter', vis, { from: me, to: m.to, text: text || (L ? L.intent(S, intent) : kind), intent: kind, x }));
    const reply = A.talk(S, me, m.to, intent);
    out.push(E.log(S, 'letter', vis, { from: m.to, to: me, text: L ? L.reply(S, reply) : reply.act, act: reply.act, x: reply.x || null }));
    return out;
  };

  /* The Midnight ritual. Every living human, whatever their role, does the same four things for the same length of time:
     I marks names, II opens a letter, III writes back, IV sets a seal on one yes-or-no question.
     For a Faithful these are suspicions, a letter and the public record, a reply, and a sealed prediction.
     For a Traitor they are a nomination, the council's talk, the argument, and the seal on the council's decision.
     Someone offered a place among the Traitors is asked in stage IV, through the same question everyone else answers.
     Nothing decided here is shown to anyone until breakfast. */
  D.night = async function (S, io) {
    const L = lines(), seconds = E.budget(S, 'night'), people = E.livingHumans(S);
    const traitors = E.traitorsAlive(S), humanT = people.filter(p => traitors.includes(p)), onCouncil = id => humanT.includes(id);
    const can = traitors.length ? E.canRecruit(S) : false;
    const recruitable = () => E.faithfulAlive(S).filter(b => !S.recruitRefusals.some(x => x.id === b));
    const kinds = seat => onCouncil(seat) ? ['name', can ? 'offer' : 'spare'] : ['suspect', 'trust'];
    const voteOf = (seat, m) => {
      m = m || {}; const a = (m.a || []).filter(x => E.murderTargets(S).includes(x)), b = (m.b || []).filter(x => recruitable().includes(x));
      if (can && b.length) return { voter: seat, kind: 'recruit', target: b[0] };
      return a.length ? { voter: seat, kind: 'murder', target: a[0] } : null;
    };
    const firstOf = seat => ((marks[seat] || {}).a || []).find(x => x !== seat && E.isAlive(S, x)) || null;
    const marks = {}, votes = {}, pen = {};
    await io.midnightBegin(S, { seconds, stages: E.NIGHT_STAGES, from: S.log.length });

    /* I. Names. */
    const s1 = (await io.midnightStage(S, 1, seat => ({ candidates: S.alive.filter(x => x !== seat), kinds: kinds(seat), max: 3 }), {})) || {};
    people.forEach(p => { marks[p] = s1[p] && typeof s1[p] === 'object' ? s1[p] : {}; });
    const props = traitors.length ? A.turretProposals(S) : [];
    humanT.forEach(t => { const v = voteOf(t, marks[t]); if (v) votes[t] = v; });

    /* II. The letter: the council hears every nomination; everyone else receives the public record on the name they marked, and a letter. */
    props.forEach(p => E.log(S, 'council', 'traitors', { from: p.id, kind: p.kind, target: p.target, text: L ? L.council(S, p) : '' }));
    humanT.forEach(t => { if (votes[t]) E.log(S, 'council', 'traitors', { from: t, kind: votes[t].kind, target: votes[t].target, mark: true }); });
    if (humanT.length && !props.length) E.log(S, 'council', 'traitors', { from: 'host', text: L ? L.councilAlone(humanT.length) : '' });
    people.forEach(p => {
      const about = firstOf(p) || A.talkOf(S, p);
      if (about) E.log(S, 'file', 'private:' + p, { to: p, about, text: L ? L.file(S, A.record(S, about)) : '' });
      if (onCouncil(p)) return;
      const ap = A.nightCorrespondent(S, p);
      if (ap) { pen[p] = ap.npc; E.log(S, 'letter', 'room:' + p + ',' + ap.npc, { from: ap.npc, to: p, text: L ? L.nightLetter(S, ap) : '', act: ap.act, x: ap.x || null }); }
    });
    await io.midnightStage(S, 2, seat => ({ thread: onCouncil(seat) ? 'room' : (pen[seat] || 'room') }), {});

    /* III. The reply. Letters go back and forth and the council argues. Marks may change until the stage ends; a Traitor's marks are their vote. */
    let reacted = false;
    const react = () => {
      if (reacted || !props.length) return; reacted = true;
      const spare = can ? [] : [].concat(...humanT.map(t => ((marks[t] || {}).b || []).filter(x => E.faithfulAlive(S).includes(x))));
      A.councilReact(S, props, humanT.map(t => votes[t]).filter(Boolean), spare).forEach(v => E.log(S, 'council', 'traitors', { from: v.id, kind: v.kind, target: v.target, text: L ? L.council(S, v) : '' }));
    };
    const change = (seat, m) => {
      if (!people.includes(seat) || !m || typeof m !== 'object') return;
      marks[seat] = m;
      if (!onCouncil(seat)) return;
      const v = voteOf(seat, m), old = votes[seat];
      if (v) votes[seat] = v; else delete votes[seat];
      if (v && (!old || old.kind !== v.kind || old.target !== v.target)) E.log(S, 'council', 'traitors', { from: seat, kind: v.kind, target: v.target, mark: true });
    };
    const s3 = (await io.midnightStage(S, 3, seat => ({ thread: onCouncil(seat) ? 'room' : (pen[seat] || 'room'), candidates: S.alive.filter(x => x !== seat), kinds: kinds(seat), max: 3, now: marks[seat] }),
      { post: (seat, m) => D.post(S, seat, m), change, tick: frac => { if (frac >= 0.4) react(); } })) || {};
    Object.keys(s3).forEach(seat => change(seat, s3[seat]));
    react();

    /* The decision is fixed here by the rule in the settings. It cannot deadlock: with no valid vote the settings choose. */
    let decision = { kind: 'none', target: null, votes: [], how: 'empty' }, pool = [], rec = null, joined = null;
    const offer = {};
    if (traitors.length) {
      decision = E.councilDecision(S, props.map(p => ({ voter: p.id, kind: p.kind, target: p.target })).concat(humanT.map(t => votes[t]).filter(Boolean)));
      E.log(S, 'council', 'traitors', { from: 'host', decided: true, kind: decision.kind, target: decision.target, how: decision.how, text: L ? L.sealed.council(S, decision) : '' });
      if (decision.kind === 'recruit' && E.isHuman(S, decision.target)) offer[decision.target] = 'traitors';
    } else if (S.day <= S.settings.days - 2 && E.recruitSafe(S)) {
      /* No Traitor is left with days still to play: the host quietly offers the role to Faithful drawn by lot, one at a time. */
      pool = U.shuffle(recruitable(), S.rng).slice(0, 3);
      while (pool.length && !joined && E.recruitSafe(S)) {
        const id = pool.shift();
        if (E.isHuman(S, id)) { offer[id] = 'host'; break; }
        const ok = A.respondRecruit(S, id);
        rec = E.resolveNight(S, { kind: 'recruit', target: id, accepted: ok, by: 'host', votes: [] });
        if (ok) { A.onRecruited(S, id); joined = id; }
      }
    }

    /* IV. The seal: one yes-or-no question each, on identical paper. */
    const asked = {};
    const s4 = (await io.midnightStage(S, 4, seat => {
      if (offer[seat]) return (asked[seat] = { q: 'offer', text: L ? L.sealed.offer(offer[seat]) : '' });
      if (onCouncil(seat)) return (asked[seat] = { q: 'council', text: L ? L.sealed.council(S, decision) : '' });
      const about = firstOf(seat) || A.talkOf(S, seat);
      return (asked[seat] = { q: 'predict', about, text: about && L ? L.sealed.predict(S, about) : '' });
    }, {})) || {};
    const yes = seat => s4[seat] === 'yes';

    if (traitors.length) {
      humanT.forEach(t => E.log(S, 'seal', 'secret', { id: t, answer: s4[t] === 'no' ? 'no' : 'yes' }));
      if (decision.kind === 'recruit') { decision.accepted = E.isHuman(S, decision.target) ? yes(decision.target) : A.respondRecruit(S, decision.target); decision.by = 'traitors'; }
      rec = E.resolveNight(S, decision);
      if (rec.outcome === 'recruited') { A.onRecruited(S, rec.target); joined = rec.target; }
    } else if (Object.keys(offer).length) {
      const id = Object.keys(offer)[0], ok = yes(id) && E.recruitSafe(S);
      rec = E.resolveNight(S, { kind: 'recruit', target: id, accepted: ok, by: 'host', votes: [] });
      if (ok) { A.onRecruited(S, id); joined = id; }
      while (!joined && pool.length && E.recruitSafe(S)) {
        const id2 = pool.shift(); if (E.isHuman(S, id2)) continue;
        const ok2 = A.respondRecruit(S, id2);
        rec = E.resolveNight(S, { kind: 'recruit', target: id2, accepted: ok2, by: 'host', votes: [] });
        if (ok2) { A.onRecruited(S, id2); joined = id2; }
      }
    }
    if (!rec) rec = E.resolveNight(S, { kind: 'none', votes: [] });
    people.forEach(p => { const a = asked[p]; if (a && a.q === 'predict' && a.about && (s4[p] === 'yes' || s4[p] === 'no')) E.log(S, 'prediction', 'private:' + p, { id: p, about: a.about, answer: s4[p] }); });

    /* Everyone receives exactly one closing note, on the same card, at the same moment. */
    const notes = {};
    people.forEach(p => {
      const a = asked[p] || {}; let text = L ? L.closing.plain() : '';
      if (L && a.q === 'offer') text = joined === p ? L.closing.joined() : L.closing.declined();
      else if (L && a.q === 'council' && rec.target && L.closing[rec.outcome]) text = L.closing[rec.outcome](S, rec.target);
      else if (L && a.q === 'predict' && a.about && (s4[p] === 'yes' || s4[p] === 'no')) text = L.closing.predicted(S, a.about, s4[p]);
      notes[p] = text;
    });
    await io.midnightEnd(S, { notes });
    E.checkCollapse(S);
  };

  D.intermission = async function (S, io) { await io.intermission(S); };

  D.finale_mission = async function (S, io) {
    A.newDay(S);
    const night = E.lastNight(S), murdered = night && night.outcome === 'murdered' ? night.target : null;
    E.log(S, 'breakfast', 'public', { murdered, finale: true });
    if (murdered) A.onMurder(S, murdered);
    await io.finaleIntro(S, { murdered, reveal: () => E.revealNight(S) });
    E.revealNight(S);
    await D.afterElimination(S, io);
    await mission(S, io, 'finale', E.FINALE_MAX, 'finale_mission');
  };

  D.fire = async function (S, io) {
    A.rtBegin(S);
    await io.fireIntro(S);
    let round = 0;
    while (!S.over) {
      round++;
      if (S.alive.length <= 2 || round > 10) { E.finish(S, 'two_remain'); break; }
      const people = E.livingHumans(S), got = people.length ? ((await io.fireChoices(S, { humans: people, round })) || {}) : {};
      const choices = S.alive.map(id => ({ id, choice: E.isHuman(S, id) ? (got[id] === 'end' ? 'end' : got[id] === 'banish' ? 'banish' : 'none') : A.fireChoice(S, id) }));
      E.log(S, 'fire_choice', 'public', { round, choices });
      await io.fireReveal(S, { round, choices });
      if (choices.every(c => c.choice === 'end')) { E.finish(S, 'unanimous_end'); break; }
      await io.roundTable(S, table(S, Math.max(40, E.budget(S, 'fire') * 0.2), true));
      await D.banishmentVote(S, io, { round: 'fire-' + round, reveal: S.settings.revealInFinale, fire: true });
    }
    S.endingShown = true;
    await io.ending(S, S.result);
  };

  D.cut = async function (S, io) { await io.directorsCut(S, E.recap(S)); };

  /* A human who leaves the game chooses to watch or to continue as an AI contestant drawn by lot from their own side. */
  D.afterElimination = async function (S, io) {
    while (S.pendingOut.length) {
      const former = S.pendingOut.shift(), formerRole = E.knowledge(S, former).role, rec = S.out.find(o => o.id === former);
      const cands = S.over ? [] : A.takeoverCandidates(S, formerRole), offer = S.settings.takeover !== false && cands.length > 0 && S.alive.length > 3;
      const choice = await io.eliminated(S, { how: rec ? rec.how : 'banished', id: former, canTakeover: offer });
      if (choice === 'takeover' && offer) {
        const id = U.pick(cands, S.rng), entries = A.takeover(S, former, id);
        await io.takeover(S, { id, entries, former });
      } else { S.humans = S.humans.filter(h => h !== former); const c = E.who(S, former); if (c.pid) S.control[c.pid] = null; }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
