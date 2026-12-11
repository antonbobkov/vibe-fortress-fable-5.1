/**
 * The playground (`02-systems/24-ui-and-input.md` § Playground).
 *
 * A map to try the look of things on: no dwarves, no creatures, and the fortress screen's tools
 * acting at once and for free. It is a mode on top of the simulation, not a change of its rules:
 * the world is an ordinary `HeadlessGame` of a generated site with no embark, whose creature
 * spawners (08 animals, 18 threats, 20 trade, 21 immigration, 25 magic) are made quiet on this one
 * instance, and whose every tile is revealed. Commands go through the systems as they always do;
 * this class then finishes at once what a dwarf would have done (a designation's tile change, a
 * building's construction) and settles the world with one tick while it is paused, so that every
 * system and the map painters hear the events. Nothing here runs in a normal game, and a
 * playground is never saved.
 */

import { HeadlessGame, regionSpec } from '@app/headless';
import { OK, type Command } from '@core/commands';
import { C } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { EntityId, TileIndex } from '@core/types';
import type { LocalMapSpec } from '@systems/embark';
import { BuildingsSystem } from '@systems/buildings';
import { TerrainFacts, TerrainSystem, precondition, transition, type TransitionRolls } from '@systems/terrain';
import { WeatherSystem } from '@systems/weather';
import {
  PLAYGROUND_ENGRAVING_QUALITY,
  PLAYGROUND_MATERIALS,
  PLAYGROUND_QUIET_SYSTEMS,
  PLAYGROUND_ROCK_DEPTH,
  PLAYGROUND_SEED,
} from '@ui/constants';

/** The sites a playground starts from (24 § Playground). */
export const PLAYGROUND_TERRAINS = ['meadow', 'forest', 'rock'] as const;

export type PlaygroundTerrain = (typeof PLAYGROUND_TERRAINS)[number];

export function isPlaygroundTerrain(value: string): value is PlaygroundTerrain {
  return (PLAYGROUND_TERRAINS as readonly string[]).includes(value);
}

/**
 * The terrain a `?playground` URL asks for: `?playground` alone is the meadow, `?playground=forest`
 * a named one; null when the query has no `playground`, or names no terrain.
 */
export function playgroundOfQuery(search: string): PlaygroundTerrain | null {
  const query = new URLSearchParams(search);
  if (!query.has('playground')) return null;
  const named = query.get('playground') ?? '';
  if (named === '') return 'meadow';
  return isPlaygroundTerrain(named) ? named : null;
}

/**
 * The site of a terrain: a grassland with hills (`meadow`), a temperate forest (`forest`), or level
 * grassland whose view opens in the rock under it (`rock`); peril 0, no river, no lake, no trait.
 */
export function playgroundSpec(terrain: PlaygroundTerrain, registry: Registry): LocalMapSpec {
  const region = terrain === 'forest' ? { biome: 'temperate_forest', relief: 1 as const }
    : terrain === 'meadow' ? { biome: 'temperate_grassland', relief: 2 as const }
    : { biome: 'temperate_grassland', relief: 0 as const };
  return regionSpec(`${PLAYGROUND_SEED}|${terrain}`, { ...region, peril: 0, traits: [] }, registry);
}

/** The designations a playground carries out at once; any other is taken back. */
const INSTANT: ReadonlySet<Designation> = new Set([
  Designation.Dig, Designation.Channel, Designation.StairsUp, Designation.StairsDown, Designation.StairsUpDown,
  Designation.Ramp, Designation.Smooth, Designation.Engrave, Designation.Remove, Designation.Chop, Designation.Gather,
]);

/** A playground's dig drops nothing and draws on no stream. */
const NO_ROLLS: TransitionRolls = {
  stoneDrops: () => false,
  soilDrops: () => false,
  logs: () => 0,
  gather: () => null,
  logMaterial: () => '',
};

/** Terrain kinds an erase may put back as they were generated (a plant is a plant system's, so it is not). */
const RESTORABLE: ReadonlySet<TileKind> = new Set([
  TileKind.Open, TileKind.Wall, TileKind.Floor, TileKind.Ramp, TileKind.StairsUp, TileKind.StairsDown, TileKind.StairsUpDown,
]);

export class Playground {
  readonly game: HeadlessGame;
  readonly terrain: PlaygroundTerrain;
  /** The materials a building may be placed in, by registry index, in `PLAYGROUND_MATERIALS` order. */
  readonly materials: readonly number[];
  private readonly facts: TerrainFacts;
  /** The map as generated: what an erase puts back. */
  private readonly kind0: Uint8Array;
  private readonly material0: Uint16Array;

