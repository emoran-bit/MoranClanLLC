# House of Traitors

An original social-deduction game for one shared screen and a phone for each player. The people who join are the
contestants. The season runs on a server; each device is sent only its own view.

`docs/STATUS.md` says plainly what is built, what is a stand-in and what is not started.

## How it is put together

- `public/` is the site. `screen` is the shared screen, `play` is a phone, `setup` is a live checklist of what the
  server needs.
- `api/game.js` is the one server function. The work is in `server/`: `game.js` (who may do what), `conductor.js`
  (runs the season from the recorded moves and produces the public state, the television's cues and one private view
  per player).
- `supabase/migrations/` creates the database: private tables that no device can read, functions only the server may
  call, one function that returns the caller's own view, and a members-only "something changed" signal.
- The rules (`public/js/core`), the optional computer-played contestants (`public/js/ai`) and shared missions
  (`public/js/shared`) are plain JavaScript that the server loads.

## What the server needs

Three values, set in Vercel under Settings → Environment Variables (never in a file or a chat):
`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`. In Supabase, "Allow anonymous sign-ins" must be on.
Open `/setup` on the deployed site to see what is in place.

## Working on it

```
npx supabase start                      # the real database, sign-in and realtime services, locally
npx supabase status -o json > status.json
HOUSE_STATUS=status.json HOUSE_TEST_SPEED=1 node server/dev.js 8140
```

Tests: `npm run test:rules`, `test:conductor`, `test:mission`, `test:figure` need nothing running.
`test:server` and `test:day` need the local stack and the local server, and `HOUSE_STATUS` set as above.
