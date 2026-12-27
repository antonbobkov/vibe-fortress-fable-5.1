/** `15` Happiness and morale: thoughts, hourly mood, hall spirit, and daily sulks. */
import authoredThoughts from '@content/thoughts.json';
import { C, type ActiveThought, type Mood } from '@core/components';
import { ATTRIBUTE_BASELINE, DAYS_PER_SEASON, QUALITY_TIER_COUNT, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type ThoughtSource, type TickContext, type WorldLike } from '@core/system';
import type { EntityId, MoodTier } from '@core/types';
import { likesItem, type DwarvesReader } from '@systems/dwarves';
import type { BuildingsReader } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { artifactEffects, borneArtEffects, itemEffect } from '@systems/items/item-effects';
import { TileFlag } from '@core/map3d';
import { currentValue, moodValue, productivity, tierOf } from './mood';
import { baseValue, eventPredicate, eventTargets, griefFactor, personalityBase, personalityMultiplier, thoughtDetail, triggerEvent, worldPredicate, type ThoughtDef } from './thoughts';
import { NEED_PRESSURE_THOUGHTS, standingThoughts } from './standing';
import { advanceSulkCounter, doSulk, sulkKind } from './sulks';
import type { MoraleReader, ThoughtView } from './reader';
import type { LabStink, MoraleStateV1 } from './state';
import { LAB_STINK_TILES } from './constants';

export * from './mood';
export * from './thoughts';
export { advanceSulkCounter, sulkKind, doSulk } from './sulks';
export { NEED_PRESSURE_THOUGHTS } from './standing';
export type { MoraleReader, ThoughtView } from './reader';

export const MORALE_ID = '15';
const AUTHORED = authoredThoughts as ThoughtDef[];
const SUBSCRIBES = Array.from(new Set<EventType>([
  'HourPassed', 'DayPassed', 'Slept', 'RoomQualityChanged', 'MasterworkCreated', 'ArtifactGained', 'ArtifactLost', 'JobCompleted',
  ...AUTHORED.map(triggerEvent).filter((e): e is EventType => e !== null),
]));
const FRIEND_DIED = 'friend_died';
const SOURCE_IDS = new Set(['friend_died', 'pet_died', 'buried_friend', 'memorial_placed',
  // 10 § The lingering: a friend of the dead sees and grieves otherwise than the rest.
  'saw_a_lingerer', 'saw_my_friend_again', 'friend_at_rest',
  // Its habits touch those near it.
  'talked_at_the_dead', 'slept_by_the_dead', 'heard_the_door', 'heard_weeping']);
/** 15 § Thoughts, Wyrmtongue keeps out the cold. */
const WYRMTONGUE_THOUGHT = 'ate_wyrmtongue';
const BITTER_COLD_THOUGHT = 'bitter_cold';
/** 15 § Likes: a relic's glad thought and a masterwork's. */
const GLAD_OF_RELIC = 'glad_of_relic';
const GLAD_OF_MASTERWORK = 'glad_of_masterwork';
/** 15 § Likes: a liked piece of furniture in the sleeper's own bedroom, and the liked table of a meal. */
const SLEPT_NEAR_LIKED = 'slept_near_liked';
const ATE_AT_LIKED_TABLE = 'ate_at_liked_table';
/** The seasons and the spans of `admired_days` count apart in `statueSeen`. */
const ADMIRED_DAYS_FROM = 1_000_000;
/** The thoughts given by the system's own passes, not by the table's event predicates. */
const OWN_PASS = new Set(['saw_sunlight', 'admired_statue', 'lab_stink', GLAD_OF_RELIC, GLAD_OF_MASTERWORK, SLEPT_NEAR_LIKED, ATE_AT_LIKED_TABLE,
  'saw_likeness', 'dined_like_a_king', 'stared_at']);
/** 14's tag of a table a dwarf eats at. */
const EAT_AT_TAG = 'eat_at';
/** Masterwork, the best of the quality tiers. */
const MASTERWORK = QUALITY_TIER_COUNT - 1;
/** 15 § Likes: the job that stores an item, whose completion brings it into a stockpile. */
const HAUL_JOB = 'haul_to_stockpile';