  constructor(terrain: PlaygroundTerrain, registry: Registry, now?: () => number) {
    this.terrain = terrain;
    const spec = playgroundSpec(terrain, registry);
    // `loading` skips 18's first cavern monsters and the site's trait creatures; no embark, no party.
    this.game = new HeadlessGame({ seed: `${PLAYGROUND_SEED}|${terrain}`, registry, world: 'local', spec, embark: 'none', loading: true, ...(now === undefined ? {} : { now }) });
    const world = this.game.world;
    for (const id of PLAYGROUND_QUIET_SYSTEMS) {
      const system = world.scheduler.byId(id);
      if (system === undefined) continue;
      system.tick = (): void => {};
      system.handle = (): void => {};
    }
    (world.scheduler.byId('06') as WeatherSystem | undefined)?.refresh();
    const map = this.game.map;
    for (let i = 0; i < map.flags.length; i += 1) map.flags[i] = (map.flags[i] as number) | TileFlag.Discovered;
    for (let c = 0; c < map.chunkCount; c += 1) {
      const rec = map.chunk(c);
      if (rec === undefined) continue;
      rec.dirtyRender = true;
      rec.dirtyPath = true;
    }
    this.kind0 = map.kind.slice();
    this.material0 = map.material.slice();
    this.facts = new TerrainFacts(registry);
    const table = registry.table('materials');
    this.materials = PLAYGROUND_MATERIALS.filter((id) => table.has(id)).map((id) => table.index(id));
  }

  /** The tile the view opens on: the map's centre, at its surface, or `PLAYGROUND_ROCK_DEPTH` under it for `rock`. */
  start(): { x: number; y: number; z: number } {
    const map = this.game.map;
    const x = Math.floor(map.w / 2);
    const y = Math.floor(map.h / 2);
    const surface = map.columnSurfaceZ(x, y);
    return { x, y, z: this.terrain === 'rock' ? Math.max(1, surface - PLAYGROUND_ROCK_DEPTH) : surface };
  }

  private get buildings(): BuildingsSystem {
    return this.game.world.scheduler.byId('14') as BuildingsSystem;
  }

  private get terrainSystem(): TerrainSystem {
    return this.game.world.scheduler.byId('03') as TerrainSystem;
  }

  /**
   * A command of the fortress screen, carried out at once: applied as the paused host applies it
   * (logged, a refusal told to the screen at once), then finished as a dwarf would finish it.
   * `settle` runs one tick after it (the paused host's case), so the events it raised reach the
   * systems and the map painters.
   */
  submit(command: Command, settle: boolean): void {
    const world = this.game.world;
    const store = this.buildings.buildings;
    const id = command['buildingId'];
    if (command.type === 'DeconstructBuilding' && typeof id === 'number' && store.get(id) !== undefined) {
      // Taken away at once, with what it was built of; a building that is not there is refused as ever.
      this.removeBuilding(id);
      world.commandLog.append(world.calendar.tick, command, OK);
    } else {
      const placedBefore = this.buildings.lastPlacedBuilding;
      world.submit(command);
      world.commandPhase(true);
      const accepted = world.commandLog.all().at(-1)?.result.ok === true;
      if (accepted && command.type === 'PlaceBuilding' && this.buildings.lastPlacedBuilding !== placedBefore) {
        this.finishBuilding(this.buildings.lastPlacedBuilding, command['materialChoice']);
      }
      if (accepted && command.type === 'UndoDesignation') this.erase(command['tiles'] as readonly TileIndex[]);
      if (command.type === 'Designate' || command.type === 'DesignateStairwell' || command.type === 'DesignateHarvest') this.finishDesignations();
    }
    if (settle) this.game.step(1);
  }

  /** Every designation on the map, carried out or taken back. */
  private finishDesignations(): void {
    const core = this.terrainSystem.core;
    for (const tile of core.designated.slice()) this.shape(tile, this.game.map.designationAt(tile));
  }

  /** One tile changed as its designation's job would change it, with no drop; the designation cleared. */
  private shape(tile: TileIndex, kind: Designation): void {
    const map = this.game.map;
    const core = this.terrainSystem.core;
    if (INSTANT.has(kind) && precondition(map, tile, kind, this.facts)) {
      const result = transition(map, tile, kind, this.facts, NO_ROLLS, (m) => this.facts.isMetal(m));
      core.writeMany(result.changes);
      if (kind === Designation.Engrave) core.engravings.set(tile, { quality: PLAYGROUND_ENGRAVING_QUALITY, engraverId: 0, motif: 0 });
    }
    if (map.designationAt(tile) !== Designation.None) core.clearDesignation(tile);
  }

