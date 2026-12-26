# Malpaco 0.7.1

The Android application, with durable saves, and the 0.7.0 game on web and Windows.

- **Android app**: a signed, release-optimized **arm64 APK** is published on GitHub Releases
  (`Malpaco 0.7.1`), with install notes and SHA-256 sums. The application ID is
  `io.github.diegoami.malpaco`; Android 7.0 (API 24) or newer is required. It is distributed
  outside Google Play: open the APK on the device and allow the one install prompt. A later
  update signed with the same key installs over it.
- **Durable Android saves**: game records, per-seed metadata, the scoreboard, presentation
  settings and next-game settings are kept in an app-private atomic snapshot on the device.
  Data an earlier install holds in WebView storage is imported, and the snapshot is checked and
  restored before play starts, including after WebView site data is cleared and after an update
  installed over the same app. A failed or malformed save keeps the last good record and shows a
  visible warning while the current match remains playable. Clearing app data or uninstalling
  removes the device’s saved records. Browser, Windows and Android saves remain separate; there
  is no account or cross-device synchronization.
- **The 0.7.0 game on web and Windows** is unchanged: Standard and Hard computers (Hard is a
  table of three specialist computers; decisions only), the **Failed attack** setting with the
  original attacker-loses-country rule, and the launcher suggestion line. It also includes the
  card-plan fix (#533) so a computer’s planned card attack never assumes a two-army attack under
  the forfeit rule.
- **Compatibility**: existing saves, replays, fixtures and scoreboards load unchanged, including
  “Normal” as Standard. Rules identities and determinism are unchanged. The Windows builds remain
  unsigned (SmartScreen may ask for “More info” → “Run anyway”) and need WebView2.

Testing limits: the arm64 APK is not executed by CI; CI signs it, checks its identity and size,
runs a release-build start check on an x86-64 emulator, runs the snapshot instrumentation tests,
and runs the clear-WebView/restart/update continuity smoke on a debug-signed emulator build.
Physical-device behavior is tested by the owner before publication and recorded on the milestone
issue; emulator results are not a physical-device claim.
