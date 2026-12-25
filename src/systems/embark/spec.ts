/**
 * The `LocalMapSpec`: `02-systems/02-embark-and-loadout.md` § Local map specification;
 * `schemas/system-state.md` (`LocalMapSpec`, `EmbarkState`).
 *
 * "03 generates the map from this and nothing else, so a region always generates the same local
 * map."
 */

import { hash64 } from '@core/noise';
import type { Registry } from '@core/registry';
import type { Civ, Edge } from '@core/types';
import { regionFauna, type RegionRecord, type WorldMap } from '@systems/worldgen';
import { RELIEF_DIFF_STEP, SEA_BIOME } from './constants';

export interface LocalMapSpec {
  readonly seed: string;
  readonly regionId: number;
  readonly biome: string;
  readonly elevation: number;
  readonly relief: 0 | 1 | 2 | 3;
  readonly soilDepth: number;
  readonly geology: string;
  readonly wealth: number;
  readonly peril: number;
  readonly temper: number;
  readonly deepness: number;
  readonly traits: readonly string[];
  readonly volcano: boolean;
  readonly river: { readonly inflowEdges: readonly Edge[]; readonly outflowEdge: Edge | null; readonly class: string } | null;
  readonly lake: boolean;
  readonly civEdges: Readonly<Record<Civ, Edge>>;
  readonly arrivalEdge: Edge;
  /**
   * The region's annual mean surface temperature (`01` § Regions `tempC`), which 06 weather's
   * `seasonBase` reads. A superset of the schema's `LocalMapSpec` (D-101); absent in older saves,
   * where 06 uses the biome's `referenceTempC`.
   */
  readonly tempC?: number;
  /**
   * The region's travel distance from each civilization's home (`01` § Regions `civDistance`):
   * 20 reads it for the Hillfolk's honey (`caravan-goods.md`, Hillfolk sundries). A superset of
   * the schema's `LocalMapSpec`; absent in older saves and test specs, where the Hillfolk bring none.
   */
  readonly civDistance?: Readonly<Record<Civ, number>>;
  /**
   * The map's edges that face the ocean: those whose cardinal neighbour region on the world map is
   * `ocean` (03 § Local map generation, stage 2c lays the sea along them). A superset of the schema's
   * `LocalMapSpec`; absent when no edge does, and in older saves and test specs.
   */
  readonly seaEdges?: readonly Edge[];
  /**
   * The later animals drawn for the region (`01` § The signature set): 08 brings no other of them. A
   * superset of the schema's `LocalMapSpec`; absent when the region has every one of its biome's.
   */
  readonly fauna?: readonly string[];
}

export interface EmbarkState {
  readonly stateVersion: 1;
  readonly spec: LocalMapSpec;
}

interface BiomeRow {
  readonly id: string;
  readonly soilDepth: number;
}

/**
 * `relief (0–3 from neighbor elevation differences)`: 0 (level) when every neighbour shares the
 * region's elevation, otherwise `1 + floor(diff / RELIEF_DIFF_STEP)` up to 3, where `diff` is the
 * largest elevation difference to any of the eight neighbouring regions.
 * docs/02-systems/02-embark-and-loadout.md § Local map specification.
 */
export function reliefOf(world: WorldMap, regionId: number): 0 | 1 | 2 | 3 {
  const size = world.size;
  const x = regionId % size;
  const y = Math.floor(regionId / size);
  const here = world.regions[regionId]?.elevation ?? 0;
  let diff = 0;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      if ((dx === 0 && dy === 0) || x + dx < 0 || y + dy < 0 || x + dx >= size || y + dy >= size) continue;
      const e = world.regions[(y + dy) * size + x + dx]?.elevation ?? here;
      diff = Math.max(diff, Math.abs(e - here));
    }
  }
  return (diff === 0 ? 0 : Math.min(3, 1 + Math.floor(diff / RELIEF_DIFF_STEP))) as 0 | 1 | 2 | 3;
}

/** The edges in their fixed order: north, east, south, west. */
const EDGES: readonly Edge[] = ['n', 'e', 's', 'w'];

/** Each edge's outward step on the world map. */
const EDGE_STEP: Readonly<Record<Edge, readonly [number, number]>> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };

/**
 * The edges of a region's local map that face the ocean: an edge faces it when the region beside it
 * on the world map (north, east, south or west; none past the world's border) is of `SEA_BIOME`.
 */
export function seaEdgesOf(world: WorldMap, regionId: number): Edge[] {
  const size = world.size;
  const x = regionId % size;
  const y = Math.floor(regionId / size);
  return EDGES.filter((e) => {
    const nx = x + EDGE_STEP[e][0];
    const ny = y + EDGE_STEP[e][1];
    if (nx < 0 || ny < 0 || nx >= size || ny >= size) return false;
    return world.regions[ny * size + nx]?.biome === SEA_BIOME;
  });
}

