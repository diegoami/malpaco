// T177 Pangea: one seeded landmass of 46, 72 or 96 regions, carved into macroregions.
//
// [designed] throughout (owner decisions #480; rule 13). The hex lattice, label square and
// spacing, noise, region growth (a relaxed geodesic Voronoi) and smoothing are copied from
// `island-geography-v3.ts` (T111), which stays frozen for old replays.
//
// Shape. A compact landmass grown as one blob cannot meet the per-region degree cap (C-BRD-04,
// 2–5 neighbours): on a trivalent hex map interior regions average six neighbours (measured on
// seeds 1–5 at each size: about 40% of regions had 6–8). So the landmass is built from lobes, one
// per macroregion, packed as a cluster with a strait of `STRAIT` hexes between lobes, and fused
// by short land necks (isthmuses). The necks form the macroregion graph, kept within T176's
// remote/hub caps (degree ≤ 5, eccentricity ≤ 4, connected; land borders between macroregions
// count there). Each lobe's regions are seeded as a two-row ladder along its long axis, so most
// regions are coastal and the cap holds. Straits and any water they enclose are coastline only:
// the map has no sea lanes, and adjacency is exactly the shared land borders.
//
// Searched: v3's canvas, region area, label and growth constants. Changed, `[designed]`: about
// 28 hexes per region instead of 26 (≈8% larger), because a 40 px label square fits a 26-hex
// region too rarely once regions must also keep the degree cap; canvases are larger than v3's
// so a cluster with straits fits (bounds follow the land, as v3).
//
// The lattice, lobes, necks, region growth and carving live in `lobe-carving.ts`, shared with
// T178's Continents; the macroregion sizes, the lobe placement and the map are Pangea's own here.
//
// Pure: no DOM, no I/O, no clock; a seeded RNG and integer fixed-point output (rule 14).
import {DeterministicRng} from './rng';
import {runAllFairnessChecks} from './board-fairness';
import {entryCounts, macroregionBonus} from './macroregions';
import {mapErrors} from './map';
import {COL, createLobeKit, HEXES_PER_COUNTRY, LOBE_ASPECT_MAX, LOBE_ASPECT_STEP, MARGIN, MAX_ATTEMPTS, PLACEMENT_TRIES, Q, ROTATIONS, ROW, SIZE_MAX, SIZE_MIN, STRAIT, UNIT_DEGREE_MAX} from './lobe-carving';
import type {Blob, Point} from './lobe-carving';
import type {GameMap, Island, Province, RngSnapshot} from './types';
import type {GeographyCorridor, GeographyCountry, GeographyFailure, GeographyIsland, GeoPoint} from './island-geography';

export type PangeaRegionCount = 46 | 72 | 96;

/** One landmass: its coastline rings and its macroregions. */
export interface PangeaLandmass {
  id: string;
  /**
   * Coastline rings in Q units, each closed implicitly and traced clockwise on screen like every
   * polygon here. `coast[0]` is the outer coast; any further ring is enclosed water (an inland
   * strait or lake) and is drawn as a hole (even-odd fill). Every coast point lies on the
   * polygons of the provinces it bounds, so coast, macroregions and provinces agree exactly.
   */
  coast: GeoPoint[][];
  /** Macroregion ids (the `islands` entries), in order. */
  macroregions: string[];
}

/**
 * The accepted Pangea geometry, analogous to `IslandGeography` (island-geography.ts) so a
 * presentation (T181) can draw it the same way: `islands` are the macroregions, each with its
 * outline polygon and provinces; `provinces` carry their polygon, label point and land borders
 * (`island` names the macroregion); `entranceReservations` is always empty (no sea lanes).
 * `landmasses` adds the one coastline to draw around everything, so the map shows one coast per
 * landmass and macroregion outlines as inner borders. All coordinates are Q (2048) units per px.
 */
export interface PangeaGeography {
  version: 'pangea-geography-v1';
  seed: number;
  regionCount: PangeaRegionCount;
  unitsPerPixel: number;
  bounds: {x: number; y: number; width: number; height: number};
  landmasses: PangeaLandmass[];
  islands: GeographyIsland[];
  provinces: GeographyCountry[];
  entranceReservations: GeographyCorridor[];
}

