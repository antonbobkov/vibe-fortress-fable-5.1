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
import type { MaterialClass } from './rules/transitions';
import type { DesignationEntry } from './state';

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
  readonly smoothed: boolean;
  readonly engraved: boolean;
  readonly designation: { kind: Designation; priority: Priority } | null;
  readonly engraving: { quality: number; engraverId: EntityId; motif: number } | null;
  readonly forbidden: boolean;
  readonly restricted: boolean;
}

export interface TerrainReader {
  designationAt(i: TileIndex): { kind: Designation; priority: Priority } | null;
  /** A fresh array in tile order. */
  designations(): DesignationEntry[];
  engravingAt(i: TileIndex): { quality: number; engraverId: EntityId; motif: number } | null;
  surfaceZ(x: number, y: number): number;
  isSupported(i: TileIndex): boolean;
  /** `n` is 1, 2 or 3. */
  cavernBreached(n: number): boolean;
  /** A breached cavern a walker can enter: seen beside a dig past rock it is breached and not yet open (§ Discovery). */
  cavernOpen(n: number): boolean;
  /** A tile of rock has been mined in this fortress (`03` § State `rockDug`). */
  rockDug(): boolean;
  materialClassAt(i: TileIndex): MaterialClass;
  spec(): LocalMapSpec | null;
  isForbidden(i: TileIndex): boolean;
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
}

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
}

/** `queued`: its job is open or not made yet; `assigned`: a worker holds it; `blocked`: its job is blocked, or ice waits to refreeze. */
export type DesignationWork = 'queued' | 'assigned' | 'blocked';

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
  const engravingAt = (i: TileIndex): { quality: number; engraverId: EntityId; motif: number } | null => {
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
    cavernOpen: (n) => core.cavernOpen(n),
    rockDug: () => core.rockDug,
    materialClassAt,
    spec,
    isForbidden: (i) => core.isForbidden(i),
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
    vaultsFound: () => core.vaults.flatMap((v, index) => v.seenAt < 0 ? [] : [{ index, tile: v.seenAt, kind: v.read || v.opened ? v.kind : null, opened: v.opened }]),
    isWardstone: (i) => map.validIndex(i) && facts.isWardstone(map.materialAt(i)),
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
