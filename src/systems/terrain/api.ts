/**
 * The terrain API of 03: `02-systems/03-terrain-and-mining.md` § Interfaces › Terrain API,
 * § Support and collapse, § Discovery, § Outdoor and lit, and `data-model.md` § Terrain API.
 *
 * Every tile change goes through {@link TerrainCore.write}, so support, discovery, the designation
 * precondition check and the outdoor/lit flags follow every change the same way, whoever asked
 * (`03` § Fluids and constructions interplay). `TilesChanged` and `TilesDiscovered` are batched and
 * flushed once per tick by the world, after every system has run.
 */

import { C, ItemFlag } from '@core/components';
import { CAVERN_1_Z_MAX, CAVERN_1_Z_MIN, CAVERN_2_Z_MAX, CAVERN_2_Z_MIN, CAVERN_3_Z_MAX, CAVERN_3_Z_MIN, FLUID_DEEP_LEVEL } from '@core/constants';
import { Designation, FluidType, Map3D, TileFlag, TileKind, isFluidKind, isSolidBottomed, letsFluidMove } from '@core/map3d';
import type { EntityStore } from '@core/entities';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import type { BlastDirection, ConstructionFloors, CoreServices, TerrainApi, TickContext } from '@core/system';
import type { EntityId, Priority, Tick, TileIndex } from '@core/types';
import { GROVE_CAVERN, groveTiles } from './grove';
import { goodsBack } from './barrows';
import { detonate, fuseZone, type BlastOutcome, type BlastSpec } from './blast';
import { BLAST_CAP_KEGS, CAVERN_HALL_TILES, CAVERN_HOLE_STEPS, GREAT_DIGGING_TILES, OIL_KEGS, VAULT_WATER_LEVEL } from './constants';
import { barrowIndexAt, inBarrowChamber } from './generate/barrows';
import type { VaultContent } from './generate/vaults';
import { computeLitLevel, GLASS, nextLight, SKY } from './generate/light';
import { cavernFloors, cavernGround, cavernLedgeWay, cavernWay, hallLabel, type HallView } from './cavern-way';
import type { TerrainFacts } from './facts';
import type { FarShore } from './far-shore';
import { closeOreSigns, type OreSign } from './ore-signs';
import { constructionItem, floorUnderConstruction, iceDesignationHolds, isStructuralKind, isSupportKind, precondition } from './rules/transitions';
import { sortedIndexOf, sortedInsert, sortedRemove, type BarrowState, type Engraving, type GreatDig, type MereState, type PendingTerrain, type VaultState } from './state';

/** The cavern bands of `constants.md`, index 1-3. */
export const CAVERN_BANDS: readonly (readonly [number, number])[] = [
  [0, -1],
  [CAVERN_1_Z_MIN, CAVERN_1_Z_MAX],
  [CAVERN_2_Z_MIN, CAVERN_2_Z_MAX],
  [CAVERN_3_Z_MIN, CAVERN_3_Z_MAX],
];

/** The cavern whose band holds z (1 shallowest … 3 deepest), or 0. */
export function cavernAt(z: number): number {
  for (let t = 1; t <= 3; t += 1) {
    const band = CAVERN_BANDS[t] as readonly [number, number];
    if (z >= band[0] && z <= band[1]) return t;
  }
  return 0;
}

/** How far under its band a cavern's ground is looked for: worldgen lays it one level under, a lake's bed two. */
export const CAVERN_GROUND_BELOW = 3;

/**
 * The cavern a tile belongs to, or 0: the one whose band holds it, or, for the ground under the band, the one whose air
 * stands over it with no rock between (T-1663).
 */
export function cavernOver(map: Pick<Map3D, 'w' | 'h' | 'd' | 'kindAt'>, tile: TileIndex): number {
  const level = map.w * map.h;
  let t = tile;
  for (let k = 0; k <= CAVERN_GROUND_BELOW; k += 1) {
    if (!(t >= 0 && t < level * map.d) || isRock(map.kindAt(t))) return 0;
    const cavern = cavernAt(Math.floor(t / level));
    if (cavern !== 0) return cavern;
    t += level;
  }
  return 0;
}

/** Kinds that are rock, not part of a cavern's open region. */
export function isRock(kind: TileKind): boolean {
  return kind === TileKind.Wall || kind === TileKind.Boulder || kind === TileKind.Fortification;
}

/** An item 03 owes the world; recorded until items exist (M2). */
export interface IntendedDrop {
  readonly type: string;
  readonly material: number | string;
  readonly count: number;
  readonly tile: TileIndex;
  readonly tick: number;
  readonly reason: string;
}

/** What the core needs from its surroundings. */
export interface TerrainHost {
  readonly map: Map3D;
  readonly entities: EntityStore;
  readonly facts: TerrainFacts;
  readonly services: CoreServices;
  tick(): number;
  emit(event: GameEvent): void;
  /** Entities standing on a tile (the spatial index). */
  entitiesAt(i: TileIndex): readonly EntityId[];
  /** `ctx.spawn.item` for a dropped item, by content ids (T-M1-11); `quality` absent is the spawn API's. */
  spawnItem?(type: string, material: number | string, count: number, tile: TileIndex, quality?: number): EntityId | void;
  /** The tile an item is on, its own, its container's or its carrier's (13's `tileOf`); -1 when nowhere. */
  itemTile?(id: EntityId): TileIndex;
  /** `03` § Blasting: the stream every blast rolls on (`03.blast`), asked for only when one goes off. */
  blastRng?(): RngStream;
}

/** `03` § Blasting: the items a charge is packed from: powder kegs, casks of blasting oil, a burst rune. */
export const POWDER_KEG_ITEM = 'powder_keg';
export const BLASTING_OIL = 'blasting_oil';
export const BURST_RUNE = 'burst_rune';

/** `03` § State `blastCharges`: a `blast` designation packed with blasting oil, or with a burst rune set in a direction. */
export type BlastCharge = { readonly charge: 'oil' } | { readonly charge: 'rune'; readonly dir: BlastDirection };

/**
 * `03` § Blasting, § State: a charge packed and waiting for its fuse. Its zone is closed from the
 * packing until the blast; `litAt` is the tick the fuse was lit, -1 while it waits for the zone to clear.
 */
export interface Charge {
  readonly tile: TileIndex;
  /** Its strength in kegs (a cask of blasting oil counts `OIL_KEGS`; a burst rune 0). */
  readonly kegs: number;
  /** What was packed, when it is not powder kegs: `blasting_oil` casks or a `burst_rune`, and how many. */
  readonly item?: string;
  readonly count?: number;
  /** A burst rune's direction: its blast is a line, not a cube. */
  readonly rune?: BlastDirection;
  /** The miner who packed it. */
  readonly byId: EntityId;
  /** The kegs' material, for the kegs given back when the charge is taken up. */
  readonly material: number;
  litAt: number;
  /**
   * A Gloam powder crew's (`18` § Siege breakers): laid with its fuse lit; it blasts with `cause`
   * `hostile`, and 18 watches it for water. Absent: the fortress's.
   */
  readonly hostile?: true;
}

/** What rock is dug to with the floor over it left whole; a ramp opens the tile above. */
const LEAVES_ROOF: ReadonlySet<TileKind> = new Set([TileKind.Floor, TileKind.StairsUp, TileKind.StairsDown, TileKind.StairsUpDown]);