export class MoraleSystem extends BaseSystem<MoraleStateV1> {
  readonly id = MORALE_ID;
  readonly order = 15;
  override readonly subscribes: readonly EventType[] = SUBSCRIBES;
  private world: WorldLike | null = null;
  private rng: RngStream | null = null;
  private definitions = new Map<string, ThoughtDef>();
  /** The rows an event can give a thought by ({@link triggerEvent}), in the table's order: most events, a caravan's hundreds of goods among them, have none. */
  private byEvent = new Map<string, ThoughtDef[]>();
  private indices = new Map<string, number>();
  /** {@link indices} the other way round, for the views. */
  private idOf = new Map<number, string>();
  private sources: readonly ThoughtSource[] = [];
  private readerRef: MoraleReader | null = null;
  private spirit = 55;
  private spiritTier: MoodTier = 2;
  private hourDue = false;
  /** An `HourPassed` waits: the next recompute counts each Miserable dwarf's hour (15 § Sulks). */
  private hourPassed = false;
  private dayDue = false;
  private firstTick = true;
  private lastHearthTier = 0;
  readonly floorSleepers = new Set<EntityId>();
  readonly dayOffUntil = new Map<EntityId, number>();
  readonly sunlightSeen = new Set<EntityId>();
  readonly statueSeen = new Set<string>();
  /** 25 § Draughts, `lab_stink`: laboratories that spoiled a batch today, until the day's end. */
  readonly stinks: LabStink[] = [];
  /** 15 § Likes: the masterworks and relics already come into the fortress, made or first stored. */
  readonly welcomed = new Set<EntityId>();

  override init(ctx: InitContext): void {
    this.world = ctx.world;
    this.rng = ctx.rng;
    const table = ctx.registry.table<ThoughtDef>('thoughts');
    this.definitions = new Map(table.ids().map((id) => [id, table.byId(id) as ThoughtDef]));
    this.byEvent = new Map();
    for (const def of Array.from(this.definitions.values())) {
      const type = triggerEvent(def);
      if (type !== null) this.byEvent.set(type, [...(this.byEvent.get(type) ?? []), def]);
    }
    this.indices = new Map(table.ids().map((id) => [id, table.index(id)]));
    this.idOf = new Map(Array.from(this.indices, ([id, index]) => [index, id]));
    this.sources = ((ctx.register as unknown as { thoughtSources?: readonly ThoughtSource[] }).thoughtSources ?? []).slice();
    const entities = ctx.world.entities;
    const defs = this.definitions;
    this.readerRef = {
      mood: (id) => entities.get(id, C.Mood)?.value ?? 55,
      tier: (id) => entities.get(id, C.Mood)?.tier ?? 2,
      productivity: (id) => productivity(entities.get(id, C.Mood)?.tier ?? 2),
      thoughts: (id) => this.views(id, ctx.world.calendar.tick),
      hallSpirit: () => this.spirit,
      hallSpiritTier: () => this.spiritTier,
      mourned: (id) => this.griefs(id, ctx.world.calendar.tick).map((thought) => thought.subject ?? 0),
      def: (id) => defs.get(id),
      dayOff: (id) => (this.dayOffUntil.get(id) ?? 0) > ctx.world.calendar.tick,
    };
    ctx.register.panel({ id: 'mood', title: 'Mood', hotkey: 'e' });
    ctx.register.inspector('creature', { id: 'mood', order: 15 });
    ctx.register.announcement('SulkHappened', { severity: 'note', stringKey: 'announce.sulk', keyField: 'kind', oneOf: { field: 'kind', values: ['day_off', 'argue', 'weep'] } });
    ctx.register.announcement('SulkHappened', { severity: 'alert', stringKey: 'announce.sulk_break', oneOf: { field: 'kind', values: ['break'] } });
    ctx.register.announcement('MoodTierChanged', { severity: 'note', stringKey: 'announce.mood_tier', oneOf: { field: 'to', values: [0] } });
    ctx.register.announcement('ThoughtGained', { severity: 'note', stringKey: 'announce.thought' });
  }

  private views(id: EntityId, tick: number): ThoughtView[] {
    const thoughts = this.world?.entities.get(id, C.Mood)?.thoughts ?? [];
    const table = this.definitions;
    return thoughts.flatMap((thought) => {
      const name = this.idOf.get(thought.thought);
      const def = name === undefined ? undefined : table.get(name);
      if (def === undefined) return [];
      const value = currentValue(thought, def, tick);
      if (value === 0) return [];
      const remainingHours = def.hours === null ? null : Math.max(0, def.hours - (tick - thought.startTick) / TICKS_PER_HOUR);
      // A thought's detail fills its text's word: "Smells of smoked {meat}." (`smelled_smokehouse`).
      const text = thought.detail === undefined ? def.text : def.text.replaceAll(/\{[a-z]+\}/g, thought.detail);
      return [{ id: def.id, text, value, remainingHours }];
    }).sort((a, b) => Math.abs(b.value) - Math.abs(a.value) || a.id.localeCompare(b.id));
  }

  override reader(): MoraleReader {
    if (this.readerRef === null) throw new Error('15 morale: reader before init');
    return this.readerRef;
  }

