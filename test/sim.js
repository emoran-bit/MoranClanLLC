/* Headless seasons. node test/sim.js [count] [--verbose]
   Runs whole seasons through the real director with bots in every seat, with the roles tripwire armed,
   checks the engine's invariants after every io call, and prints what happened across all seeds. */
globalThis.CASTLE = {};
const path = require('path');
['js/core/ns.js', 'js/content/cast.js', 'js/client/portraits.js', 'js/core/engine.js', 'js/ai/agents.js', 'js/core/season.js'].forEach(f => require(path.join(__dirname, '..', 'public', f)));
const C = globalThis.CASTLE, E = C.engine, A = C.agents, D = C.season, U = C.util;
['maze', 'chests'].forEach(id => C.missions.register({ id, title: id, shield: true, start() {} }));
['vault', 'gallery', 'cipher', 'clockwork'].forEach(id => C.missions.register({ id, title: id, shield: false, start() {} }));

function botIO(S, opts) {
  const r = C.rng(S.seed ^ 0x9e3779b9), problems = [];
  const check = where => { const errs = E.check(S); if (errs.length) problems.push(where + ': ' + errs.join('; ')); };
  const io = {
    problems, calls: {},
    async checkpoint(S2, st) { check('checkpoint ' + (st ? st.k + ' d' + st.day : 'end')); if (opts.resume && st && r() < 0.15) { const saved = E.serialize(S2), back = E.restore(saved); const again = E.serialize(E.guard(back)); if (again !== saved) problems.push('save and restore changed the state at ' + st.k); } },
    async arrival() {}, async breakfast() { check('breakfast'); }, async intermission() {}, async finaleIntro() {}, async fireIntro() {},
    async freeRoam(S2, o) {
      for (let i = 0; i < 3; i++) {
        o.tick();
        E.livingHumans(S2).forEach(me => { if (r() < 0.7) { const npcs = E.livingAI(S2); if (!npcs.length) return; const npc = U.pick(npcs, r), kinds = ['greet', 'ask_suspect', 'ask_about', 'accuse', 'vouch', 'ally', 'ask_vote', 'pact', 'ask_role', 'smalltalk', 'plan_murder']; const x = U.pick(S2.alive.filter(y => y !== me && y !== npc), r); A.talk(S2, me, npc, { kind: U.pick(kinds, r), x }); A.approach(S2, me); } });
      }
      check('freeRoam');
    },
    async playMission(S2, m) { const people = m.team.filter(t => t.isHuman); if (!people.length) return A.simMission(S2, m.id, m.max, m.shield); const perHuman = {}; people.forEach((t, i) => { if (r() < 0.9) perHuman[t.id] = { score: r() < 0.1 ? null : r(), shield: m.shield && r() < 0.2, at: i, note: 'bot' }; }); return { perHuman }; },
    async missionResult() { check('mission'); },
    async roundTable(S2, t) { for (let i = 0; i < t.statements; i++) { E.livingHumans(S2).forEach(me => { if (r() < 0.2) { const x = U.pick(S2.alive.filter(y => y !== me), r); t.human(me, U.pick(['accuse', 'defend_other', 'question', 'pass'], r), x); } if (t.pendingFor(me) && r() < 0.6) t.human(me, 'defend_self', t.pendingFor(me)); }); t.next(); } check('roundTable'); },
    async ballots(S2, o) { io.calls.ballot = (io.calls.ballot || 0) + 1; const out = {}; o.voters.forEach(v => { const c = o.candidates.filter(x => x !== v); out[v] = r() < 0.05 || !c.length ? null : U.pick(c, r); }); return out; },
    async voteReveal() { check('voteReveal'); }, async banishment() { check('banishment'); },
    async nightfall(S2, m) { return m.humanTraitors.map(v => { io.calls.turret = (io.calls.turret || 0) + 1; if (m.canRecruit && r() < 0.4 && m.recruitable.length) return { voter: v, kind: 'recruit', target: U.pick(m.recruitable, r) }; return m.targets.length ? { voter: v, kind: 'murder', target: U.pick(m.targets, r) } : null; }); },
    async recruitOffer() { io.calls.offer = (io.calls.offer || 0) + 1; return r() < 0.5; },
    async night() { check('night'); },
    async fireChoices(S2, o) { const out = {}; o.humans.forEach(h => { out[h] = r() < 0.5 ? 'end' : 'banish'; }); return out; }, async fireReveal() {},
    async ending() { check('ending'); }, async directorsCut(S2, recap) { io.recap = recap; },
    async eliminated(S2, o) { io.calls.eliminated = (io.calls.eliminated || 0) + 1; return o.canTakeover && r() < 0.7 ? 'takeover' : 'spectate'; },
    async takeover() { io.calls.takeover = (io.calls.takeover || 0) + 1; check('takeover'); }
  };
  return io;
}

