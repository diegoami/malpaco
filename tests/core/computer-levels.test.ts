import {describe,expect,it,vi} from 'vitest';
import { computerAction,computerView,decideLevelAction,decideTacticalAction,newGameFromOptions,validateGameOptions } from '../../src/core';
import { islandRules } from '../../src/core/state';
import * as core from '../../src/core';
import { defaultOptions } from '../../src/core/options';
import corpus from '../../fixtures/arena/standard-060.json';
import { smallSea } from './helpers';
import type {ComputerStrategicView} from '../../src/core/computer-view';

const LEVELS = ["Standard", "Hard", "Harder", "Normal"] as const;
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

  it("returns the recorded Standard action whichever level asks", () => {
    for (const row of corpus.cases.slice(0, 6)) {
      const view = row.view as ComputerStrategicView;
      for (const level of LEVELS) {
        expect(decideLevelAction(level, view), `${level} on ${row.name}`).toEqual(row.action);
        expect(decideLevelAction(level, view)).toEqual(decideTacticalAction(view));
      }
    }
  });

  it("computerAction picks the chooser by the seat's level", async () => {
    const seatLevels: readonly (readonly ("Standard" | "Hard" | "Harder" | "Normal")[])[] = [["Standard", "Standard", "Standard", "Standard"], ["Hard", "Harder", "Standard", "Normal"], ["Normal", "Normal", "Normal", "Normal"]];
    const decision = await import("../../src/core/computer");
    const spy = vi.spyOn(decision, "decideTacticalAction");
    try {
      for (const strengths of seatLevels) {
        const options = { ...defaultOptions(), islandRules: 1 as const, humanShare: 0, seats: [
          { kind: "computer" }, { kind: "computer" }, { kind: "computer" }, { kind: "computer" },
        ] as const, computerStrengths: strengths };
        const state = newGameFromOptions(smallSea(), islandRules(options), options, 7);
        spy.mockClear();
        const action = computerAction(state);
        expect(spy).toHaveBeenCalledTimes(1);
        expect(action).not.toBeNull();
        expect(action).toEqual(decideTacticalAction(computerView(state)));
      }
    } finally { spy.mockRestore(); }
  });
});
