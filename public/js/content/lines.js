/* The Castle: words. Every line a contestant or the host says is built here from what the simulation decided.
   Text choice uses its own randomness so wording never changes a rule outcome. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, E = C.engine;
  const L = C.lines = {};
  /* L.seed(fn) gives the wording a seeded generator, so a season replayed on the server reads the same every time. */
  let source = null;
  L.seed = fn => { source = fn || null; };
  const rnd = () => (source || Math.random)();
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

  /* ---------- correspondence ---------- */
  /* What a player's letter says when they choose what to write about rather than typing it. */
  L.intent = function (S, i) {
    const X = i && i.x ? nm(S, i.x) : null;
    const T = { greet: 'Good evening. I thought we should talk.', smalltalk: 'Tell me about yourself. The truth, if you can spare it.', ask_suspect: 'Who do you suspect?', ask_about: X ? `What do you make of ${X}?` : 'Whom should I be watching?', accuse: X ? `I think ${X} is a Traitor.` : 'I have my doubts about someone.', vouch: X ? `I trust ${X}. I think you should too.` : 'There is someone I trust.', ally: 'Shall we look out for each other?', ask_vote: 'How will you vote at the Round Table?', pact: X ? `Vote with me against ${X}?` : 'Will you vote with me?', ask_role: 'Tell me plainly. Are you Faithful?' };
    return T[i && i.kind] || T.greet;
  };
  const REPLY = {
    greet: ['Good evening. I wondered who would write first.', 'Evening. Say what you came to say.'],
    greet_warm: ['There you are. I was hoping you would write.', 'A friendly hand at last. I am glad of it.'],
    greet_cold: ['Yes? I am listening, for now.', 'I am not sure what you want from me.'],
    bio: ['{BIO}'],
    evade: ['I would rather not put names on paper.', 'Ask me again when I am surer of you.'],
    no_read: ['Honestly, I have nothing solid. Not yet.', 'I cannot read this table at all, and I distrust anyone who says they can.'],
    share_suspect: ['{X}. {R}.', 'If you want a name from me, it is {X}. {R}.'],
    deny_role: ['I am Faithful, and I will not dignify the question further.', 'Faithful. As I hope you are.'],
    vouch_for: ['{X} is sound. I would put money on it.', 'I trust {X}. Leave {X} out of it.'],
    cant_read: ['I cannot read {X} at all.', '{X}? I go back and forth.'],
    think_guilty: ['{X} is a Traitor. {R}.', 'I am nearly sure of {X}. {R}.'],
    uneasy: ['Something about {X} sits badly with me. {R}.', 'I would not turn my back on {X}. {R}.'],
    deny_to_you: ['You have this wrong, and I will remember that you thought it.', 'Me? Look harder. Somebody is steering you.'],
    deflect: ['You are looking the wrong way. Try {X}.', 'I would look at {X} long before anyone else.'],
    disagree: ['No. I will not hear that about {X}.', 'You are wrong about {X}, and I would be careful where you say it.'],
    agree: ['Yes. I have thought the same about {X}.', 'Then we see {X} the same way.'],
    consider: ['{X}? I had not looked there. I will watch.', 'Perhaps. I will think about {X}.'],
    disagree_vouch: ['I cannot agree. I do not trust {X}.', 'You may vouch for {X}. I will not.'],
    noted: ['If you vouch for {X}, I will ease off.', 'Noted. I will give {X} more room.'],
    ally_yes: ['Yes. You and I look out for each other from now on.', 'Agreed. Tell me what you hear and I will do the same.'],
    ally_no: ['Not yet. Earn it.', 'I keep my own counsel for now.'],
    tell_vote: ['As things stand, my vote goes to {X}.', '{X}, unless tonight changes my mind.'],
    pact_no: ['I will not promise that.', 'No. I am not ready to vote for {X}.'],
    pact_yes: ['Done. {X} has both our votes.', 'You have my word: {X}.'],
    plan_doubt: ['{X}? Too obvious. It would point straight at us.'],
    plan_ok: ['{X}. Agreed.'],
    shrug: ['I do not know what to say to that.', 'Hm.']
  };
  /* The reply an AI contestant writes back. out is what agents.talk returned. */
  L.reply = function (S, out) {
    const c = E.who(S, out.speaker), r = out.reason && out.x ? cap(L.reason(S, out.reason, out.x)) : '';
    let line = pick(REPLY[out.act] || REPLY.shrug).replace(/\{X\}/g, nm(S, out.x)).replace(/\{R\}\.?/g, r ? r + '.' : '').replace(/\{BIO\}/g, (c && c.bio) || 'There is not much to tell.').replace(/\s+/g, ' ').trim();
    if (out.ask) line += ' ' + pick(['And you? Who is on your mind?', 'Your turn. Whom do you doubt?']);
    return line;
  };
  /* The letter a contestant slips under a door at night. a is what agents.nightCorrespondent returned. */
  L.nightLetter = function (S, a) {
    const X = a.x ? nm(S, a.x) : null;
    if (a.act === 'tip' && X) return pick([`I cannot sleep. Watch ${X}. ${cap(L.reason(S, a.reason, a.x))}. Tell me if you see it too.`, `One name before morning: ${X}. ${cap(L.reason(S, a.reason, a.x))}. What do you make of it?`]);
    if (a.act === 'confront') return pick(['I will be honest, since nobody else is. I am not sure of you. Tell me why I should be.', 'Your name keeps coming to me in the dark. Change my mind before the Round Table.']);
    if (a.act === 'offer_ally') return pick(['You and I should look out for each other. Say yes and I will tell you what I hear.', 'I have watched you all day and I think you are straight. Shall we stand together?']);
    return pick(['I cannot sleep. Who do you think it is?', 'Every creak in this house sounds like a Traitor to me. Whom do you doubt?']);
  };
  /* The Castellan's reading of the public record on one contestant. rec is what agents.record returned. */
  L.file = function (S, rec) {
    const T = nm(S, rec.about), out = [`The public record on ${T}.`];
    if (!rec.votes.length) out.push(`${T} has not yet cast a vote.`);
    else {
      const parts = rec.votes.map(v => `day ${v.day}, for ${nm(S, v.target)}` + (v.banished ? (v.role === 'T' ? ' (banished, a Traitor)' : v.role === 'F' ? ' (banished, Faithful)' : ' (banished)') : ''));
      const withRoom = rec.votes.filter(v => v.banished).length;
      out.push(`Votes cast: ${parts.join('; ')}.`);
      out.push(withRoom === rec.votes.length ? `${T} has voted with the room every time.` : withRoom === 0 ? `${T} has never once voted with the room.` : `${T} voted with the room ${withRoom} time${withRoom === 1 ? '' : 's'} in ${rec.votes.length}.`);
    }
    out.push(rec.votedBy.length ? `Votes received: ${rec.votedBy.length}, from ${U.list([...new Set(rec.votedBy.map(v => nm(S, v.by)))])}.` : `Nobody has yet voted for ${T}.`);
    if (rec.namedBy.length) out.push(`Named aloud at the table by ${U.list(rec.namedBy.map(id => nm(S, id)))}.`);
    out.push('The record does not say who is lying. It only says where to look.');
    return out.join(' ');
  };
  const CWHY = { threat: 'is getting too close to us', strong: 'is too sharp to leave at the table', quiet: 'will not be missed by the loud ones', trusted: 'is trusted by everyone, which makes them useful', agreed: 'is the name we can all live with' };
  /* A Traitor's words in council. v: { kind, target, why, moved, against } */
  L.council = function (S, v) {
    const X = nm(S, v.target);
    if (v.moved) return pick([`Very well. ${X}.`, `I can live with ${X}. You have my voice.`, `${X}, then. Let it be quick.`]);
    if (v.against) return pick([`Not ${nm(S, v.against.target)}. I hold to ${X}.`, `I hear you, and I still say ${X}.`]);
    if (v.kind === 'recruit') return pick([`I would offer ${X} a place. ${cap(X)} ${CWHY.trusted}.`, `Not a murder tonight. ${X} could be one of us.`]);
    return pick([`${X}. ${cap(X)} ${CWHY[v.why] || CWHY.quiet}.`, `My name is ${X}: ${X} ${CWHY[v.why] || CWHY.quiet}.`]);
  };
  L.councilAlone = n => n > 1 ? 'No one else sits on the council tonight. The decision belongs to those of you who hold a phone. Agree on a name, or the oldest hand among you decides.' : 'You are the last of your kind. The decision tonight is yours alone. Choose with care: a quiet murder buys you a day, a loud one buys you a noose.';
  L.councilMark = (S, v) => v.kind === 'recruit' ? `would offer ${nm(S, v.target)} a place` : `names ${nm(S, v.target)}`;
  /* The four stages of the Midnight ritual, in words that mean the same to everyone. */
  L.stages = ['Names', 'The letter', 'The reply', 'The seal'];
  L.sealed = {
    council: (S, d) => (d.kind === 'recruit' ? `The council offers ${nm(S, d.target)} a place tonight.` : d.kind === 'murder' ? `The council has chosen ${nm(S, d.target)}.` : 'The council has chosen nobody tonight.') + ' A seal cannot be taken back, and what is sealed tonight is learned by the house at breakfast. Do you set your seal to it?',
    offer: from => (from === 'host' ? 'The Castellan offers you a place among the Traitors.' : 'The Traitors offer you a place among them.') + ' Accept, and you are one of them from tonight. Refuse, and nobody will ever know you were asked. Do you accept?',
    predict: (S, about) => `Your sealed prediction. It will be opened when the season ends, and the Castellan remembers who read the table rightly. Is ${nm(S, about)} a Traitor?`
  };
  L.closing = {
    murdered: (S, x) => `It is done. ${nm(S, x)} will not come down to breakfast.`,
    shielded: (S, x) => `A shield turned the blade. ${nm(S, x)} lives.`,
    recruited: (S, x) => `${nm(S, x)} has accepted, and is one of you.`,
    refused: (S, x) => `${nm(S, x)} refused the offer.`,
    joined: () => 'You are a Traitor now. Open your sealed letter again to read it.',
    declined: () => 'You refused the offer. Nobody will ever know you were asked.',
    predicted: (S, x, a) => `Sealed: you believe ${nm(S, x)} is ${a === 'yes' ? 'a Traitor' : 'Faithful'}. It will be opened at the end.`,
    plain: () => 'Your night is sealed. Sleep, if you can.'
  };

  L.host = {
    welcome: S => ['Good evening, and welcome to my castle.', `${S.order.length} of you have come to win a fortune. Some of you have come to steal it.`, 'Among you sit the Traitors. By night they murder. By day they smile.', 'The rest of you are Faithful. Find the Traitors, banish them, and the gold is yours.', 'Look to your phones. Your fate is sealed inside.'],
    sealed: () => ['Now you know what you are. Tell no one.', 'You may write to anyone in this house at any time. Everybody will be writing. That is the point.'],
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
    night: () => ['Midnight. Every one of you will now retire to your private chamber.', 'Take up your phones and keep your faces still. All of you have work to do tonight, and it will take each of you exactly as long.'],
    done: () => ['The night is sealed. What was decided, you will learn at breakfast.'],
    privacy: () => ['Before you look: hold your phone close, turn off keyboard clicks and message previews, and never show your screen.'],
    intermission: () => ['We pause here. Stretch, pour something, trust no one.'],
    finale: (S, info) => (info.murdered ? [`In the night, ${nm(S, info.murdered)} was murdered.`] : ['Everyone has survived the last night.']).concat(['You are the last. One final mission, and then the fire.']),
    fire: () => ['The fire is lit.', 'You may end the game now and share what is in the fund, or you may banish again.', 'If even one Traitor stands among you when the game ends, the Traitors take it all.'],
    fireAgain: () => ['Not all of you wished to stop. So you will banish again.'],
    end: (S, r) => r.side === 'F' ? ['There are no Traitors among you.', 'The Faithful have won.'] : ['There was a Traitor among you to the last.', 'The Traitors take everything.']
  };
})(typeof window !== 'undefined' ? window : globalThis);
