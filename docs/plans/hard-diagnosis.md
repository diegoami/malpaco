# Hard: what the margins ask of the candidates (T194)

T194 (#519) answers three questions before any Hard target changes. The margins are owner decision
#499, decision 2: at least 60% of one-on-one games and 35% of four-seat games against Standard, each
with its 95% lower bound above even chance. Nothing here lowers or reinterprets them. Every run below
is on the development cohort (seeds 0–7, 46 regions, both tie rules), with the candidates as merged
and every run started from a clean tree. Rates are T184's clustered rates by seed
(`tools/arena/report.mjs`). Evidence: Drive `malpaco/T194/`; the heavy probe's CI run is noted below.

## 1. Each candidate directly against Standard

| Against `standard-v1` | One-on-one (64 games) | One against three (≈256 games) |
| --- | --- | --- |
| `hard-c1` | 57.8% [0.454, 0.702] | 24.0% [0.152, 0.329] |
| `hard-c2x` | 62.5% [0.457, 0.793] | 26.8% [0.168, 0.368] |
| `hard-c3` | 56.3% [0.466, 0.659] | 24.6% [0.192, 0.299] |

No candidate meets either margin. One-on-one, every rate lies between 56% and 63%, and no lower
bound clears 50%. In the four-seat game every candidate sits at an even share (24–27% against 25%),
about ten points short of 35%.

## 2. The ceiling: two probes against Standard

| Probe | One-on-one | One against three |
| --- | --- | --- |
| Dice foresight: `hard-c1` seeing the next exchange | **62.5% [0.546, 0.704]**, meets the margin | 21.5% [0.166, 0.264] |
| Heavy search: `hard-c3`, shortlists 8/4/2, 256 positions | 60.9% [0.429, 0.790] | 23.4% [0.172, 0.297] |

- **Dice foresight** (`tools/arena/oracle-run.mjs`) reads the game stream, so it is an instrument,
  never a candidate. Under island rules each exchange is one die against one die, and the stream
  decides the next exchange's result whichever attack is made. As specified (hold back and stop for
  the turn), the probe won 0 of 24 games, because the same losing exchange came back every turn. By
  the owner's choice, a losing exchange is instead burned from the largest stack, so foresight
  chooses only where a loss lands. That is worth about five points one-on-one and nothing in the
  four-seat game: 53–54% of all exchanges were burned.
- **Heavy search** (`probe-heavy-c3`, run on CI) values up to 256 boards a decision, eight times
  T187's budget; the evaluator-cell budget was scaled up with it. It moves neither rate: 60.9% and
  23.4%, against `hard-c3`'s 56.3% and 24.6%.

**Answer.** One-on-one, 60% is within reach of decisions this family already makes. `hard-c2x`
reaches it as a point rate, and dice foresight clears the lower bound too. In the four-seat game no
lever moved the rate: neither better attack choices (c1 → c2x → c3), nor an eight-fold search, nor
knowing the dice. Every line stays within noise of 25%. I am about 85% sure that 35% against three
Standards is out of reach of decisions built on this composition (allocation, campaign attacks,
movement). Untried: modelling the opponents' replies, which no probe here searches, and play that
targets the weakest opponent.

## 3. What the samples can resolve

| Setting | Spread of per-seed rates | 95% half-width, 8 seeds | Same, 200 seeds (`strength`) |
| --- | --- | --- | --- |
| One-on-one | 0.09–0.20 | ±0.08 to ±0.17 | ±0.013 to ±0.028 |
| One against three | 0.06–0.12 | ±0.05 to ±0.10 | ±0.008 to ±0.017 |

- A development run (8 seeds) shows a level above even chance only if its true rate is about 67%
  one-on-one or 39% in the four-seat game. Development runs cannot separate the candidates from
  each other or from the margins.
- At 200 seeds the lower-bound condition is almost free: 3–32 seeds would show the margin itself
  above even chance with 80% power. The gate then reduces to the point rate. A level whose true
  rate equals the margin passes half the time; one 2 points above passes about 97–99% of the time,
  2 points below 1–3%.

## For the owner's choice

The choice is the owner's: keep the margins and invest (T195, #520), reset the target, or ship 0.7.0
without Hard. The diagnosis bears on each:

- **Keep the margins and invest.** T195 would have to lift the four-seat rate by about 10 points,
  where an eight-fold search moved it by −1.
- **Reset the target.** The one-on-one margin is close: a `strength` run of `hard-c2x` (about ±0.03)
  would settle whether it holds 60%.
- **Ship without Hard.** Nothing measured here argues against it.

Decision time per move, as a ratio to Standard's in the same runs: `hard-c1` 0.97–1.36, `hard-c2x`
0.98–1.14, `hard-c3` 0.61–0.76, well within the ten-times bound.

*Notes.* The four-seat direct runs and the probes used `repeat: false` (every history still
replayed). The heavy probe ran on GitHub Actions (`.github/workflows/arena.yml`, run 50615555999).
Its records are Actions artifacts until 2027-01-03, and its pooled rates come from the jobs'
per-seed digests. Drive has no copy yet: the repository lacks the `MALPACO_RCLONE_TOKEN` Actions
secret. `hard-c3`'s four-seat seeds 4–7 ran after its default-preserving parameter (`fd00195`); seed
3, rerun at that head, reproduced its 32 records exactly.
