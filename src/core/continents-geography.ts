// T178 Continents: several seeded landmasses of 46, 72 or 96 regions in all, each carved into
// macroregions, joined by ocean routes.
//
// [designed] throughout (owner decisions #480; rule 13). Each landmass is built as T177's Pangea
// builds its one landmass (`lobe-carving.ts`, shared): one lobe per macroregion, packed with a
// `STRAIT` of water between lobes and fused by land necks, regions grown as a two-row ladder per
// lobe, outlines carved from shared smoothed chains. Here the lobes of different landmasses keep
// at least `OCEAN` hexes of open water between them, so the landmasses read as separate coasts.
//
// Ocean routes (owner, #480 comments). The landmasses are never disconnected: straight routes
// between coastal provinces of two landmasses join them into one graph (a spanning tree of the
// shortest routes), every landmass gets at least two, and further routes are added while some
// macroregion is more than `UNIT_ECCENTRICITY_MAX` crossings from another. A route is an
// ordinary sea lane (attack and move adjacency, no new constant) listed in `GameMap.oceanRoutes`.
// It keeps the sea-lane rules of v3 (`island-geography-v3.ts`, T35): at most two per province,
// within the province degree cap (C-BRD-04), at least 20 px long, ports 10 px apart, no crossing
// of another route; it may be longer than an island lane, up to `ROUTE_MAX`, and never crosses
// land (another landmass or its own) away from its two ports.
//
// Searched: Pangea's constants (lattice, lobes, necks, region growth). New, `[designed]`: the
// landmass counts (46 → 3, 72 → 3–4, 96 → 4–5, from the task), the landmass size spread, about
// `MACRO_TARGET` regions per macroregion, `OCEAN`, `OCEAN_SLACK`, `ROUTE_MAX`, the canvases.
// Landmasses pay no bonus (#480); macroregions pay `macroregionBonus`.
//
// Pure: no DOM, no I/O, no clock; a seeded RNG and integer fixed-point output (rule 14).
import {DeterministicRng} from './rng';
import {runAllFairnessChecks} from './board-fairness';
import {entryCounts, macroregionBonus} from './macroregions';
import {mapErrors} from './map';
import {COL, createLobeKit, DEGREE_MAX, HEXES_PER_COUNTRY, LOBE_ASPECT_MAX, LOBE_ASPECT_STEP, MARGIN, MAX_ATTEMPTS, PLACEMENT_TRIES, Q, ROTATIONS, ROW, SIZE_MAX, SIZE_MIN, STRAIT, UNIT_DEGREE_MAX, UNIT_ECCENTRICITY_MAX} from './lobe-carving';
import type {Blob, Point} from './lobe-carving';
import type {PangeaLandmass} from './pangea-geography';
import type {GameMap, Island, Landmass, Province, RngSnapshot} from './types';
import type {GeographyCorridor, GeographyCountry, GeographyFailure, GeographyIsland, GeoPoint} from './island-geography';

export type ContinentsRegionCount = 46 | 72 | 96;
/** One landmass: its coast rings (outer first, then enclosed water) and its macroregions, as Pangea's. */
export type ContinentsLandmass = PangeaLandmass;

/**
 * The accepted Continents geometry, analogous to `PangeaGeography` so a presentation (T181) can
 * draw it the same way: `landmasses` carry one coast each, `islands` are the macroregions (outline
 * and provinces), `provinces` their polygon, label point and land borders. `oceanRoutes` are the
 * routes as `{from, to, points: [port of from, port of to]}`: each port is a vertex of its
 * province's polygon on its landmass's outer coast, and the straight line between them crosses
 * no land. `entranceReservations` lists the same routes, as `IslandGeography` lists its lanes.
 * All coordinates are Q (2048) units per px.
 */
export interface ContinentsGeography {
  version: 'continents-geography-v1';
  seed: number;
  regionCount: ContinentsRegionCount;
  unitsPerPixel: number;
  bounds: {x: number; y: number; width: number; height: number};
  landmasses: ContinentsLandmass[];
  islands: GeographyIsland[];
  provinces: GeographyCountry[];
  oceanRoutes: GeographyCorridor[];
  entranceReservations: GeographyCorridor[];
}

