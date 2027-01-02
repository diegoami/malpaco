import { glyph } from "./icons";
import { h } from "./dom";
import {version} from '../../package.json';
import type {CombatRules} from '../core';

const sections = [
  [
    "Seed and players",
    "Choose a seed and two to four human seats, or play against computers. The same seed and choices recreate the same generated game.",
  ],
  [
    "Map and armies",
    "Province labels show the numeric seat and army count. Land borders and sea lanes mark the explicit routes between provinces.",
  ],
  [
    "Reinforcements",
    "Place armies from your reinforcement pool on provinces you own. When the pool is empty, choose Start combat.",
  ],
  [
    "Attacking",
    "Select a source and an adjacent enemy. The source needs at least two armies. Each Attack resolves one exchange; press it again to act again.",
  ],
  [
    "Turns and victory",
    "End your turn when ready. A player with no provinces is eliminated; taking every province wins the game.",
  ],
  [
    "Computer turns",
    "Computer players take their turns automatically. Opening help pauses a computer turn until you close it.",
  ],
  [
    "Save and load",
    "Save game downloads the match and its options and history. Load game replays a saved match. New game returns to setup.",
  ],
] as const;

export function mountHelp(
  host: HTMLElement,
  pause?: () => void,
  resume?: () => void,
  buttonLabel = "How to play",
): void {
  const dialog = h(
    "dialog",
    { class: "help-dialog", "aria-labelledby": "help-title" },
    h("h2", { id: "help-title" }, "How to play"),
    ...sections.map(([title, copy]) =>
      h("section", {}, h("h3", {}, title), h("p", {}, copy)),
    ),
    h("div", { class: "help-actions" }, h("button", { type: "button" }, "Close")),
  );
  const opener = h(
    "button",
    {
      type: "button",
      class: "help-open",
      "aria-haspopup": "dialog",
      "aria-label": "How to play",
    },
    buttonLabel,
  );
  const close = dialog.querySelector("button")!;

  opener.addEventListener("click", () => {
    pause?.();
    dialog.showModal();
    close.focus();
  });
  close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (event) => {
    if (event.key === "Escape") event.stopPropagation();
  });
  dialog.addEventListener("close", () => {
    resume?.();
    opener.focus();
  });
  const viewRoot = host.closest<HTMLElement>("#game-setup, #generated-game");
  if (viewRoot?.id === "game-setup") viewRoot.append(opener);
  else host.append(opener);
  (viewRoot ?? host).append(dialog);
}

/** T85 (R6, #61): every icon the game shows, with the one name it is announced by. Card names
 * stay out of this help: the page may show only your own or publicly spent cards. */
