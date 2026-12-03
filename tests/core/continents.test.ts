import {createHash} from 'node:crypto';
import {describe, expect, it} from 'vitest';
import {generateContinents} from '../../src/core/continents-geography';
import {generatePangea} from '../../src/core/pangea-geography';
import {CONTINENTS_GENERATOR, generateGeographicBoard, PANGEA_GENERATOR} from '../../src/core/geographic-board';
import {DeterministicRng} from '../../src/core/rng';
import {mapErrors, oceanRouteErrors, parseMap} from '../../src/core/map';
import {entryCounts, macroregionBonus} from '../../src/core/macroregions';
import {runAllFairnessChecks} from '../../src/core/board-fairness';
import type {GameMap} from '../../src/core/types';
import type {ContinentsGeography, ContinentsRegionCount} from '../../src/core/continents-geography';

// T178: the Continents generator (several landmasses carved into macroregions, joined by ocean
// routes), seeds 1–200 at each size. [designed] landmass counts from the task: 46 → 3, 72 → 3–4,
// 96 → 4–5.
const LANDMASSES: Record<ContinentsRegionCount, [number, number]> = {46: [3, 3], 72: [3, 4], 96: [4, 5]};
const SEEDS = Array.from({length: 200}, (_, i) => i + 1);
/** v3's label square (40 px) and spacing (44 px in x or 47 px in y), in Q = 2048 units. */
const Q = 2048, HALF = 20 * Q, GAP_X = 44 * Q, GAP_Y = 47 * Q;
// Generating 200 maps of a size takes one to four minutes (each may retry up to 40 attempts), so
// each size's sweep generates every map once, checks everything on it, and has its own timeout.
const SWEEP_TIMEOUT = 1_200_000;

type P = readonly [number, number];
/** Even-odd point in polygon (an independent check, not the generator's). */
function inside(p: P, poly: readonly P[]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < a[0] + ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1])) hit = !hit;
  }
  return hit;
}
function squareInside(c: P, poly: readonly P[]): boolean {
  for (let t = -HALF; t <= HALF; t += HALF / 4)
    for (const p of [[c[0] + t, c[1] - HALF], [c[0] + HALF, c[1] + t], [c[0] - t, c[1] + HALF], [c[0] - HALF, c[1] - t]] as const) if (!inside(p, poly)) return false;
  return inside(c, poly);
}
function connected(ids: readonly string[], edges: (id: string) => readonly string[]): boolean {
  const want = new Set(ids), seen = new Set<string>([ids[0]!]), todo = [ids[0]!];
  while (todo.length) for (const n of edges(todo.pop()!)) if (want.has(n) && !seen.has(n)) {seen.add(n); todo.push(n);}
  return seen.size === want.size;
}
/** The map as JSON, as the map reader takes it. */
function asJson(map: GameMap) {
  return {schema: 1, id: map.id, name: map.name, bounds: map.bounds, landmasses: map.landmasses, ocean_routes: map.oceanRoutes,
    islands: map.islands, provinces: map.provinces.map(p => ({id: p.id, name: p.name, island: p.island, borders: p.borders, sea_lanes: p.seaLanes, polygon: p.polygon, label_at: p.labelAt}))};
}

