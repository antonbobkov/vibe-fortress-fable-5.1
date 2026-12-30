/**
 * The dead who rise: 18 § Party composition, `threat-schedules.md` § The dead who rise.
 *
 * Each kind of dead is a row of the `risings` table: the trait of the maps it walks, its nights, its
 * ground, its count. A row's night and ground are named, and each name has one function here
 * ({@link RISING_SCHEDULES}, {@link RISING_PLACES}); a new kind that needs neither is a row alone.
 */
import { seasonOf } from '@core/calendar';
import { C } from '@core/components';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { Registry } from '@core/registry';
import type { RngStream } from '@core/rng';
import { speciesHas } from '@core/species-flags';
import type { TickContext } from '@core/system';
import type { Edge, EntityId, MovementClass, TileIndex } from '@core/types';
import { killCreature } from '@systems/health/tick';
import { BATTLEFIELD_BAND_MAX, BATTLEFIELD_BAND_MIN } from '@systems/terrain/constants';
import { withinLeash } from './ai';
import { RESTLESS_LEASH } from './constants';
import { withWayToWagon } from './way';

/** One row of the `risings` table. */
export interface RisingRow {
  readonly id: string;
  readonly trait: string;
  readonly species: string;
  /** Every night of a season (0 spring to 3 winter), or the nights a schedule names. */
  readonly when: { readonly season?: number; readonly schedule?: string };
  readonly where: string;
  readonly count: { readonly min: number; readonly max: number; readonly base: number; readonly divisor: number };
  readonly warningDays: number;
  /** Its members form one party of purpose `restless`; else each walks alone (`partyId` 0). */
  readonly party: boolean;
  /** The string key of its line. */
  readonly line: string;
}

/** What a rising reads of 18. */
export interface RisingHost {
  readonly ctx: TickContext;
  /** 18's stream, drawn on only when a row rises. */
  readonly rng: RngStream;
  readonly renown: number;
  readonly traits: readonly string[];
  readonly arrivalEdge: Edge;
  /** The mist night of this dusk (18 § Mist nights), on a map with a mere. */
  readonly mist?: () => RisingNight | false;
}

/** How a night a schedule names departs from its row's: absent fields keep the row's. */
export interface RisingNight {
  /** The count, when it was fixed before the night. */
  readonly count?: number;
  /** Tiles on which one stands up each, before the count and wherever they lie. */
  readonly first?: readonly TileIndex[];
  /** The `k`th of `first` stood up. */
  readonly rose?: (k: number) => void;
  /** No two of the count on one tile: no more of them than the ground has tiles. */
  readonly apart?: boolean;
  /** None stood up. */
  readonly none?: () => void;
}

/** The nights a row's `schedule` names: whether this dusk is one, and how it departs from the row. */
export const RISING_SCHEDULES = new Map<string, (host: RisingHost, row: RisingRow) => boolean | RisingNight>([
  ['mist', (host) => host.mist?.() ?? false],
]);

/** The ground a row's `where` names: the tiles its dead stand up on. */
export const RISING_PLACES = new Map<string, (host: RisingHost, row: RisingRow) => TileIndex[]>([
  ['band', (host) => battlefieldBandTiles(host.ctx.world.map, host.arrivalEdge)],
  ['shore', ({ ctx }, row) => {
    const shore = ctx.readers.has('03') ? ctx.readers.of<{ mereShore(): TileIndex[] }>('03').mereShore() : [];
    return withWayToWagon(ctx, shore, ctx.registry.table<{ id: string; movementClass: MovementClass }>('creatures').byId(row.species)?.movementClass ?? 'walker');
  }],
]);

export function risingRows(registry: Registry): readonly RisingRow[] {
  return registry.derived<readonly RisingRow[]>('risings');
}

/** `clamp(min, max, base + renown / divisor)`, the division rounded down (T-1401). */
export function risingCount(row: Pick<RisingRow, 'count'>, renown: number): number {
  const { min, max, base, divisor } = row.count;
  return Math.min(max, Math.max(min, base + Math.floor(Math.max(0, renown) / divisor)));
}

