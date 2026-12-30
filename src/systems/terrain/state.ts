/**
 * 03 terrain's saved state: `04-implementation/schemas/system-state.md` `TerrainState`, and
 * `02-systems/03-terrain-and-mining.md` § State.
 *
 * Private to the system (`module-interfaces.md` § Interface stability).
 */

import type { Designation } from '@core/map3d';
import type { RngState } from '@core/rng';
import type { EntityId, Priority, Quality, Tick, TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import type { BarrowGood } from './generate/barrows';
import type { MereBody } from './generate/mere';
import type { VaultContent, VaultKind } from './generate/vaults';
import type { BlastDirection } from '@core/system';
import type { BlastCharge } from './api';
import type { Scene } from './rules/carving';

export interface DesignationEntry {
  tile: TileIndex;
  kind: Designation;
  priority: Priority;
  /** The progress of the designation's job (`Fixed`), mirrored from 11 when saved. */
  progress: number;
}

/** `03` § Digging as a job, *A great digging*: an order to dig, how many of its tiles have been dug and those still marked, ascending. */
export interface GreatDig {
  dug: number;
  left: TileIndex[];
}

export interface Engraving {
  quality: Quality;
  engraverId: EntityId;
  /** Which wording of its scene's kind tells it, from 1; 0 with no scene. */
  motif: number;
  /** What it shows (§ Engravings); absent: carved before engravings showed anything. */
  scene?: Scene;
  /** Its carver's name, kept for when the carver is gone; absent with no scene. */
  by?: string;
}

/** Deferred terrain notifications and relighting, flushed at the normal tick boundary. */
export interface PendingTerrain {
  changed: TileIndex[];
  /** Those of `changed` that let a fluid move (04). Absent in older saves with a batch: all but the solid tiles and the marked ones. */
  opened?: TileIndex[];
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
  /** It is open and nobody of the hall has stood in it (`VaultEntered`): the things that were laid in it; absent: shut, or somebody has. */
  unentered?: EntityId[];
  /** The chamber's tiles a blast cleared before it opened, ascending: what lay there that is not metal is lost. */
  blasted: TileIndex[];
  /** A king's tomb's sleeping guardian, a species id, woken when it opens (18); absent for the other kinds. */
  guardian?: string;
}

/** `03` § Barrows, § State `barrows`: a Hillfolk grave generation laid, and whether the fortress has opened it. */
export interface BarrowState {
  /** The chamber's middle floor tile, where its keeper lies. */
  centre: TileIndex;
  /** The tile the barrow stone was set on, the middle of the mound's top. */
  stone: TileIndex;
  /** What lies in it, laid when it opens; emptied then. */
  goods: BarrowGood[];
  /** The first chamber tile discovered while it was shut (it opens on 03's next tick), else -1. */
  openAt: TileIndex;
  /** Who discovered it, or 0. */
  byId: EntityId;
  /** Its chamber has been opened (`BarrowOpened`). */
  opened: boolean;
  /** The creature that keeps it; absent: no keeper has been set in it. */
  keeperId?: EntityId;
  /** The items its goods were laid as when it opened; absent: shut, or found robbed. */
  laid?: EntityId[];
  /** Its goods are all back and its keeper lies down (§ Barrows, Put it back); absent: no. */
  quiet?: boolean;
  /** Whether the Hillfolk have made their amends for it, `given` until it is robbed again, then `spent` for good; absent: never. */
  amends?: 'given' | 'spent';
}

/** `03` § The black mere, § State `mere`: the mere's water and the dead still in it. */
export interface MereState {
  /** The surface water tile of its middle column. */
  centre: TileIndex;
  /** The surface water tile of each of its columns as generation left them, ascending. */
  tiles: TileIndex[];
  /** The bog bodies it has yet to give up, each with the bank tile it comes up on and its find. */
  bodies: MereBody[];
}

/** A far shore as it is saved (`farShores`). */
export type FarShoreSaved = [number, TileIndex, TileIndex, number, number, Tick, (0 | 1)?];

export interface TerrainStateV1 {
  stateVersion: 1;
  designations: DesignationEntry[];
  engravings: [TileIndex, Engraving][];
  forbiddenTiles: TileIndex[];
  cavernBreached: [boolean, boolean, boolean];
  /** Where each cavern that has been open lies open, `[cavern, tile]`, the tile -1 while it is shut again (`03` § Discovery). Absent in older saves and while empty. */
  cavernWays?: [number, TileIndex][];
  /** Each breached cavern never open yet, `[cavern, fortress tile, cavern floor tile]` (`03` § Discovery). Absent in older saves and while empty. */
  cavernWatch?: [number, TileIndex, TileIndex][];
  /** § Discovery: the halls of the breached caverns were seen whole, their lakes too (T-1763). Omitted while none is breached; absent beside one: a load sees to it. */
  cavernsWhole?: true;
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
  /** § Digging as a job, *A great digging*: each great order to dig not done yet, how many of its tiles were dug and those still marked, ascending. Absent while none. */
  greatDigs?: [number, TileIndex[]][];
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
  /** `03` § Barrows: the map's barrows, in the order generation laid them. Absent on a map with none (and in older saves). */
  barrows?: BarrowState[];
  /** `03` § The black mere. Absent on a map without one (and in older saves). */
  mere?: MereState;
  /** `03` § The lanternwood grove: the tiles its trees were made on, ascending. Absent before the second cavern is seen (and in older saves). */
  grove?: TileIndex[];
  /** `03` § The lanternwood grove: when each dwarf was last moved by it, ascending by id. Absent while none has been. */
  groveSeen?: [EntityId, Tick][];
  /** `03` § Discovery: the caverns a dwarf has given its word on, ascending. Absent while none. */
  brinks?: number[];
  /** `03` § Discovery: the word on the pale metal has been given, with the third cavern's or after it (or there was none to give). Absent in older saves and while it has not. */
  paleWord?: boolean;
  /** `03` § Discovery: the far shores a dwarf has named, in the order they were: `[cavern, first tile of the way, ground beyond, floors to lay, rock to dig, when, whether a dwarf has stood there (absent in older saves)]`. Absent while none. */
  farShores?: FarShoreSaved[];
  /** `03` § Discovery, ore signs: the veins a miner has told of: `[marked tile or -1 once seen, the vein's lowest tile, its tile nearest the mark, 1 when told with its tiles, when]`. Absent while none. */
  oreSigns?: [TileIndex, TileIndex, TileIndex, 0 | 1, Tick][];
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
