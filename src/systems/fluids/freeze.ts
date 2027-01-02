/**
 * Freezing and thawing: `02-systems/04-fluids.md` § Freezing and thawing, and
 * `04-implementation/algorithms/fluids.md` (freeze and thaw, called from `TemperatureTick`).
 *
 * 05 decides temperature; 04 keeps `outdoorWaterTiles` (water or ice with a level, on an `outdoor`
 * tile) and on each `TemperatureTick` freezes those below `FREEZE_C` and thaws those above
 * `THAW_C`. The `TemperatureTick` is dispatched in step 4; the tile changes wait for 04's next tick
 * (step 2) so that the connectivity relabel of that tick sees them (D-099).
 */

import { FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, FLUID_TYPE_BIT, TileFlag, TileKind, isSolidBottomed, type Map3D } from '@core/map3d';
import type { GameEvent } from '@core/events';
import type { MovementApi, TerrainApi } from '@core/system';
import type { EntityId, MovementClass, TileIndex } from '@core/types';
import { FREEZE_C, ICE_WALL_LEVEL, THAW_C } from './constants';
import { sortedInsert, sortedRemove } from './state';
import type { FluidSim } from './step';

export interface FreezeHost {
  /** 05's `temperatureAt`, or null without a materials system. */
  temperatureAt(i: TileIndex): number | null;
  /** 05's warm springs never freeze. */
  isWarmSpring(i: TileIndex): boolean;
  readonly ice: number;
  /** Creatures on a tile, with their movement class. */
  creaturesAt(i: TileIndex): readonly EntityId[];
  movementClassOf(id: EntityId): MovementClass;
  /** 22's passability for a class. */
  walkable(i: TileIndex, cls: MovementClass): boolean;
  /** With the tiles shut, the steps round them no longer join (07 § Trees asks the same of one). */
  shutsWay(tiles: readonly TileIndex[]): boolean;
  movement(): MovementApi | null;
}

export interface FreezeContext {
  readonly terrain: TerrainApi;
  emit(event: GameEvent): void;
  /** 17's death, with the creature's fields every death carries (`CreatureDied` of the event catalog). */
  kill(id: EntityId, cause: string): void;
}

/** Up to so many columns are looked up tile by tile (`noteColumns`). */
const FEW_COLUMNS = 64;

export class Freezer {
  readonly sim: FluidSim;
  readonly host: FreezeHost;
  /** `outdoorWaterTiles`, ascending. */
  readonly outdoor: number[] = [];
  /** `frozenOriginalKind`, the material that went with it and the ice kind it became (supersets, D-099). */
  readonly original = new Map<TileIndex, { kind: TileKind; material: number; ice?: TileKind }>();
  /** What {@link fordAt} found in this pass. */
  private readonly fords = new Map<TileIndex, boolean>();
  /** A `TemperatureTick` arrived since 04's last tick. */
  pending = false;

  constructor(sim: FluidSim, host: FreezeHost) {
    this.sim = sim;
    this.host = host;
  }

  private get map(): Map3D {
    return this.sim.map;
  }

  /** Whether a tile belongs in `outdoorWaterTiles`: water (liquid or frozen) on an `outdoor` tile, or ice that was roofed over. */
  private belongs(i: TileIndex): boolean {
    const f = (this.map.fluid[i] ?? 0) as number;
    return (f & FLUID_LEVEL_MASK) > 0 && (f & FLUID_TYPE_BIT) === 0 && (this.map.hasFlag(i, TileFlag.Outdoor) || ((f & FLUID_FROZEN_BIT) !== 0 && this.roofed(i)));
  }

  /** Ice under something built or left over it, and under no other ice: the ice of a deep river waits for that over it to thaw. */
  private roofed(i: TileIndex): boolean {
    const map = this.map;
    for (let t = i + map.w * map.h; t < map.tileCount; t += map.w * map.h) if (this.sim.isFrozen(t)) return false;
    return true;
  }

