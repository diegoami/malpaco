import { describe, expect, it } from "vitest";
import {
  entryCount,
  entryCounts,
  islandIncome,
  landmassErrors,
  macroregionBonus,
  mapErrors,
  parseMap,
} from "../../src/core";
import { checkEasyBonusesConcentrated, checkFortress, checkRemoteOrHub } from "../../src/core/board-fairness";
import type { GameMap, GameState } from "../../src/core";
import { readMapJson, smallSea } from "./helpers";

// T176: macroregions and landmasses in the core map model (owner decisions #480).
//
// A hand-built two-landmass map, as map JSON:
//   landmass "west": macroregions alpha (a1, a2) and beta (b1, b2);
//                    land border a2-b1 crosses the macroregions.
//   landmass "east": macroregion gamma (g1, g2).
//   sea lane b2-g1 joins the landmasses.
type Json = any;
const square = (x: number) => [[x, 0], [x + 1, 0], [x + 1, 1]];
function province(id: string, island: string, borders: string[], seaLanes: string[], x: number): Json {
  return { id, name: id, island, borders, sea_lanes: seaLanes, polygon: square(x), label_at: [x, 0] };
}
function twoLandmassJson(): Json {
  return {
    schema: 1,
    id: "two-landmasses",
    name: "Two landmasses",
    bounds: { x: 0, y: 0, width: 10, height: 2 },
    provinces: [
      province("a1", "alpha", ["a2"], [], 0),
      province("a2", "alpha", ["a1", "b1"], [], 1),
      province("b1", "beta", ["b2", "a2"], [], 2),
      province("b2", "beta", ["b1"], ["g1"], 3),
      province("g1", "gamma", ["g2"], ["b2"], 5),
      province("g2", "gamma", ["g1"], [], 6),
    ],
    islands: [
      { id: "alpha", name: "Alpha", bonus: 2, provinces: ["a1", "a2"], landmass: "west" },
      { id: "beta", name: "Beta", bonus: 2, provinces: ["b1", "b2"], landmass: "west" },
      { id: "gamma", name: "Gamma", bonus: 2, provinces: ["g1", "g2"], landmass: "east" },
    ],
    landmasses: [
      { id: "west", name: "West", macroregions: ["alpha", "beta"] },
      { id: "east", name: "East", macroregions: ["gamma"] },
    ],
  };
}
function parsed(change: (m: Json) => void = () => {}) {
  const m = twoLandmassJson();
  change(m);
  return parseMap(m);
}
function twoLandmassMap(): GameMap {
  const r = parsed();
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.map;
}
const errorsOf = (r: ReturnType<typeof parseMap>) => (r.ok ? "" : r.errors.join("\n"));
const link = (m: Json, kind: "borders" | "sea_lanes", a: string, b: string) => {
  m.provinces.find((p: Json) => p.id === a)[kind].push(b);
  m.provinces.find((p: Json) => p.id === b)[kind].push(a);
};

describe("a two-landmass map", () => {
  it("validates, with landmasses on the map and on each macroregion", () => {
    const r = parsed();
    expect(errorsOf(r)).toBe("");
    expect(r.ok).toBe(true);
    const map = twoLandmassMap();
    expect(map.landmasses).toEqual([
      { id: "west", name: "West", macroregions: ["alpha", "beta"] },
      { id: "east", name: "East", macroregions: ["gamma"] },
    ]);
    expect(map.islands.map((i) => i.landmass)).toEqual(["west", "west", "east"]);
    expect(mapErrors(map)).toEqual([]);
  });

  it("rejects a land border across landmasses", () => {
    const r = parsed((m) => link(m, "borders", "a1", "g2"));
    expect(r.ok).toBe(false);
    expect(errorsOf(r)).toContain("border 'a1' -> 'g2' crosses from landmass 'west' to 'east'");
  });

  it("rejects a sea lane inside one landmass, across or within a macroregion", () => {
    const across = parsed((m) => link(m, "sea_lanes", "a1", "b2"));
    expect(across.ok).toBe(false);
    expect(errorsOf(across)).toContain("sea lane 'a1' -> 'b2' stays on landmass 'west'");
    const within = parsed((m) => link(m, "sea_lanes", "g1", "g2"));
    expect(within.ok).toBe(false);
    expect(errorsOf(within)).toContain("sea lane 'g1' -> 'g2' stays on landmass 'east'");
  });

  it("islandIncome pays a complete macroregion and nothing for a whole landmass beyond its macroregions", () => {
    const map = twoLandmassMap();
    const state = (owners: Record<string, string>) => ({ map, ownerOf: owners }) as unknown as GameState;
    const oneMacroregion = islandIncome(state({ a1: "blue", a2: "blue", b1: "red", b2: "red", g1: "red", g2: "red" }), "blue");
    expect(oneMacroregion).toMatchObject({ total: 2, count: 1 });
    expect(oneMacroregion.islands.map((i) => i.id)).toEqual(["alpha"]);
    const partial = islandIncome(state({ a1: "blue", a2: "red", b1: "red", b2: "red", g1: "red", g2: "red" }), "blue");
    expect(partial).toMatchObject({ total: 0, count: 0 });
    const wholeWest = islandIncome(state({ a1: "blue", a2: "blue", b1: "blue", b2: "blue", g1: "red", g2: "red" }), "blue");
    expect(wholeWest.islands.map((i) => i.id)).toEqual(["alpha", "beta"]);
    expect(wholeWest.total).toBe(2 + 2);
  });
});