  private ensure(id: EntityId): Mood {
    const entities = (this.world as WorldLike).entities;
    const mood = entities.get(id, C.Mood);
    if (mood !== undefined) return mood;
    const fresh: Mood = { value: 55, tier: 2, thoughts: [], sulkCounterDays: 0 };
    entities.add(id, C.Mood, fresh);
    return fresh;
  }

  private give(id: EntityId, def: ThoughtDef, ctx: TickContext, event?: GameEvent, detail?: string): void {
    const subject = def.id === FRIEND_DIED ? Number(event?.['id'] ?? 0) : 0;
    const entities = ctx.world.entities;
    if (!entities.alive(id) || !entities.has(id, C.Brain)) return;
    const mood = this.ensure(id);
    const traits = entities.get(id, C.Personality)?.traits ?? [];
    let value = baseValue(def, event) * personalityMultiplier(ctx.registry, traits, def, baseValue(def, event)) *
      griefFactor(def, baseValue(def, event), entities.get(id, C.Attributes)?.wil ?? ATTRIBUTE_BASELINE);
    // 25 § Enchantments in combat: an artifact the dwarf bears keeps a thought off it, or makes one weigh more.
    for (const e of borneArtEffects(entities, ctx.registry, id)) {
      if (e.thoughts?.includes(def.id) !== true) continue;
      if (e.kind === 'thought_block') return;
      if (e.kind === 'thought_percent') value = (value * (100 + e.value)) / 100;
    }
    if (value === 0) return;
    const index = this.indices.get(def.id);
    if (index === undefined) return;
    // 15 § Thoughts: wyrmtongue keeps out the cold. A dwarf who holds `ate_wyrmtongue` is not given
    // `bitter_cold`, and one it holds goes when `ate_wyrmtongue` is added.
    const warm = this.definitions.get(WYRMTONGUE_THOUGHT);
    if (def.id === BITTER_COLD_THOUGHT && warm !== undefined && this.holds(id, warm, ctx.tick)) return;
    const cold = def.id === WYRMTONGUE_THOUGHT ? this.indices.get(BITTER_COLD_THOUGHT) : undefined;
    const thoughts = mood.thoughts.filter((thought) => thought.thought !== cold &&
      (thought.thought !== index || currentValue(thought, def, ctx.tick) !== 0));
    const owned = thoughts.filter((thought) => thought.thought === index);
    if (owned.length >= def.cap) {
      const oldest = owned[0] as ActiveThought;
      thoughts.splice(thoughts.indexOf(oldest), 1);
    }
    thoughts.push({ thought: index, startTick: ctx.tick, baseValue: value, ...(detail === undefined ? {} : { detail }), ...(subject === 0 ? {} : { subject }) });
    entities.add(id, C.Mood, { ...mood, thoughts });
    if (def.announce) ctx.emit({ type: 'ThoughtGained', id, thoughtId: def.id, value, ...(detail === undefined ? {} : { detail }) });
  }

  /** The dwarf's `friend_died` thoughts that have not run out, the oldest first. */
  private griefs(id: EntityId, tick: number): ActiveThought[] {
    const def = this.definitions.get(FRIEND_DIED);
    const index = this.indices.get(FRIEND_DIED);
    if (def === undefined) return [];
    return (this.world?.entities.get(id, C.Mood)?.thoughts ?? []).filter((t) => t.thought === index && currentValue(t, def, tick) !== 0);
  }