  /** Keep one tile's membership current. */
  note(i: TileIndex): void {
    if (this.belongs(i)) sortedInsert(this.outdoor, i);
    else sortedRemove(this.outdoor, i);
  }

  /** The whole map (a new game). */
  scan(): void {
    this.outdoor.length = 0;
    const n = this.map.tileCount;
    for (let i = 0; i < n; i += 1) if (this.belongs(i)) this.outdoor.push(i);
  }

  /**
   * `TilesChanged`: a changed tile's column may have changed `outdoor` (03 recomputes whole
   * columns); a frozen tile that is no longer the ice it froze into was dug ("the water is gone"),
   * so its water and its record go. Frozen water is not water to 22 (D-099), so only the redraw
   * is marked. Returns the tiles whose ice was dug, for the water beside them.
   */
  tilesChanged(tiles: readonly TileIndex[]): TileIndex[] {
    const map = this.map;
    const dug: TileIndex[] = [];
    const columns = new Set<number>();
    for (const t of tiles) {
      const was = this.original.get(t);
      if (this.sim.isFrozen(t) && (map.materialAt(t) !== this.host.ice || (was?.ice !== undefined && map.kindAt(t) !== was.ice))) {
        map.fluid[t] = 0;
        this.sim.eqCount[t] = 0;
        map.markChunkDirty(t, true, false);
        this.original.delete(t);
        dug.push(t);
      }
      columns.add(t % (map.w * map.h));
    }
    this.noteColumns(columns);
    return dug;
  }

  /**
   * {@link note} for every tile of some columns. A rain wets every tile under the sky at once, some thousand columns with
   * water in a few: then the list is gone through once, and only the tiles that hold water are looked up in it.
   */
  private noteColumns(columns: ReadonlySet<number>): void {
    const map = this.map;
    const level = map.w * map.h;
    if (columns.size <= FEW_COLUMNS) {
      for (const c of columns) for (let z = 0; z < map.d; z += 1) this.note(c + z * level);
      return;
    }
    let kept = 0;
    for (const t of this.outdoor) {
      if (columns.has(t % level) && !this.belongs(t)) continue;
      this.outdoor[kept] = t;
      kept += 1;
    }
    this.outdoor.length = kept;
    for (const c of columns) {
      for (let t = c; t < map.tileCount; t += level) if (((map.fluid[t] as number) & FLUID_LEVEL_MASK) > 0 && this.belongs(t)) sortedInsert(this.outdoor, t);
    }
  }

  /** The freeze and thaw pass of a `TemperatureTick` (`algorithms/fluids.md`). */
  run(ctx: FreezeContext): void {
    if (!this.pending) return;
    this.pending = false;
    this.fords.clear();
    for (const t of this.outdoor.slice()) {
      const temp = this.host.temperatureAt(t);
      if (temp === null) return;
      const frozen = this.sim.isFrozen(t);
      if (!frozen && temp < FREEZE_C && this.sim.level(t) > 0 && !this.host.isWarmSpring(t)) this.freeze(t, ctx);
      else if (frozen && temp > THAW_C) this.thaw(t, ctx);
    }
  }

  /** Water under the sky that is waded and would freeze. */
  private waded(t: TileIndex): boolean {
    return this.sim.level(t) < ICE_WALL_LEVEL && this.belongs(t) && !this.sim.isFrozen(t) && this.host.walkable(t, 'walker');
  }

  /**
   * Whether the waded water that `t` is part of is a way: with all of it shut, the ground beside it no longer joins round
   * it (22 § Connectivity labels, *A way round*). A pool, which leads nowhere, is none. Asked once for each water in a pass.
   */
  private fordAt(t: TileIndex): boolean {
    const known = this.fords.get(t);
    if (known !== undefined) return known;
    if (!this.waded(t)) return false;
    const body = new Set<TileIndex>([t]);
    for (const i of body) for (const n of this.map.neighbors26(i)) if (!body.has(n) && this.waded(n)) body.add(n);
    const ford = this.host.shutsWay([...body]);
    for (const i of body) this.fords.set(i, ford);
    return ford;
  }

