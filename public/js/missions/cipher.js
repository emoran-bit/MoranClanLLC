/* The Castle: mission "The Cipher".
   A substitution cipher on a sheet of parchment. Every letter stands for another; the player reads the message before the candle burns down.
   Contract: js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;
  const ALPHA = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  /* Original sentences, in the voice of the keeper of the castle. 60 to 95 letters each. */
  const LONG = [
    'TRUST THE GUEST WHO ARGUES WITH YOU AND WATCH THE ONE WHO AGREES WITH EVERY WORD',
    'A LOCKED DOOR IN THIS HOUSE IS ONLY A PROMISE THAT SOMEBODY ELSE HOLDS THE KEY',
    'THE CANDLES ALWAYS BURN LOWEST IN THE ROOMS WHERE THE MOST HAS BEEN LEFT UNSAID',
    'NOBODY LIES AS WELL AS THE KIND FRIEND WHO WALKS YOU SAFELY BACK TO YOUR ROOM AT NIGHT',
    'COUNT THE PLACES AT THE TABLE TONIGHT BECAUSE THERE WILL BE ONE FEWER AT DAWN',
    'I HAVE KEPT THESE KEYS FOR FORTY WINTERS AND NOT ONE DOOR HAS EVER TOLD THE TRUTH',
    'THE QUIETEST VOICE AT THE TABLE IS OFTEN THE ONE THAT DECIDES WHO LEAVES US',
    'SUSPICION IS A LANTERN THAT SHOWS YOU EVERY FACE EXCEPT THE ONE HOLDING IT',
    'WHEN THE CLOCK STRIKES TWELVE THE HONEST SLEEP AND THE OTHERS PUT ON THEIR CLOAKS',
    'EVERY PORTRAIT ON MY WALLS ONCE SWORE AN OATH OF LOYALTY AND ONLY HALF OF THEM MEANT IT',
    'GOLD GOES MISSING FROM THE VAULT ONLY WHEN SOMEONE YOU LIKE IS STANDING GUARD',
    'THE LETTER YOU BURNED AT MIDNIGHT WAS READ BY THREE PEOPLE BEFORE IT REACHED YOU',
    'LISTEN CLOSELY AT BREAKFAST FOR THE ONE WHO IS NOT SURPRISED BY THE EMPTY CHAIR',
    'THOSE WHO SPEAK THE LOUDEST ABOUT LOYALTY HAVE USUALLY PRACTISED IN A MIRROR',
    'MY CASTLE FORGIVES A CLEVER THIEF FAR MORE EASILY THAN IT FORGIVES A CLUMSY LIAR',
    'A GOOD NAME IS THE ONLY ARMOUR YOU HAVE HERE AND IT RUSTS FASTER THAN YOU THINK'
  ];
  /* Shorter messages for the finale stage. 30 to 45 letters each. */
  const SHORT = [
    'KEEP YOUR CANDLE LIT AND YOUR DOOR BOLTED',
    'THE WALLS HEAR MORE THAN THE GUESTS SAY',
    'SOMEONE AT THIS TABLE IS WEARING A BORROWED FACE',
    'NO SECRET SURVIVES A SECOND GLASS OF WINE',
    'TRUST IS THE FIRST THING STOLEN HERE',
    'THE NIGHT BELONGS TO THOSE WITH COLD HANDS',
    'EVERY KEY IN MY HOUSE OPENS TWO DOORS',
    'A WHISPER TRAVELS FASTER THAN A SERVANT'
  ];

  const CSS = `
.m-cipher .c-root{position:absolute;inset:0;display:grid;gap:6px;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr) auto auto auto;grid-template-areas:"main" "sugg" "keys" "hint";
  background:radial-gradient(90% 70% at 82% 0%,rgba(255,180,95,.2),transparent 62%),repeating-linear-gradient(92deg,rgba(255,220,170,.016) 0 2px,transparent 2px 9px,rgba(0,0,0,.09) 9px 10px,transparent 10px 23px),linear-gradient(180deg,#221813,#120c0a)}
.m-cipher .c-root.wide{overflow:hidden;overflow:clip;grid-template-columns:minmax(0,1fr) 340px;grid-template-rows:auto minmax(0,1fr) auto auto;grid-template-areas:"main candle" "main sugg" "main hint" "keys keys";gap:12px 18px;padding:14px 16px 12px;box-shadow:inset 0 0 0 1px #050304,inset 0 0 0 2px rgba(128,106,60,.45),inset 0 0 60px rgba(0,0,0,.6)}
.m-cipher .c-main{grid-area:main;min-height:0;display:flex;align-items:center;justify-content:center}
.m-cipher .c-sheet{position:relative;width:100%;max-height:100%;display:flex;flex-direction:column;min-height:0;color:var(--ink);border-radius:2px 3px 2px 4px;
  background:radial-gradient(40% 30% at 12% 8%,rgba(150,105,45,.16),transparent 70%),radial-gradient(35% 40% at 92% 88%,rgba(140,95,40,.18),transparent 70%),radial-gradient(30% 20% at 70% 20%,rgba(255,250,225,.35),transparent 70%),linear-gradient(175deg,#ecdfbe,#dccb9f 60%,#d2bf90);
  box-shadow:inset 0 0 38px rgba(110,76,28,.4),inset 0 0 0 1px rgba(110,84,40,.55),0 12px 28px rgba(0,0,0,.7)}
.m-cipher .c-scroll{flex:1 1 auto;min-height:0;overflow-y:auto;overflow-x:hidden;padding:var(--pad);scrollbar-width:thin;scrollbar-color:#8a7445 transparent;overscroll-behavior:contain}
.m-cipher .c-msg{display:flex;flex-wrap:wrap;justify-content:center;gap:var(--rg) var(--wg)}
.m-cipher .c-word{display:flex;flex:none;gap:var(--lg)}
.m-cipher .c-tile{position:relative;flex:none;width:var(--tw);padding:0;margin:0;border:1.5px solid var(--ink);border-radius:1.5px;background:rgba(255,251,235,.38);display:grid;grid-template-rows:var(--ch) var(--gh);cursor:pointer;color:var(--ink);-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:background .12s,box-shadow .12s}
.m-cipher .c-ct{display:block;background:var(--ink);color:var(--gold);font:600 var(--cf)/var(--ch) var(--display);text-align:center;font-variant-numeric:lining-nums}
.m-cipher .c-pt{display:block;font:700 var(--gf)/var(--gh) var(--display);text-align:center;color:var(--ink);overflow:hidden}
.m-cipher .c-tile.sel{background:#fff8de;border-color:#4a0e20;box-shadow:0 0 0 2px var(--gold),0 3px 6px rgba(60,30,0,.45);z-index:1}
.m-cipher .c-tile.sel .c-ct{background:linear-gradient(180deg,#f3e0a8,#c9a45c);color:#2a1408}
.m-cipher .c-tile.sel:not(.lock) .c-pt:empty::after{content:"";display:block;margin:calc(var(--gh) - 6px) 22% 0;height:2px;background:#4a0e20}
.m-cipher .c-tile.lock{background:rgba(196,178,134,.62);cursor:default}
.m-cipher .c-tile.lock::after{content:"";position:absolute;right:-3px;bottom:-3px;width:7px;height:7px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#e0607a,#8d1f37 55%,#4a0e20);box-shadow:0 1px 1.5px rgba(0,0,0,.6)}
.m-cipher .c-tile:focus-visible{outline:2px solid var(--gold-hi);outline-offset:1px;box-shadow:0 0 0 5px var(--ink);z-index:2}
.m-cipher .c-solved .c-tile{background:rgba(143,191,166,.3);border-color:var(--forest)}
.m-cipher .c-solved .c-ct{background:var(--forest);color:#dcf3e6}
.m-cipher .c-shake{animation:m-cipher-shake .3s}
.m-cipher .c-tally{flex:none;display:flex;align-items:center;gap:10px;padding:5px var(--pad) 6px;border-top:1px dashed rgba(43,33,23,.6)}
.m-cipher .c-tally-h{flex:none;font:italic 16px/1 var(--text);color:var(--ink-soft)}
.m-cipher .c-tally-row{flex:1;display:flex;gap:2px;overflow-x:auto;scrollbar-width:none}
.m-cipher .c-f{flex:1 0 auto;min-width:15px;max-width:32px;display:grid;text-align:center}
.m-cipher .c-f b{font:600 15px/17px var(--display);background:var(--ink);color:var(--gold)}
.m-cipher .c-f i{font:normal 500 15px/17px var(--text);font-variant-numeric:lining-nums;color:var(--ink)}
.m-cipher .c-f.sel b{background:linear-gradient(180deg,#f3e0a8,#c9a45c);color:#2a1408;box-shadow:0 0 0 1.5px #4a0e20}
.m-cipher .c-f.done b{background:#6f6250;color:#e6d9b9}
.m-cipher .c-f.done i{color:var(--ink-soft)}
.m-cipher .c-candle{grid-area:candle;display:none;height:84px;position:relative;pointer-events:none}
.m-cipher .c-root.wide .c-candle{display:block}
.m-cipher .c-candle svg{position:absolute;right:26px;bottom:0;height:96px;width:60px;overflow:visible}
.m-cipher .c-halo{display:none;position:absolute;right:0;top:0;width:320px;height:240px;pointer-events:none;background:radial-gradient(130px 130px at calc(100% - 72px) 62px,rgba(255,196,110,.34),rgba(255,170,90,.1) 55%,transparent);animation:m-cipher-flick 3.3s ease-in-out infinite}
.m-cipher .c-root.wide .c-halo{display:block}
.m-cipher .c-flame{transform-origin:30px 30px;animation:m-cipher-flame 1.8s ease-in-out infinite}
.m-cipher .c-sugg{grid-area:sugg;min-height:0;align-self:start;display:grid;gap:4px;color:var(--ink);padding:10px 12px 12px;
  background:linear-gradient(178deg,#e3d6b4,#cfbd92);box-shadow:inset 0 0 22px rgba(110,76,28,.35),0 8px 18px rgba(0,0,0,.6);border-radius:2px}
.m-cipher .c-sugg[hidden]{display:none}
.m-cipher .c-sugg h3{margin:0 0 2px;font:600 15px/1.2 var(--display);letter-spacing:.16em;text-transform:uppercase;color:var(--ink-soft);border-bottom:1px solid rgba(43,33,23,.35);padding-bottom:5px}
.m-cipher .c-sugg-empty{margin:4px 0 0;font:italic 17px/1.3 var(--text);color:#5d5952}
.m-cipher .c-sugg-list{display:grid;gap:4px}
.m-cipher .c-sugg-item{display:flex;align-items:center;gap:6px;min-height:46px;animation:m-cipher-in .3s ease-out}
.m-cipher .c-sugg-text{flex:1;font:italic 18px/1.15 var(--text);color:#4a4744;transform:skewX(-7deg);transform-origin:left center;letter-spacing:.01em}
.m-cipher .c-sugg-text b{font-weight:600;color:#2f2c2a}
.m-cipher .c-sugg .btn{min-height:44px;padding:0 10px;font-size:14px;letter-spacing:.1em}
.m-cipher .c-sugg .btn.quiet{color:var(--ink-soft);border:1px solid rgba(43,33,23,.4)}
.m-cipher .c-sugg .btn.quiet:hover{color:var(--ink)}
.m-cipher .c-more{flex:none;font:italic 15px/1 var(--text);color:var(--ink-soft)}
.m-cipher .c-root:not(.wide) .c-sugg{padding:2px 8px;gap:0}
.m-cipher .c-root:not(.wide) .c-sugg h3,.m-cipher .c-root:not(.wide) .c-sugg-empty{display:none}
.m-cipher .c-root:not(.wide) .c-sugg-item:not(:first-child){display:none}
.m-cipher .c-root.wide .c-more{display:none}
.m-cipher .c-keys{grid-area:keys;display:flex;flex-wrap:wrap;justify-content:center}
.m-cipher .c-key{flex:0 0 calc(100% / var(--kcols));max-width:48px;height:46px;padding:2px 1.5px;margin:0;border:0;background:none;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.m-cipher .c-key span{position:relative;display:grid;place-items:center;height:100%;border-radius:3px;border:1px solid #2f220c;background:linear-gradient(180deg,#f3e0a8 0%,#cba85f 28%,#a8843f 72%,#7d6230 100%);
  box-shadow:inset 0 1px 0 rgba(255,255,255,.65),inset 0 -2px 0 rgba(0,0,0,.3),0 2px 3px rgba(0,0,0,.65);font:700 20px/1 var(--display);color:#261905;text-shadow:0 1px 0 rgba(255,242,205,.6)}
.m-cipher .c-key svg{width:22px;height:16px}
.m-cipher .c-key:hover span{filter:brightness(1.08)}
.m-cipher .c-key:active span{transform:translateY(1px);filter:brightness(.88)}
.m-cipher .c-key:focus-visible{outline:2px solid var(--gold-hi);outline-offset:-1px}
.m-cipher .c-key.used span{background:linear-gradient(180deg,#8f7a4c,#6b5a34 60%,#4f4226);color:#1d1508;text-shadow:none;box-shadow:inset 0 1px 0 rgba(255,255,255,.18),0 1px 2px rgba(0,0,0,.6)}
.m-cipher .c-key.used span::after{content:"";position:absolute;left:12%;right:12%;top:50%;height:2px;background:#1d1508;transform:rotate(-32deg);box-shadow:0 1px 0 rgba(255,236,190,.25)}
.m-cipher .c-key.sealed{cursor:default}
.m-cipher .c-key.sealed span{opacity:.55}
.m-cipher .c-key.sealed span::before{content:"";position:absolute;right:3px;top:3px;width:7px;height:7px;border-radius:50%;background:radial-gradient(circle at 35% 30%,#e0607a,#8d1f37 60%,#4a0e20)}
.m-cipher .c-hint{grid-area:hint;display:flex}
.m-cipher .c-hint .btn{flex:1;gap:8px;padding:0 12px;min-height:46px;white-space:normal}
.m-cipher .c-cost{font:italic 500 16px/1 var(--text);letter-spacing:0;text-transform:none;color:#f0a9b6;white-space:nowrap}
.m-cipher .c-rm .c-halo,.m-cipher .c-rm .c-flame,.m-cipher .c-rm .c-sugg-item,.m-cipher .c-rm .c-shake{animation:none}
.m-cipher .m-note{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes m-cipher-shake{20%{transform:translateX(-5px)}50%{transform:translateX(4px)}80%{transform:translateX(-2px)}}
@keyframes m-cipher-in{from{opacity:0;transform:translateY(6px)}}
@keyframes m-cipher-flick{0%,100%{opacity:.88}30%{opacity:1}55%{opacity:.74}80%{opacity:.95}}
@keyframes m-cipher-flame{0%,100%{transform:scale(1,1) rotate(-1deg)}40%{transform:scale(.93,1.08) rotate(2deg)}70%{transform:scale(1.05,.95) rotate(-2deg)}}`;

  const CANDLE = '<svg viewBox="0 0 60 96" aria-hidden="true"><defs>' +
    '<linearGradient id="mc-wax" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b3a584"/><stop offset=".42" stop-color="#f6edd4"/><stop offset="1" stop-color="#96876a"/></linearGradient>' +
    '<linearGradient id="mc-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6e4b0"/><stop offset=".5" stop-color="#b9934c"/><stop offset="1" stop-color="#57431e"/></linearGradient>' +
    '<radialGradient id="mc-fire" cx="50%" cy="72%" r="60%"><stop offset="0" stop-color="#fffbe0"/><stop offset=".5" stop-color="#ffc661"/><stop offset="1" stop-color="#d9601c"/></radialGradient></defs>' +
    '<ellipse cx="30" cy="90" rx="26" ry="5" fill="#000" opacity=".5"/><ellipse cx="30" cy="87" rx="23" ry="5.2" fill="url(#mc-brass)" stroke="#2a1f0c" stroke-width=".8"/><path d="M50 86C58 84 58 74 50 76" fill="none" stroke="url(#mc-brass)" stroke-width="2.6"/>' +
    '<rect x="23" y="76" width="14" height="10" rx="2" fill="url(#mc-brass)" stroke="#2a1f0c" stroke-width=".8"/><path d="M24.5 36H35.5V77H24.5Z" fill="url(#mc-wax)" stroke="#5d5139" stroke-width=".5"/><path d="M24.5 36C27 39.5 27 44 26.5 49" fill="none" stroke="#fffaf0" stroke-opacity=".7" stroke-width="1.6" stroke-linecap="round"/><path d="M30 36V31" stroke="#1c1408" stroke-width="1.2"/>' +
    '<g class="c-flame"><path d="M30 8C37 18 38.5 24 35.2 30C33 34 27 34 24.8 30C21.5 24 24.5 18 30 8Z" fill="url(#mc-fire)"/><path d="M30 20C33 24.5 33.2 27.5 31.8 30C30.9 31.6 29.1 31.6 28.2 30C26.8 27.5 27.6 24.5 30 20Z" fill="#fffdf0"/></g></svg>';
  const ERASE = '<svg viewBox="0 0 22 16" aria-hidden="true"><path d="M7 1.5H20.5V14.5H7L1.5 8Z" fill="none" stroke="#261905" stroke-width="1.6" stroke-linejoin="round"/><path d="M10.5 5L16.5 11M16.5 5L10.5 11" stroke="#261905" stroke-width="1.6" stroke-linecap="round"/></svg>';

  const DEF = {
    id: 'cipher', title: 'The Cipher', tagline: 'Every letter stands for another. Read the message.', location: 'library', shield: false,
    hostIntro: ['A letter was found beneath a loose stone in the library.', 'Every letter in it stands for another, and no letter stands for itself.', 'Read it before the candle burns down. The sooner it is read, the more it is worth.'],
    howTo: ['Pick a tile, then type or tap the letter you think it hides.', 'One guess fills every tile that shares the cipher letter.', 'The tally shows which cipher letters appear most often.', 'Stuck? Ask the Castellan for a letter. Each one costs 8% of the fund.'],
    messages: { long: LONG, short: SHORT },
    start
  };
  C.missions.register(DEF);

  function start(ctx) {
    kit.css('m-cipher-css', CSS);
    const rng = ctx.rng, total = ctx.seconds;
    const d = U.clamp(Math.round(ctx.difficulty || 0), 0, 2);
    const mates = (ctx.team || []).filter(m => !m.isHuman);
    const sfx = (n, o) => { try { if (ctx.audio) ctx.audio.sfx(n, o); } catch (e) { /* sound is optional */ } };
    const plural = (n, a, b) => n === 1 ? a : b;

    /* ---------- the message and its cipher, fixed by the seed ---------- */
    const plain = U.pick(ctx.stage ? SHORT : LONG, rng);
    let perm;
    do { perm = U.shuffle(ALPHA, rng); } while (perm.some((c, i) => c === ALPHA[i]));
    const enc = {}, map = {};                       /* enc: plain -> cipher. map: cipher -> plain (the solution). */
    ALPHA.forEach((p, i) => { enc[p] = perm[i]; map[perm[i]] = p; });
    const cipher = plain.replace(/[A-Z]/g, ch => enc[ch]);
    const order = [], count = {};                   /* distinct cipher letters in reading order, and how often each appears */
    cipher.replace(/[A-Z]/g, ch => { if (!count[ch]) { count[ch] = 0; order.push(ch); } count[ch]++; return ch; });
    const byFreq = order.slice().sort((a, b) => count[b] - count[a] || order.indexOf(a) - order.indexOf(b));
    const assigned = {}, locked = {};
    order.forEach(c => { assigned[c] = ''; });
    const givens = byFreq.slice(0, Math.min(ctx.stage ? 5 : [5, 3, 1][d], order.length - 1));
    givens.forEach(c => { assigned[c] = map[c]; locked[c] = true; });

    /* Teammates' proposals: when, who, and the dice they will roll, all drawn now so the seed fixes them. */
    const plan = [];
    if (mates.length) {
      const speakers = mates.map(m => ({ m, key: m.nerve + 0.4 * rng() })).sort((a, b) => b.key - a.key).map(x => x.m);
      let t = total * (0.13 + 0.04 * rng());
      for (let i = 0; i < 6; i++) { plan.push({ t, mate: speakers[i % speakers.length], u: [rng(), rng(), rng()] }); t += total * (0.08 + 0.06 * rng()); }
    }
    const stats = {};
    mates.forEach(m => { stats[m.id] = { made: 0, right: 0 }; });
    const perMate = Math.max(1, Math.ceil(6 / Math.max(1, mates.length)));

    /* ---------- frame ---------- */
    const hud = kit.hud(ctx, DEF, { scoreLabel: 'Worth now' });
    const team = kit.team(ctx, hud);
    mates.forEach(m => team.set(m.id, 0, '0'));
    const hintCost = kit.roundFund(0.08 * ctx.maxFund);
    const rootEl = kit.el('div', 'c-root' + (ctx.reducedMotion ? ' c-rm' : ''));
    rootEl.innerHTML = '<div class="c-main"><div class="c-sheet"><div class="c-scroll"><div class="c-msg" role="group" aria-label="The cipher message"></div></div>' +
      '<div class="c-tally" role="group" aria-label="How often each cipher letter appears, most frequent first"><span class="c-tally-h">Tally</span><div class="c-tally-row"></div></div></div></div>' +
      '<div class="c-halo" aria-hidden="true"></div><div class="c-candle" aria-hidden="true">' + CANDLE + '</div>' +
      '<section class="c-sugg" aria-label="Suggestions" hidden><h3>Suggestions</h3><p class="c-sugg-empty">Nobody has spoken yet.</p><div class="c-sugg-list"></div></section>' +
      '<div class="c-keys" role="group" aria-label="Letters"></div>' +
      '<div class="c-hint"><button type="button" class="btn"><span>Ask the Castellan</span><span class="c-cost">costs ' + kit.money(hintCost) + '</span></button></div>';
    hud.stage.appendChild(rootEl);
    const q = s => rootEl.querySelector(s);
    const mainEl = q('.c-main'), sheet = q('.c-sheet'), scroll = q('.c-scroll'), msgEl = q('.c-msg'), tallyEl = q('.c-tally'), tallyRow = q('.c-tally-row'), tallyHead = q('.c-tally-h');
    const suggEl = q('.c-sugg'), suggList = q('.c-sugg-list'), suggEmpty = q('.c-sugg-empty'), keysEl = q('.c-keys'), hintBtn = q('.c-hint .btn');

    /* tiles */
    const tilesOf = {}, firstTile = {};
    cipher.split(' ').forEach(word => {
      const w = kit.el('span', 'c-word');
      word.split('').forEach(ch => {
        const t = kit.el('button', 'c-tile', '<span class="c-ct">' + ch + '</span><span class="c-pt"></span>');
        t.type = 'button'; t.dataset.c = ch; t.tabIndex = -1;
        (tilesOf[ch] = tilesOf[ch] || []).push(t);
        if (!firstTile[ch]) firstTile[ch] = t;
        w.appendChild(t);
      });
      msgEl.appendChild(w);
    });
    const onTileClick = e => { const t = e.target.closest('.c-tile'); if (t && !finished) select(t.dataset.c); };
    const onTileFocus = e => { const t = e.target.closest && e.target.closest('.c-tile'); if (t && !finished && t.dataset.c !== selected) select(t.dataset.c, true); };
    msgEl.addEventListener('click', onTileClick);
    msgEl.addEventListener('focusin', onTileFocus);
    /* tally */
    const tallyOf = {};
    byFreq.forEach(c => { const f = kit.el('span', 'c-f', '<b>' + c + '</b><i>' + count[c] + '</i>'); tallyOf[c] = f; tallyRow.appendChild(f); });
    /* brass keys */
    const keyOf = {};
    ALPHA.forEach(p => {
      const k = kit.el('button', 'c-key', '<span>' + p + '</span>');
      k.type = 'button'; k.tabIndex = -1; k.dataset.k = p; k.setAttribute('aria-label', p);
      keyOf[p] = k; keysEl.appendChild(k);
    });
    const eraseKey = kit.el('button', 'c-key c-erase', '<span>' + ERASE + '</span>');
    eraseKey.type = 'button'; eraseKey.tabIndex = -1; eraseKey.dataset.k = 'DEL'; eraseKey.setAttribute('aria-label', 'Clear this letter'); eraseKey.title = 'Clear this letter';
    keysEl.appendChild(eraseKey);
    const onKeyClick = e => { const k = e.target.closest('.c-key'); if (!k || finished) return; if (k.dataset.k === 'DEL') clearSel(); else type(k.dataset.k); };
    keysEl.addEventListener('click', onKeyClick);
    hintBtn.addEventListener('click', () => hint());
    suggEl.hidden = !mates.length;

    /* ---------- state ---------- */
    let selected = null, hints = 0, finished = false, destroyed = false, nextPlan = 0, lastWorth = '', resolveDone;
    let pendingSugg = [];
    const done = new Promise(res => { resolveDone = res; });
    const isRight = c => assigned[c] === map[c];
    const rightCount = () => order.filter(isRight).length;
    const worth = left => U.clamp(0.55 + 0.45 * left / total - 0.08 * hints, 0.3, 1);
    const holder = p => order.find(c => assigned[c] === p);

    /* ---------- drawing ---------- */
    function paint() {
      order.forEach(c => {
        const g = assigned[c], sel = c === selected;
        tilesOf[c].forEach(t => {
          t.lastChild.textContent = g; t.classList.toggle('sel', sel); t.classList.toggle('lock', !!locked[c]);
          t.setAttribute('aria-label', 'Cipher ' + c + ', ' + (g ? (locked[c] ? 'sealed as ' : 'read as ') + g : 'blank'));
        });
        firstTile[c].tabIndex = sel || (!selected && c === order[0]) ? 0 : -1;
        tallyOf[c].classList.toggle('sel', sel); tallyOf[c].classList.toggle('done', !!g);
      });
      ALPHA.forEach(p => {
        const h = holder(p), k = keyOf[p];
        k.classList.toggle('used', !!h); k.classList.toggle('sealed', !!(h && locked[h]));
        k.setAttribute('aria-label', p + (h ? (locked[h] ? ', sealed to ' : ', used for ') + h : ''));
        if (h && locked[h]) k.setAttribute('aria-disabled', 'true'); else k.removeAttribute('aria-disabled');
      });
    }
    function showWorth(left) {
      const text = kit.money(kit.roundFund(worth(left) * ctx.maxFund));
      if (text !== lastWorth) { lastWorth = text; hud.setScore(text); }
    }
    function reveal(c) {       /* keep a tile of the selected letter in view when the message scrolls inside the sheet */
      if (scroll.scrollHeight <= scroll.clientHeight + 1) return;
      const box = scroll.getBoundingClientRect();
      const seen = tilesOf[c].some(t => { const r = t.getBoundingClientRect(); return r.top >= box.top && r.bottom <= box.bottom; });
      if (seen) return;
      const r = firstTile[c].getBoundingClientRect();
      scroll.scrollTop += r.top - box.top - (box.height - r.height) / 2;
    }

    /* ---------- actions: every input and both debug hooks come through these ---------- */
    function select(c, fromFocus) {
      if (!tilesOf[c]) return;
      selected = c; paint(); reveal(c);
      if (!fromFocus && document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('c-tile')) firstTile[c].focus({ preventScroll: true });
    }
    function step(dir, onlyBlank) {       /* the next distinct cipher letter that is not sealed, in reading order */
      const at = selected ? order.indexOf(selected) : (dir > 0 ? -1 : 0);
      for (let n = 1; n <= order.length; n++) {
        const c = order[(at + dir * n + order.length * 2) % order.length];
        if (locked[c] || (onlyBlank && assigned[c])) continue;
        return c;
      }
      return null;
    }
    function assign(c, p, lock) {
      if (finished || !tilesOf[c] || !/^[A-Z]$/.test(p)) return false;
      if (locked[c]) { hud.note(c + ' is sealed.'); return false; }
      const h = holder(p);
      if (h && h !== c) {
        if (locked[h]) { hud.note(p + ' is already sealed to ' + h + '.'); sfx('thud'); return false; }
        assigned[h] = '';
      }
      assigned[c] = p;
      if (lock) { locked[c] = true; dropStale(); }
      sfx(lock ? 'seal' : 'quill');
      paint(); check();
      return true;
    }
    function type(p) {
      if (finished) return;
      if (!selected || locked[selected]) { const c = step(1, true) || step(1, false); if (!c) return; select(c); }
      const c = selected;
      if (assign(c, p, false) && !finished) { const nx = step(1, true); if (nx) select(nx); }
    }
    function clearSel() {
      if (finished || !selected) return;
      if (locked[selected]) { hud.note(selected + ' is sealed.'); return; }
      if (assigned[selected]) { assigned[selected] = ''; sfx('page'); paint(); hud.note('Cleared ' + selected + '.'); }
    }
    function hint() {
      if (finished) return false;
      let c = selected && !locked[selected] ? selected : null;
      if (!c) c = byFreq.find(x => !locked[x] && !assigned[x]) || byFreq.find(x => !locked[x] && !isRight(x));
      if (!c) return false;
      const h = holder(map[c]);
      if (h && h !== c) assigned[h] = '';
      assigned[c] = ''; hints++;
      hud.note('The Castellan: ' + c + ' is ' + map[c] + '.');
      showWorth(clock.left());
      assign(c, map[c], true);
      if (!finished) { const nx = step(1, true) || step(1, false); if (nx) select(nx); }
      return true;
    }
    function check() {
      if (order.some(c => !assigned[c])) return;
      const wrong = order.length - rightCount();
      if (!wrong) { win(); return; }
      hud.note(wrong + plural(wrong, ' letter is', ' letters are') + ' wrong. Keep looking.');
      sfx('thud');
      if (!ctx.reducedMotion) { sheet.classList.remove('c-shake'); void sheet.offsetWidth; sheet.classList.add('c-shake'); }
    }

    /* ---------- teammates ---------- */
    function propose(pl) {
      const open = byFreq.filter(c => !locked[c] && !isRight(c));
      if (!open.length || finished) return;
      const c = U.weighted(open.map(x => [x, count[x] + 1]), () => pl.u[0]);
      const m = pl.mate, good = pl.u[1] < 0.4 + 0.6 * m.skill;
      let p = map[c];
      if (!good) {       /* a plausible slip: a letter of the message with a similar count that is not known to be taken */
        const taken = {}; order.forEach(x => { if (locked[x]) taken[map[x]] = true; });
        const pool = order.filter(x => x !== c && !taken[map[x]] && map[x] !== c).sort((a, b) => Math.abs(count[a] - count[c]) - Math.abs(count[b] - count[c])).slice(0, 4).map(x => map[x]);
        if (pool.length) p = pool[Math.floor(pl.u[2] * pool.length)];
      }
      const st = stats[m.id];
      st.made++; if (p === map[c]) st.right++;
      team.set(m.id, st.made / perMate, st.made + plural(st.made, ' idea', ' ideas'));
      const item = kit.el('div', 'c-sugg-item');
      item.innerHTML = '<span class="c-sugg-text">' + U.esc(m.name) + ': <b>' + c + '</b> is <b>' + p + '</b></span><span class="c-more"></span><button type="button" class="btn small">Accept</button><button type="button" class="btn small quiet">Dismiss</button>';
      const s = { el: item, c, p, mate: m };
      const btns = item.querySelectorAll('button');
      btns[0].setAttribute('aria-label', 'Accept: ' + c + ' is ' + p);
      btns[1].setAttribute('aria-label', 'Dismiss: ' + c + ' is ' + p);
      btns[0].addEventListener('click', () => { removeSugg(s); if (assign(c, p, false)) { select(c); const nx = step(1, true); if (nx && !finished) select(nx); } });
      btns[1].addEventListener('click', () => removeSugg(s));
      pendingSugg.push(s); suggList.appendChild(item);
      drawSugg();
      hud.note(m.name + ' suggests ' + c + ' is ' + p + '.');
      sfx('page');
    }
    function removeSugg(s) { pendingSugg = pendingSugg.filter(x => x !== s); s.el.remove(); drawSugg(); }
    function dropStale() { pendingSugg.slice().forEach(s => { const h = holder(s.p); if (locked[s.c] || (h && locked[h])) removeSugg(s); }); }
    function drawSugg() {
      const wide = rootEl.classList.contains('wide');
      suggEmpty.hidden = pendingSugg.length > 0;
      suggEl.hidden = !mates.length || (!wide && !pendingSugg.length);
      pendingSugg.forEach((s, i) => { s.el.querySelector('.c-more').textContent = !i && pendingSugg.length > 1 ? '+' + (pendingSugg.length - 1) : ''; });
      if (!wide) fit();
    }

    /* ---------- layout: the largest tiles that let the whole message show; a long message scrolls inside the sheet ---------- */
    let fitting = false;
    function fit() {
      if (fitting || destroyed) return;
      fitting = true;
      const rw = rootEl.clientWidth, wide = rw >= 860;
      rootEl.classList.toggle('wide', wide);
      suggEl.hidden = !mates.length || (!wide && !pendingSugg.length);
      const kw = keysEl.clientWidth;
      keysEl.style.setProperty('--kcols', kw >= 27 * 41 ? 27 : kw >= 14 * 41 ? 14 : 9);
      const pad = wide ? 22 : 8;
      tallyHead.hidden = !wide;
      const W = mainEl.clientWidth - 2 * pad - 2, H = mainEl.clientHeight - tallyEl.offsetHeight - 2 * pad;
      const words = cipher.split(' ').map(w => w.length), longest = Math.max.apply(null, words);
      const dims = tw => {
        const cf = U.clamp(Math.round(tw * 0.46), 15, 19), ch = cf + 3, gf = Math.max(19, Math.round(tw * 0.8)), gh = gf + 4;
        return { tw, cf, ch, gf, gh, th: ch + gh + 3, lg: tw >= 32 ? 3 : 2, wg: Math.round(tw * 0.55), rg: tw >= 32 ? 12 : 7 };
      };
      const rowsFor = D => { let rows = 1, x = 0; words.forEach(n => { const ww = n * D.tw + (n - 1) * D.lg; if (x && x + D.wg + ww > W) { rows++; x = ww; } else x += (x ? D.wg : 0) + ww; }); return rows; };
      const MIN = wide ? 28 : 25;
      let best = dims(MIN);
      for (let tw = wide ? 46 : 34; tw >= MIN; tw--) {
        const D = dims(tw);
        if (longest * tw + (longest - 1) * D.lg > W) continue;
        const rows = rowsFor(D);
        if (rows * D.th + (rows - 1) * D.rg <= H) { best = D; break; }
      }
      const st = sheet.style;
      st.setProperty('--tw', best.tw + 'px'); st.setProperty('--ch', best.ch + 'px'); st.setProperty('--gh', best.gh + 'px'); st.setProperty('--cf', best.cf + 'px'); st.setProperty('--gf', best.gf + 'px');
      st.setProperty('--lg', best.lg + 'px'); st.setProperty('--wg', best.wg + 'px'); st.setProperty('--rg', best.rg + 'px'); st.setProperty('--pad', pad + 'px');
      fitting = false;
      if (selected) reveal(selected);
    }
    const ro = new ResizeObserver(() => fit());
    ro.observe(rootEl);

    /* ---------- endings ---------- */
    function contributions(humanValue, humanNote) {
      return [{ id: ctx.human, value: humanValue, note: humanNote }].concat(mates.map(m => {
        const s = stats[m.id];
        return { id: m.id, value: s.made ? s.right / s.made : 0.5, note: s.made ? s.right + ' of ' + s.made + plural(s.made, ' suggestion', ' suggestions') + ' right' : 'offered no suggestion' };
      }));
    }
    async function finish(result, title, sub) {
      await kit.endPlate(ctx, hud, title, sub, result.success);
      if (destroyed) return;
      ctx.finish(result);
      resolveDone(result);
    }
    function win() {
      if (finished) return;
      finished = true; clock.stop();
      const left = clock.left(), score = worth(left), fund = kit.roundFund(score * ctx.maxFund);
      selected = null; order.forEach(c => { locked[c] = true; }); paint();
      sheet.classList.add('c-solved');
      hud.setScore(kit.money(fund)); hud.note('The message is read.');
      const who = mates.length ? 'The group' : 'The player';
      finish(kit.result(ctx, {
        success: true, score, shield: null,
        contributions: contributions(score, 'read the message' + (hints ? ' with ' + hints + plural(hints, ' hint', ' hints') : '')),
        summary: who + ' read the cipher with ' + kit.fmt(left) + ' to spare' + (hints ? ', after asking the Castellan ' + (hints === 1 ? 'once' : hints + ' times') : '') + '.',
        detail: { solved: true, plain, cipher, hints, timeLeft: left, letters: order.length, right: order.length }
      }), 'The message is read', kit.fmt(left) + ' to spare. ' + kit.money(fund) + ' for the fund.');
    }
    function timeout() {
      if (finished) return;
      finished = true; clock.stop();
      const right = rightCount(), share = right / order.length, score = 0.35 * share, fund = kit.roundFund(score * ctx.maxFund);
      hud.setTime(0, total); hud.setScore(kit.money(fund)); hud.note('Time is up.');
      const who = mates.length ? 'The group' : 'The player';
      finish(kit.result(ctx, {
        success: false, score, shield: null,
        contributions: contributions(share, right + ' of ' + order.length + ' letters right'),
        summary: who + ' ran out of time on the cipher with ' + right + ' of ' + order.length + ' letters right, which earns a part share.',
        detail: { solved: false, plain, cipher, hints, timeLeft: 0, letters: order.length, right }
      }), 'The candle is out', right + ' of ' + order.length + ' letters were right. ' + kit.money(fund) + ' for the fund.');
    }

    /* ---------- keys ---------- */
    const offKeys = kit.keys((key, e) => {
      if (finished || e.ctrlKey || e.metaKey || e.altKey) return;
      const ae = document.activeElement, onTile = ae && ae.classList && ae.classList.contains('c-tile'), free = !ae || ae === document.body || onTile;
      if (/^[a-zA-Z]$/.test(key)) { e.preventDefault(); type(key.toUpperCase()); return; }
      if (key === 'Backspace' || key === 'Delete') { e.preventDefault(); clearSel(); return; }
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[key];
      if (dir) { e.preventDefault(); const c = step(dir, false); if (c) select(c); return; }
      if (key === 'Tab' && free) {
        const dirT = e.shiftKey ? -1 : 1, c = step(dirT, false);
        const edge = !c || !selected || (dirT > 0 ? order.indexOf(c) <= order.indexOf(selected) : order.indexOf(c) >= order.indexOf(selected));
        if (edge && onTile) return;       /* past the last letter: let Tab move on to the buttons */
        if (c) { e.preventDefault(); select(c); firstTile[c].focus({ preventScroll: true }); }
      }
    });

    /* ---------- go ---------- */
    hud.setTime(total, total);
    const clock = kit.timer(ctx, total, {
      onTick(left) {
        hud.setTime(left, total); showWorth(left);
        const el = total - left;
        while (nextPlan < plan.length && el >= plan[nextPlan].t) propose(plan[nextPlan++]);
      },
      onEnd() { timeout(); }
    });
    showWorth(total);
    fit();
    select(step(1, true) || order[0]);
    hud.note(givens.length + plural(givens.length, ' letter is', ' letters are') + ' already sealed.');

    return {
      destroy() {
        destroyed = true; finished = true;
        clock.stop(); offKeys(); ro.disconnect();
        msgEl.removeEventListener('click', onTileClick); msgEl.removeEventListener('focusin', onTileFocus); keysEl.removeEventListener('click', onKeyClick);
        hud.wrap.remove();
      },
      debug: {
        win() { order.forEach(c => { if (!finished && !isRight(c)) { const h = holder(map[c]); if (h && h !== c && !locked[h]) assigned[h] = ''; assign(c, map[c], false); } }); return done; },
        lose() { if (!finished) clock.add(-clock.left() - 1); return done; },
        state: () => ({ plain, cipher, map: Object.assign({}, map), enc: Object.assign({}, enc), assigned: Object.assign({}, assigned), locked: Object.keys(locked), order: order.slice(), selected, hints, finished, suggestions: pendingSugg.map(s => ({ from: s.mate.id, cipher: s.c, plain: s.p })) })
      }
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
