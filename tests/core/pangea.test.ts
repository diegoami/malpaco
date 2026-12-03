import {describe, expect, it} from 'vitest';
import {generatePangea} from '../../src/core/pangea-geography';
import {generateGeographicBoard, PANGEA_GENERATOR} from '../../src/core/geographic-board';
import {DeterministicRng} from '../../src/core/rng';
import {mapErrors, parseMap} from '../../src/core/map';
import {entryCounts, macroregionBonus} from '../../src/core/macroregions';
import {runAllFairnessChecks} from '../../src/core/board-fairness';
import type {GameMap} from '../../src/core/types';
import type {PangeaGeography, PangeaRegionCount} from '../../src/core/pangea-geography';

// T177: the Pangea generator (one landmass carved into macroregions), seeds 1–200 at each size.
// [designed] counts from the task: 46 → 6–8 macroregions, 72 → 9–12, 96 → 12–16.
const MACROREGIONS: Record<PangeaRegionCount, [number, number]> = {46: [6, 8], 72: [9, 12], 96: [12, 16]};
const SEEDS = Array.from({length: 200}, (_, i) => i + 1);
/** v3's label square (40 px) and spacing (44 px in x or 47 px in y), in Q = 2048 units. */
const Q = 2048, HALF = 20 * Q, GAP_X = 44 * Q, GAP_Y = 47 * Q;
// Generating 200 maps of a size takes minutes (each may retry up to 40 attempts), so each
// size's sweep has its own long timeout rather than the suite default.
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

/** Every per-map property of the Done-when; returns the problems found (empty when the map passes). */
function problems(map: GameMap, geography: PangeaGeography, size: PangeaRegionCount): string[] {
  const out: string[] = [];
  const byId = new Map(map.provinces.map(p => [p.id, p] as const));
  // Validates with landmasses: through the map reader as JSON, and one landmass listing every macroregion.
  const json = {schema: 1, id: map.id, name: map.name, bounds: map.bounds, landmasses: map.landmasses,
    islands: map.islands, provinces: map.provinces.map(p => ({id: p.id, name: p.name, island: p.island, borders: p.borders, sea_lanes: p.seaLanes, polygon: p.polygon, label_at: p.labelAt}))};
  const parsed = parseMap(JSON.parse(JSON.stringify(json)));
  if (!parsed.ok) out.push(`parseMap: ${parsed.errors.join('; ')}`);
  out.push(...mapErrors(map));
  if (map.landmasses?.length !== 1) out.push('not exactly one landmass');
  else if ([...map.landmasses[0]!.macroregions].sort().join() !== map.islands.map(i => i.id).sort().join()) out.push('the landmass does not list every macroregion');
  if (map.provinces.length !== size) out.push(`${map.provinces.length} provinces`);
  // No sea lanes; the land graph is connected.
  if (map.provinces.some(p => p.seaLanes.length)) out.push('a sea lane');
  if (!connected(map.provinces.map(p => p.id), id => byId.get(id)!.borders)) out.push('land graph not connected');
  // Degree caps (C-BRD-04): 2–5 neighbours per province.
  for (const p of map.provinces) if (p.borders.length < 2 || p.borders.length > 5) out.push(`${p.id} has ${p.borders.length} neighbours`);
  // Macroregions: count in range, 3–10 regions each, contiguous, bonus from macroregionBonus.
  const [lo, hi] = MACROREGIONS[size];
  if (map.islands.length < lo || map.islands.length > hi) out.push(`${map.islands.length} macroregions`);
  const entries = entryCounts(map);
  for (const m of map.islands) {
    if (m.provinces.length < 3 || m.provinces.length > 10) out.push(`${m.id} has ${m.provinces.length} regions`);
    if (!connected(m.provinces, id => byId.get(id)!.borders)) out.push(`${m.id} is not contiguous`);
    if (m.bonus !== macroregionBonus(m.provinces.length, entries.get(m.id)!)) out.push(`${m.id} bonus ${m.bonus}`);
  }
  // T176's fairness checks.
  out.push(...runAllFairnessChecks(map));
  // Every region keeps v3's label square, inside its polygon and clear of the other labels.
  map.provinces.forEach((p, i) => {
    if (!squareInside(p.labelAt, p.polygon)) out.push(`${p.id} label square leaves its polygon`);
    for (const o of map.provinces.slice(i + 1))
      if (Math.abs(o.labelAt[0] - p.labelAt[0]) < GAP_X && Math.abs(o.labelAt[1] - p.labelAt[1]) < GAP_Y) out.push(`${p.id} and ${o.id} labels too close`);
  });
  // The geometry matches the map: same provinces, macroregions and one coast whose first ring is the outer one.
  if (geography.provinces.map(p => p.id).join() !== map.provinces.map(p => p.id).join()) out.push('geometry provinces differ');
  if (geography.islands.map(i => i.id).join() !== map.islands.map(i => i.id).join()) out.push('geometry macroregions differ');
  if (geography.landmasses.length !== 1 || !geography.landmasses[0]!.coast.length) out.push('geometry has no coast');
  if (geography.entranceReservations.length) out.push('geometry has sea lanes');
  return out;
}

