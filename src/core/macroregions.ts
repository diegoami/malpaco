import type { GameMap, Island, Province } from "./types";

// Macroregions and landmasses (T176, owner decisions #480).
//
// On Continents and Pangea maps the bonus unit is the macroregion. It is the
// existing `Island` record (`Province.island` names it), so income
// (`islandIncome`, C-BON-01/C-BON-02) and the computer's views reuse it
// unchanged. A map that carries `GameMap.landmasses` groups its macroregions
// into landmasses:
// - every macroregion belongs to exactly one landmass (listed once, and its
//   `Island.landmass` names that landmass);
// - a land border may join two macroregions of the same landmass, never two
//   landmasses;
// - a sea lane joins two different landmasses only.
// A map without `landmasses` keeps the island rules exactly: borders stay on
// one island, sea lanes leave it, and no island names a landmass.
//
// [designed] Land borders across bonus units, the entry count and the
// macroregion bonus formula: the originals have only islands (rule 13).
//
// Pure: no DOM, no I/O, no clock, integer arithmetic only (rule 14).

/**
 * [designed] The bonus of a macroregion of `size` provinces, `entries` of which
 * have a land border or sea lane into another macroregion:
 * `min(size, max(2, floor(size/2) + floor(entries/2)))`.
 *
 * Land entries are halved because a landmass has many more of them than an
 * island has sea-lane entrances; the island formula (`board-gen.ts`,
 * C-BON-02) adds every entrance. The `min(size, …)` cap keeps the
 * bonus-out-of-proportion fairness check (bonus ≤ size) true by construction.
 * Inputs are non-negative integers; the result is an integer.
 */
export function macroregionBonus(size: number, entries: number): number {
  return Math.min(size, Math.max(2, Math.floor(size / 2) + Math.floor(entries / 2)));
}

/**
 * True when `p` has a land border or a sea lane into a unit other than
 * `p.island`. `islandOf` maps province id to its unit (island or macroregion).
 * Unknown neighbours are ignored (the map validator reports them).
 */
export function isEntryProvince(p: Province, islandOf: ReadonlyMap<string, string>): boolean {
  for (const t of p.borders) {
    const other = islandOf.get(t);
    if (other !== undefined && other !== p.island) return true;
  }
  for (const t of p.seaLanes) {
    const other = islandOf.get(t);
    if (other !== undefined && other !== p.island) return true;
  }
  return false;
}

/**
 * The entry count of every unit on `map`, by island id: how many of its
 * provinces have a land border or sea lane into another unit. On a map without
 * landmasses only sea lanes cross units, so this is the island's count of
 * sea-lane entrances. Generators pass the count to `macroregionBonus`.
 */
export function entryCounts(map: GameMap): Map<string, number> {
  const islandOf = new Map(map.provinces.map((p) => [p.id, p.island] as const));
  const byId = new Map(map.provinces.map((p) => [p.id, p] as const));
  const counts = new Map<string, number>();
  for (const island of map.islands) {
    let n = 0;
    for (const pid of island.provinces) {
      const p = byId.get(pid);
      if (p && isEntryProvince(p, islandOf)) n++;
    }
    counts.set(island.id, n);
  }
  return counts;
}

/** The entry count of one unit (see `entryCounts`); 0 for an unknown id. */
export function entryCount(map: GameMap, islandId: string): number {
  return entryCounts(map).get(islandId) ?? 0;
}

/**
 * The landmass rules a map breaks; an empty list means it keeps them.
 *
 * Without `map.landmasses`: only that no island names a landmass. With it:
 * landmass ids are unique and non-empty, every landmass lists at least one
 * known macroregion, every macroregion is listed by exactly one landmass and
 * names it in `Island.landmass`, land borders stay on one landmass and sea
 * lanes leave it. Province identity, unknown neighbours and symmetry are the
 * map validator's (`mapErrors` in `map.ts`, which calls this).
 */
export function landmassErrors(map: GameMap): string[] {
  const found: string[] = [];
  const landmasses = map.landmasses;
  if (landmasses === undefined) {
    for (const i of map.islands) {
      if (i.landmass !== undefined) found.push(`island '${i.id}' names landmass '${i.landmass}' but the map has no landmasses`);
    }
    return found;
  }
  if (landmasses.length === 0) found.push("map has an empty landmasses list");

  const islandsById = new Map<string, Island>(map.islands.map((i) => [i.id, i] as const));
  const ids = new Set<string>();
  const listedBy = new Map<string, string>();
  for (const lm of landmasses) {
    if (lm.id === "") found.push("a landmass has an empty id");
    if (ids.has(lm.id)) found.push(`duplicate landmass id '${lm.id}'`);
    ids.add(lm.id);
    if (lm.macroregions.length === 0) found.push(`landmass '${lm.id}' has no macroregions`);
    for (const mid of lm.macroregions) {
      const island = islandsById.get(mid);
      const previous = listedBy.get(mid);
      if (!island) found.push(`landmass '${lm.id}' lists unknown macroregion '${mid}'`);
      else if (previous !== undefined) found.push(`macroregion '${mid}' is listed by landmass '${previous}' and '${lm.id}'`);
      else {
        listedBy.set(mid, lm.id);
        if (island.landmass !== lm.id) {
          found.push(`macroregion '${mid}' is listed by landmass '${lm.id}' but names '${island.landmass ?? ""}'`);
        }
      }
    }
  }
  for (const island of map.islands) {
    if (island.landmass === undefined) found.push(`macroregion '${island.id}' names no landmass`);
    else if (!ids.has(island.landmass)) found.push(`macroregion '${island.id}' names unknown landmass '${island.landmass}'`);
    else if (!listedBy.has(island.id)) found.push(`macroregion '${island.id}' is on no landmass's list`);
  }

  const landmassOf = new Map<string, string>();
  for (const p of map.provinces) {
    const lm = islandsById.get(p.island)?.landmass;
    if (lm !== undefined) landmassOf.set(p.id, lm);
  }
  for (const p of map.provinces) {
    const here = landmassOf.get(p.id);
    if (here === undefined) continue;
    for (const t of p.borders) {
      const there = landmassOf.get(t);
      if (there !== undefined && there !== here) found.push(`border '${p.id}' -> '${t}' crosses from landmass '${here}' to '${there}'`);
    }
    for (const t of p.seaLanes) {
      const there = landmassOf.get(t);
      if (there !== undefined && there === here) found.push(`sea lane '${p.id}' -> '${t}' stays on landmass '${here}'`);
    }
  }
  return found;
}