  /**
   * A building just placed, finished: the trees its footprint was marked to fell are felled, and it
   * is built of the material the command named, or the first of the playground's when it named none.
   */
  private finishBuilding(id: EntityId, choice: unknown): void {
    const store = this.buildings.buildings;
    const b = store.get(id);
    if (b === undefined) return;
    for (const tile of b.footprint) {
      if (this.game.map.designationAt(tile) === Designation.Chop) this.shape(tile, Designation.Chop);
    }
    const table = this.game.registry.table('materials');
    const material = typeof choice === 'number' && choice > 0 ? choice
      : typeof choice === 'string' && table.has(choice) ? table.index(choice)
      : this.materials[0] ?? 0;
    this.buildings.completeNow(id, material);
  }

  /** A building taken away at once, with the furniture item it was built of. */
  private removeBuilding(id: EntityId): void {
    const store = this.buildings.buildings;
    const b = store.get(id);
    if (b === undefined) return;
    if (b.state === 'built' && store.row(b.type).category === 'construction') {
      for (const tile of b.footprint) this.shape(tile, Designation.Remove);
      return;
    }
    const footprint = b.footprint.slice();
    store.remove(id);
    this.clearItems(footprint);
  }

  /** The loose items on tiles (what a building left when it went): destroyed. */
  private clearItems(tiles: readonly TileIndex[]): void {
    const world = this.game.world;
    const items = world.services.items;
    if (items === null) return;
    for (const tile of tiles) {
      for (const it of this.game.spatial.at(tile).slice()) {
        if (world.entities.kind(it) === 'item' && world.entities.get(it, C.Item) !== undefined) items.destroy(it, 'playground');
      }
    }
  }

  /**
   * `UndoDesignation` in a playground erases: on its tiles every designation is taken back, every
   * building that stands on one is removed (a construction as its `remove` leaves it), every zone
   * that touches one is removed, and every other tile whose terrain was changed is put back as it
   * was generated.
   */
  private erase(given: readonly TileIndex[]): void {
    const world = this.game.world;
    const map = this.game.map;
    const tiles = given.filter((t) => map.validIndex(t));
    const store = this.buildings.buildings;
    const buildings = new Set<EntityId>();
    const zones = new Set<EntityId>();
    const reader = this.buildings.reader();
    for (const tile of tiles) {
      const id = map.buildingAtTile(tile);
      if (id !== 0 && store.get(id) !== undefined) buildings.add(id);
      const zone = reader.zoneAt(tile);
      if (zone !== 0) zones.add(zone);
    }
    const built = new Set<TileIndex>();
    for (const id of Array.from(buildings).sort((a, b) => a - b)) {
      for (const tile of store.get(id)?.footprint ?? []) built.add(tile);
      this.removeBuilding(id);
    }
    for (const zone of Array.from(zones).sort((a, b) => a - b)) world.applyCommand({ type: 'RemoveZone', zoneId: zone });
    const core = this.terrainSystem.core;
    for (const tile of tiles) {
      if (built.has(tile)) continue;
      const kind = this.kind0[tile] as TileKind;
      const material = this.material0[tile] as number;
      if (!RESTORABLE.has(kind) || (map.kindAt(tile) === kind && map.materialAt(tile) === material)) continue;
      const current = map.kindAt(tile);
      if (current !== TileKind.Open && !RESTORABLE.has(current)) continue;
      core.setKind(tile, kind, material);
      for (const flag of [TileFlag.Constructed, TileFlag.Smoothed, TileFlag.Engraved]) {
        if (map.hasFlag(tile, flag)) core.setFlag(tile, flag, false);
      }
      core.engravings.delete(tile);
    }
  }

  /**
   * The clock moved on: to the top of the next hour, or to the same hour of the next season. The
   * world's tick jumps to the tick before, and one tick crosses into it, so the calendar raises the
   * hour's (the day's, the season's) events as it always does; one more tick delivers them, and the
   * weather reads the hour again, so the light, the sky and the season's colours follow.
   */
  advance(step: 'hour' | 'season'): void {
    const calendar = this.game.world.calendar;
    const crossInto = (tick: number): void => {
      calendar.setTick(tick - 1);
      this.game.step(1);
    };
    if (step === 'hour') {
      crossInto((Math.floor(calendar.tick / TICKS_PER_HOUR) + 1) * TICKS_PER_HOUR);
    } else {
      const hour = calendar.hour;
      const seasonStart = (Math.floor(calendar.dayIndex / DAYS_PER_SEASON) + 1) * DAYS_PER_SEASON * TICKS_PER_DAY;
      crossInto(seasonStart);
      if (hour > 0) crossInto(seasonStart + hour * TICKS_PER_HOUR);
    }
    (this.game.world.scheduler.byId('06') as WeatherSystem | undefined)?.refresh();
    this.game.step(1);
  }
}
