/**
 * `10` § The lingering: a dead dwarf that no one lays to rest does not leave. It stands at a place of
 * its own life from sunset to sunrise, until a grave (or its wish) lets it go.
 */
import { C, type BodyLost, type Brain, type LingerPlace, type Lingering, type Relationships } from '@core/components';
import { MAX_CREATURES, TICKS_PER_DAY, TICKS_PER_YEAR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag } from '@core/map3d';
import { liesAsleep } from '@core/movement';
import type { Registry } from '@core/registry';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import type { CombatReader } from '@systems/combat';
import type { HealthReader } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import { UNBURIED_DAYS } from '@systems/morale/constants';
import type { WeatherReader } from '@systems/weather';
import { ADULT_AGE_YEARS, HAUNT_SHIFT, LINGERERS_MAX, LINGER_SEE_RADIUS, WISH_SKILL_LEVEL } from './constants';
import type { Activities } from './activities';
import { keepHabit, keepsHabit, spendDrink } from './habits';
import { calm } from './mourning';
import { bedTile, tradeShop } from './places';
import { companionOf, lastOf, lineOfTheWeek, seekOf, sitWithTheLast } from './second-act';
import type { TitleName } from './state';
import { closeness } from './ties';

export const LINGERER_SPECIES = 'lingerer';
/** The wish that is always there: a coffin, or a name on a slab. */
export const GRAVE_WISH = 'a_grave';
const DWARF = 'dwarf';
/** Knuth's multiplicative hash, as 18's nerve spreads its raiders. */
const HASH = 2654435761;
const WALKS = 'walks';
/** `Item.quality` of a masterwork. */
const MASTERWORK = 5;
/** The `ItemDestroyed` reason of the drink a grudge pours out. */
const POURED_OUT = 'poured_out';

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
  /** What took the body, where that is known. */
  bodyLost?: BodyLost;
  diedTick: number;
  /** The last sunset at which nobody was sent for the body by the hall's own rule (11 § Where one of us fell). Absent: never. */
  held?: number;
  cause: string;
  killerName?: string;
  killerSpecies?: string;
  profession: string;
  /** The title it held when it died. Absent: none. */
  title?: TitleName;
  traits: string[];
  places: LingerPlace[];
  /** Its wishes: its best craft from `WISH_SKILL_LEVEL` (a skill's id), its friends, the closest first, and its latest grudge. */
  skill?: string;
  friends?: EntityId[];
  grudge?: EntityId;
}

/** What the hall knows of the dead dwarf whose body an item is, for the body's own view (24 § Inspection). */
export interface Fallen extends Pick<Lingering, 'profession' | 'title' | 'diedTick' | 'cause' | 'killerName' | 'killerSpecies'> {
  readonly sex: 0 | 1;
  /** Itself, when it has not left; 0: it has not begun to linger. */
  readonly lingererId: EntityId;
}

/** What a body was lost to, by the `ItemDestroyed` reason of its corpse. One raised or laid in its grave is not lost. */
const LOST_TO: Readonly<Record<string, BodyLost>> = { blasted: 'blast', ignited: 'blast', burned: 'fire', eaten: 'eaten', stolen: 'taken', left_map: 'taken', melted: 'magma' };

/** The skills that make things of quality: those of the recipes that roll it. */
function crafts(registry: Registry): Set<string> {
  const recipes = registry.table<{ id: string; skill: string | null; quality?: boolean }>('recipes');
  return new Set(recipes.ids().map((id) => recipes.byId(id)).flatMap((r) => (r?.quality === true && r.skill !== null ? [r.skill] : [])));
}

