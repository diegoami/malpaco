# Hard candidate semantics: hard-c1, hard-c2, hard-c2x

Arena-only Hard candidates, each the one before plus a behaviour (owner decisions #499, decision
3; #341 slices 1–4). Registered in `tools/arena/policies.ts` with their parameters; nothing in the
product changes, and adoption is T188's, gated on the `strength` cohort.

- `hard-c1` (T185): Standard's composition plus the leader check and the threat response.
- `hard-c2` (T186): `hard-c1` plus card timing ("hard-c2: card timing" below).
- `hard-c2x` (T186): `hard-c2` plus every attack planned ("hard-c2x: every attack planned").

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

