# Malpaco 0.7.2

Usability fixes on the 0.7.1 Android application (durable saves) and the 0.7.0 game.

- **New game asks once**: starting a new game now shows one simple “Start a new game?” /
  “Are you sure? Your current game will end and be replaced.” confirmation with New game and
  Cancel. There is no separate “Give up”/“Keep playing” box or “You gave up” standings result;
  confirming records the give-up once (scoreboard), clears the kept match and proceeds directly
  to the launcher or the fresh game as appropriate. Cancel/Escape keeps the current match.
- **No-set cards phase never loops**: a turn with no playable card set passes automatically to
  placement and never shows a “Choose or skip cards” box or Skip. This fixes the fresh-game
  prompt with a disabled Skip during the start countdown. When a real set exists, the sets
  choice and Skip remain; Skip records one `skipCards` and placement accepts taps immediately.
- **More map in phone portrait**: the turn tracker is a slim strip under the command row. On
  phones 390 px wide or more, the guidance and four seat totals share one 52 px row (square
  Blue, diamond Orange, hexagon Green, circle Purple, with country counts); colour names and
  card counts stay in each seat’s accessible label and tooltip. Narrower screens use two tight
  rows. A widget options button (☰) opens the existing smaller/larger/hide controls; while
  paused on wider phones Resume takes the seat-total slot (they return on resume, and narrower
  screens keep them below). The map receives the reclaimed height.
- **More map in short landscape**: the tracker becomes a slim left panel of shape/count rows,
  controls and edges tighten to 44 px targets, and the map camera fits the larger area. Desktop
  and tablet layouts are unchanged.
- **Android application**: signed, release-optimized **arm64 APK** on GitHub Releases
  (`Malpaco 0.7.2`), application ID `io.github.diegoami.malpaco`, Android 7.0 (API 24) or newer.
  Durable saves keep game records, per-seed metadata, scoreboard, presentation settings and
  next-game settings in an app-private atomic snapshot; earlier WebView data is imported,
  cleared WebView storage is restored before play, same-key updates keep saves, and a failed or
  malformed write keeps the last good record with a visible warning. Clearing app data or
  uninstalling removes device records. Browser, Windows and Android saves stay separate.
- **Compatibility**: save formats, replay identities, rules, AI, determinism and existing
  fixtures are unchanged from 0.7.1/0.7.0. The Windows builds remain unsigned (SmartScreen may
  ask for “More info” → “Run anyway”) and need WebView2.

Testing limits: the arm64 APK is not executed by CI; CI signs it, checks its identity and size,
runs a release-build start check on an x86-64 emulator, runs the snapshot instrumentation tests,
and runs the clear-WebView/restart/update continuity smoke on a debug-signed emulator build.
Physical-device behavior is tested by the owner before publication and recorded on the milestone
issue; emulator results are not a physical-device claim.