/**
 * The coast of a local map and the edges its arrivals come in over (02 § Local map specification;
 * 03 stage 2c). `ocean` is the edges that face the ocean (`seaEdgesOf`); `nearest` each
 * civilization's `nearestEdgeTo`; `toward` the step on the world map from the region to each
 * civilization's home, when known.
 *
 * - When the ocean lies along every edge (an island), the edge the party arrives from
 *   (`nearest.mountainhome`) stays land: the sea takes the other three.
 * - A civilization whose nearest edge is sea comes in over the nearest land edge: of the edges beside
 *   it, the one facing its home more (the next clockwise when both face it alike); the opposite edge
 *   only when both beside it are sea. The party arrives over the mountainhome's edge.
 */
export function coastOf(
  ocean: readonly Edge[],
  nearest: Readonly<Record<Civ, Edge>>,
  toward?: Readonly<Record<Civ, readonly [number, number]>>,
): { seaEdges: Edge[]; civEdges: Record<Civ, Edge> } {
  const seaEdges = ocean.length === EDGES.length ? EDGES.filter((e) => e !== nearest.mountainhome) : EDGES.filter((e) => ocean.includes(e));
  const civEdges = {} as Record<Civ, Edge>;
  for (const civ of Object.keys(nearest) as Civ[]) {
    const from = nearest[civ];
    if (!seaEdges.includes(from)) {
      civEdges[civ] = from;
      continue;
    }
    const at = EDGES.indexOf(from);
    const [dx, dy] = toward?.[civ] ?? [0, 0];
    // Clockwise from the nearest edge: the two beside it (clockwise first), then the opposite.
    const order = [1, 3, 2].map((k) => EDGES[(at + k) % 4] as Edge).filter((e) => !seaEdges.includes(e));
    const turns = (e: Edge): number => Math.min((EDGES.indexOf(e) - at + 4) % 4, (at - EDGES.indexOf(e) + 4) % 4);
    const facing = (e: Edge): number => EDGE_STEP[e][0] * dx + EDGE_STEP[e][1] * dy;
    order.sort((a, b) => turns(a) - turns(b) || facing(b) - facing(a));
    civEdges[civ] = order[0] as Edge;
  }
  return { seaEdges, civEdges };
}

/** Build the spec of one region: `seed: hash(worldSeed, regionId)` and the region's fields. */
export function localMapSpec(world: WorldMap, regionId: number, registry: Registry): LocalMapSpec {
  const r: RegionRecord | undefined = world.regions[regionId];
  if (r === undefined) throw new RangeError(`localMapSpec: no region ${regionId}`);
  const biome = registry.table<BiomeRow>('biomes').byId(r.biome);
  if (biome === undefined) throw new RangeError(`localMapSpec: unknown biome ${r.biome}`);
  const x = regionId % world.size;
  const y = Math.floor(regionId / world.size);
  const toward = {} as Record<Civ, readonly [number, number]>;
  for (const civ of Object.keys(world.civHomes) as Civ[]) {
    const home = world.civHomes[civ];
    toward[civ] = [(home % world.size) - x, Math.floor(home / world.size) - y];
  }
  const { seaEdges: sea, civEdges } = coastOf(seaEdgesOf(world, regionId), r.nearestEdgeTo, toward);
  // A world saved before its biome's pool was drawn from has no record of it: the same draw, now.
  const drawn = r.fauna === undefined ? regionFauna(hash64(world.seed), r, registry) : null;
  const fauna = r.fauna ?? (drawn?.drawn === true ? drawn.species : undefined);
  return Object.freeze({
    seed: hash64(world.seed, regionId),
    regionId,
    biome: r.biome,
    elevation: r.elevation,
    relief: reliefOf(world, regionId),
    soilDepth: biome.soilDepth,
    geology: r.geology,
    wealth: r.wealth,
    peril: r.peril,
    temper: r.temper,
    deepness: r.deepness,
    traits: Object.freeze([...r.traits]),
    volcano: r.volcano,
    river:
      r.river === null
        ? null
        : Object.freeze({ inflowEdges: Object.freeze([...r.river.inflow]), outflowEdge: r.river.outflow, class: r.river.class }),
    lake: r.lake,
    civEdges: Object.freeze(civEdges),
    arrivalEdge: civEdges.mountainhome,
    tempC: r.tempC,
    civDistance: Object.freeze({ ...r.civDistance }),
    ...(sea.length === 0 ? {} : { seaEdges: Object.freeze(sea) }),
    ...(fauna === undefined ? {} : { fauna: Object.freeze([...fauna]) }),
  });
}
