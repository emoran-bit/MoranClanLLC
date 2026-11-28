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
    await io.breakfast(S, { murdered, first: S.day === 1 });
  };

  D.morning = async function (S, io) { await io.freeRoam(S, { phase: 'morning', seconds: E.budget(S, 'morning'), tick: () => A.socialTick(S, 'morning') }); };
  D.strategy = async function (S, io) { await io.freeRoam(S, { phase: 'strategy', seconds: E.budget(S, 'strategy'), tick: () => A.socialTick(S, 'strategy') }); };

  async function mission(S, io, id, max, stepKey) {
    const def = C.missions.get(id), shield = !!(def && def.shield) && stepKey === 'mission';
    let res = await io.playMission(S, { id, def, max, seconds: E.missionSeconds(S, stepKey), team: E.team(S, id), shield, difficulty: S.settings.difficulty });
    if (res && res.perHuman) res = A.combineMission(S, id, max, res.perHuman, shield);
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

  /* If the last Traitor is gone with days still to play, the host quietly offers the role to Faithful chosen by lot. */
  async function hostRecruit(S, io) {
    const pool = U.shuffle(E.faithfulAlive(S).filter(b => !S.recruitRefusals.some(x => x.id === b)), S.rng).slice(0, 3);
    let rec = null;
    for (const id of pool) {
      if (!E.recruitSafe(S)) break;
      const accepted = E.isHuman(S, id) ? !!(await io.recruitOffer(S, { id, from: 'host' })) : A.respondRecruit(S, id);
      rec = E.resolveNight(S, { kind: 'recruit', target: id, accepted, by: 'host', votes: [] });
      if (accepted) { A.onRecruited(S, id); break; }
    }
    return rec || E.resolveNight(S, { kind: 'none', votes: [] });
  }

  D.night = async function (S, io) {
    const traitors = E.traitorsAlive(S), people = traitors.filter(t => E.isHuman(S, t));
    const proposals = traitors.length ? A.turretProposals(S) : [];
    /* Every living human is given something to do on their phone at nightfall, so nobody can tell who is plotting. */
    const votes = (await io.nightfall(S, { humanTraitors: people, proposals, canRecruit: traitors.length ? E.canRecruit(S) : false, targets: E.murderTargets(S), recruitable: E.faithfulAlive(S).filter(b => !S.recruitRefusals.some(x => x.id === b)) })) || [];
    let rec;
    if (!traitors.length) rec = S.day <= S.settings.days - 2 && E.recruitSafe(S) ? await hostRecruit(S, io) : E.resolveNight(S, { kind: 'none', votes: [] });
    else {
      const legal = votes.filter(v => v && people.includes(v.voter) && (v.kind === 'recruit' ? E.faithfulAlive(S).includes(v.target) : E.murderTargets(S).includes(v.target)));
      const decision = A.turretResolve(S, proposals, legal);
      if (decision.kind === 'recruit' && !E.canRecruit(S)) { decision.kind = 'murder'; decision.target = A.murderPick(S, traitors[0]); }
      if (decision.kind === 'murder' && (!decision.target || !E.murderTargets(S).includes(decision.target))) decision.target = E.murderTargets(S)[0] || null;
      if (decision.kind === 'recruit') { decision.accepted = E.isHuman(S, decision.target) ? !!(await io.recruitOffer(S, { id: decision.target, from: 'traitors' })) : A.respondRecruit(S, decision.target); decision.by = 'traitors'; }
      if (!decision.target) decision.kind = 'none';
      rec = E.resolveNight(S, decision);
      if (rec.outcome === 'recruited') A.onRecruited(S, rec.target);
    }
    await io.night(S, { outcome: rec.outcome, target: rec.target, kind: rec.kind });
    await D.afterElimination(S, io);
    E.checkCollapse(S);
  };

  D.intermission = async function (S, io) { await io.intermission(S); };

  D.finale_mission = async function (S, io) {
    A.newDay(S);
    const night = E.lastNight(S), murdered = night && night.outcome === 'murdered' ? night.target : null;
    E.log(S, 'breakfast', 'public', { murdered, finale: true });
    if (murdered) A.onMurder(S, murdered);
    await io.finaleIntro(S, { murdered });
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
      const choices = S.alive.map(id => ({ id, choice: E.isHuman(S, id) ? (got[id] === 'end' ? 'end' : 'banish') : A.fireChoice(S, id) }));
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
      const cands = S.over ? [] : A.takeoverCandidates(S, formerRole), offer = cands.length > 0 && S.alive.length > 3;
      const choice = await io.eliminated(S, { how: rec ? rec.how : 'banished', id: former, canTakeover: offer });
      if (choice === 'takeover' && offer) {
        const id = U.pick(cands, S.rng), entries = A.takeover(S, former, id);
        await io.takeover(S, { id, entries, former });
      } else { S.humans = S.humans.filter(h => h !== former); const c = E.who(S, former); if (c.pid) S.control[c.pid] = null; }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