/** The live state of 03: designations, engravings, the forbidden set, breaches and found veins. */
export class TerrainCore implements TerrainApi {
  readonly host: TerrainHost;
  /** Tiles with a designation, ascending: the iteration source (`03` § State). */
  readonly designated: number[] = [];
  readonly engravings = new Map<TileIndex, Engraving>();
  readonly forbidden: number[] = [];
  readonly cavernBreached: [boolean, boolean, boolean] = [false, false, false];
  /**
   * `03` § Discovery: each breached cavern never open yet, `[cavern, fortress tile, cavern floor tile]`: where it was
   * seen from and the floor under that place. The first way in is told (`CavernOpened`) and takes it off.
   */
  readonly cavernWatch: [number, TileIndex, TileIndex][] = [];
  /** `03` § Discovery: where each cavern that has been open lies open, its tile, or -1 while it is shut again. */
  readonly cavernWays = new Map<number, TileIndex>();
  /** The last answer of {@link cavernWayNow} for each cavern, `[tick, tile]`: derived, never saved. */
  private readonly wayAsked = new Map<number, readonly [number, TileIndex]>();
  /** The same for the readers: what a screen asks between two ticks is no answer for the tick that follows. */
  readonly wayShown = new Map<number, readonly [number, TileIndex]>();
  /** The last answer of {@link cavernLedgeNow} for each cavern, `[tick, tile]`: derived, never saved. */
  private readonly ledgeShown = new Map<number, readonly [number, TileIndex]>();
  /** What the hall and the walks look like now (`cavern-way.ts`); installed by the system, null without 22. */
  hallView: (() => HallView | null) = () => null;
  /** Whether a walker steps from one tile to the other now (22's `edges`); installed by the system. */
  walkerStep: ((from: TileIndex, to: TileIndex) => boolean) | null = null;
  /** Whether a walker can stand on a tile now (22); installed by the system, else by the tile's kind. */
  walkable: (i: TileIndex) => boolean = (i) => isSolidBottomed(this.map.kindAt(i));
  readonly veinsFound: number[] = [];
  /** `03` § State: the first tile of class `bone` has been dug (`FossilFound` is emitted once). */
  fossilFound = false;
  /** `03` § State `rockDug`: a tile of rock (class `stone`) has been mined. */
  rockDug = false;
  /** `03` § State: a `starfall` map's crater tiles, ascending (empty on any other map). */
  readonly craterTiles: number[] = [];
  /** `03` § State: each boneyard's skull tiles still to dig, ascending (a group dropped when its last is dug). */
  readonly giantSkulls: TileIndex[][] = [];
  /** `03` § State: each boneyard's cage, the walkable tiles between its ribs, ascending. */
  readonly boneyards: TileIndex[][] = [];
  /** `03` § State: by boneyard, whether a fortress dwarf has stood in its ribs (`RibsEntered`). */
  readonly boneyardsEntered: boolean[] = [];
  /** `03` § State `iceCut`: each tile of frozen water cut by `harvest_ice`, and the tick it was cut. */
  readonly iceCut = new Map<TileIndex, number>();
  /** Drops recorded for the M2 item system (and read by tests). */
  readonly drops: IntendedDrop[] = [];
  /** `03` § State `blastKegs`: the kegs (or casks) of each `blast` designation (1 when absent). */
  readonly blastKegs = new Map<TileIndex, number>();
  /** `03` § State `blastCharges`: a `blast` designation charged with blasting oil or a burst rune (powder kegs when absent). */
  readonly blastCharges = new Map<TileIndex, BlastCharge>();
  /** `03` § State `greatDigs`: the orders to dig of `GREAT_DIGGING_TILES` tiles or more, in the order they were given. */
  readonly greatDigs: GreatDig[] = [];
  /** `03` § State `misfires`: each charge being packed whose roll is made: the progress it goes off at, 0 for none. */
  readonly misfires = new Map<TileIndex, number>();
  /** `03` § State `charges`: the charges packed and waiting for their blast, in the order they were packed. */
  readonly charges: Charge[] = [];
  /** `03` § State `vaults`: the map's sealed vaults, in the order generation laid them. */
  readonly vaults: VaultState[] = [];
  /** `03` § State `barrows`: the map's barrows, in the order generation laid them. */
  readonly barrows: BarrowState[] = [];
  /** `03` § State `mere`: the black mere, or null on a map without one. */
  mere: MereState | null = null;
  /** `03` § The lanternwood grove, § State `grove`: the tiles its trees were made on, ascending; null before the second cavern is seen, empty where it has no trees enough. */
  grove: TileIndex[] | null = null;
  /** `03` § State `groveSeen`: when each dwarf was last moved by the grove. */
  readonly groveSeen = new Map<EntityId, Tick>();
  /** `03` § State `brinks`: the caverns a dwarf has given its word on, ascending. */
  readonly brinks: number[] = [];
  /** `03` § State `farShores`: the far shores a dwarf has named, when, and whether anybody has stood there (unknown in an older save until the next hour). */
  readonly farShores: (FarShore & { readonly tick: Tick; readonly reached?: boolean })[] = [];
  /** `03` § State `oreSigns`: the veins a miner has told of, in the order they were first. */
  readonly oreSigns: OreSign[] = [];
  /** `03` § State `paleWord`: a dwarf has said where the deepsilver lies, or there was none to tell of. */
  paleWord = false;
  /** The reader's last answer to `paleVein`, undefined before the first. Derived; not saved. */
  paleShown: TileIndex | undefined;
  /** The material index of the grove's wood; -1 with content that has none. Installed by the system. */
  lanternwood = -1;
  /** The fuse zones: tile → the key of the charge whose zone holds it (its tile + 1). */
  private readonly zones = new Map<TileIndex, number>();

  private changed: TileIndex[] = [];
  /** The tick's changed tiles that let a fluid move (`letsFluidMove`), for 04. */
  private opened: TileIndex[] = [];
  private discovered: TileIndex[] = [];
  private collapsed: TileIndex[] = [];
  private readonly litDirty: Uint8Array;
  private readonly supportQueue: number[] = [];
  private settling = false;
  /** Bumped on every designation change; 03's job producer reconciles when it moves. */
  designationsVersion = 0;
  /** 14's record of the item each construction was built from (D-050, T-M2-05). */
  private constructionSource: ((tile: TileIndex) => string | null) | null = null;
  private constructionFloors: ConstructionFloors | null = null;

  constructor(host: TerrainHost) {
    this.host = host;
    this.litDirty = new Uint8Array(host.map.d);
  }

  private get map(): Map3D {
    return this.host.map;
  }

  private check(i: TileIndex): void {
    if (!this.map.validIndex(i)) throw new RangeError(`tile index out of range: ${i}`);
  }

  // ---------- the terrain API ----------

  setKind(i: TileIndex, kind: TileKind, material: number): void {
    this.check(i);
    this.write(i, kind, material, 0, 0);
    this.settle();
  }

  /**
   * `18` § Siege breakers, the ram (T-822): a constructed wall or fortification broken. It becomes
   * a floor of the tile below's material where that is a wall (natural or built), else open, as
   * 03's `remove` leaves it; its item drops on it as rubble, creatures on an
   * open tile fall, and its neighbours' support is checked.
   */
  defaceEngraving(i: TileIndex): boolean {
    this.check(i);
    if (!this.map.hasFlag(i, TileFlag.Engraved) && !this.engravings.has(i)) return false;
    this.engravings.delete(i);
    if (this.map.hasFlag(i, TileFlag.Engraved)) this.setFlag(i, TileFlag.Engraved, false);
    return true;
  }

  breakConstruction(i: TileIndex): boolean {
    this.check(i);
    const map = this.map;
    const kind = map.kindAt(i);
    if (!map.hasFlag(i, TileFlag.Constructed) || (kind !== TileKind.Wall && kind !== TileKind.Fortification)) return false;
    const material = map.materialAt(i);
    const item = this.constructionItemAt(i, material);
    const under = this.floorUnder(i);
    const floor = under >= 0;
    this.write(i, floor ? TileKind.Floor : TileKind.Open, floor ? under : 0, 0,
      TileFlag.Constructed | TileFlag.Smoothed | TileFlag.Engraved);
    this.drop(item, material, 1, floor ? i : this.landingTile(i), 'broken');
    const movement = this.host.services.movement;
    if (!floor && movement !== null) {
      for (const id of this.host.entitiesAt(i).slice()) {
        if (this.host.entities.kind(id) !== 'creature') continue;
        movement.fall(id, { tick: this.host.tick(), emit: (e) => this.host.emit(e) });
      }
    }
    this.settle();
    return true;
  }

  /** Installed by 03's job producer, whose stream rolls a shrub's product. */
  plantClearer: ((i: TileIndex, ripe: boolean) => void) | null = null;

  clearPlant(i: TileIndex, ripe: boolean): void {
    this.check(i);
    this.plantClearer?.(i, ripe);
  }

  setFlag(i: TileIndex, flag: TileFlag, value: boolean): void {
    this.check(i);
    if (this.map.hasFlag(i, flag) === value) return;
    this.map.setFlag(i, flag, value);
    this.changed.push(i);
    // A glass tile passes light only once it is constructed (`03` § Outdoor and lit).
    if (flag === TileFlag.Constructed && this.map.glassMaterials[this.map.materialAt(i)] === 1) this.recomputeColumn(i);
    if (flag === TileFlag.Constructed) {
      this.queueSupport(i);
      this.settle();
    }
  }

  setDesignation(i: TileIndex, kind: Designation, priority: number): void {
    this.check(i);
    if (kind === Designation.None) {
      this.clearDesignation(i);
      return;
    }
    if (kind !== Designation.Dig) this.letGo(i);
    this.map.setDesignation(i, kind, priority);
    sortedInsert(this.designated, i);
    this.changed.push(i);
    this.designationsVersion += 1;
  }

