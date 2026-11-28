/* The Castle mission: The Vault.
   A code-breaking lock. Four brass wheels (three in the finale), each cut with the castle's signs.
   Every try is answered with two counts only: "set" (right sign, right dial) and "stirring" (right sign, wrong dial).
   AI teammates whisper deductions; how often a whisper is true follows the whisperer's skill.
   Contract: js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;

  /* ---------- the eight signs: original line art on a 24 x 24 grid, drawn with currentColor ---------- */
  const SYMBOLS = [
    { id: 'crescent', name: 'Crescent', art: '<path d="M14.9 4.4A8.2 8.2 0 1 0 19 15.7A6.3 6.3 0 1 1 14.9 4.4Z"/><path d="M19.4 7.3v2.8M18 8.7h2.8"/>' },
    { id: 'sun', name: 'Sun', art: '<circle cx="12" cy="12" r="3.7"/><path d="M12 2.6v3.2M12 18.2v3.2M2.6 12h3.2M18.2 12h3.2M5.9 5.9l1.7 1.7M16.4 16.4l1.7 1.7M5.9 18.1l1.7-1.7M16.4 7.6l1.7-1.7"/>' },
    { id: 'key', name: 'Key', art: '<circle cx="7.4" cy="7.4" r="3.7"/><path d="M10.1 10.1l9.7 9.7M16.2 16.2l-2.1 2.1M19 19l-2.1 2.1"/>' },
    { id: 'crown', name: 'Crown', art: '<path d="M4.6 17.2L3.5 9.2l4.9 3.6L12 6.6l3.6 6.2 4.9-3.6-1.1 8Z"/><path d="M4.6 20.2h14.8"/><circle cx="12" cy="4.4" r="1"/><circle cx="3.1" cy="7" r=".9"/><circle cx="20.9" cy="7" r=".9"/>' },
    { id: 'raven', name: 'Raven', art: '<path d="M21.6 8.6l-3.9-2C16.5 5.3 14.5 5.2 13.3 6.4c-1.3 1.3-1.7 3.1-3.7 5L3 17.2l.9 1.4 5-1.8c2.6 1.3 6 .4 7.4-2.4.7-1.4.6-2.8 1-4.1Z"/><path d="M9.6 12.9c2 .8 3.9.5 5.2-.8"/><circle cx="16.1" cy="8.3" r=".5" fill="currentColor"/><path d="M11.3 17.5l-.3 3.1M13.9 17.2l.2 3.4M8.3 20.9h8.4"/>' },
    { id: 'rose', name: 'Rose', art: '<circle cx="12" cy="8.2" r="5.3"/><path d="M9.3 8.5c0-2.5 5.3-2.7 5.3 0 0 1.8-3.1 2-3.1.3 0-.9 1.2-1 1.5-.3"/><path d="M7.6 5.6c1.4 3.4 6.6 5.3 9.2 3.4"/><path d="M12 13.5v8M12 18.2c1.4-2.4 4-2.5 5.2-1.9-.6 2-3.2 2.9-5.2 1.9ZM12 20.2c-1.2-1.8-3.2-1.9-4.4-1.4.6 1.6 2.6 2.2 4.4 1.4Z"/>' },
    { id: 'tower', name: 'Tower', art: '<path d="M6.2 9.2V4.6H9v2h1.8v-2h2.4v2H15v-2h2.8v4.6Z"/><path d="M7.7 9.2v11.2M16.3 9.2v11.2M5 20.6h14M10.4 20.4v-3.6a1.6 1.6 0 0 1 3.2 0v3.6M12 11.4v2.2"/>' },
    { id: 'dagger', name: 'Dagger', art: '<circle cx="12" cy="3.6" r="1.4"/><path d="M12 5v3.8M7.3 8.3c3 1.4 6.4 1.4 9.4 0M10.2 9.8L12 21.6l1.8-11.8M12 11v6.2"/>' }
  ];
  const glyph = (sym, cls) => '<svg class="' + (cls || 'vault-glyph') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + SYMBOLS[sym].art + '</svg>';

  /* ---------- the lock's answer: standard code-breaking counts, every code symbol counted once ---------- */
  function feedback(guess, code) {
    let set = 0;
    const g = new Map(), c = new Map();
    for (let i = 0; i < code.length; i++) {
      if (guess[i] === code[i]) set++;
      else { g.set(guess[i], (g.get(guess[i]) || 0) + 1); c.set(code[i], (c.get(code[i]) || 0) + 1); }
    }
    let stirring = 0;
    g.forEach((n, k) => { stirring += Math.min(n, c.get(k) || 0); });
    return { set, stirring };
  }
  const scoreFor = (k, T) => U.clamp(1 - 0.6 * (k - 1) / Math.max(1, T - 1), 0, 1);

  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const ORD = ['first', 'second', 'third', 'fourth'];
  const ROMAN = ['I', 'II', 'III', 'IV'];
  const fbText = f => f.set + ' set, ' + f.stirring + ' stirring';

  /* ---------- whispers: planned from the seed before play, so they never depend on what the player does ---------- */
  function planHints(rng, code, S, mates, allowTwice, nameFn) {
    const N = code.length, out = [], used = new Set();
    if (!mates.length) return out;
    const inCode = U.range(S).filter(s => code.indexOf(s) >= 0), absent = U.range(S).filter(s => code.indexOf(s) < 0);
    const hasTwice = inCode.length < N;
    const free = (kind, list) => list.filter(x => !used.has(kind + ':' + x));
    let t = 0;
    for (let n = 0; n < 5; n++) {
      t += 20 + 15 * rng();
      const mate = U.pick(mates, rng), honest = rng() < 0.55 + 0.45 * mate.skill, variant = rng() < 0.5 ? 0 : 1;
      let made = null;
      /* kinds in a seeded, weighted order; later ones are fall-backs when a kind has nothing new to say */
      const bag = [['absent', 4], ['present', 3], ['place', 3.4], ['twice', allowTwice ? 1.3 : 0]].filter(k => k[1] > 0), order = [];
      while (bag.length) { const k = U.weighted(bag, rng); order.push(k); bag.splice(bag.findIndex(b => b[0] === k), 1); }
      for (let o = 0; o < order.length && !made; o++) {
        const kind = order[o];
        if (kind === 'absent') {
          /* true: names a sign that is not in the code. false: names one that is. */
          const pool = free('absent', honest ? absent : inCode);
          if (pool.length) { const s = U.pick(pool, rng); made = { kind, key: 'absent:' + s, sym: s }; }
        } else if (kind === 'present') {
          const pool = free('present', honest ? inCode : absent);
          if (pool.length) { const s = U.pick(pool, rng); made = { kind, key: 'present:' + s, sym: s }; }
        } else if (kind === 'place') {
          const dials = free('place', U.range(N));
          if (dials.length) {
            const d = U.pick(dials, rng);
            let s = code[d];
            if (!honest) {
              /* a believable slip: usually a sign that is in the code, but on another dial */
              const near = inCode.filter(x => x !== code[d]), any = U.range(S).filter(x => x !== code[d]);
              s = near.length && rng() < 0.65 ? U.pick(near, rng) : U.pick(any, rng);
            }
            made = { kind, key: 'place:' + d, sym: s, dial: d };
          }
        } else if (kind === 'twice' && !used.has('twice:0')) {
          made = { kind, key: 'twice:0', says: honest ? hasTwice : !hasTwice };
        }
      }
      if (!made) continue;
      used.add(made.key);
      const nm = made.sym != null ? nameFn(made.sym) : '';
      let text;
      if (made.kind === 'absent') text = variant ? 'There is no ' + nm + ' in the code.' : 'The ' + nm + ' is not in the code.';
      else if (made.kind === 'present') text = variant ? 'The ' + nm + ' is in the code somewhere.' : 'There is at least one ' + nm + '.';
      else if (made.kind === 'place') text = variant ? 'The ' + ORD[made.dial] + ' dial is the ' + nm + '.' : 'The ' + nm + ' belongs on the ' + ORD[made.dial] + ' dial.';
      else text = made.says ? 'One symbol is used more than once.' : 'No symbol is used twice.';
      out.push({ at: t, by: mate.id, name: mate.name, kind: made.kind, sym: made.sym, dial: made.dial, honest, text, given: false });
    }
    return out;
  }

  const GRAIN = a => 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'200\' height=\'200\'%3E%3Cfilter id=\'n\'%3E%3CfeTurbulence type=\'fractalNoise\' baseFrequency=\'.8\' numOctaves=\'2\' stitchTiles=\'stitch\'/%3E%3CfeColorMatrix values=\'' + a + '\'/%3E%3C/filter%3E%3Crect width=\'100%25\' height=\'100%25\' filter=\'url(%23n)\'/%3E%3C/svg%3E")';
  const GRAIN_L = GRAIN('0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .11 0'), GRAIN_D = GRAIN('0 0 0 0 .2 0 0 0 0 .12 0 0 0 0 .02 0 0 0 .2 0');

  const CSS = `
.m-vault.m-wrap{overflow:hidden}
.m-vault .vault-board{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:28px;
  --dw:max(46px,calc(var(--u)*16.2));--zh:max(44px,calc(var(--u)*9.6));--ch:max(44px,calc(var(--u)*15));--gap:max(3px,calc(var(--u)*1.3));--ps:max(13px,calc(var(--u)*3.7));
  --grain-l:${GRAIN_L};--grain-d:${GRAIN_D}}
.m-vault .vault-board.tall{flex-direction:column;justify-content:flex-start;gap:8px}
.m-vault .vault-scene{flex:none;display:flex;align-items:center;gap:var(--lg,10px)}
.m-vault .vault-well{position:relative;flex:none;width:var(--D);height:var(--D);perspective:calc(var(--D)*4.4);perspective-origin:60% 50%}
.m-vault .vault-halo{position:absolute;inset:-14%;border-radius:50%;pointer-events:none;background:radial-gradient(closest-side at 38% 34%,#c9a45c24,#c9a45c0d 46%,transparent 72%)}
.m-vault .vault-collar{position:absolute;inset:0;border-radius:50%;
  background:linear-gradient(140deg,#ffffff26,transparent 32%,transparent 56%,#000000b8),var(--grain-l),
    radial-gradient(circle closest-side,#050406 0 91.6%,#0a080c 92.2%,#2c2832 93.6%,#3d3844 95.6%,#29252f 97.6%,#151218 99.2%,#070608 100%);
  box-shadow:0 calc(var(--u)*1.6) calc(var(--u)*5) #000e,0 0 0 1px #000}
.m-vault .vault-sockets,.m-vault .vault-hinges,.m-vault .vault-under,.m-vault .vault-over{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.m-vault .vault-inside{position:absolute;inset:calc(var(--u)*4.2);border-radius:50%;overflow:hidden;
  background:radial-gradient(circle at 64% 76%,#8a5f1c 0,#4a310f 18%,#1b1108 46%,#060405 74%);
  box-shadow:inset 0 0 calc(var(--u)*8) calc(var(--u)*2) #000,inset calc(var(--u)*4) calc(var(--u)*5) calc(var(--u)*9) #000}
.m-vault .vault-inside svg{position:absolute;inset:0;width:100%;height:100%;opacity:0;transition:opacity .9s .35s}
.m-vault .open .vault-inside svg{opacity:1}
.m-vault .vault-door{position:absolute;inset:0;transform-origin:4.5% 50%;transform-style:preserve-3d;transition:transform 1.15s cubic-bezier(.55,.02,.25,1)}
.m-vault .open .vault-door{transform:rotateY(-63deg)}
.m-vault .vault-thick{position:absolute;inset:calc(var(--u)*4.5);border-radius:50%;background:#0b090d;box-shadow:inset 0 0 0 1px #37313f;transform:translateZ(calc(var(--u)*-1.1*var(--k)))}
.m-vault .vault-slab{position:absolute;inset:calc(var(--u)*4.5);border-radius:50%;
  background:radial-gradient(circle at 30% 22%,#fff1d024 0,#fff1d00a 30%,transparent 52%),
    conic-gradient(from 305deg,#ffffff17,transparent 8%,transparent 42%,#ffffff0f 50%,transparent 58%,transparent 92%,#ffffff17),
    var(--grain-l),
    repeating-radial-gradient(circle at 50% 50%,transparent 0 calc(var(--u)*.55),#00000024 calc(var(--u)*.55) calc(var(--u)*.7)),
    radial-gradient(circle at 50% 50%,#322e3a 0,#27232e 52%,#17141c 100%);
  box-shadow:inset 0 0 calc(var(--u)*6) #000b,0 0 0 1px #000,0 calc(var(--u)*.5) calc(var(--u)*1.6) #000c}
.m-vault .vault-bolt{transition:transform .55s cubic-bezier(.6,0,.35,1)}
.m-vault .unbolted .vault-bolt{transform:translateX(-7px)}
.m-vault .vault-face{position:absolute;inset:calc(var(--u)*7.5);display:grid;grid-template-rows:1fr auto 1fr;justify-items:center;gap:max(4px,calc(var(--u)*1.5))}
.m-vault .open .vault-face,.m-vault .over .vault-face{pointer-events:none}
.m-vault .vault-pins{align-self:end;display:flex;gap:max(5px,calc(var(--u)*1.5));padding:max(4px,calc(var(--u)*1.1)) max(8px,calc(var(--u)*2.2));border-radius:3px;border:1px solid var(--gold-lo);
  background:linear-gradient(#0c0a0f,#1d1a22);box-shadow:inset 0 1px 3px #000,0 1px 0 #ffffff1f,0 calc(var(--u)*.4) calc(var(--u)*1.2) #000a}
.m-vault .vault-pin{width:var(--ps);height:var(--ps);border-radius:50%;background:radial-gradient(circle at 50% 30%,#000,#1a171f);box-shadow:inset 0 1px 2px #000,0 1px 0 #ffffff1f}
.m-vault .vault-pin.set{background:radial-gradient(circle at 36% 30%,#fff6dc 0,var(--gold-hi) 20%,var(--gold) 54%,#70561f 100%);box-shadow:0 0 calc(var(--u)*1.6) #ecd29680,inset 0 -1px 2px #4a3610}
.m-vault .vault-pin.stir{background:#09070b;box-shadow:inset 0 0 0 max(2px,calc(var(--u)*.55)) var(--gold),inset 0 0 0 max(3px,calc(var(--u)*.55 + 1px)) #000,0 0 calc(var(--u)*1.2) #ecd29640}
.m-vault .vault-pin.pop{animation:vault-pop .34s cubic-bezier(.3,1.5,.5,1) backwards;animation-delay:calc(var(--i)*70ms)}
@keyframes vault-pop{from{transform:scale(.3);opacity:0}}
.m-vault .vault-read{align-self:start;margin:0;font:600 max(15px,calc(var(--u)*3.4))/1.1 var(--display);letter-spacing:.04em;color:var(--gold-hi);white-space:nowrap;padding:.22em .7em .26em;
  background:#0a080ce6;border:1px solid #806a3c99;border-radius:2px;box-shadow:inset 0 1px 3px #000,0 1px 0 #ffffff14}
.m-vault .vault-housing{position:relative;display:flex;gap:var(--gap);padding:max(4px,calc(var(--u)*1.5)) max(5px,calc(var(--u)*2.2));border-radius:min(30px,calc(var(--u)*9));
  background:var(--grain-l),linear-gradient(155deg,#3a3542,#201d26 46%,#131116);
  box-shadow:inset 0 0 0 1px #000,inset 0 0 0 2px #8a7240,inset 0 0 0 3px #000a,inset 0 calc(var(--u)*.7) calc(var(--u)*1.2) #ffffff14,0 calc(var(--u)*.9) calc(var(--u)*2.6) #000d,0 0 0 1px #000}
.m-vault .vault-dial{display:grid;justify-items:center;gap:max(2px,calc(var(--u)*.55));width:var(--dw)}
.m-vault .vault-num{font:600 max(15px,calc(var(--u)*2.8))/1 var(--display);color:var(--gold-lo);letter-spacing:.06em;transition:color .15s}
.m-vault .vault-dial.sel .vault-num{color:var(--gold-hi)}
.m-vault .vault-window{position:relative;width:var(--dw);height:calc(var(--zh)*2 + var(--ch));border-radius:max(3px,calc(var(--u)*.9));overflow:hidden;isolation:isolate;
  background:linear-gradient(180deg,#0f0a04 0,#382b12 9%,#77602f 24%,#b99753 40%,#dcbd78 50%,#b18f4a 60%,#6c5527 76%,#2e230d 91%,#0c0803 100%);
  box-shadow:0 0 0 1px #000,0 0 0 2px #5d4c2a,0 1px 0 2px #ffffff1a;transition:box-shadow .15s}
.m-vault .vault-dial.sel .vault-window{box-shadow:0 0 0 1px #000,0 0 0 2px var(--gold-hi),0 0 calc(var(--u)*2.2) #ecd2966b}
.m-vault .vault-window::before{content:"";position:absolute;inset:0;z-index:1;background:repeating-linear-gradient(90deg,#ffffff12 0 1px,transparent 1px 3px,#0000000f 3px 4px,transparent 4px 6px)}
.m-vault .vault-window::after{content:"";position:absolute;inset:0;z-index:3;pointer-events:none;
  background:linear-gradient(180deg,transparent calc(var(--zh) - 1px),#00000080 calc(var(--zh) - 1px) var(--zh),#fff4d066 var(--zh) calc(var(--zh) + 1px),transparent calc(var(--zh) + 1px) calc(100% - var(--zh) - 1px),#00000080 calc(100% - var(--zh) - 1px) calc(100% - var(--zh)),#fff4d04d calc(100% - var(--zh)) calc(100% - var(--zh) + 1px),transparent calc(100% - var(--zh) + 1px));
  box-shadow:inset 0 calc(var(--u)*1.8) calc(var(--u)*2.2) #000d,inset 0 calc(var(--u)*-1.8) calc(var(--u)*2.2) #000d,inset 2px 0 3px #0009,inset -2px 0 3px #0009}
.m-vault .vault-strip{position:absolute;inset:0;z-index:2;pointer-events:none}
.m-vault .vault-strip.roll-a{animation:vault-roll-a .17s cubic-bezier(.2,.7,.3,1)}
.m-vault .vault-strip.roll-b{animation:vault-roll-b .17s cubic-bezier(.2,.7,.3,1)}
@keyframes vault-roll-a{from{transform:translateY(calc(var(--zh)*-.4 - var(--ch)*.5))}}
@keyframes vault-roll-b{from{transform:translateY(calc(var(--zh)*.4 + var(--ch)*.5))}}
.m-vault .vault-g{position:absolute;left:50%;transform:translate(-50%,-50%);color:#21160a;filter:drop-shadow(0 1px 0 #ffe9b566)}
.m-vault .vault-g svg{display:block;width:100%;height:100%}
.m-vault .vault-g.cur{top:50%;width:calc(var(--ch)*.72);height:calc(var(--ch)*.72)}
.m-vault .vault-g.near,.m-vault .vault-g.far{width:calc(var(--zh)*.5);height:calc(var(--zh)*.5);color:#120b03;opacity:.86;transform:translate(-50%,-50%) scaleY(.8);filter:drop-shadow(0 1px 0 #ffe9b530)}
.m-vault .vault-g.near.a{top:calc(var(--zh)*.6)}
.m-vault .vault-g.near.b{top:calc(100% - var(--zh)*.6)}
.m-vault .vault-g.far.a{top:calc(var(--zh)*-.5)}
.m-vault .vault-g.far.b{top:calc(100% + var(--zh)*.5)}
.m-vault .vault-turn{position:absolute;left:0;width:100%;height:var(--zh);z-index:4;border:0;margin:0;padding:0;background:none;cursor:pointer;display:grid;justify-items:center;color:var(--gold-hi);-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.m-vault .vault-turn.a{top:0;align-items:start}
.m-vault .vault-turn.b{bottom:0;align-items:end}
.m-vault .vault-turn svg{width:max(13px,calc(var(--u)*2.7));height:auto;margin:max(4px,calc(var(--u)*.9)) 0;filter:drop-shadow(0 1px 1px #000)}
.m-vault .vault-turn:hover{background:#fff1d01f}
.m-vault .vault-turn:active{background:#00000038}
.m-vault .vault-turn:focus-visible{outline:2px solid var(--gold-hi);outline-offset:-3px}
.m-vault .vault-name{font:600 max(15px,calc(var(--u)*3.5))/1.15 var(--display);letter-spacing:.01em;color:var(--bone);white-space:nowrap;text-align:center;width:max-content;text-shadow:0 1px 2px #000;transform:scaleX(var(--nx,1))}
.m-vault .vault-lever{flex:none;width:var(--lw);display:grid;justify-items:center;gap:8px;margin:0;padding:6px 0;border:0;background:none;cursor:pointer;color:var(--gold-hi);-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.m-vault .vault-lever:focus-visible{outline:2px solid var(--gold-hi);outline-offset:3px}
.m-vault .vault-lever[disabled]{cursor:default;opacity:.6}
.m-vault .vault-lever-body{position:relative;display:block;width:calc(var(--lw)*.72);height:calc(var(--D)*.52);border-radius:3px;
  background:var(--grain-l),linear-gradient(100deg,#3c3744,#211e27 50%,#121015);
  box-shadow:inset 0 0 0 1px #000,inset 0 0 0 2px #8a7240,inset 0 0 0 3px #0009,0 calc(var(--u)*1) calc(var(--u)*2.6) #000d}
.m-vault .vault-lever-slot{position:absolute;left:50%;top:11%;bottom:11%;width:26%;transform:translateX(-50%);border-radius:99px;background:#040305;box-shadow:inset 0 2px 5px #000,0 1px 0 #ffffff24,0 0 0 1px #000}
.m-vault .vault-lever-knob{position:absolute;left:50%;top:14%;width:calc(var(--lw)*.58);height:calc(var(--lw)*.58);border-radius:50%;transform:translate(-50%,-50%);
  background:radial-gradient(circle at 36% 30%,#fff6d8 0,#ecd296 14%,#c9a45c 44%,#77592a 78%,#35260e 100%);
  box-shadow:0 calc(var(--lw)*.1) calc(var(--lw)*.14) #000e,inset 0 -2px 4px #0007;transition:filter .15s}
.m-vault .vault-lever:hover:not([disabled]) .vault-lever-knob{filter:brightness(1.12)}
.m-vault .vault-lever.pull .vault-lever-knob{animation:vault-pull .5s cubic-bezier(.45,0,.2,1)}
.m-vault .vault-lever.shake .vault-lever-knob{animation:vault-shake .3s}
@keyframes vault-pull{42%{top:86%}58%{top:86%}}
@keyframes vault-shake{25%{top:19%}50%{top:14%}75%{top:17%}}
.m-vault .vault-lever-label{font:600 15px/1.2 var(--display);letter-spacing:.14em;text-transform:uppercase;text-align:center}
.m-vault .tall .vault-lever-label{font:italic 500 16px/1.15 var(--text);letter-spacing:0;text-transform:none}
.m-vault .vault-side{display:flex;flex-direction:column;gap:10px;min-height:0}
.m-vault .vault-ledger{--rh:48px;display:flex;flex-direction:column;min-height:0;color:var(--ink);padding:10px 12px 6px;border-radius:2px;
  background:var(--grain-d),radial-gradient(130% 100% at 16% 0%,#eadebc 0,#d6c69e 48%,#b3a076 100%);
  box-shadow:0 12px 30px #000c,inset 0 0 0 1px #5a4a3666,inset 0 0 34px #4a2f0a4d}
.m-vault .vault-ledger header{flex:none;display:flex;justify-content:space-between;align-items:baseline;gap:10px;padding-bottom:7px;border-bottom:2px solid #5a4a3699}
.m-vault .vault-ledger h3,.m-vault .vault-whispers h3{margin:0;font:600 21px/1 var(--display);letter-spacing:.06em}
.m-vault .vault-left{font:italic 500 16px/1 var(--text);color:var(--ink-soft);white-space:nowrap}
.m-vault .vault-rows{list-style:none;margin:0;padding:0;flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#5a4a3688 transparent;overscroll-behavior:contain;
  background:repeating-linear-gradient(180deg,transparent 0 calc(var(--rh) - 1px),#5a4a3640 calc(var(--rh) - 1px) var(--rh));background-attachment:local}
.m-vault .vault-row{display:grid;grid-template-columns:1.2em minmax(0,1fr) auto;align-items:center;gap:6px;height:var(--rh);padding-bottom:1px}
.m-vault .vault-row.new{animation:vault-ink .3s ease-out}
@keyframes vault-ink{from{opacity:.25;transform:translateY(-5px)}}
.m-vault .vault-n{font:600 19px/1 var(--display);color:var(--ink-soft);text-align:center}
.m-vault .vault-cells{display:grid;grid-template-columns:repeat(var(--n),minmax(0,1fr));gap:2px}
.m-vault .vault-cell{display:grid;justify-items:center;gap:1px}
.m-vault .vault-cell svg{width:23px;height:23px}
.m-vault .vault-cell em{font:600 15px/1 var(--display);font-style:normal;white-space:nowrap}
.m-vault .vault-fb{display:grid;justify-items:end;gap:5px}
.m-vault .vault-dots{display:flex;gap:4px}
.m-vault .vault-dots i{width:11px;height:11px;border-radius:50%;box-shadow:inset 0 0 0 1px #5a4a3655}
.m-vault .vault-dots i.set{background:radial-gradient(circle at 35% 30%,#dcb961,#84601c);box-shadow:inset 0 0 0 1px #3b2a0c}
.m-vault .vault-dots i.stir{box-shadow:inset 0 0 0 2.5px #6b4e17}
.m-vault .vault-fbt{font:500 15px/1 var(--text);white-space:nowrap}
.m-vault .vault-blank{margin:0;height:var(--rh);display:grid;align-items:center;font:italic 16px/1.2 var(--text);color:var(--ink-soft)}
.m-vault .vault-whispers{display:flex;flex-direction:column;gap:8px;min-height:0}
.m-vault .vault-whispers header{flex:none;display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding-bottom:7px;border-bottom:1px solid var(--seam)}
.m-vault .vault-whispers h3{color:var(--gold-hi)}
.m-vault .vault-wcount{font:italic 15px/1 var(--text);color:var(--smoke);white-space:nowrap}
.m-vault .vault-notes{list-style:none;margin:0;padding:4px 4px 6px;display:flex;flex-direction:column;gap:9px;flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:var(--seam) transparent;overscroll-behavior:contain}
.m-vault .vault-slip{flex:none;display:grid;padding:8px 11px 7px;color:#3b3632;transform:rotate(var(--tilt,0deg));
  background:var(--grain-d),linear-gradient(172deg,#ddd0ab,#c2b189);box-shadow:0 5px 12px #000b,inset 0 0 16px #5a3d1238}
.m-vault .vault-slip.new{animation:vault-slip .35s ease-out}
@keyframes vault-slip{from{opacity:.2;transform:translateY(-8px) rotate(var(--tilt,0deg))}}
.m-vault .vault-what{display:block;font:italic 500 16px/1.25 var(--text)}
.m-vault .vault-who{display:block;order:2;margin-top:4px;font:600 15px/1 var(--display);letter-spacing:.1em;text-transform:uppercase;color:#5d4d38;text-align:right}
.m-vault .vault-who::before{content:"\\2014\\00a0"}
.m-vault .vault-empty{font:italic 16px/1.3 var(--text);color:var(--smoke)}
.m-vault .trio .vault-side{display:contents}
.m-vault .trio .vault-whispers{order:-1;width:var(--ww);height:var(--D)}
.m-vault .trio .vault-ledger{width:var(--sw);height:min(var(--D),calc(var(--rh)*var(--t) + 58px))}
.m-vault .wide .vault-side{width:var(--sw);height:var(--D)}
.m-vault .wide .vault-ledger{flex:1.5 1 0}
.m-vault .wide .vault-whispers{flex:1 1 0}
.m-vault .solo.wide .vault-side{justify-content:center}
.m-vault .solo.wide .vault-ledger{flex:0 1 calc(var(--rh)*var(--t) + 58px)}
.m-vault .tall .vault-side{width:100%;flex:1 1 0;gap:6px}
.m-vault .tall .vault-ledger{--rh:42px;flex:1.75 1 0;padding:6px 8px 3px}
.m-vault .tall .vault-ledger header{padding-bottom:4px}
.m-vault .tall .vault-whispers{flex:1 1 0;gap:3px}
.m-vault .tall .vault-whispers header{padding-bottom:3px}
.m-vault .tall .vault-ledger h3,.m-vault .tall .vault-whispers h3{font-size:18px}
.m-vault .tall .vault-row{gap:4px}
.m-vault .tall .vault-cell svg{width:21px;height:21px}
.m-vault .tall .vault-dots i{width:10px;height:10px}
.m-vault .tall .vault-notes{gap:4px;padding:2px 0}
.m-vault .tall .vault-slip{display:flex;align-items:baseline;gap:6px;padding:3px 8px;transform:none}
.m-vault .tall .vault-who{order:-1;margin:0;white-space:nowrap;text-align:left}
.m-vault .tall .vault-who::before{content:none}
.m-vault .tall .vault-who::after{content:":"}
.m-vault .tall .vault-what{font-size:15px;line-height:1.2}
.m-vault .rm *,.m-vault .rm *::before,.m-vault .rm *::after{animation:none!important;transition:none!important}
`;

  let UID = 0;
  const CHEV = up => '<svg viewBox="0 0 14 8" aria-hidden="true"><path d="' + (up ? 'M1.5 6.5l5.5-5 5.5 5' : 'M1.5 1.5l5.5 5 5.5-5') + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  /* ---------- the door, drawn on a 200 x 200 grid ---------- */
  function doorArt(id) {
    const f = n => n.toFixed(2), P = (r, a) => f(100 + r * Math.cos(a)) + ' ' + f(100 + r * Math.sin(a)), TAU = Math.PI * 2;
    const rivet = (x, y, r) => '<g transform="translate(' + x + ' ' + y + ')"><circle cx=".4" cy=".55" r="' + (r + 0.2) + '" fill="#000" opacity=".6"/><circle r="' + r + '" fill="url(#' + id + 'v)"/></g>';
    let rivets = '', ticks = '', bolts = '', sockets = '', straps = '', barrels = '';
    for (let i = 0; i < 24; i++) rivets += rivet.apply(null, P(88, (i + 0.5) / 24 * TAU).split(' ').concat(1.7));
    for (let i = 0; i < 96; i++) { const a = i / 96 * TAU; ticks += 'M' + P(i % 8 ? 80.9 : 79.3, a) + 'L' + P(82.7, a); }
    for (let i = 0; i < 8; i++) {
      bolts += '<g transform="rotate(' + i * 45 + ' 100 100)"><rect class="vault-bolt" x="183" y="96.3" width="13.6" height="7.4" rx="1" fill="url(#' + id + 's)" stroke="#000" stroke-width=".3"/></g>';
      sockets += '<rect transform="rotate(' + i * 45 + ' 100 100)" x="191.7" y="95.1" width="6.6" height="9.8" rx=".8" fill="#030203" stroke="#4d4755" stroke-width=".3"/>';
    }
    [62, 138].forEach(y => {
      straps += '<path d="M9 ' + (y - 5.6) + 'H37l7.4 5.6-7.4 5.6H9Z" fill="url(#' + id + 'b)" stroke="#000" stroke-width=".4"/><path d="M11 ' + (y - 3.7) + 'H36.3l4.8 3.7-4.8 3.7H11" fill="none" stroke="url(#' + id + 'r)" stroke-width=".45"/>' + rivet(19, y, 1.5) + rivet(30, y, 1.5);
      barrels += '<rect x="3.2" y="' + (y - 8.5) + '" width="8.6" height="17" rx="2.2" fill="url(#' + id + 'c)" stroke="#000" stroke-width=".4"/><path d="M3.6 ' + (y - 3) + 'h7.8M3.6 ' + (y + 3) + 'h7.8" stroke="#000" stroke-width=".5" opacity=".7"/>';
    });
    const defs = '<defs>' +
      '<linearGradient id="' + id + 'r" x1=".12" y1=".08" x2=".88" y2=".92"><stop offset="0" stop-color="#fbe9b8"/><stop offset=".3" stop-color="#c9a45c"/><stop offset=".64" stop-color="#806a3c"/><stop offset="1" stop-color="#473719"/></linearGradient>' +
      '<linearGradient id="' + id + 'b" x1=".12" y1=".08" x2=".88" y2=".92"><stop offset="0" stop-color="#4a4452"/><stop offset=".5" stop-color="#211e27"/><stop offset="1" stop-color="#0d0b10"/></linearGradient>' +
      '<radialGradient id="' + id + 'v" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#e9dcc4"/><stop offset=".3" stop-color="#7d7584"/><stop offset=".75" stop-color="#2b2731"/><stop offset="1" stop-color="#0d0b10"/></radialGradient>' +
      '<linearGradient id="' + id + 's" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0d0c10"/><stop offset=".3" stop-color="#676272"/><stop offset=".46" stop-color="#b3aebd"/><stop offset=".72" stop-color="#4b4754"/><stop offset="1" stop-color="#0b0a0d"/></linearGradient>' +
      '<linearGradient id="' + id + 'c" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0e0c11"/><stop offset=".34" stop-color="#6b6575"/><stop offset=".5" stop-color="#a09aab"/><stop offset=".76" stop-color="#3a3542"/><stop offset="1" stop-color="#0a090c"/></linearGradient></defs>';
    const bar = (x, y) => '<path d="M' + x + ' ' + y + 'h20v7h-20zM' + x + ' ' + y + 'l4-3.4h20l-4 3.4M' + (x + 20) + ' ' + (y + 7) + 'l4-3.4v-7"/>';
    const coins = (x, y, n) => U.range(n).map(k => '<ellipse cx="' + x + '" cy="' + (y - k * 2.4) + '" rx="6.5" ry="2.1"/>').join('');
    return {
      sockets: '<svg class="vault-sockets" viewBox="0 0 200 200" aria-hidden="true">' + sockets + '</svg>',
      inside: '<svg viewBox="0 0 200 200" aria-hidden="true"><g fill="#3a2a0e" fill-opacity=".75" stroke="#e2c27a" stroke-width=".55" stroke-linejoin="round">' +
        '<path d="M30 158.5h160M52 112.5h140" fill="none" stroke="#806a3c" opacity=".7"/>' + coins(128, 109.6, 4) + coins(144, 109.6, 6) + coins(160, 109.6, 3) +
        [88, 110, 132, 154].map(x => bar(x, 151)).join('') + [99, 121, 143].map(x => bar(x, 140.6)).join('') + [110, 132].map(x => bar(x, 130.2)).join('') + bar(121, 119.8) + '</g></svg>',
      under: '<svg class="vault-under" viewBox="0 0 200 200" aria-hidden="true">' + defs + bolts + '</svg>',
      over: '<svg class="vault-over" viewBox="0 0 200 200" aria-hidden="true" fill="none">' +
        '<circle cx="100" cy="100" r="88" stroke="url(#' + id + 'b)" stroke-width="6"/><circle cx="100" cy="100" r="90.7" stroke="url(#' + id + 'r)" stroke-width=".9"/><circle cx="100" cy="100" r="85.1" stroke="url(#' + id + 'r)" stroke-width=".6"/>' +
        '<path d="' + ticks + '" stroke="#806a3c" stroke-width=".3" opacity=".8"/><circle cx="100" cy="100" r="83.5" stroke="#806a3c" stroke-width=".3" opacity=".7"/><circle cx="100" cy="100" r="77.6" stroke="#806a3c" stroke-width=".25" opacity=".5"/>' +
        rivets + straps + '</svg>',
      hinges: '<svg class="vault-hinges" viewBox="0 0 200 200" aria-hidden="true">' + barrels + '</svg>'
    };
  }

  const DEF = {
    id: 'vault',
    title: 'The Vault',
    tagline: 'Four dials. Find the combination.',
    location: 'vault',
    shield: false,
    hostIntro: ['Behind this door sits tonight\'s share of the Fund.', 'Each dial is cut with the castle\'s old signs, and one combination draws the bolts.', 'The lock will tell you how close you are. It will never tell you where.', 'The sooner it opens, the more of the Fund you keep.'],
    howTo: ['Turn each dial to a sign, then pull the lever to try the lock.', 'A gold pin is a sign that is set: right sign, right dial. A hollow pin is stirring: right sign, wrong dial.', 'The pins never say which dial. Read the ledger and reason it out.', 'Teammates whisper advice. Weigh it by who is doing the whispering.'],
    feedback,
    start
  };

  function start(ctx) {
    kit.css('m-vault-css', CSS);
    const rng = ctx.rng, d = U.clamp(Math.round(ctx.difficulty) || 0, 0, 2);
    const N = ctx.stage ? 3 : 4, S = [6, 7, 8][d], T = ctx.stage ? 6 : [10, 8, 7][d];
    const wheel = U.sample(U.range(SYMBOLS.length), S, rng).sort((a, b) => a - b);     /* which signs are on the wheels, in wheel order */
    const code = d === 0 ? U.sample(U.range(S), N, rng) : U.range(N).map(() => Math.floor(rng() * S));   /* wheel positions */
    const nameOf = p => SYMBOLS[wheel[p]].name;
    const mates = ctx.team.filter(m => !m.isHuman), hasMates = mates.length > 0;
    const hints = planHints(rng, code, S, mates, d > 0, p => nameOf(p).toLowerCase());
    const dials = U.range(N).map(i => i % S), tries = [], tried = new Set(), waits = [];
    let sel = 0, over = false, dead = false, done = false, nextHint = 0, timer = null;

    const hud = kit.hud(ctx, DEF, { objective: (N === 3 ? 'Three' : 'Four') + ' dials. Find the combination.' });
    const team = kit.team(ctx, hud);
    mates.forEach(m => team.set(m.id, 0, 'quiet'));
    const art = doorArt('vg' + (++UID));
    const board = kit.el('div', 'vault-board' + (ctx.reducedMotion ? ' rm' : '') + (hasMates ? '' : ' solo'));
    board.style.setProperty('--n', N); board.style.setProperty('--t', T);
    board.innerHTML =
      '<div class="vault-scene"><div class="vault-well"><div class="vault-halo"></div><div class="vault-collar"></div>' + art.sockets + '<div class="vault-inside">' + art.inside + '</div>' +
      '<div class="vault-door">' + U.range(5).map(k => '<i class="vault-thick" style="--k:' + (5 - k) + '"></i>').join('') + art.under + '<div class="vault-slab"></div>' + art.over +
      '<div class="vault-face" role="group" aria-label="The lock"><div class="vault-pins" role="img" aria-label="No try yet"></div><div class="vault-housing">' +
      U.range(N).map(i => '<div class="vault-dial" data-i="' + i + '" role="group"><span class="vault-num" aria-hidden="true">' + ROMAN[i] + '</span><div class="vault-window"><div class="vault-strip"></div>' +
        '<button type="button" class="vault-turn a" data-dir="-1">' + CHEV(true) + '</button><button type="button" class="vault-turn b" data-dir="1">' + CHEV(false) + '</button></div><span class="vault-name"></span></div>').join('') +
      '</div><p class="vault-read">No try yet</p></div></div>' + art.hinges + '</div>' +
      '<button type="button" class="vault-lever"><span class="vault-lever-body" aria-hidden="true"><span class="vault-lever-slot"></span><span class="vault-lever-knob"></span></span><span class="vault-lever-label">Try the lock</span></button></div>' +
      '<div class="vault-side"><section class="vault-ledger" aria-label="Ledger of tries"><header><h3>Ledger</h3><span class="vault-left"></span></header><ol class="vault-rows"><li class="vault-blank">Every try is written here.</li></ol></section>' +
      '<section class="vault-whispers" aria-label="Whispers"' + (hasMates ? '' : ' hidden') + '><header><h3>Whispers</h3><span class="vault-wcount"></span></header><ul class="vault-notes"><li class="vault-empty">No one has spoken yet.</li></ul></section></div>';
    hud.stage.appendChild(board);
    const q = s => board.querySelector(s), qa = s => Array.from(board.querySelectorAll(s));
    const dialEls = qa('.vault-dial').map(r => ({ root: r, strip: r.querySelector('.vault-strip'), name: r.querySelector('.vault-name'), up: r.querySelector('.vault-turn.a'), down: r.querySelector('.vault-turn.b') }));
    const lever = q('.vault-lever'), pinsEl = q('.vault-pins'), readEl = q('.vault-read'), rowsEl = q('.vault-rows'), leftEl = q('.vault-left'), notesEl = q('.vault-notes'), wcountEl = q('.vault-wcount');
    /* an unseen copy of a name label, used to measure the widest sign name in the font actually loaded */
    const probe = kit.el('span', 'vault-name'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:absolute;left:0;top:0;visibility:hidden;pointer-events:none;transform:none';
    board.appendChild(probe);
    const sfx = n => { if (ctx.audio) ctx.audio.sfx(n); };
    const wait = (s, fn) => { waits.push(kit.after(ctx, s, fn)); };
    const kick = (el, cls) => { if (ctx.reducedMotion) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

    /* ---------- drawing ---------- */
    function paintDial(i, dir) {
      const e = dialEls[i], p = dials[i], at = k => wheel[((p + k) % S + S) % S];
      e.strip.innerHTML = [['far a', -2], ['near a', -1], ['cur', 0], ['near b', 1], ['far b', 2]].map(g => '<span class="vault-g ' + g[0] + '">' + glyph(at(g[1])) + '</span>').join('');
      e.name.textContent = nameOf(p);
      e.root.setAttribute('aria-label', 'Dial ' + (i + 1) + ', showing ' + nameOf(p));
      e.up.setAttribute('aria-label', 'Dial ' + (i + 1) + ' shows ' + nameOf(p) + '. Turn up to ' + SYMBOLS[at(-1)].name);
      e.down.setAttribute('aria-label', 'Dial ' + (i + 1) + ' shows ' + nameOf(p) + '. Turn down to ' + SYMBOLS[at(1)].name);
      if (dir) { e.strip.classList.remove('roll-a', 'roll-b'); kick(e.strip, dir < 0 ? 'roll-a' : 'roll-b'); }
    }
    function paintPins(f) {
      pinsEl.innerHTML = U.range(N).map(i => '<i class="vault-pin' + (f && i < f.set ? ' set pop' : f && i < f.set + f.stirring ? ' stir pop' : '') + '" style="--i:' + i + '"></i>').join('');
      pinsEl.setAttribute('aria-label', f ? fbText(f) : 'No try yet');
      readEl.textContent = f ? fbText(f) : 'No try yet';
    }
    function meters() {
      const left = T - tries.length;
      leftEl.textContent = left <= 0 ? 'no tries left' : left === 1 ? 'last try' : left + ' tries left';
      if (!over) hud.setScore(kit.money(kit.roundFund(scoreFor(tries.length + 1, T) * ctx.maxFund)));
    }
    function addRow(t, k) {
      const blank = rowsEl.querySelector('.vault-blank'); if (blank) blank.remove();
      const li = kit.el('li', 'vault-row new');
      li.setAttribute('aria-label', 'Try ' + k + ': ' + t.guess.map(nameOf).join(', ') + '. ' + fbText(t) + '.');
      li.innerHTML = '<span class="vault-n">' + k + '</span><span class="vault-cells">' + t.guess.map(p => '<span class="vault-cell">' + glyph(wheel[p]) + '<em>' + nameOf(p) + '</em></span>').join('') + '</span>' +
        '<span class="vault-fb"><span class="vault-dots">' + U.range(N).map(i => '<i class="' + (i < t.set ? 'set' : i < t.set + t.stirring ? 'stir' : '') + '"></i>').join('') + '</span><span class="vault-fbt">' + fbText(t) + '</span></span>';
      rowsEl.insertBefore(li, rowsEl.firstChild); rowsEl.scrollTop = 0;
    }

    /* ---------- actions: the only ways the game state changes ---------- */
    function select(i) { sel = ((i % N) + N) % N; dialEls.forEach((e, k) => e.root.classList.toggle('sel', k === sel)); }
    function setDial(i, p, dir) { if (over) return; p = ((p % S) + S) % S; if (dials[i] === p) return; dials[i] = p; paintDial(i, dir || 0); }
    function turn(i, dir) { if (over) return; select(i); setDial(i, dials[i] + dir, dir); sfx('tick'); }
    function tryLock() {
      if (over) return false;
      const guess = dials.slice(), key = guess.join(',');
      if (tried.has(key)) { kick(lever, 'shake'); sfx('click'); hud.note('That combination is already in the ledger. Turn a dial first.'); return false; }
      tried.add(key);
      const f = feedback(guess, code), t = { guess, set: f.set, stirring: f.stirring };
      tries.push(t); kick(lever, 'pull'); sfx('lock');
      paintPins(f); addRow(t, tries.length); meters();
      if (f.set === N) { end(true, 'solved'); return true; }
      if (tries.length >= T) { end(false, 'tries'); return true; }
      hud.note('Try ' + tries.length + ': ' + fbText(f) + '. ' + leftEl.textContent + '.');
      return true;
    }
    function whisper(h) {
      h.given = true;
      const empty = notesEl.querySelector('.vault-empty'); if (empty) empty.remove();
      const li = kit.el('li', 'vault-slip new'); li.style.setProperty('--tilt', ((nextHint % 2 ? 1 : -1) * (0.4 + 0.5 * (nextHint % 3))).toFixed(1) + 'deg');
      li.appendChild(kit.el('span', 'vault-who')).textContent = h.name; li.appendChild(kit.el('span', 'vault-what')).textContent = h.text;
      notesEl.insertBefore(li, notesEl.firstChild); notesEl.scrollTop = 0;
      const n = hints.filter(x => x.given && x.by === h.by).length, all = hints.filter(x => x.given).length;
      team.set(h.by, n / 2, n + (n === 1 ? ' hint' : ' hints')); wcountEl.textContent = all + (all === 1 ? ' note' : ' notes');
      hud.note(h.name + ' whispers: ' + h.text); sfx('quill');
    }

    /* ---------- ending ---------- */
    function result(success, reason) {
      const k = tries.length, score = success ? scoreFor(k, T) : 0;
      const contributions = ctx.team.map(m => {
        if (m.isHuman) return { id: m.id, value: score, note: success ? 'opened it on try ' + k : 'could not open it' };
        const mine = hints.filter(h => h.given && h.by === m.id), good = mine.filter(h => h.honest).length, bad = mine.length - good;
        const part = (n, one, many) => NUM[n] + ' ' + (n === 1 ? one : many);
        return { id: m.id, value: mine.length ? good / mine.length : 0.5, note: !mine.length ? 'kept quiet' : [good ? part(good, 'sound hint', 'sound hints') : '', bad ? part(bad, 'false lead', 'false leads') : ''].filter(Boolean).join(', ') };
      });
      return kit.result(ctx, {
        success, score, shield: null, contributions,
        summary: success ? 'The vault opened on try ' + k + ' of ' + T + '.' : reason === 'time' ? 'The vault stayed shut: time ran out after ' + NUM[k] + (k === 1 ? ' try.' : ' tries.') : 'The vault stayed shut: all ' + NUM[T] + ' tries were spent.',
        detail: { reason, dials: N, symbols: wheel.map(w => SYMBOLS[w].name), code: code.map(nameOf), triesUsed: k, triesAllowed: T, timeLeft: Math.round(timer.left()),
          tries: tries.map(t => ({ guess: t.guess.map(nameOf), set: t.set, stirring: t.stirring })), hints: hints.filter(h => h.given).map(h => ({ by: h.by, text: h.text, sound: h.honest })) }
      });
    }
    function end(success, reason) {
      if (over) return;
      over = true; timer.stop(); board.classList.add('over'); lever.disabled = true;
      const res = result(success, reason);
      hud.setScore(kit.money(res.fund));
      const plate = () => {
        if (dead) return;
        kit.endPlate(ctx, hud, success ? 'The vault is open' : reason === 'time' ? 'Time is up' : 'The vault holds',
          success ? 'Opened on try ' + tries.length + ' of ' + T + '. ' + kit.money(res.fund) + ' for the Fund.' : 'The combination was ' + U.list(code.map(nameOf)) + '.', success)
          .then(() => { if (dead || done) return; done = true; ctx.finish(res); });
      };
      if (!success) { hud.note(reason === 'time' ? 'Time is up. The vault stays shut.' : 'The last try is spent. The vault stays shut.'); return wait(0.6, plate); }
      hud.note('The bolts draw back. The vault is open.');
      if (ctx.reducedMotion) { board.classList.add('unbolted', 'open'); return wait(0.6, plate); }
      wait(0.3, () => { board.classList.add('unbolted'); sfx('thud'); wait(0.7, () => { board.classList.add('open'); sfx('door'); wait(1.35, plate); }); });
    }

    /* ---------- input ---------- */
    const live = () => !over && !(ctx.paused && ctx.paused());
    const onClick = e => {
      if (!live()) return;
      const b = e.target.closest('.vault-turn');
      if (b) return turn(+b.closest('.vault-dial').dataset.i, +b.dataset.dir);
      if (e.target.closest('.vault-lever')) tryLock();
    };
    board.addEventListener('click', onClick);
    const offKeys = kit.keys((key, e) => {
      if (!live() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (key === 'ArrowLeft') select(sel - 1); else if (key === 'ArrowRight') select(sel + 1);
      else if (key === 'ArrowUp') turn(sel, -1); else if (key === 'ArrowDown') turn(sel, 1);
      else if (key === 'Enter') tryLock(); else return;
      e.preventDefault();
    });

    /* ---------- layout: one unit (a hundredth of the door) scales the whole drawing ---------- */
    function layout() {
      const W = hud.stage.clientWidth, H = hud.stage.clientHeight;
      if (W < 60 || H < 60) return;
      let mode, D, lw, sw = 0, ww = 0;
      if (hasMates && W >= 1100 && W / H >= 1.7) { mode = 'trio'; lw = 92; ww = U.clamp(W * 0.18, 200, 250); sw = U.clamp(W * 0.27, 310, 360); D = Math.min(H - 4, W - lw - ww - sw - 12 - 56, 620); }
      else if (W >= 720 && W / H >= 1.25) { mode = 'wide'; lw = W >= 1000 ? 92 : 80; sw = U.clamp(W * 0.34, 300, 380); D = Math.min(H - 4, W - lw - sw - 12 - 28, 620); }
      else { mode = 'tall'; lw = W < 520 ? 58 : 84; D = Math.min(W - lw - 6, H - (hasMates ? 158 : 108) - 8, 520); }
      D = Math.max(240, Math.floor(D));
      board.classList.remove('trio', 'wide', 'tall'); board.classList.add(mode);
      const st = board.style;
      st.setProperty('--D', D + 'px'); st.setProperty('--u', (D / 100) + 'px'); st.setProperty('--lw', lw + 'px'); st.setProperty('--lg', (mode === 'tall' ? 6 : 12) + 'px');
      st.setProperty('--sw', Math.round(sw) + 'px'); st.setProperty('--ww', Math.round(ww) + 'px');
      /* names sit under their dials; where the dials are narrow, long names are drawn a little narrower so neighbours never touch */
      let widest = 1;
      wheel.forEach(w => { probe.textContent = SYMBOLS[w].name; widest = Math.max(widest, probe.offsetWidth); });
      const pitch = dialEls.length > 1 ? dialEls[1].root.offsetLeft - dialEls[0].root.offsetLeft : dialEls[0].root.offsetWidth;
      st.setProperty('--nx', U.clamp((pitch - 4) / widest, 0.8, 1).toFixed(3));
    }
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(layout) : null;
    if (ro) ro.observe(hud.stage);
    layout();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (!dead) layout(); });

    U.range(N).forEach(i => paintDial(i, 0)); select(0); paintPins(null); meters();
    hud.setTime(ctx.seconds, ctx.seconds);
    timer = kit.timer(ctx, ctx.seconds, {
      onTick(left) { hud.setTime(left, ctx.seconds); while (!over && nextHint < hints.length && timer.elapsed() >= hints[nextHint].at) whisper(hints[nextHint++]); },
      onEnd() { hud.setTime(0, ctx.seconds); end(false, 'time'); }
    });

    function nextWrong() {
      for (let c = 0; c < Math.pow(S, N); c++) {
        const g = U.range(N).map(i => Math.floor(c / Math.pow(S, i)) % S);
        if (!tried.has(g.join(',')) && feedback(g, code).set < N) return g;
      }
      return null;
    }
    return {
      destroy() {
        dead = true; over = true;
        if (timer) timer.stop(); waits.forEach(c => c()); offKeys(); if (ro) ro.disconnect();
        board.removeEventListener('click', onClick);
        if (hud.wrap.parentNode) hud.wrap.parentNode.removeChild(hud.wrap);
      },
      debug: {
        win() { code.forEach((p, i) => setDial(i, p)); tryLock(); },
        lose() { let g; while (!over && (g = nextWrong())) { g.forEach((p, i) => setDial(i, p)); tryLock(); } },
        state() { return { code: code.map(nameOf), triesLeft: T - tries.length, symbols: wheel.map(w => SYMBOLS[w].name), dials: dials.map(nameOf), tries: tries.map(t => ({ guess: t.guess.map(nameOf), set: t.set, stirring: t.stirring })), hints: hints.filter(h => h.given).length, over }; },
        feedback
      }
    };
  }

  C.missions.register(DEF);
})(typeof window !== 'undefined' ? window : globalThis);
