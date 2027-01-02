# Public-policy research arena

This is host-only research tooling. T141 separately adopts the combined tactical
policy in the application; this registry keeps its frozen research controls. The registry contains the frozen `baseline-031` comparator
and two deliberately simple diagnostic controls, `hold-v1` and `largest-gap-v1`.
They are not personalities or ranked difficulty levels.

The opt-in `allocation-v1` experiment uses T133's reinforcement/capture planner,
with its named parameters recorded in the policy descriptor. Other phases and
explicit fallback use the frozen baseline. Its planner also participates in the adopted combined AI;
see [candidate semantics](../../docs/plans/allocation-candidate.md).

The opt-in `movement-v1` experiment adds partial/lateral/future-front movement
to allocation-v1, retaining frozen attacks/cards. The component profile remains a research control; see
[movement semantics](../../docs/plans/movement-candidate.md).

The opt-in `tactical-v1` experiment adds finite-budget campaign objectives and
stopping to allocation/movement; see [attack semantics](../../docs/plans/offensive-candidate.md).

`standard-v1` (T184) is not an experiment: it is the production Standard chooser
(`decideTacticalAction`), today's computer decision for decision, registered as the
yardstick level. Its provenance is the v0.6.0 source (`73093c3`) and the frozen public-decision
corpus in `fixtures/arena/standard-060.json`; Standard's decisions must not change. The
`strength` cohort (seeds 3000–3199) is the held-out cohort for the computer-level adoption
gates (#499 decision 2). `node tools/arena/report.mjs artifacts/RUN…` pools sharded run
directories into win rates with a clustered 95% interval by seed (`tools/arena/pool.ts`).

`frozen-031.ts` preserves the released decision/card/reserve logic from
`6e75ad9cff3529b3bb13d1dff31a336a86c64627`; it imports types, not current policy
helpers. Source provenance, a frozen public-decision corpus and the module's
digest live in `fixtures/arena/baseline-031.json`. Add a new version to change a
comparator; do not silently edit this version or reinterpret prior results.

## Run a reproducible cohort

Create a JSON config, for example under ignored `artifacts/T132/smoke.json`:

```json
{
  "cohort": "development",
  "seeds": [0],
  "regions": [46],
  "policies": ["baseline-031", "largest-gap-v1"],
  "ties": ["reroll"]
}
```

```sh
node tools/arena/run.mjs --config artifacts/T132/smoke.json --out artifacts/T132/smoke-proof
```

The output directory must be fresh and inside `artifacts/`. Development seeds
are 0–31; evaluation seeds are 1000–1031; survey seeds are 2000–2099; strength
seeds are 3000–3199. Supported sizes are 46/72/96, policy
rosters have 2–4 seats, and ties are `reroll` or `defender`. Default stopping caps
are 100 completed rounds and 20,000 actions; smaller positive `roundCap` and
`actionCap` values are explicit diagnostics, recorded in every case. Larger caps,
unknown configuration fields/policies and duplicate axes are rejected.

Map types (T182): an optional `"mapTypes": ["archipelago","continents","pangea"]`
axis builds Continents (generator 5) and Pangea (generator 4) boards as the product
does (lore names, macroregions whose entrances are land borders as well as sea
lanes); absent, every case is Archipelago with its pre-T182 shape and ID. The
`survey` cohort holds seeds 2000–2099 for 100-seed map-type surveys, paired across
map types and sizes. `"repeat": false` skips the reverse-order repeat pass to halve
a long survey's cost; it is part of the config hash, and every game's history is
still replayed and verified.

Failed-attack rule (T191): an optional `"failedAttack": ["off","forfeit"]` axis runs the
same matchup with and without the original rule (T190, C-CMB-09: a failed attack that leaves
one army forfeits the country and ends the turn). `forfeit` cases carry `failedAttack` in
their case ID and use rules ID `research-arena-*-forfeit-v1`; absent (or `off` only), every
case keeps its earlier shape and ID. Every registered policy plays through
`avoidForfeit` (`src/core/computer-levels.ts`): with the rule on no seat attacks from a country
with exactly two armies, the only attack that can forfeit; with it off the decision passes
through untouched.

Every distinct cyclic policy assignment runs with every first-player offset on
the same seeded deal. Identical policy rotations are deduplicated. First-player
rotation changes current player/round origin and recomputes the initial income;
the original deal's country-share compensation stays fixed. This is a declared
research transform, not a population sample of independent ordinary starts.

Rules use current geographic island/card/equal-army-budget constructors (on every map type) with
events Off in both arms. Only the selected tie treatment differs. Rules IDs are
explicit `research-arena-*` identities, outside product save factories. Divergent
rules/policies can consume different subsequent RNG draws despite paired starts.

Policies receive only a copied public view and their own hand. The host records
complete initial engine states for reproducibility; it never passes those states,
opponent policy identities, private enemy cards or streams to a policy.

## Evidence and interpretation

The runner retains the complete schedule before play, source/config/policy/bundle
hashes, initial states, accepted action histories and final-state/history hashes.
Policy fingerprints include the full declared source context, so candidate helpers
outside the registry are covered; the frozen comparator's original module digest
separately identifies its immutable decision logic.
Every scheduled refusal, exception, illegal attempt and unfinished outcome remains
in the outcome file. Illegal attempts are separate from accepted replay histories.
Accepted prefixes replay exactly even after a cutoff or policy error. Repeats run
in reverse schedule order, compare deterministic records and are stored separately.
Policy timing and total simulation/replay cost are separate, variable observations.

`summary.json` reports scheduled denominators and raw counts. A verified finished
result alone contributes a win; failures cannot become wins. Seat opportunities
count scheduled policy seats, including games that could not run. Self-play,
unequal policy multiplicities and different rule/map/cohort strata must not be
pooled into a strength percentage. Rotations/repeats are correlated, not additional
independent deals. The tool computes no statistical confidence or adoption target.
Use held-out seeds, multiple credible opponents, tactical counterexamples and
owner playtests before claiming a stronger policy or more interesting ruleset.

Checks: `npx vitest run tests/core/arena.test.ts`, `npx tsc --noEmit -p tools/arena`,
and the repository's build/types/unit/CI gates. T132/#348 is infrastructure for
#341/#340/#95; it does not fulfill their broader strategy/adoption contracts.

## Product demo matches

Run `MALPACO_DEMO_MATRIX=1 npx vitest run tests/ui/demo-game.test.ts --pool=threads --disableConsoleIntercept`
to play four seeds for every demo scenario. This uses the shipped AI dispatcher
with events enabled and the demo's 40-round limit. It checks for missing or illegal
actions, completion, and attacks from each policy. The report lists finish reasons,
wins and attacks in seat order (Standard, hard-c1, hard-c2x, hard-c3).
