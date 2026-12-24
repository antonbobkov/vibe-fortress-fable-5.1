/**
 * Local map generation: `02-systems/03-terrain-and-mining.md` § Local map generation;
 * `algorithms/local-map-generation.md`.
 *
 * `generateLocal(spec, map, registry, progress)` fills a `Map3D` from a `LocalMapSpec` and nothing
 * else, "so a region always generates the same local map". Each stage has its own stream
 * (`terrain.<stage>`) derived from `S = hash64(spec.seed)`.
 */

import { hash64 } from '@core/noise';
import { Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import type { LocalGen, SpawnEntry, StackLayer, VeinRecord } from './common';
import { stageHeight } from './height';
import { fillWater, stageRivers } from './rivers';
import { fillMarshPools, stageMarshBanks, stageMarshPools } from './marsh';
import { stageColumns } from './layers';
import { stageSea } from './sea';
import { stageCaverns, stageRoosts } from './caverns';
import { stageMinerals, stageNearMagmaMinerals } from './minerals';
import { stageVolcano } from './volcano';
import { stageConversions, stageRarePatches, stageVegetation } from './vegetation';
import { stageBoulders, stageRamps, stageSnow } from './surface';
import { stageBattlefieldChannel, stageRevenant, stageTraits } from './traits';
import { stageLight } from './light';
import { stageStarfall } from './starfall';
import { stageBoneyards } from './boneyards';
import { stageRuins } from './ruins';
import { stageVaults, type VaultRecord } from './vaults';
import { stageVaultArtifacts } from './vault-artifacts';
import { robbedBarrows, stageBarrows, type BarrowRecord } from './barrows';
import { bareMereBank, layMereBodies, layPeat, stageMere, type MereRecord } from './mere';
import type { RuinBuilding, RuinRecord, RuinWreck } from '@systems/worldgen';

export type { SpawnEntry, StackLayer, VeinRecord } from './common';
export type { VaultContent, VaultKind, VaultRecord } from './vaults';
export type { BarrowGood, BarrowRecord } from './barrows';
export type { MereBody, MereFind, MereRecord } from './mere';

/** The stages in order (`03` § Local map generation 1-11; 12, connectivity, is the pathing core's). */
export const LOCAL_STAGES = [
  'height',
  'rivers',
  'layers',
  'sea',
  'caverns',
  'minerals',
  'volcano',
  'vegetation',
  'traits',
  'light',
] as const;

export type LocalStage = (typeof LOCAL_STAGES)[number];

export type LocalProgress = (stage: LocalStage) => void;

export interface LocalOptions {
  readonly progress?: LocalProgress;
  /** Stop after this stage (tests of the earlier stages). */
  readonly until?: LocalStage;
  /** Stage 10b: the site's ruins, in the order the fortresses ended (02 § Ruins); absent: none. */
  readonly ruins?: readonly RuinRecord[];
}

/** What generation leaves besides the map: the saved layer stack and the fluid lists for 04. */
export interface LocalMapResult {
  readonly spec: LocalMapSpec;
  readonly layerStack: readonly StackLayer[];
  /** Surface z per column (`y × w + x`), the bed in river and lake columns. */
  readonly surface: Int16Array;
  /** Column flags (`COL_RIVER`, `COL_LAKE`, `COL_SOURCE`, `COL_SINK`, `COL_SEA`). */
  readonly columns: Uint8Array;
  readonly waterSources: readonly TileIndex[];
  readonly sinks: readonly TileIndex[];
  /** Open fraction of each cavern band's interior (`Fixed`, index 1-3). */
  readonly cavernOpen: readonly number[];
  readonly cavernFloors: readonly (readonly TileIndex[])[];
  readonly veins: readonly VeinRecord[];
  /** Items and creatures owed to the world (arrival applies them once entities exist). */
  readonly spawns: readonly SpawnEntry[];
  /** `gemsprings` warm spring tiles, for 05. */
  readonly warmSprings: readonly TileIndex[];
  /** `starfall` crater tiles, ascending, for 03's state (`craterTiles`); empty on any other map. */
  readonly craterTiles: readonly TileIndex[];
  /** Stage 9b: each boneyard's skull tiles, ascending, for 03's state (`giantSkulls`); empty on any other map. */
  readonly giantSkulls: readonly (readonly TileIndex[])[];
  /** Stage 9b: each boneyard's cage tiles, ascending, for 03's state (`boneyards`); empty on any other map. */
  readonly boneyards: readonly (readonly TileIndex[])[];
  /** After stage 6, on its own stream: the bat roosts' drop tiles, ascending, for 08's state (`roosts`). */
  readonly roosts: readonly TileIndex[];
  /** Stage 10a: the sealed vaults (03 § Sealed vaults), for 03's state (`vaults`); empty when the wealth row lays none. */
  readonly vaults: readonly VaultRecord[];
  /** Stage 10a: a `barrow_downs` map's barrows (03 § Barrows), for 03's state; empty on any other map. */
  readonly barrows: readonly BarrowRecord[];
  /** Stages 2d and 10: a `black_mere` map's mere (03 § The black mere), for 03's state; null on any other map. */
  readonly mere: MereRecord | null;
  /** Centre column of the volcano pipe, or -1. */
  readonly volcano: number;
  /** Stage 10b: the last ruin's furniture that still has its tiles, for 14 at arrival (02 § Ruins, T-690); absent: none. */
  readonly ruinFurniture?: readonly RuinBuilding[];
  /** Stage 10b: the last ruin's wrecks, for 14 at arrival (02 § Ruins, T-692); absent: none. */
  readonly ruinWrecks?: readonly RuinWreck[];
}

export function newLocalGen(spec: LocalMapSpec, map: Map3D, registry: Registry): LocalGen {
  return {
    spec,
    map,
    registry,
    s: hash64(spec.seed),
    w: map.w,
    h: map.h,
    d: map.d,
    heights: new Int16Array(map.w * map.h),
    waterTop: new Int16Array(map.w * map.h),
    colFlags: new Uint8Array(map.w * map.h),
    stack: [],
    waterSources: [],
    sinks: [],
    cavernFloors: [[], [], [], []],
    cavernOpen: [0, 0, 0, 0],
    bare: new Uint8Array(map.w * map.h),
    rocky: new Uint8Array(map.w * map.h),
    scree: new Uint8Array(map.w * map.h),
    marsh: new Uint8Array(map.w * map.h),
    beach: new Uint8Array(map.w * map.h),
    veins: [],
    spawns: [],
    warmSprings: [],
    craterTiles: [],
    giantSkulls: [],
    boneyards: [],
    roosts: [],
    vaults: [],
    barrows: [],
    mereWork: null,
    mere: null,
    volcano: -1,
  };
}

/** Mark every chunk for its first render and pathing pass (the grids were written directly). */
function dirtyAll(map: Map3D): void {
  for (let c = 0; c < map.chunkCount; c += 1) {
    const rec = map.chunk(c);
    if (rec === undefined) continue;
    rec.dirtyRender = true;
    rec.dirtyPath = true;
  }
}

/** The furniture and wrecks stage 10b leaves for 14 at arrival. */
interface RuinsLeft {
  readonly standing: RuinBuilding[];
  readonly wrecks: RuinWreck[];
}

/** Stage 10b: an ended fortress's ruins, drawing nothing, so a site without any is unchanged. */
export function layRuins(g: LocalGen, ruins: readonly RuinRecord[] | undefined, left: RuinsLeft): void {
  if (ruins !== undefined && ruins.length > 0) stageRuins(g.map, ruins, g.registry, g.spawns, left.standing, left.wrecks);
}

/**
 * The stages in order, a piece at a time: it hands back a stage's name when the stage is done, and
 * null part way through a long one, so a caller with frames to draw may spread a map over them.
 */
export function* localStages(g: LocalGen, options: Pick<LocalOptions, 'ruins'>, left: RuinsLeft): Generator<LocalStage | null, void> {
  stageHeight(g);
  yield 'height';
  stageRivers(g);
  // Stage 2d: the black mere, on its own stream, before the marsh so that a pool keeps off it.
  stageMere(g);
  // 03 § Local map generation, stage 2b: a wetland's marsh pools, on their own stream.
  stageMarshPools(g);
  yield 'rivers';
  stageColumns(g);
  layPeat(g);
  fillWater(g);
  fillMarshPools(g);
  yield 'layers';
  stageSea(g);
  yield 'sea';
  yield* stageCaverns(g);
  // 03 § Local map generation, after stage 6: the bat roosts, on their own stream.
  stageRoosts(g);
  yield 'caverns';
  stageMinerals(g);
  yield 'minerals';
  stageVolcano(g);
  // 03 § Local map generation, stage 8b: the minerals beside magma (brimstone), each on its own stream.
  stageNearMagmaMinerals(g);
  yield 'volcano';
  stageRamps(g);
  stageBoulders(g);
  stageVegetation(g);
  // Stage 9a: the marsh's mud, drawing nothing.
  stageMarshBanks(g);
  bareMereBank(g);
  stageRarePatches(g);
  stageSnow(g);
  // 03 § Local map generation, stage 9b: the boneyards, on their own stream.
  stageBoneyards(g);
  yield 'vegetation';
  stageTraits(g);
  stageBattlefieldChannel(g);
  stageRevenant(g);
  // 03 § Local map generation, stage 10: the conversions, so no other trait feature reads them.
  stageConversions(g);
  // The crater last: every other stream of the map draws on the ground as it was.
  stageStarfall(g);
  yield null;
  // Stage 10a: the sealed vaults, on their own stream, after every other feature and before the ruins.
  stageVaults(g);
  // An artifact in each, on a stream of its own.
  stageVaultArtifacts(g);
  // And after the vaults, each on its own stream: the barrows, and the bodies in the black mere.
  stageBarrows(g);
  layMereBodies(g);
  yield 'traits';
  layRuins(g, options.ruins, left);
  stageLight(g.map);
  robbedBarrows(g);
  yield 'light';
}

/** Run the stages in order into `map` (a fresh map is all `open`). */
export function generateLocal(
  spec: LocalMapSpec,
  map: Map3D,
  registry: Registry,
  options: LocalOptions = {},
): LocalMapResult {
  const g = newLocalGen(spec, map, registry);
  const standing: RuinBuilding[] = [];
  const wrecks: RuinWreck[] = [];
  map.kind.fill(0);
  map.material.fill(0);
  map.fluid.fill(0);
  map.flags.fill(0);
  for (const stage of localStages(g, options, { standing, wrecks })) {
    if (stage === null) continue;
    options.progress?.(stage);
    if (stage === options.until) break;
  }
  dirtyAll(map);
  return {
    spec,
    layerStack: g.stack,
    surface: g.heights,
    columns: g.colFlags,
    waterSources: g.waterSources,
    sinks: g.sinks,
    cavernOpen: g.cavernOpen,
    cavernFloors: g.cavernFloors,
    veins: g.veins,
    spawns: g.spawns,
    warmSprings: g.warmSprings,
    craterTiles: g.craterTiles,
    giantSkulls: g.giantSkulls,
    boneyards: g.boneyards,
    roosts: g.roosts,
    vaults: g.vaults,
    barrows: g.barrows,
    mere: g.mere,
    volcano: g.volcano,
    ...(standing.length === 0 ? {} : { ruinFurniture: standing }),
    ...(wrecks.length === 0 ? {} : { ruinWrecks: wrecks }),
  };
}

/** A fresh standard-size map generated from a spec. */
export function generateLocalMap(
  spec: LocalMapSpec,
  registry: Registry,
  options: LocalOptions = {},
): { map: Map3D; result: LocalMapResult } {
  const map = new Map3D();
  return { map, result: generateLocal(spec, map, registry, options) };
}
