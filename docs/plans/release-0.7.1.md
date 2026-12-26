# 0.7.1 scope and contracts

Milestone 0.7.1; Android delivered from 0.7.0 (owner, 2026-12-25). Queue: T197 → T198 → T199.
The 0.7.0 game (Standard/Hard computers, the Failed attack setting and the suggestion line)
stays as published, with the #533 card-plan fix that merged just after the tag.

- **T197**: signed arm64 Android APK, built and signed by the tag-triggered pre-release workflow,
  plus Windows, web archive, sums and install notes; a dry run proves the same pipeline without
  publishing. The owner holds the signing key and is the only one who pushes the rc tag.
- **T198**: durable Android saves in one app-private atomic snapshot for game records, per-seed
  metadata, scoreboard, presentation settings and next-game settings. Existing WebView data from
  an earlier install is imported; cleared WebView storage is restored before start; a failed or
  malformed write keeps the last good record and shows a visible warning. Replay bytes stay opaque.
- **T199**: version 0.7.1, release notes, acceptance protocol, guide/Help/README updates and the
  milestone candidate issue. No tag or release.

Distribution is GitHub Releases (pre-release candidates first); Google Play, iOS, cross-device
synchronization, cloud files, Windows code signing and the 0.8 itch.io/marketing work (#538) are
out of scope. Android emulator evidence is not physical-device acceptance: the owner tests a
physical phone before 0.7.1 ships. Existing 0.7.0 source, artifacts and saves stay unchanged;
only the version and Android delivery are new. Publication requires the milestone review and
explicit owner approval.
