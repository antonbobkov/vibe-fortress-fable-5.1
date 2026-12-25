/**
 * The `works_terrain` hook: `02-systems/08-animals-and-domestication.md` § Habits, works_terrain. Every
 * `every` days one of the kind goes to a tree within `fells` tiles of the brook, fells it (its logs are
 * used up), and lays one tile of dam: a wall of that wood on the brook's bed and a floor of it on top, at the
 * banks' level, so a row from bank to bank (`dam-row.ts`) is a way across. It only begins a row it can end, with
 * `most` tiles or fewer, and with the row shut it rests. The two halves of a tile stand and go together: the player takes the floor down
 * as any constructed floor, and the wall under it goes with it. It draws on no stream.
 *
 * A dam tile is never a source's, a frozen or a taken tile, never at the map's edge, and never within
 * `DAM_HALL_RADIUS` of a building, a zone or a constructed wall or floor of the fortress.
 */

import { C, type Wild } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { FluidType, TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { floorUnderConstruction } from '@systems/terrain/rules/transitions';
import { isRestTime, movementClassOf, tileOf, type BrainHost } from './brain';
import { DAM_EDGE_TILES, DAM_HALL_RADIUS, FORAGE_LOOK_TICKS, FORAGE_MAX_TICKS } from './constants';
import { rowsOf, type Row } from './dam-row';
import type { Habit } from './habits';

/** The dams of the map (saved; each omitted when empty). */
export interface WorksState {
  /** The bed under each dam tile, ascending. */
  dams?: TileIndex[];
  /** The tick of each species' last work, by content id. */
  worked?: [string, Tick][];
}

export class Works {
  /** The bed under each dam tile. A bed of an older save may hold the wall alone. */
  readonly dams = new Set<TileIndex>();
  readonly worked = new Map<string, Tick>();
  /** The beds of the row that is shut, from the last look; null: look again. */
  private shutMemo: ReadonlySet<TileIndex> | null = null;

  private habitOf(host: BrainHost, id: EntityId): Habit | undefined {
    const habit = host.facts.habitOf(host.entities.get(id, C.Creature)?.species ?? 0);
    return habit?.hooks.includes('works_terrain') === true ? habit : undefined;
  }

  /** The brook's bed: every surface column under running water. */
  private beds(map: Map3D): TileIndex[] {
    const beds: TileIndex[] = [];
    for (let y = DAM_EDGE_TILES; y < map.h - DAM_EDGE_TILES; y += 1) {
      for (let x = DAM_EDGE_TILES; x < map.w - DAM_EDGE_TILES; x += 1) {
        const z = map.columnSurfaceZ(x, y);
        if (z >= 0 && wet(map, map.index(x, y, z))) beds.push(map.index(x, y, z));
      }
    }
    return beds;
  }

  /** Whether a tile of dam may be laid on this bed now, or the floor put on a wall an older save left bare. */
  private fits(host: BrainHost, bed: TileIndex, near: readonly TileIndex[]): boolean {
    const { map } = host;
    const up = map.above(bed);
    if (up < 0 || map.kindAt(up) !== TileKind.Open || map.fluidLevelAt(up) > 0) return false;
    if (!this.stands(map, bed) && (!wet(map, bed) || map.fluidSourceAt(bed) || map.fluidFrozenAt(bed) || map.kindAt(bed) !== TileKind.Floor)) return false;
    if (host.readers.entities.at(bed).length > 0 || host.readers.entities.at(up).length > 0) return false;
    return !near.some((t) => distance(map, t, bed) <= DAM_HALL_RADIUS) && !this.builtNear(map, bed);
  }

  /** The wall of a dam tile stands on the bed. */
  private stands(map: Map3D, bed: TileIndex): boolean {
    return this.dams.has(bed) && map.kindAt(bed) === TileKind.Wall && map.hasFlag(bed, TileFlag.Constructed);
  }

  /** The bed holds a whole tile of dam: the wall, and on it what can be stood on. */
  private laid(map: Map3D, bed: TileIndex): boolean {
    const up = map.above(bed);
    return up >= 0 && this.stands(map, bed) && map.kindAt(up) === TileKind.Floor && map.hasFlag(up, TileFlag.Constructed);
  }

  /** The rows from bank to bank that `beds` allow. */
  private rows(host: { readonly map: Map3D; readonly readers: BrainHost['readers'] }, beds: readonly TileIndex[], most: number): Row[] {
    const { map } = host;
    const ground = new Map<number, boolean>();
    return rowsOf({
      map,
      walks: (t) => host.readers.pathing.passable(t, 'walker'),
      laid: (bed) => this.laid(map, bed),
      ground: (x, y) => {
        const c = y * map.w + x;
        let g = ground.get(c);
        if (g === undefined) {
          const z = map.columnSurfaceZ(x, y);
          const t = z < 0 ? -1 : map.index(x, y, z);
          g = t >= 0 && map.fluidLevelAt(t) === 0 && !this.dams.has(t) && !this.dams.has(map.below(t));
          ground.set(c, g);
        }
        return g;
      },
    }, beds, most);
  }

  /** The beds of the dam that is shut from bank to bank; empty for none. */
  private shut(host: { readonly map: Map3D; readonly readers: BrainHost['readers'] }): ReadonlySet<TileIndex> {
    if (this.shutMemo === null) {
      const laid = Array.from(this.dams).filter((b) => this.laid(host.map, b)).sort((a, b) => a - b);
      this.shutMemo = new Set(laid.length === 0 ? [] : this.rows(host, laid, laid.length).flatMap((r) => r.beds));
    }
    return this.shutMemo;
  }

  /** What the map shows of the dams: the wall and the floor of each tile, and whether its row is shut. */
  tiles(host: { readonly map: Map3D; readonly readers: BrainHost['readers'] }): Map<TileIndex, boolean> {
    const out = new Map<TileIndex, boolean>();
    if (this.dams.size === 0) return out;
    const shut = this.shut(host);
    for (const bed of this.dams) {
      if (!this.stands(host.map, bed)) continue;
      out.set(bed, shut.has(bed));
      if (this.laid(host.map, bed)) out.set(host.map.above(bed), shut.has(bed));
    }
    return out;
  }

  /** Whether the fortress has built a wall or a floor near: a moat's water is not a brook's. */
  private builtNear(map: Map3D, bed: TileIndex): boolean {
    const [x, y, z] = [map.xOf(bed), map.yOf(bed), map.zOf(bed)];
    for (let k = z; k <= Math.min(z + 1, map.d - 1); k += 1) {
      for (let j = Math.max(0, y - DAM_HALL_RADIUS); j <= Math.min(map.h - 1, y + DAM_HALL_RADIUS); j += 1) {
        for (let i = Math.max(0, x - DAM_HALL_RADIUS); i <= Math.min(map.w - 1, x + DAM_HALL_RADIUS); i += 1) {
          const t = map.index(i, j, k);
          if (map.hasFlag(t, TileFlag.Constructed) && !this.dams.has(t) && !this.dams.has(map.below(t))) return true;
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
    const { map } = host;
    const from = this.dams.size > 0 ? Math.min(...this.dams) : tileOf(host, id);
    const taken = this.fortressTiles(host);
    const old = Array.from(this.dams).filter((b) => this.stands(map, b));
    const beds = [...old.filter((b) => this.laid(map, b)), ...[...this.beds(map), ...old].filter((b) => this.fits(host, b, taken))];
    const far = (row: Row): number => distance(map, row.open[0] ?? from, from);
    const rows = this.rows(host, beds, most).sort((a, b) => a.open.length - b.open.length || far(a) - far(b) || a.beds.length - b.beds.length || (a.open[0] ?? 0) - (b.open[0] ?? 0));
    for (const { open } of rows) {
      const dam = open[0];
      // A row is shut: the pair is content.
      if (dam === undefined) break;
      const trees = treesFor(map, open, fells);
      if (trees === null) continue;
      const tree = trees[0] as TileIndex;
      const to = this.stand(host, id, tree);
      if (to < 0 || this.stand(host, id, dam) < 0) continue;
      this.worked.set(kind, ctx.tick);
      w.state = 'work';
      w.stateUntil = ctx.tick + FORAGE_MAX_TICKS;
      w.work = { tree, dam, to };
      host.movement?.stopWalking(id);
      return true;
    }
    // Content, or no brook it can shut: it looks again tomorrow.
    w.forageAt = ctx.tick + TICKS_PER_DAY;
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
    const top = map.above(job.dam);
    for (const [t, part] of [[job.dam, TileKind.Wall], [top, TileKind.Floor]] as const) {
      terrain.setKind(t, part, job.wood);
      terrain.setFlag(t, TileFlag.Constructed, true);
    }
    this.dams.add(job.dam);
    this.shutMemo = null;
    const species = host.facts.idOf(host.entities.get(id, C.Creature)?.species ?? 0);
    this.worked.set(species, ctx.tick);
    // The row is told of when it is shut and somebody can cross, not tile by tile.
    ctx.emit({ type: 'HabitActed', id, species, habit: habit.id, act: 'dam', count: this.dams.size, tile: top, told: this.shut(host).has(job.dam) ? 'dam' : 'none' });
    return false;
  }

  /**
   * Tiles have changed. A dam tile whose floor or wall is gone (taken down, burned, broken) goes altogether: the
   * bed is open to the water again and nobody walks there. What lay on it, its log too, is put on the bank. The kind
   * starts again `every` days later.
   */
  tilesChanged(host: BrainHost, ctx: TickContext, tiles: readonly TileIndex[]): void {
    if (this.dams.size === 0) return;
    const { map } = host;
    // A bank may have changed too.
    this.shutMemo = null;
    const terrain = ctx.world.services.terrain;
    for (const t of tiles) {
      const bed = this.dams.has(t) ? t : map.below(t);
      if (bed < 0 || !this.dams.has(bed)) continue;
      const top = map.above(bed);
      const bare = map.kindAt(top) === TileKind.Floor && !map.hasFlag(top, TileFlag.Constructed);
      const stands = this.stands(map, bed);
      if (stands && !bare) continue;
      this.dams.delete(bed);
      for (const kind of Array.from(this.worked.keys())) this.worked.set(kind, ctx.tick);
      if (map.kindAt(top) === TileKind.Floor) {
        const bank = map.neighbors8(top).find((n) => !this.dams.has(map.below(n)) && host.readers.pathing.passable(n, 'walker')) ?? -1;
        const here = host.readers.entities.at(top).slice();
        if (bank >= 0) for (const id of here) if (host.entities.get(id, C.Item)?.containerId === 0) ctx.world.services.items?.dropAt(id, bank);
        terrain.setFlag(top, TileFlag.Constructed, false);
        terrain.setKind(top, TileKind.Open, 0);
        for (const id of here) if (host.entities.has(id, C.Creature)) host.movement?.fall(id, ctx);
      }
      if (stands) {
        const under = floorUnderConstruction(map, bed);
        terrain.setFlag(bed, TileFlag.Constructed, false);
        terrain.setKind(bed, under < 0 ? TileKind.Open : TileKind.Floor, Math.max(under, 0));
      }
    }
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
    this.shutMemo = null;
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

/** A tree for each bed in turn, the nearest within `radius` that no bed before it takes; null when one has none. */
function treesFor(map: Map3D, beds: readonly TileIndex[], radius: number): TileIndex[] | null {
  const trees: TileIndex[] = [];
  for (const bed of beds) {
    const tree = nearestTree(map, bed, radius, trees);
    if (tree < 0) return null;
    trees.push(tree);
  }
  return trees;
}

/** The nearest tree on the banks within `radius` of a bed, but none of `taken`; -1 for none. */
function nearestTree(map: Map3D, bed: TileIndex, radius: number, taken: readonly TileIndex[]): TileIndex {
  let best = -1;
  for (let dy = -radius; dy <= radius; dy += 1) for (let dx = -radius; dx <= radius; dx += 1) {
    const x = map.xOf(bed) + dx;
    const y = map.yOf(bed) + dy;
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) continue;
    const z = map.columnSurfaceZ(x, y);
    if (z < 0 || map.kindAt(map.index(x, y, z)) !== TileKind.Tree) continue;
    const t = map.index(x, y, z);
    if (taken.includes(t)) continue;
    if (best < 0 || distance(map, t, bed) < distance(map, best, bed)) best = t;
  }
  return best;
}
