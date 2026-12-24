/**
 * The `works_terrain` hook: `02-systems/08-animals-and-domestication.md` § Habits, works_terrain. Every
 * `every` days one of the kind goes to a tree within `fells` tiles of the brook, fells it (its logs are
 * used up), and lays one tile of dam: a wall of that wood on the brook's bed. The player takes a dam tile
 * down as any constructed wall. It draws on no stream.
 *
 * A dam tile is never a source's, a frozen or a taken tile, never at the map's edge, never within
 * `DAM_HALL_RADIUS` of a building, a zone or a constructed wall or floor of the fortress, and there are at most `most` on the map.
 */

import { C, type Wild } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { FluidType, TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { isRestTime, movementClassOf, tileOf, type BrainHost } from './brain';
import { DAM_EDGE_TILES, DAM_HALL_RADIUS, FORAGE_LOOK_TICKS, FORAGE_MAX_TICKS } from './constants';
import type { Habit } from './habits';

/** The dams of the map (saved; each omitted when empty). */
export interface WorksState {
  /** Each dam tile, ascending. */
  dams?: TileIndex[];
  /** The tick of each species' last work, by content id. */
  worked?: [string, Tick][];
}

export class Works {
  readonly dams = new Set<TileIndex>();
  readonly worked = new Map<string, Tick>();
  private bedMemo: { day: number; beds: readonly TileIndex[] } = { day: -1, beds: [] };

  constructor(private readonly deps: { firstToday(species: number, tick: Tick): boolean }) {}

  private habitOf(host: BrainHost, id: EntityId): Habit | undefined {
    const habit = host.facts.habitOf(host.entities.get(id, C.Creature)?.species ?? 0);
    return habit?.hooks.includes('works_terrain') === true ? habit : undefined;
  }

  /** The brook's bed: every surface column under running water, once a day. */
  private beds(map: Map3D, tick: Tick): readonly TileIndex[] {
    const day = Math.floor(tick / TICKS_PER_DAY);
    if (this.bedMemo.day === day) return this.bedMemo.beds;
    const beds: TileIndex[] = [];
    for (let y = DAM_EDGE_TILES; y < map.h - DAM_EDGE_TILES; y += 1) {
      for (let x = DAM_EDGE_TILES; x < map.w - DAM_EDGE_TILES; x += 1) {
        const z = map.columnSurfaceZ(x, y);
        if (z >= 0 && wet(map, map.index(x, y, z))) beds.push(map.index(x, y, z));
      }
    }
    this.bedMemo = { day, beds };
    return beds;
  }

  /** Whether a dam may stand on this bed now. */
  private fits(host: BrainHost, bed: TileIndex, near: readonly TileIndex[]): boolean {
    const { map } = host;
    const up = map.above(bed);
    if (!wet(map, bed) || map.fluidSourceAt(bed) || map.fluidFrozenAt(bed) || map.kindAt(bed) !== TileKind.Floor || up < 0 || map.kindAt(up) !== TileKind.Open) return false;
    if (host.readers.entities.at(bed).length > 0 || host.readers.entities.at(up).length > 0) return false;
    return !near.some((t) => distance(map, t, bed) <= DAM_HALL_RADIUS) && !this.builtNear(map, bed);
  }

  /** Whether the fortress has built a wall or a floor near: a moat's water is not a brook's. */
  private builtNear(map: Map3D, bed: TileIndex): boolean {
    const [x, y, z] = [map.xOf(bed), map.yOf(bed), map.zOf(bed)];
    for (let k = z; k <= Math.min(z + 1, map.d - 1); k += 1) {
      for (let j = Math.max(0, y - DAM_HALL_RADIUS); j <= Math.min(map.h - 1, y + DAM_HALL_RADIUS); j += 1) {
        for (let i = Math.max(0, x - DAM_HALL_RADIUS); i <= Math.min(map.w - 1, x + DAM_HALL_RADIUS); i += 1) {
          const t = map.index(i, j, k);
          if (map.hasFlag(t, TileFlag.Constructed) && !this.dams.has(t)) return true;
        }
      }
    }
    return false;
  }

  private fortressTiles(host: BrainHost): TileIndex[] {
    const out: TileIndex[] = [];
    for (const id of host.entities.with(C.Building)) out.push(...(host.entities.get(id, C.Building)?.footprint ?? []));
    for (const id of host.entities.with(C.Zone)) out.push(...(host.entities.get(id, C.Zone)?.tiles ?? []));
    return out;
  }

  /** Where the animal can stand beside a tile (on its level or the one above: a bed's banks); -1 for nowhere. */
  private stand(host: BrainHost, id: EntityId, tile: TileIndex): TileIndex {
    const at = tileOf(host, id);
    const cls = movementClassOf(host, id);
    let best = -1;
    for (const level of [tile, host.map.above(tile)]) {
      if (level < 0) continue;
      for (const t of host.map.neighbors8(level)) {
        if (!host.readers.pathing.passable(t, cls) || (t !== at && !host.readers.pathing.reachable(at, t, cls))) continue;
        if (best < 0 || distance(host.map, at, t) < distance(host.map, at, best)) best = t;
      }
    }
    return best;
  }

  /** Called of an animal at rest from fear: true when it has set out to work. */
  start(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): boolean {
    const habit = this.habitOf(host, id);
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    if (habit === undefined || isRestTime(host, species) || ctx.tick < (w.forageAt ?? 0)) return false;
    const { every = 1, fells = 0, most = 0 } = habit.params;
    const kind = host.facts.idOf(species);
    if (ctx.tick - (this.worked.get(kind) ?? w.arrivedTick) < every * TICKS_PER_DAY) return false;
    w.forageAt = ctx.tick + FORAGE_LOOK_TICKS;
    this.prune(host.map);
    if (this.dams.size >= most) return false;
    const { map } = host;
    const from = Array.from(this.dams)[0] ?? tileOf(host, id);
    const taken = this.fortressTiles(host);
    const beds = this.beds(map, ctx.tick).filter((b) => this.fits(host, b, taken)).sort((a, b) => distance(map, a, from) - distance(map, b, from) || a - b);
    for (const dam of beds.slice(0, 8)) {
      const tree = nearestTree(map, dam, fells);
      const to = tree < 0 ? -1 : this.stand(host, id, tree);
      if (to < 0 || this.stand(host, id, dam) < 0) continue;
      this.worked.set(kind, ctx.tick);
      w.state = 'work';
      w.stateUntil = ctx.tick + FORAGE_MAX_TICKS;
      w.work = { tree, dam, to };
      host.movement?.stopWalking(id);
      return true;
    }
    return false;
  }

  /** One think in the state `work`; false when it is over, for the caller to go idle. */
  think(host: BrainHost, ctx: TickContext, id: EntityId, w: Wild): boolean {
    const job = w.work;
    const habit = this.habitOf(host, id);
    const { map } = host;
    if (job === undefined || habit === undefined || ctx.tick >= w.stateUntil) return false;
    if (job.wood === undefined && map.kindAt(job.tree) !== TileKind.Tree) return false;
    if (tileOf(host, id) !== job.to) return host.movement !== null && host.movement.walkTo(id, job.to, 'wander', ctx) !== 'unreachable';
    if (job.doneAt === undefined) {
      host.movement?.stopWalking(id);
      w.work = { ...job, doneAt: ctx.tick + (habit.params.work ?? 0) };
      return true;
    }
    if (ctx.tick < job.doneAt) return true;
    const terrain = ctx.world.services.terrain;
    if (job.wood === undefined) {
      const wood = woodOf(ctx, map.materialAt(job.tree));
      const below = map.below(job.tree);
      terrain.setKind(job.tree, TileKind.Floor, below >= 0 ? map.materialAt(below) : 0);
      const to = this.stand(host, id, job.dam);
      if (to < 0) return false;
      w.work = { tree: job.tree, dam: job.dam, to, wood };
      return true;
    }
    if (!this.fits(host, job.dam, this.fortressTiles(host))) return false;
    terrain.setKind(job.dam, TileKind.Wall, job.wood);
    terrain.setFlag(job.dam, TileFlag.Constructed, true);
    this.dams.add(job.dam);
    this.worked.set(host.facts.idOf(host.entities.get(id, C.Creature)?.species ?? 0), ctx.tick);
    const species = host.entities.get(id, C.Creature)?.species ?? 0;
    ctx.emit({ type: 'HabitActed', id, species: host.facts.idOf(species), habit: habit.id, act: 'dam', count: this.dams.size, tile: job.dam,
      told: this.deps.firstToday(species, ctx.tick) ? 'dam' : 'none' });
    return false;
  }

  /** A dam tile that stands no more is forgotten. */
  private prune(map: Map3D): void {
    for (const t of Array.from(this.dams)) if (map.kindAt(t) !== TileKind.Wall || !map.hasFlag(t, TileFlag.Constructed)) this.dams.delete(t);
  }

  serialize(): WorksState {
    return {
      ...(this.dams.size === 0 ? {} : { dams: Array.from(this.dams).sort((a, b) => a - b) }),
      ...(this.worked.size === 0 ? {} : { worked: Array.from(this.worked.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)) }),
    };
  }

  deserialize(state: WorksState): void {
    this.dams.clear();
    for (const t of state.dams ?? []) this.dams.add(t);
    this.worked.clear();
    for (const [s, t] of state.worked ?? []) this.worked.set(s, t);
    this.bedMemo = { day: -1, beds: [] };
  }
}

