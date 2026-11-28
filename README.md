# The Castle

An original social-deduction game played on a shared screen with a phone for every player. Development build.

## Play

1. Open the site on the television or laptop everyone can see and choose **This is the shared screen**.
2. Each player points their phone's camera at the code on the screen, opens the link, picks a name and a face, and takes a seat.
3. Choose the number of contestants and the length, then **Begin the season**. AI guests fill the empty chairs.

No account or setup is needed. Phones reach the shared screen through free public message relays, and every message is encrypted on the device with a key that lives only in the join code. A Supabase project can be used instead ("Use my own Supabase" in the lobby).

Controls on the shared screen: **Skip** (or the N key) moves past the current wait, **Pause** (or the space bar) stops every clock.

## Layout

| Path | What lives there |
| --- | --- |
| `public/` | The game. Vercel serves this folder as the site. |
| `public/js/core/` | The rules engine and the season director. Deterministic and seeded. |
| `public/js/ai/` | The AI contestants: relationships, memory, suspicion, votes, night decisions. |
| `public/js/missions/` | The mini-games. One file each, built on `kit.js`; the contract is in `API.md`. |
| `public/js/client/` | The shared screen (`host.js`), the phone (`phone.js`), the wire between them (`net.js`), sound and portraits. |
| `test/` | Simulated seasons (`sim.js`), a full season through the real pages (`party.test.js`), and one test per mission. |

## Tests

```
npm run test:rules     # 300 simulated seasons with 0 to 12 human seats; checks every rule invariant
npm run serve          # in one terminal
npm i --no-save playwright aedes ws
npm run test:party     # in another: one screen and four isolated phones play a whole season through a local relay
```

## Status of this build

- The shared screen runs the game engine in its own browser and sends each phone its private view. A server-run engine replaces this later without changing the screens.
- Art is procedural and sound is synthesised. Both are stand-ins.
- The public relays are a stopgap for development. They are free test services with no guarantee of uptime.
- No secrets belong in this repository. The Supabase anon key is a public value by design; never commit a service_role key.
- This project is independent of any other system. It stores nothing beyond a display name and the season in progress, in the browser of the shared screen.
