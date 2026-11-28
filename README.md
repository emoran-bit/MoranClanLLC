# The Castle

An original social-deduction game played on a shared screen with a phone for every player. In development.

## Layout

| Path | What lives there |
| --- | --- |
| `public/` | The game client. Vercel serves this folder as the site. |
| `api/` | Server functions (the authoritative game server). To come. |
| `supabase/` | Database schema and policies. To come. |
| `test/` | Simulated seasons and browser tests. |

## Rules for this repository

- No secrets in the repository. Keys live in Vercel environment variables and Supabase settings.
- This project is independent of any other system. It stores a display name, game settings and the state of a season, and nothing else.
