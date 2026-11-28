# The Castle: mission contract

A mission is one self-contained mini-game file, `js/missions/<id>.js`, that registers itself:

```js
(function (root) {
  'use strict';
  const C = root.CASTLE, U = C.util, kit = C.kit;
  C.missions.register({
    id: 'vault',                       // file name without .js
    title: 'The Vault',
    tagline: 'Four dials. Eight tries.',  // one line, shown as the objective by default
    location: 'vault',                 // backdrop scene key (free text for now)
    shield: false,                     // true if this mission can award a shield
    hostIntro: ['Line the host says.', 'Second line.'],   // 2 to 4 short lines, public, no spoilers
    howTo: ['One instruction per entry.', 'At most four.'],
    start(ctx) { /* build the game in ctx.root */ return { destroy() {}, debug: { win() {}, lose() {}, state() {} } }; }
  });
})(typeof window !== 'undefined' ? window : globalThis);
```

## ctx (given to start)

| field | meaning |
| --- | --- |
| `root` | Empty element that fills the play area (position: relative, sized by the host). The mission owns it. |
| `rng` | Seeded `() => [0,1)`. Use it for ALL randomness. Never call `Math.random()`. |
| `difficulty` | 0 gentle, 1 standard, 2 ruthless. |
| `seconds` | Time limit for play. Already scaled to the season length; expect 150 to 540. |
| `maxFund` | Most money this mission can add, in dollars. |
| `team` | Array of `{ id, name, initials, skill (0..1), nerve (0..1), isHuman }` for every contestant taking part. Exactly one has `isHuman: true`. |
| `human` | The human player's id. |
| `stage` | `true` when the mission runs as one stage of the finale: run about a third of the content. |
| `audio` | `{ sfx(name, opts), tone(freq, dur, type, gain), bellAt(freq, long) }`. Names: tick click thud coin bell page quill lock seal door step heartbeat reveal thunder whoosh success fail vote flame. Safe to call always. |
| `reducedMotion` | `true` means no shakes, flashes or long tweens. |
| `timeScale` | Test hook. `kit.timer` already honours it; do not read it yourself. |
| `paused()` | `true` while the game is paused. `kit.timer` honours it. Any `requestAnimationFrame` loop of your own must skip updates while it is true. |
| `finish(result)` | Call exactly once, after `await kit.endPlate(...)`. |

## result (given to ctx.finish) — build it with `kit.result(ctx, {...})`

```js
kit.result(ctx, {
  success: true,            // a real win or a real loss
  score: 0.72,              // 0..1 share of maxFund the group earned (kit.result turns it into dollars)
  shield: null,             // id of the contestant who won the shield, or null
  contributions: [ { id, value: 0..1, note: 'found 9 of 12 coins' } ],  // one entry per team member, human included
  summary: 'The vault opened on the fifth try.',   // one public sentence the host will read; no secrets
  detail: { /* anything useful for tests */ }
});
```

## kit (js/missions/kit.js) — use it, do not re-implement it

- `kit.hud(ctx, def, { objective, scoreLabel, title })` → `{ wrap, stage, teamEl, setTime(sec, total), setScore(text), setObjective(text), note(text) }`. Draw the game inside `hud.stage` (it is `position: relative`, flex-fills the space, `display: grid; place-items: center`). `hud.note()` is an aria-live line for short messages.
- `kit.timer(ctx, seconds, { onTick(left, dt), onEnd() })` → `{ stop(), left(), elapsed(), add(sec), total }`. Pause-aware.
- `kit.after(ctx, seconds, fn)` → cancel function. Pause-aware delay. Use instead of `setTimeout` for game logic.
- `kit.team(ctx, hud)` → `{ mates, set(id, fraction, text), flag(id, 'done' | 'out', on) }`. A strip of AI teammates with live progress bars.
- `kit.pace(ctx, member, { floor })` → `f(t01)` giving that teammate's progress from 0 to their ceiling (`f.ceiling`), shaped by skill and nerve and fixed by the seed.
- `kit.keys((key, event) => {})` → `off()`. Global keyboard handler; call `off()` in `destroy()`.
- `kit.endPlate(ctx, hud, title, sub, success)` → Promise. The closing plate; plays the success or fail sound.
- `kit.el(tag, cls, html)`, `kit.css(id, cssText)` (inject your stylesheet once; scope every rule under `.m-<id>`), `kit.money(n)`, `kit.fmt(seconds)`, `kit.roundFund(n)`.
- `CASTLE.util`: `clamp lerp pick(arr, rng) shuffle(arr, rng) sample(arr, n, rng) sum range money cap list esc weighted argmax`.
- `CASTLE.portraits.svg(spec)`, `.random(rng)`, `.vary(spec, rng)` for cameo portraits.

## Rules every mission follows

1. It is a real game: the player's inputs decide the outcome. No random outcome dressed up with an animation.
2. Genuine win and genuine loss, both reachable. Running out of time is a loss (partial credit is allowed, say so in `summary`).
3. Live score and countdown through `hud.setScore` and `hud.setTime` on every change.
4. AI teammates take part visibly and according to their `skill` and `nerve` (see each mission's brief). They never know the solution magically: weak ones are slower or wrong more often.
5. Layout: fits inside `hud.stage` with no scrolling at 1280x720 and at 390x700 (the stage is whatever is left under the header, roughly 390x520 on a phone). Recompute on resize with `ResizeObserver`.
6. Controls: mouse, touch and keyboard all work. Touch targets at least 44 px. Visible focus (`:focus-visible` outline in `var(--gold-hi)`). No hover-only information.
7. Accessibility: never rely on colour alone or sound alone; text at least 15 px; honour `ctx.reducedMotion`; announce important changes with `hud.note()`.
8. Look: shadow and candlelight. Dark stone, antique-gold line work, burgundy for danger, forest green for safe or complete, parchment for anything written. Use the CSS variables in `css/castle.css` (`--obsidian --night --stone --stone-2 --seam --gold --gold-hi --gold-lo --burgundy --wine --blood --forest --moss --sage --bone --ash --smoke --parchment --parchment-2 --ink --ink-soft --display --text`). Buttons use `class="btn"` (add `primary`, `quiet` or `small`). No emoji, no pill buttons, no flat web-app cards, no bright saturated colours, no cartoon style. Draw objects with canvas or inline SVG and give them depth: gradients, inner shadow, thin gold strokes, a light source.
9. No network, no external libraries, no `Math.random()`, no `alert/confirm/prompt`, no `localStorage`.
10. `destroy()` removes every listener, timer, observer and animation frame the mission created.
11. `debug.win()` plays the mission to a real win and `debug.lose()` to a real loss, both through the same internal action functions the input handlers call (not by calling `ctx.finish` directly). `debug.state()` returns a plain object with whatever a test needs (for example the solution). They may be async.

## Testing a mission on its own

`test/mission.html?m=<id>&seed=7&d=1&seconds=240&ts=1&stage=0` loads the mission with a sample team of eight.
`ts` multiplies the speed of every `kit.timer`. When the mission calls `ctx.finish`, the result is stored in `window.__result` and printed in the corner. `window.__mission` is the object `start()` returned and `window.__ctx` is the ctx.

Write `test/m-<id>.test.js` with Playwright (`const { chromium } = require('playwright')`, `chromium.launch()` with no options; it is already installed, do not install anything). Open the harness with a `file://` URL. Cover: a win driven by real mouse or keyboard events where practical, `debug.win()`, `debug.lose()`, a timeout loss using `ts`, both 1280x800 and 390x844 viewports, and no page errors. Save screenshots next to the test and look at them before you call the work done.
