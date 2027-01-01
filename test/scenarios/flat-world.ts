/**
 * The flat test map, its path labels and the heat of its Sea of Fire, made once in a process and copied for each
 * `TestWorld` on it (docs/process/testing-strategy.md § Worlds). Making them is most of what a flat world costs, and every
 * one of them begins the same. What is copied is what the game made for the first of them, by its own code. `test/unit/flat-world.test.ts` holds the copies to what the game makes.
 */
import { buildFlatTestMap } from '@app/headless';
import { Connectivity } from '@core/connectivity';
import { Map3D } from '@core/map3d';
import { MaterialsSystem } from '@systems/materials';

/** What `Connectivity.rebuildAll` makes of a map: the private tables of `core/connectivity.ts`. */
interface Labels {
  readonly local: Uint16Array;
  readonly counts: Uint16Array;
  readonly portals: number[][];
  readonly links: number[][];
  readonly offsets: Int32Array;
  globals: Int32Array;
}
interface Inside {
  readonly map: Map3D;
  readonly labels: Labels[];
  readonly globalRuns: number[];
}

let flat: Map3D | null = null;
let labels: readonly Labels[] | null = null;
/** Copies whose first labelling is still to come. */
const unlabelled = new WeakSet<Map3D>();
const copies = new WeakSet<Map3D>();

/** A flat test map of the game's own registry, as `buildFlatTestMap()` makes it, for a world with no terrain hooks of its own. */
export function flatMap(): Map3D {
  flat ??= buildFlatTestMap();
  const map = new Map3D(flat.w, flat.h, flat.d);
  map.kind.set(flat.kind);
  map.material.set(flat.material);
  map.fluid.set(flat.fluid);
  map.flags.set(flat.flags);
  unlabelled.add(map);
  copies.add(map);
  return map;
}

const rebuildAll = Connectivity.prototype.rebuildAll;
Connectivity.prototype.rebuildAll = function (this: Connectivity): void {
  const inside = this as unknown as Inside;
  // Once, in the world's constructor, before anything has touched the map.
  if (!unlabelled.delete(inside.map)) {
    rebuildAll.call(this);
    return;
  }
  if (labels === null) {
    rebuildAll.call(this);
    labels = inside.labels.map((l) => ({
      local: l.local.slice(), counts: l.counts.slice(), portals: l.portals.map((p) => p.slice()), links: l.links.map((p) => p.slice()), offsets: l.offsets.slice(), globals: l.globals.slice(),
    }));
    return;
  }
  this.revision += 1;
  inside.labels.forEach((l, k) => {
    const from = (labels as readonly Labels[])[k] as Labels;
    l.local.set(from.local);
    l.counts.set(from.counts);
    l.offsets.set(from.offsets);
    l.globals = from.globals.slice();
    for (let c = 0; c < from.portals.length; c += 1) {
      if ((from.portals[c] as number[]).length > 0) l.portals[c] = (from.portals[c] as number[]).slice();
      if ((from.links[c] as number[]).length > 0) l.links[c] = (from.links[c] as number[]).slice();
    }
    inside.globalRuns[k] = (inside.globalRuns[k] as number) + 1;
  });
  for (const chunk of inside.map.chunks) chunk.dirtyPath = false;
};

/** What `MaterialsSystem.start` reads and makes: the private state of `systems/materials/index.ts`. */
interface Heat {
  readonly map: Map3D;
  readonly magmaSourceChunks: Set<number>;
  readonly magmaSignatures: Map<number, number>;
  readonly warmSprings: readonly number[];
  readonly burning: { readonly size: number };
  readonly iceBuilt: { readonly size: number };
  readonly colds: { readonly size: number };
  started: boolean;
  recomputes: number;
}
interface KeptHeat {
  /** The tiles whose heat the magma can change, from the bottom up. */
  readonly tiles: number;
  readonly sources: readonly number[];
  readonly signatures: readonly (readonly [number, number])[];
  readonly overrides: Int8Array;
  readonly warmed: readonly number[];
  readonly recomputes: number;
}
let heat: KeptHeat | null = null;

type Grid = Uint8Array | Uint16Array | Int8Array;
/** The first `tiles` of two grids are equal. By words, and with nothing of Node's: the e2e suite plays `TestWorld`s in the browser. */
function same(a: Grid, b: Grid, tiles: number): boolean {
  const words = (grid: Grid): Uint32Array => new Uint32Array(grid.buffer, grid.byteOffset, (tiles * grid.BYTES_PER_ELEMENT) / 4);
  const [one, other] = [words(a), words(b)];
  for (let k = 0; k < one.length; k += 1) if (one[k] !== other[k]) return false;
  return true;
}

/** Nothing has changed the magma or what lies round it, and there is no other heat or cold in the world. */
function untouched(of: Heat, tiles: number): boolean {
  const { map } = of;
  const from = flat as Map3D;
  return of.warmSprings.length === 0 && of.burning.size === 0 && of.iceBuilt.size === 0 && of.colds.size === 0
    && same(map.fluid, from.fluid, map.tileCount)
    && same(map.kind, from.kind, tiles) && same(map.material, from.material, tiles) && same(map.flags, from.flags, tiles) && same(map.tempOverride, from.tempOverride, tiles);
}

const materials = MaterialsSystem.prototype as unknown as { start(this: Heat): void };
const start = materials.start;
materials.start = function (this: Heat): void {
  const { map } = this;
  if (!copies.has(map)) {
    start.call(this);
    return;
  }
  if (heat === null) {
    const level = map.w * map.h;
    let top = map.tileCount - 1;
    while (top >= 0 && ((map.fluid[top] as number) & 7) === 0) top -= 1;
    // A source warms its own level and the one above.
    const tiles = (Math.floor(top / level) + 2) * level;
    const plain = untouched(this, tiles);
    const before = this.recomputes;
    start.call(this);
    if (!plain) return;
    const overrides = map.tempOverride.slice(0, tiles);
    const warmed = new Set<number>();
    overrides.forEach((v, i) => { if (v !== 0) warmed.add(map.chunkOf(i)); });
    heat = { tiles, sources: [...this.magmaSourceChunks], signatures: [...this.magmaSignatures], overrides, warmed: [...warmed], recomputes: this.recomputes - before };
    return;
  }
  if (!untouched(this, heat.tiles)) {
    start.call(this);
    return;
  }
  this.started = true;
  for (const c of heat.sources) this.magmaSourceChunks.add(c);
  for (const [c, signature] of heat.signatures) this.magmaSignatures.set(c, signature);
  map.tempOverride.set(heat.overrides);
  for (const c of heat.warmed) (map.chunk(c) as { dirtyRender: boolean }).dirtyRender = true;
  this.recomputes += heat.recomputes;
};