/** The row whose dead keep near where they rose. */
const RESTLESS = 'restless_dead';

/** Each hour: at dusk the rows whose night it is rise, at dawn the `dawnbound` are laid to rest. */
export function handleRisingsHour(host: RisingHost, wasDaylight: boolean, isDaylight: boolean, rows = risingRows(host.ctx.registry)): void {
  if (wasDaylight && !isDaylight) {
    for (const row of rows) {
      const night = host.traits.includes(row.trait) && risesTonight(host, row);
      if (night !== false) raise(host, row, night === true ? {} : night);
    }
  } else if (!wasDaylight && isDaylight) {
    layToRest(host.ctx);
  }
}

function risesTonight(host: RisingHost, row: RisingRow): boolean | RisingNight {
  if (row.when.season !== undefined) return seasonOf(host.ctx.tick) === row.when.season;
  const schedule = RISING_SCHEDULES.get(row.when.schedule ?? '');
  if (schedule === undefined) throw new Error(`risings: ${row.id}: no schedule "${row.when.schedule ?? ''}"`);
  return schedule(host, row);
}

/**
 * The battlefield band of 03's `old_battlefield` (regions-biomes-and-traits.md § Region traits): the
 * dry outdoor surface floors `BATTLEFIELD_BAND_MIN`–`BATTLEFIELD_BAND_MAX` tiles inward from the
 * arrival edge, in column order (T-1401).
 */
export function battlefieldBandTiles(map: Map3D, arrivalEdge: Edge): TileIndex[] {
  const tiles: TileIndex[] = [];
  for (let y = 0; y < map.h; y++) {
    for (let x = 0; x < map.w; x++) {
      const d = arrivalEdge === 'n' ? y : arrivalEdge === 's' ? map.h - 1 - y : arrivalEdge === 'w' ? x : map.w - 1 - x;
      if (d < BATTLEFIELD_BAND_MIN || d > BATTLEFIELD_BAND_MAX) continue;
      const z = map.columnSurfaceZ(x, y);
      if (z < 0) continue;
      const i = map.index(x, y, z);
      if (map.kindAt(i) === TileKind.Floor && map.fluidLevelAt(i) === 0 && map.hasFlag(i, TileFlag.Outdoor)) {
        tiles.push(i);
      }
    }
  }
  return tiles;
}

/**
 * Raises a row's dead: its count ({@link risingCount}, or the night's) from random tiles of its ground, after
 * those the night names a tile for; with no tile that night, none rise. The ids that stood up.
 */
export function raise(host: RisingHost, row: RisingRow, night: RisingNight = {}): EntityId[] {
  const { ctx, rng } = host;
  const place = RISING_PLACES.get(row.where);
  if (place === undefined) throw new Error(`risings: ${row.id}: no ground "${row.where}"`);
  const count = night.count ?? risingCount(row, host.renown);
  const tiles = place(host, row);

  const risen: EntityId[] = [];
  (night.first ?? []).forEach((tile, k) => {
    const id = standUp(host, row, tile);
    if (id === 0) return;
    risen.push(id);
    night.rose?.(k);
  });
  for (let k = 0; k < count && tiles.length > 0; k++) {
    const at = rng.int(0, tiles.length - 1);
    const id = standUp(host, row, tiles[at] ?? tiles[0] ?? 0);
    if (night.apart === true) tiles.splice(at, 1);
    if (id !== 0) risen.push(id);
  }
  if (risen.length === 0 && (night.none !== undefined || tiles.length === 0)) {
    night.none?.();
    return risen;
  }
  if (row.party && risen.length > 0) formParty(host, risen);

  // The first kind of dead is the event's own; every other names its row.
  const stood = risen[0] === undefined ? undefined : ctx.world.entities.get(risen[0], C.Position);
  ctx.emit({
    type: 'RestlessRose', count: night.apart === true ? risen.length : count,
    ...(stood === undefined ? {} : { tile: ctx.world.map.index(stood.x, stood.y, stood.z) }), ...(row.id === RESTLESS ? {} : { rising: row.id }),
  });
  return risen;
}