/** What a dead dwarf may wish for, as it was at its death (§ The lingering, wishes). */
function wishFacts(ctx: TickContext, id: EntityId): Pick<UnlaidDead, 'skill' | 'friends' | 'grudge'> {
  const skills = ctx.world.entities.get(id, C.Skills);
  const table = ctx.registry.table<{ id: string }>('skills');
  const made = crafts(ctx.registry);
  let best = 0;
  for (let k = 1; k <= table.size; k += 1) {
    const level = skills?.level[k] ?? 0;
    if (level >= WISH_SKILL_LEVEL && level > (skills?.level[best] ?? 0) && made.has(table.byIndex(k)?.id ?? '')) best = k;
  }
  const rel = ctx.world.entities.get(id, C.Relationships);
  const friends = (rel?.friends ?? []).slice().sort((a, b) => closeness(rel as Relationships, b) - closeness(rel as Relationships, a) || a - b);
  const grudge = (rel?.grudges ?? []).filter((g) => g.untilTick > ctx.tick).sort((a, b) => b.untilTick - a.untilTick || a.id - b.id)[0]?.id;
  return {
    ...(best === 0 ? {} : { skill: table.byIndex(best)?.id as string }),
    ...(friends.length === 0 ? {} : { friends }),
    ...(grudge === undefined ? {} : { grudge }),
  };
}

/** The wish of one that begins to linger: one of those it is eligible for, by its id (no draw); a grave when there is none. */
function wishOf(ctx: TickContext, dead: UnlaidDead): Pick<Lingering, 'wish' | 'wishDwarf' | 'wishName' | 'wishSkill'> {
  const entities = ctx.world.entities;
  const skills = ctx.registry.table<{ id: string }>('skills');
  const lives = (id: EntityId): boolean => entities.alive(id) && entities.has(id, C.Personality);
  const named = (wish: string, id: EntityId) => ({ wish, wishDwarf: id, wishName: entities.get(id, C.Creature)?.name ?? '' });
  const friend = dead.friends?.find(lives);
  const eligible = [
    ...(dead.killerSpecies === undefined || dead.killerSpecies === DWARF ? [] : [{ wish: 'my_killer' }]),
    ...(dead.skill === undefined || !skills.has(dead.skill) ? [] : [{ wish: 'my_work', wishSkill: skills.index(dead.skill) }]),
    ...(friend === undefined ? [] : [named('my_friend', friend)]),
    ...(dead.grudge === undefined || !lives(dead.grudge) ? [] : [named('my_grudge', dead.grudge)]),
  ];
  return eligible[(Math.imul(dead.dwarfId, HASH) >>> 0) % Math.max(1, eligible.length)] ?? { wish: GRAVE_WISH };
}

/** The hours of sunrise and sunset, or null without weather. */
function daylight(ctx: TickContext): readonly [number, number] | null {
  return ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours() : null;
}

/** The workshop of the trade a dwarf last raised, or else of its best one: the nearest to `from`, or 0. */
function workshopOf(ctx: TickContext, id: EntityId, from: TileIndex): EntityId {
  const skills = ctx.world.entities.get(id, C.Skills);
  if (skills === undefined || !ctx.readers.has('14')) return 0;
  const table = ctx.registry.table<{ id: string }>('skills');
  const trades = Array.from({ length: table.size }, (_, k) => k + 1).filter((s) => (skills.level[s] ?? 0) > 0 || s === skills.lastRaised)
    .sort((a, b) => Number(b === skills.lastRaised) - Number(a === skills.lastRaised) || (skills.level[b] ?? 0) - (skills.level[a] ?? 0) || a - b);
  for (const s of trades) {
    const shop = tradeShop(ctx, table.byIndex(s)?.id ?? '', from);
    if (shop !== 0) return shop;
  }
  return 0;
}

/**
 * Whether a bone-caller has the dead dwarf's body up and walking (25 § Summons, The risen): the one place of
 * this rule. The `Risen` itself is read besides 14's `walks`, which hears of the raising a tick later.
 */
function raised(ctx: Pick<TickContext, 'world' | 'readers'>, dwarfId: EntityId): boolean {
  const { entities } = ctx.world;
  const readers = ctx.readers;
  return entities.with(C.Risen).some((id) => entities.get(id, C.Risen)?.dwarfId === dwarfId) ||
    (readers.has('14') && readers.of<BuildingsReader>('14').walks(dwarfId));
}

/** Whether a death's killer was the fortress's: one of its creatures, or one of its traps. */
function ofTheHall(ctx: TickContext, event: GameEvent): boolean {
  const killer = event['killerId'];
  if (typeof killer !== 'number' || killer === 0) return false;
  return ctx.world.entities.get(killer, C.Creature)?.faction === 'fortress' || ctx.world.entities.has(killer, C.Building);
}