  clearDesignation(i: TileIndex): void {
    this.check(i);
    if (this.map.designationAt(i) === Designation.None) return;
    if (this.map.designationAt(i) === Designation.Blast) {
      this.blastKegs.delete(i);
      this.blastCharges.delete(i);
      this.misfires.delete(i);
    }
    this.letGo(i);
    this.map.setDesignation(i, Designation.None, 0);
    sortedRemove(this.designated, i);
    this.changed.push(i);
    this.designationsVersion += 1;
  }

  /**
   * `03` § Digging as a job, *A great digging*: the tiles of one order to dig, `GREAT_DIGGING_TILES` or more of
   * them, are remembered together. A tile that a great digging still has stays with it when it is marked again.
   */
  orderDig(tiles: readonly TileIndex[]): void {
    const left = Array.from(new Set(tiles)).filter((i) => !this.greatDigs.some((g) => sortedIndexOf(g.left, i) >= 0)).sort((a, b) => a - b);
    if (left.length >= GREAT_DIGGING_TILES) this.greatDigs.push({ dug: 0, left });
  }

  /** *A great digging*: a tile of it was dug by its job. */
  dugOut(i: TileIndex): void {
    this.leaveDig(i, 1);
  }

  /** *A great digging*: a tile of it was cancelled, or can't be dug any more. */
  private letGo(i: TileIndex): void {
    this.leaveDig(i, 0);
  }

  private leaveDig(i: TileIndex, dug: 0 | 1): void {
    const at = this.greatDigs.findIndex((g) => sortedRemove(g.left, i));
    if (at < 0) return;
    const dig = this.greatDigs[at] as GreatDig;
    dig.dug += dug;
    // Too few are left for it to be a great digging any more: it is forgotten.
    if (dig.dug + dig.left.length < GREAT_DIGGING_TILES) this.greatDigs.splice(at, 1);
  }

  /** Change several tiles as one action (a transition), then settle support once. */
  writeMany(changes: readonly { tile: TileIndex; kind?: TileKind; material?: number; set?: number; clear?: number }[]): void {
    for (const c of changes) {
      this.check(c.tile);
      const kind = c.kind ?? this.map.kindAt(c.tile);
      const material = c.material ?? this.map.materialAt(c.tile);
      this.write(c.tile, kind, material, c.set ?? 0, c.clear ?? 0);
    }
    this.settle();
  }

  setConstructionFloors(floors: ConstructionFloors | null): void {
    this.constructionFloors = floors;
  }

  /** `03` § Tile transitions, `remove`: the floor the construction on `i` leaves: of the wall under it, else the one it was built on; -1 for none. */
  floorUnder(i: TileIndex): number {
    const wall = floorUnderConstruction(this.map, i);
    return wall >= 0 ? wall : this.constructionFloors?.at(i) ?? -1;
  }

  /** The natural wall at `i`, of `material`, was dug from under a construction: the floor it would have left is the construction's own now. */
  private dugFromUnder(i: TileIndex, material: number): void {
    const up = this.map.above(i);
    if (up >= 0 && this.map.hasFlag(up, TileFlag.Constructed)) this.constructionFloors?.keep(up, material);
  }

  setConstructionItemSource(source: ((tile: TileIndex) => string | null) | null): void {
    this.constructionSource = source;
  }

  /**
   * The item a construction returns: the one 14 recorded it was built from, else by material class
   * (D-050: "until 14 records what was used").
   */
  constructionItemAt(tile: TileIndex, material: number): string {
    return this.constructionSource?.(tile) ?? constructionItem(material, this.host.facts, (m) => this.host.facts.isMetal(m));
  }

  // ---------- the one write path ----------

  /**
   * Write one tile: kind, material and flags; recompute the column's `outdoor` flags; mark the
   * level for the `lit` pass; queue the support checks of the constructed neighbours; clear a
   * designation whose precondition no longer holds (`03` § Tile transitions, last paragraph).
   */
  private write(i: TileIndex, kind: TileKind, material: number, set: number, clear: number): void {
    const map = this.map;
    const kindChanged = map.kindAt(i) !== kind;
    if (kindChanged && letsFluidMove(map.kindAt(i), kind, map.fluidLevelAt(i) > 0)) this.opened.push(i);
    const oldMaterial = map.materialAt(i);
    // A tile that turns to or from glass changes the light below it (`03` § Outdoor and lit).
    const glassChanged = oldMaterial !== material && (map.glassMaterials[oldMaterial] === 1 || map.glassMaterials[material] === 1);
    if (kindChanged && LEAVES_ROOF.has(kind) && map.kindAt(i) === TileKind.Wall && !map.hasFlag(i, TileFlag.Constructed)) this.dugFromUnder(i, oldMaterial);
    map.setKind(i, kind, material);
    if (set !== 0 || clear !== 0) {
      const before = map.flagsAt(i);
      const after = (before | set) & ~clear & 0xffff;
      if (after !== before) {
        map.flags[i] = after;
        map.markChunkDirty(i, true, false);
      }
    }
    this.changed.push(i);
    if (kindChanged) {
      this.recomputeColumn(i);
      for (const n of map.neighbors6(i)) this.queueSupport(n);
      this.queueSupport(i);
    } else if (glassChanged) {
      this.recomputeColumn(i);
    }
    this.revalidateDesignation(i);
    const below = map.below(i);
    if (below >= 0) this.revalidateDesignation(below);
  }

  private revalidateDesignation(i: TileIndex): void {
    const d = this.map.designationAt(i);
    if (d === Designation.None || d === Designation.Harvest) return;
    if (d === Designation.HarvestIce) {
      // `03` § Ice harvesting: a thaw keeps the designation, and its job waits for the ice; the
      // version moves so 03's producer cancels the job at a thaw and makes it again at a freeze.
      if (!iceDesignationHolds(this.map, i, this.host.facts)) this.clearDesignation(i);
      else this.designationsVersion += 1;
      return;
    }
    if (!precondition(this.map, i, d, this.host.facts)) this.clearDesignation(i);
  }

  /**
   * `03` § Outdoor and lit: `outdoor` and `skylit` are "recomputed for the whole column when any tile
   * in the column changes kind", or changes to or from glass. One pass down from the sky, as at
   * generation (`computeOutdoorColumn`); a level whose flags moved is marked for the `lit` pass.
   */
  private recomputeColumn(i: TileIndex): void {
    const map = this.map;
    const x = map.xOf(i);
    const y = map.yOf(i);
    let light = SKY;
    for (let z = map.d - 1; z >= 0; z -= 1) {
      const t = map.index(x, y, z);
      const f = map.flags[t] as number;
      const set = light === SKY ? TileFlag.Outdoor : light === GLASS ? TileFlag.Skylit : 0;
      const next = (f & ~(TileFlag.Outdoor | TileFlag.Skylit)) | set;
      if (next !== f) {
        map.flags[t] = next;
        map.markChunkDirty(t, true, false);
        this.litDirty[z] = 1;
      }
      light = nextLight(map, t, light);
    }
    this.litDirty[map.zOf(i)] = 1;
  }

  // ---------- support and collapse ----------

  private queueSupport(i: TileIndex): void {
    if (i < 0) return;
    if (!this.map.hasFlag(i, TileFlag.Constructed)) return;
    sortedInsert(this.supportQueue, i);
  }

  /**
   * `03` § Support and collapse: "A `constructed` `wall`, `floor`, `ramp`, `stairs_*` or
   * `fortification` is supported if any of its six face-adjacent tiles is `wall`, `floor`, `ramp`,
   * `stairs_*`, `fortification` or `tree` (natural or constructed)." Natural tiles are always
   * supported.
   */
  isSupported(i: TileIndex): boolean {
    const map = this.map;
    if (!map.hasFlag(i, TileFlag.Constructed) || !isStructuralKind(map.kindAt(i))) return true;
    const ns = map.neighbors6(i);
    for (let k = 0; k < ns.length; k += 1) {
      if (isSupportKind(map.kindAt(ns[k] as TileIndex))) return true;
    }
    return false;
  }

  /**
   * Collapse unsupported constructions until stable, in `(z ascending, y, x)` order, which is
   * ascending tile index; emit one `ConstructionCollapsed` for the cascade.
   */
  private settle(): void {
    if (this.settling) return;
    this.settling = true;
    try {
      while (this.supportQueue.length > 0) {
        const i = this.supportQueue.shift() as number;
        if (this.isSupported(i)) continue;
        this.collapse(i);
      }
    } finally {
      this.settling = false;
    }
    if (this.collapsed.length > 0) {
      const tiles = this.collapsed.slice().sort((a, b) => a - b);
      this.collapsed = [];
      this.host.emit({ type: 'ConstructionCollapsed', tiles });
    }
  }

