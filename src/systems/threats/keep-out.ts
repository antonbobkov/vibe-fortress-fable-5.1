/**
 * 18 § Cavern monsters, Keep out (T-1810): while a beast is about in a cavern, the hall may say that nobody goes there
 * until it is gone. Here is what "there" is, who is about, and the way up for those who are below. 11 sets the work of
 * the place aside (`threats.keptOut`), and 10 brings its dwarves up (`threats.wayUp`).
 */
import { C } from '@core/components';
import type { EntityStore } from '@core/entities';
import type { Map3D } from '@core/map3d';
import type { ReaderSetLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings/reader';
import { addGroundOf } from '@systems/dwarves/foe-ground';
import { cavernOver } from '@systems/terrain/api';
import { onCavernGround } from '@systems/terrain/cavern-way';
import { fortressLabels, reachesFortress } from './reach';

/** What these questions read of the world. */
export interface KeepOutView {
  readonly world: { readonly entities: EntityStore; readonly map: Map3D };
  readonly readers: ReaderSetLike;
}

/** Those of a cavern's monsters (`of`) who are about: awake, and with a walk to the halls. */
export function aboutIn({ world: { entities }, readers }: KeepOutView, of: readonly EntityId[]): EntityId[] {
  const awake = of.filter((id) => entities.alive(id) && entities.get(id, C.Hostile)?.behaviorState !== 'asleep');
  if (awake.length === 0) return [];
  const labels = fortressLabels(readers);
  return awake.filter((id) => reachesFortress(readers, id, labels));
}

/** The cavern a creature stands in, or on the ground of; 0 for none. */
export function cavernOf({ world: { entities, map } }: Pick<KeepOutView, 'world'>, id: EntityId): number {
  const p = entities.get(id, C.Position);
  return p === undefined ? 0 : cavernOver(map, map.index(p.x, p.y, p.z));
}

type Place = { readonly world: { readonly map: Map3D }; readonly readers: ReaderSetLike };

/** A tile to stand on at the hearth, or beside it; undefined with none. */
export function hearthSide({ world: { map }, readers }: Place): TileIndex | undefined {
  if (!readers.has('pathing') || !readers.has('14')) return undefined;
  const buildings = readers.of<BuildingsReader>('14');
  const hearth = buildings.get(buildings.hearth())?.footprint[0];
  return hearth === undefined ? undefined : [hearth, ...map.neighbors8(hearth)].find((t) => t >= 0 && readers.pathing.labelOf(t, 'walker') !== 0);
}

/**
 * The tiles that a cavern shuts off: every tile on the hearth's walk that no walk from the hearth comes to but over the
 * cavern's own ground (`onCavernGround`), and that ground itself. A stair that goes down past the cavern in the rock is
 * none of them. Ascending; empty when the hearth itself stands on that ground, when none of it is on the hearth's walk,
 * and when there is no hearth. Doors do not count.
 */
export function shutOffBy({ world: { map }, readers }: Place, cavern: number): TileIndex[] {
  const from = hearthSide({ world: { map }, readers });
  const { pathing } = readers;
  if (from === undefined || onCavernGround(map, from, cavern)) return [];
  const edges = pathing.searchEdges('walker');
  const met = new Uint8Array(map.tileCount);
  met[from] = 1;
  const queue = [from];
  const out: TileIndex[] = [];
  for (let k = 0; k < queue.length; k += 1) edges(queue[k] as TileIndex, (to) => {
    if (met[to] === 1) return;
    met[to] = 1;
    (onCavernGround(map, to, cavern) ? out : queue).push(to);
  });
  // On from the ground that was come to: what is met only now lies on the hearth's walk behind it.
  for (let k = 0; k < out.length; k += 1) edges(out[k] as TileIndex, (to) => {
    if (met[to] === 1) return;
    met[to] = 1;
    out.push(to);
  });
  return out.sort((a, b) => a - b);
}

/** Steps of one leg of the way up ({@link WaysUp.leg}), and how near the hearth it ends. */
const LEG_STEPS = 16;
const HOME_STEPS = 6;

const SHUT = 1;
const FOE = 2;

/** A walk outward from the hearth, taken as far as it has been asked for. */
interface Flood {
  /** The steps to the hearth from every tile come to, one more than there are; 0 where none has yet. */
  readonly steps: Int32Array;
  readonly queue: TileIndex[];
  /** How many of the queue have been walked on from. */
  walked: number;
  readonly edges: (i: TileIndex, fn: (to: TileIndex) => void) => void;
  /** No way of it comes by these tiles ({@link FOE}, or none). */
  readonly by: number;
}

/**
 * The ways home from the tiles shut off: from each the fewest steps to the hearth by no tile within reach of one of the
 * beasts, and once out of what is shut off by nothing of it again. Whoever stands within reach of a beast already goes
 * the nearest way out all the same. Looked at within one tick: the walks go on where they stopped at the last who asked.
 */
export class WaysUp {
  /** {@link SHUT} and {@link FOE} of every tile. */
  private readonly marks: Uint8Array;
  private readonly clear: Flood;
  private plain: Flood | null = null;

  constructor(private readonly view: KeepOutView, shut: Iterable<Iterable<TileIndex>>, beasts: readonly EntityId[]) {
    this.marks = new Uint8Array(view.world.map.tileCount);
    for (const tiles of shut) for (const t of tiles) this.marks[t] = SHUT;
    const foe = new Set<TileIndex>();
    for (const id of beasts) addGroundOf(view, id, foe);
    for (const t of foe) this.marks[t] = (this.marks[t] as number) | FOE;
    this.clear = this.begin(FOE);
  }

  private begin(by: number): Flood {
    const steps = new Int32Array(this.view.world.map.tileCount);
    const queue: TileIndex[] = [];
    const from = hearthSide(this.view);
    if (from !== undefined && !this.has(from, SHUT)) {
      steps[from] = 1;
      queue.push(from);
    }
    return { steps, queue, walked: 0, edges: this.view.readers.pathing.searchEdges('walker', { faction: 'fortress' }), by };
  }

  private has(t: TileIndex, mark: number): boolean {
    return ((this.marks[t] as number) & mark) !== 0;
  }

  /** The steps from a tile; 0 where no way leads. Every tile nearer the hearth is known then too: the walk comes to them in the order of their steps. */
  private stepsFrom(tile: TileIndex, flood: Flood): number {
    const { steps, queue, edges, by } = flood;
    const { marks } = this;
    for (; steps[tile] === 0 && flood.walked < queue.length; flood.walked += 1) {
      const t = queue[flood.walked] as TileIndex;
      const next = (steps[t] as number) + 1;
      const below = ((marks[t] as number) & SHUT) !== 0;
      edges(t, (to) => {
        if (steps[to] !== 0) return;
        const mark = marks[to] as number;
        if ((mark & by) !== 0 || (below && (mark & SHUT) === 0)) return;
        steps[to] = next;
        queue.push(to);
      });
    }
    return steps[tile] as number;
  }

  /** Whether a way home leads from a tile, itself out of every beast's reach, that comes by none. */
  leads(from: TileIndex): boolean {
    return this.stepsFrom(from, this.clear) > 0;
  }

  /** The tile to walk to next from `from`: `LEG_STEPS` on the way home; -1 while the beasts stand between, and near the hearth. */
  leg(from: TileIndex): TileIndex {
    const flood = this.has(from, FOE) ? (this.plain ??= this.begin(0)) : this.clear;
    if (this.stepsFrom(from, flood) <= HOME_STEPS) return -1;
    const { steps } = flood;
    const edges = this.view.readers.pathing.searchEdges('walker', { faction: 'fortress' });
    let at = from;
    for (let k = 0; k < LEG_STEPS; k += 1) {
      let next = -1;
      edges(at, (to) => {
        const d = steps[to] as number;
        if (d > 0 && d < (steps[at] as number) && (next < 0 || d < (steps[next] as number))) next = to;
      });
      if (next < 0) break;
      at = next;
    }
    return at === from ? -1 : at;
  }
}

/** Ascending tiles as runs: the first of each and how many follow on (`[from, length]`). */
export function runsOf(tiles: readonly TileIndex[]): [TileIndex, number][] {
  const runs: [TileIndex, number][] = [];
  for (const t of tiles) {
    const last = runs[runs.length - 1];
    if (last !== undefined && last[0] + last[1] === t) last[1] += 1;
    else runs.push([t, 1]);
  }
  return runs;
}

/** The tiles of runs ({@link runsOf}). */
export function tilesOf(runs: readonly (readonly [TileIndex, number])[]): TileIndex[] {
  return runs.flatMap(([from, n]) => Array.from({ length: n }, (_, k) => from + k));
}
