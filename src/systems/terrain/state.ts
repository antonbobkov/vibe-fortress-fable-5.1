/**
 * 03 terrain's saved state: `04-implementation/schemas/system-state.md` `TerrainState`, and
 * `02-systems/03-terrain-and-mining.md` § State.
 *
 * Private to the system (`module-interfaces.md` § Interface stability).
 */

import type { Designation } from '@core/map3d';
import type { RngState } from '@core/rng';
import type { EntityId, Priority, Quality, TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import type { VaultContent, VaultKind } from './generate/vaults';
import type { BlastDirection } from '@core/system';
import type { BlastCharge } from './api';

export interface DesignationEntry {
  tile: TileIndex;
  kind: Designation;
  priority: Priority;
  /** The progress of the designation's job (`Fixed`), mirrored from 11 when saved. */
  progress: number;
}

export interface Engraving {
  quality: Quality;
  engraverId: EntityId;
  motif: number;
}

/** Deferred terrain notifications and relighting, flushed at the normal tick boundary. */
export interface PendingTerrain {
  changed: TileIndex[];
  discovered: TileIndex[];
  litDirty: number[];
}

/**
 * `03` § Sealed vaults, § State `vaults`: a vault generation laid (its kind, its shell inclusive and
 * what it holds), and how far the fortress has come with it.
 */
export interface VaultState {
  kind: VaultKind;
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  /** What it holds, laid when it opens; emptied then. */
  contents: VaultContent[];
  /** Its wardstone has been seen (`VaultFound`): the first tile seen, else -1. */
  seenAt: TileIndex;
  /** An engraver has read its carving (`VaultCarvingRead`): the kind is known. */
  read: boolean;
  /** The first chamber tile discovered while it was shut, ascending (it opens on 03's next tick), else -1. */
  openAt: TileIndex;
  /** Its chamber has been opened (`VaultOpened`). */
  opened: boolean;
  /** The chamber's tiles a blast cleared before it opened, ascending: what lay there that is not metal is lost. */
  blasted: TileIndex[];
  /** A king's tomb's sleeping guardian, a species id, woken when it opens (18); absent for the other kinds. */
  guardian?: string;
}

export interface TerrainStateV1 {
  stateVersion: 1;
  designations: DesignationEntry[];
  engravings: [TileIndex, Engraving][];
  forbiddenTiles: TileIndex[];
  cavernBreached: [boolean, boolean, boolean];
  /** Each breached cavern no walker can enter yet, `[cavern, fortress tile, cavern floor tile]` (`03` § Discovery). Absent in older saves and while empty. */
  cavernWatch?: [number, TileIndex, TileIndex][];
  layerStack: { material: number; thickness: number }[];
  rng: RngState;
  bigDigCounter: number;
  /** The veins already found, each keyed by its lowest tile (docs/02-systems/03-terrain-and-mining.md § Discovery). */
  veinsFound: TileIndex[];
  /** The first tile of class `bone` has been dug (`03` § State). Absent in older saves and while false. */
  fossilFound?: boolean;
  /** A tile of rock has been mined (`03` § State). Absent in older saves and while false. */
  rockDug?: boolean;
  /** A `starfall` map's crater tiles, ascending (`03` § State). Absent on any other map. */
  craterTiles?: TileIndex[];
  /** Each boneyard's skull tiles still to dig, ascending (`03` § State). Absent on a map without one. */
  giantSkulls?: TileIndex[][];
  /** Each boneyard's cage tiles, ascending (`03` § State). Absent on a map without one. */
  boneyards?: TileIndex[][];
  /** By boneyard, whether a fortress dwarf has stood in its ribs (`03` § State). Absent while none has. */
  boneyardsEntered?: boolean[];
  /** `03` § Ice harvesting: each cut tile of frozen water and the tick it was cut, ascending. Absent while none waits. */
  iceCut?: [TileIndex, number][];
  /** `03` § Blasting: the kegs of each `blast` designation, ascending. Absent while none is designated. */
  blastKegs?: [TileIndex, number][];
  /** `03` § Blasting: each `blast` designation charged with blasting oil or a burst rune (and its direction), ascending. Absent while none is. */
  blastCharges?: [TileIndex, BlastCharge][];
  /** `03` § Blasting: each charge being packed whose misfire roll is made, and the progress it goes off at (0: none). */
  misfires?: [TileIndex, number][];
  /** `03` § Blasting: the charges packed and waiting for their blast, in the order they were packed. Absent while none waits. */
  charges?: { tile: TileIndex; kegs: number; byId: EntityId; material: number; litAt: number; item?: string; count?: number; rune?: BlastDirection; hostile?: true }[];
  /** `03` § Sealed vaults: the map's vaults, in the order generation laid them. Absent on a map with none (and in older saves). */
  vaults?: VaultState[];
  /** The `LocalMapSpec` of the map, for the legend and regeneration in tests (`03` § State). */
  spec: LocalMapSpec | null;
  /** `EntitiesMoved` batches handled but not yet ticked (discovery runs next tick; D-082). */
  pendingMoves?: [EntityId, TileIndex, TileIndex][];
  /** The job producer has scanned the current designations (D-082). */
  producerCurrent?: boolean;
  /** Absent in older or clean saves; never flushed by serialization. */
  pendingTerrain?: PendingTerrain;
}

/** Keeps a sorted array of numbers sorted; the sets of `03` § State are sorted arrays. */
export function sortedInsert(list: number[], value: number): boolean {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as number) < value) lo = mid + 1;
    else hi = mid;
  }
  if (list[lo] === value) return false;
  list.splice(lo, 0, value);
  return true;
}

export function sortedRemove(list: number[], value: number): boolean {
  const at = sortedIndexOf(list, value);
  if (at < 0) return false;
  list.splice(at, 1);
  return true;
}

export function sortedIndexOf(list: readonly number[], value: number): number {
  let lo = 0;
  let hi = list.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((list[mid] as number) < value) lo = mid + 1;
    else hi = mid;
  }
  return list[lo] === value ? lo : -1;
}
