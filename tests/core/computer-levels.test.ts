import {describe,expect,it,vi} from 'vitest';
import { apply,activePlayer,victoryRules,computerAction,computerView,decideLevelAction,decideTacticalAction,decideHardAction,hardCandidateOf,HARD_TABLE,newGameFromOptions,validateGameOptions } from '../../src/core';
import { serializeOptions,deserializeOptions } from '../../src/core/save';
import { createReferenceGame } from '../../src/core/reference-game';
import { referenceMap } from '../../src/core/reference-map';
import { deserializeVersionedMatch,serializeVersionedMatch,REFERENCE_MATCH_IDENTITY } from '../../src/core/match-save';
import { RECORDED, board, c, combat } from './recorded-attack-views';
import { avoidForfeit } from '../../src/core/computer-levels';
import { planTurn } from '../../src/core/computer-lookahead';
import { planOffensive } from '../../src/core/computer-offensive';
import { planOffensiveLarge } from '../../src/core/computer-campaign-large';
import { createArenaStart, scheduleArena } from '../../tools/arena/model';
import { forfeitIslandRules } from '../../src/core/combat-presets';
import { islandRules } from '../../src/core/state';
import * as core from '../../src/core';
import { defaultOptions } from '../../src/core/options';
import corpus from '../../fixtures/arena/standard-060.json';
import { smallSea } from './helpers';
import type {ComputerStrategicView} from '../../src/core/computer-view';
import type { Action } from '../../src/core/types';

const LEVELS = ["Standard", "Hard", "Harder", "Normal"] as const;
const STANDARD_LEVELS = ["Standard", "Harder", "Normal"] as const;
const islandOptions = () => ({ ...defaultOptions(), islandRules: 1 as const, humanShare: 0 });