export type PangeaGeographyResult =
  | {ok: true; geography: PangeaGeography; map: GameMap; attempts: number; failures: GeographyFailure[]; rng: RngSnapshot}
  | {ok: false; attempts: number; failures: GeographyFailure[]; rng: RngSnapshot};

/** [designed] Canvas (about 16% wider and taller than v2/v3's) and macroregion counts per size: 46 → 6–8, 72 → 9–12, 96 → 12–16 (T177). */
const PROFILES: Record<PangeaRegionCount, {width: number; height: number; min: number; max: number}> = {
  46: {width: 1070, height: 630, min: 6, max: 8},
  72: {width: 1340, height: 790, min: 9, max: 12},
  96: {width: 1540, height: 920, min: 12, max: 16},
};

/**
 * Generates a Pangea map: geometry and its playable `GameMap` (one `landmasses` entry, numbered
 * placeholder names, bonuses from `macroregionBonus`). Each attempt is checked against
 * `mapErrors`, the degree caps and `runAllFairnessChecks`; after `attempts` (≤ 40) failures it
 * reports them, like v3.
 */
export function generatePangeaWithRng(rng: DeterministicRng, regionCount: PangeaRegionCount, options: {attempts?: number} = {}): PangeaGeographyResult {
  const profile = PROFILES[regionCount];
  if (!profile) throw Error('Pangea requires 46, 72 or 96 regions.');
  const WIDTH = profile.width, HEIGHT = profile.height;
  const {CELLS, at, noiseField, shape, solidify, growLobe, hopsFrom, eccentricities, fuse, absorb, carveAll} = createLobeKit(rng, WIDTH, HEIGHT);

  /** v3's island sizes, as macroregion sizes: 3–10, summing to the region count. */
  function macroSizes(): number[] {
    const count = rng.nextInt(profile.min, profile.max), sizes = Array.from({length: count}, () => SIZE_MIN);
    for (let left = regionCount - count * SIZE_MIN; left > 0; left--) {
      const open = sizes.flatMap((s, i) => s < SIZE_MAX ? [i] : []);
      sizes[open[rng.nextInt(0, open.length - 1)]!]!++;
    }
    return sizes.sort((a, b) => b - a);
  }

  /**
   * Places one lobe per macroregion, largest first, as a packed cluster: each later lobe keeps
   * `STRAIT` hexes of water from the others. Of `PLACEMENT_TRIES` fitted candidates, ranked by
   * the graph of lobes facing each other across a strait (least diameter, fewest lobes over the
   * degree cap, most lobes faced, nearest the centre), the first whose regions grow within the
   * caps (`growLobe`) is kept, with its regions.
   */
  function placeLobes(sizes: number[], failures: string[]): {lobes: number[][]; regions: number[][][]} | null {
    const noise = noiseField(56), detail = noiseField(22), field = Int32Array.from({length: CELLS}, (_, h) => Math.trunc((noise(at(h)) * 2 + detail(at(h))) / 3));
    const blocked = new Uint8Array(CELLS), lobes: number[][] = [], regions: number[][][] = [], reach: Map<number, number>[] = [], contact: Set<number>[] = [];
    let sx = 0, sy = 0, land = 0;
    for (const [i, size] of sizes.entries()) {
      const target = size * HEXES_PER_COUNTRY, area = target * COL * ROW, aspect = 1024 + Math.min(LOBE_ASPECT_MAX, Math.max(0, size - 4) * LOBE_ASPECT_STEP) + rng.nextInt(0, 256);
      const rx = Math.sqrt((area * aspect) / (1024 * 3.14159)), ry = (rx * 1024) / aspect, rot = ROTATIONS[rng.nextInt(0, ROTATIONS.length - 1)]!;
      const candidates: {hexes: number[]; faced: number[]; diameter: number; overflow: number; contacts: number; spread: number}[] = [];
      for (let t = 0; t < (i === 0 ? 3 : PLACEMENT_TRIES); t++) {
        let blob: Blob;
        if (i === 0) blob = {cx: Math.floor(WIDTH / 2) + rng.nextInt(-40, 40), cy: Math.floor(HEIGHT / 2) + rng.nextInt(-30, 30), rx, ry, rot};
        else {
          // Aim outside a random shore hex of the cluster, away from its centre: every other try half
          // a lobe out, so the lobe wraps the cluster and faces more lobes.
          const anchorLobe = lobes[rng.nextInt(0, lobes.length - 1)]!, anchor = at(anchorLobe[rng.nextInt(0, anchorLobe.length - 1)]!);
          const mx = sx / land, my = sy / land, dx = anchor[0] - mx, dy = anchor[1] - my, len = Math.max(1, Math.sqrt(dx * dx + dy * dy)), out = t % 2 ? (rx + ry) / 4 : (rx + ry) / 2 + STRAIT * COL;
          blob = {cx: Math.round(anchor[0] + (dx * out) / len), cy: Math.round(anchor[1] + (dy * out) / len), rx, ry, rot};
          if (blob.cx < MARGIN + 30 || blob.cx > WIDTH - MARGIN - 30 || blob.cy < MARGIN + 24 || blob.cy > HEIGHT - MARGIN - 24) continue;
        }
        let placed: number[] | null = null, scale = 1024;
        for (let fit = 0; fit < 6; fit++) {
          const hexes = solidify(shape(blob, scale, field, blocked), blob, blocked);
          if (hexes.length >= target * 0.85 && hexes.length <= target * 1.2) {placed = hexes; break;}
          if (!hexes.length) break;
          scale = Math.round(scale * Math.sqrt(target / hexes.length));
        }
        if (!placed) continue;
        const faced = reach.flatMap((r, j) => placed!.some(h => r.has(h)) ? [j] : []);
        if (i > 0 && faced.length === 0) continue;
        const cx = placed.reduce((t2, h) => t2 + at(h)[0], 0) / placed.length, cy = placed.reduce((t2, h) => t2 + at(h)[1], 0) / placed.length;
        // Graph shape if this lobe is kept: its diameter, and lobes it would push over the degree cap.
        const trial = [...contact.map(c => new Set(c)), new Set(faced)];
        for (const j of faced) trial[j]!.add(i);
        const diameter = Math.max(0, ...eccentricities(trial)), overflow = trial.filter(c => c.size > UNIT_DEGREE_MAX).length;
        candidates.push({hexes: placed, faced, diameter, overflow, contacts: Math.min(3, faced.length), spread: i === 0 ? 0 : Math.round((cx - sx / land) ** 2 + (cy - sy / land) ** 2)});
      }
      // The best candidate whose regions grow well: least diameter, fewest lobes over the cap,
      // most lobes faced (up to 3), then nearest the centre.
      candidates.sort((a, b2) => a.diameter - b2.diameter || a.overflow - b2.overflow || b2.contacts - a.contacts || a.spread - b2.spread);
      let chosen: {hexes: number[]; faced: number[]; grown: number[][]} | null = null;
      for (const c of candidates) {const grown = growLobe(c.hexes, size); if (grown) {chosen = {hexes: c.hexes, faced: c.faced, grown}; break;}}
      if (!candidates.length) {failures.push(`placement: lobe ${i} of ${size} regions has no room beside the cluster`); return null;}
      if (!chosen) {failures.push(`placement: no fitted lobe ${i} of ${size} regions grows regions within the caps`); return null;}
      contact.push(new Set(chosen.faced));
      for (const j of chosen.faced) contact[j]!.add(i);
      lobes.push(chosen.hexes); regions.push(chosen.grown);
      for (const h of chosen.hexes) {sx += at(h)[0]; sy += at(h)[1]; land++;}
      // Lobes within STRAIT + 1 hops face each other across a strait; nearer is blocked.
      const r = hopsFrom(chosen.hexes, STRAIT + 1);
      reach.push(new Map([...r].filter(([, d]) => d === STRAIT + 1)));
      for (const [h, d] of r) if (d <= STRAIT) blocked[h] = 1;
    }
    return {lobes, regions};
  }

  /** The playable map of a geography: one landmass, macroregion bonuses, no sea lanes. */
  function toMap(g: PangeaGeography): GameMap {
    const provinces: Province[] = g.provinces.map((p, i) => ({
      id: p.id, name: `Country ${i + 1}`, island: p.island, polygon: p.polygon.map(([x, y]) => [x, y] as const),
      labelAt: [p.labelAt[0], p.labelAt[1]] as const, borders: [...p.borders], seaLanes: [],
    }));
    const landmass = g.landmasses[0]!;
    const unpaid: Island[] = g.islands.map((m, i) => ({id: m.id, name: `Region ${i + 1}`, bonus: 0, provinces: [...m.provinces], landmass: landmass.id}));
    const draft: GameMap = {id: `geographic-4-${g.regionCount}-${g.seed}`, name: 'Pangea', bounds: {...g.bounds}, provinces, islands: unpaid, landmasses: [{id: landmass.id, name: 'Pangea', macroregions: [...landmass.macroregions]}]};
    const entries = entryCounts(draft);
    return {...draft, islands: unpaid.map(m => ({...m, bonus: macroregionBonus(m.provinces.length, entries.get(m.id)!)}))};
  }

  /** One attempt: lobes, necks, regions, outlines, map and every acceptance check. */
  function attempt(failures: string[]): {geography: PangeaGeography; map: GameMap} | null {
    const sizes = macroSizes(), placed = placeLobes(sizes, failures);
    if (!placed) return null;
    const fused = fuse(placed.lobes, placed.regions, failures);
    if (!fused) return null;
    // Neck and lake cells join the nearest region of their macroregion (ties: lower region); a
    // region whose outline or label fails once traced has its macroregion regrown (lobe-carving.ts).
    const carved = carveAll(fused.macros, sizes, absorb(fused.macros, placed.regions), failures);
    if (!carved) return null;
    const coast = carved.coasts[0]!, coastPoints = coast[0]!, xs = coastPoints.map(p => p[0]), ys = coastPoints.map(p => p[1]), pad = 20 * Q;
    const bx = Math.max(0, Math.min(...xs) - pad), by = Math.max(0, Math.min(...ys) - pad);
    const bounds = {x: bx, y: by, width: Math.min(WIDTH * Q, Math.max(...xs) + pad) - bx, height: Math.min(HEIGHT * Q, Math.max(...ys) + pad) - by};
    const order = (s: Set<string>) => [...s].sort((a, b) => Number(a.slice(9)) - Number(b.slice(9)));
    const mutable = (ring: readonly Point[]): GeoPoint[] => ring.map(([x, y]) => [x, y]);
    const macroIds = fused.macros.map((_, i) => `macroregion_${i}`);
    const geography: PangeaGeography = {
      version: 'pangea-geography-v1', seed: rng.seed, regionCount, unitsPerPixel: Q, bounds,
      landmasses: [{id: 'landmass_0', coast: coast.map(mutable), macroregions: macroIds}],
      islands: macroIds.map((id, i) => ({id, polygon: mutable(carved.macroPolygons[i]!), provinces: carved.carved.filter(c => c.macro === id).map(c => c.id)})),
      provinces: carved.carved.map(c => ({id: c.id, island: c.macro, polygon: mutable(c.polygon), labelAt: [c.labelAt[0], c.labelAt[1]], borders: order(c.borders)})),
      entranceReservations: [],
    };
    const map = toMap(geography), invalid = [...mapErrors(map), ...runAllFairnessChecks(map)];
    if (invalid.length) {failures.push(...invalid.map(v => `fairness: ${v}`)); return null;}
    return {geography, map};
  }

  const requested = options.attempts ?? MAX_ATTEMPTS, budget = Number.isFinite(requested) ? Math.max(0, Math.min(MAX_ATTEMPTS, Math.floor(requested))) : 0;
  const failures: GeographyFailure[] = [];
  for (let n = 1; n <= budget; n++) {
    const reasons: string[] = [], made = attempt(reasons);
    if (made) return {ok: true, ...made, attempts: n, failures, rng: rng.snapshot()};
    failures.push({attempt: n, constraints: reasons});
  }
  return {ok: false, attempts: budget, failures, rng: rng.snapshot()};
}

export function generatePangea(seed: number, regionCount: PangeaRegionCount, options: {attempts?: number} = {}): PangeaGeographyResult {
  return generatePangeaWithRng(new DeterministicRng(seed), regionCount, options);
}