  /** The first place a falling thing comes to rest from `i` (the movement helper's `fall` rule). */
  landingTile(i: TileIndex): TileIndex {
    const map = this.map;
    let cur = i;
    for (;;) {
      const below = map.below(cur);
      if (below < 0) return cur;
      const kind = map.kindAt(below);
      if (isSolidBottomed(kind)) return below;
      if (kind !== TileKind.Open) return cur;
      cur = below;
    }
  }

  private collapse(i: TileIndex): void {
    const map = this.map;
    const material = map.materialAt(i);
    const item = this.constructionItemAt(i, material);
    // "it becomes `open` …, its material item is spawned at the first solid tile below, creatures
    // on it fall (22 movement helper) and items on it fall".
    this.write(i, TileKind.Open, 0, 0, TileFlag.Constructed | TileFlag.Smoothed | TileFlag.Engraved);
    this.collapsed.push(i);
    this.drop(item, material, 1, this.landingTile(i), 'collapse');
    const movement = this.host.services.movement;
    if (movement !== null) {
      const here = this.host.entitiesAt(i).slice();
      for (const id of here) {
        if (this.host.entities.kind(id) !== 'creature') continue;
        movement.fall(id, { tick: this.host.tick(), emit: (e) => this.host.emit(e) });
      }
    }
  }

  // ---------- items ----------

  /**
   * An item 03 owes the world. The spawn API creates it once items exist (M2, T-M1-11's stub
   * records it); until then 03 records it here.
   */
  drop(type: string, material: number | string, count: number, tile: TileIndex, reason: string, quality?: number): EntityId {
    this.drops.push({ type, material, count, tile, tick: this.host.tick(), reason });
    return this.host.spawnItem?.(type, material, count, tile, quality) ?? 0;
  }

  // ---------- discovery ----------

  /** Mark a tile and its 26 neighbours discovered (`03` § Discovery); `byId`, the creature that does, when one does. */
  discoverAround(i: TileIndex, byId: EntityId = 0): void {
    const map = this.map;
    this.discoverOne(i, byId);
    const ns = map.neighbors26(i);
    for (let k = 0; k < ns.length; k += 1) this.discoverOne(ns[k] as TileIndex, byId);
  }

  /** `03` § Discovery, an artifact's `dig_reveal`: each undug tile of a class within `radius` of `i` on its level is discovered, and nothing else. */
  discoverMinerals(i: TileIndex, radius: number, classes: readonly string[], byId: EntityId): void {
    const { map } = this;
    for (let dy = -radius; dy <= radius; dy += 1) for (let dx = -radius; dx <= radius; dx += 1) {
      const t = map.offset(i, dx, dy, 0);
      if (t >= 0 && isRock(map.kindAt(t)) && classes.includes(this.host.facts.classOf(map.materialAt(t)))) this.discoverOne(t, byId);
    }
  }

