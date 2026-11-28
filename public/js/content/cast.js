/* The Castle: the cast and the host. All characters are original.
   Traits are hidden from the player and independent of role; roles are drawn later by lot.
   si strategic intelligence · ei emotional intelligence · per persuasiveness · dec deception · loy loyalty · par paranoia · obs observation
   rea emotional reactivity · sp self-preservation · con conformity · imp impulsivity · risk risk tolerance · gru grudge retention · conf confidence */
(function (root) {
  'use strict';
  const C = root.CASTLE;
  const t = (si, ei, per, dec, loy, par, obs, rea, sp, con, imp, risk, gru, conf) => ({ si, ei, per, dec, loy, par, obs, rea, sp, con, imp, risk, gru, conf });
  const face = (nose, chin, brow, jaw) => ({ nose, chin, brow, jaw });

  C.host = {
    name: 'Octavia Wren', title: 'the Castellan',
    portrait: { face: face(0.7, 0.45, 0.6, 0.3), hair: 'bun', neck: 'high', glasses: false, earring: true, tint: 'burgundy', flip: true }
  };

  C.cast = [
    { id: 'odalys', name: 'Odalys Varga', short: 'Odalys', age: 41, job: 'Auctioneer', voice: 'polished',
      bio: 'Sells other people’s heirlooms for a living and has never once been outbid on a bluff.',
      tic: ['Going once.', 'I know a reserve price when I see one.'],
      traits: t(.78, .7, .85, .8, .45, .35, .7, .3, .75, .3, .35, .7, .6, .9),
      portrait: { face: face(.55, .4, .5, .3), hair: 'bob', neck: 'pearls', earring: true, tint: 'burgundy', flip: false } },
    { id: 'tobias', name: 'Tobias Hale', short: 'Tobias', age: 29, job: 'Mountain guide', voice: 'warm',
      bio: 'Has talked strangers down from ledges and believes most people are better than their worst hour.',
      tic: ['One step at a time.', 'Nobody gets left on the hill.'],
      traits: t(.5, .82, .6, .3, .9, .2, .65, .35, .35, .55, .3, .6, .25, .6),
      portrait: { face: face(.5, .7, .6, .7), hair: 'crop', beard: 'short', neck: 'collar', tint: 'forest', flip: true } },
    { id: 'mireille', name: 'Mireille Okafor', short: 'Mireille', age: 35, job: 'Barrister', voice: 'polished',
      bio: 'Cross-examines for a living and treats every breakfast as a hostile witness.',
      tic: ['Let the record show it.', 'Answer the question I asked.'],
      traits: t(.88, .55, .9, .6, .55, .45, .8, .4, .6, .2, .3, .5, .7, .9),
      portrait: { face: face(.4, .5, .45, .4), hair: 'cloud', neck: 'brooch', earring: true, tint: 'plum', flip: false } },
    { id: 'ignatius', name: 'Ignatius Brandt', short: 'Iggy', age: 58, job: 'Retired detective', voice: 'wry',
      bio: 'Thirty years of interviews taught him that the calm ones are either innocent or very good.',
      tic: ['Thirty years, and it is always the paperwork.', 'I have seen this face across a table before.'],
      traits: t(.75, .65, .55, .5, .7, .6, .9, .25, .5, .25, .2, .4, .75, .7),
      portrait: { face: face(.8, .6, .8, .8), hair: 'bald', moustache: true, neck: 'collar', glasses: true, tint: 'slate', flip: true } },
    { id: 'saoirse', name: 'Saoirse Lindqvist', short: 'Saoirse', age: 24, job: 'Chess streamer', voice: 'blunt',
      bio: 'Sees every conversation six moves deep and forgets that other people can see her doing it.',
      tic: ['That is a forced line.', 'You are playing the position, not the board.'],
      traits: t(.95, .35, .45, .45, .5, .55, .75, .5, .65, .15, .45, .65, .5, .8),
      portrait: { face: face(.35, .35, .3, .2), hair: 'ponytail', neck: 'plain', glasses: true, tint: 'teal', flip: false } },
    { id: 'bartholomew', name: 'Bartholomew Adeyemi', short: 'Bart', age: 47, job: 'Vicar', voice: 'warm',
      bio: 'Hears confessions all week and has promised himself he will not judge anyone here. He is judging everyone here.',
      tic: ['I say this with love.', 'We are all carrying something.'],
      traits: t(.6, .9, .75, .55, .75, .3, .7, .3, .4, .6, .25, .35, .35, .65),
      portrait: { face: face(.6, .55, .5, .7), hair: 'crop', neck: 'high', tint: 'umber', flip: true } },
    { id: 'keziah', name: 'Keziah Thorne', short: 'Kez', age: 31, job: 'Casino dealer', voice: 'wry',
      bio: 'Watches hands for a living. Says she can tell a liar by what they do with their shoulders.',
      tic: ['House always notices.', 'You are holding your cards too tight.'],
      traits: t(.7, .75, .6, .85, .4, .5, .85, .3, .8, .35, .4, .75, .55, .75),
      portrait: { face: face(.45, .45, .4, .35), hair: 'braid', neck: 'plain', earring: true, tint: 'rose', flip: false } },
    { id: 'leopold', name: 'Leopold Castellanos', short: 'Leopold', age: 66, job: 'Retired diplomat', voice: 'polished',
      bio: 'Spent a career saying nothing beautifully. Finds direct questions faintly rude.',
      tic: ['One would not wish to speculate.', 'In my experience, the door is always left ajar.'],
      traits: t(.8, .8, .8, .9, .5, .3, .65, .15, .7, .5, .1, .3, .65, .85),
      portrait: { face: face(.75, .5, .7, .6), hair: 'quiff', neck: 'brooch', tint: 'ochre', flip: true } },
    { id: 'priya', name: 'Priya Ramaswamy', short: 'Priya', age: 38, job: 'Forensic accountant', voice: 'blunt',
      bio: 'Finds the number that does not add up and then finds who put it there.',
      tic: ['The numbers do not lie. People do.', 'Show me the ledger.'],
      traits: t(.9, .45, .55, .4, .65, .5, .9, .35, .5, .2, .2, .35, .7, .7),
      portrait: { face: face(.5, .4, .45, .3), hair: 'long', neck: 'pearls', glasses: true, tint: 'forest', flip: false } },
    { id: 'caspian', name: 'Caspian Doyle', short: 'Caspian', age: 27, job: 'Stage magician', voice: 'wry',
      bio: 'Misdirection is his whole trade, which is exactly why nobody believes a word he says.',
      tic: ['Watch the other hand.', 'Nothing up my sleeve. Almost nothing.'],
      traits: t(.65, .7, .8, .9, .35, .4, .7, .45, .7, .3, .65, .85, .4, .85),
      portrait: { face: face(.6, .65, .5, .4), hair: 'waves', neck: 'collar', tint: 'plum', flip: true } },
    { id: 'winifred', name: 'Winifred Achterberg', short: 'Winifred', age: 72, job: 'Crossword setter', voice: 'wry',
      bio: 'Has spent fifty years hiding answers in plain sight and resents being underestimated only slightly less than she enjoys it.',
      tic: ['Seven letters, begins with T.', 'The clue is always fair. The solver is not.'],
      traits: t(.85, .6, .5, .7, .6, .35, .85, .2, .45, .25, .15, .45, .8, .7),
      portrait: { face: face(.65, .35, .6, .25), hair: 'topknot', neck: 'pearls', glasses: true, tint: 'slate', flip: false } },
    { id: 'dashiell', name: 'Dashiell Nakamura', short: 'Dash', age: 33, job: 'Foreign correspondent', voice: 'blunt',
      bio: 'Has filed from three coups. Assumes every official statement is a lie until it is corroborated twice.',
      tic: ['Who is my second source?', 'That is a quote, not a fact.'],
      traits: t(.7, .5, .65, .5, .55, .75, .8, .55, .55, .15, .55, .8, .6, .75),
      portrait: { face: face(.5, .6, .55, .55), hair: 'crop', neck: 'plain', tint: 'teal', flip: true } },
    { id: 'rosalind', name: 'Rosalind Mbeki', short: 'Rosalind', age: 44, job: 'Drama teacher', voice: 'warm',
      bio: 'Can cry on cue and knows when someone else is doing it. Loves a scene and usually causes one.',
      tic: ['Darling, that was a performance.', 'I direct teenagers. You do not frighten me.'],
      traits: t(.55, .85, .8, .75, .6, .45, .75, .75, .5, .45, .6, .55, .55, .8),
      portrait: { face: face(.45, .5, .4, .45), hair: 'curls', neck: 'brooch', earring: true, tint: 'rose', flip: false } },
    { id: 'emeric', name: 'Emeric Vasseur', short: 'Emeric', age: 52, job: 'Sommelier', voice: 'polished',
      bio: 'Can name a vintage from one sip and a snob from one sentence. Goes very quiet when he is thinking.',
      tic: ['It needs to breathe.', 'There is a note here I do not care for.'],
      traits: t(.65, .6, .5, .6, .6, .4, .8, .3, .6, .6, .2, .3, .5, .55),
      portrait: { face: face(.85, .45, .65, .5), hair: 'crop', beard: 'full', neck: 'collar', tint: 'burgundy', flip: true } },
    { id: 'juniper', name: 'Juniper Halloran', short: 'Juniper', age: 22, job: 'Philosophy student', voice: 'earnest',
      bio: 'Believes honesty is a duty and is about to find out how expensive that belief can be.',
      tic: ['But is that actually true?', 'I would rather be wrong out loud.'],
      traits: t(.6, .6, .5, .2, .85, .4, .55, .65, .3, .5, .6, .5, .3, .5),
      portrait: { face: face(.35, .35, .3, .25), hair: 'bun', neck: 'plain', tint: 'ochre', flip: false } },
    { id: 'gideon', name: 'Gideon Kowalczyk', short: 'Gideon', age: 39, job: 'Locksmith', voice: 'blunt',
      bio: 'Opens what other people have closed. Says little, misses less, and never forgets who slammed a door on him.',
      tic: ['Every lock tells you how it wants to be opened.', 'I will wait.'],
      traits: t(.6, .45, .35, .55, .7, .55, .85, .35, .55, .3, .25, .5, .9, .6),
      portrait: { face: face(.6, .75, .75, .85), hair: 'crop', beard: 'short', neck: 'plain', tint: 'umber', flip: true } }
  ];

  /* How a contestant performs in a mission: skill and nerve, both 0..1, from their hidden traits. */
  C.missionAbility = function (traits, missionId) {
    const k = { vault: [.6, .3, .1], cipher: [.65, .35, 0], clockwork: [.55, .35, .1], map: [.6, .3, .1], gallery: [.25, .75, 0], bells: [.3, .6, .1], maze: [.3, .4, .3], chests: [.4, .3, .3] }[missionId] || [.5, .4, .1];
    const skill = k[0] * traits.si + k[1] * traits.obs + k[2] * traits.risk;
    const nerve = C.util.clamp(0.25 + 0.45 * traits.conf + 0.3 * traits.risk - 0.35 * traits.rea, 0.05, 1);
    return { skill: C.util.clamp(skill, 0.05, 1), nerve };
  };
})(typeof window !== 'undefined' ? window : globalThis);
