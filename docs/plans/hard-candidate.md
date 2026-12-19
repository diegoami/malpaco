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
   threat (highest bound, then the larger stack, then id): reinforce the threatened country with
   the whole pool in the reinforce phase; in the attack phase attack the threatening stack when
   an owned stack's capture lower bound against it reaches `hard.threatAttackOdds` (600_000);
   otherwise walk an adjacent owned stack into the threatened country during an attack or
   redeploy phase. Without an available answer the candidate falls through.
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

## What hard-c1 is not

No extra armies, cards or dice (owner decision 5); no rule change; no hidden information: the
three modules read the public view only (`countries`, `strategy`, phase flags), and
`computer-view.ts` gained no fields.
