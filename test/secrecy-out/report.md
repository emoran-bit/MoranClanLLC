# Secrecy audit

Run on 2026-11-28T19:11:09.569Z. Season seed 3, players’ roles TFFF, four phones in isolated browser contexts, shared screen at eight times speed.

Steps compared side by side (Traitor and Faithful): role, role-open, mission, rt, ballot, night1, night2, night2-open, night3, night4, night4-sealed, nightend.

| Check | Result | Times checked |
| --- | --- | --- |
| A. The phone looks the same for a Traitor and a Faithful at every confidential step | PASS | 12 |
| A2. Letting go of the bar hides the sealed letter at once | PASS | 1 |
| B. Every phone enters each stage of the Midnight ritual at the same moment | PASS | 1 |
| C. A phone buzzes only when every phone in that step buzzes | PASS | 1 |
| D. During the Midnight Hour the television names nobody and shows no progress | PASS | 38 |
| E. The public message carries no role, letter, shield, night progress or unannounced murder | PASS | 384 |
| F. A private message holds only what its own seat may know | PASS | 384 |
| G. One player cannot read another player’s private message off the wire | FAIL (known limitation of the relay build) | 1 |
| H. The privacy curtain covers the whole screen at a tap and when the page loses focus | PASS | 1 |
| I. The sealed letter can be read by tapping instead of holding | PASS | 1 |

## Details

**G. One player cannot read another player’s private message off the wire**
- with only the join link, 180 private messages could be decrypted, 173 of them carrying a role: every phone holds the same room key

## Measurements
- role: brightness Traitor 0.116, Faithful 0.116; text on screen 191 and 191 characters
- role-open: brightness Traitor 0.287, Faithful 0.286; text on screen 291 and 325 characters
- mission: brightness Traitor 0.301, Faithful 0.301; text on screen 380 and 380 characters
- rt: brightness Traitor 0.259, Faithful 0.259; text on screen 341 and 342 characters
- ballot: brightness Traitor 0.211, Faithful 0.212; text on screen 302 and 301 characters
- night1: brightness Traitor 0.222, Faithful 0.222; text on screen 365 and 359 characters
- night2: brightness Traitor 0.124, Faithful 0.124; text on screen 156 and 156 characters
- night2-open: brightness Traitor 0.294, Faithful 0.296; text on screen 408 and 349 characters
- night3: brightness Traitor 0.297, Faithful 0.306; text on screen 518 and 243 characters
- night4: brightness Traitor 0.190, Faithful 0.190; text on screen 252 and 238 characters
- night4-sealed: brightness Traitor 0.114, Faithful 0.114; text on screen 256 and 256 characters
- nightend: brightness Traitor 0.138, Faithful 0.138; text on screen 117 and 134 characters
- ritual steps observed on two or more phones: 5; widest gap between phones 34 ms

Page errors during the run: 0.
