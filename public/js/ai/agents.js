/* The Castle: the contestants' minds.
   Each contestant keeps directional relationships, a memory and reasons for every suspicion.
   Decisions read only what E.knowledge(S, id) allows plus that contestant's own records.
   Functions named world* are the simulation of the room itself (how a nervous liar comes across);
   they may consult true roles through E.physicsRole and never return them. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, E = C.engine;
  const A = C.agents = {};
  const tr = (S, id) => E.who(S, id).traits;
  const R = (S, a, b) => S.ai.rel[a][b];
  const c01 = x => U.clamp(x, 0, 1);
  const c11 = x => U.clamp(x, -1, 1);
  const know = (S, a) => E.knowledge(S, a);
  const isT = (S, a) => know(S, a).role === 'T';
  const fellow = (S, a, b) => { const k = know(S, a); return k.role === 'T' && k.known[b] === 'T'; };
  const isAI = (S, id) => !S.humans.includes(id);

  A.ROOMS = ['hall', 'drawing', 'library', 'billiards', 'gardens'];

  /* ---------- set-up ---------- */
  A.init = function (S) {
    const r = S.rng, ai = S.ai = { rel: {}, why: {}, mem: {}, said: {}, pact: {}, where: {}, heatHist: {}, table: null, threat: {}, intent: {}, busy: {}, leaks: [], publicShield: null, lastHeat: {} };
    S.order.forEach(a => {
      ai.rel[a] = {}; ai.why[a] = {}; ai.mem[a] = []; ai.said[a] = {}; ai.heatHist[a] = 0; ai.threat[a] = {}; ai.where[a] = 'hall';
      const ta = tr(S, a);
      S.order.forEach(b => {
        if (a === b) return;
        const kin = E.who(S, a).voice === E.who(S, b).voice ? 0.08 : 0, f = fellow(S, a, b);
        ai.rel[a][b] = { trust: f ? 0.5 : (r() - 0.5) * 0.3 + kin, susp: f ? 0 : 0.1 + ta.par * 0.14 + r() * 0.06, resent: 0, respect: 0.5, fear: 0, cred: 0.5, ally: f ? 0.6 : 0, depend: 0 };
        ai.why[a][b] = [];
      });
    });
  };

  /* ---------- records ---------- */
  function remember(S, a, item) { item.day = S.day; S.ai.mem[a].push(item); if (S.ai.mem[a].length > 140) S.ai.mem[a].shift(); }
  function why(S, a, b, k, w, x) { const list = S.ai.why[a][b], ex = list.find(e => e.k === k && e.x === (x || null)); if (ex) { ex.w = Math.max(ex.w, w); ex.day = S.day; } else list.push({ k, w, x: x || null, day: S.day }); }
  function sus(S, a, b, d, k, x) { if (a === b || !S.ai.rel[a] || !S.ai.rel[a][b]) return; const rl = R(S, a, b); rl.susp = c01(rl.susp + (d > 0 && fellow(S, a, b) ? d * 0.25 : d)); if (k && d > 0) why(S, a, b, k, d, x); }
  A.cred = function (S, l, a) { const x = R(S, l, a); return U.clamp(0.5 + 0.4 * x.trust - 0.5 * x.susp + 0.3 * (x.respect - 0.5), 0.1, 1); };
  A.ranked = function (S, a, pool) { return (pool || S.alive).filter(b => b !== a).map(b => ({ id: b, s: R(S, a, b).susp })).sort((x, y) => y.s - x.s); };
  A.bestReason = function (S, a, b) { const l = S.ai.why[a][b].slice().sort((x, y) => (y.w + (y.day === S.day ? 0.03 : 0)) - (x.w + (x.day === S.day ? 0.03 : 0))); return l.length ? { k: l[0].k, x: l[0].x } : null; };
  const defenders = (S, x) => S.alive.filter(d => S.ai.said[d][x] && S.ai.said[d][x].stance === 'defend' && S.ai.said[d][x].day === S.day);
  function heatShare(S, b) { const h = S.ai.table ? S.ai.table.heat : S.ai.lastHeat; const tot = U.sum(Object.keys(h).filter(k => E.isAlive(S, k)).map(k => h[k])); return tot > 0 ? (h[b] || 0) / tot : 0; }
  function threatNote(S, accuser, accused, w) { S.alive.forEach(t => { if (t === accuser) return; const k = know(S, t); if (k.role === 'T' && (accused === t || k.known[accused] === 'T')) S.ai.threat[t][accuser] = (S.ai.threat[t][accuser] || 0) + (accused === t ? 1 : 0.6) * (w || 1); }); }

  /* ---------- what everyone learns from public events ---------- */
  A.onBanished = function (S, id, role, vote) {
    const voters = vote.ballots.filter(b => b.target === id).map(b => b.voter), lead = S.ai.table && S.ai.table.firstAccuser[id], def = defenders(S, id);
    S.alive.forEach(a => {
      const ta = tr(S, a);
      if (role === 'F') {
        voters.forEach(v => sus(S, a, v, 0.03 + 0.04 * ta.obs + (v === lead ? 0.07 : 0), v === lead ? 'led_wrong' : 'voted_wrong', id));
        def.forEach(d => sus(S, a, d, -0.03));
      } else if (role === 'T') {
        voters.forEach(v => { if (v === a) return; sus(S, a, v, -0.08); R(S, a, v).trust = c11(R(S, a, v).trust + 0.05); });
        def.forEach(d => sus(S, a, d, 0.13, 'defended_traitor', id));
        S.alive.filter(v => v !== a && !voters.includes(v)).forEach(v => sus(S, a, v, 0.04, 'spared_traitor', id));
      }
    });
    S.ai.lastHeat = S.ai.table ? Object.assign({}, S.ai.table.heat) : {};
  };
  A.onVote = function (S, vote) {
    vote.ballots.forEach(b => {
      const p = S.ai.pact[b.voter];
      if (p && p.day === S.day && E.isAlive(S, p.with) && p.target !== b.target && vote.round === 'main') {
        const rp = R(S, p.with, b.voter); rp.resent = c01(rp.resent + 0.2); rp.trust = c11(rp.trust - 0.2); sus(S, p.with, b.voter, 0.06, 'broke_pact', p.target);
        E.log(S, 'pact_broken', 'secret', { by: b.voter, with: p.with, target: p.target, voted: b.target });
      }
    });
  };
  A.onMurder = function (S, id) {
    const accused = Object.keys(S.ai.said[id]).filter(b => S.ai.said[id][b].stance === 'accuse' && E.isAlive(S, b));
    S.alive.forEach(a => { const ta = tr(S, a); accused.forEach(b => sus(S, a, b, 0.07 * (1 - 0.5 * ta.si), 'victim_suspected', id)); S.alive.forEach(b => { if (b !== a) sus(S, a, b, 0.012 * ta.par); }); });
  };
  A.onMission = function (S, rec) {
    const val = {}; rec.contributions.forEach(c => { val[c.id] = c.value; });
    S.alive.forEach(a => S.alive.forEach(b => { if (a !== b && val[b] != null) R(S, a, b).respect = c01(R(S, a, b).respect + (val[b] - 0.5) * 0.18); }));
    if (rec.id === 'chests' && rec.shieldTo) {
      S.ai.publicShield = rec.shieldTo;
      S.alive.forEach(a => { if (a !== rec.shieldTo) { R(S, a, rec.shieldTo).resent = c01(R(S, a, rec.shieldTo).resent + 0.1); sus(S, a, rec.shieldTo, 0.02 + 0.04 * tr(S, a).par, 'took_shield'); } });
    }
  };
  /* Each day suspicion cools a little unless it has been fed; grudges cool slowly for those who hold them. */
  A.newDay = function (S) {
    S.ai.pact = {}; S.ai.intent = {}; S.ai.publicShield = null; S.ai.busy = {};
    S.alive.forEach(a => { const ta = tr(S, a); S.alive.forEach(b => { if (a === b) return; const rl = R(S, a, b); rl.susp = c01(rl.susp * 0.95 + 0.05 * (0.1 + ta.par * 0.12)); rl.resent = c01(rl.resent * (0.8 + 0.2 * ta.gru)); }); });
    A.worldTells(S);
  };

  /* ---------- world: how people come across ---------- */
  A.worldTells = function (S) {
    const r = S.rng, d = S.settings.difficulty, acuity = [1.2, 1, 0.82][d] || 1, onHuman = [0.7, 1, 1.3][d] || 1;
    E.livingAI(S).forEach(a => {
      const ta = tr(S, a);
      U.sample(S.alive.filter(b => b !== a), Math.min(5, S.alive.length - 1), r).forEach(b => {
        const tb = tr(S, b), guilty = E.physicsRole(S, b) === 'T';
        let delta = (r() - 0.5) * 0.07 * (0.6 + ta.par);
        if (guilty) delta += 0.075 * (0.3 + 0.4 * ta.ei + 0.4 * ta.obs) * (1.15 - tb.dec) * (S.humans.includes(b) ? onHuman : acuity);
        sus(S, a, b, delta, delta > 0.035 ? 'gut' : null);
      });
    });
  };
  function worldProbe(S, a, b) {
    const r = S.rng, ta = tr(S, a), tb = tr(S, b), guilty = E.physicsRole(S, b) === 'T';
    const caught = guilty ? 0.25 + 0.5 * ta.obs + 0.2 * ta.ei - 0.6 * tb.dec + (r() - 0.5) * 0.3 > 0.35 : tb.rea > 0.6 && r() < 0.3;
    sus(S, a, b, caught ? 0.08 : -0.045, caught ? 'probe_bad' : null);
    R(S, b, a).resent = c01(R(S, b, a).resent + 0.04);
    return caught;
  }

  /* ---------- free time: contestants move, talk, confide, plot ---------- */
  A.socialTick = function (S, phase) {
    const r = S.rng, ai = S.ai, out = [], rooms = {};
    E.livingAI(S).forEach(a => {
      if (ai.busy[a]) return;
      if (r() < 0.55 || !A.ROOMS.includes(ai.where[a])) {
        const ta = tr(S, a), near = {};
        S.alive.forEach(b => { if (b !== a && R(S, a, b).ally > 0.35 && ai.where[b]) near[ai.where[b]] = 0.7; });
        ai.where[a] = U.weighted([['drawing', 0.8 + ta.conf], ['library', 0.6 + ta.si * 0.7], ['billiards', 0.5 + ta.risk * 0.7], ['gardens', 0.5 + ta.par * 0.8], ['hall', 0.6]].map(w => [w[0], w[1] + (near[w[0]] || 0)]), r);
      }
    });
    S.alive.forEach(id => { const w = ai.where[id]; if (w) (rooms[w] = rooms[w] || []).push(id); });
    /* Things said in confidence sometimes travel. */
    ai.leaks = ai.leaks.filter(l => {
      if (!E.isAlive(S, l.from) || !E.isAlive(S, l.to) || !E.isAlive(S, l.about)) return false;
      if (r() > 0.45) return true;
      const rl = R(S, l.to, l.about); rl.resent = c01(rl.resent + 0.12); rl.trust = c11(rl.trust - 0.1); sus(S, l.to, l.about, 0.03, 'accused_me');
      E.log(S, 'leak', 'secret', { from: l.from, to: l.to, about: l.about });
      return false;
    });
    Object.keys(rooms).forEach(room => {
      const free = U.shuffle(rooms[room].filter(id => isAI(S, id) && !ai.busy[id]), r);
      for (let i = 0; i + 1 < free.length && i < 4; i += 2) out.push(converse(S, free[i], free[i + 1], room, phase, rooms[room]));
    });
    return out;
  };
  function converse(S, a, b, room, phase, present) {
    const r = S.rng, ra = R(S, a, b), rb = R(S, b, a), ta = tr(S, a), tb = tr(S, b), top = A.ranked(S, a).filter(x => x.id !== b && !fellow(S, a, x.id))[0];
    const act = U.weighted([['bond', 0.5 + ta.ei * 0.6], ['confide', top && ra.trust > 0.05 ? 0.4 + ra.trust + top.s : 0], ['pact', phase === 'strategy' && top && ra.trust > 0.12 ? 0.5 + top.s : 0], ['probe', ra.susp * 2.4], ['vouch', 0.2], ['warn', S.ai.heatHist[b] > 0.8 && ra.trust > 0.15 ? 0.5 : 0]], r);
    let x = null, ok = true;
    if (act === 'bond') { ra.trust = c11(ra.trust + 0.03 + 0.03 * tb.ei); rb.trust = c11(rb.trust + 0.03 + 0.03 * ta.ei); }
    if (act === 'confide') {
      x = top.id; sus(S, b, x, 0.06 * A.cred(S, b, a) * (0.5 + ta.per), 'told_by', a); rb.trust = c11(rb.trust + 0.03);
      remember(S, b, { kind: 'rumour', from: a, about: x, k: 'suspects' }); remember(S, a, { kind: isT(S, a) ? 'lie' : 'private', to: b, about: x, k: 'told_suspect' });
    }
    if (act === 'pact') {
      x = top.id; ok = rb.trust > 0.1 && R(S, b, x).susp > 0.2 - tb.con * 0.1 && !fellow(S, b, x);
      if (ok) { S.ai.pact[a] = { with: b, target: x, day: S.day }; S.ai.pact[b] = { with: a, target: x, day: S.day }; ra.ally = c01(ra.ally + 0.15); rb.ally = c01(rb.ally + 0.15); remember(S, a, { kind: 'promise', to: b, about: x, k: 'vote_pact' }); remember(S, b, { kind: 'promise', to: a, about: x, k: 'vote_pact' }); }
    }
    if (act === 'probe') ok = !worldProbe(S, a, b);
    if (act === 'vouch') { const pals = S.alive.filter(y => y !== a && y !== b).sort((p, q) => R(S, a, q).trust - R(S, a, p).trust); x = pals[0] || null; if (x) sus(S, b, x, -0.04 * A.cred(S, b, a)); }
    if (act === 'warn') { rb.trust = c11(rb.trust + 0.06); rb.depend = c01(rb.depend + 0.1); }
    const heard = room === 'drawing' || room === 'hall' ? 'all' : room === 'billiards' ? 'part' : 'none';
    if (heard !== 'none' && x && (act === 'confide' || act === 'pact')) present.forEach(l => { if (l !== a && l !== b && isAI(S, l)) { sus(S, l, x, 0.02 * A.cred(S, l, a), 'told_by', a); remember(S, l, { kind: 'observed', from: a, to: b, about: x, k: act }); } });
    E.log(S, 'talk', 'secret', { room, a, b, act, x, ok });
    return { room, a, b, act, x, ok, heard, present: present.slice() };
  }

  /* ---------- talking with the human player ---------- */
  A.talk = function (S, me, npc, intent) {
    const rp = R(S, npc, me), tn = tr(S, npc), k = know(S, npc), r = S.rng, traitor = k.role === 'T', mine = traitor && k.known[me] === 'T';
    const wary = !mine && (rp.susp > 0.42 || rp.trust < -0.2), x = intent.x || null;
    const out = { speaker: npc, act: 'shrug', x: null, reason: null, ask: false };
    const cover = () => A.ranked(S, npc).filter(y => y.id !== me && !(traitor && k.known[y.id] === 'T'));
    switch (intent.kind) {
      case 'greet': out.act = wary ? 'greet_cold' : rp.trust > 0.25 || mine ? 'greet_warm' : 'greet'; break;
      case 'smalltalk': out.act = 'bio'; rp.trust = c11(rp.trust + 0.04); out.ask = !wary && r() < 0.35; break;
      case 'ask_suspect': {
        if (wary) { out.act = 'evade'; break; }
        const top = cover()[0];
        if (!top || top.s < 0.2) { out.act = 'no_read'; break; }
        out.act = 'share_suspect'; out.x = top.id; out.reason = A.bestReason(S, npc, top.id) || { k: 'gut' }; rp.trust = c11(rp.trust + 0.02); out.ask = r() < 0.4;
        remember(S, npc, { kind: traitor ? 'lie' : 'private', to: me, about: top.id, k: 'told_suspect' });
        break;
      }
      case 'ask_about': {
        if (!x || x === npc) { out.act = 'deny_role'; break; }
        if (wary) { out.act = 'evade'; break; }
        const rl = R(S, npc, x); out.x = x;
        if (traitor && k.known[x] === 'T') { out.act = heatShare(S, x) > 0.45 && tn.sp > 0.6 && tn.loy < 0.5 ? 'uneasy' : r() < 0.6 ? 'vouch_for' : 'cant_read'; break; }
        out.act = rl.susp > 0.5 ? 'think_guilty' : rl.susp > 0.33 ? 'uneasy' : rl.susp < 0.22 && rl.trust > 0.12 ? 'vouch_for' : 'cant_read';
        if (out.act === 'think_guilty' || out.act === 'uneasy') out.reason = A.bestReason(S, npc, x) || { k: 'gut' };
        break;
      }
      case 'accuse': {
        if (!x) break;
        out.x = x;
        if (x === npc) { out.act = 'deny_to_you'; rp.resent = c01(rp.resent + 0.1 + 0.15 * tn.gru); rp.trust = c11(rp.trust - 0.08); if (traitor) S.ai.threat[npc][me] = (S.ai.threat[npc][me] || 0) + 0.6; break; }
        if (traitor && k.known[x] === 'T') { const alt = cover()[0]; out.act = 'deflect'; out.x = alt ? alt.id : null; S.ai.threat[npc][me] = (S.ai.threat[npc][me] || 0) + 0.7; break; }
        const rl = R(S, npc, x);
        if (rl.trust > 0.32 || rl.ally > 0.4) { out.act = 'disagree'; rp.susp = c01(rp.susp + 0.03); if (r() < 0.5) S.ai.leaks.push({ from: npc, to: x, about: me }); }
        else if (rl.susp > 0.3) { out.act = 'agree'; sus(S, npc, x, 0.05 * A.cred(S, npc, me), 'told_by', me); rp.trust = c11(rp.trust + 0.05); }
        else { out.act = 'consider'; sus(S, npc, x, 0.04 * A.cred(S, npc, me), 'told_by', me); }
        remember(S, npc, { kind: 'private', from: me, about: x, k: 'suspects' });
        break;
      }
      case 'vouch': {
        if (!x || x === npc) break;
        out.x = x;
        if (R(S, npc, x).susp > 0.45) { out.act = 'disagree_vouch'; rp.susp = c01(rp.susp + 0.02); } else { out.act = 'noted'; sus(S, npc, x, -0.05 * A.cred(S, npc, me)); }
        break;
      }
      case 'ally': {
        const yes = mine || (rp.trust > 0.12 && rp.susp < 0.36) || (traitor && r() < 0.6);
        out.act = yes ? 'ally_yes' : 'ally_no';
        if (yes) { rp.ally = Math.max(rp.ally, 0.5); rp.trust = c11(rp.trust + 0.08); remember(S, npc, { kind: 'promise', to: me, k: 'alliance' }); }
        break;
      }
      case 'ask_vote': {
        if (wary) { out.act = 'evade'; break; }
        out.act = 'tell_vote'; out.x = A.vote(S, npc, S.alive.filter(y => y !== me), true);
        break;
      }
      case 'pact': {
        if (!x || x === npc) break;
        out.x = x;
        const no = wary || (traitor && k.known[x] === 'T') || !(R(S, npc, x).susp > 0.24 || rp.ally > 0.4);
        out.act = no ? 'pact_no' : 'pact_yes';
        if (!no) { S.ai.pact[npc] = { with: me, target: x, day: S.day }; S.ai.pact[me] = { with: npc, target: x, day: S.day }; rp.ally = c01(rp.ally + 0.1); remember(S, npc, { kind: 'promise', to: me, about: x, k: 'vote_pact' }); }
        else if (traitor && k.known[x] === 'T') S.ai.threat[npc][me] = (S.ai.threat[npc][me] || 0) + 0.7;
        break;
      }
      case 'ask_role': out.act = 'deny_role'; if (!traitor && tn.rea > 0.6) rp.trust = c11(rp.trust - 0.04); break;
      case 'plan_murder': {
        if (!mine || !x) { out.act = 'shrug'; break; }
        out.x = x; const risky = S.ai.said[x] && S.ai.said[x][npc] && S.ai.said[x][npc].stance === 'accuse' && S.ai.said[x][npc].day === S.day;
        out.act = risky && tn.si > 0.6 ? 'plan_doubt' : 'plan_ok';
        if (out.act === 'plan_ok') S.ai.intent[npc] = { murder: x };
        break;
      }
      default: out.act = 'shrug';
    }
    E.log(S, 'chat', 'private:' + me, { npc, intent: intent.kind, x: x, reply: out.act, rx: out.x });
    return out;
  };
  /* Sometimes a contestant seeks the player out. Returns { npc, act, x, reason } or null. */
  A.approach = function (S, me, room) {
    const r = S.rng;
    if (!E.isAlive(S, me)) return null;
    const near = E.livingAI(S).filter(a => !S.ai.busy[a] && (!room || S.ai.where[a] === room));
    const options = [];
    near.forEach(a => {
      const rp = R(S, a, me), k = know(S, a), top = A.ranked(S, a).filter(y => y.id !== me && !(k.role === 'T' && k.known[y.id] === 'T'))[0];
      if (k.role === 'T' && k.known[me] === 'T') { const t = A.murderPick(S, a); if (t) options.push([{ npc: a, act: 'plot', x: t, reason: null }, 1.2]); return; }
      if (rp.susp > 0.4) options.push([{ npc: a, act: 'confront', x: null, reason: A.bestReason(S, a, me) || { k: 'gut' } }, 0.6 + rp.susp]);
      if (rp.trust > 0.22 && top && top.s > 0.3) options.push([{ npc: a, act: 'tip', x: top.id, reason: A.bestReason(S, a, top.id) || { k: 'gut' } }, 0.5 + rp.trust]);
      if (rp.trust > 0.15 && rp.ally < 0.3 && rp.susp < 0.3) options.push([{ npc: a, act: 'offer_ally', x: null, reason: null }, 0.4 + rp.trust]);
    });
    if (!options.length) return null;
    const pick = U.weighted(options, r);
    E.log(S, 'approach', 'private:' + me, pick);
    return pick;
  };

  /* ---------- the Round Table ---------- */
  A.rtBegin = function (S) { const T = S.ai.table = { heat: {}, firstAccuser: {}, pending: {}, last: null, n: 0, log: [] }; S.alive.forEach(id => { T.heat[id] = 0; }); };
  function applyStatement(S, st) {
    const T = S.ai.table, sp = st.speaker, x = st.target, tsp = tr(S, sp), strength = (0.45 + 0.55 * tsp.per) * (0.7 + 0.3 * tsp.conf);
    T.n++; T.last = sp; T.log.push(st);
    if (st.act === 'accuse' || st.act === 'pile' || st.act === 'counter' || st.act === 'bus') {
      T.heat[x] = (T.heat[x] || 0) + strength; if (!T.firstAccuser[x]) T.firstAccuser[x] = sp;
      S.ai.said[sp][x] = { stance: 'accuse', day: S.day }; T.pending[x] = sp; S.ai.heatHist[x] += strength;
      S.alive.forEach(l => { if (l === sp || l === x) return; sus(S, l, x, 0.075 * strength * A.cred(S, l, sp) * (1 - 0.6 * Math.max(0, R(S, l, x).trust)), 'accused_by', sp); });
      const rx = R(S, x, sp), tx = tr(S, x); rx.resent = c01(rx.resent + 0.1 + 0.2 * tx.gru); rx.trust = c11(rx.trust - 0.15); sus(S, x, sp, 0.05 + 0.05 * tx.par, 'accused_me');
      threatNote(S, sp, x);
      if (st.act === 'counter') delete T.pending[sp];
    } else if (st.act === 'defend_self') {
      delete T.pending[sp];
      const good = S.rng() < 0.35 + 0.5 * tsp.per * (1 - tsp.rea * 0.6);
      S.alive.forEach(l => { if (l !== sp) sus(S, l, sp, good ? -0.05 * strength : 0.025, good ? null : 'rattled'); });
      st.landed = good; if (good) T.heat[sp] = Math.max(0, (T.heat[sp] || 0) - 0.35);
    } else if (st.act === 'defend_other') {
      S.ai.said[sp][x] = { stance: 'defend', day: S.day };
      S.alive.forEach(l => { if (l !== sp && l !== x) sus(S, l, x, -0.04 * strength * A.cred(S, l, sp)); });
      R(S, x, sp).trust = c11(R(S, x, sp).trust + 0.12); T.heat[x] = Math.max(0, (T.heat[x] || 0) - 0.3 * strength);
    } else if (st.act === 'question') { T.pending[x] = sp; T.heat[x] = (T.heat[x] || 0) + 0.25 * strength; }
    else if (st.act === 'pass') delete T.pending[sp];
    E.log(S, 'statement', 'public', { speaker: sp, act: st.act, target: x || null, reason: st.reason || null });
    return st;
  }
  A.rtNext = function (S) {
    const T = S.ai.table, r = S.rng, cands = E.livingAI(S).filter(a => a !== T.last);
    if (!cands.length) return null;
    const a = U.weighted(cands.map(c => { const tc = tr(S, c), top = A.ranked(S, c)[0]; return [c, 0.25 + tc.conf * 0.5 + tc.imp * 0.3 + (T.pending[c] ? 2.6 : 0) + Math.max(0, (top ? top.s : 0) - 0.28) * 2.2]; }), r);
    const ta = tr(S, a), k = know(S, a), traitor = k.role === 'T';
    const ranked = A.ranked(S, a).filter(x => !(traitor && k.known[x.id] === 'T'));
    const hot = Object.keys(T.heat).filter(id => E.isAlive(S, id) && id !== a).sort((x, y) => T.heat[y] - T.heat[x])[0];
    let st = { speaker: a, act: 'pass', target: null, reason: null };
    if (T.pending[a]) {
      const by = T.pending[a], counter = E.isAlive(S, by) && !(traitor && k.known[by] === 'T') && (ta.rea > 0.55 || R(S, a, by).susp > 0.38) && r() < 0.6;
      st = counter ? { speaker: a, act: 'counter', target: by, reason: A.bestReason(S, a, by) || { k: 'accused_me' } } : { speaker: a, act: 'defend_self', target: by, reason: null };
    } else {
      const hotIsMine = traitor && hot && k.known[hot] === 'T';
      const friend = hot && T.heat[hot] > 0.8 && R(S, a, hot).susp < 0.3 && (R(S, a, hot).ally > 0.35 || R(S, a, hot).trust > 0.45 || (hotIsMine && ta.loy > 0.55 && heatShare(S, hot) < 0.5));
      if (hotIsMine && heatShare(S, hot) >= 0.5 && ta.sp > 0.6 && ta.loy < 0.6 && r() < 0.6) st = { speaker: a, act: 'bus', target: hot, reason: { k: 'gut' } };
      else if (friend && r() < 0.6) st = { speaker: a, act: 'defend_other', target: hot, reason: null };
      else if (ranked.length && ranked[0].s >= 0.3 - ta.imp * 0.08) {
        const x = traitor && hot && !hotIsMine && T.heat[hot] > 0.5 && r() < 0.6 ? hot : ranked[0].id;
        st = { speaker: a, act: T.heat[x] > 0.6 ? 'pile' : 'accuse', target: x, reason: A.bestReason(S, a, x) || { k: 'gut' } };
      } else {
        const quiet = S.alive.filter(b => b !== a && !T.log.some(s => s.speaker === b));
        if (quiet.length) st = { speaker: a, act: 'question', target: U.pick(quiet, r), reason: { k: 'quiet' } };
      }
    }
    return applyStatement(S, st);
  };
  /* The human speaks: act is 'accuse' | 'defend_self' | 'defend_other' | 'question' | 'pass'. */
  A.rtHuman = function (S, me, act, target, reason) { return applyStatement(S, { speaker: me, act, target: target || null, reason: reason || null }); };
  A.rtPendingFor = (S, id) => S.ai.table && S.ai.table.pending[id];
  A.rtHeat = S => Object.assign({}, S.ai.table ? S.ai.table.heat : {});

  A.vote = function (S, a, candidates, dry) {
    const r = dry ? () => 0.5 : S.rng, ta = tr(S, a), k = know(S, a), traitor = k.role === 'T', pact = S.ai.pact[a];
    const pool = (candidates || S.alive).filter(b => b !== a);
    if (!pool.length) return null;
    return U.argmax(pool, b => {
      const rl = R(S, a, b), share = heatShare(S, b);
      if (traitor) {
        if (k.known[b] === 'T') return share >= 0.5 ? 0.55 * share * (1.3 - ta.loy) + 0.15 * ta.sp - 0.25 + r() * 0.05 : -1;
        return 0.5 * share + 0.3 * rl.susp + 0.12 * Math.min(2, S.ai.threat[a][b] || 0) + r() * 0.06;
      }
      return rl.susp + 0.25 * rl.resent * ta.gru - 0.15 * Math.max(0, rl.trust) - 0.2 * rl.ally + 0.35 * ta.con * share + (pact && pact.day === S.day && pact.target === b ? 0.15 * ta.loy : 0) + (r() - 0.5) * 0.1 * ta.imp;
    }, dry ? null : S.rng);
  };

  /* ---------- the turret ---------- */
  A.murderPick = function (S, a, spare) {
    const r = S.rng, ta = tr(S, a), all = E.murderTargets(S), kept = all.filter(b => !(spare || []).includes(b)), pool = kept.length ? kept : all, maxHeat = Math.max(1, ...pool.map(b => S.ai.heatHist[b] || 0));
    if (!pool.length) return null;
    return U.argmax(pool, b => {
      const rl = R(S, a, b), accusedUs = S.ai.said[b] && Object.keys(S.ai.said[b]).some(y => S.ai.said[b][y].day === S.day && S.ai.said[b][y].stance === 'accuse' && (y === a || fellow(S, a, y)));
      return 0.35 * Math.min(2, S.ai.threat[a][b] || 0) + 0.25 * rl.respect - 0.3 * (S.ai.heatHist[b] || 0) / maxHeat - (accusedUs ? 0.3 * ta.si : 0) - (S.ai.publicShield === b ? 1 : 0) + (S.ai.intent[a] && S.ai.intent[a].murder === b ? 0.5 : 0) + r() * 0.12;
    }, r);
  };
  A.recruitPick = function (S, a) {
    const pool = E.faithfulAlive(S).filter(b => !S.recruitRefusals.some(x => x.id === b)), maxHeat = Math.max(1, ...pool.map(b => S.ai.heatHist[b] || 0));
    if (!pool.length) return null;
    return U.argmax(pool, b => 0.5 * R(S, a, b).trust + 0.3 * R(S, a, b).respect + 0.3 * (1 - (S.ai.heatHist[b] || 0) / maxHeat) + S.rng() * 0.1, S.rng);
  };
  /* One proposal per AI Traitor: { id, kind, target, why } */
  A.turretProposals = function (S) {
    const can = E.canRecruit(S), n = E.traitorsAlive(S).length;
    return E.traitorsAlive(S).filter(a => isAI(S, a)).map(a => {
      const ta = tr(S, a), wantRecruit = can && S.rng() < (n <= 1 ? 0.85 : 0.5 - 0.2 * ta.risk);
      const target = wantRecruit ? A.recruitPick(S, a) : A.murderPick(S, a);
      if (wantRecruit && target) return { id: a, kind: 'recruit', target, why: 'trusted' };
      const m = wantRecruit ? A.murderPick(S, a) : target;
      return { id: a, kind: 'murder', target: m, why: (S.ai.threat[a][m] || 0) > 0.5 ? 'threat' : R(S, a, m).respect > 0.62 ? 'strong' : 'quiet' };
    }).filter(p => p.target);
  };
  /* Combine proposals (and the human Traitor's vote, if any) into one decision. Ties go to the longest-serving Traitor. */
  A.turretResolve = function (S, proposals, humanVotes) {
    const votes = proposals.map(p => ({ voter: p.id, kind: p.kind, target: p.target }));
    (humanVotes || []).forEach(v => { if (v && v.target) votes.push({ voter: v.voter, kind: v.kind === 'recruit' ? 'recruit' : 'murder', target: v.target }); });
    return E.councilDecision(S, votes);
  };
  /* The council talks it through. Given every nomination on the table, each AI Traitor holds or moves.
     props is changed in place. spare lists Faithful a human Traitor asked the council to leave alone.
     Returns [{ id, kind, target, moved, against }] in speaking order; against names an option the speaker argued down. */
  A.councilReact = function (S, props, humanVotes, spare) {
    const key = v => v.kind + ':' + v.target, r = S.rng, out = [];
    props.forEach(p => {
      const ta = tr(S, p.id), count = {};
      props.forEach(q => { count[key(q)] = (count[key(q)] || 0) + 1; });
      (humanVotes || []).forEach(v => { if (v && v.target) count[key(v)] = (count[key(v)] || 0) + 1.2; });
      const mine = key(p), best = Object.keys(count).filter(k => k !== mine).sort((x, y) => count[y] - count[x] || (x < y ? -1 : 1))[0];
      let moved = false, against = null;
      if (p.kind === 'murder' && (spare || []).includes(p.target) && r() < 0.45 + 0.35 * ta.con) { const alt = A.murderPick(S, p.id, spare); if (alt && alt !== p.target) { p.target = alt; p.why = 'quiet'; moved = true; } }
      if (!moved && best) {
        const i = best.indexOf(':'), kind = best.slice(0, i), target = best.slice(i + 1);
        const legal = kind === 'recruit' ? E.canRecruit(S) && E.faithfulAlive(S).includes(target) : E.murderTargets(S).includes(target);
        const shielded = kind === 'murder' && S.ai.publicShield === target;
        const yields = count[best] >= count[mine] && r() < U.clamp(0.3 + 0.4 * ta.con + 0.15 * ta.loy - 0.2 * ta.conf, 0.1, 0.9);
        if (legal && !shielded && yields) { p.kind = kind; p.target = target; p.why = 'agreed'; moved = true; } else against = { kind, target };
      }
      out.push({ id: p.id, kind: p.kind, target: p.target, moved, against });
    });
    return out;
  };
  A.respondRecruit = function (S, id) { const t = tr(S, id); return S.rng() < U.clamp(0.25 + 0.5 * t.sp - 0.45 * t.loy + 0.2 * t.risk, 0.1, 0.9); };
  A.onRecruited = function (S, id) {
    const k = know(S, id);
    S.order.forEach(b => { if (b !== id && k.known[b] === 'T') { const rl = R(S, id, b), rb = R(S, b, id); rl.trust = Math.max(rl.trust, 0.4); rl.ally = 0.5; rl.susp = 0; rb.trust = Math.max(rb.trust, 0.4); rb.ally = 0.5; rb.susp = 0; } });
    S.ai.threat[id] = {};
  };

  /* ---------- correspondence and the night's private work ---------- */
  /* What the public record says about one contestant: how they voted, who voted for them and who named them at the table. Nothing here is secret. */
  A.record = function (S, about) {
    const votes = [], votedBy = [], namedBy = [];
    S.votes.forEach(v => {
      if (v.secret) return;
      v.ballots.forEach(b => {
        if (b.voter === about) votes.push({ day: v.day, target: b.target, banished: v.banished === b.target, role: E.revealedRole(S, b.target) || null });
        if (b.target === about) votedBy.push({ day: v.day, by: b.voter });
      });
    });
    S.log.forEach(e => { if (e.type === 'statement' && e.vis === 'public' && e.data.target === about && ['accuse', 'pile', 'counter', 'bus'].includes(e.data.act) && !namedBy.includes(e.data.speaker)) namedBy.push(e.data.speaker); });
    return { about, votes, votedBy, namedBy };
  };
  /* The name most talked about in public, for someone who has marked nobody. */
  A.talkOf = function (S, me) {
    const pool = S.alive.filter(b => b !== me);
    if (!pool.length) return null;
    return U.argmax(pool, b => (S.ai.heatHist[b] || 0) + S.rng() * 0.05, S.rng);
  };
  /* Who writes to this player tonight, and why. Returns { npc, act, x, reason }: act is 'tip', 'confront', 'offer_ally' or 'ask'. */
  A.nightCorrespondent = function (S, me) {
    const a = A.approach(S, me);
    if (a && a.act !== 'plot') return a;
    const pool = E.livingAI(S).filter(b => !fellow(S, b, me));
    if (!pool.length) return null;
    return { npc: U.pick(pool, S.rng), act: 'ask', x: null, reason: null };
  };

  /* ---------- the fire ---------- */
  A.fireChoice = function (S, a) {
    const ta = tr(S, a), top = A.ranked(S, a)[0], r = S.rng;
    if (isT(S, a)) return heatShare(S, a) < 0.25 && r() < 0.75 ? 'end' : 'banish';
    return top && top.s > 0.36 + ta.conf * 0.06 - ta.par * 0.12 ? 'banish' : 'end';
  };

  /* ---------- headless missions for simulated seasons ---------- */
  A.simMission = function (S, id, max, shieldCapable) {
    const team = E.team(S, id), r = S.rng;
    const contributions = team.map(m => ({ id: m.id, value: U.clamp(m.skill * (0.7 + 0.5 * r()), 0, 1), note: '' }));
    const score = U.clamp(U.sum(contributions.map(c => c.value)) / Math.max(1, team.length) * (0.9 + 0.4 * r()), 0, 1);
    return { success: score >= 0.5, score, fund: Math.round(score * max / 100) * 100, shield: shieldCapable && r() < 0.6 ? U.pick(team, r).id : null, contributions, summary: 'The mission was played by the simulator.', detail: { sim: true } };
  };

  /* Missions played by people: combine each human's real result with the AI contestants' simulated ones. */
  A.combineMission = function (S, id, max, perHuman, shieldCapable) {
    const team = E.team(S, id), r = S.rng;
    const contributions = team.map(m => {
      const sim = U.clamp(m.skill * (0.7 + 0.5 * r()), 0, 1), h = perHuman[m.id];
      if (!m.isHuman) return { id: m.id, value: sim, note: '' };
      if (h && h.score != null) return { id: m.id, value: U.clamp(+h.score || 0, 0, 1), note: String(h.note || '').slice(0, 90) };
      return { id: m.id, value: h ? sim : sim * 0.5, note: h ? '' : 'did not finish' };
    });
    const score = U.clamp(U.sum(contributions.map(c => c.value)) / Math.max(1, team.length), 0, 1);
    const claims = team.filter(m => m.isHuman && perHuman[m.id] && perHuman[m.id].shield).sort((x, y) => (perHuman[x.id].at || 0) - (perHuman[y.id].at || 0));
    const ais = team.filter(m => !m.isHuman);
    const shield = !shieldCapable ? null : claims.length ? claims[0].id : (ais.length && r() < 0.3 ? U.pick(ais, r).id : null);
    return { success: score >= 0.5, score, fund: Math.round(score * max / 100) * 100, shield, contributions, summary: '', detail: { humans: Object.keys(perHuman).length } };
  };

  /* ---------- a human who is out of the game may continue as an AI contestant from their own side ---------- */
  /* Someone who left as a Faithful knows no secrets, so they may return in any AI seat, drawn by lot, and the room may be told.
     Someone who left as a Traitor knows the whole conspiracy, so they stay out and watch. */
  A.takeoverCandidates = function (S, formerRole) { return formerRole === 'T' ? [] : E.livingAI(S); };
  A.takeover = function (S, former, id) {
    const c = E.who(S, id), f = E.who(S, former);
    c.isHuman = true; c.pid = f.pid; c.playedBy = f.playedBy || f.name; f.isHuman = false;
    S.humans = S.humans.map(h => h === former ? id : h);
    if (f.pid) S.control[f.pid] = id;
    const entries = [];
    S.ai.mem[id].slice(-24).forEach(m => { if (m.kind === 'rumour' && m.from && m.about) entries.push({ day: m.day, text: E.name(S, m.from) + ' told you they suspect ' + E.name(S, m.about) + '.' }); if (m.kind === 'promise' && m.to) entries.push({ day: m.day, text: 'You made a promise to ' + E.name(S, m.to) + (m.about ? ' about ' + E.name(S, m.about) : '') + '.' }); });
    A.ranked(S, id).slice(0, 3).forEach(x => { if (x.s > 0.3) entries.push({ day: S.day, text: 'You have had doubts about ' + E.name(S, x.id) + '.' }); });
    E.log(S, 'takeover', 'public', { id, former });
    return entries;
  };
})(typeof window !== 'undefined' ? window : globalThis);