const ICON_NAMES: readonly (readonly [shape: string, name: string, use: string])[] = [
  ["help", "Help", "Instructions, icon names and explanations of the settings."],
  ["settings", "Settings", "The next game’s opponents, computer strength, starting armies, event frequency, map type, map size, combat rules and failed attack, plus the scoreboard. New game and Help have their own top-left buttons. These commands stay available during computer play."],
  ["play", "Resume", "After an interruption, Resume appears in the turn tracker, or in place of End turn on a phone or tablet. A new game never needs it, and Resume saved game plays on at once. Settings and Help pause play while open; closing them cannot release an Android background pause."],
  ["fit", "Fit", "Shows the whole map again."],
  ["countries", "Countries", "Every country by island, or only the ones you can use now."],
  ["info", "Inspect", "In the Countries list: a country's owner, armies and neighbours. On the result card, Details: the seed, options and record."],
  ["combat", "Start combat", "Ends placement once every army is placed."],
  ["move", "Move armies", "One adjacent friendly move per turn."],
  ["end-turn", "End turn", "The green tick passes the turn; it also skips the friendly move."],
  ["attack", "Attack", "The Attack control beside your source country rolls one exchange; press it again to continue."],
  ["minus", "Fewer", "Lowers a move-in or move amount."],
  ["plus", "More", "Raises a move-in or move amount."],
  ["confirm", "Confirm", "The check mark confirms the chosen troop amount. Closing with X leaves that choice pending."],
  ["close", "Close", "X dismisses event and card-draw information and continues play. It never confirms a troop amount or releases an Android background pause."],
  ["return", "Return", "Reopens a pending choice."],
  ["standings", "Standings", "Countries and armies at the end of the game."],
  ["trophy", "Scoreboard", "At the top of in-game Settings: games played, won, lost and given up in this browser or the Android app, the win rate and the last 20 games."],
  ["new-game", "New game", "Ends this game and starts the next one at once, without asking, with your next-game settings; change those first in Settings. Press Start game to begin."],
  ["watch", "Watch computers", "After your last country falls: the computers play on."],
  ["cards", "Your cards", "Shows your own hand and card count; drag the window by its title. After a draw your whole hand is shown, with the new card marked."],
  ["fold", "Fold card", "Shrinks a card to a chip that keeps its title; tap the chip to open it again."],
  ["close", "Close", "Closes a card, cancels a choice, or dismisses a notice."],
];
/** T190: what one army left at the source means in the running game; without a game, both rules. */
export function failedAttackText(penalty?:CombatRules['failurePenalty']):string {
  if(penalty==='forfeit')return 'A source reduced to one army while the defender stands is lost: the defender takes it with one army, your turn ends at once with no friendly move, and you earn no card that turn.';
  if(penalty)return 'A source reduced to one army stays yours.';
  return 'A source reduced to one army stays yours, unless the game was started with Attacker loses it (original) under Failed attack: then the defender takes it with one army, your turn ends at once and you earn no card that turn.';
}
export const HOW_TO: readonly (readonly [string, string])[] = [
  ["Start and resume", "Press Start game to begin; a large three-second countdown shows that the game has started. Settings on the start screen is optional. Resume saved game keeps its map, rules, armies, cards and pending choices without a new countdown. The normal game has one human seat against computers."],
  ["Map type", "Archipelago (default) is islands joined by sea lanes, Continents several landmasses joined by ocean routes, Pangea (Atlantis) one landmass; Seed picks lets the seed choose one of the three, each equally likely. Continents and Pangea use real or Atlantean place names, draw heavy borders between countries and dashed ocean routes that play like sea lanes, and a chosen region shows its country, continent and bonus. The choice applies only to the next game."],
  ["Map size", "Choose 46, 72 or 96 regions for any map type. Larger Archipelago maps add more islands and use numbered names. The choice applies only to the next game; use zoom for a closer view on a phone."],
  ["Macroregions", "On Continents and Pangea the bonus belongs to each country (an Atlantis realm on Pangea), the group of regions inside a heavy border. Hold every region of a country at the start of your turn to add its bonus: half its regions plus half its entrances (its regions that touch another country by land, sea lane or ocean route), rounded down, at least 2 and at most its number of regions. Pointing at a region shows the bonus. A whole continent pays nothing extra; only countries count."],
  ["Settings", "Game setup changes apply to the next game; Button labels and computer turn speed apply immediately. Choose 1–3 computer opponents, their strength (Standard, or Hard: a table of three different computers) and starting-army ranges 1–2, 1–3 or 1–4 equally for all seats. Failed attack decides what an attack worn down to one army costs: Attacker keeps its country (default), or Attacker loses it (original), which also ends the turn without a card. It holds for every seat. While every next-game setting is still at its default, the launcher suggests one to try after your 1st, 4th, 7th, ... finished game until you change a next-game setting; its × hides it until the launcher is shown again. New games use fixed territory income: one army per three countries, rounded down with a minimum of 2, plus bonuses for complete islands, or complete countries on Continents and Pangea. Kept games retain their original rules."],
  ["Watch demo", "On the start screen, Watch demo seats Standard and the three Hard computers. The caption names the map and combat rules. The demo advances after each result, or when you choose Next match. Exit demo returns to the start screen with your saved game and scores intact."],
  ["Production centres and disasters", "With events on, three starred countries are production centres. Harvest doubles their stacks, adding at most 10 per centre. Shift redraws the three centres. Storm affects a connected group of three or four countries, leaving every stack positive. Revolt transfers one border country, with its armies, to a bordering owner; it cannot eliminate a seat. Events do not target a leader or guarantee catch-up help."],
  ["Event frequency", "Off disables events and hides centres; Rare, Normal and Often give one chance in 21, 14 or 8 at an eligible turn change. Round one, imminent wins, the last three rounds of a round-limit game and the transition after an event are protected. An event card shows exact changes; Continue acknowledges it. Fold or Back lets you inspect the marked countries without acknowledging. Acknowledgement never resumes a background-paused game."],
  ["Placing", "Tap your countries to place armies from the pool shown at the top; combat starts when the last one is placed."],
  ["On your country", "Select your country to see Attack and Move when both are possible. You can also choose Attack from an unconfirmed transfer destination; the draft is cancelled without moving armies."],
  ["Attacking", "Tap one of your countries, then an adjacent enemy: that only chooses the target. Use Attack beside your country for one exchange; press it again to keep attacking, or select another country."],
  ["Attack rules", "Your source needs at least two armies; you may attack a larger enemy stack. Each side rolls one six-sided die and the lower roll loses one army. The current game's tie rule is shown above. Pressing Attack before choosing an enemy arms the source: your next eligible target tap fights one exchange. Attacks never repeat automatically. "+failedAttackText()],
  ["Capturing", "Choose how many armies move in with Min, −, + or Max, then Confirm. Min and Max select the legal bounds without moving troops. Until Confirm the two counts are dashed."],
  ["Friendly movement", "Choose Move on your country, then an adjacent country you own; no empty window opens before that pair. From → To, counts and a map arrow show the draft direction. A legal interior/frontier pair defaults toward the enemy border; otherwise tap order stays. Swap explicitly reverses a legal direction. While playing, Cancel move (×) or Escape abandons the selection or draft. During a pause, use the card’s close button to reach Resume and keep the draft. Check direction before Confirm. Leave at least one army at the source. Min, Max, minus, plus and the amount field only change a draft; Confirm makes the move and ends your turn. Cancel abandons the draft. You get one adjacent friendly transfer per turn; End turn skips it."],
  ["Cards", "Your cards button at top left shows your hand count. Capture at least one country and finish the turn to earn one card. Drawing does not immediately grant armies. Draw notices disappear after three seconds of unpaused play. At the start of a turn, each playable set is one button showing its three card symbols; the same choices appear in Your cards. Tooltips name the effect. The Skip button keeps its text in every label mode. Play at most one set of three of the same kind or Skip; up to two Any value cards can substitute, but three wilds alone are not a set. A turn with no playable set passes the cards phase automatically without asking or showing Skip."],
  ["Card effects", "Sets of 5, 8 or 15 armies add that amount to your placement pool. Double armies doubles the pool. An Army reduction set targets any enemy country, leaving a random 1 to half its armies, rounded down with minimum 1; choose the country and Confirm. Protection automatically blocks one reduction and is spent. Cards lost discards your hand when drawn. With five cards, discard one before seeing an earned draw. Required card choices do not time out."],
  ["Notices", "The turn tracker shows the active seat, public country counts and your next step. On phones and tablets the map takes the screen. Portrait has New game, Settings, Help and one count per seat in a top bar (square Blue, diamond Orange, hexagon Green, circle Purple; a gold frame marks the current seat), and the map buttons and Cards in a bottom bar; landscape has the same controls down both sides. One place at the bottom right shows the armies left to place, then End turn, or Resume while the game is paused. Colour names and card counts remain in each seat’s accessible label and tooltip. Your turn begins when the highlight or arrow reaches your seat. On a computer − and + shrink or enlarge the widget independently of map zoom, and X hides it (Show turn widget restores it); Resume stays available while it is hidden. New games reset the widget size and visibility. Odds and refusal notices sit between the phone or tablet controls. The phase announcement gives way to attack controls and pending choices."],
  ["Computer turns", "Computers use the same AI in new and resumed games. Choose Slow, Normal, Fast or Very fast under Computer turn speed in Settings or the launcher. Your choice is kept on this browser and changes pacing, not decisions or difficulty. Settings and Help pause play while open. After an interruption, use Resume."],
  ["Seats", "You play Blue (square); the computers are Orange (diamond), Green (hexagon) and Purple (circle). Shape badges on the map and tracker distinguish seats as well as colour."],
  ["Kept games", "Your game is kept in this browser: a reload, or reopening the browser, offers Resume saved game. Nothing happens to it until you tap that, and then play goes on at once. In the Android app, games, scores and settings are also kept in the app’s private device storage and restored before play starts; a failed save keeps the last good record and reports it. Each game counts once on the scoreboard, when it ends."],
  ["Map", "The bottom-left +/− zoom icons stay visible, including at Fit. Zoom Out is disabled at minimum zoom; Zoom In is disabled at maximum zoom. Pinch or scroll to zoom, drag to pan, Fit to see everything. Cards float over the map and move aside from the countries in play. If a tap touches several countries, the one covering the most area under your finger is chosen automatically and the map zooms in a little, without a chooser popup."],
  ["Button labels", "Choose Icons or Text, or Text 2 turns, then Icons in the launcher or Settings. The default shows text for your first two personal turns and then icons, including after resume. Explicit Text/Icons choices are preserved; your preference applies immediately and is kept across games, reloads and screen sizes. On phones and tablets Attack (crossed weapons), Move (arrows) and End turn (green tick) are always icons, as are New game, Settings and Cards. On a computer they follow your choice. Text and padding scale down on smaller screens while buttons keep usable touch targets. Map tools, including Zoom In/Out, amount controls and Close always keep standard symbols. New armies sit beside Cards at the top left and use an army symbol in icon mode. Use the selected region’s Move command; the bottom-right Move and province-list buttons are removed."],
  ["Phone and keyboard controls", "In Icons mode, play starts/resumes, the green tick ends the turn, crossed weapons attack and arrows move. The amount card's check mark confirms amounts. Tooltips and accessible names keep the action names. Use Tab and Enter/Space for controls; Shift activation selects without fighting an armed attack. At very short window heights, scroll the whole launcher; Start/Resume come first. Portrait and landscape layouts adapt to the window, with columns on wider screens. Taller launchers scroll only their settings if needed."],
  ["Victory and results", "Normal games use Domination: finish your turn holding 35 of 46, 54 of 72 or 72 of 96 countries, or conquer all countries. Help's Objective shows your current match's target. After a completed game, the large primary New game action starts the next match at once. It always shows the words New game, including in Icons mode. Standings and Details keep their labels in Icons mode. Details includes the Record action count. Close the result with the card’s top-right × and reopen it with the return control. If eliminated, Watch computers or Stop game. Scoreboard at the top of Settings records each outcome once and offers filters for combat groups with recorded results. Phones show labelled result entries; wider screens show a table. Known configurable-income results use Legacy; unattributable older totals stay Earlier games. Grouping never changes your overall totals."],
  ["Local storage", "Games and scores belong to this browser and address. On Android the app also keeps them in private device storage, restoring them after WebView site data is cleared and across updates installed over the same app; clearing app data or uninstalling removes them. There is no account or cross-device sync. Netlify, GitHub Pages and a locally served game have separate saves and scores, even at the same version. A paused game requires Resume. Next-game preferences never change a kept match."],
  ["Moving cards", "Drag a card by its grip or its edge to put it elsewhere; later cards open there too. Double-tap the grip, or start a new game, to put cards back in their corners."],
];

