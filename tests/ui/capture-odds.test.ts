import {describe, expect, it} from "vitest";
import {createGeographicGame} from "../../src/core/geographic-game";
import {defaultOptions} from "../../src/core/options";
import {DeterministicRng, resolve} from "../../src/core";
import type {GameState} from "../../src/core";
import {captureOdds, forfeitOdds, oddsLabel, oddsLine} from "../../src/ui/captureOdds";

const base = (() => {const r = createGeographicGame({...defaultOptions(), seed: 1994}); if (!r.ok) throw Error(r.errors.join(";")); return r.state;})();
const pair = (() => {const from = base.map.provinces.find(p => p.borders.length)!; return {from: from.id, to: from.borders[0]!};})();
const [mover, other] = base.players.map(p => p.id) as [string, string];
const withStacks = (a: number, d: number): GameState => ({...base, phase: "attack", armies: {...base.armies, [pair.from]: a, [pair.to]: d}, ownerOf: {...base.ownerOf, [pair.from]: mover, [pair.to]: other}});

/** Exchange by exchange: the attacker wins one with p; it stops at one army. */
function recurrence(a: number, d: number, p = 0.5): number {
  if (d === 0) return 1;
  if (a < 2) return 0;
  return p * recurrence(a, d - 1, p) + (1 - p) * recurrence(a - 1, d, p);
}

describe("capture odds if fought to the end (T82, R5)", () => {
  it("matches the exchange-by-exchange recurrence for the game's fair single-die exchanges", () => {
    for (let a = 1; a <= 12; a++) for (let d = 1; d <= 10; d++) expect(captureOdds(withStacks(a, d), pair.from, pair.to), `${a} v ${d}`).toBeCloseTo(recurrence(a, d), 12);
    expect(captureOdds(withStacks(2, 1), pair.from, pair.to)).toBe(0.5);
    expect(captureOdds(withStacks(1, 1), pair.from, pair.to)).toBe(0);
  });

  it("agrees with the engine's own dice over many fought battles", () => {
    const [a, d] = [6, 4];
    let captured = 0;
    const runs = 4000, rng = new DeterministicRng(81);
    for (let i = 0; i < runs; i++) {
      const state = structuredClone(withStacks(a, d));
      while (state.armies[pair.to]! > 0 && state.armies[pair.from]! >= 2) resolve(state, pair.from, pair.to, rng);
      if (state.ownerOf[pair.to] === mover) captured++;
    }
    expect(Math.abs(captured / runs - captureOdds(withStacks(a, d), pair.from, pair.to)!)).toBeLessThan(0.025);
  });

  it("labels as whole percents and never rounds an uncertain battle to 0% or 100%", () => {
    expect(oddsLabel(0.9134)).toBe("91%");
    expect(oddsLabel(0.999)).toBe("99%");
    expect(oddsLabel(0.001)).toBe("1%");
    expect(oddsLabel(1)).toBe("100%");
    expect(oddsLabel(0)).toBe("0%");
  });
});

describe("the odds line under the original failed-attack rule (T190)", () => {
  const under = (a: number, d: number, ties: "reroll" | "defender" = "reroll", failurePenalty: "forfeit" | "none" = "forfeit"): GameState => {
    const s = withStacks(a, d);
    return {...s, rules: {...s.rules, combat: {...s.rules.combat, ties, failurePenalty}}};
  };
  const source = base.map.provinces.find(p => p.id === pair.from)!.name;

  it("shows the capture chance and the chance of losing the source, fought to the end", () => {
    // Two armies stake the country on one exchange against one defender: even with rerolls, 15 of 36 when ties defend.
    expect(oddsLine(under(2, 1), pair.from, pair.to)).toBe(`Fought to the end: 50% capture, 50% lose ${source}`);
    expect(oddsLine(under(2, 1, "defender"), pair.from, pair.to)).toBe(`Fought to the end: 42% capture, 58% lose ${source}`);
    expect(oddsLine(under(3, 1), pair.from, pair.to)).toBe(`Fought to the end: 75% capture, 25% lose ${source}`);
  });

  it("agrees with forfeits the engine's own dice produce", () => {
    for (const ties of ["reroll", "defender"] as const) {
      const [a, d, runs] = [5, 3, 4000], rng = new DeterministicRng(82);
      let lost = 0;
      for (let i = 0; i < runs; i++) {
        const state = structuredClone(under(a, d, ties));
        while (state.ownerOf[pair.to] === other && state.ownerOf[pair.from] === mover) resolve(state, pair.from, pair.to, rng);
        if (state.ownerOf[pair.from] === other) lost++;
      }
      expect(Math.abs(lost / runs - forfeitOdds(under(a, d, ties), pair.from, pair.to)!), ties).toBeLessThan(0.025);
    }
  });

  it("always adds up to 100%, and says nothing without the rule or a legal attack", () => {
    for (let a = 2; a <= 12; a++) for (let d = 1; d <= 10; d++) {
      const [capture, lose] = [...oddsLine(under(a, d), pair.from, pair.to)!.matchAll(/(\d+)%/g)].map(m => Number(m[1]));
      expect(capture! + lose!, `${a} v ${d}`).toBe(100);
    }
    expect(oddsLine(under(5, 3, "reroll", "none"), pair.from, pair.to)).toBeNull();
    expect(forfeitOdds(under(5, 3, "reroll", "none"), pair.from, pair.to)).toBeNull();
    expect(forfeitOdds(under(1, 1), pair.from, pair.to)).toBe(0);
    expect(oddsLine(under(1, 1), pair.from, pair.to)).toBeNull();
  });
});
