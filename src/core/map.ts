import { landmassErrors } from "./macroregions";
import type { GameMap, Island, Landmass, Point, Province } from "./types";

// Map reading, ported from core/validate/map_reader.gd and map_validator.gd.
// A subset: schema, shape, unknown keys, identity, island membership, crossing
// symmetry and polygon size. Contiguity, geometry and connectivity checks are
// not ported (the slice loads one shipped map the Godot gates already validate).
// Pure: it takes a parsed JSON value, never a path.
// T176: an optional `landmasses` list (and `Island.landmass`) switches the
// crossing rules to the landmass rules of `macroregions.ts`; a map without it
// validates exactly as before.
// T178: an optional `ocean_routes` list (`GameMap.oceanRoutes`, Continents maps) names sea lanes
// that join two landmasses; each must be a symmetric sea lane across landmasses.

export const SCHEMA = 1;
const MAP_KEYS = ["schema", "id", "name", "bounds", "provinces", "islands", "landmasses", "ocean_routes"];
const PROVINCE_KEYS = ["id", "name", "island", "borders", "sea_lanes", "polygon", "label_at"];
const ISLAND_KEYS = ["id", "name", "bonus", "provinces", "landmass"];
const LANDMASS_KEYS = ["id", "name", "macroregions"];
const BOUNDS_KEYS = ["x", "y", "width", "height"];

export type MapReadResult =
  | { readonly ok: true; readonly map: GameMap }
  | { readonly ok: false; readonly errors: string[] };

type Dict = Record<string, unknown>;

const isDict = (v: unknown): v is Dict => typeof v === "object" && v !== null && !Array.isArray(v);

function unexpectedKeys(obj: Dict, allowed: readonly string[], where: string, errors: string[]): void {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) errors.push(`${where} has unexpected key '${key}'`);
  }
}

function str(obj: Dict, key: string, where: string, errors: string[]): string {
  const v = obj[key];
  if (typeof v !== "string") {
    errors.push(`${where}.${key} must be a string`);
    return "";
  }
  return v;
}

function num(obj: Dict, key: string, where: string, errors: string[]): number {
  const v = obj[key];
  if (typeof v !== "number" || !Number.isFinite(v)) {
    errors.push(`${where}.${key} must be a number`);
    return 0;
  }
  return v;
}

function strings(obj: Dict, key: string, where: string, errors: string[]): string[] {
  const v = obj[key];
  if (!Array.isArray(v) || v.some((s) => typeof s !== "string")) {
    errors.push(`${where}.${key} must be an array of strings`);
    return [];
  }
  return v as string[];
}

function point(v: unknown, where: string, errors: string[]): Point {
  if (!Array.isArray(v) || v.length !== 2 || v.some((n) => typeof n !== "number" || !Number.isFinite(n))) {
    errors.push(`${where} must be [x, y]`);
    return [0, 0];
  }
  return [v[0] as number, v[1] as number];
}

function readProvince(entry: unknown, errors: string[]): Province | null {
  if (!isDict(entry)) {
    errors.push("a province must be an object");
    return null;
  }
  unexpectedKeys(entry, PROVINCE_KEYS, "province", errors);
  const id = str(entry, "id", "province", errors);
  const where = `province '${id}'`;
  const rawPolygon = entry["polygon"];
  const polygon: Point[] = Array.isArray(rawPolygon)
    ? rawPolygon.map((p, i) => point(p, `${where}.polygon[${i}]`, errors))
    : (errors.push(`${where}.polygon must be an array`), []);
  return {
    id,
    name: str(entry, "name", where, errors),
    island: str(entry, "island", where, errors),
    borders: strings(entry, "borders", where, errors),
    seaLanes: strings(entry, "sea_lanes", where, errors),
    polygon,
    labelAt: point(entry["label_at"], `${where}.label_at`, errors),
  };
}

function readIsland(entry: unknown, errors: string[]): Island | null {
  if (!isDict(entry)) {
    errors.push("an island must be an object");
    return null;
  }
  unexpectedKeys(entry, ISLAND_KEYS, "island", errors);
  const id = str(entry, "id", "island", errors);
  const where = `island '${id}'`;
  const island: Island = {
    id,
    name: str(entry, "name", where, errors),
    bonus: num(entry, "bonus", where, errors),
    provinces: strings(entry, "provinces", where, errors),
  };
  return "landmass" in entry ? { ...island, landmass: str(entry, "landmass", where, errors) } : island;
}

