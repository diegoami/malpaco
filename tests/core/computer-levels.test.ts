import {describe,expect,it,vi} from 'vitest';
import { computerAction,computerView,decideLevelAction,decideTacticalAction,decideHardAction,hardCandidateOf,HARD_TABLE,newGameFromOptions,validateGameOptions } from '../../src/core';
import { serializeOptions,deserializeOptions } from '../../src/core/save';
import { RECORDED } from './recorded-attack-views';
import { islandRules } from '../../src/core/state';
import * as core from '../../src/core';
import { defaultOptions } from '../../src/core/options';
import corpus from '../../fixtures/arena/standard-060.json';
import { smallSea } from './helpers';
import type {ComputerStrategicView} from '../../src/core/computer-view';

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
});
