/**
 * `10` § The lingering: a dead dwarf that no one lays to rest does not leave. It stands at a place of
 * its own life from sunset to sunrise, until a grave (or its wish) lets it go.
 */
import { C, type LingerPlace, type Lingering } from '@core/components';
import { MAX_CREATURES, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { liesAsleep } from '@core/movement';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { HealthReader } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import { UNBURIED_DAYS } from '@systems/morale/constants';
import type { WeatherReader } from '@systems/weather';
import { ADULT_AGE_YEARS, HAUNT_SHIFT, LINGERERS_MAX, LINGER_SEE_RADIUS } from './constants';

export const LINGERER_SPECIES = 'lingerer';
/** The wish that is always there: a coffin, or a name on a slab. */
export const GRAVE_WISH = 'a_grave';

/** What is left of a dead dwarf's body: its corpse lies somewhere, a bone-caller has raised it, or it is gone. */
export type BodyState = 'present' | 'walking' | 'lost';

/**
 * A dead dwarf not laid to rest and not lingering yet, as it was when it died (saved; content by string id).
 * It leaves the list when it is buried and when it lingers, so a dwarf lingers once at most.
 */
export interface UnlaidDead {
  dwarfId: EntityId;
  name: string;
  sex: 0 | 1;
  /** Absent until 13 has made the corpse. */
  corpseId?: EntityId;
  diedTick: number;
  cause: string;
  killerName?: string;
  killerSpecies?: string;
  profession: string;
  traits: string[];
  places: LingerPlace[];
}

/** The hours of sunrise and sunset, or null without weather. */
function daylight(ctx: TickContext): readonly [number, number] | null {
  return ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours() : null;
}

/** The workshop of the trade a dwarf last raised, or else of its best one: the nearest to `from`, or 0. */
function workshopOf(ctx: TickContext, id: EntityId, from: TileIndex): EntityId {
  const skills = ctx.world.entities.get(id, C.Skills);
  if (skills === undefined || !ctx.readers.has('14')) return 0;
  const map = ctx.world.map;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const table = ctx.registry.table<{ id: string }>('skills');
  const recipes = ctx.registry.table<{ id: string; skill: string | null; workshop: string }>('recipes');
  const trades = Array.from({ length: table.size }, (_, k) => k + 1).filter((s) => (skills.level[s] ?? 0) > 0 || s === skills.lastRaised)
    .sort((a, b) => Number(b === skills.lastRaised) - Number(a === skills.lastRaised) || (skills.level[b] ?? 0) - (skills.level[a] ?? 0) || a - b);
  const far = (b: EntityId): number => {
    const tile = buildings.get(b)?.footprint[0] ?? 0;
    return Math.max(Math.abs(map.xOf(tile) - map.xOf(from)), Math.abs(map.yOf(tile) - map.yOf(from)), Math.abs(map.zOf(tile) - map.zOf(from)));
  };
  for (const s of trades) {
    const trade = table.byIndex(s)?.id;
    const types = new Set(recipes.ids().map((r) => recipes.byId(r)).filter((r) => r?.skill === trade).map((r) => r?.workshop as string));
    const shops = Array.from(types).flatMap((type) => buildings.byType(type)).filter((b) => buildings.get(b)?.state === 'built')
      .sort((a, b) => far(a) - far(b) || a - b);
    if (shops[0] !== undefined) return shops[0];
  }
  return 0;
}

/** The bed of the bedroom a dwarf owns, or -1. */
function bedTile(ctx: TickContext, id: EntityId): TileIndex {
  if (!ctx.readers.has('14')) return -1;
  const buildings = ctx.readers.of<BuildingsReader>('14');
  const room = buildings.zone(buildings.bedroomOf(id));
  if (room === undefined) return -1;
  const beds = new Set(buildings.byTag('sleep'));
  return room.tiles.find((t) => beds.has(buildings.at(t))) ?? -1;
}

export class Lingerers {
  /** The dead not laid to rest and not lingering, oldest death first (saved). */
  unlaid: UnlaidDead[] = [];

  /** Every lingerer, ascending. */
  list(ctx: Pick<TickContext, 'world'>): EntityId[] {
    return ctx.world.entities.with(C.Lingering);
  }

  /** `CreatureDied` of a dwarf, while 10 still holds it: keep who it was and where its places are. */
  died(event: GameEvent, ctx: TickContext): void {
    const id = event['id'] as EntityId;
    const entities = ctx.world.entities;
    const creature = entities.get(id, C.Creature);
    const tile = event['tile'];
    if (creature?.faction !== 'fortress' || !entities.has(id, C.Personality) || typeof tile !== 'number' || !ctx.world.map.validIndex(tile)) return;
    if (creature.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR) return;
    const bed = bedTile(ctx, id);
    const shop = workshopOf(ctx, id, bed >= 0 ? bed : tile);
    const footprint = shop === 0 ? [] : ctx.readers.of<BuildingsReader>('14').get(shop)?.footprint ?? [];
    const work = footprint[Math.floor(footprint.length / 2)];
    const traits = ctx.registry.table<{ id: string }>('personality');
    const killer = typeof event['killerSpecies'] === 'number' ? ctx.registry.table<{ id: string }>('creatures').byIndex(event['killerSpecies'])?.id : undefined;
    this.unlaid.push({
      dwarfId: id, name: creature.name, sex: creature.sex, diedTick: ctx.tick, cause: String(event['cause'] ?? ''),
      ...(typeof event['killerName'] === 'string' && event['killerName'] !== '' ? { killerName: event['killerName'] } : {}),
      ...(killer === undefined ? {} : { killerSpecies: killer }),
      profession: ctx.readers.has('12') ? ctx.readers.of<{ professionOf(id: EntityId): string }>('12').professionOf(id) : '',
      traits: (entities.get(id, C.Personality)?.traits ?? []).flatMap((t) => traits.byIndex(t)?.id ?? []),
      places: [
        ...(work === undefined ? [] : [{ kind: 'work' as const, tile: work, buildingId: shop }]),
        ...(bed < 0 ? [] : [{ kind: 'bed' as const, tile: bed }]),
        { kind: 'death', tile },
      ],
    });
  }

  /** `CorpseCreated`: the body to watch. */
  corpse(corpseId: EntityId, dwarfId: EntityId): void {
    const dead = this.unlaid.find((d) => d.dwarfId === dwarfId);
    if (dead !== undefined) dead.corpseId = corpseId;
  }

  /** `Buried`: a coffin or a slab always lets it go, at the next sunrise. */
  buried(dwarfId: EntityId, ctx: TickContext): void {
    this.unlaid = this.unlaid.filter((d) => d.dwarfId !== dwarfId);
    for (const id of this.list(ctx)) {
      const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
      if (l.dwarfId === dwarfId) ctx.world.entities.add(id, C.Lingering, { ...l, atRest: 'grave' });
    }
  }

  /** The body of a dead dwarf that lingers or may; `lost` when nothing is known of it. */
  bodyState(ctx: Pick<TickContext, 'world'>, dwarfId: EntityId): BodyState {
    const entities = ctx.world.entities;
    const lingerer = this.list(ctx).map((id) => entities.get(id, C.Lingering) as Lingering).find((l) => l.dwarfId === dwarfId);
    const corpseId = lingerer?.corpseId ?? this.unlaid.find((d) => d.dwarfId === dwarfId)?.corpseId ?? 0;
    return corpseId !== 0 && entities.alive(corpseId) && entities.has(corpseId, C.Corpse) ? 'present' : 'lost';
  }

  /** `HourPassed`. Costs nothing in a fortress with no dead to think of. */
  hour(ctx: TickContext, hour: number, dwarves: readonly EntityId[]): void {
    const ids = this.list(ctx);
    if (ids.length === 0 && this.unlaid.length === 0) return;
    const day = daylight(ctx);
    if (day === null) return;
    const [rise, set] = day;
    if (hour >= rise && hour < set) {
      for (const id of ids) this.leaveForTheDay(ctx, id, hour === rise);
      return;
    }
    if (hour === set) {
      for (const id of ids) this.appear(ctx, id);
      this.newcomers(ctx);
    }
    for (const id of this.list(ctx)) this.sightings(ctx, id, dwarves);
  }

  /** At sunrise it is gone from sight; one laid to rest is gone for good (one laid to rest by day stands a last night first). */
  private leaveForTheDay(ctx: TickContext, id: EntityId, sunrise: boolean): void {
    const { entities, services } = ctx.world;
    const l = entities.get(id, C.Lingering) as Lingering;
    const at = services.movement?.tileOf(id) ?? -1;
    if (l.atRest !== undefined && (sunrise || at >= 0)) {
      ctx.emit({ type: 'LaidToRest', id, dwarfId: l.dwarfId, name: entities.get(id, C.Creature)?.name ?? '', by: l.atRest, wish: l.wish,
        days: Math.ceil((ctx.tick - l.since) / TICKS_PER_DAY), tile: at >= 0 ? at : (l.places[l.haunt]?.tile ?? -1) });
      if (at >= 0) services.spatial?.remove(id, at);
      entities.destroy(id);
      return;
    }
    if (at >= 0) {
      services.movement?.stopWalking(id);
      services.spatial?.remove(id, at);
      entities.remove(id, C.Position);
    }
    if (l.tonight !== undefined) {
      const { tonight: _tonight, ...rest } = l;
      entities.add(id, C.Lingering, rest);
    }
  }

  /** At sunset it stands at its haunt, or near it, or at its next place; else it is not seen tonight. */
  private appear(ctx: TickContext, id: EntityId): void {
    const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
    for (let k = 0; k < l.places.length; k += 1) {
      const haunt = (l.haunt + k) % l.places.length;
      const tile = this.standNear(ctx, (l.places[haunt] as LingerPlace).tile);
      if (tile < 0) continue;
      if (haunt !== l.haunt) ctx.world.entities.add(id, C.Lingering, { ...l, haunt });
      ctx.world.services.movement?.teleport(id, tile);
      return;
    }
  }

  /** The tile, or the nearest within `HAUNT_SHIFT` on its level that can be stood on (the lowest index of equals); -1 for none. */
  private standNear(ctx: TickContext, tile: TileIndex): TileIndex {
    const map = ctx.world.map;
    const stands = (t: TileIndex): boolean => t >= 0 && ctx.readers.pathing.passable(t, 'walker');
    if (stands(tile)) return tile;
    for (let r = 1; r <= HAUNT_SHIFT; r += 1) {
      for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const t = map.offset(tile, dx, dy, 0);
        if (stands(t)) return t;
      }
    }
    return -1;
  }

  /** Who begins to linger at this sunset: a body unburied past `UNBURIED_DAYS`, or a body lost. */
  private newcomers(ctx: TickContext): void {
    const entities = ctx.world.entities;
    let room = Math.min(LINGERERS_MAX - this.list(ctx).length, MAX_CREATURES - entities.ofKind('creature').length);
    for (const dead of this.unlaid.slice()) {
      if (room <= 0) return;
      const lain = ctx.tick - dead.diedTick;
      // 13 makes the corpse in the tick after the death: a death at sunset itself waits for the next.
      if (dead.corpseId === undefined && lain < TICKS_PER_DAY / 2) continue;
      const body = this.bodyState(ctx, dead.dwarfId);
      if (body === 'walking' || (body === 'present' && lain <= UNBURIED_DAYS * TICKS_PER_DAY)) continue;
      this.unlaid = this.unlaid.filter((d) => d !== dead);
      this.linger(ctx, dead, body);
      room -= 1;
    }
  }

  private linger(ctx: TickContext, dead: UnlaidDead, body: BodyState): void {
    const { entities, services } = ctx.world;
    const creatures = ctx.registry.table<{ id: string }>('creatures');
    const traits = ctx.registry.table<{ id: string }>('personality');
    const first = dead.places[0] as LingerPlace;
    const id = services.spawn.creature(creatures.index(LINGERER_SPECIES), first.tile, 'fortress', { name: dead.name, sex: dead.sex });
    if (id === 0) return;
    // The spawn API places what it makes: its night place is `appear`'s to choose.
    services.spatial?.remove(id, first.tile);
    entities.remove(id, C.Position);
    const lingering: Lingering = {
      dwarfId: dead.dwarfId, corpseId: dead.corpseId ?? 0,
      traits: dead.traits.filter((t) => traits.has(t)).map((t) => traits.index(t)),
      profession: dead.profession, diedTick: dead.diedTick, cause: dead.cause,
      ...(dead.killerName === undefined ? {} : { killerName: dead.killerName }),
      ...(dead.killerSpecies === undefined || !creatures.has(dead.killerSpecies) ? {} : { killerSpecies: creatures.index(dead.killerSpecies) }),
      places: dead.places.map((p) => ({ ...p })), haunt: 0, wish: GRAVE_WISH, since: ctx.tick,
    };
    entities.add(id, C.Lingering, lingering);
    this.appear(ctx, id);
    const lies = body === 'present' && ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').tileOf(lingering.corpseId) : -1;
    ctx.emit({ type: 'Lingered', id, dwarfId: dead.dwarfId, name: dead.name, tile: lies, body, wish: lingering.wish, diedTick: dead.diedTick });
  }

  /** Each hour of the night: every dwarf awake and in sight of it sees it, once a night. */
  private sightings(ctx: TickContext, id: EntityId, dwarves: readonly EntityId[]): void {
    const { entities, map, services } = ctx.world;
    const at = services.movement?.tileOf(id) ?? -1;
    if (at < 0) return;
    const l = entities.get(id, C.Lingering) as Lingering;
    const tonight = (l.tonight ?? []).slice();
    const health = ctx.readers.has('17') ? ctx.readers.of<HealthReader>('17') : null;
    const name = entities.get(id, C.Creature)?.name ?? '';
    let first = l.seen !== true;
    for (const byId of dwarves) {
      if (tonight.includes(byId) || liesAsleep(entities, map, byId) || health?.isConscious(byId) === false) continue;
      const from = services.movement?.tileOf(byId) ?? -1;
      if (from < 0 || map.zOf(from) !== map.zOf(at) ||
        Math.max(Math.abs(map.xOf(from) - map.xOf(at)), Math.abs(map.yOf(from) - map.yOf(at))) > LINGER_SEE_RADIUS ||
        !ctx.readers.pathing.lineOfSight(from, at)) continue;
      tonight.push(byId);
      ctx.emit({ type: 'LingererSeen', id, dwarfId: l.dwarfId, byId, name, tile: at, first });
      first = false;
    }
    if (tonight.length !== (l.tonight ?? []).length) entities.add(id, C.Lingering, { ...l, seen: true, tonight });
  }

  serialize(): UnlaidDead[] {
    return this.unlaid.map((d) => ({ ...d, traits: d.traits.slice(), places: d.places.map((p) => ({ ...p })) }));
  }

  restore(unlaid: readonly UnlaidDead[]): void {
    this.unlaid = unlaid.map((d) => ({ ...d, traits: d.traits.slice(), places: d.places.map((p) => ({ ...p })) }));
  }
}
