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

- **T210 New game**: one tap, in-game, from a result and from the start screen, starts the next game
  with the kept next-game settings (T208): no question, launcher, “You gave up” result or Resume,
  also after an Android interruption. An unfinished game is recorded once as given up. Resume saved
  game plays at once, with no second Resume; a running game that is interrupted still waits for
  Resume.
- **T211 icons**: on a phone and a tablet, upright and sideways, Attack, Move and End turn show only
  their icon in every Button labels mode, and keep their spoken names. A computer window follows the setting.
- **T202 cards phase**: in a fresh human-first game with no playable set, no Choose/Skip drawer,
  Skip button or choose/skip instruction appears during the countdown; after the countdown one
  `skipCards` is recorded automatically and placement works. With a real set, Skip is visible,
  records one `skipCards`, closes the card and placement works. No rules/RNG change.
- **T208 phone layouts** (replacing T203/T204/T207's phone trackers): at 390×844, 390×664, 360×740
  and 320×640 all controls keep to a 48 px top bar and a 52 px bottom bar; at 844×390, 740×360,
  667×375 and 568×320 to a 52 px left and a 68 px right rail. Every control is a 44 px target, none
  overlaps another or the map, the four seat counts stay ≥18 px with names in their labels, and
  the action slot (armies to place, End turn, Resume) never moves the map. The map's share of the
  short side meets the floors in `tests/e2e/map-space.spec.ts`. T209: touch tablets from 601×962 to 1280×800
  use the same bars and rails with 60 px controls and 28 px counts. Computer layouts are unchanged.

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
