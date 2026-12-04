import { describe, expect, it } from "vitest";
import {
  ATLANTIS,
  CONTINENTS,
  DeterministicRng,
  LORE_SALT,
  classicRules,
  loreRng,
  lorePoolFor,
  mapErrors,
  nameMap,
  newGame,
  parseMap,
} from "../../src/core";
import type { GameMap, Island, Landmass, Province } from "../../src/core";
import { PLAYERS } from "./helpers";

// T179: lore names (#484, owner decisions #480).

type Json = any;
const square = (x: number) => [[x, 0], [x + 1, 0], [x + 1, 1]];
function jsonProvince(id: string, island: string, borders: string[], seaLanes: string[], x: number): Json {
  return { id, name: id, island, borders, sea_lanes: seaLanes, polygon: square(x), label_at: [x, 0] };
}
/** T176's hand-built two-landmass map (tests/core/macroregions.test.ts). */
function t176Map(): GameMap {
  const r = parseMap({
    schema: 1,
    id: "two-landmasses",
    name: "Two landmasses",
    bounds: { x: 0, y: 0, width: 10, height: 2 },
    provinces: [
      jsonProvince("a1", "alpha", ["a2"], [], 0),
      jsonProvince("a2", "alpha", ["a1", "b1"], [], 1),
      jsonProvince("b1", "beta", ["b2", "a2"], [], 2),
      jsonProvince("b2", "beta", ["b1"], ["g1"], 3),
      jsonProvince("g1", "gamma", ["g2"], ["b2"], 5),
      jsonProvince("g2", "gamma", ["g1"], [], 6),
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
  });
  if (!r.ok) throw new Error(r.errors.join("; "));
  return r.map;
}

/**
 * A synthetic map shaped like T177/T178's output: `shape[l][m]` is the size of macroregion m on
 * landmass l. Provinces of a landmass form a chain of land borders; consecutive landmasses are
 * joined by one sea lane. It must keep `mapErrors`.
 */
function syntheticMap(id: string, shape: readonly (readonly number[])[]): GameMap {
  const provinces: Province[] = [];
  const islands: Island[] = [];
  const landmasses: Landmass[] = [];
  const borders = new Map<string, string[]>();
  const lanes = new Map<string, string[]>();
  const link = (m: Map<string, string[]>, a: string, b: string) => {
    m.get(a)!.push(b);
    m.get(b)!.push(a);
  };
  const order: { id: string; island: string }[] = [];
  let previousLast: string | undefined;
  shape.forEach((sizes, l) => {
    const lm = `L${l}`;
    const macroregions: string[] = [];
    let prev: string | undefined;
    let first: string | undefined;
    sizes.forEach((size, m) => {
      const mr = `${lm}M${m}`;
      macroregions.push(mr);
      const ids: string[] = [];
      for (let p = 0; p < size; p++) {
        const pid = `${mr}P${p}`;
        ids.push(pid);
        borders.set(pid, []);
        lanes.set(pid, []);
        order.push({ id: pid, island: mr });
        if (prev) link(borders, prev, pid);
        first ??= pid;
        prev = pid;
      }
      islands.push({ id: mr, name: mr, bonus: 2, provinces: ids, landmass: lm });
    });
    if (previousLast && first) link(lanes, previousLast, first);
    previousLast = prev;
    landmasses.push({ id: lm, name: lm, macroregions });
  });
  order.forEach(({ id: pid, island }, x) => {
    provinces.push({ id: pid, name: pid, island, borders: borders.get(pid)!, seaLanes: lanes.get(pid)!, polygon: [[x, 0], [x + 1, 0], [x + 1, 1]], labelAt: [x, 0] });
  });
  const map: GameMap = { id, name: id, bounds: { x: 0, y: 0, width: order.length + 1, height: 2 }, provinces, islands, landmasses };
  const errors = mapErrors(map);
  if (errors.length > 0) throw new Error(`${id}: ${errors.join("; ")}`);
  return map;
}

// The maxima expected from T177/T178 (#480): 46/72/96 regions, macroregions of 3-10 regions,
// Pangea 12-16 macroregions, Continents 3-5 landmasses with >= 2 macroregions, up to ~8 on one.
const MAPS: Record<string, () => GameMap> = {
  t176: t176Map,
  pangea46: () => syntheticMap("pangea46", [[10, 8, 6, 5, 5, 4, 4, 4]]),
  pangea96: () => syntheticMap("pangea96", [[10, 10, 10, 10, 8, 6, 6, 6, 5, 5, 4, 4, 3, 3, 3, 3]]),
  continents46: () => syntheticMap("continents46", [[10, 6], [8, 5, 3], [10, 4]]),
  continents72: () => syntheticMap("continents72", [[10, 9, 8, 7, 6], [10, 6, 4], [8, 4]]),
  continents96: () => syntheticMap("continents96", [[10, 10, 6, 5, 4, 3, 3, 3], [10, 8], [6, 5], [10, 3], [7, 3]]),
  // Beyond the maxima: every macroregion as big as the largest, as many as either pool allows.
  pangeaWorst: () => syntheticMap("pangeaWorst", [Array(16).fill(10)]),
  continentsWorst: () => syntheticMap("continentsWorst", Array.from({ length: 5 }, () => Array(8).fill(10))),
};

const strip = (map: GameMap) => ({
  ...map,
  provinces: map.provinces.map((p) => ({ ...p, name: "" })),
  islands: map.islands.map((i) => ({ ...i, name: "" })),
  landmasses: map.landmasses?.map((lm) => ({ ...lm, name: "" })),
});

describe("the pools", () => {
  const countries = CONTINENTS.flatMap((c) => c.countries);

  it("every country lists >= 10 unique regions and a source", () => {
    for (const country of countries) {
      expect(country.regions.length, country.name).toBeGreaterThanOrEqual(10);
      expect(new Set(country.regions).size, country.name).toBe(country.regions.length);
      expect(country.source, country.name).not.toBe("");
    }
    for (const realm of ATLANTIS.realms) {
      expect(realm.regions.length, realm.name).toBeGreaterThanOrEqual(10);
      expect(new Set(realm.regions).size, realm.name).toBe(realm.regions.length);
    }
  });

  it("sizes the pools for the generators: >= 6 continents of >= 8 countries, >= 20 Atlantis realms", () => {
    expect(CONTINENTS.length).toBeGreaterThanOrEqual(6);
    for (const c of CONTINENTS) expect(c.countries.length, c.name).toBeGreaterThanOrEqual(8);
    expect(ATLANTIS.realms.length).toBeGreaterThanOrEqual(20);
    expect(CONTINENTS.map((c) => c.name)).toEqual(expect.arrayContaining(["Europe", "Asia", "Africa"]));
    expect(CONTINENTS.some((c) => c.name.includes("America"))).toBe(true);
  });

  it("no name appears twice across all continents, countries, regions and Atlantis", () => {
    const all = [
      ...CONTINENTS.map((c) => c.name),
      ...countries.map((c) => c.name),
      ...countries.flatMap((c) => c.regions),
      ATLANTIS.name,
      ...ATLANTIS.realms.map((r) => r.name),
      ...ATLANTIS.realms.flatMap((r) => r.regions),
    ];
    const seen = new Set<string>();
    const repeated = all.filter((n) => (seen.has(n) ? true : (seen.add(n), false)));
    expect(repeated).toEqual([]);
  });
});

describe("nameMap", () => {
  it("names every province, macroregion and landmass with names unique in the map, seeds 1-200", () => {
    for (const [key, build] of Object.entries(MAPS)) {
      const map = build();
      const atlantis = lorePoolFor(map) === "atlantis";
      for (let seed = 1; seed <= 200; seed++) {
        const named = nameMap(map, loreRng(seed));
        const names = [
          ...named.provinces.map((p) => p.name),
          ...named.islands.map((i) => i.name),
          ...named.landmasses!.map((lm) => lm.name),
        ];
        expect(names.every((n) => n !== ""), `${key} seed ${seed}`).toBe(true);
        expect(new Set(names).size, `${key} seed ${seed}`).toBe(names.length);
        if (atlantis) {
          expect(named.landmasses!.map((lm) => lm.name)).toEqual([ATLANTIS.name]);
          for (const island of named.islands) {
            const realm = ATLANTIS.realms.find((r) => r.name === island.name)!;
            expect(realm, `${key} seed ${seed}`).toBeDefined();
            for (const pid of island.provinces) expect(realm.regions).toContain(named.provinces.find((p) => p.id === pid)!.name);
          }
        } else {
          for (const lm of named.landmasses!) {
            const continent = CONTINENTS.find((c) => c.name === lm.name)!;
            expect(continent, `${key} seed ${seed}`).toBeDefined();
            for (const mid of lm.macroregions) {
              const island = named.islands.find((i) => i.id === mid)!;
              const country = continent.countries.find((c) => c.name === island.name)!;
              expect(country, `${key} seed ${seed} ${mid}`).toBeDefined();
              for (const pid of island.provinces) expect(country.regions).toContain(named.provinces.find((p) => p.id === pid)!.name);
            }
          }
        }
      }
    }
  }, 30000); // 600 namings with full checks: ~2 s locally, near the 5 s default on a busy CI runner.

  it("two seeds give different country sets on >= 90% of sampled pairs", () => {
    for (const key of ["t176", "continents46", "pangea46"]) {
      const map = MAPS[key]!();
      const set = (seed: number) => nameMap(map, loreRng(seed)).islands.map((i) => i.name).sort().join("|");
      let differ = 0;
      const pairs = 200;
      for (let s = 1; s <= pairs; s++) if (set(s) !== set(s + 1000)) differ++;
      expect(differ / pairs, key).toBeGreaterThanOrEqual(0.9);
    }
  });

  it("gives the biggest macroregion the country with most regions, and the busiest landmass the continent with most countries", () => {
    const map = MAPS.continents72!();
    for (let seed = 1; seed <= 50; seed++) {
      const named = nameMap(map, loreRng(seed));
      for (const lm of named.landmasses!) {
        const continent = CONTINENTS.find((c) => c.name === lm.name)!;
        const regionCount = (mid: string) => continent.countries.find((c) => c.name === named.islands.find((i) => i.id === mid)!.name)!.regions.length;
        const ranked = [...lm.macroregions].sort((a, b) => named.islands.find((i) => i.id === b)!.provinces.length - named.islands.find((i) => i.id === a)!.provinces.length);
        for (let i = 1; i < ranked.length; i++) expect(regionCount(ranked[i - 1]!)).toBeGreaterThanOrEqual(regionCount(ranked[i]!));
      }
      const countries = (lm: Landmass) => CONTINENTS.find((c) => c.name === lm.name)!.countries.length;
      const [big, ...rest] = named.landmasses!; // L0 has 5 macroregions, the others fewer
      for (const lm of rest) expect(countries(big!)).toBeGreaterThanOrEqual(countries(lm));
    }
  });

  it("is deterministic per seed", () => {
    const map = MAPS.continents96!();
    expect(nameMap(map, loreRng(42))).toEqual(nameMap(map, loreRng(42)));
  });

  it("fails loudly rather than repeat a name", () => {
    expect(() => nameMap(syntheticMap("toomany", [Array(ATLANTIS.realms.length + 1).fill(3)]), loreRng(1))).toThrow(/at most/);
    expect(() => nameMap(syntheticMap("toobig", [[3], [20]]), loreRng(1))).toThrow(/at most .* regions/);
    expect(() => nameMap(syntheticMap("continents", Array.from({ length: CONTINENTS.length + 1 }, () => [3, 3])), loreRng(1))).toThrow(/at most/);
    expect(() => nameMap(syntheticMap("crowded", [Array(20).fill(3), [3]]), loreRng(1))).toThrow(/at most/);
    const { landmasses: _dropped, ...islandMap } = MAPS.t176!();
    expect(() => nameMap(islandMap, loreRng(1))).toThrow(/landmasses/);
  });
});

describe("naming leaves the game untouched", () => {
  it("changes only names: geometry, adjacency, bonuses and membership are equal with and without names", () => {
    for (const [key, build] of Object.entries(MAPS)) {
      const map = build();
      const before = structuredClone(map);
      const named = nameMap(map, loreRng(7));
      expect(map, `${key}: input unchanged`).toEqual(before);
      expect(strip(named), key).toEqual(strip(map));
      expect(named.provinces.some((p, i) => p.name !== map.provinces[i]!.name), key).toBe(true);
    }
  });

  it("draws only from its own stream: the game's and seats' streams and the deal are unchanged", () => {
    const map = MAPS.continents72!();
    const seed = 12345;
    const players = PLAYERS.map((p) => ({ ...p }));
    const plain = newGame(map, classicRules(), players, seed);
    const game = new DeterministicRng(seed);
    const seat = DeterministicRng.subStream(seed, 1);
    const lore = loreRng(seed);
    const named = nameMap(map, lore);
    expect(game.snapshot()).toEqual(new DeterministicRng(seed).snapshot());
    expect(seat.snapshot()).toEqual(DeterministicRng.subStream(seed, 1).snapshot());
    expect(lore.snapshot()).not.toEqual(loreRng(seed).snapshot()); // naming advanced only its own stream
    expect(lore.seed).not.toBe(seed);
    for (const salt of [0, 1, 2, 3, 4, 5, 6, 113]) expect(lore.seed).not.toBe(DeterministicRng.subStream(seed, salt).seed);
    expect(LORE_SALT).toBe(0x6c6f7265);
    const withNames = newGame(named, classicRules(), PLAYERS.map((p) => ({ ...p })), seed);
    expect({ ...withNames, map: strip(withNames.map) }).toEqual({ ...plain, map: strip(plain.map) });
  });
});