describe("computer strength levels (T184)", () => {
  it("defaults new games to Standard on every computer seat", () => {
    expect(defaultOptions().computerStrengths).toEqual(["Standard", "Standard", "Standard"]);
    const options = defaultOptions();
    const state = newGameFromOptions(smallSea(), islandRules(islandOptions()), options, 0);
    expect(state.players.filter((p) => p.kind === "computer").map((p) => p.difficulty)).toEqual([
      "Standard", "Standard", "Standard",
    ]);
  });

  it("accepts Standard, Hard, Harder and the legacy Normal, and rejects Easy", () => {
    const base = defaultOptions();
    for (const strengths of [["Standard", "Hard", "Harder"], ["Normal", "Normal", "Normal"], ["Normal", "Hard", "Standard"]]) {
      expect(() => validateGameOptions({ ...base, computerStrengths: strengths })).not.toThrow();
    }
    for (const strengths of [["Easy", "Normal", "Normal"], ["Normal", "Easy", "Normal"], ["Normal", "Normal", "Easy"]]) {
      try {
        validateGameOptions({ ...base, computerStrengths: strengths });
        throw new Error(`should have rejected ${JSON.stringify(strengths)}`);
      } catch (error) {
        expect(error).toBeInstanceOf(core.OptionsError);
        expect((error as core.OptionsError).field).toBe(`computerStrengths[${strengths.indexOf("Easy")}]`);
      }
    }
  });

  it("changes no rule, die or card: every level builds the same rules identity", () => {
    const base = defaultOptions();
    const rules = LEVELS.map((level) => islandRules({ ...base, islandRules: 1 as const, computerStrengths: [level, level, level] }));
    for (const candidate of rules) expect(candidate).toEqual(rules[0]);
    expect(rules[0]!.combat).toEqual(rules[3]!.combat);
  });

  it("returns the recorded Standard action for Standard, the legacy Normal and Harder (still Standard's)", () => {
    for (const row of corpus.cases.slice(0, 6)) {
      const view = row.view as ComputerStrategicView;
      for (const level of STANDARD_LEVELS) {
        expect(decideLevelAction(level, view), `${level} on ${row.name}`).toEqual(row.action);
        expect(decideLevelAction(level, view)).toEqual(decideTacticalAction(view));
      }
    }
  });

  it("a Hard seat plays one of the table's candidates, in order, and a Standard seat plays Standard", () => {
    expect(HARD_TABLE).toEqual(["hard-c1", "hard-c2x", "hard-c3"]);
    // On recorded attack views the first Hard seat is hard-c1, the second hard-c2x, the third hard-c3
    // (then the table starts again); the three candidates do not all choose alike.
    let differ = 0;
    for (const view of RECORDED) {
      const chosen = [0, 1, 2, 3].map((seat) => decideLevelAction("Hard", view, seat));
      HARD_TABLE.forEach((level, i) => expect(chosen[i + 1]).toEqual(decideHardAction(view, level)));
      expect(chosen[0]).toEqual(chosen[3]);
      expect(decideLevelAction("Standard", view, 2)).toEqual(decideTacticalAction(view));
      if (new Set(chosen.slice(1, 4).map((a) => JSON.stringify(a))).size > 1) differ++;
    }
    expect(differ).toBeGreaterThan(0);
  });

  it("assigns the table by the seat's own index: seats 1, 2 and 3 are hard-c1, hard-c2x and hard-c3", () => {
    expect([0, 1, 2, 3, 4, 5].map(hardCandidateOf)).toEqual(["hard-c3", "hard-c1", "hard-c2x", "hard-c3", "hard-c1", "hard-c2x"]);
    expect(decideLevelAction("Hard", RECORDED[0]!)).toEqual(decideHardAction(RECORDED[0]!, "hard-c1"));
  });

  it("computerAction picks the chooser by the seat's level", () => {
    const seatLevels: readonly (readonly ("Standard" | "Hard" | "Harder" | "Normal")[])[] = [["Standard", "Standard", "Standard", "Standard"], ["Hard", "Harder", "Standard", "Normal"], ["Normal", "Normal", "Normal", "Normal"], ["Hard", "Hard", "Hard", "Hard"]];
    for (const strengths of seatLevels) {
      const options = { ...defaultOptions(), islandRules: 1 as const, humanShare: 0, seats: [
        { kind: "computer" }, { kind: "computer" }, { kind: "computer" }, { kind: "computer" },
      ] as const, computerStrengths: strengths };
      const state = newGameFromOptions(smallSea(), islandRules(options), options, 7);
      const mover = state.players[state.currentPlayer]!;
      const view = computerView(state);
      const action = computerAction(state);
      expect(action).not.toBeNull();
      expect(action).toEqual(decideLevelAction(mover.difficulty ?? "Standard", view, state.currentPlayer));
      if (mover.difficulty !== "Hard") expect(action).toEqual(decideTacticalAction(view));
    }
  });

  it("a kept game resumes with its Hard seats: the saved options rebuild the same table", () => {
    const options = { ...defaultOptions(), islandRules: 1 as const, humanShare: 0, seats: [
      { kind: "human" }, { kind: "computer" }, { kind: "computer" }, { kind: "computer" },
    ] as const, computerStrengths: ["Hard", "Hard", "Hard"] as const };
    const restored = deserializeOptions(serializeOptions(options));
    expect(restored.computerStrengths).toEqual(["Hard", "Hard", "Hard"]);
    const a = newGameFromOptions(smallSea(), islandRules(options), options, 11);
    const b = newGameFromOptions(smallSea(), islandRules(restored), restored, 11);
    expect(b.players.map((p) => p.difficulty)).toEqual(a.players.map((p) => p.difficulty));
    expect(computerAction(b)).toEqual(computerAction(a));
  });
  it("every real Hard mover plays its seat's candidate, and a saved match resumes with the same ones (T188 review R1)", async () => {
    const hard = await import("../../src/core/computer-hard");
    const spy = vi.spyOn(hard, "decideHardAction");
    try {
      const options = { ...defaultOptions(), seed: 5, seats: [{ kind: "computer" }, { kind: "computer" }, { kind: "computer" }, { kind: "computer" }] as const,
        computerStrengths: ["Hard", "Hard", "Hard", "Hard"] as const };
      const start = createReferenceGame(referenceMap, options, victoryRules(options));
      if (!start.ok) throw Error(start.errors.join());
      let s = start.state, restored = s;
      const seen = new Set<number>(), levels: string[] = [];
      for (let i = 0; i < 400; i++) {
        if (s.phase === "finished" || s.phase === "human-loss") break;
        const seat = s.currentPlayer;
        spy.mockClear();
        const chosen = computerAction(s);
        expect(chosen, `seat ${seat}`).not.toBeNull();
        // The dispatcher asked for exactly this seat's candidate (a constant seat would fail here).
        expect(spy.mock.calls.at(-1)![1], `seat ${seat}`).toBe(hardCandidateOf(seat));
        // The restored game, rebuilt from the saved match, decides the same with the same candidate.
        spy.mockClear();
        expect(computerAction(restored)).toEqual(chosen);
        expect(spy.mock.calls.at(-1)![1]).toBe(hardCandidateOf(seat));
        seen.add(seat); levels.push(hardCandidateOf(seat));
        const next = apply(s, chosen!);
        if (!next.ok) throw Error(next.error);
        s = next.state;
        if (i % 25 === 0) restored = deserializeVersionedMatch(serializeVersionedMatch(options, s.history, REFERENCE_MATCH_IDENTITY)).state;
        else { const r = apply(restored, chosen!); if (!r.ok) throw Error(r.error); restored = r.state; }
        expect(restored).toEqual(s);
      }
      expect([...seen].sort()).toEqual([0, 1, 2, 3]);
      expect(new Set(levels)).toEqual(new Set(["hard-c1", "hard-c2x", "hard-c3"]));
      expect(activePlayer(s)).not.toBeUndefined();
    } finally { spy.mockRestore(); }
  }, 60000);
});