(async () => {
  const n = +(process.argv[2] || 200), verbose = process.argv.includes('--verbose');
  const stats = { seasons: 0, F: 0, T: 0, reasons: {}, finalists: 0, fund: 0, recruits: 0, refusals: 0, shields: 0, lots: 0, revotes: 0, hostRecruits: 0, caught: 0, firstNightTraitorsCaught: 0, takeover: 0, humanWins: 0, humanSeasons: 0, problems: [], days: {} };
  for (let i = 1; i <= n; i++) {
    const humans = [0, 1, 4, 8, 12, 3][i % 6], size = [16, 16, 16, 12, 12, 8, 6, 10][i % 8], rolePref = 'fate';
    const S = E.guard(E.newSeason({ seed: i * 7919, humans, size, minutes: [240, 180, 120, 60][i % 4], difficulty: i % 3 }));
    const io = botIO(S, { resume: true });
    let res;
    try { res = await D.run(S, io); } catch (e) { stats.problems.push('seed ' + S.seed + ' threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : e)); continue; }
    io.problems.forEach(p => stats.problems.push('seed ' + S.seed + ' ' + p));
    if (!res) { stats.problems.push('seed ' + S.seed + ' ended with no result'); continue; }
    stats.seasons++; stats[res.side]++; stats.reasons[res.reason] = (stats.reasons[res.reason] || 0) + 1; stats.finalists += res.finalists.length; stats.fund += res.fund;
    stats.recruits += S.traitorHistory.filter(h => h.from !== 'start').length; stats.hostRecruits += S.traitorHistory.filter(h => h.from === 'host').length; stats.refusals += S.recruitRefusals.length;
    stats.shields += S.nights.filter(x => x.outcome === 'shielded').length; stats.lots += S.log.filter(e => e.type === 'lots').length; stats.revotes += S.votes.filter(v => /revote/.test(v.round)).length;
    stats.caught += S.out.filter(o => o.how === 'banished' && S.traitorHistory.some(h => h.id === o.id)).length;
    stats.takeover += io.calls.takeover || 0;
    if (res.fund > E.MAX_FUND) stats.problems.push('seed ' + S.seed + ' fund over the maximum');
    if (S.out.length + S.alive.length !== S.order.length) stats.problems.push('seed ' + S.seed + ' lost count of contestants');
    if (verbose && i <= 3) { console.log('--- seed', S.seed, 'humans', humans, 'of', S.order.length, 'days', S.settings.days, '->', res.side, res.reason, 'finalists', res.finalists.length, 'fund', res.fund); io.recap.timeline.forEach(t => console.log('  d' + t.day, t.text)); }
  }
  const avg = x => (x / Math.max(1, stats.seasons)).toFixed(2);
  console.log(JSON.stringify({ seasons: stats.seasons, faithfulWins: stats.F, traitorWins: stats.T, reasons: stats.reasons, avgFinalists: avg(stats.finalists), avgFund: Math.round(stats.fund / Math.max(1, stats.seasons)), traitorsBanishedPerSeason: avg(stats.caught), recruitsPerSeason: avg(stats.recruits), hostRecruits: stats.hostRecruits, refusals: stats.refusals, shieldSaves: stats.shields, lotsDrawn: stats.lots, revotes: stats.revotes, takeovers: stats.takeover, problems: stats.problems.length }, null, 1));
  stats.problems.slice(0, 12).forEach(p => console.log('PROBLEM', p));
  process.exit(stats.problems.length ? 1 : 0);
})();
