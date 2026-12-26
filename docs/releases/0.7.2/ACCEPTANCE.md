# 0.7.2 acceptance protocol

Scope: [docs/plans/release-0.7.2.md](../../plans/release-0.7.2.md), T201–T205 (#547–#551).
These are gates, not a review verdict or publication authorization. The 0.8 itch.io and
marketing plan is #538 and is outside this release.

## Source

- Work and review stay on `release/0.7.2` until publication approval, because pushing `main`
  deploys Pages. Review the exact CI-tested candidate commit named on the milestone issue.
- Package, lockfile, README, Help, manual and Windows configuration read 0.7.2; the Android
  version name is the package version and its version code is computed by
  `tools/android/release.mjs`.
- Existing saves, fixtures, goldens, rules, determinism and replay identities are unchanged
  from 0.7.1/0.7.0 apart from the four UI/flow fixes. No assertion, timeout or golden is
  weakened.
- Build, root types, every unit test, source Help and full extracted-playable CI pass on the
  candidate. The candidate's pre-release dry run passes build, sign, emulator and assemble with
  no tag or release created; the run id and artifacts are recorded.

## Behaviour gates

- **T201 New game confirmation**: one dialog titled “Start a new game?” with “Are you sure?”
  and New game / Cancel. Cancel/Escape preserves the exact match (and restores a saved game
  opened from the launcher). Confirm records one give-up, clears the saved record and continues
  directly with no “You gave up” result/standings. In-game it opens the launcher configure
  screen; from the saved-game launcher it starts the fresh game directly. Completed-game New
  game remains unchanged.
- **T202 cards phase**: in a fresh human-first game with no playable set, no Choose/Skip drawer,
  Skip button or choose/skip instruction appears during the countdown; after the countdown one
  `skipCards` is recorded automatically and placement works. With a real set, Skip is visible,
  records one `skipCards`, closes the card and placement works. No rules/RNG change.
- **T203 landscape**: at 844×390 and 667×375 the tracker is a ≤200 px left panel with 44 px
  controls, shape/count rows, accessible names, Resume, no overlaps and a visibly larger map
  (country extent ≥260/≥242 px tall). Widget resize/hide preserves zoom and match bytes;
  desktop/tablet layouts remain unchanged.
- **T204/T207 portrait**: at 390×844 and 400×667 an unpaused tracker is a single
  ≤54 px row with guidance, four shape/count entries and one 44 px options button that opens the
  three 44 px smaller/larger/hide controls; at 360×640 and 320×640 it is at most a 78 px
  two-row strip. At ≥390 px while paused the four totals step aside so Resume and options keep
  the same 52 px strip height (no map jump); at ≤389 px the totals stay below. Four shape/count
  entries keep one line, visually hidden names remain in aria-label/title, type stays ≥18/20 px,
  all targets are 44 px, no overlap occurs, and the map extent stays ≥540 px tall at 390×844
  (≥380/≥340 px on shorter phones). Refreshed curated phone capture shows it; Help/manual explain
  shape→colour mapping and the options button.

## Android gates (carried from 0.7.1)

- **Signed APK**: the dry run produces the arm64 APK; `apksigner verify` passes, the application
  ID is `io.github.diegoami.malpaco`, it is not debuggable, and its size is reported; the dry
  run also produces Windows setup/portable, the web archive, SHA-256 sums and install notes and
  creates no release. Missing secrets fail naming the secret; no signing runs on pull requests.
- **Durable saves**: unit tests prove hydration before start, import of existing WebView data,
  no overwrite by empty/malformed stores and visible write failure while keeping the match and
  last good record; instrumentation proves atomic replacement and recovery; emulator smoke
  proves clear-WebView/restart/same-key update continuity. Replay bytes are never parsed or
  rewritten.
- **Owner physical-device test**: the owner installs the signed arm64 build on a real Android
  phone, checks offline first launch/play, and installs a later same-key build over it with the
  match, scoreboard and settings kept. Record device model, Android/WebView versions and
  observations. Emulator evidence is not device acceptance.

## Owner gate and publication

The milestone issue lists every 0.7.2 PR (all merged without per-PR review at owner request),
the candidate SHA/tree, dry-run/CI evidence and checks. The owner launches the independent
milestone review (`docs/milestone-review.md`) and judges screenshots/device results. Only after
explicit owner publication authorization does the owner push a pre-release tag
(`v0.7.2-rc.1`) and, after the pre-release is checked, authorise the final release. Earlier
releases' approvals do not carry over; no tag or release happens before this.
