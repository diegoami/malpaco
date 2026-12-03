// Lobe machinery shared by the landmass generators: T177 Pangea (`pangea-geography.ts`) and
// T178 Continents (`continents-geography.ts`). Moved out of `pangea-geography.ts` unchanged in
// effect (Pangea's maps stay byte-identical): the hex lattice, noise, lobe shapes, v3's region
// growth, the necks that fuse lobes into a landmass, outline carving, labels and the degree caps.
// Every constant keeps the provenance it had there (see `pangea-geography.ts`'s header; rule 13).
//
// `createLobeKit` binds the helpers to one generator run (its RNG and canvas); the RNG is drawn
// only where the caller calls a helper that draws, in the caller's order.
//
// Pure: no DOM, no I/O, no clock; a seeded RNG and integer fixed-point output (rule 14).
import type {DeterministicRng} from './rng';

export type Point = readonly [number, number];

/** Fixed point, as v1–v3: 2048 units per CSS px. */
export const Q = 2048;
export const MARGIN = 14;
/** v3's hex lattice: 14 px columns, 12 px rows, corners on integer px. */
export const COL = 14, ROW = 12;
export const CORNERS: readonly Point[] = [[0, -8], [7, -4], [7, 4], [0, 8], [-7, 4], [-7, -4]];
/** [designed] About 28 hexes (≈4700 px²) per region; v3 uses 26 (see `pangea-geography.ts`'s header). */
export const HEXES_PER_COUNTRY = 28;
/** Macroregion sizes, as v3's island sizes. */
export const SIZE_MIN = 3, SIZE_MAX = 10;
/** v1's hit square and label spacing, as v3. */
export const LABEL_SQUARE = 40, LABEL_GAP_X = 44, LABEL_GAP_Y = 47;
/** [designed] Margin, in px, by which the hex-level label forecast exceeds the label square. */
export const LABEL_SLACK = 0; // measured: 1 px already rejects almost every 28-hex region (the forecast is hex-quantised)
/** v3's smoothing passes. */
export const SMOOTHING = 6;
/** [designed] Water between lobes that do not touch, in hexes (≈24 px): their coasts never meet once smoothed. */
export const STRAIT = 2;
/** [designed] Half-length of a land neck along its strait, in px (a neck is about 4–5 hexes long). */
export const NECK_RADIUS = 30;
/** [designed] Lobe elongation: aspect × 1024 grows by STEP per region over 4, up to MAX (a two-row ladder of regions). */
export const LOBE_ASPECT_STEP = 128, LOBE_ASPECT_MAX = 800;
/** [designed] Lobe placements tried per macroregion; candidates are ranked by the macroregion graph they make. */
export const PLACEMENT_TRIES = 14;
/** [designed] Regrowths of one macroregion until no region is undersized (v3 allows 8 per placement and 3 placements). */
export const REGION_TRIES = 24;
/** [designed] Growths tried on a placement candidate before the next candidate is tried. */
export const LOBE_TRIES = 8;
/** [designed] Rounds of regrowing the macroregions that break the degree caps before an attempt is abandoned. */
export const REGION_ROUNDS = 30;
/** [designed] Carves per attempt; between them the macroregion of a region whose outline or label failed is regrown. */
export const CARVE_PASSES = 6;
/** C-BRD-04: total neighbours per province. Regions are grown on land borders; a generator with sea lanes adds them within the cap. */
export const DEGREE_MIN = 2, DEGREE_MAX = 5;
/** C-BRD-01 as T176 reads it: macroregion graph degree and eccentricity caps. */
export const UNIT_DEGREE_MAX = 5, UNIT_ECCENTRICITY_MAX = 4;
/** [designed] Attempts before reporting failure, as v3. */
export const MAX_ATTEMPTS = 40;
/** cos/sin × 1024 for 0°, 22.5°, … 157.5°, as v3. */
export const ROTATIONS: readonly Point[] = [[1024, 0], [946, 392], [724, 724], [392, 946], [0, 1024], [-392, 946], [-724, 724], [-946, 392]];

export interface Blob {cx: number; cy: number; rx: number; ry: number; rot: Point}
export interface Carved {id: string; macro: string; hexes: Set<number>; polygon: Point[]; labelAt: Point; borders: Set<string>}

