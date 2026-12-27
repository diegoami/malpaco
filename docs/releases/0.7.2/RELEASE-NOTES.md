# Malpaco 0.7.2

Usability fixes on the 0.7.1 Android application (durable saves) and the 0.7.0 game.

- **New game asks once**: starting a new game now shows one simple “Start a new game?” /
  “Are you sure? Your current game will end and be replaced.” confirmation with New game and
  Cancel. There is no separate “Give up”/“Keep playing” box or “You gave up” standings result;
  confirming records the give-up once (scoreboard) and starts the next game at
  once with your next-game settings: no launcher, no Start step and no Resume. Cancel/Escape
  keeps the current match. The start screen shows Resume saved game and New game together.
- **No Resume in a new game**: on Android, an earlier interruption (a locked screen, another app)
  made every new game open paused. A new game now always plays, and one tap on Resume saved
  game plays on, with no second Resume. Resume still appears when you return to a running game.
- **No-set cards phase never loops**: a turn with no playable card set passes automatically to
  placement and never shows a “Choose or skip cards” box or Skip. This fixes the fresh-game
  prompt with a disabled Skip during the start countdown. When a real set exists, the sets
  choice and Skip remain; Skip records one `skipCards` and placement accepts taps immediately.
- **The start screen is just the way to play**: Settings is a button there, and nobody has to pass
  through it. The countdown is larger, over a dimmed screen, and appears as soon as a new game is
  asked for.
- **Archipelago is the default map type**: new games are island maps unless you choose otherwise.
  A stored “Seed picks”, the old default, becomes Archipelago once; choose it again to keep it.
- **The map takes the phone and tablet screen**: in portrait, two slim bars hold everything else. The top one
  has New game, Settings, Help and one region count per seat (square Blue, diamond Orange,
  hexagon Green, circle Purple); the bottom one has the map buttons, Cards and one action place
  that shows the armies left to place, then End turn, or Resume while paused. In landscape the
  same controls sit down both sides. At 360×740 the map covers about 47% more area than
  before this change, and about 98% more at 740×360. On both, New game, Settings and
  Cards are icons in every label mode, and the turn widget's size and hide controls are gone.
  A tablet uses the same layout with larger controls and counts: the map covers about 63% more
  area at 800×1280 and 40% more at 1280×800. Computers with a mouse keep the panel with names.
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