  /**
   * 15 § Grief and burial, Sitting with the dead: the hours left of the visitor's grief for this dead
   * are halved, rounded down. A grief that names nobody (an older save's) is this one when it is the only one.
   */
  private easeGrief(id: EntityId, dead: EntityId, ctx: TickContext): void {
    const hours = this.definitions.get(FRIEND_DIED)?.hours ?? null;
    const mood = ctx.world.entities.get(id, C.Mood);
    if (mood === undefined || hours === null) return;
    const griefs = this.griefs(id, ctx.tick);
    const grief = griefs.find((t) => t.subject === dead) ?? (griefs.length === 1 && griefs[0]?.subject === undefined ? griefs[0] : undefined);
    if (grief === undefined) return;
    const left = Math.floor((hours - (ctx.tick - grief.startTick) / TICKS_PER_HOUR) / 2);
    const eased: ActiveThought = { ...grief, startTick: ctx.tick - (hours - left) * TICKS_PER_HOUR };
    ctx.world.entities.add(id, C.Mood, { ...mood, thoughts: mood.thoughts.map((t) => (t === grief ? eased : t)) });
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    if (event.type === 'SatWithTheDead') this.easeGrief(event['id'] as EntityId, event['dwarfId'] as EntityId, ctx);
    if (event.type === 'HourPassed') { this.hourDue = true; this.hourPassed = true; }
    if (event.type === 'DayPassed') this.dayDue = true;
    if (event.type === 'Buried' && !ctx.readers.of<ItemsReader>('13').unburiedDead(ctx.tick)) this.hourDue = true;
    if (event.type === 'Slept') {
      const id = event['id'];
      if (typeof id === 'number') {
        if (event['onFloor'] === true) this.floorSleepers.add(id);
        else this.floorSleepers.delete(id);
      }
    }
    if (event.type === 'ItemCrafted') this.spoiledBatch(event, ctx);
    if (event.type === 'EntitiesMoved') this.movementThoughts(event, ctx);
    if (event.type === 'MasterworkCreated' && Number(event['itemId'] ?? 0) !== 0) this.arrived(Number(event['itemId']), ctx);
    if (event.type === 'ArtifactGained') this.arrived(Number(event['itemId']), ctx);
    if (event.type === 'JobCompleted' && event['jobType'] === HAUL_JOB) this.stored(Number(event['target'] ?? 0), ctx);
    if (event.type === 'Slept' && event['ownBed'] === true && event['onFloor'] !== true) this.sleptNearLiked(Number(event['id']), ctx);
    if (event.type === 'MealEaten' && event['atTable'] === true && Number(event['seat'] ?? 0) !== 0) {
      this.ateAtLikedTable(Number(event['id']), Number(event['seat']), ctx);
      this.ateAtPieces(Number(event['id']), Number(event['seat']), ctx);
    }
    let resolved = event;
    if (event.type === 'RoomQualityChanged') {
      const buildings = ctx.readers.of<BuildingsReader>('14');
      const zoneId = Number(event['zoneId']);
      if (buildings.zone(zoneId)?.type === 'hearth_hall' || buildings.hearthHallZone() === zoneId) {
        resolved = { ...event, roomType: 'hearth_hall', oldTier: this.lastHearthTier };
        this.lastHearthTier = Number(event['tier']);
      }
    }
    const sourceMatches = new Map<string, EntityId[]>();
    for (const source of this.sources) if (source.on.includes(event.type)) for (const raw of source.trigger(event, ctx)) {
      const match = raw as { thoughtId?: string; id?: number };
      if (typeof match.thoughtId !== 'string' || typeof match.id !== 'number') continue;
      const list = sourceMatches.get(match.thoughtId) ?? [];
      list.push(match.id);
      sourceMatches.set(match.thoughtId, list);
    }
    for (const def of this.byEvent.get(event.type) ?? []) {
      if (OWN_PASS.has(def.id)) continue;
      if (!eventPredicate(def, resolved, ctx.registry)) continue;
      const targets = SOURCE_IDS.has(def.id) ? (sourceMatches.get(def.id) ?? []) : eventTargets(def, resolved, ctx);
      const detail = targets.length === 0 ? undefined : thoughtDetail(def, resolved, ctx);
      for (const id of targets) {
        // `saw_wisp`: at most once a day, so a dwarf who still holds it does not see another.
        if (def.id === 'saw_wisp' && this.holds(id, def, ctx.tick)) continue;
        if (worldPredicate(def, resolved, ctx, id)) this.give(id, def, ctx, resolved, detail);
      }
    }
  }

  /** 15 § Likes: a hauled item that now lies in a stockpile (or in a container in one) is first stored. */
  private stored(itemId: EntityId, ctx: TickContext): void {
    if (itemId === 0 || this.welcomed.has(itemId) || !ctx.readers.has('13')) return;
    const items = ctx.readers.of<ItemsReader>('13');
    const tile = items.tileOf(itemId);
    if (tile >= 0 && items.stockpileAt(tile) !== 0) this.arrived(itemId, ctx);
  }

  /**
   * 15 § Likes: a masterwork, or a named relic, comes into the fortress (made in it, or first stored):
   * once an item, every fortress dwarf who likes its type or material is glad of it.
   */
  private arrived(itemId: EntityId, ctx: TickContext): void {
    const item = ctx.world.entities.get(itemId, C.Item);
    if (item === undefined || this.welcomed.has(itemId)) return;
    // A relic is a masterwork with a name, or an artifact; a stranger's skull and a revenant's axe have names, and are neither.
    if (item.quality !== MASTERWORK && item.art === undefined) return;
    const relic = item.name !== undefined;
    this.welcomed.add(itemId);
    const def = this.definitions.get(relic ? GLAD_OF_RELIC : GLAD_OF_MASTERWORK);
    if (def === undefined) return;
    let detail: string | undefined;
    for (const id of ctx.readers.of<DwarvesReader>('10').list()) {
      const likes = ctx.world.entities.get(id, C.Personality)?.likes ?? [];
      if (!likesItem(ctx.registry, likes, item.type, item.material)) continue;
      detail ??= relic ? item.name : itemWords(ctx, item.type, item.material);
      this.give(id, def, ctx, undefined, detail);
    }
  }

