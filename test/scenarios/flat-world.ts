/**
 * The flat test map and its path labels, made once in a process and copied for each `TestWorld` on it
 * (docs/process/testing-strategy.md § Worlds). Making them is most of what a flat world costs, and every one of them
 * begins the same. `test/unit/flat-world.test.ts` holds the copies to what the game makes.
 */
import { buildFlatTestMap } from '@app/headless';
import { Connectivity } from '@core/connectivity';
import { Map3D } from '@core/map3d';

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

/** A flat test map of the game's own registry, as `buildFlatTestMap()` makes it, for a world with no terrain hooks of its own. */
export function flatMap(): Map3D {
  flat ??= buildFlatTestMap();
  const map = new Map3D(flat.w, flat.h, flat.d);
  map.kind.set(flat.kind);
  map.material.set(flat.material);
  map.fluid.set(flat.fluid);
  map.flags.set(flat.flags);
  unlabelled.add(map);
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