function readLandmass(entry: unknown, errors: string[]): Landmass | null {
  if (!isDict(entry)) {
    errors.push("a landmass must be an object");
    return null;
  }
  unexpectedKeys(entry, LANDMASS_KEYS, "landmass", errors);
  const id = str(entry, "id", "landmass", errors);
  const where = `landmass '${id}'`;
  return {
    id,
    name: str(entry, "name", where, errors),
    macroregions: strings(entry, "macroregions", where, errors),
  };
}

/**
 * The ocean-route rules a map breaks (T178). Without `map.oceanRoutes`: none. With it: the map
 * has landmasses, and every route is a pair of two different known provinces, listed once (in
 * either order), that is a sea lane both ways and joins two different landmasses.
 */
export function oceanRouteErrors(map: GameMap): string[] {
  const routes = map.oceanRoutes;
  if (routes === undefined) return [];
  const found: string[] = [];
  if (map.landmasses === undefined) found.push("map has ocean routes but no landmasses");
  const byId = new Map(map.provinces.map((p) => [p.id, p] as const));
  const landmassOf = new Map(map.islands.map((i) => [i.id, i.landmass] as const));
  const seen = new Set<string>();
  for (const [a, b] of routes) {
    const where = `ocean route '${a}' <-> '${b}'`;
    const p = byId.get(a), q = byId.get(b);
    if (a === b) found.push(`${where} joins a province to itself`);
    else if (!p || !q) found.push(`${where} names an unknown province`);
    else {
      if (!p.seaLanes.includes(b) || !q.seaLanes.includes(a)) found.push(`${where} is not a sea lane both ways`);
      const here = landmassOf.get(p.island), there = landmassOf.get(q.island);
      if (here === undefined || here === there) found.push(`${where} does not join two landmasses`);
    }
    const key = a < b ? `${a}\n${b}` : `${b}\n${a}`;
    if (seen.has(key)) found.push(`${where} is listed twice`);
    seen.add(key);
  }
  return found;
}

/**
 * The rules a built map breaks; an empty list means it is valid. `parseMap`
 * runs it after reading; generators may run it on a `GameMap` they build.
 * Without `map.landmasses`: borders stay on one island and sea lanes leave it.
 * With it: the landmass rules of `landmassErrors` replace that island rule.
 */
export function mapErrors(map: GameMap): string[] {
  const found: string[] = [];
  if (map.provinces.length === 0) found.push("map has no provinces");
  if (map.islands.length === 0) found.push("map has no islands");

  const ids = new Set<string>();
  for (const p of map.provinces) {
    if (p.id === "") found.push("a province has an empty id");
    if (ids.has(p.id)) found.push(`duplicate province id '${p.id}'`);
    ids.add(p.id);
    if (p.polygon.length < 3) found.push(`province '${p.id}' has fewer than 3 polygon points`);
  }
  const islandIds = new Set<string>();
  for (const i of map.islands) {
    if (islandIds.has(i.id)) found.push(`duplicate island id '${i.id}'`);
    islandIds.add(i.id);
    if (i.bonus < 0) found.push(`island '${i.id}' has a negative bonus`);
  }

  const hasLandmasses = map.landmasses !== undefined;
  const byId = new Map(map.provinces.map((p) => [p.id, p] as const));
  const listed = new Set<string>();
  for (const island of map.islands) {
    for (const pid of island.provinces) {
      const p = byId.get(pid);
      if (!p) found.push(`island '${island.id}' lists unknown province '${pid}'`);
      else if (p.island !== island.id) found.push(`province '${pid}' is listed by island '${island.id}' but names '${p.island}'`);
      listed.add(pid);
    }
  }
  for (const p of map.provinces) {
    if (!islandIds.has(p.island)) found.push(`province '${p.id}' names unknown island '${p.island}'`);
    else if (!listed.has(p.id)) found.push(`province '${p.id}' is on no island's list`);
  }

  for (const p of map.provinces) {
    for (const [kind, targets, sameIsland] of [
      ["border", p.borders, true],
      ["sea lane", p.seaLanes, false],
    ] as const) {
      const seen = new Set<string>();
      for (const tid of targets) {
        const t = byId.get(tid);
        if (tid === p.id) found.push(`province '${p.id}' has a ${kind} to itself`);
        else if (seen.has(tid)) found.push(`province '${p.id}' lists ${kind} to '${tid}' twice`);
        else if (!t) found.push(`province '${p.id}' has a ${kind} to unknown province '${tid}'`);
        else {
          if (!hasLandmasses && (t.island === p.island) !== sameIsland) {
            found.push(`${kind} '${p.id}' -> '${tid}' ${sameIsland ? "leaves" : "stays on"} its island`);
          }
          const back = sameIsland ? t.borders : t.seaLanes;
          if (!back.includes(p.id)) found.push(`${kind} '${p.id}' -> '${tid}' is not returned`);
        }
        seen.add(tid);
      }
    }
  }
  found.push(...landmassErrors(map));
  found.push(...oceanRouteErrors(map));
  return found;
}

