/**
 * What stands between the dwarves and a job they cannot reach (`panels.md` § Jobs, *No path*): the
 * locked door, the raised bridge, the deep water, the undug rock or the missing stair, where the map
 * can tell. It looks from the job outward for the cheapest way to a dwarf who could do it, going
 * through what stops a walker at a price: a thing the player shuts and opens at will costs least, a
 * piece of furniture or another building little more, a tile to bridge, dig or build most. What that way goes through is what holds the job, for with it
 * gone the way is open.
 *
 * It is asked only for a job the player looks at, never for every row, and what it found is kept
 * for an hour, or until what it named is gone.
 * Undiscovered tiles read as undug rock, so it tells nothing the player has not seen.
 *
 * Presentation only: every function reads, none writes.
 */

import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import { FLUID_TYPE_BIT, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { NO_WAY_SEARCH } from './constants';

/** `level`: no stair or ramp joins two levels; `alert`: a door an alert locked; `building`: one that nobody walks through. */
export type BarrierKind = 'door' | 'alert' | 'bridge' | 'floodgate' | 'forbidden' | 'water' | 'magma' | 'air' | 'tree' | 'wall' | 'building' | 'rock' | 'level';

export interface Barrier {
  readonly kind: BarrierKind;
  /** Its tile nearest the dwarves; of `level`, the last tile they reach. */
  readonly tile: TileIndex;
  /** The building of a `door`, `alert`, `bridge`, `floodgate` or `building`; else 0. */
  readonly building: EntityId;
  /** Of `level`: the tile it leads to, on the other level. */
  readonly to?: TileIndex;
}

const WALKER = { faction: 'fortress' } as const;

/** What a tile that stops a walker costs to go through; a step up or down where no stair or ramp is costs `level`. */
const COST: Readonly<Record<BarrierKind, number>> = {
  door: 1, alert: 1, bridge: 1, floodgate: 1, forbidden: 1, water: 3, magma: 5, air: 3, tree: 6, wall: 6, building: 2, rock: 6, level: 6,
};
const COST_MAX = 60;

const SIDES = [[0, -1], [-1, 0], [1, 0], [0, 1]] as const;

type Blocked = Pick<Barrier, 'kind' | 'building'>;

/** What stops a fortress walker on a tile; null for a tile it may stand on, undefined for what this cannot name (a fire, a fuse). */
function barrierAt(readers: ReaderSet, i: TileIndex): Blocked | null | undefined {
  const { map, pathing } = readers;
  const flags = map.flagsAt(i);
  if ((flags & TileFlag.Discovered) === 0) return { kind: 'rock', building: 0 };
  if (pathing.passable(i, 'walker', WALKER)) return null;
  // The forbidden set stops fortress creatures alone; a lit fuse's zone does so too, and passes by itself.
  if (pathing.passable(i, 'walker')) {
    const forbidden = readers.has('03') && readers.of<{ inspect(i: TileIndex): { forbidden: boolean } }>('03').inspect(i).forbidden;
    return forbidden ? { kind: 'forbidden', building: 0 } : undefined;
  }
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  if (buildings?.blocksMovementAt(i, 'walker') === true) {
    const id = buildings.at(i);
    const state = buildings.mechanismState(id);
    const kind = state === 'locked' ? (buildings.get(id)?.mode === 'lock_on_alert' ? 'alert' : 'door') : state === 'raised' ? 'bridge' : state === 'closed' ? 'floodgate' : 'building';
    return { kind, building: id };
  }
  const kind = map.kindAt(i);
  if (kind === TileKind.Tree) return { kind: 'tree', building: 0 };
  if (kind === TileKind.Wall || kind === TileKind.Boulder || kind === TileKind.Fortification) return { kind: (flags & TileFlag.Constructed) !== 0 ? 'wall' : 'rock', building: 0 };
  // A river seen from its bank is open air over a bed with water in it.
  const { x, y, z } = map.unpack(i);
  const wet = kind === TileKind.Open && z > 0 ? map.index(x, y, z - 1) : i;
  if (map.fluidLevelAt(wet) > 0 && (wet === i || !pathing.passable(wet, 'walker'))) {
    return { kind: (map.fluidAt(wet) & FLUID_TYPE_BIT) !== 0 ? 'magma' : 'water', building: 0 };
  }
  return kind === TileKind.Open ? { kind: 'air', building: 0 } : undefined;
}

/** A locked hatch between a stair and the one over it; 0 for none. */
function hatchBetween(readers: ReaderSet, upper: TileIndex): EntityId {
  const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
  return buildings?.lockedHatchAt(upper) === true ? buildings.at(upper) : 0;
}

/** Where each of `workers` stands, those on the map. */
function standing(readers: ReaderSet, workers: readonly EntityId[]): TileIndex[] {
  return workers.flatMap((id) => {
    const p = readers.entities.get(id, C.Position);
    return p === undefined || !readers.entities.alive(id) ? [] : [readers.map.index(p.x, p.y, p.z)];
  });
}

/** What a step onto a tile costs; a building of many tiles, a raised bridge, is paid for once. */
function price(here: Blocked | null, there: Blocked | null): number {
  return there === null || (there.building !== 0 && there.building === here?.building) ? 0 : COST[there.kind];
}

/** The cheapest way from `starts` to one of `workers`, as the barriers on it from the workers' end; null when it finds none, or one it cannot name. */
function search(readers: ReaderSet, starts: readonly TileIndex[], workers: readonly EntityId[]): Barrier[] | null {
  const { map, pathing } = readers;
  const at = new Set(standing(readers, workers));
  if (at.size === 0) return null;
  // Forbidden tiles part places the labels join, so with any the dwarf itself must be reached.
  const labels = new Set(Array.from(at, (t) => pathing.labelOf(t, 'walker')));
  labels.delete(0);
  if (starts.some((t) => labels.has(pathing.labelOf(t, 'walker')))) labels.clear();
  const home = (i: TileIndex): boolean => at.has(i) || (labels.size > 0 && labels.has(pathing.labelOf(i, 'walker')) && pathing.passable(i, 'walker', WALKER));

  const steps = pathing.searchEdges('walker', WALKER);
  const known = new Map<TileIndex, Blocked | null | undefined>();
  const what = (i: TileIndex): Blocked | null | undefined => {
    if (!known.has(i)) known.set(i, barrierAt(readers, i));
    return known.get(i);
  };
  const best = new Map<TileIndex, number>();
  const from = new Map<TileIndex, TileIndex>();
  const hatches = new Map<TileIndex, EntityId>();
  const queue: TileIndex[][] = [];
  const reach = (i: TileIndex, cost: number, by: TileIndex): void => {
    if (cost > COST_MAX || cost >= (best.get(i) ?? Infinity)) return;
    best.set(i, cost);
    if (by >= 0) from.set(i, by);
    hatches.delete(i);
    (queue[cost] ??= []).push(i);
  };
  for (const i of starts) {
    const b = what(i);
    if (b !== undefined) reach(i, b === null ? 0 : COST[b.kind], -1);
  }
  const settled = new Set<TileIndex>();
  let end = -1;
  for (let cost = 0; cost <= COST_MAX && end < 0 && settled.size < NO_WAY_SEARCH; cost += 1) {
    const ring = queue[cost] ?? [];
    for (let k = 0; k < ring.length && settled.size < NO_WAY_SEARCH; k += 1) {
      const i = ring[k] as TileIndex;
      if (settled.has(i)) continue;
      settled.add(i);
      const here = what(i);
      if (here === null && home(i)) { end = i; break; }
      if (here === null) steps(i, (to) => { if (what(to) === null) reach(to, cost, i); });
      const { x, y, z } = map.unpack(i);
      for (const [dx, dy] of SIDES) {
        if (!map.inBounds(x + dx, y + dy, z)) continue;
        const to = map.index(x + dx, y + dy, z);
        const there = what(to);
        if (there === undefined || (here === null && there === null)) continue;
        reach(to, cost + price(here ?? null, there), i);
      }
      for (const dz of [-1, 1]) {
        if (!map.inBounds(x, y, z + dz)) continue;
        const to = map.index(x, y, z + dz);
        const there = what(to);
        if (there === undefined) continue;
        // Up into the open air only beside something there: a ledge, a wall, a bank.
        if (dz > 0 && here === null && there?.kind === 'air' && !SIDES.some(([dx, dy]) => map.inBounds(x + dx, y + dy, z + 1) && what(map.index(x + dx, y + dy, z + 1))?.kind !== 'air')) continue;
        const upper = dz > 0 ? to : i;
        const hatch = here === null && there === null ? hatchBetween(readers, upper) : 0;
        if (hatch !== 0) {
          const before = best.get(to) ?? Infinity;
          reach(to, cost + COST.door, i);
          if ((best.get(to) ?? Infinity) < before) hatches.set(to, hatch);
          continue;
        }
        // Open air falls to what lies under it at no more cost; anything else wants a way cut through.
        const drop = map.kindAt(upper) === TileKind.Open;
        reach(to, cost + (drop ? 0 : COST.level) + price(here ?? null, there), i);
      }
    }
  }
  return end < 0 ? null : barriersOn(readers, end, from, hatches, what);
}

/** The way back from `end` (a dwarf's side) to the job, as what it goes through: each stretch between two places a walker can stand gives its barriers once. */
function barriersOn(readers: ReaderSet, end: TileIndex, from: ReadonlyMap<TileIndex, TileIndex>, hatches: ReadonlyMap<TileIndex, EntityId>,
  what: (i: TileIndex) => Blocked | null | undefined): Barrier[] {
  const { map } = readers;
  const level = (i: TileIndex): number => map.unpack(i).z;
  const out: Barrier[] = [];
  const add = (b: Barrier): void => { if (!out.some((o) => o.kind === b.kind && (b.building === 0 || o.building === b.building))) out.push(b); };
  let last = end;
  let run: Barrier[] = [];
  let hatched = false;
  for (let i: TileIndex | undefined = end; i !== undefined; i = from.get(i)) {
    const next = from.get(i);
    const past = hatched;
    const hatch = hatches.get(i);
    hatched = hatch !== undefined;
    if (hatch !== undefined) {
      const building = readers.of<BuildingsReader>('14').get(hatch);
      add({ kind: building?.mode === 'lock_on_alert' ? 'alert' : 'door', tile: building?.origin ?? i, building: hatch });
    }
    const b = what(i);
    if (b !== null && b !== undefined) run.push({ ...b, tile: i });
    // The job's own end counts as the far side of what lies before it.
    if (b !== null && next !== undefined) continue;
    const wet = run.filter((r) => r.kind === 'water' || r.kind === 'magma');
    const solid = run.filter((r) => r.kind !== 'air');
    const shut = solid.filter((r) => COST[r.kind] === 1);
    if (wet.length > 0) for (const r of wet) add(r);
    else if (level(last) !== level(i) && shut.length === 0 && (run.length > 0 || (!past && !joined(readers, last, i)))) add({ kind: 'level', tile: last, building: 0, to: i });
    else for (const r of solid.length > 0 ? solid : run) add(r);
    run = [];
    last = i;
  }
  return out;
}

/** Whether a walker steps from one tile to the other. */
function joined(readers: ReaderSet, a: TileIndex, b: TileIndex): boolean {
  return readers.pathing.edges(a, 'walker', WALKER).some(([to]) => to === b) || readers.pathing.edges(b, 'walker', WALKER).some(([to]) => to === a);
}

/** Whether a barrier found before is still there. */
function stands(readers: ReaderSet, b: Barrier): boolean {
  if (b.kind === 'level') return true;
  if (b.building !== 0 && hatchBetween(readers, b.tile) === b.building) return true;
  const now = barrierAt(readers, b.tile);
  return now?.kind === b.kind && now.building === b.building;
}

interface Kept { readonly tick: number; readonly found: readonly Barrier[] | null }
const kept = new WeakMap<ReaderSet, Map<string, Kept>>();
/** How many answers are kept at once: the few jobs a player looks at. */
const KEPT_MAX = 16;

/**
 * What stands between `workers` and a job that is done from one of `starts` (its stand tiles), from
 * the workers' end; null when no way is found within `NO_WAY_SEARCH` tiles, or nothing it can name
 * stands on it. `key` tells the job from any other.
 */
export function barriersTo(readers: ReaderSet, key: string, starts: readonly TileIndex[], workers: readonly EntityId[]): readonly Barrier[] | null {
  if (!readers.has('pathing') || starts.length === 0) return null;
  let memo = kept.get(readers);
  if (memo === undefined) kept.set(readers, memo = new Map());
  const tick = readers.calendar.tick;
  const was = memo.get(key);
  if (was !== undefined && tick >= was.tick && tick - was.tick < TICKS_PER_HOUR && (was.found ?? []).every((b) => stands(readers, b))) return was.found;
  const found = search(readers, starts, workers);
  const answer = found === null || found.length === 0 ? null : found;
  memo.delete(key);
  memo.set(key, { tick, found: answer });
  if (memo.size > KEPT_MAX) memo.delete(memo.keys().next().value as string);
  return answer;
}