/** The shared helpers, bound to one run's RNG and a canvas of `WIDTH` × `HEIGHT` px. */
export function createLobeKit(rng: DeterministicRng, WIDTH: number, HEIGHT: number) {
  const COLS = Math.floor((WIDTH - 2 * MARGIN) / COL), ROWS = Math.floor((HEIGHT - 2 * MARGIN) / ROW), CELLS = COLS * ROWS;
  const centre = (c: number, r: number): Point => [MARGIN + 7 + c * COL + (r % 2 ? 7 : 0), MARGIN + 8 + r * ROW];
  const hexId = (c: number, r: number) => r * COLS + c;
  const hexCol = (h: number) => h % COLS, hexRow = (h: number) => Math.floor(h / COLS);
  const at = (h: number) => centre(hexCol(h), hexRow(h));
  /** Neighbour across edge k (from corner k to corner k+1), odd rows shifted right. */
  const neighbour = (h: number, k: number): number => {
    const c = hexCol(h), r = hexRow(h), odd = r % 2;
    const [dc, dr] = ([[odd, -1], [1, 0], [odd, 1], [odd - 1, 1], [-1, 0], [odd - 1, -1]] as const)[k]!;
    const nc = c + dc, nr = r + dr;
    return nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS ? -1 : hexId(nc, nr);
  };
  const NEIGHBOURS: readonly (readonly number[])[] = Array.from({length: CELLS}, (_, h) => [0, 1, 2, 3, 4, 5].map(k => neighbour(h, k)).filter(n => n >= 0));
  const neighbours = (h: number) => NEIGHBOURS[h]!;
  const corner = (h: number, k: number): Point => {const [x, y] = at(h), [dx, dy] = CORNERS[k % 6]!; return [x + dx, y + dy];};
  const pkey = (p: Point) => `${p[0]},${p[1]}`;
  const scaled = (p: Point): Point => [p[0] * Q, p[1] * Q];

  /** v3's value noise in [-512, 512] on a lattice of `cell` px, bilinear in integers. */
  function noiseField(cell: number) {
    const nx = Math.ceil(WIDTH / cell) + 2, ny = Math.ceil(HEIGHT / cell) + 2;
    const lattice = Array.from({length: nx * ny}, () => rng.nextInt(-512, 512));
    return ([x, y]: Point) => {
      const gx = Math.floor(x / cell), gy = Math.floor(y / cell), fx = Math.floor(((x - gx * cell) * 1024) / cell), fy = Math.floor(((y - gy * cell) * 1024) / cell);
      const cellAt = (i: number, j: number) => lattice[Math.min(ny - 1, j) * nx + Math.min(nx - 1, i)]!;
      const top = cellAt(gx, gy) * (1024 - fx) + cellAt(gx + 1, gy) * fx, bottom = cellAt(gx, gy + 1) * (1024 - fx) + cellAt(gx + 1, gy + 1) * fx;
      return Math.trunc((top * (1024 - fy) + bottom * fy) / (1024 * 1024));
    };
  }

  /** v3: hexes inside a noisy rotated ellipse, scaled, skipping `taken`. */
  function shape(blob: Blob, scale: number, noise: Int32Array, taken: Uint8Array): number[] {
    const rx = blob.rx * scale / 1024, ry = blob.ry * scale / 1024, reach = Math.max(rx, ry) * 1.6, out: number[] = [];
    const r0 = Math.max(0, Math.floor((blob.cy - reach - MARGIN) / ROW)), r1 = Math.min(ROWS - 1, Math.ceil((blob.cy + reach - MARGIN) / ROW));
    const c0 = Math.max(0, Math.floor((blob.cx - reach - MARGIN) / COL) - 1), c1 = Math.min(COLS - 1, Math.ceil((blob.cx + reach - MARGIN) / COL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const h = hexId(c, r), x = MARGIN + 7 + c * COL + (r % 2 ? 7 : 0), y = MARGIN + 8 + r * ROW, dx = x - blob.cx, dy = y - blob.cy;
      if (Math.abs(dx) > reach || Math.abs(dy) > reach || taken[h]) continue;
      const u = (dx * blob.rot[0] + dy * blob.rot[1]) / 1024, v = (-dx * blob.rot[1] + dy * blob.rot[0]) / 1024;
      const d2 = (u * u) / (rx * rx) + (v * v) / (ry * ry), limit = 1 + (noise[h]! * 0.62) / 512;
      if (limit > 0 && d2 < limit * limit) out.push(h);
    }
    return out;
  }

  /** v3: the opened component nearest the blob centre, with enclosed lakes filled (typed-array marks). */
  const mark = new Int32Array(CELLS), seenMark = new Int32Array(CELLS), seaMark = new Int32Array(CELLS);
  let stamp = 0;
  function solidify(raw: number[], blob: Blob, taken: Uint8Array): number[] {
    const all = ++stamp;
    for (const h of raw) mark[h] = all;
    const core = raw.filter(h => neighbours(h).length === 6 && neighbours(h).every(n => mark[n] === all));
    const open = ++stamp;
    for (const h of core) {mark[h] = open; for (const n of neighbours(h)) if (mark[n] === all) mark[n] = open;}
    // Cells of `raw` now marked `open` survive the opening; others keep `all` or older stamps.
    const hexes = raw.filter(h => mark[h] === open);
    if (!hexes.length) return [];
    const dist = (h: number) => {const [x, y] = at(h); return (x - blob.cx) ** 2 + (y - blob.cy) ** 2;};
    const start = hexes.reduce((a, b) => dist(b) < dist(a) ? b : a), seen = ++stamp, queue = [start];
    seenMark[start] = seen;
    for (let qi = 0; qi < queue.length; qi++) for (const n of neighbours(queue[qi]!)) if (mark[n] === open && seenMark[n] !== seen) {seenMark[n] = seen; queue.push(n);}
    let r0 = ROWS, r1 = -1, c0 = COLS, c1 = -1;
    for (const h of queue) {const r = hexRow(h), c = hexCol(h); if (r < r0) r0 = r; if (r > r1) r1 = r; if (c < c0) c0 = c; if (c > c1) c1 = c;}
    r0--; r1++; c0--; c1++;
    const within = (h: number) => hexRow(h) >= r0 && hexRow(h) <= r1 && hexCol(h) >= c0 && hexCol(h) <= c1;
    const sea = ++stamp, edge: number[] = [];
    for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++)
      if ((r === r0 || r === r1 || c === c0 || c === c1 || r === 0 || c === 0 || r === ROWS - 1 || c === COLS - 1) && seenMark[hexId(c, r)] !== seen) {seaMark[hexId(c, r)] = sea; edge.push(hexId(c, r));}
    for (let qi = 0; qi < edge.length; qi++) for (const n of neighbours(edge[qi]!)) if (within(n) && seenMark[n] !== seen && seaMark[n] !== sea) {seaMark[n] = sea; edge.push(n);}
    const out: number[] = [];
    for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1); r++) for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++) {const h = hexId(c, r); if (seenMark[h] === seen || (seaMark[h] !== sea && !taken[h])) out.push(h);}
    return out;
  }

  /**
   * v3's region growth, unchanged in effect (a jittered geodesic Voronoi, relaxed toward region
   * centres and size-balanced, in integers), on typed arrays over local indices for speed.
   */
  const localIndex = new Int32Array(CELLS).fill(-1);
  function grow(hexes: number[], count: number): number[][] | null {
    const n = hexes.length;
    hexes.forEach((h, i) => {localIndex[h] = i;});
    const adj = hexes.map(h => neighbours(h).map(m => localIndex[m]!).filter(j => j >= 0));
    const jitter = Int32Array.from(hexes, () => rng.nextInt(0, 7));
    for (const h of hexes) localIndex[h] = -1;
    const px = Int32Array.from(hexes, h => at(h)[0]), py = Int32Array.from(hexes, h => at(h)[1]);
    // [designed] Seeds in two staggered rows along the lobe's long axis (a ladder), so ends keep
    // two neighbours and middles at most four; v3 seeds by farthest point instead.
    let axis = ROTATIONS[0]!, spread = -1;
    const mx = Math.round(px.reduce((t, v) => t + v, 0) / n), my = Math.round(py.reduce((t, v) => t + v, 0) / n);
    for (const r of ROTATIONS) {
      let v = 0;
      for (let i = 0; i < n; i++) {const u = (px[i]! - mx) * r[0] + (py[i]! - my) * r[1]; v += u * u;}
      if (v > spread) {spread = v; axis = r;}
    }
    const along = Int32Array.from(hexes, (_, i) => (px[i]! - mx) * axis[0] + (py[i]! - my) * axis[1]);
    const across = Int32Array.from(hexes, (_, i) => -(px[i]! - mx) * axis[1] + (py[i]! - my) * axis[0]);
    const order = [...Array(n).keys()].sort((a, b) => across[a]! - across[b]! || a - b);
    const top = order.slice(0, n >> 1), bottom = order.slice(n >> 1);
    let seeds: number[] = [];
    for (const [group, k] of [[top, count - (count >> 1)], [bottom, count >> 1]] as const) {
      const byAlong = [...group].sort((a, b) => along[a]! - along[b]! || a - b);
      for (let c = 0; c < k; c++) {
        const chunk = byAlong.slice(Math.floor((c * byAlong.length) / k), Math.floor(((c + 1) * byAlong.length) / k));
        const cx = chunk.reduce((t, i) => t + px[i]!, 0), cy = chunk.reduce((t, i) => t + py[i]!, 0), len = chunk.length;
        const near = [...chunk].sort((a, b) => (px[a]! * len - cx) ** 2 + (py[a]! * len - cy) ** 2 - ((px[b]! * len - cx) ** 2 + (py[b]! * len - cy) ** 2) || a - b);
        seeds.push(near[rng.nextInt(0, Math.min(4, near.length - 1))]!);
      }
    }
    if (new Set(seeds).size !== count) return null;
    const weight = seeds.map(() => 0), cost = new Int32Array(n), owner = new Int32Array(n), done = new Uint8Array(n), reached = new Uint8Array(n);
    // Heap keys pack [cost, hex] into one double: (cost + OFFSET) × CELLS + hex, so ties break by hex id as v3.
    const OFFSET = 1 << 20, heap = new Float64Array(n * 7 + count + 1);
    for (const [i, h] of hexes.entries()) localIndex[h] = i;
    let regions: number[][] = [];
    for (let round = 0; round < 10; round++) {
      // Multi-source Dijkstra (as v3) on a binary heap.
      done.fill(0); reached.fill(0);
      let size = 0;
      const push = (key: number) => {let k = size++; while (k > 0) {const p = (k - 1) >> 1; if (heap[p]! <= key) break; heap[k] = heap[p]!; k = p;} heap[k] = key;};
      const pop = (): number => {
        const top = heap[0]!, last = heap[--size]!;
        let k = 0;
        for (;;) {const l = 2 * k + 1; if (l >= size) break; const m = l + 1 < size && heap[l + 1]! < heap[l]! ? l + 1 : l; if (heap[m]! >= last) break; heap[k] = heap[m]!; k = m;}
        heap[k] = last;
        return top;
      };
      seeds.forEach((s2, i) => {cost[s2] = weight[i]!; owner[s2] = i; reached[s2] = 1; push((weight[i]! + OFFSET) * CELLS + hexes[s2]!);});
      while (size) {
        const key = pop(), hex = key % CELLS, best = localIndex[hex]!, c = (key - hex) / CELLS - OFFSET;
        if (done[best] || c !== cost[best]) continue;
        done[best] = 1;
        for (const j of adj[best]!) if (!done[j]) {
          const next = c + 10 + jitter[j]!;
          if (!reached[j] || next < cost[j]!) {cost[j] = next; owner[j] = owner[best]!; reached[j] = 1; push((next + OFFSET) * CELLS + hexes[j]!);}
        }
      }
      const local: number[][] = seeds.map(() => []);
      for (let i = 0; i < n; i++) if (reached[i]) local[owner[i]!]!.push(i);
      regions = local.map(r => r.map(i => hexes[i]!));
      if (local.some(r => !r.length)) {for (const h of hexes) localIndex[h] = -1; return null;}
      const mean = n / count;
      local.forEach((r, i) => {weight[i] = weight[i]! + Math.round(((r.length - mean) * 24) / mean);});
      // Move each seed to the region hex nearest the region's centroid.
      seeds = local.map(r => {
        const sx = r.reduce((t, i) => t + px[i]!, 0), sy = r.reduce((t, i) => t + py[i]!, 0), len = r.length;
        return r.reduce((a, b) => {const da = (px[a]! * len - sx) ** 2 + (py[a]! * len - sy) ** 2, db = (px[b]! * len - sx) ** 2 + (py[b]! * len - sy) ** 2; return db < da ? b : a;});
      });
    }
    for (const h of hexes) localIndex[h] = -1;
    return regions;
  }

  /** v3: directed boundary edges of a hex set, chained into rings (clockwise on screen). */
  function rings(hexes: Set<number>): Point[][] {
    const next = new Map<string, Point>(), start: Point[] = [];
    for (const h of hexes) for (let k = 0; k < 6; k++) {
      const n = neighbour(h, k);
      if (n >= 0 && hexes.has(n)) continue;
      const a = corner(h, k), b = corner(h, k + 1);
      next.set(pkey(a), b); start.push(a);
    }
    const used = new Set<string>(), out: Point[][] = [];
    for (const s of start) {
      if (used.has(pkey(s))) continue;
      const ring: Point[] = [];
      for (let p: Point | undefined = s; p && !used.has(pkey(p)); p = next.get(pkey(p))) {used.add(pkey(p)); ring.push(p);}
      out.push(ring);
    }
    return out;
  }

  /** Multi-source hop distances over all cells, up to `limit`. */
  function hopsFrom(from: Iterable<number>, limit: number): Map<number, number> {
    const d = new Map<number, number>(), q: number[] = [];
    for (const h of from) {d.set(h, 0); q.push(h);}
    for (let qi = 0; qi < q.length; qi++) {
      const h = q[qi]!, dh = d.get(h)!;
      if (dh >= limit) continue;
      for (const n of neighbours(h)) if (!d.has(n)) {d.set(n, dh + 1); q.push(n);}
    }
    return d;
  }

  /**
   * [designed] A lobe's regions, regrown up to `LOBE_TRIES` times until every region keeps v3's
   * size floor, touches 2–5 regions of its own lobe and has label room (`labelRoom`), or null.
   */
  function growLobe(hexes: number[], size: number): number[][] | null {
    for (let t = 0; t < LOBE_TRIES; t++) {
      const g = grow(hexes, size);
      if (!g || !g.every(r => r.length >= HEXES_PER_COUNTRY * 0.6)) continue;
      const owner = new Map<number, number>();
      g.forEach((r, i) => {for (const h of r) owner.set(h, i);});
      const ok = g.every((r, i) => {const touch = new Set<number>(); for (const h of r) for (const n of neighbours(h)) {const o = owner.get(n); if (o !== undefined && o !== i) touch.add(o);} return touch.size >= Math.min(2, size - 1) && touch.size <= DEGREE_MAX;});
      if (ok && g.every(r => labelRoom(new Set(r)))) return g;
    }
    return null;
  }

  /** Eccentricity of every node (Infinity when disconnected). */
  function eccentricities(adj: Set<number>[]): number[] {
    return adj.map((_, s) => {
      const d = new Map([[s, 0]]), q = [s];
      for (let qi = 0; qi < q.length; qi++) for (const n of adj[q[qi]!]!) if (!d.has(n)) {d.set(n, d.get(q[qi]!)! + 1); q.push(n);}
      return d.size < adj.length ? Infinity : Math.max(...d.values());
    });
  }

  /**
   * Fuses the lobes with land necks across straits and returns the macroregion hex sets.
   * Candidate necks are lobe pairs facing across a strait; a lobe over the degree cap loses the
   * neck whose loss keeps the graph's diameter least. A neck is placed where it lifts no region
   * over the region degree cap, or dropped. The resulting graph must keep the unit caps.
   */
  function fuse(lobes: number[][], regions: number[][][], failures: string[]): {macros: number[][]; graph: Set<number>[]} | null {
    const ownerOf = new Int16Array(CELLS).fill(-1);
    lobes.forEach((l, i) => {for (const h of l) ownerOf[h] = i;});
    const dist = lobes.map(l => hopsFrom(l, STRAIT + 1));
    // The strait between a and b: water cells on a shortest crossing.
    const strait = new Map<string, number[]>();
    for (let a = 0; a < lobes.length; a++) for (let b = a + 1; b < lobes.length; b++) {
      const cells: number[] = [];
      for (const [h, da] of dist[a]!) if (ownerOf[h] === -1 && da >= 1) {const db = dist[b]!.get(h); if (db !== undefined && db >= 1 && da + db === STRAIT + 1) cells.push(h);}
      if (cells.length) strait.set(`${a}-${b}`, cells.sort((x, y) => x - y));
    }
    const graph = lobes.map(() => new Set<number>());
    for (const k of strait.keys()) {const [a, b] = k.split('-').map(Number) as [number, number]; graph[a]!.add(b); graph[b]!.add(a);}
    const len = (a: number, b: number) => strait.get(a < b ? `${a}-${b}` : `${b}-${a}`)!.length;
    // Trim hubs: drop the contact that keeps the graph's diameter least (then the shortest), never a lobe's last.
    for (let i = 0; i < lobes.length; i++) {
      while (graph[i]!.size > UNIT_DEGREE_MAX) {
        const options = [...graph[i]!].filter(j => graph[j]!.size > 1).sort((x, y) => len(i, x) - len(i, y) || x - y);
        let drop: number | undefined, worst = Infinity;
        for (const j of options) {
          graph[i]!.delete(j); graph[j]!.delete(i);
          const e = Math.max(...eccentricities(graph));
          graph[i]!.add(j); graph[j]!.add(i);
          if (e < worst) {worst = e; drop = j;}
        }
        if (drop === undefined) {failures.push(`necks: lobe ${i} touches more than ${UNIT_DEGREE_MAX} lobes`); return null;}
        graph[i]!.delete(drop); graph[drop]!.delete(i);
      }
    }
    // Regions by cell, and each region's neighbour set, so a neck never lifts a region over the cap.
    const regionOf = new Int32Array(CELLS).fill(-1);
    let count = 0;
    regions.forEach(g => {g.forEach((r, i) => {for (const h of r) regionOf[h] = count + i;}); count += g.length;});
    const touch: Set<number>[] = Array.from({length: count}, () => new Set<number>());
    for (let h = 0; h < CELLS; h++) if (regionOf[h]! >= 0) for (const n of neighbours(h)) if (regionOf[n]! >= 0 && regionOf[n] !== regionOf[h]) touch[regionOf[h]!]!.add(regionOf[n]!);
    // Fill each neck: strait cells within NECK_RADIUS of a centre, each given to the lobe it touches.
    // Centres are tried from the strait's middle outward; the first that keeps every region it
    // joins within the cap is used, else the neck is dropped.
    const macros = lobes.map(l => [...l]);
    for (let a = 0; a < lobes.length; a++) for (const b of [...graph[a]!].filter(b => b > a).sort((x, y) => x - y)) {
      const cells = strait.get(`${a}-${b}`)!, mx = cells.reduce((s, h) => s + at(h)[0], 0) / cells.length, my = cells.reduce((s, h) => s + at(h)[1], 0) / cells.length;
      const centres = [...cells].sort((x, y) => (at(x)[0] - mx) ** 2 + (at(x)[1] - my) ** 2 - ((at(y)[0] - mx) ** 2 + (at(y)[1] - my) ** 2) || x - y);
      let chosen: {neck: number[]; side: Map<number, number>; join: Map<number, number>; pairs: [number, number][]} | null = null;
      for (const mid of centres) {
        const neck = cells.filter(h => (at(h)[0] - at(mid)[0]) ** 2 + (at(h)[1] - at(mid)[1]) ** 2 <= NECK_RADIUS * NECK_RADIUS);
        // A neck cell must not touch a third lobe or another neck.
        if (neck.some(h => neighbours(h).some(n => ownerOf[n] !== -1 && ownerOf[n] !== a && ownerOf[n] !== b))) continue;
        const side = new Map<number, number>(), join = new Map<number, number>();
        for (const h of neck) {
          const s2 = dist[a]!.get(h)! < dist[b]!.get(h)! ? a : b;
          side.set(h, s2);
          const r = neighbours(h).map(n => ownerOf[n] === s2 ? regionOf[n]! : -1).filter(r2 => r2 >= 0).sort((x, y) => x - y)[0];
          if (r !== undefined) join.set(h, r);
        }
        const pairs: [number, number][] = [];
        for (const h of neck) for (const n of neighbours(h)) if (side.has(n) && side.get(n) !== side.get(h) && join.has(h) && join.has(n)) pairs.push([join.get(h)!, join.get(n)!]);
        if (!pairs.length) continue;
        const extra = new Map<number, Set<number>>();
        for (const [x, y] of pairs) {if (!touch[x]!.has(y)) {(extra.get(x) ?? extra.set(x, new Set()).get(x)!).add(y);}}
        if ([...extra].some(([r, add]) => touch[r]!.size + add.size > DEGREE_MAX)) continue;
        chosen = {neck, side, join, pairs};
        break;
      }
      if (!chosen) {graph[a]!.delete(b); graph[b]!.delete(a); continue;}
      for (const h of chosen.neck) {const s2 = chosen.side.get(h)!; ownerOf[h] = s2; macros[s2]!.push(h); if (chosen.join.has(h)) regionOf[h] = chosen.join.get(h)!;}
      for (const [x, y] of chosen.pairs) {touch[x]!.add(y); touch[y]!.add(x);}
    }
    // The fused contact graph must be exactly the chosen necks.
    const contact = lobes.map(() => new Set<number>());
    for (let h = 0; h < CELLS; h++) if (ownerOf[h] !== -1) for (const n of neighbours(h)) if (ownerOf[n] !== -1 && ownerOf[n] !== ownerOf[h]) contact[ownerOf[h]!]!.add(ownerOf[n]!);
    if (contact.some((s, i) => s.size !== graph[i]!.size || [...s].some(j => !graph[i]!.has(j)))) {failures.push('necks: a neck touched a lobe it does not join'); return null;}
    if (graph.some(s => s.size > UNIT_DEGREE_MAX)) {failures.push(`necks: a macroregion has more than ${UNIT_DEGREE_MAX} neighbouring macroregions`); return null;}
    if (eccentricities(graph).some(e => e > UNIT_ECCENTRICITY_MAX)) {failures.push(`necks: a macroregion is more than ${UNIT_ECCENTRICITY_MAX} crossings from another`); return null;}
    // Water enclosed by one macroregion alone becomes its land (no adjacency changes).
    const water = new Uint8Array(CELLS), queue: number[] = [];
    for (let h = 0; h < CELLS; h++) if (ownerOf[h] === -1 && (hexRow(h) === 0 || hexCol(h) === 0 || hexRow(h) === ROWS - 1 || hexCol(h) === COLS - 1)) {water[h] = 1; queue.push(h);}
    for (let qi = 0; qi < queue.length; qi++) for (const n of neighbours(queue[qi]!)) if (ownerOf[n] === -1 && !water[n]) {water[n] = 1; queue.push(n);}
    for (let h = 0; h < CELLS; h++) if (ownerOf[h] === -1 && !water[h]) {
      const lake = [h], shores = new Set<number>();
      water[h] = 1;
      for (let qi = 0; qi < lake.length; qi++) for (const n of neighbours(lake[qi]!)) {
        if (ownerOf[n] !== -1) shores.add(ownerOf[n]!);
        else if (!water[n]) {water[n] = 1; lake.push(n);}
      }
      if (shores.size === 1) {const m = [...shores][0]!; for (const c of lake) {ownerOf[c] = m; macros[m]!.push(c);}}
    }
    return {macros: macros.map(m => m.sort((x, y) => x - y)), graph};
  }

  /** v3: smooths an open chain with fixed ends, then cuts its corners. Integer Q units. */
  function cut(chain: Point[]): Point[] {
    let pts = chain.map(p => [...p] as [number, number]);
    for (let pass = 0; pass < SMOOTHING; pass++)
      pts = pts.map((p, i) => i === 0 || i === pts.length - 1 ? p : [Math.round((pts[i - 1]![0] + 2 * p[0] + pts[i + 1]![0]) / 4), Math.round((pts[i - 1]![1] + 2 * p[1] + pts[i + 1]![1]) / 4)]);
    const out: Point[] = [pts[0]!];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!, b = pts[i + 1]!, near = (t: number): Point => [Math.round((a[0] * (4 - t) + b[0] * t) / 4), Math.round((a[1] * (4 - t) + b[1] * t) / 4)];
      if (i > 0) out.push(near(1));
      if (i < pts.length - 2) out.push(near(3));
    }
    out.push(pts.at(-1)!);
    return out.filter((p, i) => i === 0 || pkey(p) !== pkey(out[i - 1]!));
  }

  const cross = (o: Point, a: Point, b: Point) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
    const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  function simple(poly: readonly Point[]): boolean {
    return poly.length >= 3 && new Set(poly.map(pkey)).size === poly.length && crossFree([poly]);
  }
  /**
   * No two segments of `polys` (closed rings) cross properly: v3's pairwise test, bucketed on a
   * 32 px grid so long coasts stay fast. Segments sharing an end never cross properly, so v3's
   * skipping of neighbouring segments changes nothing.
   */
  function crossFree(polys: readonly (readonly Point[])[]): boolean {
    const cell = 32 * Q, buckets = new Map<number, [Point, Point][]>();
    for (const poly of polys) for (let i = 0; i < poly.length; i++) {
      const a = poly[i]!, b = poly[(i + 1) % poly.length]!;
      const x0 = Math.floor(Math.min(a[0], b[0]) / cell), x1 = Math.floor(Math.max(a[0], b[0]) / cell), y0 = Math.floor(Math.min(a[1], b[1]) / cell), y1 = Math.floor(Math.max(a[1], b[1]) / cell);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = x * 65536 + y, list = buckets.get(k);
        if (list) {for (const [c, d] of list) if (segmentsCross(a, b, c, d)) return false; list.push([a, b]);} else buckets.set(k, [[a, b]]);
      }
    }
    return true;
  }
  /** v3: crossing-number point-in-polygon in integers. */
  function inside(p: Point, poly: readonly Point[]): boolean {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const a = poly[i]!, b = poly[j]!;
      if ((a[1] > p[1]) !== (b[1] > p[1]) && (p[0] - a[0]) * (b[1] - a[1]) * Math.sign(b[1] - a[1]) < (b[0] - a[0]) * (p[1] - a[1]) * Math.sign(b[1] - a[1])) hit = !hit;
    }
    return hit;
  }
  /** v3: the square's outline at eight points per side, and its centre, all inside the polygon. */
  const squareInside = (c: Point, half: number, poly: readonly Point[]) => {
    if (!inside(c, poly)) return false;
    for (let t = -half; t < half; t += half / 4)
      for (const p of [[c[0] + t, c[1] - half], [c[0] + half, c[1] + t], [c[0] - t, c[1] + half], [c[0] - half, c[1] - t]] as const) if (!inside(p, poly)) return false;
    return true;
  };
  const area2 = (ring: readonly Point[]) => ring.reduce((s, p, i) => {const q = ring[(i + 1) % ring.length]!; return s + p[0] * q[1] - q[0] * p[1];}, 0);

  /** The macroregion whose region failed the last carve, or -1 when the failure is not one region's. */
  let blamed = -1;


  /**
   * v3's carving over the whole landmass: traces every province on hex edges, smooths each
   * chain between junctions once (both sides share it), assembles provinces, macroregion
   * outlines and coast rings from the same chains, and places each label as v3 does.
   * `landmasses` groups macroregion indices into landmasses (default: one of them all); each
   * landmass gets its own coast, `coasts[k]`, outer ring first.
   */
  function carve(regions: {macro: number; hexes: number[]}[], macros: number[][], failures: string[], landmasses: readonly (readonly number[])[] = [macros.map((_, i) => i)]) {
    const provinces = regions.map((r, i) => ({id: `province_${i}`, macro: `macroregion_${r.macro}`, hexes: new Set(r.hexes)}));
    const sideOf = (a: Point, b: Point) => `${pkey(a)}>${pkey(b)}`, owners = new Map<string, string>(), outline = new Map<string, Point[]>();
    for (const p of provinces) {
      const r = rings(p.hexes);
      if (r.length !== 1) {failures.push(`regions: ${p.id} is not a single simple ring`); blamed = regions[Number(p.id.slice(9))]!.macro; return null;}
      outline.set(p.id, r[0]!);
      for (let i = 0; i < r[0]!.length; i++) owners.set(sideOf(r[0]![i]!, r[0]![(i + 1) % r[0]!.length]!), p.id);
    }
    const across = (a: Point, b: Point) => owners.get(sideOf(b, a)) ?? '~';
    const pairAt = (ring: Point[], i: number, id: string) => `${id}|${across(ring[i]!, ring[(i + 1) % ring.length]!)}`;
    const junction = new Set<string>();
    for (const [id, ring] of outline) for (let i = 0; i < ring.length; i++) if (pairAt(ring, i, id) !== pairAt(ring, (i - 1 + ring.length) % ring.length, id)) junction.add(pkey(ring[i]!));
    const chainKey = (a: Point, b: Point, left: string, right: string) => `${pkey(a)}~${pkey(b)}~${left}|${right}`, smoothed = new Map<string, Point[]>();
    const assemble = (ring: Point[], left: (a: Point, b: Point) => string, right: (a: Point, b: Point) => string): Point[] | null => {
      const startAt = ring.findIndex(p => junction.has(pkey(p)));
      if (startAt < 0) return null;
      const turned = [...ring.slice(startAt), ...ring.slice(0, startAt)], out: Point[] = [];
      for (let i = 0; i < turned.length;) {
        let j = i + 1;
        while (j < turned.length && !junction.has(pkey(turned[j]!))) j++;
        const raw = [...turned.slice(i, j), turned[j % turned.length]!], a = raw[0]!, b = raw.at(-1)!, l = left(raw[0]!, raw[1]!), r = right(raw[0]!, raw[1]!);
        let chain = smoothed.get(chainKey(a, b, l, r));
        if (!chain) {const back = smoothed.get(chainKey(b, a, r, l)); chain = back ? [...back].reverse() : cut(raw.map(scaled)); smoothed.set(chainKey(a, b, l, r), chain);}
        out.push(...chain.slice(0, -1));
        i = j;
      }
      return simple(out) ? out : null;
    };
    const carved: Carved[] = [];
    for (const p of provinces) {
      const polygon = assemble(outline.get(p.id)!, () => p.id, across);
      if (!polygon) {failures.push(`polygons: ${p.id} is not simple`); blamed = regions[Number(p.id.slice(9))]!.macro; return null;}
      carved.push({id: p.id, macro: p.macro, hexes: p.hexes, polygon, labelAt: [0, 0], borders: new Set()});
    }
    const carvedById = new Map(carved.map(c => [c.id, c] as const));
    for (const [side, id] of owners) {const [a, b] = side.split('>'); const other = owners.get(`${b}>${a}`); if (other !== undefined) carvedById.get(id)!.borders.add(other);}
    const outer = (a: Point, b: Point) => owners.get(sideOf(a, b))!;
    // Macroregion outlines: the same chains, read with the province inside and whatever lies across.
    const macroPolygons: Point[][] = [];
    for (const [i, hexes] of macros.entries()) {
      const r = rings(new Set(hexes)), polygon = r.length === 1 ? assemble(r[0]!, outer, across) : null;
      if (!polygon) {failures.push(`macroregions: macroregion_${i} is not one simple ring`); blamed = i; return null;}
      macroPolygons.push(polygon);
    }
    // Coast of each landmass: the outer ring first (largest area), then enclosed water.
    const coasts: Point[][][] = [];
    for (const group of landmasses) {
      const coastRings = rings(new Set(group.flatMap(m => macros[m]!))).sort((a, b) => Math.abs(area2(b)) - Math.abs(area2(a)));
      const coast: Point[][] = [];
      for (const ring of coastRings) {
        const assembled = assemble(ring, outer, () => '~');
        if (!assembled) {failures.push('coast: a coast ring is not simple'); return null;}
        coast.push(assembled);
      }
      if (!crossFree(coast)) {failures.push('coast: two coast rings cross'); return null;}
      coasts.push(coast);
    }
    if (coasts.length > 1 && !crossFree(coasts.flat())) {failures.push('coast: two coast rings cross'); return null;}
    const half = (LABEL_SQUARE / 2) * Q, labels: Point[] = [];
    for (const c of carved) {
      const depth = new Map<number, number>(), q = [...c.hexes].filter(h => neighbours(h).length < 6 || neighbours(h).some(n => !c.hexes.has(n)));
      for (const h of q) depth.set(h, 0);
      for (let qi = 0; qi < q.length; qi++) {const h = q[qi]!; for (const n of neighbours(h)) if (c.hexes.has(n) && !depth.has(n)) {depth.set(n, depth.get(h)! + 1); q.push(n);}}
      const n = c.hexes.size, sx = [...c.hexes].reduce((t, h) => t + at(h)[0], 0), sy = [...c.hexes].reduce((t, h) => t + at(h)[1], 0);
      const spread = (h: number) => {const [x, y] = at(h); return (x * n - sx) ** 2 + (y * n - sy) ** 2;};
      const steps = [0, -4, 4, -8, 8, -12, 12], offsets = steps.flatMap(dx => steps.map(dy => [dx * Q, dy * Q] as const));
      const interior = [...c.hexes].filter(h => (depth.get(h) ?? 0) >= 1).sort((a, b) => spread(a) - spread(b) || a - b);
      let found: Point | undefined;
      for (const h of interior) {
        const [x, y] = scaled(at(h));
        found = offsets.map(([dx, dy]): Point => [x + dx, y + dy]).find(p => squareInside(p, half, c.polygon) &&
          labels.every(o => Math.abs(o[0] - p[0]) >= LABEL_GAP_X * Q || Math.abs(o[1] - p[1]) >= LABEL_GAP_Y * Q));
        if (found) break;
      }
      if (!found) {failures.push(`labels: ${c.id} has no ${LABEL_SQUARE} px square clear of other labels`); blamed = regions[Number(c.id.slice(9))]!.macro; return null;}
      c.labelAt = found; labels.push(found);
    }
    return {carved, macroPolygons, coasts};
  }

  /** The hex holding a px point, or -1 off the lattice. */
  const hexAt = (x: number, y: number): number => {
    const r0 = Math.round((y - MARGIN - 8) / ROW);
    let best = -1, bestD = Infinity;
    for (let r = r0 - 1; r <= r0 + 1; r++) {
      if (r < 0 || r >= ROWS) continue;
      const c0 = Math.round((x - MARGIN - 7 - (r % 2 ? 7 : 0)) / COL);
      for (let c = c0 - 1; c <= c0 + 1; c++) {
        if (c < 0 || c >= COLS) continue;
        const [cx, cy] = centre(c, r), d = (cx - x) ** 2 + (cy - y) ** 2;
        if (d < bestD) {bestD = d; best = hexId(c, r);}
      }
    }
    return best;
  };
  /**
   * [designed] Hex-level forecast of v3's label search: some interior hex, at one of the label
   * offsets, has the label square (grown by `LABEL_SLACK` px for smoothing) inside the region's
   * hexes. Regions failing it are regrown before any outline is traced.
   */
  function labelRoom(hexes: Set<number>): boolean {
    const half = LABEL_SQUARE / 2 + LABEL_SLACK, steps = [0, -4, 4, -8, 8, -12, 12];
    for (const h of hexes) {
      if (neighbours(h).length < 6 || neighbours(h).some(n => !hexes.has(n))) continue;
      const [x, y] = at(h);
      for (const dx of steps) for (const dy of steps) {
        let fits = true;
        for (let t = -half; t <= half && fits; t += half / 4)
          for (const [px, py] of [[x + dx + t, y + dy - half], [x + dx + half, y + dy + t], [x + dx - t, y + dy + half], [x + dx - half, y + dy - t]] as const)
            if (!hexes.has(hexAt(px, py))) {fits = false; break;}
        if (fits) return true;
      }
    }
    return false;
  }

  /**
   * Starts from `initial` regions per macroregion, then regrows only the macroregions holding a region
   * outside the degree caps (and, for a region over the cap, the macroregions it touches), up to
   * `REGION_ROUNDS` rounds. Degree counts every land neighbour, inside or across macroregions.
   */
  function growRegions(macros: number[][], sizes: number[], initial: number[][][], force: number[], failures: string[]): number[][][] | null {
    const growOne = (m: number): number[][] | null => {
      for (let t = 0; t < REGION_TRIES; t++) {
        const g = grow(macros[m]!, sizes[m]!);
        if (g && g.every(r => r.length >= HEXES_PER_COUNTRY * 0.6 && labelRoom(new Set(r)))) return g;
      }
      return null;
    };
    const grown = initial.map(g => g.map(r => [...r]));
    let last = '', redo = new Set(force);
    for (let round = 0; round <= REGION_ROUNDS; round++) {
      for (const m of [...redo].sort((x, y) => x - y)) {
        const g = growOne(m);
        if (!g) {failures.push(`regions: macroregion ${m} grew a region too small for its label`); return null;}
        grown[m] = g;
      }
      const flat = grown.flatMap((g, m) => g.map(hexes => ({macro: m, hexes})));
      const owner = new Int16Array(CELLS).fill(-1);
      flat.forEach((r, i) => {for (const h of r.hexes) owner[h] = i;});
      const touching = flat.map((r, i) => new Set(r.hexes.flatMap(h => neighbours(h).map(n => owner[n]!).filter(o => o !== -1 && o !== i))));
      redo = new Set<number>();
      touching.forEach((t, i) => {
        if (t.size < DEGREE_MIN) {redo.add(flat[i]!.macro); last = `degree: a region has fewer than ${DEGREE_MIN} neighbours`;}
        if (t.size > DEGREE_MAX) {for (const o of [i, ...t]) redo.add(flat[o]!.macro); last = `degree: a region has more than ${DEGREE_MAX} neighbours`;}
      });
      if (!redo.size) return grown;
    }
    failures.push(`${last} after ${REGION_ROUNDS} regrowth rounds`);
    return null;
  }


  /** Neck and lake cells of each fused macroregion join the nearest region of its lobe (ties: lower region). */
  function absorb(macros: number[][], regions: number[][][]): number[][][] {
    return macros.map((hexes, m) => {
      const own = new Map<number, number>(), inside = new Set(hexes), queue: number[] = [];
      regions[m]!.forEach((r, i) => {for (const h of r) own.set(h, i);});
      for (const h of [...own.keys()].sort((a, b) => own.get(a)! - own.get(b)! || a - b)) queue.push(h);
      for (let qi = 0; qi < queue.length; qi++) for (const n of neighbours(queue[qi]!)) if (inside.has(n) && !own.has(n)) {own.set(n, own.get(queue[qi]!)!); queue.push(n);}
      return regions[m]!.map((_, i) => hexes.filter(h => own.get(h) === i));
    });
  }

  /**
   * Regions within the degree caps, then outlines: a region whose outline or label fails once
   * traced has its macroregion regrown, up to `CARVE_PASSES` times. Null when it never carves.
   */
  function carveAll(macros: number[][], sizes: number[], initial: number[][][], failures: string[], landmasses?: readonly (readonly number[])[]) {
    let grown: number[][][] | null = initial, force: number[] = [], carved: ReturnType<typeof carve> = null;
    for (let pass = 0; pass < CARVE_PASSES && !carved; pass++) {
      grown = growRegions(macros, sizes, grown, force, failures);
      if (!grown) return null;
      blamed = -1;
      carved = carve(grown.flatMap((g, m) => g.map(hexes => ({macro: m, hexes}))), macros, failures, landmasses);
      if (!carved && blamed < 0) return null;
      force = [blamed];
    }
    return carved;
  }

  return {COLS, ROWS, CELLS, centre, hexId, hexCol, hexRow, at, neighbour, neighbours, pkey, scaled, hexAt,
    noiseField, shape, solidify, grow, rings, hopsFrom, growLobe, eccentricities, fuse, absorb, carveAll,
    cut, segmentsCross, crossFree, inside, labelRoom};
}
