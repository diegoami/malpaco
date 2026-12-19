# hard-c1 candidate semantics

T185's arena-only Hard candidate: Standard's composition plus the leader check and the threat
response (owner decisions #499, decision 3; #341 slices 1–3). Registered in
`tools/arena/policies.ts` as `hard-c1` with its parameters; nothing in the product changes, and
adoption is T188's, gated on the `strength` cohort.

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

2. **Standard's composition.** `decideTacticalAction` — allocation, then the offensive planner,
   then movement — unchanged. With no leader and no threat the candidate returns it exactly.
3. **Leader check.** When a leader exists (below) and it is not the mover: a pending raid
   targets the leader's largest adjacent country; otherwise a leader-targeting attack whose
   capture lower bound reaches `hard.leaderAttackOdds` (600_000) replaces Standard's choice.
   Standard already attacking the leader stands.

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
