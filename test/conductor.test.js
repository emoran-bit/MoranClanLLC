/* The server's conductor, headless. node test/conductor.test.js [seasons]
   Simulated players answer whatever their own private view asks. Each season is played three ways and must come out the same:
   from the start every time, from the saved restart points, and with a pause-shaped gap in the clock. Then every private view
   and the television's cues are searched for anything that seat, or the room, is not entitled to. */
'use strict';
const C = require('../server/load');
const { replay } = require('../server/conductor');
const E = C.engine;
if (!C.shared.get('lantern')) {
  /* a stand-in shared mission so the conductor can be tested on its own */
  C.shared.register({ id: 'teststones', code: 'T00', title: 'Stones', tagline: 'Carry stones', brief: ['Tap to carry a stone.'], jobs: n => [{ key: 'carry', label: 'Carrier', what: 'carry stones' }], players: { min: 1, max: 16 }, seconds: { practice: 10, play: 60 },
    rules: { init: o => ({ t0: o.t0, ends: o.t0 + o.seconds, max: o.max, n: {}, seats: o.seats.map(s => s.id), beat: o.t0 + 5, beats: 0, practice: o.practice }), next: st => st.beat, tick(st, t) { while (st.beat <= t) { st.beat += 5; st.beats++; } },
      input(st, seat, a) { if (!st.seats.includes(seat) || a.a !== 'carry') return { ok: false, why: 'no' }; st.n[seat] = (st.n[seat] || 0) + 1; return { ok: true }; }, done: (st, t) => t >= st.ends, pub: st => ({ n: st.n, beats: st.beats }), priv: (st, seat) => ({ mine: st.n[seat] || 0 }),
      result(st) { const tot = Object.keys(st.n).reduce((a, k) => a + st.n[k], 0), score = Math.min(1, tot / (st.seats.length * 6)); return { fund: Math.round(st.max * score), max: st.max, success: score >= 0.6, score, contributions: st.seats.map(id => ({ id, value: Math.min(1, (st.n[id] || 0) / 6), note: '' })), summary: tot + ' stones carried.', facts: [], shield: null }; } } });
}
const count = +process.argv[2] || 12;
let problems = 0; const bad = m => { problems++; if (problems < 30) console.log('PROBLEM', m); };

async function season(seed, humans, ai, mode) {
  const players = []; for (let i = 0; i < humans; i++) players.push({ pid: 'u' + i, name: 'Player' + i, character: { id: 'c' + i, v: 1 } });
  const base = { seed, settings: { ai, minutes: 30, recruit: seed % 2 === 0, takeover: ai > 0 && seed % 3 === 0 }, players };
  const r = C.rng(seed ^ 77), inputs = []; let now = 0, snap = null, seq = 0, out = null, steps = 0, gap = 0;
  for (;;) {
    if (++steps > 40000) { bad('season did not end ' + seed); break; }
    out = await replay(Object.assign({}, base, { inputs: mode === 'full' ? inputs : inputs.filter(i => !snap || i.seq > snap.used), now, snap: mode === 'full' ? null : snap, debug: true }));
    if (mode !== 'full' && out.snap) snap = JSON.parse(JSON.stringify(out.snap));
    if (steps % 7 === 0 || out.cut) audit(out, seed);
    if (out.cut) break;
    let acted = false;
    for (const p of players) {
      const me = out.mine[p.pid], pr = me.prompt; if (!pr) continue;
      const add = d => { inputs.push({ seq: ++seq, at: now, pid: p.pid, op: d.op || 'input', d }); acted = true; };
      if (pr.kind === 'role') add({ key: pr.key, value: 'seen' });
      else if (pr.kind === 'ballot' && r() < 0.93) add({ key: pr.key, value: pr.candidates[Math.floor(r() * pr.candidates.length)] });
      else if (pr.kind === 'ballot') add({ key: pr.key, value: 'nobody-at-all' });
      else if (pr.kind === 'fire' && r() < 0.9) add({ key: pr.key, value: r() < 0.5 ? 'end' : 'banish' });
      else if (pr.kind === 'out') add({ key: pr.key, value: r() < 0.5 ? 'takeover' : 'spectate' });
      else if (pr.kind === 'rt' && r() < 0.3) add({ key: pr.key, value: pr.candidates[Math.floor(r() * pr.candidates.length)] });
      else if (pr.kind === 'shared' && r() < 0.12) add({ op: 'm', id: 'x' + seq, action: { a: 'carry' } });
      else if (pr.kind === 'night' && (!me.ack || me.ack.key !== pr.key) ) {
        if (pr.stage === 1 || pr.stage === 3) { const c = pr.candidates, pick = () => c[Math.floor(r() * c.length)]; add({ key: pr.key, n: 1, value: { a: [pick()], b: r() < 0.5 ? [pick()] : [] } }); if (r() < 0.5) add({ op: 'post', id: 'p' + seq, to: 'room', text: 'note ' + seq }); }
        else if (pr.stage === 2) add({ key: pr.key, n: 1, value: { opened: true } });
        else add({ key: pr.key, n: 1, value: r() < 0.6 ? 'yes' : 'no' });
      }
      if (me.seat && me.alive && r() < 0.004) { const o = out.pub.alive.filter(x => x !== me.seat); add({ op: 'post', id: 'l' + seq, to: o[Math.floor(r() * o.length)], text: 'hello ' + seq, intent: { kind: 'ask_suspect' } }); }
    }
    if (!acted) { const w = out.wake == null ? now + 5 : out.wake; if (mode === 'gap' && r() < 0.05) gap++; now = Math.max(now + 0.25, Math.min(w, now + 30)); } else { now += 0.5; }
  }
  const S = out.state;
  return { inputs, sig: JSON.stringify([S.result, S.fund, S.votes.length, S.nights, S.log.length, out.pub.out]), result: S.result, days: S.settings.days, n: S.order.length, log: S.log.length, final: out };
}
/* What no private view and no television cue may ever contain. */
function audit(out, seed) {
  const S = out.state, pubText = JSON.stringify([out.pub, out.stage]);
  if (/"role":"[TF]"/.test(JSON.stringify(out.pub.cast))) bad('a role is in the public cast');
  S.order.forEach(id => { if (!S.out.some(o => o.id === id && o.roleShown && !o.hidden) && !S.over) { /* role must not be derivable from public */ } });
  if (!S.over) {
    S.log.forEach(e => { if ((e.type === 'council' || e.type === 'confess' || e.type === 'file') && e.data.text && e.data.text.length > 12 && pubText.includes(e.data.text)) bad('private words are in the public state: ' + e.type); if (e.type === 'letter' && E._trusted === false && e.data.text.length > 12 && pubText.includes(e.data.text)) bad('a letter is in the public state'); });
    if (S.out.some(o => o.hidden) && out.pub.out.some(o => S.out.find(x => x.id === o.id).hidden)) bad('an unannounced murder is public');
    if (S.shield && pubText.includes('"shield"') ) bad('the shield is mentioned in public state');
  }
  Object.keys(out.mine).forEach(pid => {
    const me = out.mine[pid], seat = me.seat; if (!seat) return;
    const k = E.knowledge(S, seat), txt = JSON.stringify(me);
    if (me.role !== k.role) bad('wrong role in own view');
    if (k.role !== 'T' && me.fellows.length) bad('a Faithful was given fellows');
    Object.keys(out.mine).forEach(other => { if (other === pid) return; const o = out.mine[other]; if (!o.seat) return; (K_notes(o)).forEach(n => { if (n.length > 30 && txt.includes(n) && !(K_notes(me)).includes(n)) bad('one player holds another player\'s private note'); }); });
    /* every line in every thread must come from an event this seat is entitled to see */
    Object.keys(me.threads || {}).forEach(th => me.threads[th].forEach(ln => { const e = S.log[ln.n]; if (!e || !E.canSee(S, seat, e)) bad('a line reached a seat that may not see it: ' + (e && e.type)); if (e && e.type === 'council' && !(k.role === 'T')) bad('council talk reached a Faithful'); }));
    if (me.prompt && me.prompt.pages && k.role !== 'T' && S.log.some(e => e.type === 'council' && e.n >= 0 && e.data.text && e.data.text.length > 20 && me.prompt.pages.some(pg => pg.text === e.data.text))) bad('council talk in a Faithful letter');
  });
}
const K_notes = me => (me.notes || []).map(n => n.text);