/** Every per-map property of the Done-when; returns the problems found (empty when the map passes). */
function problems(map: GameMap, geography: ContinentsGeography, size: ContinentsRegionCount): string[] {
  const out: string[] = [];
  const byId = new Map(map.provinces.map(p => [p.id, p] as const));
  const macroOf = new Map(map.provinces.map(p => [p.id, p.island] as const));
  const landmassOfMacro = new Map(map.islands.map(i => [i.id, i.landmass] as const));
  const landmassOf = (id: string) => landmassOfMacro.get(macroOf.get(id)!);
  // Validates with landmasses: through the map reader as JSON, and by mapErrors.
  const parsed = parseMap(JSON.parse(JSON.stringify(asJson(map))));
  if (!parsed.ok) out.push(`parseMap: ${parsed.errors.join('; ')}`);
  else if (JSON.stringify(parsed.map.oceanRoutes) !== JSON.stringify(map.oceanRoutes)) out.push('parseMap lost the ocean routes');
  out.push(...mapErrors(map));
  if (map.provinces.length !== size) out.push(`${map.provinces.length} provinces`);
  // Landmass count in range; every landmass holds ≥ 2 macroregions (the hazard), is one piece of land and pays nothing.
  const landmasses = map.landmasses ?? [];
  const [lo, hi] = LANDMASSES[size];
  if (landmasses.length < lo || landmasses.length > hi) out.push(`${landmasses.length} landmasses`);
  for (const l of landmasses) {
    if (l.macroregions.length < 2) out.push(`${l.id} has ${l.macroregions.length} macroregion`);
    if ('bonus' in l) out.push(`${l.id} pays a bonus`);
    const ids = map.provinces.filter(p => landmassOf(p.id) === l.id).map(p => p.id);
    if (!ids.length || !connected(ids, id => byId.get(id)!.borders)) out.push(`${l.id} is not one piece of land`);
  }
  // The whole graph (land borders and sea lanes) is connected.
  if (!connected(map.provinces.map(p => p.id), id => [...byId.get(id)!.borders, ...byId.get(id)!.seaLanes])) out.push('graph not connected');
  // Ocean routes: listed, symmetric sea lanes between two landmasses, and every sea lane is one.
  const routes = map.oceanRoutes ?? [];
  const routeKeys = new Set(routes.map(([a, b]) => [a, b].sort().join('|')));
  if (routeKeys.size !== routes.length) out.push('an ocean route is listed twice');
  for (const [a, b] of routes) {
    if (!byId.get(a)?.seaLanes.includes(b) || !byId.get(b)?.seaLanes.includes(a)) out.push(`route ${a}-${b} is not a symmetric sea lane`);
    if (landmassOf(a) === undefined || landmassOf(a) === landmassOf(b)) out.push(`route ${a}-${b} stays on one landmass`);
  }
  for (const p of map.provinces) for (const t of p.seaLanes) {
    if (!routeKeys.has([p.id, t].sort().join('|'))) out.push(`sea lane ${p.id}-${t} is not an ocean route`);
    if (landmassOf(p.id) === landmassOf(t)) out.push(`sea lane ${p.id}-${t} stays inside one landmass`);
  }
  for (const l of landmasses) {
    const n = routes.filter(([a, b]) => landmassOf(a) === l.id || landmassOf(b) === l.id).length;
    if (n < 2) out.push(`${l.id} has ${n} ocean route(s)`);
  }
  // Degree caps (C-BRD-04): 2–5 neighbours per province, at most 2 sea lanes.
  for (const p of map.provinces) {
    const degree = p.borders.length + p.seaLanes.length;
    if (degree < 2 || degree > 5) out.push(`${p.id} has ${degree} neighbours`);
    if (p.seaLanes.length > 2) out.push(`${p.id} has ${p.seaLanes.length} sea lanes`);
  }
  // Macroregions: 3–10 regions each, contiguous, bonus from macroregionBonus.
  const entries = entryCounts(map);
  for (const m of map.islands) {
    if (m.provinces.length < 3 || m.provinces.length > 10) out.push(`${m.id} has ${m.provinces.length} regions`);
    if (!connected(m.provinces, id => byId.get(id)!.borders)) out.push(`${m.id} is not contiguous`);
    if (m.bonus !== macroregionBonus(m.provinces.length, entries.get(m.id)!)) out.push(`${m.id} bonus ${m.bonus}`);
  }
  // T176's fairness checks (the unit graph, degree ≤ 5 and eccentricity ≤ 4, counts ocean routes).
  out.push(...runAllFairnessChecks(map));
  // Every region keeps v3's label square, inside its polygon and clear of the other labels.
  map.provinces.forEach((p, i) => {
    if (!squareInside(p.labelAt, p.polygon)) out.push(`${p.id} label square leaves its polygon`);
    for (const o of map.provinces.slice(i + 1))
      if (Math.abs(o.labelAt[0] - p.labelAt[0]) < GAP_X && Math.abs(o.labelAt[1] - p.labelAt[1]) < GAP_Y) out.push(`${p.id} and ${o.id} labels too close`);
  });
  // The geometry matches the map, and each route runs from a port on each province's polygon over water.
  if (geography.provinces.map(p => p.id).join() !== map.provinces.map(p => p.id).join()) out.push('geometry provinces differ');
  if (geography.islands.map(i => i.id).join() !== map.islands.map(i => i.id).join()) out.push('geometry macroregions differ');
  if (geography.landmasses.map(l => l.id).join() !== landmasses.map(l => l.id).join() || geography.landmasses.some(l => !l.coast.length)) out.push('geometry landmasses differ');
  if (geography.oceanRoutes.map(r => `${r.from}|${r.to}`).join() !== routes.map(([a, b]) => `${a}|${b}`).join()) out.push('geometry routes differ');
  for (const r of geography.oceanRoutes) {
    const s: P = r.points[0]!, t: P = r.points[1]!;
    for (const [end, id] of [[s, r.from], [t, r.to]] as const) if (!byId.get(id)!.polygon.some(v => v[0] === end[0] && v[1] === end[1])) out.push(`route ${r.from}-${r.to} port is off ${id}`);
    const length = Math.hypot(t[0] - s[0], t[1] - s[1]);
    // Away from its ports (10 px at each end), every 2 px of the route is outside every landmass.
    for (let d = 10 * Q; d <= length - 10 * Q; d += 2 * Q) {
      const p: P = [s[0] + ((t[0] - s[0]) * d) / length, s[1] + ((t[1] - s[1]) * d) / length];
      if (geography.landmasses.some(l => inside(p, l.coast[0]!))) {out.push(`route ${r.from}-${r.to} crosses land`); break;}
    }
  }
  return out;
}

