# Hard candidate semantics: hard-c1, hard-c2, hard-c2x, hard-c3, hard-c4

Arena-only Hard candidates, each the one before plus a behaviour (owner decisions #499, decision
3; #341 slices 1–4). Registered in `tools/arena/policies.ts` with their parameters; nothing in the
product changes, and adoption is T188's, gated on the `strength` cohort.

- `hard-c1` (T185): Standard's composition plus the leader check and the threat response.
- `hard-c2` (T186): `hard-c1` plus card timing ("hard-c2: card timing" below).
- `hard-c2x` (T186): `hard-c2` plus every attack planned ("hard-c2x: every attack planned").
- `hard-c3` (T187): `hard-c2` plus a bounded look at the whole turn ("hard-c3: whole-turn
  lookahead"), in place of the single-battle attack planners.

`planHardAction(view, level)` is the one plan; `decideHardAction(view)` is `hard-c1`'s chooser.

## Composition

`decideHardAction` (`src/core/computer-hard.ts`):

1. **Threat response.** If any owned country is threatened — an adjacent enemy stack's exact
   capture-probability lower bound (computer-risk's one-source tactic model, evaluated from the
   enemy's side) is at least `hard.threatTolerance` (500_000 of 1_000_000) — answer the worst
   threat (highest bound, then the larger stack, then id) with one of two answers: reinforce
   the threatened country with the whole pool in the reinforce phase; in the attack phase attack
   the threatening stack when an owned stack's capture lower bound against it reaches
   `hard.threatAttackOdds` (600_000). Without an available answer the candidate falls through
   to Standard. A pending discard, raid or capture is resolved first: the threat response waits.
2. **Standard's composition.** `decideTacticalAction` — allocation, then the offensive planner,
   then movement — unchanged. With no leader and no threat the candidate returns it exactly.
3. **Leader check.** When a leader exists (below) and it is not the mover: a pending raid
   targets the leader's largest adjacent country; otherwise a leader-targeting attack whose
   capture lower bound reaches `hard.leaderAttackOdds` (600_000) replaces Standard's choice.
   Standard already attacking the leader stands.

## Why the threat response does not move armies

The task's first draft named a third answer, "move toward it". It was removed in T185's review
(R1, owner decision). A friendly move is legal only in the attack phase, where committing it ends
the turn (`movement.ts`, `rules.ts`); the `redeploy` phase is unreachable under the product rules
(`failurePenalty: 'none'`) and lists no move pairs in any case. Standard's movement planner
(`computer-positioning.ts`) already makes the end-of-turn transfer into a threatened country when
that helps by its measure, which weighs two-hop exposure and enemy income. A transfer of the
candidate's own — bounded to the turns Standard would otherwise end, so no attack or transfer of
Standard's is replaced, and to transfers that lower the worst bound — was instrumented on
development seeds 0–1 (16 duel and 64 melee games, 17 325 `hard-c1` decisions, evidence in
`artifacts/T185/instrument/` on Drive): it fired three times, once with the mover already at the
35-country domination target and once from a seat down to four countries; the third was counted,
not recorded. Standard's own seats show the same shape (569 attack-phase end-of-turn decisions
with a threat standing in the melee games, 95 with an adjacent stack). A transfer that must
actually answer — the stack can no longer take the country, and nothing is worse afterwards —
never qualified. So the answer was deleted rather than kept idle or loosened into marginal moves;
defending with the turn's move belongs to whole-turn planning (T186/T187), where that planner lives.

## Leader check

`src/core/computer-leader.ts`: a seat is a leader when it holds at least `hard.leaderCountries`
(28) countries, or at least `hard.leaderAdjusted` (22) with at least `hard.leaderRatio` (1.5)
times the next largest count — the design's numbers (computer.md "The leader check", A5/A16),
stated on plain counts because the deal's handicap transfer is 0 in the product. On 72- and
96-region maps both counts scale with the domination target: 43/34 at 72, 58/45 at 96.
[designed] The scaling factor is the map's target over the 46-region target (35), rounded;
with domination off, the country count over 46. Public counts only — the view has no seat-kind
field, so a human leader is judged exactly like a computer leader.

## Threat response

`src/core/computer-threat.ts`: every (enemy stack, owned neighbour) pair is evaluated
individually with `estimateCapturePath` — never summed, per #341 slice 1 — and a threat is
recorded when the capture lower bound reaches the tolerance. [designed] The tolerance is half
the capture scale, matching the offensive planner's exposure tolerance; the answering and
leader odds floors sit above it so an answer never trades a sure loss for a coin flip. Dev
seeds 0–7 may tune the floors (T185 hazards); the `strength` cohort stays untouched until T188.

Known limit (T185 review R8): a pair whose bound the model cannot compute within its cell budget
(`unknown`, which never means zero probability) is not counted as a threat. Measured on the
development seeds by the reviewer: 139 of 52 946 (enemy stack, owned neighbour) pairs in 16 duel
games, every one with the enemy stack larger than the garrison; none in 32 melee games. Standard's
planners share the cell cap, so this is a common blind spot rather than a new one; T186/T187 own
the decision on it.

## What hard-c1 is not

No extra armies, cards or dice (owner decision 5); no rule change; no hidden information: the
three modules read the public view only (`countries`, `strategy`, phase flags), and
`computer-view.ts` gained no fields.

## hard-c2: card timing (T186)

`src/core/computer-cards-plan.ts` (computer.md "Cards", A7 and A10). In the cards phase
`planCards` values every set the hand makes in the armies it is worth this turn and trades the
best allowed one; with none allowed, `skipCards` keeps the cards. On equal values: an army set
first (it never grows), then the Surge, a Raid last.

- **Army sets** (Anchor 5, Compass 8, Lantern 15) are always tradeable.
- **The Surge set** is worth the turn's income. It is tradeable when the income is at least
  `cards.surgeIncome` (8), or the hand holds `cards.surgeHand` (4) or more cards, or the plan
  needs the doubled pool: on the plan's board, an attack pair whose capture upper bound is below
  `cards.attackThreshold` (600_000, Normal's 0.60) but whose lower bound reaches it once the
  income is added once more to the same source. The three conditions are computer.md's; its
  fourth (the doubled pool completing an island or reaching domination) is approximated by that
  poor-to-good test, and its Squall condition (the Squall in a draw pile of 15 or fewer) is not
  implemented: the view carries only the top of the discard pile.
- **The Raid set** is tradeable when a target is worth it. `planned` is computer.md's
  raid-then-attack combination: an enemy stack of two or more next to one of my stacks on the
  plan's board is a poor battle today (capture upper bound below the threshold, whether or not I
  could attack it) and a good one once the raid leaves its expected stack (the lower bound at
  it). The target of the plan's first attack comes first among those, else the stack whose raid
  removes most in expectation. `leader` is a leader's largest stack with at least
  `cards.raidMinStack` (8) armies, when no battle qualifies. A raid leaves a stack uniform in
  1..floor(armies/2) (`raid.ts`); [designed] the expected stack is judged rounded up to whole
  armies. The set's value is the armies the raid removes in expectation, less the chance a
  Shield cancels it: computer.md's model on public counts, 1 - C(u-s,h)/C(u,h) for u unseen
  cards, s unseen Shields and h cards in the target's hand. [designed]
  `cards.raidMinUnshielded` (500_000): a raid shielded more often than not is not worth a set.
  Searched: the design lowers a raid's value by the Shield chance but states no floor; half
  keeps the trade honest while the estimate is coarse, since Shields buried in the discard pile
  still count as unseen.
- **The plan** is what the seat would do with the turn if it kept its cards: Standard's placement
  of the pool (`planAllocation`, step by step, until the pool is placed or the planner stops
  placing), then on that board — with the attack pairs and the legal moves the attack phase
  would list — the offensive planner's first action. An attack is the plan's first attack; a
  reasoned stop (the planner ends the turn or moves) means none, since Standard's composition
  does not then play the script's attack; only when the planner gives up does the script's first
  attack stand in. With a pending raid, `raidTargetFor` names the plan's target, else T185's
  leader rule (the leader's largest adjacent country), else the script's.

Known limits: no Squall condition; no hand-room rule for a Raid set that finds no target
(computer.md keeps it "unless the hand needs the room"); the plan's placement is Standard's, not
the doubled pool's; the expected stack is rounded up, so a battle is called good only against a
slightly larger stack than the raid leaves in expectation.

## hard-c2x: every attack planned (T186)

`src/core/computer-campaign-large.ts` (#373, #362; #341 slice 4). Standard, `hard-c1` and
`hard-c2` play the frozen script's attack whenever `planOffensive` stops on its work budget: #373
measured that at 59-75% of attack decisions in four-seat games, and it is 27.5% in development
duels (seeds 0-2). The campaign model's own cap cannot be reached under the product's exchange
budget (at most the province count per turn, so at most 97x97 cells): the stop comes from
evaluating one board per terminal board.

`hard-c2x`'s offensive step is `planOffensive`'s choice when it decides; where its reason is
`budget`, `planOffensiveLarge` ranks the same shortlist (same ordering, stop value and utility
constants) under larger declared limits ([designed] `large.maxPositions` 64 against 256,
`large.modelCellBudget` 4_194_304 against 1_048_576) with a two-board summary per campaign:
captured and not captured, each on the board the branch leaves in expectation (losses at their
conditional expectation, the engine's default move-in), weighted by the exact capture bounds; the
expected casualties stay exact. It returns a ranked attack (`candidate`), the turn's stop action
when no attack has positive expected gain (`stop`), or gives up (`budget` or `unsupported`: the
script then plays). Its utility is an estimate where `planOffensive`'s is a bound: the exposure of
an expected board is not the expected exposure. The choice between an attack and stopping is made
on that estimate: a "reasoned stop" is a decision of the estimate, as a ranked attack is.

## hard-c3: whole-turn lookahead (T187)

`src/core/computer-lookahead.ts` (computer.md "Difficulty levels": Hard foresees "the whole
turn: a chain of battles ... and the board it leaves"; owner decision 4). `hard-c3` is `hard-c2`
with its offensive step replaced: on every free attack-phase decision that has a stronger stack
to attack with, `planTurn` looks at the whole turn instead of one battle.

- **Plans.** Up to `lookahead.maxAttacks` (3) attacks in order, each made only if the one before
  captured, then the script's end-of-turn transfer. A failed battle ends the plan. The first
  attack is one of the shortlist (`lookahead.shortlist`, 4, 2 and 1 at depths 1, 2 and 3) of
  `planOffensive`'s ordering: elimination, within the exchange budget, income swing, weakest
  target, strongest source, ids.
- **Value.** Each battle is an exact campaign (`computer-campaign.ts`). Its two branches carry
  their probability and, conditional on the branch, their expected losses and casualties; the
  board each leaf leaves is scored by the shared exposure evaluator (land, income and exposure,
  `planOffensive`'s `value()`), less the value of stopping (the turn's stop action, as
  `planOffensive` values it). Everything is summed in outward-rounded integers, so a plan's gain
  is an interval over the battles' bounds. The first attack whose best plan has the highest
  chance of already holding the domination target, then the highest lower bound, is chosen; a
  plan is played only if its lower bound (or winning chance) is positive, otherwise the turn's
  stop action stands: a reasoned stop.
- **Exchanges.** One attack action is exactly one exchange (one army lost by the loser), so a
  battle spends its casualties from the turn's exchange budget (`attackBudget`, the province
  count) before the next one starts. A continuation is searched from the exchanges its branch
  left: a captured branch has spent the target's armies and its expected own losses, rounded up,
  so it never receives more than were left; a plan with none left ends there (T187 review R1).
- **A won board is terminal.** A captured board that holds the domination target (or every
  country) is a leaf: its weight is the chance of the win, and no later battle is searched from
  it, so a failed later battle cannot drop a win already earned (T187 review R2).
- **Budget** [designed]. With shortlists 4, 2 and 1 a full tree values at most 29 boards (28
  leaves and the stop board), so `lookahead.maxPositions` (32) is a ceiling the tree cannot
  outgrow; `lookahead.modelCellBudget` (2 097 152 evaluator cells) is the limit that binds on
  large boards. A leaf that cannot be valued counts as the stop value. The stop action comes from
  Standard's movement planner, with its own declared budget, and is reported separately.
- **Purity.** The plan reads the public view only, models the dice by the campaign model's
  probabilities, never touches a game stream, and does not search the other seats' replies: the
  same view gives the same decision.

Known limits: each battle is judged at its branches' expected losses (an estimate where a
per-terminal figure would be a bound); a capture is assumed to move in all but one army (the
engine's default; under the capture-choice rules the allocation planner may choose less); the
move after the attacks is the script's reserve transfer in the plan's value, while in play
Standard's movement planner makes it. The stop decision is made on the plan's lower bound; no
witness separates the lower from the upper bound, nor a plan that values the failed battle's
board and the end-of-turn move from one that does not, because plan intervals on real boards are
narrow: these three are stated, not pinned.


## hard-c4: the opponents' replies (T195)

`hard-c4` is `hard-c3` with a model of the opponents' replies. T187's lookahead scores the board a
plan leaves by land and income less the worst single capture threat; T194 named the opponents'
replies as untried (`docs/plans/hard-diagnosis.md`). The task's first slice (amended 2026-12-20 on
the owner's request) adds that model; placing the income and the move in the search is a later
slice, only if this one lifts the four-seat rate. Arena-only; adoption is T188's.

- **The reply model** (`src/core/computer-search.ts`, `replyCost`). On each board the lookahead
  values, every opponent seat, in turn order, gets one attack: over every country it owns with
  armies (plus its income on that stack, the exposure evaluator's all-on-one-source hypothesis)
  and every enemy country it borders and out-numbers, the one with the highest expected value to
  itself: the exact campaign's capture chance (the middle of its bounds) times what the country is
  worth to it (land, income swing over the horizon, an elimination: the lookahead's constants).
  The plan pays that attack's expected loss only when its target is ours. An opponent with a
  better target elsewhere does not hit us; two weak countries of ours next to one stack cost one
  attack, not two; different opponents' replies add.
- **Hook.** `planTurn` takes an optional `boardCost`, charged after the exposure term and counted
  in the decision's evaluator cells. It is told the cells left and refuses an uncached campaign it
  has no cells for (the lookahead's own reserve); at weight zero it does no work. It is never asked
  about a board that holds the domination target: that is a won game and no seat replies to it
  (T195 review R1; the exposure evaluator treats it as terminal too). Without the hook `planTurn`
  is T187's, decision for decision (the lookahead tests and the weight-0 test, also under a 315 000
  cell limit, R2).
- **`search.replyPercent`** [designed] = 100: the cost's weight against the rest of the board's
  value. Searched: computer.md gives no opponent model; 100 is the unweighted value, and the
  report lists every other weight tried on the development seeds, never on `strength`.
- **Known limits.** The decision is the same when the draw and discard piles' sizes change, as long
  as one card remains in them: the inherited first-card bonus reads whether a capture earns a card,
  so both piles empty is a different position (a synthetic edge; the arena's deck never reaches
  it). A leaf the reply model cannot value counts as the stop value; no witness separates that
  from the alternatives, so it is stated, not pinned. Replies are independent: one does not change the board the next opponent sees,
  a country may be lost to two, and an opponent is assumed to play its highest-value attack, which
  Standard's planner may not; no reply to the leader check or the card plan; income is not
  placed jointly with the battles.

Measured on the development seeds at the reworked head (T195 report; Drive `T195/`), eight seeds:
`hard-c4` against `hard-c3` 26 of 64 one-on-one (40.6%, [0.298, 0.514]) and 55 of 253 four-seat
(21.7%, [0.156, 0.278]); against Standard 31 of 64 (48.4%, [0.381, 0.588]) and 54 of 255 (21.2%,
[0.136, 0.288]), where `hard-c3` reached 56.3% and 24.6% (T194). Weights tried against Standard
(`probe-c4-r25`, `probe-c4-r300`): 25%: 46.9% and 23.4%; 300%: 33.3% and 23.1%. The tested
configuration showed no improvement over `hard-c3` on these development seeds, at any of the three
weights; the two other weights ran against Standard only, so their comparison with `hard-c3` is
indirect, and eight seeds cannot settle small effects. The first measurement, before the review's R1
fix, gave the same rates: the fix changed play in 36 of 64 shards and left 7 of the 8 pooled counts
as they were. The recommendation is to leave it out of Hard.
