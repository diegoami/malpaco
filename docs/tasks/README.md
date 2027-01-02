# Tasks

One file per task, `T<nn>.md`, from [`TEMPLATE.md`](TEMPLATE.md). This index carries no status:
the issue's `status:*` label is the status (`gh issue list --label task --label status:ready`).

| Task | Title | Issue | Merge after |
| --- | --- | --- | --- |
| T01 | The walking skeleton, imported from the spike | #1 | — |
| T02 | UI gate hardening: review 006-02's seven findings | #2 | T01 |
| T03 | The board: malpaco's 46-country map as data | #10 | — |
| T04 | Core rules foundation: GameOptions, seats, multi-stream RNG, save format | #15 | — |
| T05a | Board generator skeleton (46 countries, 9 islands, degree 2–5, 16 sea lanes, connected) | #17 | — |
| T05b | Board fairness: the 5 checks, the retry loop, and the "attempts run out" behaviour | #19 | T05a |
| T06 | Bundled UI font (Inter), so goldens do not depend on the host | #21 | — |
| T07 | Initial deal: generated board to starting state | #27 | T04, T05b |
| T08 | Shared combat rules: single exchanges, fair ties, no forfeit | #30 | T07 |
| T09 | Island income: the complete-island bonus as pure functions | #23 | — |
| T10 | Reinforcement income: province base + island bonus per turn | #25 | — |
| T11 | Reinforcement phase: a pool players can spend before attacking | #32 | T08, T10 |
| T12 | Playable reinforcement controls and Malpaco combat | #33 | T11 |
| T13 | Generated-board presentation prototype | #38 | T12 |
| T14 | Play on the generated board | #41 | T13 |
| T15 | Minimal generated-game setup | #43 | T14 |
| T16 | Complete-game acceptance | #46 | T15 |
| T17 | Save and resume actual generated matches | #49 | T16 |
| T18 | Basic computer opponent | #52 | T17 |
| T19 | Generated setup as the default entry | #54 | T18 |
| T20 | In-game instructions | #59 | fix45 |
| T21 | First shareable playable build | #62 | T20 |
| T22 | Seed 1994 geographic map prototype | #66 | T21 |

## New-game implementation