  /**
   * 15 § Likes: a dwarf who slept in its own bedroom is glad of the first piece of furniture there
   * (by id) of a liked type or material, or of an item the piece holds; one thought, naming it.
   */
  private sleptNearLiked(id: EntityId, ctx: TickContext): void {
    const def = this.definitions.get(SLEPT_NEAR_LIKED);
    const likes = ctx.world.entities.get(id, C.Personality)?.likes ?? [];
    if (def === undefined || likes.length === 0 || !ctx.readers.has('14')) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const room = buildings.zone(buildings.bedroomOf(id));
    if (room === undefined) return;
    const pieces = new Set<EntityId>();
    for (const t of room.tiles) {
      const b = buildings.at(t);
      if (b !== 0) pieces.add(b);
    }
    for (const b of Array.from(pieces).sort((x, y) => x - y)) {
      const view = buildings.get(b);
      if (view?.state !== 'built') continue;
      const words = likedPiece(ctx, likes, view.itemId, view.material, view.typeId) ??
        buildings.held(b).map((held) => likedPiece(ctx, likes, held)).find((w) => w !== undefined);
      if (words !== undefined) { this.give(id, def, ctx, undefined, words); return; }
    }
  }

  /** 15 § Likes: a dwarf who ate at a seat is glad of a table beside it (the first by id) of a liked type or material. */
  private ateAtLikedTable(id: EntityId, seat: EntityId, ctx: TickContext): void {
    const def = this.definitions.get(ATE_AT_LIKED_TABLE);
    const likes = ctx.world.entities.get(id, C.Personality)?.likes ?? [];
    if (def === undefined || likes.length === 0 || !ctx.readers.has('14')) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    for (const b of this.tablesBeside(seat, ctx)) {
      const view = buildings.get(b);
      const words = view === undefined ? undefined : likedPiece(ctx, likes, view.itemId, view.material, view.typeId);
      if (words !== undefined) { this.give(id, def, ctx, undefined, words); return; }
    }
  }

