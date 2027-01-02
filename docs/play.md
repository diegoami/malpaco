# Malpaco player manual

These instructions cover the current game. Its running version is shown at the **top right**, and the generated manual shows the same package version above its contents. Screenshots show real browser play, including retained games. Their maps, colours and army counts are examples; your game will differ. Read the combat rule and objective in your own game's Help, especially when resuming an older game.

## Your first game

Open [Malpaco](https://malpaco.netlify.app). On a fresh visit, press **Start game**. A large three-second countdown tells you that the game has started; New game is off until it ends. **Settings** on the start screen opens the choices below; you never need them to play, and changing one does not start a game. You play one seat against one to three computers; the seats are Blue (you), Orange, Green and Purple. Their map badges are a square, diamond, hexagon and circle respectively, so shape and colour both identify them.

If a game is already kept in this browser, press **Resume saved game**. Resume keeps its map, armies, cards, rules and pending choices; it skips the countdown. **New game** beside it starts a new match with your kept settings. During play, New game ends the current match and starts the next one at once; it never asks, and there is no launcher and no Resume. To play with other settings, choose them in Settings first.

![The start screen with Start game, Watch demo and Settings](manual-images/launcher.png)

*The start screen shows only how to play. Its open settings sit below the buttons in portrait windows and beside them in wide ones, and scroll where they do not fit.*

**Suggestion line.** While every next-game setting is still at its default, a line under Start game suggests one to try after your 1st, 4th, 7th, ... finished game (won, lost or given up, as the scoreboard counts them). It names Computer strength, Failed attack, Map type, Map size and Combat rules in turn, then starts over. Its **×** hides it until the launcher is next shown, including after a reload. Once any next-game setting differs from its default the line stays away; Button labels and Computer turn speed do not count. It is not shown before your first finished game, during play or on the result screen.

## Watch a demo

Select **Watch demo** on the start screen. The three Hard policies play against each other and Standard. The caption shows the map, the tie rule, the cost of a failed attack and the 40-round limit. The demo cycles through Archipelago, Continents and Pangea with each of the four combat rulesets.

Add `?demo` to the game URL to open directly in demo mode.

The next match starts automatically five seconds after the result. Use **Next match** to advance early, or **Exit demo** to return to the start screen. The demo leaves your saved game and scoreboard intact.

## Settings for your next game

| Setting | Choices and effect |
| --- | --- |
| Button labels | Text, Icons, or Text 2 turns, then Icons (default). Automatic mode keeps text for your first two personal turns and then uses icons; resuming restores the correct phase. Your choice applies immediately and is kept across new games, reloads and screen sizes. |
| Computer turn speed | Slow, Normal (default), Fast or Very fast. Changes presentation pacing immediately and is kept on this browser; it does not change computer decisions or difficulty. |
| Computer opponents | 1, 2 or 3; default 3. You control one seat in normal play. |
| Computer strength | **Standard** (default) or **Hard**, one choice for all computers. Hard is a table of three different computers, not one stronger player. In a normal game (you in the first seat) the first computer defends and strikes back at the biggest threat or the leader, the second plays every attack it can and times its cards, the third plans a whole turn before it moves. With one or two opponents the table uses the first one or two. A level changes decisions only, never armies, cards or dice. Applies to the next game; a kept game keeps its strength. |
| Starting armies | 1–2, 1–3 or 1–4 armies per country; default 1–3. All seats use the same range, with balanced aggregate budgets apart from unavoidable integer differences. |
| Disasters and production | Off, Rare, Normal or Often; default Normal. Off removes world events and production-centre stars. |
| Map type | Archipelago (default), Seed picks, Continents or Pangea (Atlantis). Archipelago is islands joined by sea lanes; Continents is several landmasses of countries joined by ocean routes; Pangea is one landmass, Atlantis. Seed picks lets the game's seed choose one of the three, each equally likely, so the same seed always gives the same type. Continents and Pangea always use place names: real continents, countries and historical regions, or Atlantis's invented realms. Their maps draw heavy borders between countries (realms), and ocean routes as long dashed lines that play like sea lanes; a region you point at or choose shows its country, continent and bonus, for example "Germany (Europe) · +4 when held whole". |
| Map size | 46, 72 or 96 regions for every map type; default 46. Larger Archipelago maps add islands and use numbered territory names. |
| Combat rules | Defender wins ties (default), or Legacy (reroll ties). Applies to a new match. |
| Failed attack | What an attack costs when it leaves your source on one army and the defender still stands. **Attacker keeps its country** (default): only the armies. **Attacker loses it (original)**: the defender takes that country with one army, your turn ends at once and you earn no card that turn. It holds for every seat, with either combat rule. Applies to a new match; a kept game keeps its rule. |

Settings during play pauses the game. The **Scoreboard** button is at the top of the card, above the settings. **Button labels and computer turn speed take effect immediately** and do not change match rules or actions. The other choices apply only to the next game. Return to the map to continue the current match, or choose New game to use the new setup. Help reports the running game's combat rule, failed-attack rule and computer strength even when a different choice is selected for the next game. The ordinary launcher picks a new seed; seed and choices determine the initial map and deal, and the same actions reproduce its dice sequence.

## Read the map and controls

Each country has an owner colour and an army count. Land borders and drawn sea links tell you which countries are adjacent; visual closeness across water does not create a route. A star marks a production centre while events are enabled. Country names and geography come from the seed; names have no rule effect.

The turn tracker lists seats, public counts and the current player. Wait until the highlight/arrow reaches your seat and the guidance says it is your turn. The tracker tells you whether to place armies, attack or move. On phones and tablets the map takes the screen. Portrait has New game, Settings, Help and one count per seat in a top bar (square Blue, diamond Orange, hexagon Green, circle Purple; a gold frame marks the current seat), and the map buttons and Cards in a bottom bar; landscape has the same controls down both sides. One place at the bottom right shows the armies left to place, then End turn, or Resume while the game is paused. Colour names and card counts remain in each seat's accessible label and tooltip. A computer shows the colour names and a row per seat. There, − and + make the widget smaller or larger without changing map zoom, and X hides it (Show turn widget brings it back); Resume remains available while it is hidden. Size and visibility reset for a new game. Computer placements, battles and transfers are shown before play passes on.

![Desktop map with the turn tracker and country army counts](manual-images/map.png)

*The arrow and guidance identify who can act. The map shows ownership, armies, borders and sea links. Stars appear in the event example below.*

| Control | Use |
| --- | --- |
| New game | End this match and start the next one at once with your next-game settings. It never asks; an unfinished match counts as given up on the scoreboard. |
| Settings | Change next-game choices or open the scoreboard; pauses play. |
| Help / ? | Read the current objective, combat rule, controls and these instructions; pauses play. |
| Cards | Open your hand when you hold cards; the badge is your card count. |
| Zoom In / Zoom Out (+ / −) | Change map zoom using the bottom-left icons. |
| Fit | Restore a view of the whole map. |
| Resume | Continue after an interruption, such as leaving the app. On a phone or tablet it takes the place of End turn. A new game never needs it, and neither does a game you just opened with **Resume saved game**. |
| End turn | Finish the turn without a friendly transfer; shown as a green tick in Icons mode. |

Help scrolls within the window. Its **× Close help** button stays at the top while you read, including in fullscreen. Click it or press Escape to close Help and return focus to **?**.

The new-armies counter sits at the top left immediately right of Cards. In icon mode an army symbol accompanies the count. Select a region to use its Move control; the redundant bottom-right Move button has been removed. The province-list button has also been removed; map regions remain reachable with Tab and Enter.

The bottom-left +/− zoom icons stay visible, including at Fit. Zoom Out is disabled at minimum zoom; Zoom In is disabled at maximum zoom. Pinch or use the mouse wheel to zoom; drag to pan. Use Fit if you lose your place. If a tap overlaps several countries, the game chooses the one with the most area under your finger and zooms in a little. No chooser popup interrupts play. Country selection and action controls also work with keyboard focus and Enter/Space; Shift activation selects without immediately fighting an armed attack. Form controls retain their ordinary keyboard behavior.

Choose **Text**, **Icons**, or **Text 2 turns, then Icons** under Button labels on the start screen or in Settings. The default shows text for your first two personal turns, then switches to icons. Text and Icons keep their chosen faces throughout play. On phones and tablets Attack (crossed weapons), Move (arrows) and End turn (green tick) are always icons, as are New game, Settings and Cards; the choice still applies to the other commands. Existing explicit choices are preserved. Labels and padding stay compact on smaller screens. In Icons mode, play starts/resumes, the green tick ends a turn, crossed weapons attack and arrows move. Map tools, including Zoom In and Zoom Out, amount controls and Close always keep their standard symbols; the amount card's check mark confirms amounts. Accessible names and tooltips keep action names. Country names, counts and form labels stay as text. Rotate or zoom for dense boards. In very short windows, the whole launcher card scrolls. Start/Resume come first; scroll back to the top to reach them. Keyboard focus brings each setting and its label into view together. Portrait and landscape layouts adapt to the window; wider landscape screens place Start beside two columns of settings. Taller launchers scroll only their settings region if needed.

![Phone map with a selected region and the Attack and Move icons beside it](manual-images/phone.png)

*The phone uses the same rules and actions. Crossed weapons attack, arrows move and the green tick ends your turn.*

When you choose Move, select an owned neighbour on the map; no empty window interrupts this step. While playing, use Cancel move (×) or Escape to abandon the selection or the amount draft. During a pause, use the card’s close button to reach Resume and keep the draft. The amount window shows **From → To**, with army counts and an arrow on the map. For an interior/frontier pair, the initial legal direction is toward the enemy border. Pairs with the same border status keep tap order. Use Swap to reverse a legal direction; a one-army province cannot supply armies. Check the direction and amount before Confirm. The redundant “Your turn to move” banner is removed.

Playable card-set alternatives show a row of three small card symbols, including any wild cards. Each row is one button; its tooltip gives the set effect. The same choices appear in Your cards. The **Skip** button keeps its label in every display mode. It keeps your cards for later.

## A turn, from cards to handoff

1. **Cards:** if a playable set is offered, choose one or Skip. Resolve any required discard or army-reduction target before placement.
2. **Place armies:** tap your own countries to add one army per tap from the displayed pool. The last placement starts combat automatically in the normal player game.
3. **Attack:** choose a source and an adjacent enemy, then use Attack for one exchange at a time. You may change sources or stop attacking.
4. **Capture:** after taking a country, choose its move-in amount and confirm before doing anything else.
5. **Move or finish:** optionally make one adjacent friendly transfer; confirming it ends the turn. Otherwise choose End turn.
6. **Reward and events:** capturing at least one country can earn a card at turn end. A world event may follow. Informational notices close after three seconds of unpaused play, then the next seat proceeds.

The phase announcement gives way when you select an attack source or have a card or troop decision to make.

New games receive **max(2, floor(countries owned ÷ 3))** armies plus bonuses for islands completely owned. Eight countries give two base armies; nine give three. Partial island control gives no island bonus; bonuses for several complete islands add together.

On Continents and Pangea maps the bonus belongs to each **country** (on Pangea, each realm of Atlantis): the regions inside one heavy border. A country completely owned pays **half its regions plus half its entrances, each rounded down, at least 2 and at most its number of regions**. Entrances are its regions that touch another country by a land border, sea lane or ocean route. Pointing at or choosing a region shows the bonus, for example "Germany (Europe) · +4 when held whole". Holding a whole continent pays nothing beyond its countries' bonuses. Older kept matches retain their original income rules.

Place the pool where you intend to defend or attack. A country must keep at least one army after a transfer. A large enemy stack does not make an attack illegal: two armies at the source are enough to attempt a normal-game attack. Conservative guidance comparisons are advice, not a strength gate.

## Attack one exchange at a time

Select your country, then an adjacent enemy. Selecting that enemy only stages the target. Press **Attack** beside your source to fight one exchange, and press again to continue. Alternatively, press Attack before choosing a target: this arms the source, and the next eligible enemy tap fights one exchange. Human attacks do not continue automatically.

The source needs at least two armies. Each side rolls one six-sided die; the lower roll loses one army. With **Defender wins ties**, equal rolls cost the attacker one army. With **Legacy**, equal rolls reroll until decisive. You may stop, change targets or end the turn. A source reduced to one army stays yours but cannot attack until reinforced, unless the game uses the original failed-attack rule.

**Failed attack: Attacker loses it (original).** In a game started with this setting, an attack that leaves your source on one army while the defender stands forfeits that country. The defender takes it with one army, your turn ends at once with no friendly transfer, and you earn no card, even if you captured a country earlier in the turn. Losing your last country this way eliminates you. Attacking from exactly two armies therefore stakes the country on one exchange. When you have chosen a source and target, the turn widget shows the chance of capturing and the chance of losing the source if you fight to the end (on phones and tablets it appears in the map area between the controls, and it also appears as a notice when the widget is hidden). After a forfeit, a three-second banner names the country you lost and who took it. The computers are under the same rule.

![An attack source and adjacent enemy target selected on the map](manual-images/attack.png)

*Selecting a target highlights the pair. Attack resolves one exchange; selection alone does not commit a battle unless the source was already armed.*

Your source has a gold outline; eligible targets have light dashed outlines, and the chosen target has a light outline and a crosshair around its count. These markers and routes help distinguish targets without relying only on colour. If both Attack and Move are possible, both controls appear. Choosing Attack from an unconfirmed friendly-transfer destination cancels the draft without moving armies.

## Capture and friendly movement

When the defender loses its last army, you take the country. Choose the **total** armies to move in from the attacker's remaining stack, leaving at least one behind. **Min**, **Max**, minus and plus change the proposed amount; you can also edit the amount field. Only **Confirm** commits it. Dashed counts show the choice is pending. Closing never confirms it; use the return control to reopen the choice.

![Capture move-in amount with minimum, maximum and confirmation controls](manual-images/capture.png)

*Check the source and destination counts, then use the check mark to confirm the amount.*

For a friendly transfer, select **Move** on a country with more than one army and choose an adjacent country you own. Choose an amount with the same controls. Cancel abandons the draft. Confirm makes the transfer **and ends your turn**. You get one adjacent friendly move per turn, not a multi-country march. End turn finishes without one.

Cards float above the map. Drag a card by its grip or edge to move it; later cards reuse the position. Double-tap the grip or start a new game to reset it. Drag the hand window by its title.

## Cards: earn, hold and play

Hands start empty. Capture at least one country and finish your turn to earn **one card**, not one per capture. Drawing does not immediately add armies. The draw notice shows your hand and marks the new card; it closes after three seconds of unpaused play or immediately with Close/Continue.

At the start of a later turn, play **at most one set of three** or Skip. All three must be the same playable kind, with up to two Any value cards replacing that kind. Three wild cards alone are not a set. A mixed 5/8/15 trio is not a set. When you hold no playable set, the cards phase passes automatically to placement without asking you to choose or skip.

| Face / label | Effect |
| --- | --- |
| 5 / 5 armies | A set adds 5 armies to this turn's placement pool. |
| 8 / 8 armies | A set adds 8 armies. |
| 15 / 15 armies | A set adds 15 armies. |
| ×2 / Double armies | A set doubles the placement pool. |
| Bomb / Army reduction | A set lets you choose any enemy country, then Confirm. Its stack becomes a random number from 1 to half its previous size, rounded down, with minimum 1. Ownership stays the same. |
| Crossed bomb / Protection | Automatically spent to block one army-reduction effect against its owner's country. Not a playable set. |
| Star / Any value | Replaces one card in a playable set; at least one genuine card of that kind is required. |
| Cards lost | Drawing this special card discards your whole hand. |

![Your cards window with the current hand](manual-images/cards.png)

*Only your hand is shown. Other seats' counts are public; their card faces are private.*

A hand holds at most **five cards**. If you earn another while full, discard one existing card before seeing the new draw. The Cards button is available on your turn and hides while computers play. Required set/skip, discard and reduction-target choices do not time out. For Army reduction, the card folds so you can select a highlighted enemy on the map, then Confirm. Normal single-player games have cards; historical multi-human test games can have different rules.

## Production centres and world events

With events enabled, three countries have stars. These are sites on the map, not permanent bonuses to one seat. Events can help or hurt different owners; they do not target the leader or guarantee a comeback.

| Event | What changes |
| --- | --- |
| Harvest | Each centre gains its current army count or 10, whichever is smaller. A stack of 4 becomes 8; 15 becomes 25. |
| Production centres moved (Shift) | Three sites are selected again; an old site may be retained. Armies and owners do not change. |
| Storm | Reduces a connected group of three or four stacks, keeping each at least 1. |
| Revolt | One eligible border country changes to a neighbouring owner; armies stay the same. It cannot eliminate a seat. |

![World-event notice listing countries and exact changes](manual-images/event.png)

*The notice lists what changed; map markers identify affected countries.*

Rare, Normal and Often give an event chance of 1 in 21, 14 or 8 at an eligible turn change. Round one, imminent wins, the last three rounds of a round-limit game and the transition following an event are protected. An event can have no effect without an eligible target. Off hides centres and disables event draws.

Storm, revolt, harvest and moved-centre notices **close after three seconds of unpaused play**. Close, Escape or Android Back dismisses immediately. Opening Settings or pausing stops the timeout; resuming gives a fresh three seconds. Menu-folded notices do not expire unseen. Dismissal records that you saw the notice; it does not undo or repeat the event or override a separate pause requiring Resume. Required troop and card decisions stay open until you act.

## Winning, losing and the scoreboard

Normal games use **Domination**: finish your turn holding at least three quarters of the countries, rounded up: **35 of 46**, **54 of 72** or **72 of 96**. Taking all countries also wins. Help's Objective shows the target and your progress. Victory is checked when the turn completes, after required captures/transfers are resolved.

You are eliminated with no countries. The loss screen can offer **Watch computers** to let remaining seats finish or **Stop game** to stop watching. Losing is recorded once even if you keep watching. Giving up is recorded separately.

![Expanded end-of-game result with further actions](manual-images/results.png)

*The result identifies the winner or your elimination. New game is the main action after a completed game; Standings and Details remain secondary.*

**New game** is the large primary action above Standings and Details after a completed game. It starts the next match at once. It always shows the words **New game**, including in Icons mode. Use the result card’s top-right **×** to return to the map and the result’s return control to reopen it. The **Standings** and **Details** buttons keep their labels in every display mode. **Standings** shows countries and armies. **Details** includes the seed, match options and the **Record** action count. Historical round-limit games rank by countries, then armies, then later position in that round's turn order. The ordinary launcher has no round-limit or total-conquest-only switch.

Open **Scoreboard** at the top of in-game Settings for games played, wins, losses, give-ups, win rate and the last 20 games, newest first. Each game counts once. Rule filters show the groups with recorded results: Defender wins ties, Legacy (reroll ties), the same two with **forfeit** for games under the original failed-attack rule, or Earlier games, plus All rules. Older results may be grouped as Earlier games. Reset asks before clearing. Scores belong to this browser (or the Android app’s private device storage), not an online ranking.

On a phone, each result is a labelled entry showing its date, result, rules, rounds, countries and seed. Wider screens keep the table. Known older matches with configurable replenishment use Legacy combat. Recent results that record those rules appear under Legacy; older totals that cannot be attributed stay under Earlier games. Your overall totals do not change.

## Keep and resume your game

Committed actions are saved in this browser. Reloading or returning offers Resume saved game, including pending capture/card decisions. Nothing happens to it on the start screen; one tap on Resume saved game plays on. Settings and Help pause play while open and normally return to play when closed; neither clears an independent interruption pause. You can inspect and navigate the map while notices or decisions are pending.

In the Android app, game records, metadata, the scoreboard, presentation settings and next-game settings are also kept in the app’s private device storage. Existing browser data from an earlier app version is imported, and the saved data is checked and restored before the game starts, including after WebView site data is cleared and across updates installed over the same app. A failed or malformed save keeps the last good record and shows a visible warning; clearing app data or uninstalling removes the saved records.

There is no account, online multiplayer or cross-device synchronization. Other browsers/devices have separate storage; private browsing is temporary. Clearing site data removes local data (except the Android app’s private copy above). The Netlify game, the GitHub Pages mirror and a local server each have separate saves and scores, even when they show the same version. Normal play uses automatic storage, not retired developer Save/Load screens. If the launcher reports a recovery error, use **Download saved data** before clearing anything.

## If something seems stuck

- **No input during computer play:** wait for your colour's arrow. Open Settings or Help to pause and inspect.
- **Cannot attack:** check ownership, at least two armies, an explicit adjacent enemy route and no pending troop/card decision.
- **Amount card returns:** choose a legal amount and Confirm; closing does not commit.
- **Nothing happens after a notice:** look for Resume or another required choice. Timeouts run only during unpaused play.
- **Missing control:** scroll the settings/help region, use Fit, move an overlapping card or rotate the phone. Choose Icons or Text in Settings for your preferred command faces.
- **Different rule:** read Help for the current match. Old kept games retain rules; preferences apply after starting a new match.

## Project and downloads

Open the [GitHub repository](https://github.com/diegoami/malpaco) for the source and issue tracker, or [Releases and downloads](https://github.com/diegoami/malpaco/releases) for published versions and their files. Both links are also available near the top of **? Help** and open separately from your game.

## Offline play and manual maintenance

For Windows x64, choose the **setup.exe installer** or the **portable.exe** from Releases. The installer adds a Start menu shortcut and an uninstall entry; the portable executable starts without installing Malpaco. Both need Microsoft Edge WebView2 Runtime. The installer downloads it if missing, so that first installation needs internet; portable users must install the Runtime separately. The game, fonts, worker and illustrated manual are bundled and then work offline. Initial Windows files are unsigned, so Windows may show an unknown-publisher prompt.

The portable executable uses the same Windows user's app data as the installed copy, rather than saving beside the executable. Avoid running both copies at once. Browser and Windows app saves are separate and are not automatically transferred. Clearing app data can erase saves and scores.

For Android, download the signed arm64 APK from Releases on the phone and open it, allowing the one install prompt. Android 7.0 or newer is required. The app is not on Google Play; later builds signed with the same key install over it and keep its saves. Android saves use the app’s private device storage and are separate from browser and Windows saves. Clearing app data or uninstalling removes them.

Download the [latest playable archive](https://github.com/diegoami/malpaco/releases/latest), extract it and run `node serve.mjs` in `malpaco-playable` with Node.js 22 or later. Open `http://127.0.0.1:4175`; no package installation is needed. From source, use `npm ci` and `npm run dev`.

This guide is available through **Full player manual** in Help. Text lives in `docs/play.md`; selected illustrations live in `docs/manual-images/` with the owner's explicit exception to rule 6. Other screenshots, logs and the portable copy stay in ignored `artifacts/`.

Run `npm run manual:refresh` to capture the UI, replace selected images and produce `artifacts/player-manual/index.html` plus a provenance manifest. Open that HTML directly for an offline illustrated copy. Review pictures and captions before committing. Gameplay, labels, controls, settings and persistence changes must update this guide and Help in the same PR and refresh affected pictures. Keep the documented version/feature heading accurate. Historical release records remain immutable. See `docs/manual-maintenance.md` for the inventory and checks.
