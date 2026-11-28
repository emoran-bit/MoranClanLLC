# What is built, and what is not

Statuses: **working and verified** (an automated test in this repository exercises it), **partial**, **design only**,
**placeholder**, **blocked**, **not started**. "Verified" never means played by people: nobody has yet played this
build on real phones and a real television.

## The game

| Area | Status | Evidence / what is missing |
| --- | --- | --- |
| Season runs on the server; devices are sent only their own view | working and verified | `test/server.test.js` (48 checks on the real database, sign-in and realtime services), `test/day.test.js` |
| Each device signs in by itself; no accounts | working and verified | same |
| Private tables, server-only functions, own-view function, members-only realtime signal | working and verified | same: direct table reads, server functions, strangers and unsigned devices are all refused |
| People only by default; exactly the people who joined; no seat filled | working and verified | lobby counts checked in both tests |
| People + computer mode with a chosen number, marked "Computer-played" | working and verified | lobby and cast |
| Table size decides the season (5 to 16); too small is refused with the real minimum | working and verified | `test/conductor.test.js` plays every size |
| Join is confirmed by the server before the phone says "Seated" | working and verified | `test/day.test.js` |
| Character studio: choose / create; full-body, seated, back and mission views | working and verified, **drawn stand-in art** | `test/figure.test.js`, `test/day.test.js` compares phone and television |
| Character from a photograph | **blocked**: no image service is approved or configured | the studio shows this route as not available; nothing is faked |
| Photographic premade contestants | **blocked** on the same service | |
| Shared-screen mission: The Lantern Garden (M07) | working and verified | `test/lantern.test.js`, `test/day.test.js` (a phone press moves that player's figure on the television) |
| Discussion windows with the moderator silent | working and verified | cues contain no speech between the opening line and the bell |
| Round Table led by the people; ballots private; result recorded by the server | working and verified | forged and off-paper ballots are refused |
| Synchronised secret night, four stages | working and verified | |
| True pause: every clock and every move stops on every device; ready check | working and verified | pause during a mission and during the night, reconnect while paused |
| Comfort breaks | partial | one scheduled break in seasons of five days or more; the 5/10/5 pattern is not built |
| Game-night format (several short seasons) | not started | |
| Activities for eliminated players | not started | |
| Arcade (play a mission by itself) | not started | missions can be played alone only in the test harness (`test/shared-harness.html`) |
| Twists (chalice, torches, funeral) | not started | |
| Language-model contestants | not started | needs an approved API key |
| Recorded moderator voice, music, ambience | placeholder | browser voice and synthesised sound |
| Photographic environments | placeholder | plates cut from the concept images |

## Mission coverage

Sixteen signature formats are the baseline. Names are descriptive labels, not programme titles.

| Entry | Format | Status |
| --- | --- | --- |
| M01 | Buried-alive rescue | not started |
| M02 | Barrel transport | not started |
| M03 | Cabin and tunnel escape | not started |
| M04 | Laser artifact heist | not started |
| M05 | Bell and pattern coordination | not started |
| M06 | Floating shield construction | not started |
| M07 | Spotlight challenge, as The Lantern Garden | working and verified; not yet played by people. 2 to 16 players; every player moves a figure and holds a lantern watch; winch duty rotates |
| M08 | Bird-call relay | not started |
| M09 | Catapult | not started |
| M10 | Woodland traps and gold route | not started |
| M11 | Stained-glass crossbow and shield | not started |
| M12 | Backwards-sound relay | not started |
| M13 | Statue transport | not started |
| M14 | Boat expedition and stations | not started |
| M15 | Group-opinion trail | not started |
| M16 | Loch treasure finale | not started: the finale currently plays The Lantern Garden again |

The eight single-player phone games from the first prototype are no longer part of a season. Their files remain in
`public/js/missions/` and are not loaded.