describe('T178 Continents generator', () => {
  for (const size of [46, 72, 96] as const) {
    it(`seeds 1–200 at ${size} regions: valid connected maps joined by ocean routes, or a bounded reported failure (≤ 5%)`, () => {
      let failed = 0;
      const broken: string[] = [];
      for (const seed of SEEDS) {
        const result = generateContinents(seed, size);
        if (!result.ok) {
          // A bounded failure is reported: the whole budget, each attempt's reasons.
          failed++;
          expect(result.attempts).toBe(40);
          expect(result.failures).toHaveLength(40);
          expect(result.failures.every(f => f.constraints.length > 0)).toBe(true);
          continue;
        }
        expect(result.attempts).toBeLessThanOrEqual(40);
        const found = problems(result.map, result.geography, size);
        if (found.length) broken.push(`seed ${seed}: ${found.slice(0, 5).join('; ')}`);
      }
      expect(broken).toEqual([]);
      expect(failed).toBeLessThanOrEqual(SEEDS.length / 20);
    }, SWEEP_TIMEOUT);
  }

  it('the same seed and size give a byte-identical map and geometry; generator 5 is Continents', () => {
    for (const size of [46, 72, 96] as const) for (const seed of [3, 77]) {
      const a = generateContinents(seed, size), b = generateContinents(seed, size);
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
      const board = generateGeographicBoard(seed, {regionCount: size}, CONTINENTS_GENERATOR);
      expect(JSON.stringify(board)).toBe(JSON.stringify(a));
      expect(a.ok).toBe(true);
      if (a.ok) expect([a.map.id, a.map.name]).toEqual([`geographic-5-${size}-${seed}`, 'Continents']);
    }
  }, 120_000);

  it('a different seed gives a different map', () => {
    const a = generateContinents(1, 46), b = generateContinents(2, 46);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(JSON.stringify(a.map)).not.toBe(JSON.stringify(b.map));
  }, 60_000);

  // Pangea's maps, pinned when its lobe machinery moved to lobe-carving.ts for sharing (they were
  // byte-identical before and after); saves will regenerate them from the seed (T180).
  const PANGEA_PINS: Record<string, string> = {
    '46-1': '046374347d7b3f327a1eb0b7ea78e4a6951275e8f3f2393b50fb56f28be14460',
    '72-2': '52b342b48be43085bd6c497025789a824d4181f6c4173d4b6114a13d84064cbb',
    '96-3': '6652c4f9da546e3444a2f37bc89f337c49172b1331becf6b77934eb19742ca00',
  };
  it('Pangea and geographic/1–3 boards are unchanged, and generating Continents leaves them so; only Continents has ocean routes', () => {
    const others = () => [generateGeographicBoard(42), generateGeographicBoard(42, {}, 2), generateGeographicBoard(42, {regionCount: 72}, 3), generateGeographicBoard(5, {regionCount: 46}, PANGEA_GENERATOR)];
    const before = others().map(r => JSON.stringify(r));
    generateContinents(42, 96);
    expect(others().map(r => JSON.stringify(r))).toEqual(before);
    for (const r of others()) if (r.ok) expect('oceanRoutes' in r.map).toBe(false);
    for (const key of Object.keys(PANGEA_PINS)) {
      const [size, seed] = key.split('-').map(Number) as [46 | 72 | 96, number];
      expect(createHash('sha256').update(JSON.stringify(generatePangea(seed, size))).digest('hex'), key).toBe(PANGEA_PINS[key]);
    }
  }, 180_000);

  it('the map validator rejects ocean routes that are not sea lanes across landmasses', () => {
    const result = generateContinents(3, 46);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const map = result.map, [a, b] = map.oceanRoutes![0]!;
    expect(oceanRouteErrors(map)).toEqual([]);
    const sameLandmass = map.provinces.find(p => p.id === a)!.borders[0]!;
    const cases: [GameMap, RegExp][] = [
      [{...map, oceanRoutes: [...map.oceanRoutes!, [b, a]]}, /listed twice/],
      [{...map, oceanRoutes: [...map.oceanRoutes!, [a, sameLandmass]]}, /not a sea lane both ways.*|does not join two landmasses/],
      [{...map, oceanRoutes: [[a, 'nowhere']]}, /unknown province/],
      [{...map, oceanRoutes: [[a, a]]}, /to itself/],
      [{...map, provinces: map.provinces.map(p => p.id === b ? {...p, seaLanes: p.seaLanes.filter(t => t !== a)} : p)}, /not a sea lane both ways/],
    ];
    for (const [bad, reason] of cases) expect(mapErrors(bad).join('\n')).toMatch(reason);
    // A route that is a sea lane both ways but stays on one landmass.
    const inland = {...map, provinces: map.provinces.map(p => p.id === a ? {...p, seaLanes: [...p.seaLanes, sameLandmass]} : p.id === sameLandmass ? {...p, seaLanes: [...p.seaLanes, a]} : p), oceanRoutes: [[a, sameLandmass] as const]};
    expect(oceanRouteErrors(inland)).toEqual([`ocean route '${a}' <-> '${sameLandmass}' does not join two landmasses`]);
    // Ocean routes need landmasses; the reader takes `ocean_routes` and rejects a malformed list.
    const {landmasses: _dropped, ...withoutLandmasses} = map;
    expect(oceanRouteErrors(withoutLandmasses)).toContain('map has ocean routes but no landmasses');
    const json = JSON.parse(JSON.stringify(asJson(map)));
    expect(parseMap(json).ok).toBe(true);
    expect(parseMap({...json, ocean_routes: [[a]]})).toEqual({ok: false, errors: ['map.ocean_routes must be an array of [province, province] pairs']});
  }, 60_000);

  it('reports a bounded failure with its reasons when the attempt budget runs out', () => {
    const rng = new DeterministicRng(5), result = generateContinents(5, 46, {attempts: 0});
    expect(result).toEqual({ok: false, attempts: 0, failures: [], rng: rng.snapshot()});
    for (const attempts of [1, 2]) {
      const r = generateContinents(9, 96, {attempts});
      expect(r.attempts).toBeLessThanOrEqual(attempts);
      if (!r.ok) expect(r.failures.map(f => f.attempt)).toEqual(Array.from({length: attempts}, (_, i) => i + 1));
    }
  }, 60_000);

  it('rejects a region count other than 46, 72 or 96', () => {
    expect(() => generateContinents(1, 50 as ContinentsRegionCount)).toThrow(/46, 72 or 96/);
  });
});