describe("landmass membership", () => {
  it("rejects a macroregion on two landmasses, on none, or naming another landmass", () => {
    const twice = parsed((m) => m.landmasses[1].macroregions.push("beta"));
    expect(errorsOf(twice)).toContain("macroregion 'beta' is listed by landmass 'west' and 'east'");
    const none = parsed((m) => {
      m.landmasses[1].macroregions = [];
      delete m.islands[2].landmass;
    });
    expect(errorsOf(none)).toContain("macroregion 'gamma' names no landmass");
    expect(errorsOf(none)).toContain("landmass 'east' has no macroregions");
    const mismatch = parsed((m) => (m.islands[0].landmass = "east"));
    expect(errorsOf(mismatch)).toContain("macroregion 'alpha' is listed by landmass 'west' but names 'east'");
    const unknown = parsed((m) => m.landmasses[0].macroregions.push("delta"));
    expect(errorsOf(unknown)).toContain("landmass 'west' lists unknown macroregion 'delta'");
  });

  it("rejects duplicate landmass ids and unexpected landmass keys", () => {
    expect(errorsOf(parsed((m) => (m.landmasses[1].id = "west")))).toContain("duplicate landmass id 'west'");
    expect(errorsOf(parsed((m) => (m.landmasses[0].bonus = 5)))).toContain("landmass has unexpected key 'bonus'");
  });
});

describe("maps without landmasses keep the island rules", () => {
  it("still rejects a land border across islands and a sea lane within one", () => {
    const strip = (m: Json) => {
      delete m.landmasses;
      for (const i of m.islands) delete i.landmass;
    };
    // The two-landmass map without its landmasses: the a2-b1 border now leaves its island.
    const r = parsed(strip);
    expect(errorsOf(r)).toContain("border 'a2' -> 'b1' leaves its island");
    const lane = parsed((m) => {
      strip(m);
      m.provinces.find((p: Json) => p.id === "a2").borders = ["a1"];
      m.provinces.find((p: Json) => p.id === "b1").borders = ["b2"];
      link(m, "sea_lanes", "g1", "g2");
    });
    expect(errorsOf(lane)).toContain("sea lane 'g1' -> 'g2' stays on its island");
  });

  it("rejects an island naming a landmass on a map with none", () => {
    const m = structuredClone(readMapJson()) as Json;
    m.islands[0].landmass = "west";
    expect(errorsOf(parseMap(m))).toContain("names landmass 'west' but the map has no landmasses");
  });

  it("reads small_sea with no landmass fields at all", () => {
    const map = smallSea();
    expect("landmasses" in map).toBe(false);
    expect(map.islands.some((i) => "landmass" in i)).toBe(false);
    expect(landmassErrors(map)).toEqual([]);
  });
});

describe("macroregionBonus [designed]", () => {
  it("is min(size, max(2, floor(size/2) + floor(entries/2)))", () => {
    expect(macroregionBonus(1, 0)).toBe(1);
    expect(macroregionBonus(4, 0)).toBe(2);
    expect(macroregionBonus(6, 3)).toBe(4);
    expect(macroregionBonus(8, 4)).toBe(6);
    expect(macroregionBonus(5, 20)).toBe(5);
  });

  it("never exceeds size for sizes 1-20 and entries 0-20, and is a positive integer", () => {
    for (let size = 1; size <= 20; size++) {
      for (let entries = 0; entries <= 20; entries++) {
        const bonus = macroregionBonus(size, entries);
        expect(bonus).toBeLessThanOrEqual(size);
        expect(bonus).toBeGreaterThanOrEqual(1);
        expect(Number.isInteger(bonus)).toBe(true);
      }
    }
  });
});

describe("entries count land borders and sea lanes into another macroregion", () => {
  it("counts each entry province once", () => {
    const map = twoLandmassMap();
    // alpha: a2 (border to b1). beta: b1 (border to a2), b2 (sea lane to g1). gamma: g1.
    expect(Object.fromEntries(entryCounts(map))).toEqual({ alpha: 1, beta: 2, gamma: 1 });
    expect(entryCount(map, "beta")).toBe(2);
    expect(entryCount(map, "nowhere")).toBe(0);
  });

  it("on an island map equals the sea-lane entrances", () => {
    const map = smallSea();
    for (const island of map.islands) {
      const entrances = island.provinces.filter((pid) => map.provinces.find((p) => p.id === pid)!.seaLanes.length > 0);
      expect(entryCount(map, island.id)).toBe(entrances.length);
    }
  });

  it("feeds the fairness checks: land entries count as entrances and island-graph edges", () => {
    const map = twoLandmassMap();
    // alpha and gamma have one entry each (by land and by sea): single-entry units.
    // Their bonus (2 + 2) is more than a quarter of the total (6).
    expect(checkEasyBonusesConcentrated(map).join()).toContain("single-entrance islands hold bonus 4 > 1/4 of total bonus 6");
    // Without land entries alpha would have no entrance and be unreachable in the island graph.
    expect(checkRemoteOrHub(map)).toEqual([]);
    expect(checkFortress(map)).toEqual([]);
  });
});