function distance(map: Map3D, a: TileIndex, b: TileIndex): number {
  return Math.max(Math.abs(map.xOf(a) - map.xOf(b)), Math.abs(map.yOf(a) - map.yOf(b)));
}

function wet(map: Map3D, tile: TileIndex): boolean {
  return map.fluidLevelAt(tile) > 0 && map.fluidTypeAt(tile) === FluidType.Water;
}

/** The material a tree's logs are of. */
function woodOf(ctx: TickContext, tree: number): number {
  const materials = ctx.registry.table('materials');
  const wood = ctx.registry.table<{ id: string; yieldMaterial?: string }>('plants').byId(materials.idOf(tree))?.yieldMaterial;
  return wood !== undefined && materials.has(wood) ? materials.index(wood) : tree;
}

/** The nearest tree on the banks within `radius` of a bed; -1 for none. */
function nearestTree(map: Map3D, bed: TileIndex, radius: number): TileIndex {
  let best = -1;
  for (let dy = -radius; dy <= radius; dy += 1) for (let dx = -radius; dx <= radius; dx += 1) {
    const x = map.xOf(bed) + dx;
    const y = map.yOf(bed) + dy;
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
    const z = map.columnSurfaceZ(x, y);
    if (z < 0 || map.kindAt(map.index(x, y, z)) !== TileKind.Tree) continue;
    const t = map.index(x, y, z);
    if (best < 0 || distance(map, t, bed) < distance(map, best, bed)) best = t;
  }
  return best;
}