/** One of a row's dead stands up on a tile and goes for the nearest dwarf; 0 when no creature can (the map holds its most). */
function standUp(host: RisingHost, row: RisingRow, tile: TileIndex): EntityId {
  const { ctx, rng } = host;
  const species = ctx.registry.table<{ id: string; gear?: string | null }>('creatures');
  const weaponPercent = Number(/^rusted weapon (\d+)%$/.exec(species.byId(row.species)?.gear ?? '')?.[1] ?? 0);
  const id = ctx.world.services.spawn.creature(species.index(row.species), tile, 'hostile:undead');
  if (id === 0) return 0;
  ctx.world.entities.add(id, C.Hostile, {
    partyId: 0,
    role: 'restless',
    behaviorState: 'attack',
    stealthed: false,
    spotted: true,
    breakingDoorId: 0,
    breakingSince: 0,
    ...(row.id === RESTLESS ? { rose: tile } : {}),
  });
  if (weaponPercent > 0 && rng.chance(weaponPercent * 10)) giveRustedWeapon(ctx, id, tile);
  const target = nearestDwarf(ctx, tile);
  if (target !== 0) ctx.world.services.combat?.setTarget(id, target);
  const p = row.id === RESTLESS && target !== 0 ? ctx.world.entities.get(target, C.Position) : undefined;
  if (p !== undefined) {
    const at = ctx.world.map.index(p.x, p.y, p.z);
    // Within its reach and in its sight: it lets go of one behind rock at its first think.
    if (withinLeash({ tile, reach: RESTLESS_LEASH }, at, ctx) && ctx.readers.pathing.lineOfSight(tile, at)) ctx.emit({ type: 'RestlessNear', id, targetId: target, tile: at });
  }
  return id;
}

function giveRustedWeapon(ctx: TickContext, id: EntityId, tile: TileIndex): void {
  const sword = ctx.registry.table<{ id: string }>('items').index('short_sword');
  const iron = ctx.registry.table<{ id: string }>('materials').index('iron');
  if (sword < 0 || iron < 0) return;
  const weapon = ctx.world.services.spawn.item(sword, iron, tile, 1, 0);
  if (weapon === 0) return;
  ctx.world.entities.add(id, C.Equipment, {
    weapon,
    shield: 0,
    armor: { head: 0, body: 0, arms: 0, legs: 0, feet: 0 },
    clothing: { body: 0, legs: 0, feet: 0, over: 0 },
    quiver: 0,
  });
  ctx.world.services.items?.attachToCarrier(weapon, id);
}

/** The nearest dwarf to a tile, levels counted as tiles; 0 for none. */
function nearestDwarf(ctx: TickContext, tile: TileIndex): EntityId {
  const map = ctx.world.map;
  let nearest = 0;
  let minDist = Infinity;
  for (const d of ctx.world.entities.with(C.Brain, C.Position)) {
    const p = ctx.world.entities.get(d, C.Position);
    if (p === undefined) continue;
    const dist = Math.max(Math.abs(p.x - map.xOf(tile)), Math.abs(p.y - map.yOf(tile)), Math.abs(p.z - map.zOf(tile)));
    if (dist < minDist) {
      minDist = dist;
      nearest = d;
    }
  }
  return nearest;
}

