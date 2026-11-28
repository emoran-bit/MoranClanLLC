# Shared-screen missions: the contract

A shared mission is one game the whole table plays together. The television shows the game itself, every phone is a
controller with a job, and the rules run on the server so that the score comes from what people actually did.

A mission is one file in this folder that calls `CASTLE.shared.register(def)`. The same file is loaded by the server
(only `def.rules` is used there) and by the browsers (which also use `def.tv` and `def.phone`), so nothing at the top
level of the file may touch `window`, `document` or any other browser object.

## The definition

```js
CASTLE.shared.register({
  id: 'lantern',            // unique, lower case
  code: 'M07',              // the entry in the mission catalogue this adapts
  title: 'The Lantern Garden',
  tagline: 'one line',
  brief: ['up to four short instruction lines'],
  jobs: n => [{ key, label, what }],   // what each of n active players does, in words, for the briefing
  players: { min: 2, max: 16 },
  seconds: { practice: 45, play: 420 },
  rules: { init, next, tick, input, done, pub, priv, result },
  tv:    { mount(root, env) { return { update(pub), destroy() }; } },
  phone: { mount(root, env) { return { update(pub, priv), destroy() }; } }
});
```

## rules: runs on the server, and must be deterministic

No `Date`, no `Math.random`, no timers. Time is the number `t` (seconds on the room's game clock, which stops during a
pause). Randomness comes from `CASTLE.rng(seed)`; keep its state inside the mission state (`rng.state()` /
`rng.setState()`), because the state is saved as JSON and restored between calls.

| Function | Meaning |
| --- | --- |
| `init(o)` | `o = { seats: [{ id, name }], seed, difficulty: 0\|1\|2, assist: { [seatId]: { slow: true } }, t0, seconds, max, practice }`. Returns the mission state `st`: plain JSON only. `t0` is when play starts, `seconds` how long it lasts, `max` the most money it can add to the fund, `practice` true for the unscored practice round. |
| `next(st)` | The game time of the next thing that happens by itself (a beam turning, the clock running out), or `null`. |
| `tick(st, t)` | Apply everything scheduled up to and including `t`. Called whenever the clock reaches `next(st)`, and before every `input`. |
| `input(st, seatId, action, t)` | One player's action. Returns `{ ok: true }` or `{ ok: false, why: 'short reason' }`. Illegal, late, malformed or out-of-turn actions must be refused without changing the state and without throwing. A seat may only ever move its own piece or use its own job. |
| `done(st, t)` | True when the mission is over (time up, or everything delivered). |
| `pub(st, t)` | What the television and every phone may see. Keep it small (under 3 KB): it is sent on every change. |
| `priv(st, seatId, t)` | What only that player's phone may see: their job, their private clues, the state of their own controls. |
| `result(st)` | `{ fund, max, success, score, contributions: [{ id, value, note }], summary, facts: [], shield: seatId \| null }`. `fund` is money earned (0..max), `score` and each `value` are 0..1, `facts` are short public statements of what happened, built only from recorded play. |

Things the rules must hold to:

- Every active player has something to do at every moment: a piece to move, a mechanism to work, or information only
  they hold. Jobs must work for any number of players from `players.min` to `players.max` without adding anyone.
- Lead jobs rotate, so one person cannot play the whole game.
- A mistake costs only what the briefing said it costs (time, or what you are carrying). Nobody is ever put out of
  the season by a mission.
- Both roles earn for the same fund. A mission never gives a Traitor a secret sabotage task and never reads roles.
- Controls are single taps on large buttons. Nothing needs tilting, shaking, a microphone, hearing, fast repeated
  tapping or fine aim. `assist[seatId].slow` gives that player more generous timing.

## tv and phone: run in the browser

`env` for both: `{ cast(seatId) -> { id, short, name }, token(seatId, cls) -> html for that player's figure, now() -> game time in seconds (already stops during a pause), paused() -> bool, reducedMotion }`.
The phone's `env` also has `me` (this player's seat id) and `send(action) -> Promise<{ ok, why }>`.

`update` is called whenever new state arrives; anything that moves by itself between updates (a sweeping beam, a
countdown) is drawn from `env.now()` and the numbers in `pub`, so it stays smooth and stops when the game is paused.

The television is drawn inside a 16:9 stage where `1rem` is one hundredth of the stage width. The phone is drawn
inside the lower two thirds of a portrait phone, with every control at least 48 CSS pixels and reachable by a thumb.