export type ContinentsGeographyResult =
  | {ok: true; geography: ContinentsGeography; map: GameMap; attempts: number; failures: GeographyFailure[]; rng: RngSnapshot}
  | {ok: false; attempts: number; failures: GeographyFailure[]; rng: RngSnapshot};

/** [designed] Canvas (about 15% wider and taller than Pangea's, for the open water) and landmass counts per size (T178). */
const PROFILES: Record<ContinentsRegionCount, {width: number; height: number; min: number; max: number}> = {
  46: {width: 1240, height: 730, min: 3, max: 3},
  72: {width: 1540, height: 910, min: 3, max: 4},
  96: {width: 1780, height: 1060, min: 4, max: 5},
};
/** [designed] Landmass sizes stay within 3/4 and 5/4 of the mean (in quarters). */
const LANDMASS_SPREAD_MIN = 3, LANDMASS_SPREAD_MAX = 5;
/** [designed] About this many regions per macroregion (Pangea's means are 6–7); at least two macroregions per landmass (the task's hazard). */
const MACRO_TARGET = 8, MACROS_MIN = 2;
/** [designed] Open water between landmasses, in hexes (≈65 px, more than twice a strait). */
const OCEAN = 5;
/** [designed] A new landmass starts within OCEAN + OCEAN_SLACK hexes of land already placed, so some routes stay short. */
const OCEAN_SLACK = 4;
/** v3's sea-lane rules (T35): length floor, port clearance (Manhattan) and the land clearance at each end, in px; at most two lanes per province. */
const ROUTE_MIN = 20, PORT_GAP = 10, PORT_CLEAR = 10, LANES_MAX = 2;
/** [designed] Longest ocean route, in px (about a quarter of the widest canvas). */
const ROUTE_MAX = 440;

/**
 * Generates a Continents map: geometry and its playable `GameMap` (`landmasses`, `oceanRoutes`,
 * numbered placeholder names, bonuses from `macroregionBonus`). Each attempt is checked against
 * `mapErrors`, the degree caps and `runAllFairnessChecks`; after `attempts` (≤ 40) failures it
 * reports them, like Pangea.
 */