/** One party of purpose `restless`, already on the map: 18 § Party AI runs it by the rules of a mindless one. */
function formParty(host: RisingHost, members: readonly EntityId[]): void {
  const { ctx } = host;
  const entities = ctx.world.entities;
  const partyId = entities.create('party');
  entities.add(partyId, C.Party, {
    civ: 'none',
    purpose: 'restless',
    members: members.slice(),
    leaderId: members[0] ?? 0,
    state: 'approach',
    goalTile: 0,
    goalEntity: 0,
    arrivedTick: ctx.tick,
    stateSince: ctx.tick,
    loot: [],
    edge: host.arrivalEdge,
    size: members.length,
  });
  for (const id of members) {
    const H = entities.get(id, C.Hostile);
    if (H !== undefined) H.partyId = partyId;
  }
}

/**
 * Sunrise: every `dawnbound` creature goes back to its rest by 17's death with the cause `dawn` and no
 * killer; its row's `bones` are its remains, so 13 makes no corpse, and what it wore and carried drops on
 * its tile. One already slain this tick dies of its blow. One in a cage falls in it, on the cage's tile, and
 * the cage is free again.
 */
export function layToRest(ctx: TickContext): void {
  const species = ctx.registry.table<{ id: string; bones?: { item: string; count: number } }>('creatures');
  const resting = ctx.world.entities.with(C.Creature).filter((id) => speciesHas(ctx.registry, ctx.world.entities.get(id, C.Creature)?.species, 'dawnbound'));
  const bone = ctx.registry.table<{ id: string }>('materials').index('bone');

  for (const id of resting) {
    const creature = ctx.world.entities.get(id, C.Creature);
    const kind = creature?.species ?? -1;
    const pos = ctx.world.entities.get(id, C.Position);
    // One in a cage stands on no tile: it lies where its cage does.
    const cage = pos === undefined ? creature?.cagedIn ?? 0 : 0;
    const tile = pos !== undefined ? ctx.world.map.index(pos.x, pos.y, pos.z) : cageTile(ctx, cage);
    if (!killCreature(ctx, id, 'dawn', 0, { noCorpse: true, at: tile })) continue;
    if (cage !== 0) freeCage(ctx, cage, id);
    const bones = species.byIndex(kind)?.bones;
    if (tile >= 0 && bones !== undefined) {
      ctx.world.services.spawn.item(ctx.registry.table<{ id: string }>('items').index(bones.item), bone, tile, bones.count, 0);
    }
    const items = ctx.world.services.items;
    if (items !== null && items !== undefined && tile >= 0) {
      const equip = ctx.world.entities.get(id, C.Equipment);
      const worn = equip === undefined ? [] :
        [equip.weapon, equip.shield, equip.quiver, ...Object.values(equip.armor), ...Object.values(equip.clothing)];
      const carried = ctx.readers.has('13') ? ctx.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id) : [];
      for (const itemId of new Set([...worn, ...carried])) if (itemId !== 0) items.dropAt(itemId, tile);
    }
    ctx.world.entities.destroy(id);
  }
}

/** Where a cage is: the tile its item lies on or is carried over, or the cage building's; -1 for none. */
function cageTile(ctx: TickContext, cage: EntityId): TileIndex {
  const at = ctx.readers.has('13') ? ctx.readers.of<{ tileOf(id: EntityId): TileIndex }>('13').tileOf(cage) : -1;
  return at >= 0 ? at : cageBuildings(ctx, cage).map((id) => ctx.world.entities.get(id, C.Building)?.origin ?? -1)[0] ?? -1;
}

function cageBuildings(ctx: TickContext, cage: EntityId): EntityId[] {
  return ctx.world.entities.with(C.Building).filter((id) => id === cage || ctx.world.entities.get(id, C.Building)?.itemId === cage);
}

/** The cage holds no one any more: its item, and the building it was placed as. */
function freeCage(ctx: TickContext, cage: EntityId, id: EntityId): void {
  ctx.world.services.items?.setOccupant?.(cage, 0);
  for (const at of cageBuildings(ctx, cage)) {
    const building = ctx.world.entities.get(at, C.Building);
    if (building?.settings['occupantId'] === id) ctx.world.entities.add(at, C.Building, { ...building, settings: { ...building.settings, occupantId: 0 } });
  }
}