const ATTACK_RULES='Attack rules',ATTACK_COPY=HOW_TO.find(([title])=>title===ATTACK_RULES)![1];
/** The in-game help: the objective, how the game plays, and every icon's name. Visible and accessible names match. */
/** T188: what Help says about the computers of the running game, from the seats' strengths. Hard is a
 * table of three different computers, not one stronger player, and the text says so. */
export function computerStrengthText(levels:readonly string[]):string {
  if(!levels.length)return 'There are no computer players in this game.';
  const hard=levels.filter(level=>level==='Hard').length;
  if(!hard)return 'The computers play at Standard strength.';
  const table='In a normal game Hard seats the computers as different players, one after another: the first defends and strikes back at the biggest threat or the leader, the second plays every attack it can and times its cards, the third plans a whole turn before it moves. It is a different table, not a stronger computer.';
  return hard===levels.length?`The computers play at Hard strength. ${table}`:`${hard} of ${levels.length} computers play at Hard strength, the rest at Standard. ${table}`;
}
export class GameHelp {
  readonly button = h("button", { id: "game-help-button", type: "button" }, "Help & icon names");
  readonly dialog = h("dialog", { class: "game-help", "aria-labelledby": "game-help-title" });
  /** T97: the objective and your progress, which the retired Information icon showed. */
  private readonly combatRules = h('p',{id:'game-help-combat-rules'});
  private readonly computerStrength = h('p',{id:'game-help-computer-strength'});
  private readonly objective = h("p", { id: "game-help-objective" });
  /** T190: the Attack rules paragraph, which names the running game's failed-attack rule. */
  private readonly attackRules = h('p',{id:'game-help-attack-rules'});
  constructor(onOpen?: () => void, player = true) {
    const icons = player ? ICON_NAMES.filter(([shape])=>shape!=='countries').map(([shape,name,use])=>shape==='info'?[shape,'Details','On the result card: the seed, options and record.'] as const:[shape,name,use] as const) : ICON_NAMES.flatMap(([shape, name, use]) => {
      if (shape === 'play') return [
        ['pause', 'Pause', 'Pauses play; press again to resume. The speed choice is beside it.'],
        ['fast-forward', 'Fast-forward', 'Plays computer turns without waiting until your turn.'],
      ];
      if (shape === 'attack') return [['attack', 'Fight', 'Rolls one exchange with the staged pair; press again to continue.']];
      return [[shape, name, use]];
    });
    const howTo = HOW_TO.map<readonly [string, string]>(([title, copy]) => [title,
      player ? title === 'Event frequency' ? copy.replace('Continue acknowledges it. Fold or Back lets you inspect the marked countries without acknowledging.', 'it closes automatically after three seconds of unpaused play, or close with X, Escape or Android Back to acknowledge and continue. Pausing or opening the menu stops the timeout; resuming gives a fresh three seconds.') :
        title === 'Notices' ? `${copy} Close an informational notice with X, Escape or Android Back to continue. Troop choices still require Confirm; closing them never commits armies.` : copy :
        title === 'Computer turns' ? "Choose the speed beside Pause; Fast-forward plays until your next turn." :
        title === 'Attacking' || title === 'On your country' ? "Select a source and an adjacent enemy, then use Fight on the choice card for one exchange." : copy,
    ]);
    const close = h("button", { type: "button", id: "close-game-help" }, "Close help");
    close.onclick = () => this.dialog.close();
    this.dialog.append(
      h("header", { class: "game-help-head" }, h("h2", { id: "game-help-title" }, "Help & icon names"), close),
      h('p',{},`Malpaco ${version}.`),
      h('p',{},
        h('a',{id:'github-repository',href:'https://github.com/diegoami/malpaco',target:'_blank',rel:'noopener noreferrer'},'GitHub repository'),
        ' · ',h('a',{id:'github-releases',href:'https://github.com/diegoami/malpaco/releases',target:'_blank',rel:'noopener noreferrer'},'Releases and downloads')),
      h("p", {}, h("a", {id:"full-player-manual",href:`${import.meta.env.BASE_URL}manual/index.html`,target:"_blank",rel:"noopener"}, "Full player manual with screenshots")),
      h('p',{},h('a',{href:`${import.meta.env.BASE_URL}third-party/oxygen/index.html`,target:'_blank',rel:'noopener'},'Oxygen icon credits and licence')),
      h("section", {}, h("h3", {}, "Objective"), this.objective),h("section",{},h("h3",{},"Combat rules"),this.combatRules),h("section",{},h("h3",{},"Computer strength"),this.computerStrength),
      ...howTo.map(([title, copy]) => h("section", {}, h("h3", {}, title), title === ATTACK_RULES ? this.attackRules : h("p", {}, copy))),
      h("h3", {}, "Icons"),
      h("ul", { class: "game-help-icons", "aria-label": "Icon names" }, ...icons.map(([shape, name, use]) =>
        h("li", { "data-icon": shape }, glyph(shape), h("strong", {}, name), h("span", {}, use)))),
    );
    this.attackRules.textContent = ATTACK_COPY;
    this.button.onclick = () => { onOpen?.(); this.dialog.showModal(); close.focus(); };
    this.dialog.addEventListener("close", () => { if (this.button.isConnected) this.button.focus({ preventScroll: true }); });
  }
  /** The current objective line, e.g. "Domination · 7 / 23 · Round 3". */
  setObjective(text: string): void { if (this.objective.textContent !== text) this.objective.textContent = text; }
  setCombatRules(ties:'reroll'|'defender'|'attacker',penalty:CombatRules['failurePenalty']='none'):void {
    this.combatRules.textContent=(ties==='defender'?'Defender wins tied rolls.':ties==='reroll'?'Legacy: tied rolls reroll.':'Attacker wins tied rolls.')+(penalty==='forfeit'?' A failed attack loses its country and ends the turn.':'');
    this.attackRules.textContent=ATTACK_COPY.replace(failedAttackText(),failedAttackText(penalty));
  }
  /** T188: the running game's computer strength, from its computer seats' levels. */
  setComputerStrength(levels:readonly string[]):void {this.computerStrength.textContent=computerStrengthText(levels);}
  dispose(): void { this.dialog.close(); this.dialog.remove(); }
}