  /** The built tables beside a chair, ascending. */
  private tablesBeside(seat: EntityId, ctx: TickContext): EntityId[] {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const chair = buildings.get(seat);
    if (chair === undefined) return [];
    const map = ctx.world.map;
    const own = new Set(chair.footprint);
    const tables = new Set<EntityId>();
    for (const t of chair.footprint) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const n = map.offset(t, dx, dy, 0);
      if (n < 0 || own.has(n)) continue;
      const b = buildings.at(n);
      if (b !== 0) tables.add(b);
    }
    const rows = ctx.registry.table<{ id: string; tags: readonly string[] }>('buildings');
    return Array.from(tables).sort((x, y) => x - y).filter((b) => {
      const view = buildings.get(b);
      return view?.state === 'built' && (rows.byId(view.typeId)?.tags.includes(EAT_AT_TAG) ?? false);
    });
  }

  /** 25 § Enchantments in combat, `user_thought`: what an artifact of furniture leaves with who passes it or eats at it. */
  private usedPiece(id: EntityId, itemId: EntityId, ctx: TickContext): void {
    for (const e of artifactEffects(ctx.world.entities, ctx.registry, itemId)) for (const thought of e.kind === 'user_thought' ? e.thoughts ?? [] : []) {
      const def = this.definitions.get(thought);
      if (def !== undefined) this.give(id, def, ctx, undefined, ctx.world.entities.get(itemId, C.Item)?.name ?? '');
    }
  }

  /** A meal at a table: the chair, then the tables beside it. */
  private ateAtPieces(id: EntityId, seat: EntityId, ctx: TickContext): void {
    if (!ctx.readers.has('14')) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    for (const b of [seat, ...this.tablesBeside(seat, ctx)]) this.usedPiece(id, buildings.get(b)?.itemId ?? 0, ctx);
  }

  /** The dwarf holds an unexpired thought of this row. */
  private holds(id: EntityId, def: ThoughtDef, tick: number): boolean {
    const index = this.indices.get(def.id);
    const thoughts = this.world?.entities.get(id, C.Mood)?.thoughts ?? [];
    return thoughts.some((t) => t.thought === index && currentValue(t, def, tick) !== 0);
  }

  /**
   * 25 § Draughts, `lab_stink`: a crafted item that is the spoiled draught (its draught row's trigger
   * is `never`) marks its workshop until the day's end. No rot pass and no miasma.
   */
  private spoiledBatch(event: GameEvent, ctx: TickContext): void {
    if (!ctx.registry.hasTable('draughts')) return;
    const item = ctx.world.entities.get(Number(event['itemId']), C.Item);
    const typeId = item === undefined ? undefined : ctx.registry.table<{ id: string }>('items').byIndex(item.type)?.id;
    if (typeId === undefined || ctx.registry.table<{ id: string; trigger: string }>('draughts').byId(typeId)?.trigger !== 'never') return;
    const footprint = ctx.readers.of<BuildingsReader>('14').get(Number(event['workshopId']))?.footprint ?? [];
    if (footprint.length === 0) return;
    const map = ctx.world.map;
    const xs = footprint.map((t) => map.xOf(t));
    const ys = footprint.map((t) => map.yOf(t));
    const until = ctx.tick - (ctx.tick % TICKS_PER_DAY) + TICKS_PER_DAY;
    this.stinks.push({ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), z: map.zOf(footprint[0] as number), until });
  }

  /** `lab_stink`: a fortress dwarf who steps within `LAB_STINK_TILES` of a stinking laboratory, once while it holds the thought. */
  private stinkThoughts(moves: readonly (readonly [EntityId, number, number])[], ctx: TickContext): void {
    for (let k = this.stinks.length - 1; k >= 0; k -= 1) if ((this.stinks[k] as LabStink).until <= ctx.tick) this.stinks.splice(k, 1);
    const def = this.definitions.get('lab_stink');
    if (this.stinks.length === 0 || def === undefined) return;
    const map = ctx.world.map;
    for (const [id, , to] of moves) {
      if (!map.validIndex(to) || !ctx.world.entities.has(id, C.Brain) || ctx.world.entities.get(id, C.Creature)?.faction !== 'fortress') continue;
      const x = map.xOf(to);
      const y = map.yOf(to);
      const z = map.zOf(to);
      const near = this.stinks.some((s) => s.z === z && Math.max(s.x0 - x, x - s.x1, 0) <= LAB_STINK_TILES && Math.max(s.y0 - y, y - s.y1, 0) <= LAB_STINK_TILES);
      if (near && !this.holds(id, def, ctx.tick)) this.give(id, def, ctx);
    }
  }

  private movementThoughts(event: GameEvent, ctx: TickContext): void {
    const moves = event['moves'] as readonly (readonly [EntityId, number, number])[] | undefined;
    if (moves === undefined) return;
    if (this.stinks.length > 0) this.stinkThoughts(moves, ctx);
    const map = ctx.world.map;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const items = ctx.readers.of<ItemsReader>('13');
    const season = Math.floor(ctx.tick / (DAYS_PER_SEASON * TICKS_PER_DAY));
    const statues = this.statuesByTile(ctx, buildings);
    const beside: { order: number; id: EntityId; itemId: EntityId }[] = [];
    for (const [id, , to] of moves) {
      if (!ctx.world.entities.has(id, C.Brain) || !map.validIndex(to) || ctx.world.entities.get(id, C.Body)?.conscious === false) continue;
      const brain = ctx.world.entities.get(id, C.Brain);
      if ((brain?.daysUnderground ?? 0) >= 7 && map.hasFlag(to, TileFlag.Outdoor) && !this.sunlightSeen.has(id)) {
        const def = this.definitions.get('saw_sunlight');
        if (def !== undefined) this.give(id, def, ctx);
        this.sunlightSeen.add(id);
      }
      if (statues.size === 0) continue;
      // The built statues whose origin is beside the tile or on it, in `byType`'s order; one of quality 2 or more is admired.
      beside.length = 0;
      const x = map.xOf(to);
      const y = map.yOf(to);
      const z = map.zOf(to);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!map.inBounds(x + dx, y + dy, z)) continue;
          for (const statue of statues.get(map.index(x + dx, y + dy, z)) ?? []) beside.push(statue);
        }
      }
      beside.sort((a, b) => a.order - b.order);
      for (const { id: statue, itemId } of beside) {
        const piece = ctx.world.entities.get(itemId, C.Item);
        if (piece?.art === undefined && (items.get(itemId)?.quality ?? 0) < 2) continue;
        // 25 § Enchantments in combat, `admired_days`: an artifact that is admired again after so many days, not once a season.
        const days = piece?.art === undefined ? 0 : itemEffect(ctx.world.entities, ctx.registry, itemId, 'admired_days');
        const key = `${id}:${statue}:${days === 0 ? season : ADMIRED_DAYS_FROM + Math.floor(ctx.tick / (days * TICKS_PER_DAY))}`;
        if (this.statueSeen.has(key)) continue;
        const of = piece?.art?.of;
        const def = this.definitions.get(of === undefined ? 'admired_statue' : 'saw_likeness');
        if (def !== undefined) this.give(id, def, ctx, undefined, of);
        this.usedPiece(id, itemId, ctx);
        this.statueSeen.add(key);
      }
    }
  }

  /**
   * T-1439: the built statues by their origin tile, each with its place in `byType('statue')` and its item, kept
   * while no `Building` is written (a statue's state, origin and item are its `Building`'s). Derived, never saved.
   */
  private statueIndex: { revision: number; byTile: Map<number, { order: number; id: EntityId; itemId: EntityId }[]> } | null = null;

  private statuesByTile(ctx: TickContext, buildings: BuildingsReader): Map<number, { order: number; id: EntityId; itemId: EntityId }[]> {
    const revision = ctx.world.entities.revision(C.Building);
    if (this.statueIndex?.revision === revision) return this.statueIndex.byTile;
    const byTile = new Map<number, { order: number; id: EntityId; itemId: EntityId }[]>();
    buildings.byType('statue').forEach((id, order) => {
      const view = buildings.get(id);
      if (view?.state !== 'built') return;
      const at = byTile.get(view.origin);
      if (at === undefined) byTile.set(view.origin, [{ order, id, itemId: view.itemId }]);
      else at.push({ order, id, itemId: view.itemId });
    });
    this.statueIndex = { revision, byTile };
    return byTile;
  }

  override tick(ctx: TickContext): void {
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    for (const id of dwarves.list()) this.ensure(id);
    if (this.firstTick || this.hourDue) {
      this.firstTick = false;
      this.hourDue = false;
      const countHour = this.hourPassed;
      this.hourPassed = false;
      this.recompute(ctx, dwarves, countHour);
    }
    if (this.dayDue) {
      this.dayDue = false;
      // 15 § Likes: an item gone is forgotten.
      for (const id of Array.from(this.welcomed)) if (!ctx.world.entities.alive(id)) this.welcomed.delete(id);
      for (const id of dwarves.list()) {
        const { miserableHours, ...mood } = this.ensure(id);
        const count = advanceSulkCounter(mood.sulkCounterDays, miserableHours ?? 0);
        if (!count.sulk) { ctx.world.entities.add(id, C.Mood, { ...mood, sulkCounterDays: count.days }); continue; }
        const traits = ctx.world.entities.get(id, C.Personality)?.traits ?? [];
        const kind = sulkKind(ctx.registry, traits);
        const details = doSulk(kind, id, ctx, this.dayOffUntil);
        ctx.world.entities.add(id, C.Mood, { ...mood, sulkCounterDays: 0 });
        ctx.emit({ type: 'SulkHappened', id, kind, ...details });
      }
    }
  }

  /** The hourly recompute; `countHour` (an `HourPassed`) adds the hour to each Miserable dwarf's `miserableHours`. */
  private recompute(ctx: TickContext, dwarves: DwarvesReader, countHour = false): void {
    const entities = ctx.world.entities;
    const thoughts = ctx.registry.table<ThoughtDef>('thoughts');
    const hearth = ctx.readers.of<BuildingsReader>('14').hearthHallTier();
    for (const id of dwarves.list()) {
      if ((entities.get(id, C.Brain)?.daysUnderground ?? 0) === 0) this.sunlightSeen.delete(id);
      const before = this.ensure(id);
      const next: ActiveThought[] = before.thoughts.filter((t) => {
        const def = thoughts.byIndex(t.thought);
        return def !== undefined && def.decay !== 'standing' && currentValue(t, def, ctx.tick) !== 0;
      });
      const traits = entities.get(id, C.Personality)?.traits ?? [];
      const willpower = entities.get(id, C.Attributes)?.wil ?? ATTRIBUTE_BASELINE;
      const withinMargin = new Set<number>();
      for (const stand of standingThoughts(id, ctx, this.floorSleepers, this.definitions)) {
        const def = this.definitions.get(stand.id) as ThoughtDef;
        if (stand.withinMargin === true) withinMargin.add(this.indices.get(stand.id) as number);
        const scaled = stand.value * personalityMultiplier(ctx.registry, traits, def, stand.value) * griefFactor(def, stand.value, willpower);
        next.push({ thought: this.indices.get(stand.id) as number, startTick: ctx.tick, baseValue: scaled, ...(stand.detail === undefined ? {} : { detail: stand.detail }) });
      }
      const values = next.map((thought) => {
        const def = thoughts.byIndex(thought.thought) as ThoughtDef;
        const need = NEED_PRESSURE_THOUGHTS.has(def.id);
        return { value: currentValue(thought, def, ctx.tick), need, floor: need && !withinMargin.has(thought.thought) };
      });
      const value = moodValue(values, hearth, personalityBase(ctx.registry, traits));
      const tier = tierOf(value);
      const { miserableHours, ...kept } = before;
      const hours = (miserableHours ?? 0) + (countHour && tier === 0 ? 1 : 0);
      entities.add(id, C.Mood, { ...kept, value, tier, thoughts: next, ...(hours > 0 ? { miserableHours: hours } : {}) });
      if (tier !== before.tier) ctx.emit({ type: 'MoodTierChanged', id, from: before.tier, to: tier });
    }
    const adults = dwarves.adults();
    const value = adults.length === 0 ? 55 : adults.reduce((sum, id) => sum + (entities.get(id, C.Mood)?.value ?? 55), 0) / adults.length;
    const tier = tierOf(value);
    this.spirit = value;
    if (tier !== this.spiritTier) ctx.emit({ type: 'HallSpiritChanged', value, tier });
    this.spiritTier = tier;
  }

  serialize(): MoraleStateV1 {
    if (this.rng === null) throw new Error('15 morale: serialize before init');
    return { stateVersion: 1, hallSpirit: this.spirit, hallSpiritTier: this.spiritTier, rng: this.rng.state(),
      floorSleepers: Array.from(this.floorSleepers).sort((a, b) => a - b), dailyStandingDue: this.dayDue,
      hourlyDue: this.firstTick || this.hourDue, ...(this.hourPassed ? { hourPassedDue: true } : {}), lastHearthTier: this.lastHearthTier,
      dayOffUntil: Array.from(this.dayOffUntil).sort((a, b) => a[0] - b[0]),
      sunlightSeen: Array.from(this.sunlightSeen).sort((a, b) => a - b),
      statueSeen: Array.from(this.statueSeen).sort().map((key) => key.split(':').map(Number) as [EntityId, EntityId, number]),
      ...(this.stinks.length === 0 ? {} : { labStinks: this.stinks.map((st) => ({ ...st })) }),
      ...(this.welcomed.size === 0 ? {} : { welcomed: Array.from(this.welcomed).sort((a, b) => a - b) }) };
  }

  deserialize(state: MoraleStateV1, ctx: InitContext): void {
    if (this.world === null) this.init(ctx);
    this.spirit = state.hallSpirit;
    this.spiritTier = state.hallSpiritTier;
    this.rng?.setState(state.rng);
    this.floorSleepers.clear();
    for (const id of state.floorSleepers ?? []) this.floorSleepers.add(id);
    this.dayDue = state.dailyStandingDue === true;
    this.hourDue = state.hourlyDue === true;
    this.hourPassed = state.hourPassedDue === true;
    this.lastHearthTier = state.lastHearthTier ?? 0;
    this.dayOffUntil.clear();
    for (const [id, tick] of state.dayOffUntil ?? []) this.dayOffUntil.set(id, tick);
    this.sunlightSeen.clear();
    for (const id of state.sunlightSeen ?? []) this.sunlightSeen.add(id);
    this.statueSeen.clear();
    for (const [id, statue, season] of state.statueSeen ?? []) this.statueSeen.add(`${id}:${statue}:${season}`);
    this.stinks.length = 0;
    for (const st of state.labStinks ?? []) this.stinks.push({ ...st });
    this.welcomed.clear();
    for (const id of state.welcomed ?? []) this.welcomed.add(id);
    this.firstTick = false;
  }
}

