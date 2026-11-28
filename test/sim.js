/* Headless seasons. node test/sim.js [count] [--verbose]
   Runs whole seasons through the real director with bots in every seat, with the roles tripwire armed,
   checks the engine's invariants after every io call, and prints what happened across all seeds. */
globalThis.CASTLE = {};
const path = require('path');
['js/core/ns.js', 'js/content/cast.js', 'js/client/portraits.js', 'js/core/engine.js', 'js/ai/agents.js', 'js/core/season.js', 'js/content/lines.js'].forEach(f => require(path.join(__dirname, '..', 'public', f)));
const C = globalThis.CASTLE, E = C.engine, A = C.agents, D = C.season, U = C.util;
['maze', 'chests'].forEach(id => C.missions.register({ id, title: id, shield: true, start() {} }));
['vault', 'gallery', 'cipher', 'clockwork'].forEach(id => C.missions.register({ id, title: id, shield: false, start() {} }));
/* --mutate=murder|council|letter breaks one secrecy rule on purpose. The run then passes only if the checks catch it, which proves they are not vacuous. */
const mutate = (process.argv.find(a => a.startsWith('--mutate=')) || '').slice(9);
if (mutate === 'murder') E.publicAlive = S => S.alive.slice();
if (mutate === 'council' || mutate === 'letter') { const real = E.canSee; E.canSee = (S, id, e) => e.type === mutate ? true : real(S, id, e); }

function botIO(S, opts) {
  const r = C.rng(S.seed ^ 0x9e3779b9), problems = [];
  const check = where => { const errs = E.check(S); if (errs.length) problems.push(where + ': ' + errs.join('; ')); secrecy(where); };
  /* Who may see what: checked after every call. A murder stays out of every public view until breakfast, private letters reach only
     their two correspondents, and the council's talk reaches only living Traitors, from the moment they joined to the moment they left. */
  const PRIVATE = ['council', 'file', 'letter', 'confess', 'prediction', 'seal', 'night', 'murdered', 'chat', 'approach', 'roles_drawn'];
  const secrecy = where => {
    const bad = m => problems.push(where + ': ' + m), pv = E.publicView(S);
    S.out.filter(o => o.hidden).forEach(o => { if (!pv.alive.includes(o.id)) bad('an unannounced murder is missing from the public list of the living'); if (pv.out.some(x => x.id === o.id)) bad('an unannounced murder is in the public list of the departed'); });
    if (pv.events.some(e => PRIVATE.includes(e.type))) bad('a private event is in the public view');
    S.order.forEach(id => {
      const v = E.viewFor(S, id), k = E.knowledge(S, id), o = S.out.find(x => x.id === id), h = S.traitorHistory.find(x => x.id === id);
      const council = v.events.filter(e => e.type === 'council');
      if (k.role !== 'T' && council.length) bad('council talk visible to a Faithful');
      if (o && o.n != null && council.some(e => e.n >= o.n)) bad('council talk visible to someone who has left the game');
      if (h && h.since && council.some(e => e.n < h.since)) bad('council talk from before a recruit joined is visible to them');
      if (v.events.some(e => e.type === 'letter' && e.data.from !== id && e.data.to !== id)) bad("someone else's letter is visible");
      if (v.events.some(e => ['file', 'confess', 'prediction'].includes(e.type) && e.vis !== 'private:' + id)) bad("someone else's private papers are visible");
      if (v.events.some(e => e.type === 'seal' || e.type === 'roles_drawn' || e.type === 'murdered')) bad('a secret event is visible to a contestant');
      S.out.filter(x => x.hidden).forEach(x => { if (!v.alive.includes(x.id)) bad('a contestant can see an unannounced murder'); });
    });
  };
  const io = {
    problems, calls: {},
    async checkpoint(S2, st) { check('checkpoint ' + (st ? st.k + ' d' + st.day : 'end')); if (opts.resume && st && r() < 0.15) { const saved = E.serialize(S2), back = E.restore(saved); const again = E.serialize(E.guard(back)); if (again !== saved) problems.push('save and restore changed the state at ' + st.k); } },
    async arrival() {}, async breakfast(S2, info) { check('breakfast before the announcement'); if (info.reveal) info.reveal(); check('breakfast'); }, async intermission() {}, async finaleIntro(S2, info) { check('finale before the announcement'); if (info.reveal) info.reveal(); }, async fireIntro() {},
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
    async midnightBegin(S2, o) { io.calls.night = (io.calls.night || 0) + 1; io.entered = E.livingHumans(S2); if (o.stages !== 4) problems.push('the ritual does not have four stages'); },
    async midnightStage(S2, n, make, hooks) {
      const out = {};
      io.entered.forEach(seat => {
        const p = make(seat) || {};
        if (n === 1 || n === 3) {
          const c = p.candidates || [], some = k => U.shuffle(c, r).slice(0, k);
          if (!p.kinds || p.kinds.length !== 2) problems.push('stage ' + n + ' does not offer two kinds of mark');
          out[seat] = r() < 0.12 ? null : { a: some(Math.floor(r() * 4)), b: r() < 0.5 ? some(1) : [] };
          if (n === 3 && hooks && hooks.post && r() < 0.8) hooks.post(seat, { to: p.thread, text: r() < 0.5 ? 'A note in the dark.' : '', intent: { kind: U.pick(D.INTENTS, r), x: U.pick(c, r) } });
          if (n === 3 && hooks && hooks.change && r() < 0.5) hooks.change(seat, { a: some(1), b: [] });
        } else if (n === 4) { io.calls[p.q] = (io.calls[p.q] || 0) + 1; if (!p.text) problems.push('stage 4 has no question for a ' + p.q); out[seat] = r() < 0.1 ? null : r() < 0.5 ? 'yes' : 'no'; }
        else out[seat] = true;
      });
      if (n === 3 && hooks && hooks.tick) [0.2, 0.5, 0.9].forEach(f => hooks.tick(f));
      check('midnight stage ' + n);
      return out;
    },
    async midnightEnd(S2, o) { io.entered.forEach(seat => { if (!o.notes[seat]) problems.push('no closing note for ' + seat); }); if (Object.keys(o.notes).length !== io.entered.length) problems.push('closing notes do not match the players in the ritual'); check('midnight end'); },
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
  if (mutate) { console.log(stats.problems.length ? 'The checks caught the deliberate leak (' + mutate + ').' : 'FAILED: a deliberate leak (' + mutate + ') went unnoticed.'); process.exit(stats.problems.length ? 0 : 1); }
  process.exit(stats.problems.length ? 1 : 0);
})();
