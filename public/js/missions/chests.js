/* The Castle: mission "The Chests".
   Three crypt chambers of eight chests. Gold found is at risk until it is banked; a snare takes what is at risk.
   One chest somewhere holds the shield, and taking it costs the chamber. The contract is in js/missions/API.md. */
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;
  const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
  const word = n => NUM[n] || String(n), Word = n => U.cap(word(n)), ROMAN = ['I', 'II', 'III'], ORD = ['first', 'second', 'third'];
  const WIN_SHARE = 0.4;      /* the mission succeeds when this share of all the gold is banked */

  const CSS = `
.m-chests .ch{position:absolute;inset:0;isolation:isolate;display:flex;flex-direction:column;align-items:center;gap:8px}
.m-chests .ch-floor{position:absolute;inset:-4px -10px;z-index:-1;pointer-events:none;background:radial-gradient(58% 56% at 50% 46%,rgba(232,176,96,.2),rgba(232,176,96,.06) 55%,transparent 78%),url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='260' height='180'%3E%3Crect width='260' height='180' fill='%23100e13'/%3E%3Cg fill='%231b1820' stroke='%2309080b' stroke-width='2'%3E%3Crect x='1' y='1' width='98' height='58'/%3E%3Crect x='101' y='1' width='78' height='58'/%3E%3Crect x='181' y='1' width='78' height='58'/%3E%3Crect x='-39' y='61' width='78' height='58'/%3E%3Crect x='41' y='61' width='118' height='58'/%3E%3Crect x='161' y='61' width='58' height='58'/%3E%3Crect x='221' y='61' width='78' height='58'/%3E%3Crect x='1' y='121' width='68' height='58'/%3E%3Crect x='71' y='121' width='98' height='58'/%3E%3Crect x='171' y='121' width='88' height='58'/%3E%3C/g%3E%3Cpath d='M2 2.5h96M102 2.5h76M182 2.5h76M42 62.5h116M162 62.5h56M222 62.5h38M0 62.5h38M2 122.5h66M72 122.5h96M172 122.5h86' fill='none' stroke='%23fff' stroke-opacity='.05'/%3E%3C/svg%3E") center/260px 180px;-webkit-mask-image:radial-gradient(72% 68% at 50% 47%,#000 45%,transparent 100%);mask-image:radial-gradient(72% 68% at 50% 47%,#000 45%,transparent 100%)}
.m-chests .ch-defs{position:absolute;width:0;height:0}
.m-chests .m-note{position:absolute;width:1px;height:1px;min-height:0;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.m-chests .ch-arches{flex:none;display:flex;align-items:flex-start;gap:30px}
.m-chests .ch-arch{position:relative;display:grid;justify-items:center;gap:1px;width:80px;color:var(--smoke)}
.m-chests .ch-arch svg{width:38px;height:44px;overflow:visible}
.m-chests .ch-arch path{fill:#0c0a0f;stroke:var(--seam);stroke-width:1.6}
.m-chests .ch-arch b{position:absolute;top:17px;left:0;right:0;text-align:center;font:600 16px/1 var(--display);letter-spacing:.04em}
.m-chests .ch-arch span{font:500 15px/1.15 var(--display);white-space:nowrap;min-height:17px;font-variant-numeric:lining-nums}
.m-chests .ch-arch + .ch-arch::before{content:"";position:absolute;left:-34px;top:26px;width:38px;height:1px;background:var(--gold-lo);opacity:.6}
.m-chests .ch-arch.now{color:var(--gold-hi)}
.m-chests .ch-arch.now path{stroke:var(--gold-hi);fill:url(#chArch)}
.m-chests .ch-arch.banked{color:var(--sage)}.m-chests .ch-arch.banked path{stroke:var(--moss)}
.m-chests .ch-arch.lost{color:var(--blood)}.m-chests .ch-arch.lost path{stroke:var(--wine)}
.m-chests .ch-grid{flex:1;min-height:0;width:100%;max-width:840px;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));grid-template-rows:repeat(2,minmax(0,1fr));gap:2px 8px}
.m-chests .ch.narrow .ch-grid{grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:repeat(4,minmax(0,1fr));max-width:430px}
.m-chests .ch-chest{position:relative;display:block;padding:0;margin:0;border:0;background:none;cursor:pointer;min-height:0;color:inherit;-webkit-tap-highlight-color:transparent;transition:opacity .3s,filter .3s}
.m-chests .ch-chest svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.m-chests .ch-chest:focus-visible{outline:2px solid var(--gold-hi);outline-offset:-3px}
.m-chests .ch-chest.open,.m-chests .ch-chest.sealed{cursor:default}
.m-chests .ch-chest .lid-open{opacity:0;transform:scaleY(.15);transform-origin:100px 84px;transition:transform .22s cubic-bezier(.2,1.5,.4,1) .1s,opacity .1s linear .1s}
.m-chests .ch-chest .lid-shut{transform-origin:100px 84px;transition:transform .14s ease-in,opacity .14s ease-in}
.m-chests .ch-chest.open .lid-shut{transform:scaleY(.06);opacity:0}
.m-chests .ch-chest.open .lid-open{opacity:1;transform:none}
.m-chests .ch-chest .content{opacity:0;transition:opacity .22s ease-out .16s}
.m-chests .ch-chest.open .content{opacity:1}
.m-chests .ch-chest .halo{opacity:0;transition:opacity .15s}
.m-chests .ch-chest:not(.open):not(.sealed):hover .halo,.m-chests .ch-chest.cursor:not(.open):not(.sealed) .halo{opacity:.6}
.m-chests .ch-chest:not(.open):not(.sealed):hover .lid-shut{transform:translateY(-2px)}
.m-chests .ch-chest .seal{opacity:0}.m-chests .ch-chest.sealed .seal{opacity:1}
.m-chests .ch-chest.sealed{filter:brightness(.62) saturate(.7)}
.m-chests .ch-chest.ghost{opacity:.62;filter:saturate(.5) brightness(.8)}
.m-chests .ch-chest .jaws{transform-origin:100px 97px}
.m-chests .ch-chest.open .jaws{animation:ch-snap .2s cubic-bezier(.3,1.9,.5,1) .16s both}
.m-chests .ch-chest.open .red{animation:ch-flash .9s ease-out .16s both}
.m-chests .ch-chest.snare.open:not(.ghost) svg{animation:ch-shake .32s .16s}
.m-chests .ch-chest.shield.open .sh{animation:ch-float 3.2s ease-in-out infinite}
.m-chests .ch-chest .spark{animation:ch-twinkle 2.4s ease-in-out infinite}
.m-chests .ch-chest .spark:nth-of-type(2){animation-delay:.8s}.m-chests .ch-chest .spark:nth-of-type(3){animation-delay:1.5s}
@keyframes ch-snap{from{transform:scaleY(.08)}to{transform:none}}
@keyframes ch-flash{0%{opacity:0}14%{opacity:1}100%{opacity:.5}}
@keyframes ch-shake{0%,100%{transform:none}25%{transform:translateX(-4px)}55%{transform:translateX(4px)}80%{transform:translateX(-2px)}}
@keyframes ch-float{0%,100%{transform:none}50%{transform:translateY(-3px)}}
@keyframes ch-twinkle{0%,100%{opacity:.15}50%{opacity:1}}
.m-chests .ch-tag{position:absolute;left:50%;bottom:5%;transform:translate(-50%,6px);opacity:0;padding:3px 9px 2px;font:600 17px/1.1 var(--display);letter-spacing:.02em;color:var(--ink);background:linear-gradient(var(--parchment),var(--parchment-2));border:1px solid #6b5a36;box-shadow:0 2px 6px #000a;white-space:nowrap;font-variant-numeric:lining-nums;transition:opacity .2s .2s,transform .2s .2s;pointer-events:none}
.m-chests .ch-chest.open .ch-tag{opacity:1;transform:translate(-50%,0)}
.m-chests .ch-chest.snare .ch-tag{background:linear-gradient(#73193a,#4a0e20);color:#ffe9c2;border-color:#b8863d}
.m-chests .ch-chest.shield .ch-tag{background:linear-gradient(#2a2330,#17131b);color:var(--gold-hi);border-color:var(--gold-lo)}
.m-chests .ch-bar{flex:none;display:flex;align-items:center;justify-content:center;gap:24px;width:100%}
.m-chests .ch-risk{display:grid;gap:3px;justify-items:start;min-width:118px}
.m-chests .ch-cap{font:600 15px/1 var(--display);letter-spacing:.2em;text-transform:uppercase;color:var(--smoke)}
.m-chests .ch-risk b{font:600 36px/1 var(--display);color:var(--gold-hi);font-variant-numeric:lining-nums tabular-nums;transition:color .3s}
.m-chests .ch-risk.none b{color:var(--ash)}.m-chests .ch-risk.lost b{color:var(--blood)}
.m-chests .ch-lines{flex:none;display:grid;gap:1px;text-align:center;font-size:16px;line-height:1.3;color:var(--ash);min-height:42px;align-content:start}
.m-chests .ch-lines p{margin:0}.m-chests .ch-lines .ch-say{color:var(--bone)}
.m-chests .ch.narrow{gap:6px}
.m-chests .ch.narrow .ch-arches{gap:18px}.m-chests .ch.narrow .ch-arch{width:72px}
.m-chests .ch.narrow .ch-arch + .ch-arch::before{left:-22px;width:26px}
.m-chests .ch.narrow .ch-bar{gap:12px;justify-content:space-between}
.m-chests .ch.narrow .ch-risk b{font-size:30px}
.m-chests .ch.narrow .ch-bank{padding:0 14px;letter-spacing:.1em}
.m-chests .ch.narrow .ch-tag{font-size:16px;padding:2px 7px 1px}
.m-chests .ch-choice{position:absolute;inset:0;z-index:5;display:grid;place-items:center;background:radial-gradient(closest-side,#000000e0,#000000b0);animation:m-fade .3s ease-out}
.m-chests .ch-panel{display:grid;gap:12px;justify-items:center;text-align:center;max-width:min(92%,430px);padding:22px 22px 20px;border:1px solid var(--gold-lo);background:linear-gradient(#1b1720,#100e13);box-shadow:inset 0 0 0 1px #000,0 20px 60px #000}
.m-chests .ch-panel svg{width:62px;height:72px;filter:drop-shadow(0 0 14px #ecd29655)}
.m-chests .ch-panel h3{margin:0;font:600 30px/1 var(--display);color:var(--gold-hi);letter-spacing:.03em}
.m-chests .ch-panel p{margin:0;font-size:17px;line-height:1.35;color:var(--bone)}
.m-chests .ch-panel div{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:4px}
.m-chests .ch.rm *{animation-duration:.01ms!important;animation-delay:0s!important;animation-iteration-count:1!important;transition-duration:.01ms!important;transition-delay:0s!important}
`;

  const DEFS = '<svg class="ch-defs" aria-hidden="true"><defs>' +
    '<linearGradient id="chWood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5c3b21"/><stop offset=".5" stop-color="#3d2615"/><stop offset="1" stop-color="#1f130a"/></linearGradient>' +
    '<linearGradient id="chLid" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2413"/><stop offset=".28" stop-color="#76502e"/><stop offset=".62" stop-color="#4a2f19"/><stop offset="1" stop-color="#28180c"/></linearGradient>' +
    '<linearGradient id="chIron" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#15161a"/><stop offset=".35" stop-color="#555862"/><stop offset=".6" stop-color="#2b2d33"/><stop offset="1" stop-color="#0f1013"/></linearGradient>' +
    '<linearGradient id="chIronH" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a5d67"/><stop offset=".5" stop-color="#2a2c32"/><stop offset="1" stop-color="#121316"/></linearGradient>' +
    '<linearGradient id="chGold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2c0"/><stop offset=".5" stop-color="#e2b95a"/><stop offset="1" stop-color="#8f6a26"/></linearGradient>' +
    '<radialGradient id="chGlow" cx=".5" cy=".62" r=".6"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".95"/><stop offset=".35" stop-color="#f0bd58" stop-opacity=".5"/><stop offset="1" stop-color="#f0bd58" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="chRed" cx=".5" cy=".6" r=".6"><stop offset="0" stop-color="#d0465c" stop-opacity=".9"/><stop offset=".45" stop-color="#8d1f37" stop-opacity=".45"/><stop offset="1" stop-color="#5a1123" stop-opacity="0"/></radialGradient>' +
    '<radialGradient id="chShade" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#000" stop-opacity=".8"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
    '<linearGradient id="chVelvet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3f0d1a"/><stop offset="1" stop-color="#1a060c"/></linearGradient>' +
    '<linearGradient id="chSide" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".12"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/></linearGradient>' +
    '<radialGradient id="chArch" cx=".5" cy=".8" r=".8"><stop offset="0" stop-color="#e2b95a" stop-opacity=".55"/><stop offset="1" stop-color="#e2b95a" stop-opacity=".04"/></radialGradient>' +
    '</defs></svg>';
  const rivet = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="2.3" fill="#8b8d96" stroke="#0c0c0e" stroke-width=".8"/><circle cx="' + (x - 0.7) + '" cy="' + (y - 0.7) + '" r=".8" fill="#e8e8ee" opacity=".8"/>';
  const LID_PATH = 'M27 97L27 76Q27 55 52 53L148 53Q173 55 173 76L173 97Z';
  const CHEST = '<svg viewBox="0 0 200 170" aria-hidden="true">' +
    '<ellipse class="halo" cx="100" cy="150" rx="96" ry="16" fill="url(#chGlow)"/><ellipse cx="100" cy="153" rx="90" ry="11" fill="url(#chShade)"/>' +
    '<g class="lid-open"><path d="M34 84L31 46Q31 20 60 18L140 18Q169 20 169 46L166 84Z" fill="#2c1b0e" stroke="#0b0705" stroke-width="2"/>' +
    '<path d="M43 81L41 47Q41 28 62 27L138 27Q159 28 159 47L157 81Z" fill="url(#chVelvet)" stroke="#806a3c" stroke-width=".8"/>' +
    '<rect x="50" y="18" width="12" height="9" fill="url(#chIron)"/><rect x="138" y="18" width="12" height="9" fill="url(#chIron)"/></g>' +
    '<path d="M34 84L166 84L170 98L30 98Z" fill="#060403"/><g class="content"></g>' +
    '<g><rect x="30" y="95" width="140" height="57" fill="url(#chWood)"/><path d="M30 114H170M30 133H170" stroke="#140b05" stroke-width="2"/><path d="M30 116H170M30 135H170" stroke="#8a5d36" stroke-width=".7" opacity=".5"/>' +
    '<rect x="30" y="95" width="140" height="57" fill="url(#chSide)"/><rect x="30" y="95" width="140" height="6" fill="url(#chIronH)"/>' +
    '<rect x="48" y="95" width="13" height="53" fill="url(#chIron)" stroke="#08080a" stroke-width=".8"/><rect x="139" y="95" width="13" height="53" fill="url(#chIron)" stroke="#08080a" stroke-width=".8"/>' +
    '<rect x="26" y="146" width="148" height="9" fill="url(#chIronH)" stroke="#08080a"/>' + rivet(54.5, 108) + rivet(54.5, 138) + rivet(145.5, 108) + rivet(145.5, 138) + rivet(33, 150.5) + rivet(167, 150.5) +
    '<path d="M88 97H112V116Q112 124 100 127Q88 124 88 116Z" fill="url(#chIronH)" stroke="#c9a45c" stroke-width="1"/><circle cx="100" cy="109" r="3" fill="#060607"/><path d="M98.6 110H101.4L102.6 118H97.4Z" fill="#060607"/>' +
    '<rect x="30.5" y="95.5" width="139" height="51" fill="none" stroke="#806a3c" stroke-width=".8" opacity=".6"/></g>' +
    '<g class="lid-shut"><path d="' + LID_PATH + '" fill="url(#chLid)" stroke="#0b0705" stroke-width="1.5"/><path d="M28 69H172M28 82H172" stroke="#1a0f07" stroke-width="1.6" opacity=".8"/><path d="M28 70.5H172M28 83.5H172" stroke="#9a6b3e" stroke-width=".6" opacity=".45"/>' +
    '<path d="' + LID_PATH + '" fill="url(#chSide)"/><rect x="48" y="53.6" width="13" height="43" fill="url(#chIron)" stroke="#08080a" stroke-width=".8"/><rect x="139" y="53.6" width="13" height="43" fill="url(#chIron)" stroke="#08080a" stroke-width=".8"/>' +
    '<rect x="26" y="90" width="148" height="7" fill="url(#chIronH)" stroke="#08080a" stroke-width=".8"/>' + rivet(54.5, 62) + rivet(145.5, 62) + rivet(54.5, 80) + rivet(145.5, 80) +
    '<path d="M93 86H107V104Q107 108 100 110Q93 108 93 104Z" fill="url(#chIronH)" stroke="#c9a45c" stroke-width=".9"/><path d="M54 56.5H146" stroke="#ecd296" stroke-width=".9" opacity=".5"/>' +
    '<g class="seal"><path d="M32 60L168 92M168 60L32 92" stroke="#23252a" stroke-width="7"/><path d="M32 59L168 91M168 59L32 91" stroke="#5a5d67" stroke-width="1"/><circle cx="100" cy="76" r="12.5" fill="#8d1f37" stroke="#3a0c18" stroke-width="2"/><path d="M94 79L100 71L106 79" fill="none" stroke="#e7b9a0" stroke-width="2"/></g></g></svg>';
  const SPARK = (x, y, s) => '<path class="spark" transform="translate(' + x + ' ' + y + ') scale(' + s + ')" d="M0-7L1.4-1.4L7 0L1.4 1.4L0 7L-1.4 1.4L-7 0L-1.4-1.4Z" fill="#fff6d8"/>';
  const COIN = (x, y) => '<ellipse cx="' + x + '" cy="' + y + '" rx="10" ry="4.3" fill="#f3d27c" stroke="#7a5a20" stroke-width=".9"/><path d="M' + (x - 6) + ' ' + (y - 1) + 'Q' + x + ' ' + (y - 4) + ' ' + (x + 6) + ' ' + (y - 1) + '" fill="none" stroke="#fff6d8" stroke-width=".9" opacity=".8"/>';
  const SHIELD = '<path d="M100 20L128 29V54Q128 77 100 92Q72 77 72 54V29Z" fill="url(#chGold)" stroke="#6b4c17" stroke-width="1.5"/><path d="M100 29L120 35.5V54Q120 70.5 100 82Q80 70.5 80 54V35.5Z" fill="#5a1123" stroke="#ecd296" stroke-width="1"/><path d="M88 63L100 47L112 63" fill="none" stroke="#ecd296" stroke-width="3.2"/>';
  function inside(it, rich) {
    if (it.kind === 'gold') {
      const k = (0.72 + 0.5 * rich).toFixed(2);
      return '<ellipse cx="100" cy="64" rx="92" ry="62" fill="url(#chGlow)" opacity="' + (0.6 + 0.4 * rich).toFixed(2) + '"/><g transform="translate(0 97) scale(1 ' + k + ') translate(0 -97)"><path d="M35 97Q52 71 100 67Q148 71 165 97Z" fill="url(#chGold)" stroke="#6b4c17" stroke-width="1"/>' +
        [[64, 89], [84, 80], [106, 75], [126, 81], [143, 90], [94, 90], [117, 91], [75, 95], [134, 96], [100, 84]].map(p => COIN(p[0], p[1])).join('') + '</g>' + SPARK(68, 60, 1) + SPARK(131, 52, 1.2) + SPARK(101, 42, 0.8);
    }
    if (it.kind === 'snare') {
      let teeth = '', back = '';
      for (let a = 200; a <= 340; a += 17.5) { const r = a * Math.PI / 180, r1 = (a - 6) * Math.PI / 180, r2 = (a + 6) * Math.PI / 180, pt = (q, m) => (100 + 54 * m * Math.cos(q)).toFixed(1) + ' ' + (97 + 62 * m * Math.sin(q)).toFixed(1); teeth += 'M' + pt(r1, 0.98) + 'L' + pt(r, 1.24) + 'L' + pt(r2, 0.98) + 'Z'; }
      for (let a = 209; a <= 332; a += 17.5) { const r = a * Math.PI / 180, r1 = (a - 6) * Math.PI / 180, r2 = (a + 6) * Math.PI / 180, pt = (q, m) => (100 + 54 * m * Math.cos(q)).toFixed(1) + ' ' + (97 + 62 * m * Math.sin(q)).toFixed(1); back += 'M' + pt(r1, 0.8) + 'L' + pt(r, 0.6) + 'L' + pt(r2, 0.8) + 'Z'; }
      return '<ellipse class="red" cx="100" cy="62" rx="94" ry="64" fill="url(#chRed)"/><g class="jaws"><path d="' + back + '" fill="#34363d" stroke="#08080a" stroke-width=".8"/>' +
        '<path d="M46 97Q46 35 100 35Q154 35 154 97L143 97Q143 47 100 47Q57 47 57 97Z" fill="url(#chIronH)" stroke="#08080a" stroke-width="1.2"/><path d="' + teeth + '" fill="#6a6d77" stroke="#08080a" stroke-width=".8"/>' +
        '<path d="M50 90Q52 41 100 39" fill="none" stroke="#b9bcc6" stroke-width="1" opacity=".55"/></g>';
    }
    return '<ellipse cx="100" cy="56" rx="92" ry="64" fill="url(#chGlow)"/><g class="sh">' + SHIELD + '</g>' + SPARK(64, 40, 0.9) + SPARK(138, 34, 1.1);
  }

  const DEF = {
    id: 'chests', title: 'The Chests', tagline: 'Take the gold. Stop before the snare.', location: 'crypt', shield: true,
    hostIntro: [
      'Three chambers under the chapel. Eight chests in each: most hold a little gold, one holds a great deal.',
      'Some hold a snare. I will tell you how many, and nothing more.',
      'Bank what you have found and walk on, or open one more.',
      'One chest holds something that is not for the Fund at all.'
    ],
    howTo: [
      'Open a chest: tap it, or move with the arrow keys and press Enter.',
      'Gold you find is at risk until you choose Bank and move on.',
      'A snare takes everything at risk in that chamber. Banked gold is safe.',
      'If you find the shield you may take it, but this chamber\'s gold is forfeit.'
    ],

    start(ctx) {
      kit.css('m-chests-css', CSS);
      const rng = ctx.rng, reduced = !!ctx.reducedMotion, total = Math.max(1, +ctx.seconds || 240), diff = U.clamp(ctx.difficulty | 0, 0, 2);
      const sfx = (n, o) => { try { if (ctx.audio) ctx.audio.sfx(n, o); } catch (e) { /* sound is optional */ } };

      /* ----- what is in every chest, fixed by the seed before play begins ----- */
      const snares = ctx.stage ? [diff === 2 ? 3 : 2] : diff === 0 ? [2, 2, 2] : diff === 2 ? [3, 3, 4] : [2, 2, 3];
      const shieldCh = ctx.stage ? -1 : 1 + Math.floor(rng() * 2), MULT = [1, 1.2, 1.45];      /* later chambers are richer */
      /* Varied amounts: small purses and, in every chamber, one hoard worth about three fifths of the gold there. */
      const weights = snares.map((s, c) => {
        const n = 8 - s - (c === shieldCh ? 1 : 0), small = U.range(n - 1).map(j => (0.5 + (n > 2 ? j / (n - 2) : 0)) * (0.85 + 0.3 * rng()));
        const raw = small.concat([U.sum(small) * (1.4 + 0.4 * rng())]), k = MULT[c] / U.sum(raw);
        return raw.map(w => w * k);
      });
      const flat = [].concat.apply([], weights), sumW = U.sum(flat), fundMax = ctx.maxFund > 0 ? ctx.maxFund : 10000, per = fundMax / flat.length;
      const unit = per >= 400 ? 100 : per >= 200 ? 50 : per >= 40 ? 10 : 1, units = Math.max(flat.length, Math.round(fundMax / unit));
      const share = flat.map(w => w / sumW * units), amt = share.map(x => Math.max(1, Math.floor(x)));
      let rest = units - U.sum(amt);
      share.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]).forEach(p => { if (rest > 0) { amt[p[1]]++; rest--; } });
      while (rest < 0) { amt[amt.indexOf(Math.max.apply(null, amt))]--; rest++; }
      let n = 0;
      const chambers = snares.map((s, c) => {
        const items = weights[c].map(() => ({ kind: 'gold', amount: amt[n++] * unit }));
        for (let k = 0; k < s; k++) items.push({ kind: 'snare', amount: 0 });
        if (c === shieldCh) items.push({ kind: 'shield', amount: 0 });
        return { items: U.shuffle(items, rng).map(it => ({ kind: it.kind, amount: it.amount, open: false, sealed: false })), snares: s, gold: U.sum(items.map(i => i.amount)), top: Math.max.apply(null, items.map(i => i.amount)), banked: 0, lost: 0, end: null, opened: 0 };
      });
      const totalGold = U.sum(chambers.map(c => c.gold));

      const hud = kit.hud(ctx, DEF), team = kit.team(ctx, hud);
      const mates = team.mates.map(m => ({ m, moments: 0, right: 0, bank: 0, more: 0, say: null }));

      /* ----- state ----- */
      let ci = 0, phase = 'play';        /* play, busy (a lid is opening), choice (the shield), between (chambers), over */
      let atRisk = 0, banked = 0, tookShield = false, timedOut = false, cursor = 0, advised = false, hurry = false, wide = true;
      let destroyed = false, done = false, ended = false, choiceAt = 0, resolveDone, chestEls = [], pollRaf = 0;
      const whenDone = new Promise(r => { resolveDone = r; }), cancels = [];
      const after = (s, fn) => { cancels.push(kit.after(ctx, hurry ? s * 0.2 : s, fn)); };

      /* ----- the chamber ----- */
      const el = kit.el('div', 'ch' + (reduced ? ' rm' : ''));
      el.innerHTML = DEFS + '<div class="ch-floor"></div>' +
        '<div class="ch-arches"' + (chambers.length < 2 ? ' hidden' : '') + '>' + chambers.map((c, k) => '<div class="ch-arch"><svg viewBox="0 0 38 44" aria-hidden="true"><path d="M3 43V19Q3 3 19 1.5Q35 3 35 19V43"/></svg><b>' + ROMAN[k] + '</b><span></span></div>').join('') + '</div>' +
        '<div class="ch-grid" role="group" aria-label="Chests"></div>' +
        '<div class="ch-bar"><div class="ch-risk none"><span class="ch-cap">At risk</span><b>$0</b></div><button type="button" class="btn primary ch-bank" disabled>Bank and move on</button></div>' +
        '<div class="ch-lines"><p class="ch-odds"></p><p class="ch-say"></p></div>' +
        '<div class="ch-choice" hidden role="dialog" aria-label="The shield"><div class="ch-panel"><svg viewBox="68 16 64 80" aria-hidden="true">' + SHIELD + '</svg><h3>The shield</h3><p></p><div><button type="button" class="btn primary ch-take">Take the shield</button><button type="button" class="btn ch-leave">Leave it</button></div></div></div>';
      hud.stage.appendChild(el);
      const q = s => el.querySelector(s), grid = q('.ch-grid'), bankBtn = q('.ch-bank'), riskEl = q('.ch-risk'), oddsEl = q('.ch-odds'), sayEl = q('.ch-say'), choiceEl = q('.ch-choice'), archEls = el.querySelectorAll('.ch-arch');

      const closed = ch => ch.items.filter(it => !it.open && !it.sealed);
      const safeLeft = ch => closed(ch).filter(it => it.kind !== 'snare').length;
      const label = (k, it) => 'Chest ' + (k + 1) + (it.sealed ? ', sealed' : !it.open ? ', closed' : it.kind === 'gold' ? ': ' + kit.money(it.amount) : it.kind === 'snare' ? ': a snare' : ': the shield');
      const tagOf = it => it.kind === 'gold' ? kit.money(it.amount) : it.kind === 'snare' ? 'Snare' : 'The shield';
      function showRisk(lost) { riskEl.querySelector('b').textContent = kit.money(atRisk); riskEl.classList.toggle('none', !atRisk && !lost); riskEl.classList.toggle('lost', !!lost); }
      function showFund() { hud.setScore(kit.money(banked)); }
      function showOdds() {
        const ch = chambers[ci], c = closed(ch).length, found = ch.items.some(it => it.open && it.amount === ch.top);
        oddsEl.textContent = Word(ch.snares) + (ch.snares === 1 ? ' snare lies' : ' snares lie') + ' among the ' + word(c) + ' closed chests. ' + (found ? 'The richest chest is found.' : 'The richest holds ' + kit.money(ch.top) + '.');
      }
      function tell(text) { sayEl.textContent = text || ''; hud.note(text || ''); }
      function showArches() {
        archEls.forEach((a, k) => {
          const ch = chambers[k], st = ch.end === 'bank' ? 'banked' : ch.end ? 'lost' : k === ci && phase !== 'over' ? 'now' : '';
          a.className = 'ch-arch' + (st ? ' ' + st : '');
          a.querySelector('span').textContent = ch.end === 'bank' ? kit.money(ch.banked) : ch.end === 'snare' ? 'Sprung' : ch.end === 'shield' ? 'Shield' : ch.end === 'time' ? 'Too late' : st === 'now' ? 'Here' : '';
        });
      }
      function setCursor(k) { cursor = U.clamp(k, 0, 7); chestEls.forEach((c, i) => c.classList.toggle('cursor', i === cursor)); }
      function fill(c, it) { const ch = chambers[ci]; c.querySelector('.content').innerHTML = inside(it, ch.top ? it.amount / ch.top : 0); c.querySelector('.ch-tag').textContent = tagOf(it); }
      function enter() {
        const ch = chambers[ci];
        atRisk = 0; advised = false; phase = 'play';
        grid.innerHTML = ch.items.map((it, k) => '<button type="button" class="ch-chest" data-i="' + k + '" aria-label="' + label(k, it) + '">' + CHEST + '<span class="ch-tag"></span></button>').join('');
        chestEls = Array.from(grid.children);
        mates.forEach(a => { a.say = null; team.set(a.m.id, 0, ''); team.flag(a.m.id, 'done', false); });
        bankBtn.disabled = true; showRisk(); showFund(); showArches(); showOdds(); setCursor(0);
        tell(chambers.length > 1 ? 'The ' + ORD[ci] + ' chamber. Choose a chest.' : 'Choose a chest.');
        if (ci > 0) sfx('door');
      }

      /* ----- the teammates: a seeded roll each, pulled toward banking by the stake and by weak nerves ----- */
      function advise() {
        if (!mates.length) return;
        const ch = chambers[ci], stake = ch.gold ? atRisk / ch.gold : 0, danger = ch.snares / Math.max(1, closed(ch).length);
        let nb = 0;
        mates.forEach(a => {
          const want = U.clamp(0.15 + 1.5 * stake + 0.9 * (0.5 - a.m.nerve) + 0.6 * (danger - 0.3), 0.04, 0.96);
          a.say = rng() < want ? 'bank' : 'more';
          if (a.say === 'bank') { nb++; a.bank++; } else a.more++;
          team.set(a.m.id, a.say === 'bank' ? want : 1 - want, a.say); team.flag(a.m.id, 'done', a.say === 'bank');
        });
        advised = true;
        const nm = mates.length - nb, one = mates.length === 1;
        tell(one ? mates[0].m.name + (nb ? ' says bank it.' : ' says open another.')
          : !nm ? 'All ' + word(nb) + ' say bank it.' : !nb ? 'All ' + word(nm) + ' say open another.'
          : Word(nb) + (nb === 1 ? ' says' : ' say') + ' bank it. ' + Word(nm) + (nm === 1 ? ' says' : ' say') + ' open another.');
      }
      function judge(right) { if (!advised) return; mates.forEach(a => { if (a.say) { a.moments++; if (a.say === right) a.right++; } }); advised = false; }

      /* ----- the actions: every input and the debug hooks end here ----- */
      function openChest(k) {
        const ch = chambers[ci], it = ch && ch.items[k];
        if (phase !== 'play' || !it || it.open || it.sealed) return false;
        phase = 'busy'; it.open = true; ch.opened++; setCursor(k);
        judge(it.kind === 'snare' ? 'bank' : 'more');
        const c = chestEls[k];
        fill(c, it); c.classList.add('open', it.kind); c.setAttribute('aria-label', label(k, it));
        bankBtn.disabled = true; sfx('lock');
        after(reduced ? 0.05 : 0.4, () => reveal(k));
        return true;
      }
      function reveal(k) {
        if (phase !== 'busy') return;
        const ch = chambers[ci], it = ch.items[k];
        if (it.kind === 'gold') {
          atRisk += it.amount; sfx('coin'); showRisk();
          if (!safeLeft(ch)) return bank(true);
          phase = 'play'; bankBtn.disabled = false; showOdds();
          if (mates.length) advise(); else tell(kit.money(it.amount) + '. Bank it, or open another.');
        } else if (it.kind === 'snare') {
          ch.lost += atRisk; sfx('thud'); sfx('fail');
          tell(atRisk ? 'The jaws snap shut. ' + kit.money(atRisk) + ' is lost.' : 'The jaws snap shut. Nothing was at risk.');
          atRisk = 0; showRisk(true); endChamber('snare');
        } else {
          phase = 'choice'; choiceAt = performance.now(); sfx('reveal');
          choiceEl.querySelector('p').textContent = 'Take it and it is yours alone' + (atRisk ? ', but the ' + kit.money(atRisk) + ' at risk in this chamber is forfeit.' : ', and this chamber ends here.') + ' Leave it and the chest is sealed for good.';
          choiceEl.hidden = false; tell('The shield. Take it, or leave it?'); q('.ch-leave').focus({ preventScroll: true });
        }
      }
      function bank(auto) {
        const ch = chambers[ci];
        if (auto !== true && (phase !== 'play' || !ch.opened)) return false;
        if (advised) {   /* was one more chest worth it? weigh what it could win against what it could lose */
          const c = closed(ch), p = ch.snares / Math.max(1, c.length), safe = c.filter(it => it.kind !== 'snare');
          judge((1 - p) * (safe.length ? U.sum(safe.map(it => it.amount)) / safe.length : 0) - p * atRisk > 0 ? 'more' : 'bank');
        }
        banked += atRisk; ch.banked = atRisk; sfx('seal'); showFund();
        tell((auto === true ? 'The last safe chest. ' : '') + kit.money(atRisk) + ' banked.');
        atRisk = 0; showRisk(); endChamber('bank');
        return true;
      }
      function choose(take) {
        if (phase !== 'choice' || performance.now() - choiceAt < 350) return false;
        const ch = chambers[ci], k = ch.items.findIndex(it => it.kind === 'shield');
        choiceEl.hidden = true;
        if (take) {
          tookShield = true; ch.lost += atRisk; sfx('bell', { freq: 587, long: 1.4 });
          tell(atRisk ? 'The shield is yours. ' + kit.money(atRisk) + ' is forfeit.' : 'The shield is yours.');
          atRisk = 0; showRisk(true); endChamber('shield');
        } else {
          const it = ch.items[k], c = chestEls[k];
          it.open = false; it.sealed = true; c.classList.remove('open', 'shield'); c.classList.add('sealed'); c.setAttribute('aria-label', label(k, it));
          sfx('lock'); phase = 'play'; bankBtn.disabled = !ch.opened; showOdds(); tell('The chest is sealed. The shield stays where it lies.');
          if (!safeLeft(ch)) bank(true); else c.focus({ preventScroll: true });
        }
        return true;
      }
      function endChamber(kind) {
        const ch = chambers[ci];
        phase = 'between'; ch.end = kind; bankBtn.disabled = true; choiceEl.hidden = true;
        oddsEl.textContent = closed(ch).length ? 'The other chests show what they held.' : '';
        ch.items.forEach((it, k) => { if (it.open || it.sealed) return; const c = chestEls[k]; fill(c, it); c.classList.add('open', 'ghost', it.kind); c.setAttribute('aria-label', label(k, { kind: it.kind, amount: it.amount, open: true })); });
        showArches();
        after(reduced ? 0.7 : kind === 'bank' ? 1.5 : 2.1, () => { if (ended) return; if (ci + 1 >= chambers.length) return finish(); ci++; enter(); });
      }
      function finish() {
        if (ended || destroyed) return;
        ended = true; phase = 'over'; timer.stop(); bankBtn.disabled = true; choiceEl.hidden = true; showArches(); showFund();
        const score = totalGold ? banked / totalGold : 0, success = !timedOut && score >= WIN_SHARE;
        const nBank = chambers.filter(c => c.end === 'bank' && c.banked > 0).length, nSnare = chambers.filter(c => c.end === 'snare').length, lost = U.sum(chambers.map(c => c.lost));
        const bits = [];
        if (nBank) bits.push('banked ' + word(nBank) + (nBank === 1 ? ' chamber' : ' chambers'));
        if (nSnare) bits.push('sprang ' + word(nSnare) + (nSnare === 1 ? ' snare' : ' snares'));
        if (tookShield) bits.push('took the shield');
        if (timedOut) bits.push('ran out of time');
        const contributions = ctx.team.map(m => {
          const a = mates.find(x => x.m.id === m.id);
          if (!a) return { id: m.id, value: score, note: bits.length ? bits.join(', ') : 'banked nothing' };
          return { id: m.id, value: a.moments ? a.right / a.moments : 0.5, note: (a.bank + a.more ? a.bank >= a.more : m.nerve < 0.5) ? 'urged caution' : 'urged risk' };
        });
        const summary = timedOut ? 'Time ran out in the ' + ORD[ci] + ' chamber with ' + kit.money(banked) + ' banked.'
          : kit.money(banked) + ' was banked from ' + (chambers.length === 1 ? 'the chamber' : word(chambers.length) + ' chambers') + (nSnare ? '; ' + word(nSnare) + (nSnare === 1 ? ' snare' : ' snares') + ' took ' + kit.money(U.sum(chambers.filter(c => c.end === 'snare').map(c => c.lost))) + '.' : '.');
        const res = kit.result(ctx, { success, score, shield: tookShield ? ctx.human : null, contributions, summary,
          detail: { tookShield, timedOut, banked, totalGold, lost, chambers: chambers.map(c => ({ end: c.end, banked: c.banked, lost: c.lost, opened: c.opened, snares: c.snares })) } });
        hud.setScore(kit.money(res.fund));
        kit.endPlate(ctx, hud, timedOut ? 'Out of time' : success ? 'A rich haul' : 'Too little saved', 'Banked ' + kit.money(banked) + ' of ' + kit.money(totalGold) + '.' + (tookShield ? ' The shield is yours.' : ''), success)
          .then(() => { if (destroyed || done) return; done = true; ctx.finish(res); resolveDone(res); });
      }
      const timer = kit.timer(ctx, total, {
        onTick(left) { hud.setTime(left, total); },
        onEnd() {
          hud.setTime(0, total);
          if (ended) return;
          const ch = chambers[ci];
          timedOut = true; if (!ch.end) { ch.lost += atRisk; ch.end = 'time'; }
          tell(atRisk ? 'Time is up. ' + kit.money(atRisk) + ' at risk is lost.' : 'Time is up.'); atRisk = 0; showRisk(true); finish();
        }
      });

      /* ----- input ----- */
      const onGrid = ev => { const c = ev.target.closest ? ev.target.closest('.ch-chest') : null; if (c) openChest(+c.dataset.i); };
      const onBank = () => bank(), onTake = () => choose(true), onLeave = () => choose(false);
      grid.addEventListener('click', onGrid); bankBtn.addEventListener('click', onBank); q('.ch-take').addEventListener('click', onTake); q('.ch-leave').addEventListener('click', onLeave);
      const offKeys = kit.keys((key, ev) => {
        if (ev.ctrlKey || ev.metaKey || ev.altKey || phase === 'over') return;
        const arrow = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
        if (phase === 'choice') { if (arrow) { ev.preventDefault(); (document.activeElement === q('.ch-take') ? q('.ch-leave') : q('.ch-take')).focus(); } return; }
        if (arrow) {
          ev.preventDefault();
          const cols = wide ? 4 : 2, rows = 8 / cols, onBtn = document.activeElement === bankBtn;
          let x = cursor % cols, y = Math.floor(cursor / cols);
          if (onBtn) { if (arrow[1] < 0) chestEls[cursor].focus(); return; }
          if (arrow[1] > 0 && y === rows - 1) { if (!bankBtn.disabled) bankBtn.focus(); return; }
          x = U.clamp(x + arrow[0], 0, cols - 1); y = U.clamp(y + arrow[1], 0, rows - 1);
          setCursor(y * cols + x); chestEls[cursor].focus({ preventScroll: true });
        } else if ((key === 'Enter' || key === ' ') && !(ev.target && ev.target.closest && ev.target.closest('button'))) { ev.preventDefault(); openChest(cursor); }
        else if ((key === 'b' || key === 'B') && !ev.repeat) bank();
      });
      const ro = new ResizeObserver(() => { wide = hud.stage.clientWidth >= 620; el.classList.toggle('narrow', !wide); });
      ro.observe(hud.stage);
      wide = hud.stage.clientWidth >= 620; el.classList.toggle('narrow', !wide);

      hud.setTime(total, total);
      enter();

      /* Debug: wait until the chamber is ready for the next action. */
      const ready = () => new Promise(res => { const poll = () => { if (destroyed || phase === 'play' || phase === 'choice' || phase === 'over') res(); else pollRaf = requestAnimationFrame(poll); }; poll(); });
      async function run(pick) {
        hurry = true;
        while (!ended && !destroyed) {
          await ready();
          if (ended || destroyed) break;
          if (phase === 'choice') { choiceAt = 0; choose(false); continue; }
          const k = pick(chambers[ci]);
          if (k >= 0) openChest(k); else bank();
          await new Promise(res => { pollRaf = requestAnimationFrame(res); });
        }
        return whenDone;
      }

      return {
        destroy() {
          destroyed = true; timer.stop(); cancels.forEach(c => c()); offKeys(); ro.disconnect(); cancelAnimationFrame(pollRaf);
          grid.removeEventListener('click', onGrid); bankBtn.removeEventListener('click', onBank);
          if (hud.wrap.parentNode) hud.wrap.parentNode.removeChild(hud.wrap);
        },
        debug: {
          win() { return run(ch => ch.items.findIndex(it => it.kind === 'gold' && !it.open)); },                 /* every gold chest, then bank */
          lose() { return run(ch => ch.items.findIndex(it => it.kind === 'snare' && !it.open)); },              /* a snare first, every time */
          state() { return { chamber: ci, phase, atRisk, banked, totalGold, tookShield, shieldChamber: shieldCh, chambers: chambers.map(c => c.items.map(it => ({ kind: it.kind, amount: it.amount, open: it.open, sealed: it.sealed }))), ends: chambers.map(c => c.end), mates: mates.map(a => ({ id: a.m.id, say: a.say, moments: a.moments, right: a.right })) }; }
        }
      };
    }
  };
  C.missions.register(DEF);
})(typeof window !== 'undefined' ? window : globalThis);