  /**
   * `03` § Digging as a job, Water let in: a tile under a roof, dug and still dry, that has deep running water over it
   * that nothing holds up, or at one of its four sides. Ice holds, and so does a floor over it.
   */
  letsDeepWaterIn(i: TileIndex): boolean {
    const map = this.map;
    if (isRock(map.kindAt(i)) || map.fluidLevelAt(i) > 0 || map.hasFlag(i, TileFlag.Outdoor)) return false;
    return (this.deepWaterAt(map.above(i)) && !isSolidBottomed(map.kindAt(map.above(i))))
      || ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([dx, dy]) => this.deepWaterAt(map.offset(i, dx, dy, 0)));
  }

  /** `03` § Digging as a job, Water overhead: a dry tile under a roof, dug below deep running water whose bed is whole. */
  underDeepWater(i: TileIndex): boolean {
    const map = this.map;
    if (isRock(map.kindAt(i)) || map.fluidLevelAt(i) > 0 || map.hasFlag(i, TileFlag.Outdoor)) return false;
    return this.deepWaterAt(map.above(i)) && isSolidBottomed(map.kindAt(map.above(i)));
  }

  private deepWaterAt(t: TileIndex): boolean {
    const map = this.map;
    return t >= 0 && map.fluidLevelAt(t) >= FLUID_DEEP_LEVEL && map.fluidTypeAt(t) === FluidType.Water && !map.fluidFrozenAt(t);
  }

  /** True when a tile and all its neighbours are already discovered. */
  allDiscoveredAround(i: TileIndex): boolean {
    const map = this.map;
    if (!map.hasFlag(i, TileFlag.Discovered)) return false;
    const ns = map.neighbors26(i);
    for (let k = 0; k < ns.length; k += 1) if (!map.hasFlag(ns[k] as TileIndex, TileFlag.Discovered)) return false;
    return true;
  }

  private discoverOne(i: TileIndex, byId: EntityId): void {
    if (this.map.hasFlag(i, TileFlag.Discovered)) return;
    this.map.setFlag(i, TileFlag.Discovered, true);
    this.discovered.push(i);
    // `03` § Tile transitions: a designation planned blind on a tile that turns out not to match
    // its precondition (a dig over a cave's open air) is cleared silently when the tile is seen.
    if (this.map.designationAt(i) !== Designation.None) this.revalidateDesignation(i);
    // `03` § Barrows: a chamber tile seen opens its barrow on 03's next tick (`openAt`, saved).
    if (this.barrows.length === 0) return;
    const b = this.barrows[barrowIndexAt(this.barrows, this.map, i)];
    if (b === undefined || b.opened || b.openAt >= 0 || !inBarrowChamber(this.map, b, i)) return;
    b.openAt = i;
    b.byId = byId;
  }

  /**
   * A tile changed by a designation opened onto a cavern: when any of its 26 neighbours is an
   * undiscovered, non-rock tile inside a cavern band whose cavern has not been breached, emit
   * `CavernBreached { cavern, tile }` and discover the band's connected open region plus one tile
   * of rock around it (`03` § Discovery, § Digging as a job). A hall not yet seen of a cavern breached
   * before is seen too ({@link seeHall}). Returns the cavern breached, or 0. Call
   * before {@link discoverAround}, which would otherwise hide the undiscovered neighbour. `cleared`
   * is the rock the same blast opened, which is no cavern's.
   */
  checkBreach(i: TileIndex, cleared: ReadonlySet<TileIndex> | null = null): number {
    const map = this.map;
    const ns = map.neighbors26(i);
    let breached = 0;
    for (let k = 0; k < ns.length; k += 1) {
      const n = ns[k] as TileIndex;
      const cavern = cavernAt(map.zOf(n));
      if (cavern === 0) continue;
      if (map.hasFlag(n, TileFlag.Discovered) || isRock(map.kindAt(n)) || cleared?.has(n) === true) continue;
      // `03` § Sealed vaults: opening a vault's chamber breaches no cavern.
      if (this.vaults.length > 0 && this.vaultAt(n) >= 0) continue;
      if (this.cavernBreached[cavern - 1] === true) {
        this.seeHall(i, n, cavern, breached !== cavern);
        continue;
      }
      this.cavernBreached[cavern - 1] = true;
      // Whether a walker can cross between the dug tile and the cavern's ground now: a stair that meets it only at a
      // corner past rock, or on a shelf up its wall, lets nothing in. One that cannot is watched until it can.
      const open = this.meetsGround(i, cavern);
      if (open) this.openAt(cavern, i);
      else this.cavernWatch.push([cavern, i, this.landingTile(n)]);
      this.host.emit({ type: 'CavernBreached', cavern, tile: n, open });
      this.discoverCavern(n, cavern);
      if (cavern === GROVE_CAVERN) this.lightGrove(n);
      if (breached === 0) breached = cavern;
    }
    return breached;
  }

  /**
   * `03` § Discovery: another hall of a cavern breached before is met at `n` by the dig at `i`: seen whole, and told if it
   * is large and `told`; no breach, so nothing wakes. It is told at its dry ground nearest the dig, else where it was met.
   */
  private seeHall(i: TileIndex, n: TileIndex, cavern: number, told: boolean): void {
    const map = this.map;
    // The dig itself and the gallery behind it are no part of the hall.
    const hall = new Set<number>([i]);
    if (this.discoverCavern(n, cavern, hall) < CAVERN_HALL_TILES || !told) return;
    const from = map.unpack(i);
    let tile = n;
    let near = Infinity;
    for (const air of hall) {
      // The ground may lie under the band itself.
      const t = air === i ? -1 : this.landingTile(air);
      if (t < 0 || t === i || !isSolidBottomed(map.kindAt(t)) || map.fluidLevelAt(t) > 0) continue;
      const p = map.unpack(t);
      const far = Math.abs(p.x - from.x) + Math.abs(p.y - from.y) + Math.abs(p.z - from.z);
      if (far < near || (far === near && t < tile)) { near = far; tile = t; }
    }
    this.host.emit({ type: 'CavernHallSeen', cavern, tile });
  }

  /** `03` § The lanternwood grove: trees of the second cavern, far from the breach `from` (-1: none), turned to lanternwood, once. */
  lightGrove(from: TileIndex): void {
    if (this.grove !== null || this.lanternwood < 0) return;
    this.grove = groveTiles(this.map, from, (i) => cavernOver(this.map, i));
    for (const t of this.grove) {
      this.map.material[t] = this.lanternwood;
      this.map.markChunkDirty(t, true, false);
      this.changed.push(t);
    }
    const first = this.grove[0];
    if (first !== undefined) this.host.emit({ type: 'GroveLit', tile: this.grove[this.grove.length >> 1] ?? first, trees: this.grove.length, late: from < 0 });
  }

  /** `03` § The lanternwood grove: its trees still standing, ascending. */
  standingGrove(): TileIndex[] {
    return this.grove === null ? [] : this.grove.filter((t) => this.shines(t));
  }

  /** `03` § The lanternwood grove: whether a lanternwood tree stands on the tile. */
  private shines(i: TileIndex): boolean {
    return this.grove !== null && this.map.kindAt(i) === TileKind.Tree && this.map.materialAt(i) === this.lanternwood;
  }

  /** `03` § The lanternwood grove: a tree of it is gone from `tile`; with none left standing the cavern is dark, and `how` says by what. */
  groveLost(tile: TileIndex, how: 'felled' | 'blast'): void {
    if (this.standingGrove().length > 0) return;
    this.host.emit({ type: 'GroveDark', tile, how, seen: Array.from(this.groveSeen.keys()).sort((a, b) => a - b) });
  }

  /** Whether a walker steps between a tile and one of its 26 neighbours that `is` holds for, either way. With no pathing, yes. */
  private stepsTo(i: TileIndex, is: (n: TileIndex) => boolean): boolean {
    const step = this.walkerStep;
    return step === null || this.map.neighbors26(i).some((n) => is(n) && (step(i, n) || step(n, i)));
  }

  /** Whether a dug tile meets a cavern's own ground (`cavern-way.ts`): what it steps to is of a walk that holds enough of it. */
  private meetsGround(i: TileIndex, cavern: number): boolean {
    const view = this.hallView();
    if (view === null) return true;
    const ground = cavernGround(this.map, view.pathing, cavern);
    return ground.size > 0 && this.stepsTo(i, (n) => ground.has(view.pathing.labelOf(n, 'walker')));
  }

  /** The cavern lies open at a tile: it is watched no more. */
  openAt(cavern: number, tile: TileIndex): void {
    const at = this.cavernWatch.findIndex(([c]) => c === cavern);
    if (at >= 0) this.cavernWatch.splice(at, 1);
    this.cavernWays.set(cavern, tile);
    this.wayAsked.set(cavern, [this.host.tick(), tile]);
  }

  /**
   * `03` § Discovery: a dug tile joins the hall to the ground of a breached cavern that was shut: it is open
   * there (`CavernOpened`, the dug tile), told the first time and each time it had been shut since. The labels are those
   * of the start of the tick. Call before {@link checkBreach} and {@link discoverAround}.
   */
  checkOpened(i: TileIndex): void {
    if (this.cavernBreached.every((b) => !b)) return;
    const near = new Set(this.map.neighbors26(i).map((n) => cavernOver(this.map, n)));
    for (const cavern of near) {
      if (cavern === 0 || this.cavernBreached[cavern - 1] !== true) continue;
      const view = this.hallView();
      if (view === null) continue;
      const hall = hallLabel(view);
      // One dug across a corner past rock joins nothing: the hall steps onto the tile too.
      if (hall === 0 || !this.stepsTo(i, (n) => view.pathing.labelOf(n, 'walker') === hall)) continue;
      if (!this.cavernOpen(cavern) && this.meetsGround(i, cavern)) {
        const first = this.cavernWatch.some(([c]) => c === cavern);
        this.openAt(cavern, i);
        this.host.emit({ type: 'CavernOpened', cavern, tile: i, first });
      } else if (this.holesInto(i, cavern, hall, view)) this.host.emit({ type: 'CavernOpened', cavern, tile: i, first: false, hole: true });
    }
  }

  /**
   * `03` § Discovery, one more hole (T-1821): the dug tile joins the hall to a floor under a cavern's air, its ground or a
   * ledge, where no way led there before within `CAVERN_HOLE_STEPS` steps. A way made wider, and a pick at work from
   * inside the cavern, make none.
   */
  private holesInto(i: TileIndex, cavern: number, hall: number, view: HallView): boolean {
    const { map } = this;
    const level = map.w * map.h;
    const under = (t: TileIndex): boolean => map.kindAt(t) === TileKind.Floor && t + level < map.tileCount && map.kindAt(t + level) === TileKind.Open && cavernOver(map, t) === cavern;
    if (!this.stepsTo(i, under)) return false;
    const floors = new Set(cavernFloors(map, cavern));
    if (!this.stepsTo(i, (n) => floors.has(n))) return false;
    const met = new Map<TileIndex, number>();
    this.stepsTo(i, (n) => { if (view.pathing.labelOf(n, 'walker') === hall && this.stepsTo(n, (t) => t === i)) met.set(n, 0); return false; });
    const steps = view.pathing.searchEdges('walker');
    for (const [t, far] of met) {
      if (floors.has(t)) return false;
      if (far < CAVERN_HOLE_STEPS) steps(t, (to) => { if (to !== i && !met.has(to)) met.set(to, far + 1); });
    }
    return met.size > 0;
  }

  /** Where a breached cavern lies open on a ledge up its wall, or -1 (§ Discovery), asked of the map once a tick: for the screens. */
  cavernLedgeNow(cavern: number): TileIndex {
    const view = this.hallView();
    if (this.cavernBreached[cavern - 1] !== true || view === null) return -1;
    const tick = this.host.tick();
    const asked = this.ledgeShown.get(cavern);
    if (asked !== undefined && asked[0] === tick) return asked[1];
    const way = cavernLedgeWay(view, cavern);
    this.ledgeShown.set(cavern, [tick, way]);
    return way;
  }

  /**
   * Where a breached cavern lies open to the hall now, or -1 while it is shut (§ Discovery): the tile it was opened at as
   * long as the hall still walks to it, else the first of its ground that the hall walks to. Asked of the map once a tick.
   */
  cavernWayNow(cavern: number, kept: Map<number, readonly [number, TileIndex]> = this.wayAsked): TileIndex {
    const view = this.hallView();
    if (this.cavernBreached[cavern - 1] !== true || view === null) return -1;
    const tick = this.host.tick();
    const asked = kept.get(cavern);
    if (asked !== undefined && asked[0] === tick) return asked[1];
    const known = this.cavernWays.get(cavern) ?? -1;
    // A tile dug this tick has no label until the next: it is where the cavern was opened.
    const label = known < 0 ? 0 : view.pathing.labelOf(known, 'walker');
    const stands = known >= 0 && (label === 0 ? view.pathing.passable(known, 'walker') : label === hallLabel(view));
    const way = stands ? known : cavernWay(view, cavern);
    kept.set(cavern, [tick, way]);
    return way;
  }

  /** Whether a breached cavern can be walked into from the hall now (§ Discovery); with no pathing to ask, once it was told open. */
  cavernOpen(cavern: number, kept: Map<number, readonly [number, TileIndex]> = this.wayAsked): boolean {
    if (this.cavernBreached[cavern - 1] !== true) return false;
    return this.hallView() === null ? !this.cavernWatch.some(([c]) => c === cavern) : this.cavernWayNow(cavern, kept) >= 0;
  }

  /**
   * "the entire connected open region of the cavern reachable from the breach tile within the cavern band (flood fill bounded to the band), plus one tile of rock around it";
   * and under it the air of the lakes and pools sunk in its floor, down to their beds (T-1763). Returns the band's tiles of it, which `seen` takes too.
   */
  discoverCavern(start: TileIndex, cavern: number, seen: Set<number> = new Set()): number {
    const map = this.map;
    const band = CAVERN_BANDS[cavern] as readonly [number, number];
    seen.add(start);
    const queue: number[] = [start];
    const region: number[] = [];
    while (queue.length > 0) {
      const t = queue.shift() as number;
      region.push(t);
      const ns = map.neighbors6(t);
      for (let k = 0; k < ns.length; k += 1) {
        const n = ns[k] as TileIndex;
        if (seen.has(n)) continue;
        const z = map.zOf(n);
        if (z < band[0] || z > band[1]) continue;
        if (isRock(map.kindAt(n))) continue;
        seen.add(n);
        queue.push(n);
      }
    }
    const found = region.length;
    for (let k = 0; k < found; k += 1) {
      const t = region[k] as TileIndex;
      if (map.zOf(t) !== band[0] || map.kindAt(t) !== TileKind.Open) continue;
      for (let d = map.below(t); d >= 0 && band[0] - map.zOf(d) < CAVERN_GROUND_BELOW && map.kindAt(d) === TileKind.Open && map.fluidLevelAt(d) === 0; d = map.below(d)) region.push(d);
    }
    region.sort((a, b) => a - b);
    for (const t of region) this.discoverAround(t);
    return found;
  }

  /** § Discovery, on the load of an older save: every hall seen in part of a cavern breached before is seen whole, with its lakes. */
  finishCaverns(): void {
    const { map } = this;
    const level = map.w * map.h;
    for (let cavern = 1; cavern <= 3; cavern += 1) {
      if (this.cavernBreached[cavern - 1] !== true) continue;
      const [low, high] = CAVERN_BANDS[cavern] as readonly [number, number];
      const halls = new Set<number>();
      const starts: TileIndex[] = [];
      for (let i = low * level; i < (high + 1) * level; i += 1) if (map.hasFlag(i, TileFlag.Discovered) && !isRock(map.kindAt(i))) starts.push(i);
      for (const i of starts) if (!halls.has(i)) this.discoverCavern(i, cavern, halls);
    }
  }

  // ---------- veins ----------

  /**
   * The key of the vein a mineral tile belongs to: the lowest tile index of the face-connected set
   * of tiles of the same material (bounded; D-051).
   */
  veinKey(i: TileIndex, limit = 4096): number {
    const map = this.map;
    const material = map.materialAt(i);
    const seen = new Set<number>([i]);
    const queue: number[] = [i];
    let low = i;
    while (queue.length > 0 && seen.size < limit) {
      const t = queue.shift() as number;
      if (t < low) low = t;
      const ns = map.neighbors6(t);
      for (let k = 0; k < ns.length; k += 1) {
        const n = ns[k] as TileIndex;
        if (seen.has(n) || map.materialAt(n) !== material) continue;
        const kind = map.kindAt(n);
        if (kind === TileKind.Open || kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub) continue;
        seen.add(n);
        queue.push(n);
      }
    }
    return low;
  }

  /** Record a vein as found; true the first time. */
  findVein(i: TileIndex): boolean {
    return sortedInsert(this.veinsFound, this.veinKey(i));
  }

  /** `03` § State: the tile is one of the `starfall` crater's. */
  isCrater(i: TileIndex): boolean {
    return sortedIndexOf(this.craterTiles, i) >= 0;
  }

  /** `03` § State: the boneyard whose ribs hold the tile, or -1. */
  boneyardAt(i: TileIndex): number {
    for (let b = 0; b < this.boneyards.length; b += 1) if (sortedIndexOf(this.boneyards[b] as TileIndex[], i) >= 0) return b;
    return -1;
  }

  /**
   * `03` § Tile transitions: a dug skull tile. When the last of its group is no longer a wall, the
   * group is done: it returns true once and leaves the list, so the `giant_skull` drops once.
   */
  skullDone(i: TileIndex): boolean {
    for (let k = 0; k < this.giantSkulls.length; k += 1) {
      const group = this.giantSkulls[k] as TileIndex[];
      if (sortedIndexOf(group, i) < 0) continue;
      if (group.some((t) => this.host.map.kindAt(t) === TileKind.Wall)) return false;
      this.giantSkulls.splice(k, 1);
      return true;
    }
    return false;
  }

  // ---------- barrows ----------

  /** `03` § Barrows: the barrow whose mound or chamber holds the tile, or -1. */
  barrowAt(i: TileIndex): number {
    return this.barrows.length === 0 || !this.map.validIndex(i) ? -1 : barrowIndexAt(this.barrows, this.map, i);
  }

  /**
   * `03` § Barrows: the barrow is open. Its goods are laid on their tiles (on the first floor below
   * one that has none), each marked with the barrow it came from (`Item.graveOf`) and forbidden, so that
   * nobody robs it unasked. Emits `BarrowOpened`.
   */
  openBarrow(index: number): void {
    const b = this.barrows[index];
    if (b === undefined || b.opened || b.openAt < 0) return;
    b.opened = true;
    for (const g of b.goods) {
      const at = isSolidBottomed(this.map.kindAt(g.tile)) ? g.tile : this.landingTile(g.tile);
      const id = this.drop(g.type, g.material, 1, at, 'barrow', g.quality);
      const item = id === 0 ? undefined : this.host.entities.get(id, C.Item);
      if (item === undefined) continue;
      this.host.entities.add(id, C.Item, { ...item, graveOf: index });
      this.host.services.items?.setFlag(id, ItemFlag.Forbidden, true);
      (b.laid ??= []).push(id);
    }
    b.goods = [];
    this.host.emit({ type: 'BarrowOpened', barrow: index, tile: b.openAt, centre: b.centre, byId: b.byId });
  }

  /** `03` § Barrows: 18 has set a keeper in the barrow. */
  setBarrowKeeper(index: number, id: EntityId): void {
    const b = this.barrows[index];
    if (b !== undefined) b.keeperId = id;
  }

  /** `03` § Discovery: one tile is discovered; its neighbours are not. */
  discover(i: TileIndex): void {
    this.discoverOne(i, 0);
  }

  /**
   * `03` § Barrows, Put it back and Robbed again: at sunrise every open barrow with all its goods in its
   * chamber falls quiet, and they are forbidden again (`BarrowQuieted`, `amends` the first time); at
   * sunset a quiet one that lacks a good is robbed again (`BarrowDisturbed`, `amends` when that takes
   * the amends back).
   */
  settleBarrows(sunrise: boolean): void {
    const { entities } = this.host;
    this.barrows.forEach((b, barrow) => {
      if (!b.opened || (b.quiet === true) === sunrise) return;
      const back = goodsBack(this.map, b, { entities, tileOf: (id) => this.host.itemTile?.(id) ?? -1 });
      if (back !== sunrise) return;
      if (sunrise) {
        b.quiet = true;
        const amends = b.amends === undefined;
        if (amends) b.amends = 'given';
        for (const id of b.laid ?? []) this.host.services.items?.setFlag(id, ItemFlag.Forbidden, true);
        this.host.emit({ type: 'BarrowQuieted', barrow, tile: b.centre, amends });
      } else {
        delete b.quiet;
        const amends = b.amends === 'given';
        if (amends) b.amends = 'spent';
        this.host.emit({ type: 'BarrowDisturbed', barrow, tile: b.centre, amends });
      }
    });
  }

  // ---------- the black mere ----------

  /**
   * `03` § The black mere: its shore, ascending: the dry outdoor walkable tiles beside (four ways)
   * unfrozen water of the mere's surface (`frozenToo`: ice as well), on the water's level or the bank a
   * level above it.
   */
  mereShore(frozenToo = false): TileIndex[] {
    if (this.mere === null) return [];
    const { map } = this;
    const out = new Set<TileIndex>();
    for (const t of this.mere.tiles) {
      if (map.fluidLevelAt(t) === 0 || (!frozenToo && map.fluidFrozenAt(t))) continue;
      const x = map.xOf(t);
      const y = map.yOf(t);
      const z = map.zOf(t);
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
        for (let up = 0; up <= 1; up += 1) {
          if (!map.inBounds(x + dx, y + dy, z + up)) continue;
          const i = map.index(x + dx, y + dy, z + up);
          if (this.walkable(i) && map.hasFlag(i, TileFlag.Outdoor) && map.fluidLevelAt(i) === 0) out.add(i);
        }
      }
    }
    return [...out].sort((a, b) => a - b);
  }

  /**
   * `03` § The black mere: the tile its lines name and go to, where a guard would stand: the shore tile
   * nearest `from`, or the mere's middle when `from` is no tile (the lowest index of equals), of the
   * frozen water's shore when all of it is ice; the middle when it has no shore. -1 without a mere.
   */
  mereLanding(from: TileIndex): TileIndex {
    if (this.mere === null) return -1;
    const { map } = this;
    const near = map.validIndex(from) ? from : this.mere.centre;
    const far = (i: TileIndex): number => Math.max(Math.abs(map.xOf(i) - map.xOf(near)), Math.abs(map.yOf(i) - map.yOf(near)));
    const open = this.mereShore();
    const shore = open.length > 0 ? open : this.mereShore(true);
    return shore.length === 0 ? this.mere.centre : shore.reduce((best, i) => (far(i) < far(best) ? i : best));
  }

  // ---------- sealed vaults ----------

  /** `03` § Sealed vaults: the vault whose shell or chamber holds the tile, or -1. */
  vaultAt(i: TileIndex): number {
    if (this.vaults.length === 0) return -1;
    const map = this.map;
    const x = map.xOf(i);
    const y = map.yOf(i);
    const z = map.zOf(i);
    for (let v = 0; v < this.vaults.length; v += 1) {
      const r = this.vaults[v] as VaultState;
      if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1 && z >= r.z0 && z <= r.z1) return v;
    }
    return -1;
  }

  /** Whether the tile lies in a vault's chamber (inside its shell). */
  inChamber(v: VaultState, i: TileIndex): boolean {
    const map = this.map;
    const x = map.xOf(i);
    const y = map.yOf(i);
    const z = map.zOf(i);
    return x > v.x0 && x < v.x1 && y > v.y0 && y < v.y1 && z > v.z0 && z < v.z1;
  }

  /** `03` § Sealed vaults: a blast's cleared tiles inside a shut vault's chamber are noted, so what lay there is lost when it opens. */
  noteBlast(tiles: readonly TileIndex[]): void {
    for (const v of this.vaults) {
      if (v.opened) continue;
      for (const t of tiles) if (this.inChamber(v, t)) sortedInsert(v.blasted, t);
    }
  }

  /**
   * `03` § Sealed vaults: the vault is open. A drowned vault's chamber fills with water at
   * `VAULT_WATER_LEVEL`, which 04 lets out through whatever opened it. What it holds is laid on its
   * tiles (on the first floor below one a blast opened), except what is not metal on a tile a blast
   * cleared while it was shut: the cube destroyed it; a relic takes its name. Emits `VaultOpened`,
   * with the chamber's middle floor tile (`centre`), a king's tomb's guardian (`species`) and its
   * relic (`relic`, `relicType`, `relicMaterial`), and the name of its artifact (`artifact`). The chamber
   * and its shell are seen whole. Nothing in it is the hall's yet: it is all `foreign` until somebody
   * stands in the chamber ({@link enterVault}) or takes it up.
   */
  openVault(index: number, tile: TileIndex): void {
    const v = this.vaults[index];
    if (v === undefined || v.opened) return;
    v.opened = true;
    const laid: EntityId[] = [];
    v.unentered = laid;
    const map = this.map;
    const materials = this.host.facts;
    if (v.kind === 'drowned') this.floodChamber(v);
    this.seeVault(v);
    let relic: VaultContent | null = null;
    let artifact: { id: EntityId; name: string } | null = null;
    for (const c of v.contents) {
      const m = materials.materialIds.indexOf(c.material);
      if (sortedIndexOf(v.blasted, c.tile) >= 0 && !(m > 0 && materials.isMetal(m))) continue;
      const at = isSolidBottomed(map.kindAt(c.tile)) ? c.tile : this.landingTile(c.tile);
      if (c.name !== undefined && relic === null && v.kind === 'tomb') relic = c;
      if (c.art !== undefined && c.name !== undefined) {
        const id = this.host.services.items?.layArtifact?.({ type: c.type, material: c.material, name: c.name, ...c.art }, c.quality, at,
          { road: 'vault', flags: ItemFlag.Foreign, ...(c.stone === undefined ? {} : { stone: c.stone }) }) ?? 0;
        if (id !== 0) {
          artifact = { id, name: c.name };
          laid.push(id);
        }
        continue;
      }
      // A stack at a time, so that each is marked and told of (13 splits what is over one stack).
      const stack = Math.max(1, materials.registry.table<{ id: string; stack?: number }>('items').byId(c.type)?.stack ?? 1);
      let id: EntityId = 0;
      for (let n = c.count; n > 0; n -= stack) {
        id = this.drop(c.type, c.material, Math.min(stack, n), at, 'vault', c.quality);
        if (id === 0) continue;
        this.host.services.items?.setFlag(id, ItemFlag.Foreign, true);
        laid.push(id);
      }
      if (c.name === undefined) continue;
      const item = id === 0 ? undefined : this.host.entities.get(id, C.Item);
      if (item !== undefined) this.host.services.items?.setName?.(id, c.name);
    }
    v.contents = [];
    v.blasted = [];
    const centre = map.index((v.x0 + v.x1) >> 1, (v.y0 + v.y1) >> 1, v.z0 + 1);
    this.host.emit({
      type: 'VaultOpened', vault: index, kind: v.kind, tile, centre,
      ...(v.guardian === undefined ? {} : { species: v.guardian }),
      ...(relic === null || relic.name === undefined ? {} : { relic: relic.name, relicType: relic.type, relicMaterial: relic.material }),
      ...(artifact === null ? {} : { artifact: artifact.name }),
    });
  }

  /** `03` § Sealed vaults: the chamber of an open vault is seen whole, with the wardstone round it. */
  seeVault(v: VaultState): void {
    for (let z = v.z0; z <= v.z1; z += 1) for (let y = v.y0; y <= v.y1; y += 1) for (let x = v.x0; x <= v.x1; x += 1) this.discoverOne(this.map.index(x, y, z), 0);
  }

  /** `03` § Sealed vaults: a step on the tile is a step into the open vault: in its chamber, or onto what fell out of it through a floor blown away. */
  stepsIntoVault(v: VaultState, i: TileIndex): boolean {
    return this.inChamber(v, i) || v.unentered?.some((id) => {
      const p = this.host.entities.get(id, C.Position);
      return p !== undefined && this.map.index(p.x, p.y, p.z) === i;
    }) === true;
  }

  /**
   * `03` § Sealed vaults: a dwarf of the hall stands in an open vault for the first time. What lay in
   * it is the hall's from then on, but for the artifact, arms, tools and armor, which a squad's look at kit
   * would hand out from afar: each of those is the hall's when it is taken up (13).
   */
  enterVault(index: number, dwarfId: EntityId, tile: TileIndex): void {
    const v = this.vaults[index];
    if (v?.unentered === undefined) return;
    const laid = v.unentered;
    delete v.unentered;
    const { entities, services, facts } = this.host;
    const ours: EntityId[] = [];
    const left: EntityId[] = [];
    for (const id of laid) {
      const item = entities.alive(id) ? entities.get(id, C.Item) : undefined;
      if (item === undefined || (item.flags & ItemFlag.Foreign) === 0) continue;
      const category = facts.registry.table<{ id: string; category: string }>('items').byIndex(item.type)?.category ?? '';
      if (item.art !== undefined || /^(weapon|armor|tool)\//.test(category)) left.push(id);
      else {
        services.items?.setFlag(id, ItemFlag.Foreign, false);
        ours.push(id);
      }
    }
    this.host.emit({ type: 'VaultEntered', vault: index, kind: v.kind, dwarfId, tile, ours, left });
  }

  /** `03` § Sealed vaults, the drowned vault: every open tile of the chamber holds water at `VAULT_WATER_LEVEL`; 04 is told by `TilesChanged`. */
  private floodChamber(v: VaultState): void {
    const map = this.map;
    const water = Map3D.packFluid(VAULT_WATER_LEVEL, FluidType.Water);
    for (let z = v.z0 + 1; z < v.z1; z += 1) {
      for (let y = v.y0 + 1; y < v.y1; y += 1) {
        for (let x = v.x0 + 1; x < v.x1; x += 1) {
          const i = map.index(x, y, z);
          if (map.kindAt(i) === TileKind.Wall) continue;
          map.fluid[i] = water;
          this.openedWay([i]);
        }
      }
    }
  }

  // ---------- blasting ----------

  /** `03` § Blasting: set off a blast (the entry point a hostile charge calls too). */
  blast(spec: BlastSpec, ctx: TickContext): BlastOutcome {
    const rng = this.host.blastRng?.();
    if (rng === undefined) throw new Error('03 terrain: no blast stream');
    const grove = this.standingGrove();
    const outcome = detonate(this, spec, ctx, rng);
    // `03` § The lanternwood grove: the powder took the last of it.
    const lost = grove.find((t) => !this.shines(t));
    if (lost !== undefined) this.groveLost(lost, 'blast');
    return outcome;
  }

  /** The key of the charge whose fuse zone holds the tile, or 0 (22's `closedZoneAt`). */
  closedZoneAt(i: TileIndex): number {
    return this.zones.size === 0 ? 0 : (this.zones.get(i) ?? 0);
  }

  /** Whether any fuse zone is closed. */
  closedZonesActive(): boolean {
    return this.zones.size > 0;
  }

  /** The charge laid on a tile, if any. */
  chargeAt(tile: TileIndex): Charge | undefined {
    return this.charges.find((c) => c.tile === tile);
  }

  /**
   * `03` § Blasting: what a `blast` designation packs: the item, how many of it, its strength in kegs
   * (a cask `OIL_KEGS`, a rune 0) and a rune's direction.
   */
  chargeSpec(tile: TileIndex): { item: string; count: number; strength: number; rune?: BlastDirection } {
    const count = this.blastKegs.get(tile) ?? 1;
    const charge = this.blastCharges.get(tile);
    if (charge?.charge === 'rune') return { item: BURST_RUNE, count: 1, strength: 0, rune: charge.dir };
    if (charge?.charge === 'oil') return { item: BLASTING_OIL, count, strength: Math.min(BLAST_CAP_KEGS, count * OIL_KEGS) };
    return { item: POWDER_KEG_ITEM, count, strength: count };
  }

  /** `03` § Blasting: lay a packed charge; its zone closes to the fortress. */
  layCharge(charge: Charge): void {
    this.charges.push(charge);
    this.closeZone(charge);
  }

  /** Take a charge away (its blast went off, or the player took it up); its zone opens. */
  removeCharge(tile: TileIndex): Charge | undefined {
    const k = this.charges.findIndex((c) => c.tile === tile);
    if (k < 0) return undefined;
    const [charge] = this.charges.splice(k, 1);
    this.rebuildZones();
    return charge;
  }

  /** A walkable tile beside a face (its 8 neighbours on its level, in order), or the face's landing tile. */
  besideTile(tile: TileIndex): TileIndex {
    for (const n of this.map.neighbors8(tile)) if (isSolidBottomed(this.map.kindAt(n)) && this.map.kindAt(n) !== TileKind.Wall) return n;
    return this.landingTile(tile);
  }

  /** The tiles of a charge's fuse zone, ascending. */
  zoneOf(charge: Charge): TileIndex[] {
    return fuseZone(this.map, charge.tile, charge.kegs, charge.rune);
  }

  private closeZone(charge: Charge): void {
    const key = charge.tile + 1;
    for (const t of this.zoneOf(charge)) {
      if (!this.zones.has(t)) this.zones.set(t, key);
      // 22: the paths through the zone are dropped from the path cache, as for a forbidden tile.
      this.map.markChunkDirty(t, true, true);
    }
  }

  /** Every zone from the charges, in their order (an older charge keeps a tile two zones share). */
  rebuildZones(): void {
    for (const t of Array.from(this.zones.keys()).sort((x, y) => x - y)) this.map.markChunkDirty(t, true, true);
    this.zones.clear();
    for (const c of this.charges) this.closeZone(c);
  }

  // ---------- traffic ----------

  isForbidden(i: TileIndex): boolean {
    return sortedIndexOf(this.forbidden, i) >= 0;
  }

  setForbidden(i: TileIndex, on: boolean): boolean {
    const changed = on ? sortedInsert(this.forbidden, i) : sortedRemove(this.forbidden, i);
    if (changed) this.map.markChunkDirty(i, true, true);
    return changed;
  }

  /** Add a tile to this tick's `TilesChanged` batch without changing it (a traffic mark). */
  markChanged(i: TileIndex): void {
    this.changed.push(i);
  }

  openedWay(tiles: readonly TileIndex[]): void {
    this.changed.push(...tiles);
    this.opened.push(...tiles);
  }

  /** Snapshot work owed to the normal terrain flush without running it. */
  savePending(): PendingTerrain | undefined {
    const changed = Array.from(new Set(this.changed)).sort((a, b) => a - b);
    const discovered = Array.from(new Set(this.discovered)).sort((a, b) => a - b);
    const litDirty: number[] = [];
    for (let z = 0; z < this.litDirty.length; z += 1) if (this.litDirty[z]) litDirty.push(z);
    const opened = Array.from(new Set(this.opened)).sort((a, b) => a - b);
    return changed.length || discovered.length || litDirty.length ? { changed, ...(changed.length > 0 ? { opened } : {}), discovered, litDirty } : undefined;
  }

  /** Older saves have no pending batch; loading does not emit or relight. */
  loadPending(state: PendingTerrain | undefined): void {
    this.changed = state?.changed.slice() ?? [];
    // An older save does not say which of them opened: any but the solid ones and those only marked.
    this.opened = state?.opened?.slice() ?? this.changed.filter((i) => isFluidKind(this.map.kindAt(i)) && this.map.designationAt(i) === Designation.None);
    this.discovered = state?.discovered.slice() ?? [];
    this.litDirty.fill(0);
    for (const z of state?.litDirty ?? []) this.litDirty[z] = 1;
  }

  // ---------- the tick's batch ----------

  /** Recompute `lit` on every level a change touched (`03` § Outdoor and lit). */
  private relight(): void {
    const map = this.map;
    const n = map.w * map.h;
    for (let z = 0; z < map.d; z += 1) {
      if (this.litDirty[z] === 0) continue;
      this.litDirty[z] = 0;
      const before = map.flags.slice(z * n, (z + 1) * n);
      computeLitLevel(map, z);
      for (let c = 0; c < n; c += 1) {
        if ((((before[c] as number) ^ (map.flags[z * n + c] as number)) & TileFlag.Lit) !== 0) {
          map.markChunkDirty(z * n + c, true, false);
        }
      }
    }
  }

  /** `TilesChanged { tiles }` and `TilesDiscovered { tiles }`, once per tick, sorted and unique. */
  flush(emit: (event: GameEvent) => void): void {
    this.relight();
    if (this.changed.length > 0) {
      const tiles = Array.from(new Set(this.changed)).sort((a, b) => a - b);
      const opened = Array.from(new Set(this.opened)).sort((a, b) => a - b);
      this.changed = [];
      this.opened = [];
      emit({ type: 'TilesChanged', tiles, ...(opened.length > 0 ? { opened } : {}) });
    }
    if (this.discovered.length > 0) {
      const tiles = Array.from(new Set(this.discovered)).sort((a, b) => a - b);
      this.discovered = [];
      emit({ type: 'TilesDiscovered', tiles });
      closeOreSigns(this, tiles);
      // `03` § Discovery: deepsilver seen is deepsilver found. The first discovered tile of a vein not
      // yet found emits `VeinFound` with no finder; mining that vein later emits nothing more.
      const facts = this.host.facts;
      for (const t of tiles) {
        const material = this.map.materialAt(t);
        // `03` § Sealed vaults: wardstone seen is a vault found, once per vault.
        // A chamber tile discovered opens its vault on 03's next tick (`openAt`, saved).
        const v = this.vaults.length === 0 ? -1 : this.vaultAt(t);
        const vault = this.vaults[v];
        if (vault !== undefined) {
          if (!vault.opened && vault.openAt < 0 && this.inChamber(vault, t)) vault.openAt = t;
          if (vault.seenAt < 0 && facts.isWardstone(material) && isRock(this.map.kindAt(t))) {
            vault.seenAt = t;
            emit({ type: 'VaultFound', vault: v, tile: t });
          }
          continue;
        }
        if (!facts.isDeepsilver(material) || !isRock(this.map.kindAt(t))) continue;
        if (this.findVein(t)) emit({ type: 'VeinFound', material: facts.materialId(material), tile: t, finderId: 0 });
      }
    }
  }

  /** The designation's priority as a `Priority`. */
  priorityAt(i: TileIndex): Priority {
    return this.map.designationPriorityAt(i) as Priority;
  }

  /** True for a fortress creature with a body (discovery follows only the fortress's own; a lingerer shows nothing). */
  isFortressCreature(id: EntityId): boolean {
    if (!this.host.entities.alive(id)) return false;
    const creature = this.host.entities.get(id, C.Creature);
    return creature?.faction === 'fortress' && creature.bodiless !== true;
  }
}