  /**
   * `freeze(i)`: level ≥ `ICE_WALL_LEVEL` → an ice `wall`; else an ice `floor` if the tile below
   * is solid-bottomed, else a `wall`. A ford ({@link fordAt}) becomes a `floor` too, and its ramps and
   * stairs, whose way up even a floor would end, stay water. The level stays in the fluid byte with `frozen` set. Creatures
   * on the tile climb out (`wayOut`), else die "frozen in the ice".
   */
  freeze(t: TileIndex, ctx: FreezeContext): void {
    const map = this.map;
    const sim = this.sim;
    const below = map.below(t);
    const was = map.kindAt(t);
    let kind = sim.level(t) >= ICE_WALL_LEVEL ? TileKind.Wall : below >= 0 && isSolidBottomed(map.kindAt(below)) ? TileKind.Floor : TileKind.Wall;
    const climbs = was === TileKind.Ramp || was === TileKind.StairsUp || was === TileKind.StairsDown || was === TileKind.StairsUpDown;
    if ((climbs || kind === TileKind.Wall) && this.fordAt(t)) {
      if (climbs) return;
      kind = TileKind.Floor;
    }
    this.original.set(t, { kind: was, material: map.materialAt(t), ice: kind });
    sim.deactivate(t);
    map.fluid[t] = ((map.fluid[t] ?? 0) as number) | FLUID_FROZEN_BIT;
    sim.eqCount[t] = 0;
    map.markChunkDirty(t, true, true);
    ctx.terrain.setKind(t, kind, this.host.ice);
    this.displace(t, ctx);
    ctx.emit({ type: 'TileFrozen', tile: t });
  }

  /** `thaw(i)`: the kind and material it had before, the frozen bit cleared, the tile touched. */
  thaw(t: TileIndex, ctx: FreezeContext): void {
    const map = this.map;
    const was = this.original.get(t) ?? { kind: TileKind.Open, material: 0 };
    this.original.delete(t);
    ctx.terrain.setKind(t, was.kind, was.material);
    map.fluid[t] = ((map.fluid[t] ?? 0) as number) & ~FLUID_FROZEN_BIT;
    this.sim.eqCount[t] = 0;
    map.markChunkDirty(t, true, true);
    this.note(t);
    this.sim.touch(t);
    ctx.emit({ type: 'TileThawed', tile: t });
  }

  /**
   * Where a creature on a freezing tile climbs out: the nearest walkable tile within 2 with no water on
   * it, on the tile's own level or above; else such a tile below; else one with water, in the same order.
   * -1 for none. A brook that froze over a flooded shaft once put two waders down into it, shut in, and
   * they drowned at the thaw.
   */
  private wayOut(t: TileIndex, cls: MovementClass): TileIndex | -1 {
    const map = this.map;
    const { x, y, z } = map.unpack(t);
    for (const dry of [true, false]) for (const below of [false, true]) for (let r = 1; r <= 2; r += 1) {
      for (let dz = below ? -1 : 0; below ? dz >= -r : dz <= r; dz += below ? -1 : 1) {
        for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
          if (Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) !== r || !map.inBounds(x + dx, y + dy, z + dz)) continue;
          const j = map.index(x + dx, y + dy, z + dz);
          if ((this.sim.level(j) === 0 || this.sim.isFrozen(j)) === dry && this.host.walkable(j, cls)) return j;
        }
      }
    }
    return -1;
  }

  /** The creatures on a freezing tile: to their way out, else dead. */
  private displace(t: TileIndex, ctx: FreezeContext): void {
    const here = this.host.creaturesAt(t);
    if (here.length === 0) return;
    for (const id of here.slice()) {
      const target = this.wayOut(t, this.host.movementClassOf(id));
      const movement = this.host.movement();
      if (target >= 0 && movement !== null) movement.teleport(id, target);
      else ctx.kill(id, 'frozen');
    }
  }
}