/** The causes of a death by somebody's hand: a foe that bleeds out of the hall's blows is the hall's kill (`killerId`), as the legend counts it. */
const BY_A_BLOW: ReadonlySet<unknown> = new Set(['killed', 'bled_out']);

/** What keeps the dwarf a lingerer waits for from coming (§ The lingering, wishes): its bed in the hospital, the alert, or its duty. */
export type HeldBack = 'patient' | 'alert' | 'duty';

export function heldBack(readers: ReaderSetLike, id: EntityId): HeldBack | null {
  if (readers.has('17') && readers.of<HealthReader>('17').isPatient(id)) return 'patient';
  if (!readers.has('16')) return null;
  const combat = readers.of<CombatReader>('16');
  if (combat.alert() !== 'calm') return 'alert';
  return combat.onDuty(id) && !combat.onlyTrains(id) ? 'duty' : null;
}

export class Lingerers {
  /** The dead not laid to rest and not lingering, oldest death first (saved). */
  unlaid: UnlaidDead[] = [];
  /** When the log last spoke of the dead (§ The lingering, The line of the week; saved); 0 while none linger. */
  quietSince = 0;

  /** Every lingerer, ascending. */
  list(ctx: Pick<TickContext, 'world'>): EntityId[] {
    return ctx.world.entities.with(C.Lingering);
  }