export function generateContinentsWithRng(rng: DeterministicRng, regionCount: ContinentsRegionCount, options: {attempts?: number} = {}): ContinentsGeographyResult {
  const profile = PROFILES[regionCount];
  if (!profile) throw Error('Continents requires 46, 72 or 96 regions.');
  const WIDTH = profile.width, HEIGHT = profile.height;
  const {CELLS, at, noiseField, shape, solidify, growLobe, hopsFrom, eccentricities, fuse, absorb, carveAll, segmentsCross, inside} = createLobeKit(rng, WIDTH, HEIGHT);

  /** Landmass sizes (largest first), each split into macroregions of 3–10 regions (largest first). */
  function plan(): number[][] {
    const count = rng.nextInt(profile.min, profile.max);
    const lo = Math.floor((regionCount * LANDMASS_SPREAD_MIN) / (4 * count)), hi = Math.ceil((regionCount * LANDMASS_SPREAD_MAX) / (4 * count));
    const totals = Array.from({length: count}, () => lo);
    for (let left = regionCount - count * lo; left > 0; left--) {
      const open = totals.flatMap((s, i) => s < hi ? [i] : []);
      totals[open[rng.nextInt(0, open.length - 1)]!]!++;
    }
    return totals.sort((a, b) => b - a).map(n => {
      const m = Math.max(MACROS_MIN, Math.ceil(n / MACRO_TARGET)), sizes = Array.from({length: m}, () => SIZE_MIN);
      for (let left = n - m * SIZE_MIN; left > 0; left--) {
        const open = sizes.flatMap((s, i) => s < SIZE_MAX ? [i] : []);
        sizes[open[rng.nextInt(0, open.length - 1)]!]!++;
      }
      return sizes.sort((a, b) => b - a);
    });
  }

  interface Lobe {landmass: number; hexes: number[]; regions: number[][]; near: Map<number, number>}

  /**
   * Places the lobes landmass by landmass. A landmass's first lobe goes beyond `OCEAN` hexes of
   * the land already placed but within `OCEAN + OCEAN_SLACK` (the first at the canvas centre);
   * its later lobes pack around it as Pangea's do, a `STRAIT` from their own landmass and beyond
   * `OCEAN` from every other. Candidates are ranked as Pangea ranks them; a first lobe prefers
   * facing more landmasses, then the centre.
   */
  function placeLobes(plans: number[][], failures: string[]): Lobe[] | null {
    const noise = noiseField(56), detail = noiseField(22), field = Int32Array.from({length: CELLS}, (_, h) => Math.trunc((noise(at(h)) * 2 + detail(at(h))) / 3));
    const lobes: Lobe[] = [];
    let sx = 0, sy = 0, land = 0;
    for (const [k, sizes] of plans.entries()) {
      const own: number[] = [], contact: Set<number>[] = [];
      let ox = 0, oy = 0, oland = 0;
      for (const [j, size] of sizes.entries()) {
        const taken = new Uint8Array(CELLS);
        for (const l of lobes) for (const [h, d] of l.near) if (d <= (l.landmass === k ? STRAIT : OCEAN)) taken[h] = 1;
        const target = size * HEXES_PER_COUNTRY, area = target * COL * ROW, aspect = 1024 + Math.min(LOBE_ASPECT_MAX, Math.max(0, size - 4) * LOBE_ASPECT_STEP) + rng.nextInt(0, 256);
        const rx = Math.sqrt((area * aspect) / (1024 * 3.14159)), ry = (rx * 1024) / aspect, rot = ROTATIONS[rng.nextInt(0, ROTATIONS.length - 1)]!;
        const candidates: {hexes: number[]; faced: number[]; diameter: number; overflow: number; contacts: number; spread: number}[] = [];
        const first = lobes.length === 0;
        for (let t = 0; t < (first ? 3 : PLACEMENT_TRIES); t++) {
          let blob: Blob;
          if (first) blob = {cx: Math.floor(WIDTH / 2) + rng.nextInt(-40, 40), cy: Math.floor(HEIGHT / 2) + rng.nextInt(-30, 30), rx, ry, rot};
          else {
            // Aim outside a random shore hex, away from the centre of the land it grows from:
            // for a first lobe, any land and across the ocean; else its own landmass, as Pangea.
            const pool = j === 0 ? lobes.map(l => l.hexes) : own.map(i => lobes[i]!.hexes);
            const anchorLobe = pool[rng.nextInt(0, pool.length - 1)]!, anchor = at(anchorLobe[rng.nextInt(0, anchorLobe.length - 1)]!);
            const mx = j === 0 ? sx / land : ox / oland, my = j === 0 ? sy / land : oy / oland, dx = anchor[0] - mx, dy = anchor[1] - my, len = Math.max(1, Math.sqrt(dx * dx + dy * dy));
            const out = j === 0 ? (rx + ry) / 2 + (OCEAN + 1 + (t % 2) * 2) * COL : t % 2 ? (rx + ry) / 4 : (rx + ry) / 2 + STRAIT * COL;
            blob = {cx: Math.round(anchor[0] + (dx * out) / len), cy: Math.round(anchor[1] + (dy * out) / len), rx, ry, rot};
            if (blob.cx < MARGIN + 30 || blob.cx > WIDTH - MARGIN - 30 || blob.cy < MARGIN + 24 || blob.cy > HEIGHT - MARGIN - 24) continue;
          }
          let placed: number[] | null = null, scale = 1024;
          for (let fit = 0; fit < 6; fit++) {
            const hexes = solidify(shape(blob, scale, field, taken), blob, taken);
            if (hexes.length >= target * 0.85 && hexes.length <= target * 1.2) {placed = hexes; break;}
            if (!hexes.length) break;
            scale = Math.round(scale * Math.sqrt(target / hexes.length));
          }
          if (!placed) continue;
          const cx = placed.reduce((s, h) => s + at(h)[0], 0) / placed.length, cy = placed.reduce((s, h) => s + at(h)[1], 0) / placed.length;
          if (j === 0 && !first) {
            // A first lobe must come within OCEAN + OCEAN_SLACK of some land; it prefers facing more landmasses.
            const facing = new Set(lobes.filter(l => placed!.some(h => l.near.has(h))).map(l => l.landmass));
            if (!facing.size) continue;
            candidates.push({hexes: placed, faced: [], diameter: 0, overflow: 0, contacts: Math.min(3, facing.size), spread: Math.round((cx - sx / land) ** 2 + (cy - sy / land) ** 2)});
            continue;
          }
          const faced = own.flatMap((i, n) => placed!.some(h => lobes[i]!.near.get(h) === STRAIT + 1) ? [n] : []);
          if (j > 0 && faced.length === 0) continue;
          const trial = [...contact.map(c => new Set(c)), new Set(faced)];
          for (const n of faced) trial[n]!.add(j);
          const diameter = Math.max(0, ...eccentricities(trial)), overflow = trial.filter(c => c.size > UNIT_DEGREE_MAX).length;
          candidates.push({hexes: placed, faced, diameter, overflow, contacts: Math.min(3, faced.length), spread: j === 0 ? 0 : Math.round((cx - ox / oland) ** 2 + (cy - oy / oland) ** 2)});
        }
        candidates.sort((a, b) => a.diameter - b.diameter || a.overflow - b.overflow || b.contacts - a.contacts || a.spread - b.spread);
        let chosen: {hexes: number[]; faced: number[]; grown: number[][]} | null = null;
        for (const c of candidates) {const grown = growLobe(c.hexes, size); if (grown) {chosen = {hexes: c.hexes, faced: c.faced, grown}; break;}}
        if (!candidates.length) {failures.push(`placement: lobe ${j} of landmass ${k} (${size} regions) has no room`); return null;}
        if (!chosen) {failures.push(`placement: no fitted lobe ${j} of landmass ${k} (${size} regions) grows regions within the caps`); return null;}
        contact.push(new Set(chosen.faced));
        for (const n of chosen.faced) contact[n]!.add(j);
        own.push(lobes.length);
        lobes.push({landmass: k, hexes: chosen.hexes, regions: chosen.grown, near: hopsFrom(chosen.hexes, OCEAN + OCEAN_SLACK)});
        for (const h of chosen.hexes) {sx += at(h)[0]; sy += at(h)[1]; land++; ox += at(h)[0]; oy += at(h)[1]; oland++;}
      }
    }
    return lobes;
  }

  interface Route {a: number; b: number; s: Point; t: Point; d: number}

  /**
   * Chooses the ocean routes between `provinces` (see the header): Kruskal over the shortest
   * clear routes joins the landmasses, then each landmass gets a second route, then routes are
   * added that most reduce the macroregion graph's eccentricities while it exceeds the cap.
   */
  function chooseRoutes(
    provinces: {macro: number; landmass: number; polygon: Point[]; borders: number}[],
    coasts: Point[][][], graph: Set<number>[], landmassCount: number, failures: string[],
  ): Route[] | null {
    // Ports: polygon vertices on the province's landmass's outer coast.
    const outer = coasts.map(c => new Set(c[0]!.map(p => `${p[0]},${p[1]}`)));
    const ports = provinces.map(p => p.polygon.filter(v => outer[p.landmass]!.has(`${v[0]},${v[1]}`)));
    const edges: {a: Point; b: Point; x0: number; x1: number; y0: number; y1: number}[] = [];
    for (const c of coasts) for (const ring of c) for (let i = 0; i < ring.length; i++) {
      const a = ring[i]!, b = ring[(i + 1) % ring.length]!;
      edges.push({a, b, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1])});
    }
    const onLand = (p: Point) => coasts.some(c => c.filter(ring => inside(p, ring)).length % 2 === 1);
    /** Away from its ports (PORT_CLEAR px at each end) the route crosses no coast and lies in water. */
    const clear = (s: Point, t: Point, length: number): boolean => {
      const trim = (PORT_CLEAR * Q) / length;
      const u: Point = [Math.round(s[0] + (t[0] - s[0]) * trim), Math.round(s[1] + (t[1] - s[1]) * trim)];
      const v: Point = [Math.round(t[0] + (s[0] - t[0]) * trim), Math.round(t[1] + (s[1] - t[1]) * trim)];
      const x0 = Math.min(u[0], v[0]), x1 = Math.max(u[0], v[0]), y0 = Math.min(u[1], v[1]), y1 = Math.max(u[1], v[1]);
      for (const e of edges) if (e.x1 >= x0 && e.x0 <= x1 && e.y1 >= y0 && e.y0 <= y1 && segmentsCross(u, v, e.a, e.b)) return false;
      return !onLand(u) && !onLand([Math.round((u[0] + v[0]) / 2), Math.round((u[1] + v[1]) / 2)]);
    };
    // Candidates: per province pair on two landmasses, the closest pair of ports, if within range.
    const candidates: Route[] = [];
    const max2 = (ROUTE_MAX * Q) ** 2, min2 = (ROUTE_MIN * Q) ** 2;
    for (let a = 0; a < provinces.length; a++) for (let b = a + 1; b < provinces.length; b++) {
      if (provinces[a]!.landmass === provinces[b]!.landmass) continue;
      let best: Route | null = null;
      for (const s of ports[a]!) for (const t of ports[b]!) {
        const d = (s[0] - t[0]) ** 2 + (s[1] - t[1]) ** 2;
        if (d <= max2 && d >= min2 && (!best || d < best.d)) best = {a, b, s, t, d};
      }
      if (best) candidates.push(best);
    }
    candidates.sort((x, y) => x.d - y.d || x.a - y.a || x.b - y.b);
    const clearCache = new Map<Route, boolean>();
    const isClear = (r: Route) => {let c = clearCache.get(r); if (c === undefined) {c = clear(r.s, r.t, Math.sqrt(r.d)); clearCache.set(r, c);} return c;};
    const chosen: Route[] = [], lanes = provinces.map(() => 0), perLandmass = Array.from({length: landmassCount}, () => 0);
    const units = graph.map(s => new Set(s));
    const far = (p: Point, q: Point) => Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) >= PORT_GAP * Q;
    const valid = (r: Route): boolean => {
      const pa = provinces[r.a]!, pb = provinces[r.b]!;
      if (lanes[r.a]! >= LANES_MAX || lanes[r.b]! >= LANES_MAX) return false;
      if (pa.borders + lanes[r.a]! >= DEGREE_MAX || pb.borders + lanes[r.b]! >= DEGREE_MAX) return false;
      if (!units[pa.macro]!.has(pb.macro) && (units[pa.macro]!.size >= UNIT_DEGREE_MAX || units[pb.macro]!.size >= UNIT_DEGREE_MAX)) return false;
      for (const o of chosen) {
        if ((o.a === r.a && o.b === r.b) || segmentsCross(r.s, r.t, o.s, o.t)) return false;
        if (!far(o.s, r.s) || !far(o.s, r.t) || !far(o.t, r.s) || !far(o.t, r.t)) return false;
      }
      return isClear(r);
    };
    const add = (r: Route) => {
      chosen.push(r); lanes[r.a]!++; lanes[r.b]!++;
      const pa = provinces[r.a]!, pb = provinces[r.b]!;
      perLandmass[pa.landmass]!++; perLandmass[pb.landmass]!++;
      units[pa.macro]!.add(pb.macro); units[pb.macro]!.add(pa.macro);
    };
    // 1. Join the landmasses (Kruskal on the shortest clear routes).
    const group = Array.from({length: landmassCount}, (_, i) => i), find = (i: number): number => group[i] === i ? i : (group[i] = find(group[i]!));
    for (const r of candidates) {
      const ga = find(provinces[r.a]!.landmass), gb = find(provinces[r.b]!.landmass);
      if (ga !== gb && valid(r)) {add(r); group[ga] = gb;}
    }
    if (new Set(group.map((_, i) => find(i))).size > 1) {failures.push('routes: the landmasses are not all joined'); return null;}
    // 2. A second route for every landmass with one (no continent is a single-entry fortress).
    for (let k = 0; k < landmassCount; k++) for (const r of candidates) {
      if (perLandmass[k]! >= 2) break;
      if ((provinces[r.a]!.landmass === k || provinces[r.b]!.landmass === k) && valid(r)) add(r);
    }
    if (perLandmass.some(n => n < 2)) {failures.push('routes: a landmass has fewer than two ocean routes'); return null;}
    // 3. While a macroregion is too remote, add the route that most reduces the eccentricities.
    const score = () => {const e = eccentricities(units); return [Math.max(...e), e.reduce((s, x) => s + x, 0)] as const;};
    for (let [worst, total] = score(); worst > UNIT_ECCENTRICITY_MAX;) {
      let pick: Route | null = null, pickScore = [worst, total] as const;
      for (const r of candidates) {
        const ma = provinces[r.a]!.macro, mb = provinces[r.b]!.macro;
        if (units[ma]!.has(mb) || !valid(r)) continue;
        units[ma]!.add(mb); units[mb]!.add(ma);
        const s = score();
        units[ma]!.delete(mb); units[mb]!.delete(ma);
        if (s[0] < pickScore[0] || (s[0] === pickScore[0] && s[1] < pickScore[1])) {pick = r; pickScore = s;}
      }
      if (!pick) {failures.push(`routes: a macroregion stays more than ${UNIT_ECCENTRICITY_MAX} crossings from another`); return null;}
      add(pick);
      [worst, total] = pickScore;
    }
    return chosen;
  }

  /** The playable map: landmasses, macroregion bonuses, ocean routes as sea lanes. */
  function toMap(g: ContinentsGeography): GameMap {
    const lanesOf = new Map<string, string[]>();
    for (const r of g.oceanRoutes) {(lanesOf.get(r.from) ?? lanesOf.set(r.from, []).get(r.from)!).push(r.to); (lanesOf.get(r.to) ?? lanesOf.set(r.to, []).get(r.to)!).push(r.from);}
    const order = (ids: string[]) => [...ids].sort((a, b) => Number(a.slice(9)) - Number(b.slice(9)));
    const provinces: Province[] = g.provinces.map((p, i) => ({
      id: p.id, name: `Country ${i + 1}`, island: p.island, polygon: p.polygon.map(([x, y]) => [x, y] as const),
      labelAt: [p.labelAt[0], p.labelAt[1]] as const, borders: [...p.borders], seaLanes: order(lanesOf.get(p.id) ?? []),
    }));
    const landmassOf = new Map(g.landmasses.flatMap(l => l.macroregions.map(m => [m, l.id] as const)));
    const unpaid: Island[] = g.islands.map((m, i) => ({id: m.id, name: `Region ${i + 1}`, bonus: 0, provinces: [...m.provinces], landmass: landmassOf.get(m.id)!}));
    const landmasses: Landmass[] = g.landmasses.map((l, k) => ({id: l.id, name: `Continent ${k + 1}`, macroregions: [...l.macroregions]}));
    const draft: GameMap = {id: `geographic-5-${g.regionCount}-${g.seed}`, name: 'Continents', bounds: {...g.bounds}, provinces, islands: unpaid, landmasses,
      oceanRoutes: g.oceanRoutes.map(r => [r.from, r.to] as const)};
    const entries = entryCounts(draft);
    return {...draft, islands: unpaid.map(m => ({...m, bonus: macroregionBonus(m.provinces.length, entries.get(m.id)!)}))};
  }

  /** One attempt: lobes, necks, regions, outlines, routes, map and every acceptance check. */
  function attempt(failures: string[]): {geography: ContinentsGeography; map: GameMap} | null {
    const plans = plan(), lobes = placeLobes(plans, failures);
    if (!lobes) return null;
    // Necks within each landmass; macroregion indices run landmass by landmass.
    const macros: number[][] = [], regions: number[][][] = [], graph: Set<number>[] = [], groups: number[][] = [];
    for (let k = 0; k < plans.length; k++) {
      const mine = lobes.filter(l => l.landmass === k), fused = fuse(mine.map(l => l.hexes), mine.map(l => l.regions), failures);
      if (!fused) return null;
      const base = macros.length;
      groups.push(fused.macros.map((_, i) => base + i));
      macros.push(...fused.macros); regions.push(...mine.map(l => l.regions));
      graph.push(...fused.graph.map(s => new Set([...s].map(i => base + i))));
    }
    const owner = new Int16Array(CELLS).fill(-1);
    for (const [m, hexes] of macros.entries()) for (const h of hexes) {
      if (owner[h] !== -1) {failures.push('landmasses: a landmass encloses another'); return null;}
      owner[h] = m;
    }
    const sizes = plans.flat(), carved = carveAll(macros, sizes, absorb(macros, regions), failures, groups);
    if (!carved) return null;
    const landmassOfMacro = groups.flatMap((g, k) => g.map(() => k));
    const macroIndex = (id: string) => Number(id.slice(12));
    const routes = chooseRoutes(carved.carved.map(c => ({macro: macroIndex(c.macro), landmass: landmassOfMacro[macroIndex(c.macro)]!, polygon: c.polygon, borders: c.borders.size})),
      carved.coasts, graph, plans.length, failures);
    if (!routes) return null;
    const outerPoints = carved.coasts.flatMap(c => c[0]!), xs = outerPoints.map(p => p[0]), ys = outerPoints.map(p => p[1]), pad = 20 * Q;
    const bx = Math.max(0, Math.min(...xs) - pad), by = Math.max(0, Math.min(...ys) - pad);
    const bounds = {x: bx, y: by, width: Math.min(WIDTH * Q, Math.max(...xs) + pad) - bx, height: Math.min(HEIGHT * Q, Math.max(...ys) + pad) - by};
    const order = (s: Set<string>) => [...s].sort((a, b) => Number(a.slice(9)) - Number(b.slice(9)));
    const mutable = (ring: readonly Point[]): GeoPoint[] => ring.map(([x, y]) => [x, y]);
    const macroIds = macros.map((_, i) => `macroregion_${i}`);
    const corridors: GeographyCorridor[] = routes.map(r => ({from: carved.carved[r.a]!.id, to: carved.carved[r.b]!.id, points: [[r.s[0], r.s[1]], [r.t[0], r.t[1]]]}));
    const geography: ContinentsGeography = {
      version: 'continents-geography-v1', seed: rng.seed, regionCount, unitsPerPixel: Q, bounds,
      landmasses: groups.map((g, k) => ({id: `landmass_${k}`, coast: carved.coasts[k]!.map(mutable), macroregions: g.map(m => macroIds[m]!)})),
      islands: macroIds.map((id, i) => ({id, polygon: mutable(carved.macroPolygons[i]!), provinces: carved.carved.filter(c => c.macro === id).map(c => c.id)})),
      provinces: carved.carved.map(c => ({id: c.id, island: c.macro, polygon: mutable(c.polygon), labelAt: [c.labelAt[0], c.labelAt[1]], borders: order(c.borders)})),
      oceanRoutes: corridors,
      entranceReservations: corridors.map(r => ({from: r.from, to: r.to, points: r.points.map(([x, y]) => [x, y])})),
    };
    const map = toMap(geography), invalid = [...mapErrors(map), ...runAllFairnessChecks(map)];
    for (const p of map.provinces) if (p.borders.length + p.seaLanes.length > DEGREE_MAX) invalid.push(`degree: ${p.id} has more than ${DEGREE_MAX} neighbours`);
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

export function generateContinents(seed: number, regionCount: ContinentsRegionCount, options: {attempts?: number} = {}): ContinentsGeographyResult {
  return generateContinentsWithRng(new DeterministicRng(seed), regionCount, options);
}
