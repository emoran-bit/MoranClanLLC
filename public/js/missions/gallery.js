/* The Castle: mission "The Gallery".
   A wall of cameo portraits is shown, a velvet curtain falls, and when it lifts some portraits have changed in one feature each.
   The player marks the ones that changed. Contract: js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const PT = 4, PB = 4, BELOW = 14, MAXW = 220;

  const CSS = `
.m-gallery .g-root{position:absolute;inset:0;display:flex;flex-direction:column;gap:8px;align-items:center}
.m-gallery .g-defs{position:absolute;width:0;height:0}
.m-gallery .g-wallbox{position:relative;flex:1;min-height:0;width:100%}
.m-gallery .g-wall{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);padding:6px 3px 3px;overflow:hidden;overflow:clip;
  background:radial-gradient(120% 80% at 50% -10%,rgba(255,200,130,.12),transparent 60%),linear-gradient(180deg,#261a16,#150e0d);
  box-shadow:0 0 0 1px #040303,0 0 0 2px rgba(128,106,60,.65),0 0 0 3px #040303,0 14px 34px -10px #000}
.m-gallery .g-wall::before{content:"";position:absolute;left:0;right:0;top:0;height:5px;z-index:8;
  background:linear-gradient(180deg,#f1dca4,#b08a44 45%,#6d5628);box-shadow:0 1px 0 #000a,0 3px 6px rgba(0,0,0,.55)}
.m-gallery .g-grid{display:grid;grid-template-columns:repeat(var(--cols),var(--pitch));grid-auto-rows:var(--rowh)}
.m-gallery .g-panel{position:relative;
  background:repeating-linear-gradient(90deg,rgba(255,228,190,.022) 0 1px,transparent 1px 6px,rgba(0,0,0,.07) 6px 7px,transparent 7px 13px),linear-gradient(180deg,rgba(255,214,160,.06),rgba(0,0,0,.16));
  box-shadow:inset 0 0 0 1px rgba(0,0,0,.62),inset 0 0 0 2px rgba(222,180,120,.07)}
.m-gallery .g-panel::before{content:"";position:absolute;inset:5px;border:1px solid rgba(0,0,0,.5);box-shadow:inset 1px 1px 0 rgba(255,226,180,.05),1px 1px 0 rgba(255,226,180,.05);pointer-events:none}
.m-gallery .g-glow{position:absolute;left:50%;top:0;width:calc(var(--w) * 1.7);height:calc(var(--h) * 1.15);transform:translateX(-50%);pointer-events:none;
  background:radial-gradient(50% 55% at 50% 16%,rgba(255,208,135,.26),rgba(255,190,110,.08) 55%,transparent 100%)}
.m-gallery .g-lamp{position:absolute;left:50%;top:var(--pt);height:var(--lamp);width:calc(var(--lamp) * 4);transform:translateX(-50%);overflow:visible;pointer-events:none;z-index:2}
.m-gallery .g-frame{position:absolute;left:50%;top:calc(var(--pt) + var(--lamp));width:var(--w);height:var(--h);margin:0 0 0 calc(var(--w) / -2);padding:0;border:0;background:none;border-radius:50%;cursor:pointer;
  filter:drop-shadow(0 5px 7px rgba(0,0,0,.6));-webkit-tap-highlight-color:transparent;touch-action:manipulation;transition:opacity .3s,transform .15s}
.m-gallery .g-frame[disabled]{cursor:default}
.m-gallery .g-frame:focus-visible{outline:2px solid var(--gold-hi);outline-offset:4px}
.m-gallery .g-frame:not([disabled]):hover .g-pic{filter:brightness(1.14)}
.m-gallery .g-frame:not([disabled]):active{transform:scale(.985)}
.m-gallery .g-pic{display:block;width:100%;height:100%}
.m-gallery .g-pic svg{display:block;width:100%;height:100%}
.m-gallery .g-ring{position:absolute;inset:0;width:100%;height:100%;overflow:visible;pointer-events:none}
.m-gallery .g-ring *{fill:none;vector-effect:non-scaling-stroke;opacity:0}
.m-gallery .marked .g-r1{opacity:1;stroke:var(--gold-hi);stroke-width:3;filter:drop-shadow(0 0 4px rgba(236,210,150,.8))}
.m-gallery .v-right .g-r1{opacity:1;stroke:var(--sage);stroke-width:3.5}
.m-gallery .v-right .g-r2{opacity:1;stroke:var(--moss);stroke-width:7}
.m-gallery .v-wrong .g-r1{opacity:1;stroke:var(--blood);stroke-width:3}
.m-gallery .v-wrong .g-r2{opacity:1;stroke:var(--burgundy);stroke-width:7}
.m-gallery .v-wrong .g-x1{opacity:1;stroke:#1a0508;stroke-width:7;stroke-linecap:round}
.m-gallery .v-wrong .g-x2{opacity:1;stroke:var(--blood);stroke-width:3.5;stroke-linecap:round}
.m-gallery .v-missed .g-r1{opacity:1;stroke:var(--gold);stroke-width:3;stroke-dasharray:7 6}
.m-gallery .g-mark{position:absolute;left:50%;top:calc(var(--pt) + var(--lamp) - 5px);width:22px;height:30px;margin-left:-11px;z-index:4;pointer-events:none;opacity:0;transform:translateY(-8px);transition:opacity .15s,transform .2s cubic-bezier(.3,1.5,.6,1);filter:drop-shadow(0 2px 2px rgba(0,0,0,.7))}
.m-gallery .marked .g-mark{opacity:1;transform:none}
.m-gallery .g-plate,.m-gallery .g-slip,.m-gallery .g-verdict{position:absolute;left:50%;transform:translateX(-50%);white-space:nowrap;z-index:4;height:20px;pointer-events:none}
.m-gallery .g-plate{top:calc(var(--pt) + var(--lamp) + var(--h) - 7px);min-width:32px;padding:0 6px;text-align:center;font:700 15px/19px var(--display);letter-spacing:.05em;font-variant-numeric:lining-nums;color:#2a1c08;
  background:linear-gradient(180deg,#f3e0a8 0%,#c9a45c 40%,#a07f3f 66%,#d6b976 100%);border:1px solid #3d2e10;border-radius:1.5px;box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 2px 3px rgba(0,0,0,.65);text-shadow:0 1px 0 rgba(255,244,210,.5)}
.m-gallery .g-slip{top:calc(var(--pt) + var(--lamp) + var(--h) - 7px);padding:0 8px;font:italic 500 16px/19px var(--text);color:var(--ink);background:linear-gradient(180deg,#f0e4c6,#d6c59c);border:1px solid #8a7445;box-shadow:0 2px 4px rgba(0,0,0,.7)}
.m-gallery .g-verdict{top:calc(var(--pt) + var(--lamp) - 6px);padding:0 7px;font:700 15px/18px var(--display);letter-spacing:.09em;text-transform:uppercase;border:1px solid;box-shadow:0 2px 5px rgba(0,0,0,.75)}
.m-gallery .v-right .g-verdict{background:linear-gradient(180deg,#24574a,#14302a);border-color:var(--sage);color:#dcf3e6}
.m-gallery .v-wrong .g-verdict{background:linear-gradient(180deg,#8d1f37,#5a1123);border-color:var(--blood);color:#ffe3e8}
.m-gallery .v-missed .g-verdict{background:#17131b;border:1px dashed var(--gold);color:var(--gold-hi)}
.m-gallery .truth .g-panel.dim .g-frame{opacity:.42}
.m-gallery .truth .g-panel.dim .g-glow{opacity:.4}
.m-gallery .g-token{position:absolute;width:24px;height:24px;margin:-12px 0 0 -12px;border-radius:50%;display:grid;place-items:center;font:600 15px/1 var(--display);color:var(--gold-hi);
  background:radial-gradient(circle at 35% 30%,#3d3244,#17131b 72%);border:1px solid var(--gold);box-shadow:0 2px 4px rgba(0,0,0,.75),inset 0 0 0 1px rgba(0,0,0,.5);z-index:3;pointer-events:none;transition:left .25s,top .25s,opacity .3s;animation:m-gallery-pop .28s cubic-bezier(.3,1.6,.6,1)}
.m-gallery .g-token.ok{border-color:var(--sage);color:#dcf3e6}
.m-gallery .g-token.no{opacity:.55;border-color:var(--wine)}
.m-gallery .g-token.no::after{content:"";position:absolute;left:2px;right:2px;top:50%;height:1.5px;background:var(--blood);transform:rotate(-38deg)}
.m-gallery .g-sconce{position:absolute;left:50%;top:50%;width:calc(var(--w) * .6);height:calc(var(--h) * .8);transform:translate(-50%,-50%);overflow:visible}
.m-gallery .g-sconce-glow{position:absolute;left:50%;top:38%;width:calc(var(--w) * 2.2);height:calc(var(--w) * 2.2);transform:translate(-50%,-50%);pointer-events:none;background:radial-gradient(closest-side,rgba(255,200,120,.3),rgba(255,180,100,.08) 55%,transparent);animation:m-gallery-flick 3.1s ease-in-out infinite}
.m-gallery .g-flame{transform-origin:30px 40px;animation:m-gallery-flame 1.7s ease-in-out infinite}
.m-gallery .g-curtain{position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:7}
.m-gallery .g-drape{position:absolute;left:0;right:0;top:0;height:100%;transform:translateY(-104%);transition:transform .42s cubic-bezier(.6,0,.9,.55);
  background:linear-gradient(180deg,rgba(0,0,0,.6),rgba(0,0,0,0) 24%,rgba(0,0,0,0) 76%,rgba(0,0,0,.5)),repeating-linear-gradient(90deg,#3a0a17 0,#5f1227 10px,#8d1f37 22px,#a3264a 27px,#6b1630 36px,#2e0711 52px,#3a0a17 60px);box-shadow:0 10px 24px rgba(0,0,0,.7)}
.m-gallery .g-drape::after{content:"";position:absolute;left:0;right:0;bottom:0;height:13px;background:repeating-linear-gradient(90deg,#806a3c 0 2px,#c9a45c 2px 4px,#ecd296 4px 5px,#806a3c 5px 7px);border-top:3px solid #c9a45c;box-shadow:0 -1px 0 #3d2e10}
.m-gallery .g-curtain.down .g-drape{transform:translateY(0);transition:transform .5s cubic-bezier(.3,1.25,.55,1)}
.m-gallery .g-rm .g-drape{transform:none;opacity:0;transition:opacity .25s linear}
.m-gallery .g-rm .g-curtain.down .g-drape{transform:none;opacity:1;transition:opacity .25s linear}
.m-gallery .g-rm .g-token,.m-gallery .g-rm .g-sconce-glow,.m-gallery .g-rm .g-flame{animation:none}
.m-gallery .g-rm .g-mark{transition:none}
.m-gallery .g-foot{flex:none;display:grid;gap:6px;width:100%;max-width:100%}
.m-gallery .g-bar{height:6px;background:#050405;box-shadow:inset 0 0 0 1px var(--seam);position:relative;overflow:hidden}
.m-gallery .g-bar.off{visibility:hidden}
.m-gallery .g-bar i{position:absolute;inset:1px;background:linear-gradient(90deg,var(--gold-lo),var(--gold) 70%,var(--gold-hi));transform-origin:left center;transform:scaleX(0)}
.m-gallery .g-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:46px}
.m-gallery .g-status{display:grid;gap:2px}
.m-gallery .g-kicker{font:italic 15px/1.15 var(--text);color:var(--ash)}
.m-gallery .g-msg{font:500 18px/1.15 var(--text);color:var(--bone)}
.m-gallery .g-actions{display:flex;gap:8px;flex:none}
.m-gallery .g-actions .btn{padding:0 18px}
.m-gallery .g-actions .btn[aria-pressed="true"]{background:linear-gradient(#d9bd7c,#a07f3f);color:#221706;border-color:var(--gold-hi)}
.m-gallery .m-note{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@keyframes m-gallery-pop{from{transform:scale(.4);opacity:0}}
@keyframes m-gallery-flick{0%,100%{opacity:.9}35%{opacity:1}60%{opacity:.78}80%{opacity:.96}}
@keyframes m-gallery-flame{0%,100%{transform:scale(1,1) rotate(-1deg)}40%{transform:scale(.94,1.07) rotate(2deg)}70%{transform:scale(1.05,.95) rotate(-2deg)}}
@media(max-width:560px){
  .m-gallery .g-root{gap:6px}
  .m-gallery .g-actions .btn{padding:0 12px}
  .m-gallery .g-msg{font-size:17px}
}`;

  const DEFS = '<svg class="g-defs" aria-hidden="true"><defs>' +
    '<linearGradient id="mg-brass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6e4b0"/><stop offset=".45" stop-color="#b9934c"/><stop offset="1" stop-color="#5f4a22"/></linearGradient>' +
    '<linearGradient id="mg-wax" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b9ab8c"/><stop offset=".4" stop-color="#f4ead0"/><stop offset="1" stop-color="#9c8d6d"/></linearGradient>' +
    '<radialGradient id="mg-fire" cx="50%" cy="70%" r="60%"><stop offset="0" stop-color="#fff7d6"/><stop offset=".5" stop-color="#ffc661"/><stop offset="1" stop-color="#d9601c"/></radialGradient>' +
    '</defs></svg>';
  const LAMP = '<svg class="g-lamp" viewBox="0 0 80 20" aria-hidden="true"><path d="M40 20V9" stroke="#8a6c34" stroke-width="2.6"/><circle cx="40" cy="18.6" r="2.8" fill="url(#mg-brass)" stroke="#2a1f0c" stroke-width=".6"/>' +
    '<rect x="8" y="1.5" width="64" height="8" rx="4" fill="url(#mg-brass)" stroke="#2a1f0c" stroke-width=".7"/><rect x="13" y="7.6" width="54" height="2" rx="1" fill="#fff3cf"/><rect x="12" y="2.8" width="56" height="1.2" rx=".6" fill="#fff" opacity=".4"/></svg>';
  const RING = '<svg class="g-ring" viewBox="0 0 100 130" aria-hidden="true"><ellipse class="g-r2" cx="50" cy="65" rx="51.5" ry="66.5"/><ellipse class="g-r1" cx="50" cy="65" rx="51.5" ry="66.5"/>' +
    '<path class="g-x1" d="M27 36L73 94M73 36L27 94"/><path class="g-x2" d="M27 36L73 94M73 36L27 94"/></svg>';
  const PENNANT = '<svg class="g-mark" viewBox="0 0 22 30" aria-hidden="true"><path d="M2 1H20V28L11 21.5L2 28Z" fill="url(#mg-brass)" stroke="#2a1f0c" stroke-width="1"/><path d="M4.5 3.5H17.5V23.2L11 18.6L4.5 23.2Z" fill="none" stroke="#fff3cf" stroke-opacity=".55" stroke-width=".7"/><path d="M11 6.5L14.6 11.5L11 16.5L7.4 11.5Z" fill="#2a1408"/></svg>';
  const SCONCE = '<div class="g-sconce-glow"></div><svg class="g-sconce" viewBox="0 0 60 100" aria-hidden="true"><path d="M30 52L39 66L30 96L21 66Z" fill="url(#mg-brass)" stroke="#2a1f0c" stroke-width=".8"/><path d="M30 58L34.5 66L30 84L25.5 66Z" fill="none" stroke="#2a1f0c" stroke-opacity=".5" stroke-width=".7"/>' +
    '<ellipse cx="30" cy="71" rx="15" ry="3.6" fill="url(#mg-brass)" stroke="#2a1f0c" stroke-width=".8"/><rect x="25.5" y="41" width="9" height="29" rx="1" fill="url(#mg-wax)" stroke="#5d5139" stroke-width=".5"/><path d="M30 41V36.5" stroke="#1c1408" stroke-width="1.1"/>' +
    '<g class="g-flame"><path d="M30 17C36 26 37.5 31 34.5 36.5C32.5 40 27.5 40 25.5 36.5C22.5 31 25 26 30 17Z" fill="url(#mg-fire)"/><path d="M30 28C32.5 32 32.8 34.5 31.6 36.6C30.8 38 29.2 38 28.4 36.6C27.2 34.5 27.8 32 30 28Z" fill="#fffbe8"/></g></svg>';

  const DEF = {
    id: 'gallery', title: 'The Gallery', tagline: 'Study the portraits. Something will change.', location: 'gallery', shield: false,
    hostIntro: ['The portraits in my gallery are fond of changing when nobody is looking.', 'Study the wall while the light lasts. When the curtain lifts, tell me what is different.', 'Keep your wits about you. A wrong accusation costs the fund.'],
    howTo: ['Study the wall until the curtain falls.', 'Mark the portraits that changed, then lock in.', 'A right pick scores one. A wrong pick costs half.', 'Companions, if you have any, pin their initials beside the frame they suspect.'],
    start
  };
  C.missions.register(DEF);

  function start(ctx) {
    kit.css('m-gallery-css', CSS);
    const P = C.portraits, rng = ctx.rng;
    const d = U.clamp(Math.round(ctx.difficulty || 0), 0, 2);
    const N = [6, 8, 9][d], R = ctx.stage ? 2 : 4, STUDY = [14, 11, 9][d];
    const KS = (d === 0 ? [1, 1, 2, 2] : [1, 2, 2, 3]).slice(0, R);
    const possible = U.sum(KS);
    const mates = (ctx.team || []).filter(m => !m.isHuman);
    const sfx = (n, o) => { try { if (ctx.audio) ctx.audio.sfx(n, o); } catch (e) { /* sound is optional */ } };
    const norm = s => s.replace(/cm\d+/g, 'cm');
    const plural = (n, a, b) => n === 1 ? a : b;

    /* ---------- the season of walls, fixed by the seed before play begins ---------- */
    function makeWall() {
      const specs = [], hairs = {}, tints = {}, cap = Math.ceil(N / Object.keys(P.TINTS).length);
      let guard = 0;
      while (specs.length < N) {
        const s = P.random(rng);
        if (++guard < 600 && (hairs[s.hair] || (tints[s.tint] || 0) >= cap)) continue;
        hairs[s.hair] = true; tints[s.tint] = (tints[s.tint] || 0) + 1; specs.push(s);
      }
      return specs;
    }
    function makeRound(k) {
      const specs = makeWall(), marks = specs.map(s => norm(P.svg(s)));
      const changed = U.sample(U.range(N), k, rng).sort((a, b) => a - b), after = specs.slice(), what = {};
      changed.forEach(i => {
        let v = null, tries = 0;
        for (;;) {
          v = P.vary(specs[i], rng); tries++;
          const m = norm(P.svg(v.spec));
          const fresh = m !== marks[i] && !after.some((s, j) => j !== i && norm(P.svg(s)) === m);
          const hairClash = v.what === 'hair' && after.some((s, j) => j !== i && s.hair === v.spec.hair);
          if ((fresh && !hairClash) || (fresh && tries > 40) || tries > 80) break;
        }
        after[i] = v.spec; what[i] = v.what;
      });
      const others = U.range(N).filter(i => changed.indexOf(i) < 0);
      const calls = mates.map(m => { const delay = 2 + 6 * rng(), right = rng() < 0.25 + 0.7 * m.skill; return { id: m.id, name: m.name, initials: m.initials, delay, pick: U.pick(right ? changed : others, rng), shown: false }; });
      return { k, specs, after, changed, what, calls };
    }
    const rounds = KS.map(makeRound);

    /* ---------- frame ---------- */
    const hud = kit.hud(ctx, DEF);
    const team = kit.team(ctx, hud);
    const tally = {};
    mates.forEach(m => { tally[m.id] = { right: 0, called: 0 }; team.set(m.id, 0, '0/0'); });
    const rootEl = kit.el('div', 'g-root' + (ctx.reducedMotion ? ' g-rm' : ''));
    rootEl.innerHTML = DEFS + '<div class="g-wallbox"><div class="g-wall" role="group" aria-label="Gallery wall"><div class="g-grid"></div><div class="g-curtain" aria-hidden="true"><div class="g-drape"></div></div></div></div>' +
      '<div class="g-foot"><div class="g-bar" aria-hidden="true"><i></i></div><div class="g-row"><div class="g-status"><span class="g-kicker"></span><span class="g-msg"></span></div><div class="g-actions"></div></div></div>';
    hud.stage.appendChild(rootEl);
    const q = s => rootEl.querySelector(s);
    const bar = q('.g-bar'), wallBox = q('.g-wallbox'), wall = q('.g-wall'), grid = q('.g-grid'), curtain = q('.g-curtain'), foot = q('.g-foot'), barFill = q('.g-bar i'), kicker = q('.g-kicker'), msg = q('.g-msg'), actions = q('.g-actions');
    const mkBtn = (cls, text, fn) => { const b = kit.el('button', cls); b.type = 'button'; b.textContent = text; b.hidden = true; b.addEventListener('click', fn); actions.appendChild(b); return b; };
    const readyBtn = mkBtn('btn', 'Ready', () => { if (phase === 'study') dropCurtain(); });
    const lockBtn = mkBtn('btn primary', 'Lock in', () => lockIn());
    const beforeBtn = mkBtn('btn', 'Before', () => showBefore(!before));
    const nextBtn = mkBtn('btn primary', 'Next wall', () => next());
    beforeBtn.setAttribute('aria-pressed', 'false');

    const panels = U.range(N).map(i => {
      const el = kit.el('div', 'g-panel');
      el.innerHTML = '<div class="g-glow"></div>' + LAMP + '<button type="button" class="g-frame" disabled aria-pressed="false"><span class="g-pic"></span>' + RING + '</button>' + PENNANT +
        '<span class="g-verdict" hidden></span><span class="g-plate">' + ROMAN[i] + '</span><span class="g-slip" hidden></span>';
      const frame = el.querySelector('.g-frame');
      frame.dataset.i = i;
      frame.tabIndex = i ? -1 : 0;
      frame.addEventListener('click', () => toggle(i));
      frame.addEventListener('focus', () => { panels.forEach((p, j) => { p.frame.tabIndex = j === i ? 0 : -1; }); });   /* one tab stop for the wall; arrows move inside it */
      return { el, frame, pic: el.querySelector('.g-pic'), verdict: el.querySelector('.g-verdict'), plate: el.querySelector('.g-plate'), slip: el.querySelector('.g-slip'), tokens: [] };
    });
    const sconce = kit.el('div', 'g-panel g-spare', SCONCE);

    /* ---------- state ---------- */
    let round = -1, phase = 'idle', total = 0, finished = false, destroyed = false, before = false, kbd = false;
    let marked = [], geom = null, arranged = '', cells = [], studyTimer = null, pending = [], resolveDone;
    const log = [], done = new Promise(res => { resolveDone = res; });
    const cur = () => rounds[round];
    const fundNow = () => kit.roundFund((possible ? total / possible : 0) * ctx.maxFund);
    const clearPending = () => { pending.forEach(c => c()); pending = []; };
    const later = (sec, fn) => { pending.push(kit.after(ctx, sec, fn)); };
    const onPointer = () => { kbd = false; };
    rootEl.addEventListener('pointerdown', onPointer);

    /* ---------- layout: the largest cameo that lets the whole wall show at once ---------- */
    const lampFor = w => U.clamp(Math.round(w * 0.1), 9, 18);
    const sideFor = w => mates.length ? U.clamp(Math.round(w * 0.16) + 1, 15, 26) : 5;   /* room beside each frame for teammates' initials */
    function solve(bw, bh) {
      let best = null;
      for (let c = 1; c <= N; c++) {
        const r = Math.ceil(N / c), spare = c * r - N;
        if (spare > 1 || (spare === 1 && (c < 3 || r < 2))) continue;
        const pitch = Math.floor(bw / c), rowh = Math.floor(bh / r);
        let w = Math.min(MAXW, pitch - 30);
        for (let it = 0; it < 4; it++) w = Math.min(MAXW, pitch - 2 * sideFor(w), (rowh - PT - PB - BELOW - lampFor(w)) / 1.3);
        w = Math.floor(w);
        if (!best || w > best.w || (w === best.w && spare < best.spare)) best = { c, r, w, spare, pitch, rowh };
      }
      return best;
    }
    function layout() {
      const bw = wallBox.clientWidth, bh = wallBox.clientHeight;
      if (bw < 60 || bh < 60) return;
      const L = solve(bw - 8, bh - 12), w = Math.max(40, L.w), h = Math.round(w * 1.3), lamp = lampFor(w);
      const pitch = Math.min(L.pitch, Math.max(w + 2 * sideFor(w), Math.round(w * 1.56)));
      const rowh = Math.min(L.rowh, PT + lamp + h + BELOW + PB + Math.round(h * 0.06));
      const st = wall.style;
      st.setProperty('--cols', L.c); st.setProperty('--pitch', pitch + 'px'); st.setProperty('--rowh', rowh + 'px');
      st.setProperty('--w', w + 'px'); st.setProperty('--h', h + 'px'); st.setProperty('--lamp', lamp + 'px'); st.setProperty('--pt', PT + 'px');
      const key = L.c + 'x' + L.r;
      if (key !== arranged) {
        arranged = key; cells = [];
        const spareAt = L.spare ? (L.r % 2 ? (L.r - 1) / 2 : L.r - 1) * L.c + (L.c % 2 ? (L.c - 1) / 2 : L.c - 1) : -1;
        const order = [];
        let i = 0;
        for (let cell = 0; cell < L.c * L.r; cell++) {
          if (cell === spareAt) { order.push(sconce); continue; }
          cells[i] = { row: Math.floor(cell / L.c), col: cell % L.c };
          order.push(panels[i++].el);
        }
        grid.replaceChildren.apply(grid, order);
      }
      geom = { pitch, w, h, top: PT + lamp };
      panels.forEach((p, k) => placeTokens(k));
      foot.style.width = Math.min(bw, Math.max(L.c * pitch + 6, 340)) + 'px';
    }
    const ro = new ResizeObserver(layout);
    ro.observe(wallBox);

    /* Teammates' initials hang beside the frame, climbing its sides from the bottom corners, clear of the picture. */
    function placeTokens(i) {
      const list = panels[i].tokens;
      if (!geom || !list.length) return;
      const a = geom.w * 0.485, b = geom.h * 0.488, cx = geom.pitch / 2, cy = geom.top + geom.h / 2, r = 12.5;
      const perSide = Math.ceil(list.length / 2), step = perSide > 1 ? Math.min(26, (geom.h - 40) / (perSide - 1)) : 0;
      const clear = (dx, dy) => { for (let t = 0; t < 16; t++) { const px = dx + r * Math.cos(t * Math.PI / 8), py = dy + r * Math.sin(t * Math.PI / 8); if (px * px / (a * a) + py * py / (b * b) < 1) return false; } return true; };
      list.forEach((tok, n) => {
        const y = geom.top + geom.h - 21 - step * Math.floor(n / 2), dy = y - cy;
        let dx = 13;
        while (dx < geom.pitch && !clear(dx, dy)) dx++;
        dx = Math.min(dx + 1, geom.pitch / 2 - 13);
        tok.el.style.left = (cx + (n % 2 ? dx : -dx)) + 'px'; tok.el.style.top = y + 'px';
      });
    }
    function addToken(call) {
      if (call.shown) return;
      call.shown = true;
      const p = panels[call.pick], el = kit.el('span', 'g-token');
      el.textContent = call.initials; el.title = call.name + ' suspects ' + ROMAN[call.pick];
      p.el.appendChild(el); p.tokens.push({ el, id: call.id });
      placeTokens(call.pick);
    }

    /* ---------- drawing ---------- */
    function drawWall(specs) { panels.forEach((p, i) => { p.pic.innerHTML = P.svg(specs[i]); }); }
    function resetPanels() {
      panels.forEach((p, i) => {
        p.el.className = 'g-panel'; p.frame.disabled = true; p.frame.setAttribute('aria-pressed', 'false'); p.frame.setAttribute('aria-label', 'Portrait ' + ROMAN[i]);
        p.verdict.hidden = true; p.slip.hidden = true; p.plate.hidden = false;
        p.tokens.forEach(t => t.el.remove()); p.tokens = [];
      });
      wall.classList.remove('truth');
    }
    function setFoot(k, m) { kicker.textContent = k; msg.textContent = m; }
    const wallName = () => 'Wall ' + ROMAN[round] + ' of ' + ROMAN[R - 1];
    function showButtons(list) { [readyBtn, lockBtn, beforeBtn, nextBtn].forEach(b => { b.hidden = list.indexOf(b) < 0; }); }
    function refreshLock() {
      const k = cur().k, ok = marked.length === k;
      lockBtn.disabled = !ok; lockBtn.textContent = ok ? 'Lock in' : 'Choose ' + k;
      setFoot(wallName() + ' · ' + marked.length + ' of ' + k + ' marked', k === 1 ? 'Mark the one that changed' : 'Mark the ' + k + ' that changed');
    }

    /* ---------- the round ---------- */
    function startRound() {
      round++; phase = 'study'; marked = []; before = false;
      clearPending(); resetPanels(); drawWall(cur().specs);
      curtain.classList.remove('down');
      showButtons([readyBtn]);
      setFoot(wallName() + ' · ' + STUDY + ' seconds', 'Study the portraits');
      barFill.style.transform = 'scaleX(1)'; bar.classList.remove('off');
      hud.note('Wall ' + ROMAN[round] + '. Study it well.');
      sfx('page');
      studyTimer = kit.timer(ctx, STUDY, {
        onTick(left) { barFill.style.transform = 'scaleX(' + (left / STUDY).toFixed(4) + ')'; const s = Math.ceil(left); kicker.textContent = wallName() + ' · ' + s + plural(s, ' second', ' seconds'); },
        onEnd() { if (phase === 'study') dropCurtain(); }
      });
    }
    function dropCurtain() {
      if (phase !== 'study') return;
      phase = 'curtain';
      if (studyTimer) studyTimer.stop();
      barFill.style.transform = 'scaleX(0)'; bar.classList.add('off');
      showButtons([]);
      setFoot(wallName(), 'The curtain falls');
      hud.note('The curtain falls.');
      curtain.classList.add('down'); sfx('whoosh');
      later(0.62, () => { drawWall(cur().after); curtain.classList.remove('down'); sfx('whoosh'); });
      later(1.2, beginRecall);
    }
    function beginRecall() {
      if (finished) return;
      clearPending();
      if (studyTimer) studyTimer.stop();
      barFill.style.transform = 'scaleX(0)'; bar.classList.add('off');
      curtain.classList.remove('down');
      drawWall(cur().after);
      phase = 'recall';
      panels.forEach(p => { p.frame.disabled = false; });
      showButtons([lockBtn]); refreshLock();
      const k = cur().k;
      hud.note(k === 1 ? 'One portrait has changed.' : U.cap(['', 'one', 'two', 'three', 'four'][k] || String(k)) + ' portraits have changed.');
      cur().calls.forEach(c => later(c.delay, () => { if (phase !== 'recall') return; addToken(c); sfx('tick'); hud.note(c.name + ' points to ' + ROMAN[c.pick] + '.'); }));
      if (kbd) panels[0].frame.focus();
    }
    /* The one way a portrait is marked or unmarked: clicks, keys and the debug hooks all come through here. */
    function toggle(i) {
      if (phase !== 'recall' || finished || i < 0 || i >= N) return false;
      const k = cur().k, at = marked.indexOf(i);
      if (at >= 0) marked.splice(at, 1);
      else {
        if (marked.length >= k) {
          if (k > 1) { hud.note('Only ' + k + ' may be marked. Unmark one first.'); sfx('thud'); return false; }
          setMark(marked.pop(), false);
        }
        marked.push(i);
      }
      setMark(i, at < 0);
      sfx('click');
      hud.note((at < 0 ? 'Marked ' : 'Unmarked ') + ROMAN[i] + '.');
      refreshLock();
      return true;
    }
    function setMark(i, on) { panels[i].el.classList.toggle('marked', on); panels[i].frame.setAttribute('aria-pressed', on ? 'true' : 'false'); }
    function lockIn() {
      const rd = cur();
      if (phase !== 'recall' || finished || marked.length !== rd.k) return false;
      clearPending();
      rd.calls.forEach(addToken);
      phase = 'truth';
      const correct = marked.filter(i => rd.changed.indexOf(i) >= 0), wrong = marked.filter(i => rd.changed.indexOf(i) < 0), missed = rd.changed.filter(i => marked.indexOf(i) < 0);
      const points = Math.max(0, correct.length - 0.5 * wrong.length);
      total += points;
      log.push({ k: rd.k, changed: rd.changed.slice(), what: Object.assign({}, rd.what), marked: marked.slice().sort((x, y) => x - y), correct, wrong, missed, points });
      wall.classList.add('truth');
      panels.forEach((p, i) => {
        p.frame.disabled = true; p.el.classList.remove('marked');
        const v = correct.indexOf(i) >= 0 ? 'right' : wrong.indexOf(i) >= 0 ? 'wrong' : missed.indexOf(i) >= 0 ? 'missed' : '';
        if (!v) { p.el.classList.add('dim'); return; }
        p.el.classList.add('v-' + v);
        p.verdict.textContent = v; p.verdict.hidden = false;
        if (v !== 'wrong') { p.slip.textContent = rd.what[i]; p.slip.hidden = false; p.plate.hidden = true; }
        p.frame.setAttribute('aria-label', 'Portrait ' + ROMAN[i] + ': ' + v + (v === 'wrong' ? ', it had not changed' : ', the ' + rd.what[i] + ' changed'));
      });
      rd.calls.forEach(c => {
        const ok = rd.changed.indexOf(c.pick) >= 0, t = tally[c.id];
        t.called++; if (ok) t.right++;
        team.set(c.id, t.right / t.called, t.right + '/' + t.called);
        panels[c.pick].tokens.forEach(tok => { if (tok.id === c.id) tok.el.classList.add(ok ? 'ok' : 'no'); });
      });
      hud.setScore(kit.money(fundNow()));
      const last = round + 1 >= R;
      nextBtn.textContent = last ? 'Finish' : 'Next wall';
      beforeBtn.setAttribute('aria-pressed', 'false');
      showButtons([beforeBtn, nextBtn]);
      setFoot(wallName(), correct.length + ' of ' + rd.k + ' caught');
      hud.note(correct.length + ' right, ' + wrong.length + ' wrong, ' + missed.length + ' missed.');
      sfx(correct.length === rd.k ? 'bell' : correct.length ? 'coin' : 'thud');
      if (kbd) nextBtn.focus();
      return true;
    }
    function showBefore(on) {
      if (phase !== 'truth') return;
      before = !!on;
      beforeBtn.setAttribute('aria-pressed', before ? 'true' : 'false');
      drawWall(before ? cur().specs : cur().after);
      msg.textContent = before ? 'As it was' : log[log.length - 1].correct.length + ' of ' + cur().k + ' caught';
      sfx('page');
    }
    function next() {
      if (phase !== 'truth' || finished) return false;
      if (round + 1 < R) startRound(); else end(false);
      return true;
    }
    function skipToRecall() { if (phase === 'study' || phase === 'curtain') beginRecall(); }

    async function end(timedOut) {
      if (finished) return;
      finished = true; phase = 'done';
      clearPending();
      if (studyTimer) studyTimer.stop();
      clock.stop();
      panels.forEach(p => { p.frame.disabled = true; });
      showButtons([]);
      const score = possible ? U.clamp(total / possible, 0, 1) : 0, success = score >= 0.5, fund = kit.roundFund(score * ctx.maxFund);
      const caught = U.sum(log.map(l => l.correct.length));
      hud.setScore(kit.money(fund));
      if (timedOut) hud.note('Time is up.');
      const contributions = [{ id: ctx.human, value: score, note: 'caught ' + caught + ' of ' + possible + ' changes' }].concat(mates.map(m => {
        const t = tally[m.id];
        return { id: m.id, value: t.called ? t.right / t.called : 0, note: t.called ? t.right + ' of ' + t.called + plural(t.called, ' call', ' calls') + ' right' : 'made no call' };
      }));
      const result = kit.result(ctx, {
        success, score, shield: null, contributions,
        summary: (mates.length ? 'The group caught ' : 'The player caught ') + caught + ' of the ' + possible + ' changes in the gallery' + (timedOut ? ' before time ran out.' : '.'),
        detail: { rounds: log, total, possible, caught, timedOut: !!timedOut, wall: N }
      });
      await kit.endPlate(ctx, hud, success ? 'Sharp eyes' : 'The portraits win', (timedOut ? 'Time ran out. ' : '') + caught + ' of ' + possible + ' changes caught. ' + kit.money(fund) + ' for the fund.', success);
      if (destroyed) return;
      ctx.finish(result);
      resolveDone(result);
    }

    /* ---------- keys: arrows move between frames, Space or Enter marks (native button behaviour), digits mark directly ---------- */
    function moveFocus(dx, dy) {
      const at = panels.findIndex(p => p.frame === document.activeElement);
      if (at < 0) { panels[0].frame.focus(); return; }
      let to = at;
      if (dx) to = U.clamp(at + dx, 0, N - 1);
      else if (cells[at]) {
        const row = cells[at].row + dy; let bestD = 1e9;
        cells.forEach((c, i) => { if (c.row === row && Math.abs(c.col - cells[at].col) < bestD) { bestD = Math.abs(c.col - cells[at].col); to = i; } });
      }
      panels[to].frame.focus();
    }
    const offKeys = kit.keys((key, e) => {
      if (finished) return;
      kbd = true;
      if (phase !== 'recall' || e.ctrlKey || e.metaKey || e.altKey) return;
      const dir = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
      if (dir) { e.preventDefault(); moveFocus(dir[0], dir[1]); return; }
      if (/^[1-9]$/.test(key) && +key <= N) { panels[+key - 1].frame.focus(); toggle(+key - 1); }
    });

    /* ---------- go ---------- */
    hud.setScore(kit.money(0));
    hud.setTime(ctx.seconds, ctx.seconds);
    const clock = kit.timer(ctx, ctx.seconds, { onTick(left) { hud.setTime(left, ctx.seconds); }, onEnd() { end(true); } });
    layout();
    startRound();

    async function play(good) {
      let guard = 0;
      while (!finished && guard++ < 50) {
        skipToRecall();
        if (phase === 'recall') {
          const rd = cur(), want = good ? rd.changed : U.range(N).filter(i => rd.changed.indexOf(i) < 0).slice(0, rd.k);
          marked.slice().forEach(i => { if (want.indexOf(i) < 0) toggle(i); });
          want.forEach(i => { if (marked.indexOf(i) < 0) toggle(i); });
          lockIn();
        }
        if (phase === 'truth') next();
      }
      return done;
    }

    return {
      destroy() {
        destroyed = true; finished = true;
        clearPending(); if (studyTimer) studyTimer.stop(); clock.stop();
        offKeys(); ro.disconnect(); rootEl.removeEventListener('pointerdown', onPointer);
        hud.wrap.remove();
      },
      debug: {
        win: () => play(true),
        lose: () => play(false),
        state: () => ({ round, changed: round >= 0 ? cur().changed.slice() : [], phase, marked: marked.slice(), k: round >= 0 ? cur().k : 0, rounds: R, wall: N, total, possible, what: round >= 0 ? Object.assign({}, cur().what) : {} })
      }
    };
  }
})(typeof window !== 'undefined' ? window : globalThis);