/**
 * 15 § Likes: an item (a piece of furniture's linked item, or one it holds) of a liked type or
 * material, named by its material and type ("oak cabinet"); a piece with no item is judged by its
 * own material and named by its building type. Undefined when not liked.
 */
function likedPiece(ctx: TickContext, likes: readonly number[], itemId: EntityId, material = 0, typeId = ''): string | undefined {
  const item = itemId === 0 ? undefined : ctx.world.entities.get(itemId, C.Item);
  if (item !== undefined) return likesItem(ctx.registry, likes, item.type, item.material) ? itemWords(ctx, item.type, item.material) : undefined;
  if (typeId === '' || !likesItem(ctx.registry, likes, 0, material)) return undefined;
  const typeName = ctx.registry.table<{ id: string; name: string }>('buildings').byId(typeId)?.name ?? typeId;
  const materialName = ctx.registry.table<{ id: string; name: string }>('materials').byIndex(material)?.name ?? '';
  return materialName === '' ? typeName : `${materialName} ${typeName}`;
}

/** 15 § Likes: a masterwork named by its material and type ("oak table", "steel short sword"). */
function itemWords(ctx: TickContext, type: number, material: number): string {
  const typeName = ctx.registry.table<{ id: string; name: string }>('items').byIndex(type)?.name ?? '';
  const materialName = ctx.registry.table<{ id: string; name: string }>('materials').byIndex(material)?.name ?? '';
  return materialName === '' ? typeName : `${materialName} ${typeName}`;
}
