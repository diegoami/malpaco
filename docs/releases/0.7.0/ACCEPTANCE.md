# 0.7.0 acceptance protocol

Scope: [docs/plans/release-0.7.md](../../plans/release-0.7.md), T184–T188 and T190–T196 (#500–#504, #506–#507, #529), owner decisions on #499 and #504. The Android application (T197–T198) moved to 0.7.1 (owner, 2026-12-25). These are gates, not a review verdict or publication authorization.

## Source

- Work and review stay on `release/0.7.0` until publication approval, because pushing `main` deploys Pages. Review the exact CI-tested candidate commit named on the milestone issue.
- Package, lockfile, badge, Help and manual all read 0.7.0. The Windows configuration reads the version from `package.json`.
- Existing saves, fixtures and goldens load unchanged, including "Normal" as Standard; no released version wrote another level, and `Easy` is rejected on load. Standard's decisions under today's rules are unchanged (the standard decision corpus and recorded games).
- Build, root types, every unit test, source Help and full extracted-playable CI pass on the candidate. No assertion, timeout or golden is weakened.

## Behaviour gates

- **Standard-unchanged proofs**: `tests/core/standard-corpus.test.ts` and `tests/core/standard-games.test.ts` prove Standard still returns the recorded decisions under today's rules; `tests/core/computer-levels.test.ts` proves the forfeit guard only adds the safe-action rule under the forfeit setting.
- **Time bound**: a level's mean thinking time per decision stays within ten times Standard's on the same machine (owner decision #499, interpretation).
- **Feasibility and survey**: T196's 12,800-game survey on held-out seeds at 46 and 72 regions, both tie rules and with the forfeit rule off and on, reports zero forfeits and cutoffs within 5 points of the same matchup without the rule; the survey outputs are linked in the PR and Drive.
- **Forfeit rule**: the setting is available beside Combat rules; every seat and either tie rule can use it; the rules identity, odds line, notice, banner, Help and scoreboard groups describe the running game.
- **Suggestion line**: due after games 1, 4, 7, … until the player first changes a next-game setting; never before the first game; never a modal; dismissal persists until the launcher is next shown.
- **Owner playtests**: the owner plays at least three games with Hard and judges it a contest. For Hard the owner's playtests replace the arena margins (owner, #504, 2026-12-20); the earlier 60%/35% arena margins are not a gate for Hard.

## Owner gate and publication

The milestone issue lists every 0.7 PR, marking those merged without a per-PR review. The owner launches the independent review (`docs/milestone-review.md`) and judges the playtests and screenshots. No tag or release happens without explicit owner publication authorization; earlier releases' approvals do not carry over.
