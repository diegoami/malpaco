# Malpaco

Malpaco is a turn-based strategy game where you conquer islands on generated maps against up to three computer opponents.

**[Play in browser](https://diegoami.github.io/malpaco/)** · [Illustrated player manual](https://diegoami.github.io/malpaco/manual/) · [Downloads](https://github.com/diegoami/malpaco/releases/latest)

![Malpaco's island map showing territory ownership, army counts and turn order](docs/manual-images/map.png)

## Play

Choose **Start game** to play a new map or **Resume saved game** to continue.
The illustrated manual covers every phase, cards, events, controls and settings.
You can also open it from Help while playing.

The [Netlify mirror](https://malpaco.netlify.app) has its own browser saves, scores
and preferences. Use the same host when you return to a game.

The release page has an offline web archive (Node 22+), [Windows x64 installer
and portable downloads](docs/windows.md), and the signed Android arm64 APK
([Android notes](docs/android.md)). The Windows builds are unsigned, require
Microsoft Edge WebView2 Runtime and keep saves in per-user app data. Android keeps
saves in private device storage; browser, Windows and Android saves are separate.

The launcher adapts to portrait/landscape windows and offers Start or Resume.
Button labels support Text, Icons, or Text 2 turns, then Icons (default), counting
your personal turns; on phones and tablets Attack, Move and End turn are always icons.
Choose Slow/Normal/Fast/Very fast computer turns; both display
preferences apply immediately and persist on this browser. Widget −/+ and Hide/Show
controls preserve map zoom and keep Resume reachable. Ambiguous taps select the
region with the most area under the contact and zoom in slightly. Choose 1–3 computer
opponents and their strength (Standard or Hard), Failed attack, starting-army range, events and map
size for the next game; retained
games keep their original rules and replay identity.

Place armies, then use ATTACK beside a selected country. Capture and friendly-move
panels have Min/Max, +/− and manual entry; only Confirm moves troops. The colour
tracker shows turn order and phase guidance while executed computer actions play
at a readable pace. Cards use army amounts/effects; draw notices close after three
unpaused seconds, while input choices still require an explicit decision.

New game starts the next game at once, without asking; Settings holds the scoreboard, and ? opens Help. A turn with no playable card set passes automatically without asking or showing Skip. On phones and tablets the map takes the screen, between two slim bars in portrait or two side rails in landscape.

## 0.7.3

The patch addresses the 0.7.2 exploratory UI findings on phones, tablets and desktop.
Notices and transfer cards leave the game controls clear, Settings shows the full selection
and puts Scoreboard first, and the card choice and result actions keep their captions in Icons mode.
See [T212](docs/tasks/T212.md).

## 0.7.2 candidate

0.7.2 was built on the 0.7.1 Android foundation
(signed arm64 APK with durable private device saves) and the 0.7.0 game rules.
It fixes the owner-reported usability issues: New game now starts the next game
at once, without asking and never paused; a cards phase with no playable set
passes automatically without showing a “Choose or skip cards” box or Skip in a loop; and on
phones and tablets the map takes the screen, between two slim bars in portrait or two side rails in
landscape. Rules, determinism,
saves and replay identities are unchanged. See the [release notes](docs/releases/0.7.2/RELEASE-NOTES.md),
the [scope](docs/plans/release-0.7.2.md) and the
[acceptance protocol](docs/releases/0.7.2/ACCEPTANCE.md). Preparation on `release/0.7.2`
does not tag or publish by itself; the 0.7.1-rc.1 pre-release remains an earlier candidate.

## Release 0.5.5

[0.5.5 release notes](docs/releases/0.5.5/RELEASE-NOTES.md),
[publication receipt](docs/releases/0.5.5/PUBLICATION.md) and
[provenance](docs/releases/0.5.5/PROVENANCE.md) describe that published release.

**0.5.5** was published from reviewed source `009e827`, after independent
MiniMax-M3 thinking AGREE and explicit owner approval. It adds Windows x64
installer and portable downloads, repository/Releases links in Help and the
manual, and a fully reachable Help close control in fullscreen.
[Milestone #465](https://github.com/diegoami/malpaco/issues/465) retains the
review, byte verification and publication receipts; [Windows instructions](docs/windows.md)
explain WebView2, unsigned delivery and per-user saves.

[Release contracts](docs/plans/release-0.5.5.md) and the
[acceptance protocol](docs/releases/0.5.5/ACCEPTANCE.md) define its boundaries.
Previous [0.5.4 publication records](docs/releases/0.5.4/PUBLICATION.md) and all
older tags/assets remain preserved.

## Development

Malpaco is an original game inspired by Soleau Software's *Isle Wars Pro*.
It uses TypeScript, a pure rules core, an SVG map and a DOM and CSS UI. The
design draws on [isle-wars-archaeology](https://github.com/diegoami/isle-wars-archaeology).

[CLAUDE.md](CLAUDE.md) and [docs/process.md](docs/process.md) describe the
workflow. Find task contracts in [docs/tasks/](docs/tasks/README.md) and
task status in GitHub issue labels. The
[maintenance guide](docs/manual-maintenance.md) covers the manual and inline Help.

Run `npm ci` and `npm run dev`. `?seed=1994` fixes geography, deal
and dice and keeps its own game. `?setup` opens the development setup and file controls;
`?view=reference-game` opens the fixed Nine Isles board. Legacy generated views are
available in the source development build and retired in the published archive.

## Development watching

`npm run dev` uses the committed Vite configuration to exclude this checkout’s
`.cache` directory, which can otherwise consume large numbers of filesystem
watches. The exclusion is anchored to this checkout,
so source, data, public assets and tests still update when the checkout itself
lives under another `.cache` directory. Vitest watch mode retains test reruns.

## Shareable build

Run `npm run package:playable` to rebuild and package the game as
`release/malpaco-playable.tar.gz`. The [play instructions](docs/play.md) explain
how to run the extracted build without the source checkout or npm dependencies.

## GitHub Pages

The Pages workflow builds the production game with `VITE_MALPACO_RELEASE=1` and
`--base=/malpaco/`, then publishes only `dist/`. In Settings → Pages, choose
**GitHub Actions**. Pushes to `main` deploy automatically; manual runs are supported.
Help opens the illustrated guide inside the hosting path, and the guide’s Play
link returns to the same game.
