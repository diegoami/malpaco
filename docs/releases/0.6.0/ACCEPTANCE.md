# 0.6.0 acceptance protocol

Scope: [docs/plans/release-0.6.md](../../plans/release-0.6.md), T176–T183 (#481–#488), owner decisions on #480. These are gates, not a review verdict or publication authorization.

## Source

- Work and review stay on `release/0.6.0` until publication approval, because pushing `main` deploys Pages. Review the exact CI-tested candidate commit named on the milestone issue.
- Package, lockfile, badge, Help and manual all read 0.6.0. The Windows configuration reads the version from `package.json`.
- Archipelago identities are unchanged: pinned seeds still resolve to Archipelago under Seed picks, existing fixtures and goldens pass unchanged, and saves without a `mapType` load as Archipelago.
- Build, root types, every unit test, source Help and full extracted-playable CI pass on the candidate. No assertion, timeout or golden is weakened. A CI failure caused only by timeouts is re-run, and both runs are recorded.

## Behaviour

- Continents and Pangea generate at 46, 72 and 96 regions with valid landmasses, connected boards (ocean routes between continents) and macroregion bonuses from `macroregionBonus` ([designed]).
- The launcher's Map type row, next-game settings (version 6) and save/resume keep the chosen type.
- Heavy country borders, dashed ocean routes and the country/continent/bonus line are owner-judged from desktop and phone screenshots.
- T182's arena report: cutoff rates on the new maps within 5 points of Archipelago at the same size.

## Owner gate and publication

The milestone issue lists every 0.6 PR, all merged without a per-PR review (owner, #480: review only at the milestone). The owner launches the independent review (`docs/milestone-review.md`) and judges the screenshots. No tag, release or deployment happens without explicit owner publication approval; earlier releases' approvals do not carry over.