describe("computers under the forfeit rule (T191)", () => {
  const ruleOn = (v: ComputerStrategicView, on = true): ComputerStrategicView =>
    ({ ...v, strategy: { ...v.strategy, combat: { ...v.strategy.combat, failurePenalty: on ? "forfeit" : "none" } } });
  // Every level a seat can hold: Standard, Normal and Harder decide as Standard; Hard is seat-chosen (seats 0..3 cover the table).
  const PLAYERS: [string, number][] = [["Standard", 1], ["Normal", 1], ["Harder", 1], ["Hard", 0], ["Hard", 1], ["Hard", 2], ["Hard", 3]];
  const lone = () => board([c("x", "me", 2, ["y"]), c("y", "other", 1, ["x"]), c("p", "other", 4, ["q"]), c("q", "L", 3, ["p"])]);
  const withSafe = () => board([c("x", "me", 2, ["y"]), c("y", "other", 1, ["x"]), c("z", "me", 6, ["w"]), c("w", "other", 1, ["z"]), c("q", "L", 3, [])]);
  const withThree = () => board([c("x", "me", 3, ["y"]), c("y", "other", 1, ["x"]), c("q", "L", 3, [])]);
  const from = (a: unknown) => (a as { kind: string; from?: string }).kind === "attack" ? (a as { from: string }).from : null;

  it("rule off: the plan's attack from two armies is returned untouched, at every level", () => {
    for (const [level, seat] of PLAYERS) {
      const v = ruleOn(lone(), false);
      const plain = level === "Hard" ? decideHardAction(v, hardCandidateOf(seat)) : decideTacticalAction(v);
      expect(from(plain), `${level}/${seat} plans the two-army attack`).toBe("x");
      expect(decideLevelAction(level as never, v, seat)).toEqual(plain);
    }
  });

  it("rule on: no level attacks from two armies; only that attack is left, so the turn ends", () => {
    for (const [level, seat] of PLAYERS) {
      const v = ruleOn(lone());
      expect(from(decideLevelAction(level as never, v, seat)), `${level}/${seat}`).not.toBe("x");
      expect(decideLevelAction(level as never, v, seat), `${level}/${seat}`).toEqual({ kind: "endTurn" });
    }
  });

  const raw = (level: string, seat: number, v: ComputerStrategicView) => (level === "Hard" ? decideHardAction(v, hardCandidateOf(seat)) : decideTacticalAction(v));

  it("rule on: with another attack available the seat plays a different one, not a stop", () => {
    let attacked = 0;
    for (const [level, seat] of PLAYERS) {
      const v = ruleOn(withSafe()), chosen = decideLevelAction(level as never, v, seat);
      expect(from(raw(level, seat, ruleOn(withSafe(), false))), `${level}/${seat} would attack from x or z`).not.toBeNull();
      expect(from(chosen), `${level}/${seat}`).not.toBe("x");
      if (from(chosen) === "z") attacked++;
    }
    expect(attacked).toBeGreaterThan(0);
  });

  it("rule on: the chooser is offered only attacks from three armies, and one it names anyway ends the turn", () => {
    // T196: from the first call. A chooser that takes the first pair offered is given z>w, not the two-army x>y.
    const v = ruleOn(board([c("x", "me", 2, ["y"]), c("y", "other", 1, ["x"]), c("z", "me", 4, ["w"]), c("w", "other", 3, ["z"]), c("q", "L", 3, [])]));
    const first = (view: ComputerStrategicView) => view.attackPairs[0] ?? { kind: "endTurn" as const };
    expect(from(first(v))).toBe("x");
    const offered: string[][] = [];
    expect(avoidForfeit(v, (view) => { offered.push(view.attackPairs.map((a) => `${a.from}>${a.to}`)); return first(view); })).toEqual({ kind: "attack", from: "z", to: "w" });
    expect(offered).toEqual([["z>w"]]); // one call, safe pairs only: not asked first with x>y and then again
    expect(avoidForfeit(v, () => ({ kind: "attack", from: "x", to: "y" }))).toEqual({ kind: "endTurn" });
    expect(decideLevelAction("Standard" as never, v, 1)).toEqual({ kind: "attack", from: "z", to: "w" });
  });

  it("rule on: three armies are not blocked: the level's own decision on the same view, and the rule is read from the view alone", () => {
    for (const [level, seat] of PLAYERS) {
      const on = ruleOn(withThree());
      expect(from(raw(level, seat, ruleOn(withThree(), false)))).toBe("x");
      expect(decideLevelAction(level as never, on, seat), `${level}/${seat}`).toEqual(raw(level, seat, on));
      if (level !== "Hard") expect(from(decideLevelAction(level as never, on, seat))).toBe("x");
    }
  });

  it("rule on: every recorded view, with each attack source set to two armies, never names a two-army attack", () => {
    let checked = 0;
    for (const base of RECORDED) for (const src of new Set(base.attackPairs.map((a) => a.from))) {
      const countries = base.countries.map((x) => (x.id === src ? { ...x, armies: 2 } : x));
      const v = ruleOn({ ...base, countries });
      for (const [level, seat] of PLAYERS) {
        const a = decideLevelAction(level as never, v, seat);
        if (from(a)) expect(countries.find((x) => x.id === from(a))!.armies, `${level}/${seat} from ${from(a)}`).not.toBe(2);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(30);
  });

  // T196 (#529): the position the PR #528 review found. Seed 2000, 46 regions, reroll ties, rule on:
  // the arena's first survey case after these fifteen commands, the third Hard candidate to move.
  const RECORDED_529: readonly Action[] = [
    { kind: "skipCards" }, { kind: "reinforce", province: "province_2", amount: 3 }, { kind: "endReinforcement" },
    { kind: "attack", from: "province_2", to: "province_23" }, { kind: "attack", from: "province_15", to: "province_43" }, { kind: "captureMove" },
    { kind: "attack", from: "province_19", to: "province_22" }, { kind: "attack", from: "province_2", to: "province_23" },
    { kind: "attack", from: "province_39", to: "province_36" }, { kind: "captureMove" }, { kind: "attack", from: "province_13", to: "province_14" },
    { kind: "endTurn" }, { kind: "skipCards" }, { kind: "reinforce", province: "province_18", amount: 3 }, { kind: "endReinforcement" },
  ];

  it("T196: on the recorded position hard-c3 attacks under the rule, from three armies or more", () => {
    const [first] = scheduleArena({ cohort: "survey", seeds: [2000], regions: [46], policies: ["standard-v1", "hard-c1", "hard-c2x", "hard-c3"], ties: ["reroll"], failedAttack: ["forfeit"] });
    const start = createArenaStart(first!);
    if (!start.ok) throw Error(start.errors.join());
    let s = start.state;
    for (const a of RECORDED_529) { const r = apply(s, a); if (!r.ok) throw Error(r.error); s = r.state; }
    const view = computerView(s);
    expect(view.strategy.combat.failurePenalty).toBe("forfeit");
    expect(hardCandidateOf(s.currentPlayer)).toBe("hard-c3");
    expect(view.attackPairs).toContainEqual({ kind: "attack", from: "province_18", to: "province_23" });
    const chosen = decideLevelAction("Hard", view, s.currentPlayer)!;
    expect(chosen.kind).toBe("attack");
    expect(view.countries.find((x) => x.id === from(chosen))!.armies).toBeGreaterThanOrEqual(3);
  });

  it("T196: hard-c3's whole-turn plan never names a two-army attack under the rule, so the seat keeps the safe one", () => {
    // Without the three-army minimum the plan's first attack is x>y from two armies; the guard then
    // drops it, asks again, gets it again (the plan reads the board, not the offered pairs) and ends the turn.
    const v = () => board([c("x", "me", 2, ["y"]), c("y", "other", 1, ["x"]), c("z", "me", 4, ["w"]), c("w", "other", 3, ["z"]), c("q", "L", 3, [])]);
    const off = planTurn(ruleOn(v(), false)), on = planTurn(ruleOn(v()));
    expect(off.ranked.map((r) => r.attack.from)).toContain("x");
    expect(on.ranked.map((r) => r.attack.from)).toEqual(["z"]);
    expect(on.ranked.flatMap((r) => r.plan).map((a) => a.from)).not.toContain("x");
    expect(decideLevelAction("Hard", ruleOn(v()), 3)).toEqual({ kind: "attack", from: "z", to: "w" });
  });

  it("T196: under the rule two-army pairs do not crowd a planner's shortlist into ending the turn", () => {
    // Seven two-armies-on-one pairs sort first: unfiltered they fill the six-pair shortlist with campaigns
    // that cannot be made, and a single-battle planner ends the turn with nine armies facing three.
    const cs = [0, 1, 2, 3, 4, 5, 6].flatMap((i) => [c(`x${i}`, "me", 2, [`y${i}`]), c(`y${i}`, "other", 1, [`x${i}`])]);
    const v = ruleOn(board([...cs, c("z", "me", 9, ["w"]), c("w", "other", 3, ["z"]), c("q", "L", 3, [])]));
    for (const plan of [planOffensive, planOffensiveLarge])
      expect(avoidForfeit(v, (view) => plan(view).action), plan.name).toEqual({ kind: "attack", from: "z", to: "w" });
    for (const [level, seat] of PLAYERS) expect(decideLevelAction(level as never, v, seat), `${level}/${seat}`).toEqual({ kind: "attack", from: "z", to: "w" });
  });

  it("rule off leaves the decision exactly the plan's, on every recorded view", () => {
    for (const v of RECORDED) {
      const off = ruleOn(v, false);
      expect(avoidForfeit(off, decideTacticalAction)).toEqual(decideTacticalAction(off));
      expect(decideLevelAction("Hard", off, 1)).toEqual(decideHardAction(off, "hard-c1"));
    }
    expect(combat.failurePenalty).not.toBe("forfeit");
  });

  it("a real all-computer game under the rule never attacks from two armies, finishes and replays", () => {
    const options = { ...defaultOptions(), seed: 3, islandRules: 1 as const, humanShare: 0, failedAttack: "forfeit" as const,
      seats: [{ kind: "computer" }, { kind: "computer" }, { kind: "computer" }, { kind: "computer" }] as const,
      computerStrengths: ["Standard", "Hard", "Standard", "Hard"] as const };
    const initial = newGameFromOptions(smallSea(), forfeitIslandRules(options), options, 3);
    expect(initial.rules.combat.failurePenalty).toBe("forfeit");
    let s = initial, attacks = 0;
    for (let i = 0; i < 20000 && s.phase !== "finished"; i++) {
      const view = computerView(s), action = computerAction(s)!;
      expect(action).not.toBeNull();
      if (action.kind === "attack") { attacks++; expect(view.countries.find((x) => x.id === action.from)!.armies).not.toBe(2); }
      const r = apply(s, action);
      if (!r.ok) throw Error(r.error);
      s = r.state;
    }
    expect(s.phase).toBe("finished");
    expect(attacks).toBeGreaterThan(0);
    expect(s.log.some((e) => e.event === "attack" && (e as { penalty?: boolean }).penalty)).toBe(false);
    let replay = initial;
    for (const a of s.history) { const r = apply(replay, a); if (!r.ok) throw Error(r.error); replay = r.state; }
    expect(replay).toEqual(s);
  }, 120000);
});
