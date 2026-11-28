/* The Castle: words. Every line a contestant or the host says is built here from what the simulation decided.
   Text choice uses its own randomness so wording never changes a rule outcome. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, E = C.engine;
  const L = C.lines = {};
  const rnd = () => Math.random();
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const nm = (S, id) => id ? E.name(S, id) : 'someone';

  const OPEN = {
    polished: ['If I may.', 'With respect.', 'Allow me.', ''], blunt: ['Look.', 'Straight out.', 'No sense dressing it up.', ''],
    warm: ['I hate this part.', 'I say this kindly.', 'Bear with me.', ''], wry: ['Well, well.', 'Call me suspicious.', 'Forgive an old cynic.', ''],
    earnest: ['I have thought about this all day.', 'I might be wrong.', 'Honestly?', ''], player: ['']
  };
  L.reason = function (S, r, target) {
    const T = nm(S, target), x = r && r.x ? nm(S, r.x) : 'someone';
    const R = {
      voted_wrong: `${T} voted to banish ${x}, and ${x} was Faithful`,
      led_wrong: `${T} led the charge against ${x}, who turned out to be Faithful`,
      defended_traitor: `${T} stood up for ${x} right until we learned what ${x} was`,
      spared_traitor: `${T} never once voted for ${x}, and ${x} was a Traitor`,
      victim_suspected: `${x} had doubts about ${T}, and ${x} is the one who did not come down to breakfast`,
      gut: `there is something in the way ${T} watches the room`,
      accused_by: `${x} made a case against ${T} that I cannot shake`,
      told_by: `I have heard things about ${T} from someone I trust`,
      took_shield: `${T} took the shield while the rest of us lost the gold`,
      quiet: `${T} has said almost nothing`,
      probe_bad: `I asked ${T} a straight question and got a crooked answer`,
      accused_me: `${T} came for me the moment the room went quiet`,
      broke_pact: `${T} promised me one vote and cast another`,
      rattled: `${T} fell apart the moment anyone pushed`
    };
    return R[r && r.k] || R.gut;
  };
  const RT = {
    accuse: ['I will say it plainly. {T}. {R}.', 'My vote is going to {T} tonight, and here is why: {r}.', '{T}, I want to hear it from you, because {r}.', 'I keep coming back to {T}. {R}.'],
    pile: ['I am with that. {R}.', 'It is not only one of us who sees it. {R}.', 'Add my name to it. {T} has questions to answer.'],
    counter: ['Convenient, coming from you, {T}. {R}.', 'If we are throwing names, here is mine: {T}. {R}.', 'Interesting that {T} wants eyes on me. {R}.'],
    bus: ['I did not want to say this, but I cannot defend {T} any longer.', 'I have stood by {T} all week. I am not sure I can tonight.'],
    defend_self: ['I am Faithful. I have been since the first night, and I will be when you banish the wrong person.', 'Look at how I have voted. Does that look like someone hiding?', 'You are wasting a banishment on me, and the Traitors are enjoying every second of it.', 'Ask me anything. I have nothing to keep from this table.'],
    defend_other: ['Not {T}. I would stake my place here on {T}.', 'You are all looking the wrong way. {T} is as Faithful as anyone at this table.', 'Leave {T} be. You will regret that vote by breakfast.'],
    question: ['{T}, you have been very quiet. Who would you banish tonight?', 'I would like to hear from {T}. Silence is a choice in this room.', '{T}. You have watched all of this without a word. Why?'],
    pass: ['I have nothing I would stand behind yet.', 'I am listening. That is all, for now.']
  };
  L.rt = function (S, st) {
    const c = E.who(S, st.speaker), voice = c.voice || 'polished', r = st.target ? L.reason(S, st.reason, st.target) : '';
    let line = pick(RT[st.act] || RT.pass).replace(/\{T\}/g, nm(S, st.target)).replace(/\{R\}/g, cap(r)).replace(/\{r\}/g, r);
    if (st.act === 'defend_self' && st.landed === false) line += ' ' + pick(['I... that is all I have.', 'Why is everyone looking at me like that?']);
    const open = pick(OPEN[voice] || ['']), tic = c.tic && c.tic.length && rnd() < 0.18 ? ' ' + pick(c.tic) : '';
    return (open ? open + ' ' : '') + line + tic;
  };
  const ROOM = { drawing: 'the drawing room', hall: 'the entrance hall', library: 'the library', billiards: 'the billiards room', gardens: 'the gardens' };
  L.room = k => ROOM[k] || 'the castle';
  /* What the shared screen may show of a conversation between two contestants. */
  L.overheard = function (S, h) {
    const A = nm(S, h.a), B = nm(S, h.b), X = h.x ? nm(S, h.x) : null, where = cap(L.room(h.room));
    if (h.heard === 'none') return h.room === 'gardens' ? `${A} and ${B} walk the gardens, out of earshot.` : `${A} and ${B} are deep in the library stacks.`;
    if (h.heard === 'part') return `${where}: ${A} and ${B} lower their voices.` + (X && rnd() < 0.5 ? ` One name carries: ${X}.` : '');
    if (h.act === 'confide' && X) return `${where}: ${A} tells ${B}, "Between us, I do not trust ${X}."`;
    if (h.act === 'pact' && X) return h.ok ? `${where}: ${A} and ${B} shake hands on something.` : `${where}: ${B} shakes their head at ${A}.`;
    if (h.act === 'probe') return `${where}: ${A} has ${B} cornered with questions.`;
    if (h.act === 'vouch' && X) return `${where}: ${A} tells ${B} that ${X} can be trusted.`;
    if (h.act === 'warn') return `${where}: ${A} murmurs a warning to ${B}.`;
    return `${where}: ${A} and ${B} are laughing about something. For now.`;
  };
  /* A private note for one human, from a contestant who sought them out. */
  L.approach = function (S, a) {
    const N = nm(S, a.npc), X = a.x ? nm(S, a.x) : null;
    if (a.act === 'tip' && X) return `${N} draws you aside: "Watch ${X}. ${cap(L.reason(S, a.reason, a.x))}."`;
    if (a.act === 'confront') return `${N} stops you in the corridor: "I am not sure of you. Change my mind at the table tonight."`;
    if (a.act === 'offer_ally') return `${N} catches your eye across the room: "You and I should look out for each other."`;
    if (a.act === 'plot' && X) return `${N} passes close and says, barely moving their lips: "${X}. Tonight."`;
    return `${N} nods to you and says nothing.`;
  };
  const WHY = { threat: 'is getting too close to us', strong: 'is too sharp to leave alive', quiet: 'will not be missed by the loud ones', trusted: 'is trusted by everyone, which makes them useful' };
  L.proposal = (S, p) => p.kind === 'recruit' ? `${nm(S, p.id)} wants to recruit ${nm(S, p.target)}: "${cap(nm(S, p.target))} ${WHY.trusted}."` : `${nm(S, p.id)} wants ${nm(S, p.target)} gone: "${cap(nm(S, p.target))} ${WHY[p.why] || WHY.quiet}."`;

  L.host = {
    welcome: S => ['Good evening, and welcome to Castle ' + (C.crest ? C.crest.house() : 'Moran') + '.', `${S.order.length} of you have come to win a fortune. Some of you have come to steal it.`, 'Among you sit the Traitors. By night they murder. By day they smile.', 'The rest of you are Faithful. Find the Traitors, banish them, and the gold is yours.', 'Look to your phones. Your fate is sealed inside.'],
    sealed: () => ['Now you know what you are. Tell no one.'],
    breakfast: (S, info) => info.first ? ['Day one. Eat well. Every chair is filled, which will not last.'] : info.murdered ? ['Last night the Traitors met.', `${nm(S, info.murdered)} will not be joining us. ${nm(S, info.murdered)} has been murdered.`] : ['Last night the Traitors met.', 'And yet every chair is filled. Ask yourselves why.'],
    morning: () => ['The castle is yours until the mission. Talk. Listen. Decide whom you believe.'],
    strategy: () => ['The Round Table is near. Make your promises now, and decide which ones you mean.'],
    mission: def => (def && def.hostIntro && def.hostIntro.length ? def.hostIntro : ['Today you earn your gold.']).concat(['Each of you plays on your own phone. Everything you win goes into one fund.']),
    missionNone: () => ['Today’s mission is played out of sight.'],
    result: (S, rec) => [`You have added ${U.money(rec.fund)} of a possible ${U.money(rec.max)}.`, `The fund stands at ${U.money(S.fund)}.`].concat(rec.shieldTo ? ['A shield was won today. Whoever carries it cannot be murdered tonight.'] : []),
    table: () => ['Welcome to the Round Table.', 'One of you will not leave this room a contestant. Speak.'],
    vote: () => ['The time for talk is over. Cast your votes.'],
    revote: () => ['A tie. Those who are tied will sit silent while the rest of you vote again.'],
    lots: () => ['Still tied. Fate will decide.'],
    banished: (S, info) => [`${nm(S, info.id)}. You have received the most votes. Before you leave us: are you Faithful, or are you a Traitor?`],
    night: () => ['Night falls on the castle.', 'Take up your phones, every one of you, and keep your faces still.'],
    done: () => ['The Traitors have made their decision.'],
    intermission: () => ['We pause here. Stretch, pour something, trust no one.'],
    finale: (S, info) => (info.murdered ? [`In the night, ${nm(S, info.murdered)} was murdered.`] : ['Everyone has survived the last night.']).concat(['You are the last. One final mission, and then the fire.']),
    fire: () => ['The fire is lit.', 'You may end the game now and share what is in the fund, or you may banish again.', 'If even one Traitor stands among you when the game ends, the Traitors take it all.'],
    fireAgain: () => ['Not all of you wished to stop. So you will banish again.'],
    end: (S, r) => r.side === 'F' ? ['There are no Traitors among you.', 'The Faithful have won.'] : ['There was a Traitor among you to the last.', 'The Traitors take everything.']
  };
})(typeof window !== 'undefined' ? window : globalThis);