  /** `CreatureDied` of a dwarf, while 10 still holds it: keep who it was and where its places are. */
  died(event: GameEvent, ctx: TickContext, title?: TitleName): void {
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
      ...(title === undefined ? {} : { title }),
      traits: (entities.get(id, C.Personality)?.traits ?? []).flatMap((t) => traits.byIndex(t)?.id ?? []),
      places: [
        ...(work === undefined ? [] : [{ kind: 'work' as const, tile: work, buildingId: shop }]),
        ...(bed < 0 ? [] : [{ kind: 'bed' as const, tile: bed }]),
        { kind: 'death', tile },
      ],
      ...wishFacts(ctx, id),
    });
  }

  /** `CorpseCreated`: the body to watch, of its death or of the fall of what a bone-caller made of it. */
  corpse(corpseId: EntityId, dwarfId: EntityId, ctx: TickContext): void {
    const dead = this.unlaid.find((d) => d.dwarfId === dwarfId);
    if (dead !== undefined) dead.corpseId = corpseId;
    for (const id of this.list(ctx)) {
      const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
      if (l.dwarfId === dwarfId) ctx.world.entities.add(id, C.Lingering, { ...l, corpseId });
    }
  }

  /** `ItemDestroyed`: what took the body of one of these dead, for the words of its view. */
  bodyGone(itemId: EntityId, reason: string, ctx: TickContext): void {
    const bodyLost = LOST_TO[reason];
    if (bodyLost === undefined) return;
    const dead = this.unlaid.find((d) => d.corpseId === itemId);
    if (dead !== undefined) dead.bodyLost = bodyLost;
    for (const id of this.list(ctx)) {
      const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
      if (l.corpseId === itemId) ctx.world.entities.add(id, C.Lingering, { ...l, bodyLost });
    }
  }

  /** `Buried`: a coffin or a slab always lets it go, at the next sunrise. One whose wish is granted goes by its wish, and one whose kin came for it, or sat up with it (`laid` false), goes home (28 § Kin). */
  buried(dwarfId: EntityId, ctx: TickContext, by: 'grave' | 'kin' = 'grave', laid = true): void {
    if (laid) this.unlaid = this.unlaid.filter((d) => d.dwarfId !== dwarfId);
    for (const id of this.list(ctx)) {
      const l = ctx.world.entities.get(id, C.Lingering) as Lingering;
      if (l.dwarfId === dwarfId && l.atRest === undefined) ctx.world.entities.add(id, C.Lingering, { ...l, atRest: by });
    }
  }

  /** The wish granted: it goes at the next sunrise. A grave dug the same day changes nothing. */
  private grant(ctx: TickContext, id: EntityId, l: Lingering, granted: string): void {
    ctx.world.entities.add(id, C.Lingering, { ...l, atRest: 'wish', granted });
  }

  /** The lingerers that still wait for `wish`. */
  private waiting(ctx: TickContext, ...wishes: string[]): [EntityId, Lingering][] {
    return this.list(ctx).map((id): [EntityId, Lingering] => [id, ctx.world.entities.get(id, C.Lingering) as Lingering])
      .filter(([, l]) => l.atRest === undefined && wishes.includes(l.wish));
  }

  /** `CreatureDied`: the fortress killed one of its killer's kind; or the one it waits for is dead, and a grave must do. */
  creatureDied(event: GameEvent, ctx: TickContext): void {
    for (const [id, l] of this.waiting(ctx, 'my_killer')) {
      if (event['species'] !== l.killerSpecies || !BY_A_BLOW.has(event['cause']) || event['faction'] === 'fortress' || !ofTheHall(ctx, event)) continue;
      this.grant(ctx, id, l, ctx.registry.table<{ id: string }>('creatures').byIndex(l.killerSpecies as number)?.id ?? '');
    }
    for (const [id, l] of this.waiting(ctx, 'my_friend', 'my_grudge')) {
      if (l.wishDwarf !== event['id']) continue;
      const { wishDwarf: _dwarf, wishName: _name, ...rest } = l;
      ctx.world.entities.add(id, C.Lingering, { ...rest, wish: GRAVE_WISH });
      this.quietSince = ctx.tick;
      ctx.emit({ type: 'WishChanged', id, dwarfId: l.dwarfId, name: ctx.world.entities.get(id, C.Creature)?.name ?? '', wish: GRAVE_WISH });
    }
  }

  /** `ItemCrafted`: a masterwork of its craft. */
  crafted(event: GameEvent, ctx: TickContext): void {
    if (event['quality'] !== MASTERWORK) return;
    for (const [id, l] of this.waiting(ctx, 'my_work')) {
      const skill = ctx.registry.table<{ id: string }>('skills').byIndex(l.wishSkill ?? 0)?.id;
      const recipe = ctx.registry.table<{ id: string; skill: string | null }>('recipes').byId(String(event['recipeId']));
      const item = ctx.world.entities.get(event['itemId'] as EntityId, C.Item);
      if (skill === undefined || recipe?.skill !== skill || item === undefined) continue;
      this.grant(ctx, id, l, ctx.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '');
    }
  }

  /** The lingerer that stands now and waits for this dwarf to come. */
  callFor(ctx: TickContext, id: EntityId): [EntityId, Lingering] | undefined {
    return this.waiting(ctx, 'my_friend', 'my_grudge').find(([lingerer, l]) => l.wishDwarf === id && ctx.world.entities.has(lingerer, C.Position));
  }

  /** The dwarves waited for by a lingerer that stands now. */
  awaited(ctx: TickContext): EntityId[] {
    return this.waiting(ctx, 'my_friend', 'my_grudge').filter(([id]) => ctx.world.entities.has(id, C.Position)).map(([, l]) => l.wishDwarf ?? 0);
  }

  /**
   * Step 8 of behavior selection, and step 5 for a soldier that only trains: the dwarf a wish waits for goes to
   * sit at the haunt while the lingerer stands there, under a `calm` alert. Returns whether it set out.
   */
  visit(ctx: TickContext, id: EntityId, b: Brain, allowed: ((tile: TileIndex) => boolean) | undefined, activities: Activities): boolean {
    if (this.list(ctx).length === 0) return false;
    const call = this.callFor(ctx, id);
    if (call === undefined || !calm(ctx) || activities.isBlocked(id, 'comfort', ctx.tick)) return false;
    const movement = ctx.world.services.movement;
    const from = movement?.tileOf(id) ?? -1;
    const at = movement?.tileOf(call[0]) ?? -1;
    if (from < 0 || at < 0) return false;
    const map = ctx.world.map;
    const sides = [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([dx, dy]) => map.offset(at, dx as number, dy as number, 0));
    const target = sides.find((t) => t >= 0 && (allowed === undefined || allowed(t)) && ctx.readers.pathing.passable(t, 'walker') && ctx.readers.pathing.reachable(from, t, 'walker'));
    if (target === undefined) return false;
    activities.startVisit(id, b, call[1].dwarfId, target);
    return true;
  }

  /** The visit's hour by the haunt is over: the wish is granted. Returns false for a visit to a grave. */
  satWith(ctx: TickContext, id: EntityId, dwarfId: EntityId, tile: TileIndex): boolean {
    const call = this.waiting(ctx, 'my_friend', 'my_grudge').find(([, l]) => l.dwarfId === dwarfId && l.wishDwarf === id);
    if (call === undefined) return false;
    const [lingerer, l] = call;
    if (l.wish === 'my_grudge') spendDrink(ctx, POURED_OUT);
    ctx.emit({ type: 'SatWithTheDead', id, dwarfId, name: ctx.world.entities.get(lingerer, C.Creature)?.name ?? '', tile });
    this.grant(ctx, lingerer, l, ctx.world.entities.get(id, C.Creature)?.name ?? '');
    return true;
  }

  /** `keeps_watch`: the lingerers that spot for 18 § Stealth now. */
  watch(ctx: Pick<TickContext, 'world' | 'registry'>): EntityId[] {
    return this.list(ctx).filter((id) => ctx.world.entities.has(id, C.Position) &&
      keepsHabit(ctx.registry, ctx.world.entities.get(id, C.Lingering) as Lingering, ctx.world.calendar.tick, 'keeps_watch'));
  }

  /** The dead dwarf whose body this is, while it lingers or may; null for any other. */
  fallen(ctx: Pick<TickContext, 'world' | 'registry'>, corpseId: EntityId): Fallen | null {
    const { entities } = ctx.world;
    if (corpseId === 0) return null;
    for (const lingererId of this.list(ctx)) {
      const l = entities.get(lingererId, C.Lingering) as Lingering;
      if (l.corpseId === corpseId) return { ...l, sex: entities.get(lingererId, C.Creature)?.sex ?? 0, lingererId };
    }
    const dead = this.unlaid.find((d) => d.corpseId === corpseId);
    if (dead === undefined) return null;
    const { killerSpecies, ...rest } = dead;
    const creatures = ctx.registry.table<{ id: string }>('creatures');
    return { ...rest, ...(killerSpecies === undefined || !creatures.has(killerSpecies) ? {} : { killerSpecies: creatures.index(killerSpecies) }), lingererId: 0 };
  }

  /** The body of a dead dwarf that lingers or may; `lost` when nothing is known of it. */
  bodyState(ctx: Pick<TickContext, 'world' | 'readers'>, dwarfId: EntityId): BodyState {
    if (raised(ctx, dwarfId)) return 'walking';
    const entities = ctx.world.entities;
    const lingerer = this.list(ctx).map((id) => entities.get(id, C.Lingering) as Lingering).find((l) => l.dwarfId === dwarfId);
    const corpseId = lingerer?.corpseId ?? this.unlaid.find((d) => d.dwarfId === dwarfId)?.corpseId ?? 0;
    return corpseId !== 0 && entities.alive(corpseId) && entities.has(corpseId, C.Corpse) ? 'present' : 'lost';
  }

  /** `HourPassed`. Costs nothing in a fortress with no dead to think of. */
  hour(ctx: TickContext, hour: number, dwarves: readonly EntityId[]): void {
    const ids = this.list(ctx);
    if (ids.length === 0) this.quietSince = 0;
    if (ids.length === 0 && this.unlaid.length === 0) return;
    const day = daylight(ctx);
    if (day === null) return;
    const [rise, set] = day;
    if (hour >= rise && hour < set) {
      for (const id of ids) this.leaveForTheDay(ctx, id, hour === rise);
      if (hour === rise && calm(ctx)) this.weekOver(ctx);
      return;
    }
    if (hour === set) {
      for (const id of ids) this.appear(ctx, id);
      this.newcomers(ctx);
    }
    // Raised in the night, it is gone from its haunt within the hour.
    for (const id of ids) if (this.bodyState(ctx, (ctx.world.entities.get(id, C.Lingering) as Lingering).dwarfId) === 'walking') this.hide(ctx, id);
    // Its tile walled, built over or flooded in the night: it stands elsewhere, as at sunset.
    for (const id of ids) this.giveWay(ctx, id);
    if (hour === 0) for (const id of ids) keepHabit(ctx, id, dwarves);
    const last = lastOf(dwarves);
    const companion = last === 0 ? 0 : companionOf(ctx, this.list(ctx), last);
    if (companion !== 0) sitWithTheLast(ctx, companion, last);
    for (const id of this.list(ctx)) this.sightings(ctx, id, dwarves);
  }

  /** § Mourning, The Night of Names: each that stands tonight comes to the hearth, on a tile the living leave free. */
  hearNames(ctx: TickContext, free: () => TileIndex): void {
    for (const id of this.list(ctx)) {
      if (!ctx.world.entities.has(id, C.Position)) continue;
      const tile = free();
      if (tile < 0) return;
      ctx.world.services.movement?.teleport(id, tile);
      ctx.world.entities.add(id, C.Lingering, { ...(ctx.world.entities.get(id, C.Lingering) as Lingering), seek: { kind: 'names', tile } });
    }
  }

  /** The names of those at the hearth who are not read out: no grave holds them. */
  unnamed(ctx: TickContext): string[] {
    const entities = ctx.world.entities;
    return this.list(ctx).filter((id) => {
      const l = entities.get(id, C.Lingering) as Lingering;
      return l.seek?.kind === 'names' && l.atRest !== 'grave' && entities.has(id, C.Position);
    }).map((id) => entities.get(id, C.Creature)?.name ?? '');
  }

  /** The line of the week. A save from before it has no tick: the week begins now. */
  private weekOver(ctx: TickContext): void {
    const ids = this.list(ctx);
    if (ids.length === 0) return;
    const told = ids.map((id) => ctx.world.entities.get(id, C.Lingering)?.toldTick ?? 0);
    if (this.quietSince === 0 || lineOfTheWeek(ctx, ids, Math.max(this.quietSince, ...told))) this.quietSince = ctx.tick;
  }

  /** At sunrise it is gone from sight; one laid to rest is gone for good (one laid to rest by day stands a last night first). */
  private leaveForTheDay(ctx: TickContext, id: EntityId, sunrise: boolean): void {
    const { entities, services } = ctx.world;
    const l = entities.get(id, C.Lingering) as Lingering;
    const at = services.movement?.tileOf(id) ?? -1;
    if (l.atRest !== undefined && (sunrise || at >= 0)) {
      this.quietSince = ctx.tick;
      ctx.emit({ type: 'LaidToRest', id, dwarfId: l.dwarfId, name: entities.get(id, C.Creature)?.name ?? '', by: l.atRest, wish: l.wish,
        days: Math.ceil((ctx.tick - l.since) / TICKS_PER_DAY), tile: at >= 0 ? at : (l.seek?.tile ?? l.places[l.haunt]?.tile ?? -1),
        ...(l.atRest === 'wish' && l.granted !== undefined ? { what: l.granted } : {}) });
      if (at >= 0) services.spatial?.remove(id, at);
      entities.destroy(id);
      return;
    }
    this.hide(ctx, id);
    if (l.tonight !== undefined || l.company !== undefined) {
      const { tonight: _tonight, company: _company, ...rest } = l;
      entities.add(id, C.Lingering, rest);
    }
  }

  /** It loses its place on the map; the creature stays. */
  private hide(ctx: TickContext, id: EntityId): void {
    const { entities, services } = ctx.world;
    const at = services.movement?.tileOf(id) ?? -1;
    if (at < 0) return;
    services.movement?.stopWalking(id);
    services.spatial?.remove(id, at);
    entities.remove(id, C.Position);
  }

  /** At sunset it stands at its haunt, or near it, or at its next place; else it is not seen tonight. */
  private appear(ctx: TickContext, id: EntityId, first = false): void {
    const { seek: _seek, ...l } = ctx.world.entities.get(id, C.Lingering) as Lingering;
    if (this.bodyState(ctx, l.dwarfId) === 'walking') return;
    // Its habit's nights are over: it stands by what it wishes for.
    const seek = seekOf(ctx, id, l);
    if (seek !== null) {
      ctx.world.entities.add(id, C.Lingering, { ...l, seek });
      ctx.world.services.movement?.teleport(id, seek.tile);
      return;
    }
    if (_seek !== undefined) ctx.world.entities.add(id, C.Lingering, l);
    const from = l.haunt + (!first && keepsHabit(ctx.registry, l, ctx.tick, WALKS) ? 1 : 0);
    for (let k = 0; k < l.places.length; k += 1) {
      const haunt = (from + k) % l.places.length;
      const tile = this.standNear(ctx, id, (l.places[haunt] as LingerPlace).tile);
      if (tile < 0) continue;
      if (haunt !== l.haunt) ctx.world.entities.add(id, C.Lingering, { ...l, haunt });
      ctx.world.services.movement?.teleport(id, tile);
      return;
    }
  }

  /** Within the hour it leaves a tile that can no longer be stood on, for its haunt or the place after it; with none it is not seen for the rest of the night. */
  private giveWay(ctx: TickContext, id: EntityId): void {
    const at = ctx.world.services.movement?.tileOf(id) ?? -1;
    if (at < 0 || ctx.readers.pathing.passable(at, 'walker')) return;
    this.hide(ctx, id);
    this.appear(ctx, id, true);
  }

  /** The tile, or the nearest seen one within `HAUNT_SHIFT` on its level that can be stood on, one without another lingerer first (then the nearest, then the lowest index); -1 for none. */
  private standNear(ctx: TickContext, id: EntityId, tile: TileIndex): TileIndex {
    const map = ctx.world.map;
    const stands = (t: TileIndex): boolean => t >= 0 && ctx.readers.pathing.passable(t, 'walker');
    const others = new Set(this.list(ctx).filter((other) => other !== id).map((other) => ctx.world.services.movement?.tileOf(other) ?? -1));
    const near = stands(tile) ? [tile] : [];
    for (let r = 1; r <= HAUNT_SHIFT; r += 1) {
      // Two of one haunt stand side by side.
      const free = near.find((t) => !others.has(t));
      if (free !== undefined) return free;
      for (let dy = -r; dy <= r; dy += 1) for (let dx = -r; dx <= r; dx += 1) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const t = map.offset(tile, dx, dy, 0);
        if (stands(t) && map.hasFlag(t, TileFlag.Discovered)) near.push(t);
      }
    }
    return near.find((t) => !others.has(t)) ?? near[0] ?? -1;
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
      // 11 § Where one of us fell: the days nobody is sent for him, by the hall's own rule, do not count.
      const place = body === 'present' && ctx.readers.has('11') ? ctx.readers.of<JobsReader>('11').deathPlaces().find((p) => p.id === dead.dwarfId) : undefined;
      if (place?.waits === true && place.how !== 'leave') dead.held = ctx.tick;
      if (body === 'walking' || (body === 'present' && ctx.tick - (dead.held ?? dead.diedTick) <= UNBURIED_DAYS * TICKS_PER_DAY)) continue;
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
      dwarfId: dead.dwarfId, corpseId: dead.corpseId ?? 0, ...(dead.bodyLost === undefined ? {} : { bodyLost: dead.bodyLost }),
      traits: dead.traits.filter((t) => traits.has(t)).map((t) => traits.index(t)),
      profession: dead.profession, ...(dead.title === undefined ? {} : { title: dead.title }), diedTick: dead.diedTick, cause: dead.cause,
      ...(dead.killerName === undefined ? {} : { killerName: dead.killerName }),
      ...(dead.killerSpecies === undefined || !creatures.has(dead.killerSpecies) ? {} : { killerSpecies: creatures.index(dead.killerSpecies) }),
      places: dead.places.map((p) => ({ ...p })), haunt: 0, ...wishOf(ctx, dead), since: ctx.tick,
    };
    entities.add(id, C.Lingering, lingering);
    this.appear(ctx, id, true);
    const lies = body === 'present' && ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').tileOf(lingering.corpseId) : -1;
    this.quietSince = ctx.tick;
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
      if (first) this.quietSince = ctx.tick;
      ctx.emit({ type: 'LingererSeen', id, dwarfId: l.dwarfId, byId, name, tile: at, first });
      first = false;
    }
    if (tonight.length !== (l.tonight ?? []).length) entities.add(id, C.Lingering, { ...l, seen: true, tonight });
  }

  serialize(): UnlaidDead[] {
    return this.unlaid.map((d) => ({ ...d, traits: d.traits.slice(), places: d.places.map((p) => ({ ...p })), ...(d.friends === undefined ? {} : { friends: d.friends.slice() }) }));
  }

  restore(unlaid: readonly UnlaidDead[]): void {
    this.unlaid = unlaid.map((d) => ({ ...d, traits: d.traits.slice(), places: d.places.map((p) => ({ ...p })) }));
  }
}
