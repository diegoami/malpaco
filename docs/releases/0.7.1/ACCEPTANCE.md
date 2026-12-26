# 0.7.1 acceptance protocol

Scope: [docs/plans/release-0.7.1.md](../../plans/release-0.7.1.md), T197–T199 (#282, #286, #539).
These are gates, not a review verdict or publication authorization. The 0.8 itch.io and
marketing plan is #538 and is outside this release.

## Source

- Work and review stay on `release/0.7.1` until publication approval, because pushing `main`
  deploys Pages. Review the exact CI-tested candidate commit named on the milestone issue.
- Package, lockfile, Help, manual and the Windows configuration read 0.7.1; the Android version
  name is the package version and its version code is computed by `tools/android/release.mjs`.
- Existing saves, fixtures and goldens load unchanged, including "Normal" as Standard; the 0.7.0
  web/Windows rules, identities and game behaviour are unchanged apart from the #533 card-plan
  fix. No assertion, timeout or golden is weakened.
- Build, root types, every unit test, source Help and full extracted-playable CI pass on the
  candidate. The candidate's pre-release dry run passes build, sign, emulator and assemble with
  no tag or release created; the run id and artifacts are recorded.

## Android gates

- **T197 signed APK**: the dry run produces the arm64 APK; `apksigner verify` passes, the
  application ID is `io.github.diegoami.malpaco`, it is not debuggable, and its size is reported;
  the dry run also produces Windows setup/portable and the web archive with SHA-256 sums and
  creates no release. Missing secrets fail naming the secret; no signing runs on pull requests.
- **T198 durable saves**: unit tests prove hydration before start, import of existing WebView
  data, no overwrite by an empty or malformed store, and a visible failure that keeps the last
  good record and the match. Instrumentation tests prove atomic replacement, interrupted/failed
  writes and recovery. On an Android emulator in CI: install an older signed build, play, clear
  WebView storage, restart, then install a newer same-key build over it; match, scoreboard and
  settings continue exactly. Replay bytes are never parsed or rewritten.
- **Owner physical-device test**: the owner installs the signed arm64 build on a real Android
  phone, checks offline first launch and play, and installs a later same-key build over it with
  the match, scoreboard and settings kept. Record device model, Android/WebView versions and
  what was observed. Emulator evidence is not device acceptance.
- **No destructive surprises**: failed or malformed saves show a visible warning; clearing app
  data or uninstalling removes the private snapshot; browser, Windows and Android saves stay
  separate and unsynchronized.

## Owner gate and publication

The milestone issue lists every 0.7.1 PR, including those merged without a per-PR review, the
candidate SHA/tree, dry-run evidence and the physical-device result. The owner launches the
independent milestone review (`docs/milestone-review.md`) and judges the device test and any
screenshots. Only after explicit owner publication authorization does the owner push the
pre-release tag (`v0.7.1-rc.1`) and, after the pre-release is checked, authorise the final
release. Earlier releases' approvals do not carry over; no tag or release happens before this.