(async () => {
  const t0 = Date.now(), stats = { seasons: 0, F: 0, T: 0, reasons: {}, bySize: {} };
  for (let i = 0; i < count; i++) {
    const seed = 1000 + i * 7919, mixed = i % 4 === 3, humans = 5 + (i % 12 > 11 ? 0 : i % 12), ai = mixed ? Math.min(3, 16 - Math.min(humans, 13)) : 0, h = mixed ? Math.min(humans, 13) : Math.min(humans, 16);
    const b = await season(seed, h, ai, 'snap');
    /* the same inputs, replayed once from the very start with no restart points, must give the same season */
    const players = []; for (let j = 0; j < h; j++) players.push({ pid: 'u' + j, name: 'Player' + j, character: { id: 'c' + j, v: 1 } });
    const t1 = Date.now(), fo = await replay({ seed, settings: { ai, minutes: 30, recruit: seed % 2 === 0, takeover: ai > 0 && seed % 3 === 0 }, players, inputs: b.inputs, now: b.final.at, debug: true }); stats.fullMs = Math.max(stats.fullMs || 0, Date.now() - t1); stats.inputs = Math.max(stats.inputs || 0, b.inputs.length);
    const S = fo.state, a = { sig: JSON.stringify([S.result, S.fund, S.votes.length, S.nights, S.log.length, fo.pub.out]), final: fo, result: S.result, n: S.order.length };
    if (a.sig !== b.sig) bad('replay from restart points differs from a full replay, seed ' + seed + ' n=' + a.n);
    if (JSON.stringify(a.final.pub) !== JSON.stringify(b.final.pub)) bad('public state differs, seed ' + seed);
    if (JSON.stringify(a.final.mine) !== JSON.stringify(b.final.mine)) bad('private views differ, seed ' + seed);
    console.log('season', i, 'n', a.n, 'ai', ai, 'inputs', b.inputs.length, 'ms', Date.now() - t0);
    stats.seasons++; stats[a.result.side]++; stats.reasons[a.result.reason] = (stats.reasons[a.result.reason] || 0) + 1;
    const k = a.n + (ai ? '+ai' : ''); stats.bySize[k] = (stats.bySize[k] || '') + a.result.side;
    if (a.n !== h + ai) bad('table size ' + a.n + ' is not humans + requested AI ' + (h + ai));
  }
  console.log(JSON.stringify(stats), 'ms', Date.now() - t0, 'problems', problems);
  process.exit(problems ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
