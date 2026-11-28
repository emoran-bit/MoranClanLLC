# House of Traitors (Moran Clan)

An original social-deduction game for one evening: a shared screen everyone can see, and a phone in every hand. Development build.

## Play

1. Open the site on the television or laptop everyone can see and choose **Open the shared screen**.
2. Each player points their phone's camera at the invitation on the screen, writes a name, picks a portrait and takes a seat.
3. Choose how many sit at the table and how long the evening is, then **Begin the season**. House guests played by the game fill the empty chairs.

No account or set-up is needed. Phones reach the shared screen through free public message relays, and every message is encrypted on the device with a key that lives only in the join code.

Controls on the shared screen (bottom right, or the keyboard): skip the current wait (N), pause every clock (space), host voice, sound.

## What a player's phone does

- A sealed letter tells each player what they are. It is read by holding a bar and hidden the moment the finger lifts; there is a tap alternative.
- Every player can write to anyone, at any hour. House guests write back. A private room (the Sealed Room) is the Traitors' council for a Traitor and a confessional for everyone else, and looks the same for both.
- At midnight every living player does the same four things for the same length of time: marks names, opens a letter, writes a reply, and sets a seal on one yes-or-no question. Nothing decided at night is shown until breakfast.
- The eye at the top hides the screen at once. It also falls by itself when the page loses focus.

## Layout

| Path | What lives there |
| --- | --- |
| `public/` | The game. Vercel serves this folder as the site. |
| `public/js/core/` | The rules engine (`engine.js`) and the season director (`season.js`). Deterministic and seeded. |
| `public/js/ai/` | The house guests: relationships, memory, suspicion, votes, letters, the council. |
| `public/js/content/` | The cast, and every line the host and the guests can say. |
| `public/js/missions/` | The mini-games. One file each, built on `kit.js`; the contract is in `API.md`. |
| `public/js/client/` | The shared screen (`host.js`), the phone (`phone.js`), the wire between them (`net.js`), the living backdrop, portraits and sound. |
| `public/art/` | Interim plates and material textures cut from the family's concept images by `tools/art.py`. See `manifest.json`. |
| `test/` | Simulated seasons (`sim.js`), a whole season through the real pages (`party.test.js`), the secrecy audit (`secrecy.test.js`), a picture tour (`look.js`), and one test per mini-game. |

## Tests

```
npm run test:rules      # 300 simulated seasons with 0 to 12 human seats; rule invariants and who-may-see-what after every step
npm run test:leaks      # the same checks with a secrecy rule broken on purpose; passes only if the checks notice
npm run serve           # in one terminal
npm i --no-save playwright aedes ws
npm run test:party      # one screen and four isolated phones play a whole season through a local relay
npm run test:secrecy    # a Traitor's phone and a Faithful's phone compared at every confidential step
```

## Status of this build, plainly

- **The computer behind the shared screen is the game master.** It runs the season in its browser and holds every role. Anyone with developer tools on that computer could read them. A server-run season on Supabase replaces this; it has not been built.
- **Every phone holds the same room key.** Private messages are addressed to one phone, but a player who inspected their own phone's traffic could decrypt messages meant for another. `npm run test:secrecy` reports this as a known failure. Physical secrecy (what someone sitting beside you can notice) is what this build protects.
- Art is interim: plates and textures cut from four concept images, at low resolution. Portraits are illustrated miniatures, not photographs. Sound is synthesised and the host's voice is the browser's own. All of it is stand-in.
- The house guests speak from written templates. No language model is connected.
- The public relays are free test services with no guarantee of uptime.
- No secrets belong in this repository. Never commit a service-role key.
- This project is independent of any other system. It stores a display name and the season in progress, in the browser of the shared screen.
