# 0.7.0 scope and contracts

Milestone 0.7.0; parent #510; owner decisions in [#499](https://github.com/diegoami/malpaco/issues/499)
(2026-12-18). Three things: computers stronger than today's, the original's forfeit rule as a
setting, and a prompt to try other settings.

- **Levels.** Standard is today's computer, decision for decision, and the default. Hard and
  Harder are new. Nothing is called Easy. A level changes decisions only: no extra armies, cards
  or dice (computer.md A1–A3).
- **What "stronger" means.** Measured in the arena (`tools/arena/`) on held-out seeds, against
  the level below: at least 60% of one-on-one games and at least 35% of four-seat games against
  three of that level, each with the 95% lower bound above an even chance (computer.md A9). Then
  the owner plays it and judges it a contest. A level that misses a margin is reported, not shipped.
  *Amended 2026-12-20 (owner, #504): no candidate met the margins (T194, T195), so Hard ships as a
  table of three different computers, not as a stronger one; the margins do not apply to it and the
  owner's own games judge it.*

How the pieces fit:

- **Standard is frozen first.** T184 records a decision corpus and two recorded games. Every
  later task proves Standard still returns the same decisions under today's rules.
- **Hard is built as arena-only candidates**, each with a bounded contract: leader check and
  threat response (T185); every attack planned, and card timing (T186); whole-turn lookahead
  (T187). T188 adopts Hard (amended 2026-12-20: one each of hard-c1, hard-c2x and hard-c3 as the adversaries, a different table, not a stronger player; the owner's games are the gate). T189 builds Harder above it
  the same way; it ships only if it separates from Hard.
- **The forfeit rule** (C-CMB-09) becomes a setting beside Combat rules. On, an attacker worn
  down to one army loses that country to the defender, the turn ends and no card is earned.
  Every seat, either tie rule, each combination its own rules identity (T190). Computers learn
  not to walk into it (T191).
- **The settings prompt** is one dismissible line on the launcher, due after games 1, 4, 7…,
  until the player first changes a next-game setting (T192).

*Added 2026-12-23 (owner):* 0.7.0 also ships an Android application. The owner signs it; T197 builds the signed APK and a
pre-release on a tag, T198 keeps saves; T193 publishes after a physical-device test.

Queue: T184 → T185 → T186 → T187 → T188 → T189; then T190 → T191 → T196 (owner, 2026-12-23, #529); T192; T197 → T198; T193 after all.
Next-game settings move to version 7 once, in the first of T188 or T190 to merge, carrying both
new fields; the other task only adds its control. If the computer work overruns, T190–T192 move
to the next release.

Out of scope: an Easy level or any handicap; a level per opponent; rule changes other than the
opt-in forfeit; scoreboard filters; new dependencies; Windows packaging changes; the held
issues (#90, #409, #410, #432, #315).

Boundaries: Standard's decisions under today's rules do not change; existing saves, fixtures and
goldens load unchanged, including the "Normal" they contain. No released version wrote another
level from its screens: `Easy` is rejected on load, and a hand-made `Hard` in an old save reads as
the new Hard. `src/core` stays pure (rule 14) and reads public information only: no hidden cards,
draw order or RNG. New constants are cited or `[designed]` (rule 13). Generated evidence goes to
`artifacts/`, then Drive (rule 6). Task branches start from `release/0.7.0` and their PRs target
it, not `origin/main` (process.md §3), as in 0.6.0. Work stays there until publication approval.
Published 0.6.0 source and bytes stay as they are. T48, T49 and T50 (#93, #94, #95) are
superseded by T184–T189.