describe('T177 Pangea generator', () => {
  for (const size of [46, 72, 96] as const) {
    it(`seeds 1–200 at ${size} regions: valid connected maps within the caps, or a bounded reported failure (≤ 5%)`, () => {
      let failed = 0;
      const broken: string[] = [];
      for (const seed of SEEDS) {
        const result = generatePangea(seed, size);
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

  it('the same seed and size give a byte-identical map and geometry; generator 4 is Pangea', () => {
    for (const size of [46, 72, 96] as const) for (const seed of [3, 77]) {
      const a = generatePangea(seed, size), b = generatePangea(seed, size);
      expect(JSON.stringify(b)).toBe(JSON.stringify(a));
      const board = generateGeographicBoard(seed, {regionCount: size}, PANGEA_GENERATOR);
      expect(JSON.stringify(board)).toBe(JSON.stringify(a));
      if (a.ok) expect(a.map.id).toBe(`geographic-4-${size}-${seed}`);
    }
  }, 120_000);

  it('a different seed gives a different map', () => {
    const a = generatePangea(1, 46), b = generatePangea(2, 46);
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(JSON.stringify(a.map)).not.toBe(JSON.stringify(b.map));
  }, 60_000);

  it('generating Pangea leaves geographic/1–3 boards unchanged', () => {
    const before = [generateGeographicBoard(42), generateGeographicBoard(42, {}, 2), generateGeographicBoard(42, {regionCount: 72}, 3)].map(r => JSON.stringify(r));
    generatePangea(42, 96);
    const after = [generateGeographicBoard(42), generateGeographicBoard(42, {}, 2), generateGeographicBoard(42, {regionCount: 72}, 3)].map(r => JSON.stringify(r));
    expect(after).toEqual(before);
  }, 120_000);

  it('reports a bounded failure with its reasons when the attempt budget runs out', () => {
    const rng = new DeterministicRng(5), result = generatePangea(5, 46, {attempts: 0});
    expect(result).toEqual({ok: false, attempts: 0, failures: [], rng: rng.snapshot()});
    for (const attempts of [1, 2]) {
      const r = generatePangea(9, 96, {attempts});
      expect(r.attempts).toBeLessThanOrEqual(attempts);
      if (!r.ok) expect(r.failures.map(f => f.attempt)).toEqual(Array.from({length: attempts}, (_, i) => i + 1));
    }
  }, 60_000);

  it('rejects a region count other than 46, 72 or 96', () => {
    expect(() => generatePangea(1, 50 as PangeaRegionCount)).toThrow(/46, 72 or 96/);
  });
});
