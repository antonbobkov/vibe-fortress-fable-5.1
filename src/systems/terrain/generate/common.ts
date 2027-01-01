/**
 * Shared state of local map generation (`02-systems/03-terrain-and-mining.md` § Local map
 * generation; `algorithms/local-map-generation.md`).
 */

import type { ArtifactDesign, ArtifactRoad } from '@core/artifacts';
import { hash } from '@core/noise';
import type { Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import { RngStream } from '@core/rng';
import type { TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import type { BarrowRecord } from './barrows';
import type { MereRecord, MereWork } from './mere';
import type { VaultRecord } from './vaults';

/** One layer of the rolled rock stack. */
export interface StackLayer {
  readonly material: string;
  readonly thickness: number;
}

/** Column flags of the working set. */
export const COL_RIVER = 1;
export const COL_LAKE = 2;
export const COL_SOURCE = 4;
export const COL_SINK = 8;
/** The sea of a coast (stage 2c): lake columns fed from the map's edge. */
export const COL_SEA = 16;

/**
 * Something generation owes the world once entities exist (`algorithms/local-map-generation.md`
 * step 8: "recorded as a spawn list applied by 02 arrival").
 */
export interface SpawnEntry {
  readonly kind: 'item' | 'creature';
  /** Item type id or species id. */
  readonly type: string;
  readonly material?: string;
  readonly quality?: number;
  /** The stack's count (a ruin's items, 02 § Ruins); absent is 1. */
  readonly count?: number;
  /** Material id of the stone set in a channel (`Item.stone`); absent is none. */
  readonly stone?: string;
  readonly tile: TileIndex;
  readonly asleep?: boolean;
  /** A name of its own (`Item.name`): the revenant's skull bears his; absent is none. */
  readonly name?: string;
  /** An artifact an older hall left (02 § Ruins), and that hall's name; absent is none. */
  readonly relic?: { readonly design: ArtifactDesign; readonly road: ArtifactRoad; readonly from: string };
  /** Nobody's until a dwarf takes it up (`ItemFlag.Foreign`), as what lies in a sealed vault is; absent: the hall's. */
  readonly foreign?: boolean;
  /** The trait that asked for it. */
  readonly source: string;
}

/** Veins and clusters of one mineral: the expected count (`Fixed`) and how many were placed. */
export interface VeinRecord {
  readonly mineral: string;
  readonly expected: number;
  placed: number;
}

/** Everything the stages share. The map is written in place; per-column arrays are `y × w + x`. */
export interface LocalGen {
  readonly spec: LocalMapSpec;
  readonly map: Map3D;
  readonly registry: Registry;
  /** `S = hash64(spec.seed)`. */
  readonly s: string;
  readonly w: number;
  readonly h: number;
  readonly d: number;
  /** Surface z per column, after carving (the bed in wet columns). */
  readonly heights: Int16Array;
  /** Wet columns: the water fills `heights … waterTop − 1`; 0 where dry. */
  readonly waterTop: Int16Array;
  /** `COL_*` bits. */
  readonly colFlags: Uint8Array;
  /** The rolled rock stack, top first (saved in `TerrainState.layerStack`). */
  stack: StackLayer[];
  /** Filled by the water pass, ascending. */
  readonly waterSources: TileIndex[];
  readonly sinks: TileIndex[];
  /** Cavern floor tiles per tier (index 1-3), ascending. */
  readonly cavernFloors: TileIndex[][];
  /** Open fraction of each cavern band's interior right after thresholding, `Fixed` (index 1-3). */
  readonly cavernOpen: number[];
  /** Columns that grow no vegetation (volcano obsidian). */
  readonly bare: Uint8Array;
  /** Columns of bare rock with no soil (outcrops and crags, stage 1). */
  readonly rocky: Uint8Array;
  /** Columns of scree around a crag, where boulders lie thick (stage 9). */
  readonly scree: Uint8Array;
  /** A wetland's marsh pools (stage 2b), lake columns one level deep. */
  readonly marsh: Uint8Array;
  /** The shore of a coast (stage 2c): dry columns of sand within `SEA_BEACH` of the sea. */
  readonly beach: Uint8Array;
  readonly veins: VeinRecord[];
  readonly spawns: SpawnEntry[];
  readonly warmSprings: TileIndex[];
  /** `starfall`: the crater's walkable tiles (its floor, ramps and wild wyrmtongue), ascending. */
  readonly craterTiles: TileIndex[];
  /** Stage 9b: each skeleton's skull tiles, ascending (a group of up to four). */
  readonly giantSkulls: TileIndex[][];
  /** Stage 9b: each skeleton's cage, the walkable tiles between its ribs, ascending. */
  readonly boneyards: TileIndex[][];
  /** After stage 6: the bat roosts' drop tiles in caverns one and two, ascending. */
  readonly roosts: TileIndex[];
  /** Stage 10a: the sealed vaults, in the order they were laid. */
  readonly vaults: VaultRecord[];
  /** `barrow_downs`: the barrows, in the order they were laid. */
  readonly barrows: BarrowRecord[];
  /** `black_mere`: the mere's disc and its stream from stage 2d to the end of stage 10; null on any other map. */
  mereWork: MereWork | null;
  /** `black_mere`: the mere for 03's state; null until its bodies are drawn, and on any other map. */
  mere: MereRecord | null;
  /** Centre column of the volcano pipe, or -1. */
  volcano: number;
}

/** `stream(S, 'terrain.<stage>')`: each stage's own stream. */
export function stageStream(s: string, name: string): RngStream {
  return new RngStream(hash(s, name));
}

export function clamp(lo: number, hi: number, v: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function materialIndex(g: LocalGen, id: string): number {
  return g.registry.table('materials').index(id);
}

export function hasTrait(g: LocalGen, trait: string): boolean {
  return g.spec.traits.includes(trait);
}
