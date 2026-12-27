/**
 * `readers.of('03')`: `02-systems/03-terrain-and-mining.md` § Interfaces › Reader, plus the tile
 * inspector data of § Registrations (inspector section `tile`) and § Player-facing behavior (the
 * look cursor: material, smoothed or engraved, the designation, "undiscovered").
 */

import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { EntityId, Priority, TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import { POWDER_KEG_ITEM, type IntendedDrop, type TerrainCore } from './api';
import type { BlastDirection } from '@core/system';
import { cavernStranded, hallLabel } from './cavern-way';
import { farShoreJoined, type FarShore } from './far-shore';
import { hasDeepsilver, hiddenDeepsilver } from './hearsay';
import { stepsTo } from './ore-signs';
import { vaultCarving, type VaultArtClass } from './generate/vault-artifacts';
import type { MaterialClass } from './rules/transitions';
import type { BarrowState, DesignationEntry, Engraving, MereState } from './state';
import { isBalcony, outlook, seesDown } from './view';

/** `03` § Discovery: "the material is shown as 'unknown rock'". */
export const UNKNOWN_ROCK = 'unknown rock';

/** A tree, sapling or shrub tile's material: its species' name ("wild nettle"), never the content id. */
function plantName(row: { readonly id: string; readonly name?: string } | undefined): string {
  return row === undefined ? '' : row.name ?? row.id.replace(/_/g, ' ');
}

export interface TileInspection {
  readonly tile: TileIndex;
  readonly discovered: boolean;
  readonly kind: TileKind;
  /** The material's name, or "unknown rock" for an undiscovered tile. */
  readonly material: string;
  readonly materialClass: MaterialClass | 'unknown';
  /** The names of the metals a discovered wall of ore gives; absent for any other tile. */
  readonly ore?: readonly string[];
  readonly smoothed: boolean;
  readonly engraved: boolean;
  readonly designation: { kind: Designation; priority: Priority } | null;
  readonly engraving: Engraving | null;
  readonly forbidden: boolean;
  readonly restricted: boolean;
}

export interface TerrainReader {
  designationAt(i: TileIndex): { kind: Designation; priority: Priority } | null;
  /** A fresh array in tile order. */
  designations(): DesignationEntry[];
  engravingAt(i: TileIndex): Engraving | null;
  surfaceZ(x: number, y: number): number;
  isSupported(i: TileIndex): boolean;
  /** `n` is 1, 2 or 3. */
  cavernBreached(n: number): boolean;
  /** A breached cavern whose ground can be walked to from the hall now: one only seen, or walled up again, is not (§ Discovery). */
  cavernOpen(n: number): boolean;
  /** The walker label (22) most of the dwarves stand on, the hall as a walk; 0 with none. */
  hallWalk(): number;
  /** Where cavern `n` lies open now, a tile, or -1 while it is shut. */
  cavernWay(n: number): TileIndex;
  /** Where the hall can walk out on a ledge up cavern `n`'s wall, the first such tile, or -1: what lives on the ledges can come by it. */
  cavernLedge(n: number): TileIndex;
  /** Cavern `n` has been open, now or once: what tells one shut again from one only ever seen. */
  cavernEntered(n: number): boolean;
  /** The dwarves cut off from the hall on the far side of a cavern's way, ascending. */
  cavernStranded(n: number): EntityId[];
  /** The way a dwarf has named to another piece of a cavern's ground (`03` § Discovery, the far shore), while the hall does not walk there; null with none. */
  farShore(n: number): FarShore | null;
  /** `03` § Discovery, ore signs: the tiles marked where a miner noticed a vein nobody has seen yet, in the order they were told. */
  oreSigns(): OreSignSeen[];
  /** A tile of rock has been mined in this fortress (`03` § State `rockDug`). */
  rockDug(): boolean;
  materialClassAt(i: TileIndex): MaterialClass;
  spec(): LocalMapSpec | null;
  isForbidden(i: TileIndex): boolean;
  /** A tile of the deepsilver vein nearest `near` that nobody has seen, once a dwarf has told of one (§ Discovery, the pale metal); -1 before, and once none is left unseen. */
  paleVein(near: TileIndex): TileIndex;
  /** The map has deepsilver in its rock, seen or not: what the third cavern's hint speaks of. */
  hasDeepsilver(): boolean;
  /** The standing trees of the second cavern's lanternwood grove, ascending (`03` § The lanternwood grove). */
  lanternGrove(): TileIndex[];
  /** The tile is a cavern's air at the edge of a floor, over a drop: open, and no way in (`03` § The view over a cavern). */
  isBalcony(i: TileIndex): boolean;
  /** The cavern's air seen past a tile on a room's border (its own, or behind a slit or a wall of glass), or -1 (`03` § The view over a cavern). */
  outlook(i: TileIndex): TileIndex;
  /** A standing tree of the grove is seen from a cavern's air (`03` § The view over a cavern). */
  groveInSight(from: TileIndex): boolean;
  /** The tile is one of a `starfall` map's crater tiles (`03` § State `craterTiles`). */
  isCrater(i: TileIndex): boolean;
  /** The boneyard whose ribs hold the tile, or -1 (`03` § State `boneyards`). */
  boneyardAt(i: TileIndex): number;
  /** A fortress dwarf has stood in the boneyard's ribs (`03` § State `boneyardsEntered`). */
  boneyardEntered(boneyard: number): boolean;
  /** The forbidden set, ascending (a copy). */
  forbiddenTiles(): TileIndex[];
  /** Items 03 owes the world until the item system exists (M2); a fresh copy. */
  intendedDrops(): IntendedDrop[];
  /** The look cursor's data for a tile. */
  inspect(i: TileIndex): TileInspection;
  /** Where a designated tile's work stands (23 § Animation's blink), or null with no designation. */
  designationWork(i: TileIndex): DesignationWork | null;
  /** `03` § Blasting: the kegs of a tile's `blast` designation (1 when it names none), 0 without one. */
  blastKegsAt(i: TileIndex): number;
  /**
   * `03` § Blasting: the charges packed and waiting for their blast (copies, in the order they were
   * packed): `kegs` its strength, `item` and `count` what was packed (powder kegs, casks of oil, a
   * burst rune), `rune` a rune's direction.
   */
  charges(): ChargeSeen[];
  /** `03` § Blasting: the key of the charge whose fuse zone holds the tile (its tile + 1), or 0. */
  fuseZoneAt(i: TileIndex): number;
  /**
   * `03` § Sealed vaults: the vaults found (their wardstone seen), in the order generation laid them:
   * where first seen, the kind once its carving is read (null before), and whether it is open.
   */
  vaultsFound(): VaultSeen[];
  /** `03` § Sealed vaults: the tile is wardstone (the look cursor's line). */
  isWardstone(i: TileIndex): boolean;
  /** `03` § Barrows: the map's barrows, in the order generation laid them (their goods left out: nobody has seen them). */
  barrows(): BarrowSeen[];
  /** `03` § Barrows: the barrow whose mound or chamber holds the tile, or -1. */
  barrowAt(i: TileIndex): number;
  /** `03` § Barrows: the barrow whose stone stands on the tile (its boulder still there), or -1: the map's picture and the look cursor. */
  barrowStoneAt(i: TileIndex): number;
  /** `03` § The black mere: its water and the bodies still in it (a copy), or null on a map without one. */
  mere(): MereState | null;
  /** `03` § The black mere: the tiles of its shore, ascending: dry, outdoor, walkable and beside its unfrozen water. */
  mereShore(): TileIndex[];
  /** `03` § The black mere: the tile of its shore its lines go to, the one nearest `from`; -1 on a map without one. */
  mereLanding(from: TileIndex): TileIndex;
}

/** A marked tile and what was noticed from it (`03` § Discovery, ore signs): the ore's material index, the steps to it, and whether its tiles were told. */
export interface OreSignSeen {
  readonly tile: TileIndex;
  readonly material: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
  readonly plain: boolean;
}

/** A barrow as the other systems and the map see it (`03` § Barrows). */
export type BarrowSeen = Readonly<Pick<BarrowState, 'centre' | 'stone' | 'opened' | 'keeperId' | 'laid' | 'quiet' | 'amends'>>;

/** A packed charge as the map and the look panel show it (`03` § Blasting). */
export interface ChargeSeen {
  readonly tile: TileIndex;
  readonly kegs: number;
  readonly byId: EntityId;
  readonly litAt: number;
  readonly item: string;
  readonly count: number;
  readonly rune?: BlastDirection;
}

/** A found vault as the Threats panel lists it (`03` § Sealed vaults). */
export interface VaultSeen {
  readonly index: number;
  readonly tile: TileIndex;
  readonly kind: string | null;
  readonly opened: boolean;
  /** It is open and nobody of the hall has stood in it: the things that lie in it. */
  readonly waits?: readonly EntityId[];
  /** What its carving names, once read and while it is shut: the artifact's kind of thing and how deeply it is cut. */
  readonly artClass?: VaultArtClass;
  readonly artCut?: number;
}

/** `queued`: its job is open or not made yet; `assigned`: a worker holds it; `blocked`: its job is blocked, or ice waits to refreeze. */
export type DesignationWork = 'queued' | 'assigned' | 'blocked';

/** A copy of the mere's state (its reader's, a save's, a loaded one's). */
export function copyMere(m: { readonly centre: TileIndex; readonly tiles: readonly TileIndex[]; readonly bodies: MereState['bodies'] | readonly MereState['bodies'][number][] }): MereState {
  return { centre: m.centre, tiles: m.tiles.slice(), bodies: m.bodies.map((b) => ({ tile: b.tile, find: { ...b.find } })) };
}

export function makeReader(
  core: TerrainCore,
  spec: () => LocalMapSpec | null,
  progressOf: (tile: TileIndex) => number,
  workOf: (tile: TileIndex) => DesignationWork | null = (tile) => (core.host.map.designationAt(tile) === Designation.None ? null : 'queued'),
): TerrainReader {
  const map = core.host.map;
  const facts = core.host.facts;
  const designationAt = (i: TileIndex): { kind: Designation; priority: Priority } | null => {
    const kind = map.designationAt(i);
    return kind === Designation.None ? null : { kind, priority: map.designationPriorityAt(i) as Priority };
  };
  const materialClassAt = (i: TileIndex): MaterialClass => {
    const kind = map.kindAt(i);
    if (kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub) return 'wood';
    if (map.hasFlag(i, TileFlag.Constructed)) return 'constructed';
    return facts.classOf(map.materialAt(i));
  };
  const engravingAt = (i: TileIndex): Engraving | null => {
    const e = core.engravings.get(i);
    return e === undefined ? null : { ...e };
  };
  return {
    designationAt,
    designations: () =>
      core.designated.map((tile) => ({
        tile,
        kind: map.designationAt(tile),
        priority: map.designationPriorityAt(tile) as Priority,
        progress: progressOf(tile),
      })),
    engravingAt,
    surfaceZ: (x, y) => map.columnSurfaceZ(x, y),
    isSupported: (i) => core.isSupported(i),
    cavernBreached: (n) => core.cavernBreached[n - 1] === true,
    cavernOpen: (n) => core.cavernOpen(n, core.wayShown),
    hallWalk: () => {
      const view = core.hallView();
      return view === null ? 0 : hallLabel(view);
    },
    cavernWay: (n) => core.cavernWayNow(n, core.wayShown),
    cavernLedge: (n) => core.cavernLedgeNow(n),
    cavernEntered: (n) => core.cavernBreached[n - 1] === true && !core.cavernWatch.some(([c]) => c === n),
    farShore: (n) => {
      const view = core.hallView();
      if (view === null) return null;
      const hall = hallLabel(view);
      const far = core.farShores.filter((f) => f.cavern === n).pop();
      return far === undefined || view.pathing.labelOf(far.shore, 'walker') === hall || farShoreJoined(map, view.pathing, far) ? null : far;
    },
    cavernStranded: (n) => {
      const view = core.hallView();
      return view === null || core.cavernBreached[n - 1] !== true ? [] : cavernStranded(view, n);
    },
    oreSigns: () => core.oreSigns.filter((s) => s.tile >= 0).map((s) => ({ tile: s.tile, material: map.materialAt(s.to), ...stepsTo(map, s.tile, s.to), plain: s.plain })),
    rockDug: () => core.rockDug,
    materialClassAt,
    spec,
    isForbidden: (i) => core.isForbidden(i),
    paleVein: (near) => {
      if (!core.paleWord) return -1;
      // The vein last answered with stands until it is seen; the rock is read over only then.
      const known = core.paleShown;
      if (known === undefined || (known >= 0 && core.veinsFound.includes(core.veinKey(known)))) core.paleShown = hiddenDeepsilver(core, near);
      return core.paleShown as TileIndex;
    },
    hasDeepsilver: () => hasDeepsilver(core),
    lanternGrove: () => core.standingGrove(),
    isBalcony: (i) => isBalcony(map, i),
    outlook: (i) => outlook(map, i, (t) => map.isGlassAt(t)),
    groveInSight: (from) => core.standingGrove().some((t) => seesDown(map, from, t)),
    isCrater: (i) => core.isCrater(i),
    boneyardAt: (i) => core.boneyardAt(i),
    boneyardEntered: (b) => core.boneyardsEntered[b] === true,
    forbiddenTiles: () => core.forbidden.slice(),
    intendedDrops: () => core.drops.slice(),
    designationWork: (i) => workOf(i),
    blastKegsAt: (i) => (map.designationAt(i) === Designation.Blast ? (core.blastKegs.get(i) ?? 1) : 0),
    charges: () => core.charges.map((c) => ({
      tile: c.tile, kegs: c.kegs, byId: c.byId, litAt: c.litAt, item: c.item ?? POWDER_KEG_ITEM, count: c.count ?? c.kegs,
      ...(c.rune === undefined ? {} : { rune: c.rune }),
    })),
    fuseZoneAt: (i) => core.closedZoneAt(i),
    vaultsFound: () => core.vaults.flatMap((v, index) => v.seenAt < 0 ? [] : [{ index, tile: v.seenAt, kind: v.read || v.opened ? v.kind : null, opened: v.opened, ...(v.unentered === undefined ? {} : { waits: v.unentered }), ...(v.read ? vaultCarving(v, facts.registry) : {}) }]),
    isWardstone: (i) => map.validIndex(i) && facts.isWardstone(map.materialAt(i)),
    barrows: () => core.barrows.map(({ centre, stone, opened, keeperId, laid, quiet, amends }) => ({
      centre, stone, opened, ...(keeperId === undefined ? {} : { keeperId }), ...(laid === undefined ? {} : { laid: [...laid] }),
      ...(quiet === undefined ? {} : { quiet }), ...(amends === undefined ? {} : { amends }),
    })),
    barrowAt: (i) => core.barrowAt(i),
    barrowStoneAt: (i) => (core.barrows.length === 0 || map.kindAt(i) !== TileKind.Boulder ? -1 : core.barrows.findIndex((b) => b.stone === i)),
    mere: () => (core.mere === null ? null : copyMere(core.mere)),
    mereShore: () => core.mereShore(),
    mereLanding: (from) => core.mereLanding(from),
    inspect: (i) => {
      const discovered = map.hasFlag(i, TileFlag.Discovered);
      const kind = map.kindAt(i);
      const plant = kind === TileKind.Tree || kind === TileKind.Sapling || kind === TileKind.Shrub;
      return {
        tile: i,
        discovered,
        kind,
        material: !discovered ? UNKNOWN_ROCK : plant ? plantName(facts.plant(map.materialAt(i))) : facts.materialName(map.materialAt(i)),
        materialClass: discovered ? materialClassAt(i) : 'unknown',
        ...(discovered && kind === TileKind.Wall && facts.oreOf(map.materialAt(i)).length > 0 ? { ore: facts.oreOf(map.materialAt(i)) } : {}),
        smoothed: map.hasFlag(i, TileFlag.Smoothed),
        engraved: map.hasFlag(i, TileFlag.Engraved),
        designation: designationAt(i),
        engraving: engravingAt(i),
        forbidden: core.isForbidden(i),
        restricted: map.hasFlag(i, TileFlag.Restricted),
      };
    },
  };
}