/** Validates a parsed JSON value into a GameMap, or says why not. */
export function parseMap(data: unknown): MapReadResult {
  if (!isDict(data)) return { ok: false, errors: ["top level must be a JSON object"] };
  const errors: string[] = [];
  unexpectedKeys(data, MAP_KEYS, "map", errors);
  if (data["schema"] !== SCHEMA) {
    errors.push(`unsupported schema ${String(data["schema"])}; this build reads ${SCHEMA}`);
    return { ok: false, errors };
  }
  const rawIslands = data["islands"];
  const rawProvinces = data["provinces"];
  if (!Array.isArray(rawIslands) || !Array.isArray(rawProvinces)) {
    errors.push("map.islands and map.provinces must be arrays");
    return { ok: false, errors };
  }
  const rawLandmasses = data["landmasses"];
  let landmasses: Landmass[] | undefined;
  if (rawLandmasses !== undefined) {
    if (Array.isArray(rawLandmasses)) {
      landmasses = rawLandmasses.map((e) => readLandmass(e, errors)).filter((l): l is Landmass => l !== null);
    } else errors.push("map.landmasses must be an array");
  }
  const rawRoutes = data["ocean_routes"];
  let oceanRoutes: (readonly [string, string])[] | undefined;
  if (rawRoutes !== undefined) {
    if (Array.isArray(rawRoutes) && rawRoutes.every((r) => Array.isArray(r) && r.length === 2 && r.every((id) => typeof id === "string"))) {
      oceanRoutes = rawRoutes.map((r) => [r[0] as string, r[1] as string] as const);
    } else errors.push("map.ocean_routes must be an array of [province, province] pairs");
  }
  const islands = rawIslands.map((e) => readIsland(e, errors)).filter((i): i is Island => i !== null);
  const provinces = rawProvinces.map((e) => readProvince(e, errors)).filter((p): p is Province => p !== null);

  const rawBounds = data["bounds"];
  let bounds = { x: 0, y: 0, width: 0, height: 0 };
  if (isDict(rawBounds)) {
    unexpectedKeys(rawBounds, BOUNDS_KEYS, "bounds", errors);
    bounds = {
      x: num(rawBounds, "x", "bounds", errors),
      y: num(rawBounds, "y", "bounds", errors),
      width: num(rawBounds, "width", "bounds", errors),
      height: num(rawBounds, "height", "bounds", errors),
    };
    if (bounds.width <= 0 || bounds.height <= 0) errors.push("bounds must have a positive size");
  } else errors.push("map.bounds must be an object");

  const map: GameMap = {
    id: str(data, "id", "map", errors),
    name: str(data, "name", "map", errors),
    bounds,
    provinces,
    islands,
    ...(landmasses !== undefined ? { landmasses } : {}),
    ...(oceanRoutes !== undefined ? { oceanRoutes } : {}),
  };
  if (errors.length > 0) return { ok: false, errors };
  const invalid = mapErrors(map);
  return invalid.length > 0 ? { ok: false, errors: invalid } : { ok: true, map };
}

export function province(map: GameMap, id: string): Province | undefined {
  return map.provinces.find((p) => p.id === id);
}

/** Everywhere an army could go from here: land borders then sea lanes. */
export function neighbours(p: Province): string[] {
  return [...p.borders, ...p.seaLanes];
}