Release slices S0–S7, review tiers and the dispositions of every open issue are in the
[#215 reconciliation](../plans/finished-game-vision/RECONCILIATION.md) (owner-approved 2026-10-20,
PR #217); merge-after edges below follow it. Each task file names its **Tier** (process.md §5.1).

See the [sequence and dispatch checkpoints](../plans/new-game/README.md). Difficulty is an estimate; GitHub labels carry status.

The owner-selected A adoption chain is **T61 → T62 → T63 → T26**.
T66/T67 are separate CI-efficiency milestones. T64/T65 and optional terrain
[#119](https://github.com/diegoami/malpaco/issues/119) are later visual polish,
not prerequisites for the reference-game playable milestone. Every future task
requires parent preflight before `status:ready`; dependencies alone are insufficient.

| Task | Title | Difficulty | Issue | Merge after |
| --- | --- | --- | --- | --- |
| [T23](T23.md) | Approved-rules inventory and reuse decisions | Medium | #68 | — |
| [T24](T24.md) | Geography contract and constraint-feasibility probe | Hard | #69 | T23 |
| [T25](T25.md) | Compliant seed-1994 reference board | Hard | #70 | T22, T24 |
| [T59](T59.md) | Reference-map visual polish | Hard | #110 | T25 |
| [T60](T60.md) | Topology-first map presentation investigation | Very hard | #113 | T25 |
| [T61](T61.md) | Correct zero-length geometry residuals | Medium | #109 | T60 |
| [T62](T62.md) | Coast-entry and route-clarity contract for A | Hard | #115 | T60, T61 |
| [T63](T63.md) | Adopt the approved coast-first reference fixture | Medium | #116 | T61, T62 |
| [T26](T26.md) | Reference-board walking skeleton | Medium | #71 | T63 |
| [T27](T27.md) | Explicit post-capture movement actions | Hard | #72 | T26 |
| [T28](T28.md) | Battle controls and capture-choice UI | Hard | #73 | T27 |
| [T29](T29.md) | One adjacent friendly move per turn | Medium | #74 | T28 |
| [T30](T30.md) | Round origin and complete victory rules | Hard | #75 | T29 |
| [T31](T31.md) | Versioned deterministic match replay | Hard | #76 | T30 |
| [T32](T32.md) | Basic computer through the complete ordinary turn | Medium | #77 | T31 |
| [T33](T33.md) | Reference-game playable milestone | Medium | #78 | T32 |
| [T34](T34.md) | Seeded island silhouettes and province subdivisions | Very hard | #79 | T33, T24, T62, T63 |
| [T35](T35.md) | Sea crossings, bonuses and fair complete boards | Very hard | #80 | T34 |
| [T36](T36.md) | Generated-map integration and wide-seed acceptance | Hard | #81 | T35 |
| [T37](T37.md) | Card deck, hands and earning a card | Medium | #82 | T36 |
| [T38](T38.md) | Card sets, Wilds and Surge income | Medium | #83 | T37 |
| [T39](T39.md) | Raid targeting and automatic Shield defence | Medium | #84 | T38 |
| [T40](T40.md) | Playable human card interactions | Hard | #85 | T39 |
| [T41](T41.md) | Baseline computer card decisions | Medium | #86 | T40 |
| [T73](T73.md) | Fully visible battle controls alongside cards | Medium | #180 | T41 |
| [T42](T42.md) | Deterministic events and production-centre effects | Hard | #87 | T41 |
| [T43](T43.md) | Readable events and centre changes | Medium | #88 | T42, T87, T88 |
| [T44](T44.md) | Complete setup options and seat mixtures | Medium | #89 | T85, T42 |
| [T45](T45.md) | Persistent settings and end-turn autosave | Hard | #90 | T31, T85 |
| [T46](T46.md) | Resignation and exactly-once game records | Hard | #91 | T45 |
| [T47](T47.md) | Computer public view and position evaluation | Hard | #92 | T41 |
| [T48](T48.md) | Strategic Normal opponent | Very hard | #93 | T47 |
| [T49](T49.md) | Easy and Hard decision policies | Hard | #94 | T48; UI checkpoint T44, T85, T46 |
| [T50](T50.md) | Opponent strength and game-length measurements | Hard | #95 | T49 |
| [T51](T51.md) | Responsive map and compact panels (superseded by 0.2.0 once its transfers land; not dispatched) | Hard | #96 | — |
| [T52](T52.md) | Accessible ownership and complete keyboard/touch play (residual) | Hard | #97 | T88, T43, T46, T53 |
| [T53](T53.md) | Private hot-seat handover | Medium | #98 | T40, T83 |
| [T54](T54.md) | Battle odds, phase feedback and pacing (residual) | Hard | #99 | T84 |
| [T55](T55.md) | Original sound feedback and audio controls | Medium | #100 | T45, T85 |
| [T56](T56.md) | Complete help, options persistence and disabled-feature absence | Medium | #101 | T45, T85, T55, T54 |
| [T57](T57.md) | Complete-rules end-to-end acceptance | Hard | #102 | T56, T36, S2 geography integration (#181) |
| [T58](T58.md) | Complete-game release artifact and owner acceptance | Medium | #103 | T57 |

## Later polish and CI efficiency

| Task | Title | Difficulty | Issue | Merge after |
| --- | --- | --- | --- | --- |
| [T64](T64.md) | Natural coastline postprocessing | Hard | #111 | T36, T63 |
| [T65](T65.md) | Natural shared region borders | Hard | #117 | T64 |
| [T66](T66.md) | Cancel superseded pull-request CI runs | Easy | #108 | — |
| [T67](T67.md) | Lightweight planning-only CI gate | Hard | #118 | T66 |
| [T68](T68.md) | Pilot agy CLI review workflow with Sonnet | Medium | #152 | — |

| [T69](T69.md) | Claude CLI review backend | Hard | #155 | — |

| [T70](T70.md) | Visible army totals, playback controls and popup event log | Medium | #158 | T32, T33 |

| [T71](T71.md) | Stable compact computer-turn panels | Medium | #163 | T36; coordinate T40 UI ownership |

| [T72](T72.md) | Natural generated islands and region borders: visual prototype | Hard | #173 | T36 |

| [T74](T74.md) | Versioned generated-map presentation and worker cache | Hard | #185 | T73 |

| [T75](T75.md) | Playable border redraw and 0.1.0 release candidate | Hard | #184 | T73, T74 |

| [T76](T76.md) | Hideable game panels and essential icon actions (0.1.1) | Hard | #192 | T75 |

| [T77](T77.md) | Combined Pro-informed responsive UI/UX plan (planning only) | Hard | #191, #194 | T76 |

## Release 0.2.0: responsive UI redesign

[Release scope and dependency map](../plans/release-0.2.0.md) and [acceptance](../plans/release-0.2.0-acceptance.md). Live status is in GitHub labels. Sequence: T80 → T79 → T92 → T93 → T94 → T95 → T81 → T82 → T83 → T84 → T85 → T87 → T88 → T89 → T90.

| Task | Title | Priority | Difficulty | Issue | Merge after |
| --- | --- | --- | --- | --- | --- |
| [T78](T78.md) | Responsive workspace state and continuity | High | Hard | #197 | T76 |
| [T79](T79.md) | Full-viewport map shell and overlay icon controls | High | Hard | #198 | T80 |
| [T80](T80.md) | Map camera, zoom and resize continuity | High | Hard | #199 | T78 |
| [T81](T81.md) | Accessible country picker and safe touch inspection | High | Medium | #200 | T79, T80 |
| [T82](T82.md) | Explicit Attack and capture or movement commitments | High | Hard | #201 | T79, T81 |
| [T83](T83.md) | Responsive cards, Raid and mandatory reward choices | High | Hard | #202 | T82 |
| [T84](T84.md) | Four-player totals, complete histories and playback continuity | High | Medium | #203 | T83 |
| [T85](T85.md) | Responsive setup, settings, files, help and result views | High | Hard | #204 | T84 |
| [T86](T86.md) | Tablet and desktop workspace composition (retired into T79/T88) | High | Hard | #205 | — |
| [T87](T87.md) | Map annotation hierarchy, contrast and reduced motion | Medium | Medium | #206 | T81, T79 |
| [T88](T88.md) | Keyboard, touch, safe-area and zoom acceptance | High | Hard | #207 | T83, T84, T85, T87 |
| [T89](T89.md) | Full-device 0.2.0 release candidate and artifact acceptance | High | Hard | #208 | T88 |
| [T90](T90.md) | Publish the exact accepted 0.2.0 artifact | High | Medium | #209 | T89 |
| [T92](T92.md) | Sketch-faithful corners and concise cards (correction of T79) | High | Hard | #226 | T79 |
| [T93](T93.md) | Sketch-faithful map look (correction) | High | Medium | #228 | T92 |
| [T94](T94.md) | Regional flavour names | High | Hard | #170 | T93 |
| [T95](T95.md) | Grown islands: the v2 geography generator | High | Hard | #181 | T94 |

## 0.2.1 (#240, questions #244)

| Task | Title | Priority | Difficulty | Issue | Merge after |
| --- | --- | --- | --- | --- | --- |
| [T96](T96.md) | Instant start: no setup, one human against three computers, New game, resume on refresh | High | Medium | #245 | T90 |
| [T97](T97.md) | Bare-minimum floating cards and a trimmed menu | High | Hard | #246 | T96 |
| [T98](T98.md) | 0.2.1 release candidate, acceptance and milestone review | High | Medium | #247 | T97 |
| [T100](T100.md) | Persistent sessions and a scoreboard | High | Medium | #254 | T98 |
| [T101](T101.md) | Foldable, draggable cards; hidden history; quick, quiet computer turns | High | Hard | #255 | T100 |
| [T103](T103.md) | Guided taps and a pulsing hint when you hesitate | High | Medium | #261 | #260 fix |
| [T104](T104.md) | See your cards: a hand button, and the hand after each draw | High | Medium | #263 | T103 |
| [T99](T99.md) | Publish 0.2.1 | High | Medium | #248 | T104 |

## 0.3

[Release proposal and backlog reconciliation](../plans/release-0.3.md); parent #271, owner questions #272.

| Task | Title | Priority | Difficulty | Issue | Merge after |
| --- | --- | --- | --- | --- | --- |
| [T102](T102.md) | Balanced starts and reduced island income | High | Medium | #256 | T105 |
| [T105](T105.md) | Compare deal and island-income balance candidates | High | Medium | #273 | T99 |
| [T106](T106.md) | Tauri 2 Android offline prototype | High | Hard | #274 | T99 |
| [T107](T107.md) | Next-game Settings and 1–3 computer opponents | High | Medium | #278 | T99 |
| [T108](T108.md) | Android background pause and safe Back routing | High | Medium | #285 | T106 |
| [T110](T110.md) | Next-game replenishment divisors | High | Medium | #281 | T107 |
| [T111](T111.md) | Larger generated-map prototype | High | Hard | #280 | T110 |
| [T112](T112.md) | Direct New game, Settings and Help buttons | High | Medium | #290 | T110 |
| [T113](T113.md) | Starting-army balance pilot | High | Medium | #292 | T105, T111 prototype |
| [T114](T114.md) | Starting-army and event Settings | High | Medium | #292 | T42, T43 |
| [T115](T115.md) | Turn tracker and readable action feedback | High | Medium | #300 | T43, T114 |
| [T116](T116.md) | Settings-first Start game flow | High | Medium | #301 | T114, T115 |

## Development infrastructure

| Task | Title | Priority | Difficulty | Issue | Merge after |
| --- | --- | --- | --- | --- | --- |
| [T91](T91.md) | Simplify development CI and document reusable adoption | High | Hard | #211 (consolidates #108/#118) | — |

- [T117](T117.md): prominent text commands and contrasting region ATTACK button.

- [T118](T118.md): Vite development dependency security patch (#276).

- [T119](T119.md): text-only action buttons and contextual Resume, without playback toolbar.

- [T120](T120.md): X dismisses informational notices and continues; troop choices still require Confirm.

- [T121](T121.md): numeric/effect card labels, three-second draw notice, and player-colour army counter.

- [T122](T122.md): atomic app-private Android snapshot primitive (#314), first bounded native durability slice of #286.

- [T123](T123.md): Min/Max draft troop shortcuts for capture and friendly movement (#316).

- [T124](T124.md): staged web0.3.0 candidate, milestone review and exact-byte Netlify publication (#318).

- [T125](T125.md): thicker sea endpoints, larger desktop tracker and rightmost transfer Confirm (#321).

- [T126](T126.md): fresh start countdown and transient centered turn/phase announcements (#322).

- [T127](T127.md): post-0.3 legacy goldens, pinned starting remainders and speed-preference cleanup (#325/#327/#329).

- [T128](T128.md): legal AI reserve routing across friendly regions, old-save guards and a 0.3.1 playtest (#320).

- [T129](T129.md): public strategic context and objective-free integer position facts (#343), foundation for #341.

- [T130](T130.md): bounded integer capture-risk intervals for current and future fronts (#345), after T129.

- [T131](T131.md): independent four-game baseline feasibility pilot for defense-favoring combat (#346/#340).

- [T132](T132.md): public-policy arena, frozen v0.3.1 comparator and deterministic research replay (#348).

- [T133](T133.md): experimental reinforcement/capture allocation candidate, arena-only comparison (#350), after T130/T132.

- [T134](T134.md): frozen-candidate development probe across map/seat/opponent cohorts (#352), with held-out seeds untouched.

- [T135](T135.md): experimental partial/lateral movement, future-front protection and unchanged allocation-v1 regression (#354).

- [T136](T136.md): bounded finite-budget attack-campaign terminal outcomes and exact probability/loss oracles (#356).

- [T137](T137.md): bounded attack-objective/stop candidate with joint terminal/counterattack scoring (#358).

- [T138](T138.md): full3×3 map/seat development feasibility and paired defender-tie comparison,with tactical candidate fixed (#360).

- [T139](T139.md): isolated,hashed tactical-AI playtest build and existing-save future-decision browser proof (#361).

- [T140](T140.md): isolated defender-tie comparison playtest with its own immutable research save identity (#363).

- [T141](T141.md): owner-authorized sole improved AI,with recorded-history and action-budget compatibility (#364).

- [T142](T142.md): immutable product defender preset,options transport and old-save compatibility (#365).
- [T143](T143.md): combat-only settings,defender default,Legacy alternative and results context (#366).
- [T144](T144.md): larger, more readable victory and elimination screen (#379).

- [T145](T145.md): restore attack when switching away from move (#382, 0.5.0).
- [T146](T146.md): readable production-center stars (#386, 0.5.0).
- [T147](T147.md): compact mobile icon commands (#385, 0.5.0).
- [T148](T148.md): viewport-contained launcher with start first (#384, 0.5.0).
- [T149](T149.md): 0.5.0 release preparation and acceptance gates (#391).

- [T150](T150.md): automatic world-event notice dismissal (#396).

- [T151](T151.md): illustrated player manual and current inline Help (#398).

- [T152](T152.md): persistent Icons/Text button choice and responsive action sizing (#401).

- [T153](T153.md): whole-card scrolling and visible focused settings on short-landscape launchers (#394), after T152.

- [T154](T154.md): 0.5.1 release preparation, exact-candidate CI archive verification and owner-launched milestone review (#404), after T150–T153.

- [T155](T155.md): reconcile setup-Help assertions and add a focused source regression guard for milestone MUST-FIX #408, after T154.

## 0.5.2 (#422)

[Bounded release contracts](../plans/release-0.5.2.md).

- [T156](T156.md): viewport-adaptive launcher (#413).

- [T157](T157.md): compact controls and two-personal-turn icon transition (#414/#415/#418/#420/#421), after T156.

- [T158](T158.md): persistent computer-turn speed (#416), after T157.

- [T159](T159.md): turn-widget size and hide controls (#417), after T158.

- [T160](T160.md): automatic region choice for ambiguous taps (#419), after T159.

- [T161](T161.md): 0.5.2 metadata, acceptance and exact CI candidate (#429), after T156–T160.

## 0.5.3 (#440)

[Bounded release contracts](../plans/release-0.5.3.md); owner decisions #441.

- [T162](T162.md): persistent bottom-left icon zoom controls and widget clearance (#435/#433), after T161.

- [T163](T163.md): compact constituent-card icon alternatives (#437), after T162.
- [T164](T164.md): clear friendly-move direction/default/Swap and no redundant banner (#436), after T163.
- [T165](T165.md): prominent new-game action after victory (#439), after T164.
- [T166](T166.md): 0.5.3 metadata, acceptance and exact CI candidate (#445), after T162–T165.

## Forward UI maintenance

- [T167](T167.md): package-derived top-right version and current illustrated manual (#454); selected End turn icon #452 remains separate.

## 0.5.4 (#457)

[Scope and bounded contracts](../plans/release-0.5.4.md); recorded choices #458.

- [T168](T168.md): selected End turn artwork and always-text primary result New game (#452/#456).
- [T169](T169.md): phone scoreboard and known Legacy result classification (#377/#376).
- [T170](T170.md): opposite-next-setting Help checks and corrected review rule citations (#374/#406).
- [T171](T171.md): 0.5.4 metadata, exact candidate and owner review gate.

## 0.5.5 (#465)

[Scope and bounded contracts](../plans/release-0.5.5.md).

- [T172](T172.md): fully visible and clickable player Help close control (#468).
- [T173](T173.md): repository and Releases links in Help/manual (#467).
- [T174](T174.md): Windows installer and portable executable (#466).
- [T175](T175.md): versioned web/Windows candidate, original artifacts and owner review gate (#472).

## 0.6.0 (milestone 6)

[Scope and contracts](../plans/release-0.6.md); owner decisions #480.

- [T176](T176.md): macroregions and landmasses in the core map model (#481).
- [T177](T177.md): Pangea generator (#482), after T176.
- [T178](T178.md): Continents generator (#483), after T177.
- [T179](T179.md): lore pools: real continents/countries/regions and fictional Atlantis (#484), after T176.
- [T180](T180.md): map type setting, seed-picked default and save identity (#485), after T177, T179.
- [T181](T181.md): land borders and thick macroregion borders on screen (#486), after T180.
- [T182](T182.md): computer values macroregions; arena check (#487), after T178, T180.
- [T183](T183.md): 0.6.0 Help, manual and candidate (#488), after T176–T182.

## 0.7.0 (milestone 7, parent #510)

[Scope and contracts](../plans/release-0.7.md); owner decisions #499.

- [T184](T184.md): Standard is today's computer, frozen as the yardstick (#500), first.
- [T185](T185.md): Hard candidate: leader check and threat response (#501), after T184.
- [T186](T186.md): Hard candidate: every attack planned, and card timing (#502), after T185.
- [T187](T187.md): Hard candidate: whole-turn lookahead (#503), after T186.
- [T188](T188.md): adopt Hard; Computer strength setting (#504), after T187.
- [T189](T189.md): Harder, if it separates from Hard (#505), after T188.
- [T190](T190.md): the forfeit rule as a setting (#506), after T188.
- [T191](T191.md): computers under the forfeit rule (#507), after T188, T190.
- [T192](T192.md): suggest trying other settings (#508), after T188, T190.
- [T193](T193.md): 0.7.0 Help, manual and candidate (#509), after T184–T188, T190–T192, T196.
- [T194](T194.md): Diagnose the Hard margins (#519), a parallel track for the rescope; after none, `hard-c3`'s row after T187.
- [T195](T195.md): Hard candidate: search over the whole turn with the engine (#520), after T187, T194.
- [T196](T196.md): computers attack under the forfeit rule (#529), after T191; before T193.

## 0.7.1 (Android)

The Android application moved from 0.7.0 to 0.7.1 (owner, 2026-12-25).

- [T197](T197.md): signed Android APK and a tag-triggered pre-release (#282), after T196.
- [T198](T198.md): durable Android saves (#286), after T197.
- [T199](T199.md): 0.7.1 Android release candidate, notes and acceptance (#539), after T197, T198.
- [T200](T200.md): 0.7.1 pre-release install notes reflect durable Android saves (#544), after T197, T198, T199.


## 0.7.2 (usability fixes, milestone 0.7.2)

[Scope and contracts](../plans/release-0.7.2.md).

- [T201](T201.md): one simple confirmation for New game (#547).
- [T202](T202.md): no-set cards phase never prompts Skip; manual Skip advances (#548).
- [T203](T203.md): landscape gives more space to the map (#549), after T204 for shared CSS/tests.
- [T204](T204.md): compact horizontal portrait player report and larger map (#550).
- [T205](T205.md): 0.7.2 version, notes, acceptance and milestone candidate (#551), after T201–T204.
- [T206](T206.md): fix 0.7.2 milestone review findings (#558–#562) (#564), after T201–T205.
- [T207](T207.md): slim portrait turn tracker after rc.1 owner feedback (#566), after T206.
- [T208](T208.md): the map takes the phone screen, and New game starts the game (#566), with T207.
- [T209](T209.md): the map takes the tablet screen too (#566), after T208.
- [T210](T210.md): New game never asks (#566), after T209.
- [T211](T211.md): Attack, Move and End turn are icons on phones and tablets (#566), with T210.
- [T212](T212.md): Fix the 0.7.2 exploratory UI findings (#571–#577) for 0.7.3.
