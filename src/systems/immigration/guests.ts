/**
 * `02-systems/28-guests.md`: on a quiet day somebody comes to the door who wants something: a maker to see a
 * fine piece, kin to one of the dead, a goblin captain's mother, a neighbour Thane to be feasted. The player
 * lets them in or does not, and what the hall does for them decides what they leave. Who comes and when is
 * drawn from streams of the world seed and the day, so a hall that nobody visits is as it was.
 */
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileFlag } from '@core/map3d';
import { RngStream } from '@core/rng';
import type { EventType } from '@core/event-types';
import type { InitContext, TickContext } from '@core/system';
import type { Civ, EntityId, Tick, TileIndex } from '@core/types';
import type { World } from '@core/world';
import type { BuildingsReader } from '@systems/buildings/reader';
import { equipStartingClothes } from '@systems/dwarves/clothing';
import { calm } from '@systems/dwarves/mourning';
import type { DwarvesReader } from '@systems/dwarves/reader';
import { uniqueName, type NamesTable } from '@systems/dwarves/rules/make-dwarf';
import { grantXp } from '@systems/dwarves/skills';
import type { LocalMapSpec } from '@systems/embark/spec';
import { removeLeavingEquipment } from '@systems/items/leaving';
import type { ItemsReader } from '@systems/items/reader';
import { ARRIVAL_SPREAD } from '@systems/threats/constants';
import { findHallWay, type HallWay } from '@systems/threats/open-hall';
import { findEdgeTiles } from '@systems/threats/parties';
import { huntersAbout, huntersNear } from './way-in';
import { equipGuard } from '@systems/trade/caravan';
import {
  GUEST_FIND_DAYS, GUEST_FIRST_DAY, GUEST_HUNGRY_DAYS, GUEST_LEAVE_DAYS, GUEST_PERMILLE_A_DAY, GUEST_PERMILLE_MAX, GUEST_QUIET_DAYS, GUEST_REMIND_HOURS, GUEST_REST_DAYS, GUEST_WAIT_HOURS, KEY_PROFESSIONS,
  KIN_SIT_DAYS, KIN_STAY_PERMILLE, KIN_WAIT_DAYS, MAKER_LOOK_DAYS, MAKER_THIEF_HOUR, MAKER_WATCH_TILES, MAKER_XP, THANE_FEAST_HOUR, THANE_FIGHT_TILES,
  THANE_HOUR, THANE_LAST_HOUR, THANE_LEAVE_HOUR, THANE_LEFT_PERMILLE, THANE_PARTY, THANE_PUT_OFF_DAYS, THANE_SOON_DAYS, THANE_WARN_DAYS, TRAVELLER_DRINKS,
  TRAVELLER_MEALS, TRAVELLER_SEATS, TRAVELLER_SUPPER_HOUR,
} from './constants';
import { drawGuest, liesFree, OFFER_METAL, offerFor, takenNames, thaneGrade, thaneParts, watchedAt, type GuestGrade, type GuestKind, type GuestPart, type GuestSelf } from './guest-kinds';
import { joinHall } from './newcomer';

export type { GuestKind, GuestPart } from './guest-kinds';

/** The hour somebody knocks, or a rider comes. */
const KNOCK_HOUR = 10;
/** The hours a single guest goes to what they came for, and back to the fire. */
const LOOK_HOURS: readonly number[] = [6, 12];
const SEAT_HOURS: readonly number[] = [0, 18];
const VIGIL_HOUR = 22;
/** What gives the player something to see to, and so puts guests off (§ When). */
export const GUEST_ASKS: readonly EventType[] = ['RaidArrived', 'AmbushSprung', 'RaidEnded', 'BeastArrived', 'CaravanArrived', 'ImmigrantsArrived', 'InspirationOffered', 'MidwinterOffered', 'SortieReturned'];
/** `28` § When: the chance of a day, permille, so many days after anything was asked of the player. */
export const guestPermille = (quietDays: number): number => Math.max(0, Math.min(GUEST_PERMILLE_MAX, GUEST_PERMILLE_A_DAY * Math.floor(quietDays)));
/** Bars to a stack. */
const BAR_STACK = 5;
/** Ticks between two looks about them of who bears arms, or bears off what is not theirs. */
const LOOK_TICKS = 10;
/** The marks kept of what was asked for already. */
const ASKED_KEPT = 40;

/** `ImmigrationState.guests.now`: who is on the way, at the door, in the hall or going. */
export interface GuestState extends GuestSelf {
  /** `word`: a rider waits for an answer; `road`: they are to come on `due`. */
  readonly phase: 'word' | 'road' | 'door' | 'guest' | 'leaving';
  /** Those of them on the map, the first of them first; empty while they are on the road. */
  readonly ids: readonly EntityId[];
  readonly until?: Tick;
  /** The day a Thane comes, and what was told by now: `waits`, that an answer is still wanting. */
  readonly due?: Tick;
  readonly told?: 'waits' | 'soon' | 'late';
  /** Since when they are in the hall. */
  readonly since?: Tick;
  /** Who is walking where. */
  readonly walks?: readonly (readonly [EntityId, TileIndex])[];
  /** Since when they have what they came for: the piece looked at, the grave sat by. */
  readonly found?: Tick;
  /** A thief's question was heard, or the night was sat up with the dead. */
  readonly night?: Tick;
  /** What they carry out that is not theirs. */
  readonly took?: EntityId;
  readonly hungry?: number;
  /** The feast is behind them, and how it was. */
  readonly grade?: GuestGrade;
  readonly drunk?: true;
  /** They stood by the hall in a fight. */
  readonly fought?: true;
}

/** `ImmigrationState.guests`; absent before the first and in older saves. */
export interface GuestsState {
  readonly now?: GuestState;
  /** When the last of them went, and what they were. */
  readonly last?: Tick;
  readonly lastKind?: GuestKind;
  /** The dead that were asked for, and the pieces that were shown. */
  readonly asked?: readonly EntityId[];
  readonly seen?: readonly EntityId[];
  /** The last time there was a fight. */
  readonly stirred?: Tick;
  /** The last time anything was asked of the player (`GUEST_ASKS`); absent in older saves, where the day the last guest went stands for it. */
  readonly busy?: Tick;
}

/** `immigration.guest()`: who it is, and what the player's answer turns on. */
export interface GuestView extends GuestSelf {
  readonly phase: GuestState['phase'];
  /** The first of them; 0 on the road. */
  readonly id: EntityId;
  readonly ids: readonly EntityId[];
  /** Hours they still wait for an answer. */
  readonly hours: number;
  /** Days till they come; 0 once they are here. */
  readonly days: number;
  readonly hungry: number;
  /** The thief's question was heard. */
  readonly asks: boolean;
  /** They have what they came for. */
  readonly foundIt: boolean;
  /** What a maker pays, in bars, and whether the piece lies free to be sold; `bearer`: who has it. */
  readonly offer?: { readonly bars: number; readonly free: boolean; readonly bearer: EntityId };
  /** Whether there is a grave, and a body for want of one. */
  readonly grave?: boolean;
  readonly body?: boolean;
  /** What a Thane would find now, and how it would go. */
  readonly parts?: readonly { readonly part: GuestPart; readonly have: number; readonly need: number; readonly spoils?: number }[];
  readonly grade?: GuestGrade;
  /** Units of food, and of drink, they take a day, and the days they still stay at the most. */
  readonly aDay: number;
  readonly stays: number;
}

const MEAL = { edible: true, category: 'food/meal' } as const;

export class Guests {
  private state: GuestsState = {};

  constructor(private readonly spec: LocalMapSpec | null, private readonly danger: (ctx: InitContext) => boolean, private readonly traveller: () => boolean) {}

  // ---------- what the player sees ----------

  view(ctx: InitContext): GuestView | null {
    const { now } = this.state;
    if (now === undefined) return null;
    const { tick } = ctx.world.calendar;
    const { kind, name, civ, sex, skill, level, itemId, item, dead, deadName, relation, hall, phase, ids } = now;
    const piece = kind === 'maker' && itemId !== undefined && ctx.world.entities.alive(itemId) ? itemId : 0;
    const grave = dead === undefined ? undefined : this.dead(ctx, dead);
    const ends = now.since === undefined ? 0 : now.since + { maker: MAKER_LOOK_DAYS + 1, kin: grave?.graveId === 0 ? KIN_WAIT_DAYS + 1 : KIN_SIT_DAYS + 1, mother: GUEST_FIND_DAYS, thane: 1 }[kind] * TICKS_PER_DAY;
    const parts = kind === 'thane' && now.grade === undefined ? thaneParts(ctx, this.supperAt(tick)) : undefined;
    return {
      kind, name, civ, sex, phase, ids, id: ids[0] ?? 0,
      ...(skill === undefined ? {} : { skill }), ...(level === undefined ? {} : { level }), ...(itemId === undefined ? {} : { itemId }), ...(item === undefined ? {} : { item }),
      ...(dead === undefined ? {} : { dead }), ...(deadName === undefined ? {} : { deadName }), ...(relation === undefined ? {} : { relation }), ...(hall === undefined ? {} : { hall }),
      hours: phase === 'door' || phase === 'word' ? Math.max(0, Math.ceil(((now.until ?? tick) - tick) / TICKS_PER_HOUR)) : 0,
      days: ids.length > 0 || now.due === undefined ? 0 : Math.max(0, Math.ceil((now.due - tick) / TICKS_PER_DAY)),
      hungry: now.hungry ?? 0, asks: kind === 'maker' && now.night !== undefined, foundIt: now.found !== undefined,
      ...(piece === 0 ? {} : { offer: { bars: offerFor(ctx, piece), free: liesFree(ctx, piece), bearer: this.bearer(ctx, piece) } }),
      ...(kind === 'kin' ? { grave: (grave?.graveId ?? 0) !== 0, body: (grave?.corpseId ?? 0) !== 0 } : {}),
      ...(parts === undefined ? {} : { parts, grade: thaneGrade(parts) }),
      aDay: kind === 'mother' ? 0 : ids.length, stays: phase === 'guest' ? Math.max(1, Math.ceil((ends - tick) / TICKS_PER_DAY)) : 0,
    };
  }

  private bearer(ctx: InitContext, itemId: EntityId): EntityId {
    const it = ctx.world.entities.get(itemId, C.Item);
    return it === undefined ? 0 : it.carriedBy !== 0 ? it.carriedBy : it.ownerId;
  }

  private dead(ctx: InitContext, id: EntityId): { graveId: EntityId; corpseId: EntityId } | undefined {
    if (!ctx.readers.has('14')) return undefined;
    return ctx.readers.of<BuildingsReader>('14').hallDead().find((d) => d.id === id);
  }

  // ---------- the hours ----------

  hour(ctx: TickContext, hour: number): void {
    const { now } = this.state;
    if (now === undefined) { if (hour === KNOCK_HOUR) this.knock(ctx); return; }
    switch (now.phase) {
      case 'word': if (ctx.tick >= (now.until ?? 0)) this.close(ctx, now, 'no_word'); else this.remind(ctx, now); return;
      case 'road': this.road(ctx, now, hour); return;
      case 'door': if (ctx.tick >= (now.until ?? 0)) this.goOut(ctx, now, 'unanswered'); else this.remind(ctx, now); return;
      case 'leaving': if ((now.walks ?? []).length === 0) this.set({ ...now, walks: this.waysOut(ctx, now) }); return;
      case 'guest': break;
    }
    if (hour === TRAVELLER_SUPPER_HOUR && now.kind !== 'mother' && (now.kind !== 'thane' || this.daysSince(ctx, now.since) >= 1) && this.supper(ctx, now)) return;
    const at = this.state.now ?? now;
    if (at.kind === 'maker') this.maker(ctx, at, hour);
    else if (at.kind === 'kin') this.kin(ctx, at, hour);
    else if (at.kind === 'mother') this.mother(ctx, at);
    else this.thane(ctx, at, hour);
  }

  /** § At the door: the wait is nearly over, and nobody has answered. */
  private remind(ctx: TickContext, now: GuestState): void {
    if (now.told !== undefined || ctx.tick < (now.until ?? 0) - GUEST_REMIND_HOURS * TICKS_PER_HOUR) return;
    this.set({ ...now, told: 'waits' });
    ctx.emit({ type: 'GuestLine', id: now.ids[0] ?? 0, line: now.phase === 'word' ? 'rider_waits' : 'waits', name: now.name, hours: GUEST_REMIND_HOURS, ...(now.hall === undefined ? {} : { hall: now.hall }) });
  }

  private set(now: GuestState): void {
    this.state = { ...this.state, now };
  }

  /** No alarm, nothing on the map that newcomers would wait for, and nothing warned of. */
  private quiet(ctx: TickContext): boolean {
    return calm(ctx) && !this.danger(ctx);
  }

  private edge(civ: Civ): 'n' | 'e' | 's' | 'w' {
    return this.spec?.civEdges[civ] ?? 'n';
  }

  /** The way in from their people's side, for one who comes on a quiet day; null for a hall that has none. */
  private wayIn(ctx: TickContext, civ: Civ): HallWay | null {
    const found = findHallWay(ctx.readers, ctx.world, this.edge(civ), ctx.tick, true);
    return found === null || found === 'shut' || found.open.rest === true ? null : found;
  }

  /** § When: the chance of a day that may bring somebody. */
  private knock(ctx: TickContext): void {
    const { last, stirred, lastKind, asked = [], seen = [] } = this.state;
    // Who was snowed in counts among them: the rest from one to the next runs from the day they went.
    if (this.traveller()) { this.state = { ...this.state, last: ctx.tick }; return; }
    if (ctx.tick < (GUEST_FIRST_DAY - 1) * TICKS_PER_DAY) return;
    if (last !== undefined && ctx.tick - last < GUEST_REST_DAYS * TICKS_PER_DAY) return;
    if (stirred !== undefined && ctx.tick - stirred < GUEST_QUIET_DAYS * TICKS_PER_DAY) return;
    const stream = `28.guest.${Math.floor(ctx.tick / TICKS_PER_DAY)}`;
    const rng = RngStream.forStream(ctx.world.seed, stream);
    const quietDays = (ctx.tick - Math.max(this.state.busy ?? 0, last ?? 0)) / TICKS_PER_DAY;
    if (!rng.chance(guestPermille(quietDays)) || !this.quiet(ctx) || ctx.readers.of<DwarvesReader>('10').adults().length === 0) return;
    const who = drawGuest(ctx, ctx.tick, rng, asked, seen, lastKind);
    if (who === null) return;
    this.comes(ctx, who);
  }

  /** Somebody comes: to the door, or a rider ahead of a Thane. False with no way in. */
  comes(ctx: TickContext, who: GuestSelf): boolean {
    const found = this.wayIn(ctx, who.civ);
    if (found === null) return false;
    const until = ctx.tick + GUEST_WAIT_HOURS * TICKS_PER_HOUR;
    const base = { kind: who.kind, name: who.name, civ: who.civ, hours: GUEST_WAIT_HOURS } as const;
    if (who.kind === 'thane') {
      const due = Math.floor(ctx.tick / TICKS_PER_DAY) * TICKS_PER_DAY + THANE_WARN_DAYS * TICKS_PER_DAY;
      this.set({ ...who, phase: 'word', ids: [], until, due });
      ctx.emit({ type: 'GuestCame', id: 0, ...base, hall: who.hall, due, count: THANE_PARTY });
      return true;
    }
    // The first tile past the way in that a roof covers, clear of the door.
    const inside = found.way[found.way.indexOf(found.open.tile) + 1] ?? found.open.tile;
    const species = who.kind === 'mother' ? 'gloam_warrior' : 'dwarf';
    const id = ctx.spawn.creature(ctx.registry.table('creatures').index(species), inside, `trader:${who.civ}`, { name: who.name, sex: who.sex });
    equipStartingClothes(ctx.world as World, id, inside);
    this.set({ ...who, phase: 'door', ids: [id], until });
    ctx.emit({
      type: 'GuestCame', id, ...base, tile: inside, ...(who.skill === undefined ? {} : { skill: who.skill }), ...(who.item === undefined ? {} : { item: who.item }),
      ...(who.dead === undefined ? {} : { dead: who.dead, deadName: who.deadName, relation: who.relation }),
    });
    return true;
  }

  // ---------- the answer ----------

  /** `AnswerGuest { answer }`: `yes`, `no`, or `sell`: the maker has the piece for what they offer. */
  answer(cmd: Command, ctx: TickContext): CommandResult {
    const { answer } = cmd;
    if (answer !== 'yes' && answer !== 'no' && answer !== 'sell') return reject('bad_setting');
    const { now } = this.state;
    if (now === undefined || now.phase === 'leaving') return reject('no_guest');
    if (answer === 'sell') return this.sell(ctx, now);
    if (answer === 'no') {
      if (now.phase === 'word' || now.phase === 'road') this.close(ctx, now, 'declined');
      else this.goOut(ctx, now, now.phase === 'guest' ? 'sent' : 'refused');
      return OK;
    }
    if (now.phase === 'word') {
      const { until: _until, told: _told, ...rest } = now;
      this.set({ ...rest, phase: 'road' });
    } else if (now.phase === 'door') {
      const { until: _until, told: _told, ...rest } = now;
      this.set({ ...rest, phase: 'guest', since: ctx.tick });
      this.sit(ctx, this.state.now as GuestState);
    } else return OK;
    ctx.emit({ type: 'GuestLetIn', id: now.ids[0] ?? 0, kind: now.kind, name: now.name, civ: now.civ, ...(now.due === undefined ? {} : { due: now.due, hall: now.hall }) });
    return OK;
  }

  private sell(ctx: TickContext, now: GuestState): CommandResult {
    const { itemId = 0 } = now;
    const { items, movement } = ctx.world.services;
    if (now.kind !== 'maker' || now.phase !== 'guest' || !ctx.world.entities.alive(itemId) || items === null) return reject('no_guest');
    if (!liesFree(ctx, itemId)) return reject('precondition_failed');
    const id = now.ids[0] ?? 0;
    const at = movement?.tileOf(id) ?? -1;
    if (at < 0) return reject('no_guest');
    const bars = offerFor(ctx, itemId);
    this.pay(ctx, at, bars);
    if (ctx.world.entities.get(itemId, C.Item)?.art !== undefined) items.loseArtifact?.(itemId, 'sold', now.civ);
    items.attachToCarrier(itemId, id);
    this.goOut(ctx, now, 'sold', { item: now.item, bars });
    return OK;
  }

  private pay(ctx: TickContext, at: TileIndex, bars: number): void {
    for (let left = bars; left > 0; left -= BAR_STACK) this.leave(ctx, at, 'bar', OFFER_METAL, 1, Math.min(BAR_STACK, left));
  }

  /** A thing they leave with the hall, where they stand. */
  private leave(ctx: TickContext, at: TileIndex | { containerId: EntityId }, type: string, material: string, quality: number, count = 1): EntityId {
    return ctx.spawn.item(ctx.registry.table('items').index(type), ctx.registry.table('materials').index(material), at, count, quality);
  }

  // ---------- in the hall ----------

  private standsAt(ctx: TickContext, id: EntityId): TileIndex {
    return ctx.world.services.movement?.tileOf(id) ?? -1;
  }

  /** Seats of the hearth hall near the fire for all of them, others every few hours; a Thane's by the tables. */
  private sit(ctx: TickContext, now: GuestState): void {
    if (!ctx.readers.has('14')) return;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const hearth = buildings.get(buildings.hearth());
    if (hearth === undefined) return;
    const { map } = ctx.world;
    const { pathing } = ctx.readers;
    const chairs = now.kind === 'thane' ? buildings.diningSeats() : [];
    const table = buildings.get(chairs[chairs.length >> 1] ?? 0)?.origin;
    const room = table === undefined ? undefined : buildings.zone(buildings.zoneAt(table))?.tiles;
    const { x, y, z } = map.unpack(table ?? hearth.origin);
    const far = (t: TileIndex): number => Math.max(Math.abs(map.xOf(t) - x), Math.abs(map.yOf(t) - y)) + map.w * Math.abs(map.zOf(t) - z);
    const here = this.standsAt(ctx, now.ids[0] ?? 0);
    const seats = [...room ?? buildings.hearthHallTiles()]
      .filter((t) => !map.hasFlag(t, TileFlag.Outdoor) && buildings.at(t) === 0 && pathing.passable(t, 'walker') && pathing.reachable(here, t, 'walker'))
      .sort((a, b) => far(a) - far(b) || a - b).slice(0, TRAVELLER_SEATS + now.ids.length);
    const turn = Math.floor(ctx.tick / (6 * TICKS_PER_HOUR));
    this.set({ ...now, walks: now.ids.flatMap((id, k) => {
      const seat = seats[(turn + k) % Math.max(1, seats.length)];
      return seat === undefined || seat === this.standsAt(ctx, id) ? [] : [[id, seat] as const];
    }) });
  }

  /** The tile they would stand on beside what lies at `tile`, or on it; -1 for none they can walk to. */
  private beside(ctx: TickContext, id: EntityId, tile: TileIndex): TileIndex {
    const here = this.standsAt(ctx, id);
    if (here < 0 || tile < 0) return -1;
    const { map } = ctx.world;
    const { x, y, z } = map.unpack(tile);
    const spots: TileIndex[] = [];
    for (const [dx, dy] of [[0, 1], [1, 0], [0, -1], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [0, 0]] as const) if (map.inBounds(x + dx, y + dy, z)) spots.push(map.index(x + dx, y + dy, z));
    return spots.includes(here) ? here : spots.find((t) => ctx.readers.pathing.passable(t, 'walker') && ctx.readers.pathing.reachable(here, t, 'walker')) ?? -1;
  }

  /** Goes and stands by a tile; whether they stand there now. */
  private goBeside(ctx: TickContext, now: GuestState, tile: TileIndex): boolean {
    const id = now.ids[0] ?? 0;
    const spot = this.beside(ctx, id, tile);
    if (spot < 0) return false;
    if (spot === this.standsAt(ctx, id)) return true;
    this.set({ ...now, walks: [[id, spot]] });
    return false;
  }

  /** The evening's table for each of them; whether they went for want of it. */
  private supper(ctx: TickContext, now: GuestState): boolean {
    const items = ctx.readers.of<ItemsReader>('13');
    const at = this.standsAt(ctx, now.ids[0] ?? 0);
    const take = (want: number, ...filters: Parameters<ItemsReader['findItem']>[0][]): number => {
      let had = 0;
      for (; at >= 0 && had < want; had += 1) {
        const id = filters.reduce<EntityId>((found, filter) => (found !== 0 ? found : items.findItem(filter, at, 'walker', { reservable: true })), 0);
        if (id === 0) break;
        ctx.world.services.items?.consume(id, 1);
      }
      return had;
    };
    const ate = take(TRAVELLER_MEALS * now.ids.length, MEAL, { edible: true });
    take(TRAVELLER_DRINKS * now.ids.length, { drinkable: true });
    const next: GuestState = { ...now, hungry: ate > 0 ? 0 : (now.hungry ?? 0) + 1 };
    this.set(next);
    if ((next.hungry ?? 0) < GUEST_HUNGRY_DAYS || !this.quiet(ctx)) return false;
    this.goOut(ctx, next, 'hungry');
    return true;
  }

  private daysSince(ctx: TickContext, tick: Tick | undefined): number {
    return tick === undefined ? -1 : (ctx.tick - tick) / TICKS_PER_DAY;
  }

  // ---------- § The maker ----------

  private maker(ctx: TickContext, now: GuestState, hour: number): void {
    const { itemId = 0 } = now;
    const id = now.ids[0] ?? 0;
    const tile = ctx.world.entities.alive(itemId) ? ctx.readers.of<ItemsReader>('13').tileOf(itemId) : -1;
    if (now.found === undefined) {
      if (tile >= 0 && this.goBeside(ctx, now, tile)) this.set({ ...now, found: ctx.tick });
      else if (this.daysSince(ctx, now.since) >= GUEST_FIND_DAYS && this.quiet(ctx)) this.goOut(ctx, now, 'unseen', { item: now.item });
      return;
    }
    if (now.thief === true && now.night === undefined && hour === LOOK_HOURS[1] && this.daysSince(ctx, now.found) > 0) {
      this.set({ ...now, night: ctx.tick });
      ctx.emit({ type: 'GuestLine', id, line: 'asks', name: now.name, item: now.item });
      return;
    }
    if (now.thief === true && now.night !== undefined && hour === MAKER_THIEF_HOUR && tile >= 0 && this.quiet(ctx) && liesFree(ctx, itemId)) {
      const by = watchedAt(ctx, tile, MAKER_WATCH_TILES);
      if (by !== 0) { this.goOut(ctx, now, 'caught', { item: now.item, byId: by }); return; }
      if (this.beside(ctx, id, tile) >= 0) {
        ctx.world.services.items?.attachToCarrier(itemId, id);
        this.set({ ...now, phase: 'leaving', until: ctx.tick + GUEST_LEAVE_DAYS * TICKS_PER_DAY, took: itemId, walks: this.waysOut(ctx, now) });
        return;
      }
    }
    if (this.daysSince(ctx, now.found) >= MAKER_LOOK_DAYS && hour >= THANE_LEAVE_HOUR && this.quiet(ctx)) { this.lesson(ctx, now); return; }
    if (LOOK_HOURS.includes(hour) && tile >= 0) this.goBeside(ctx, now, tile);
    else if (SEAT_HOURS.includes(hour)) this.sit(ctx, now);
  }

  /** What they leave: the best of the hall in their trade who is still below them learns of it. */
  private lesson(ctx: TickContext, now: GuestState): void {
    const dwarves = ctx.readers.of<DwarvesReader>('10');
    const { skill = '', level = 0 } = now;
    const pupil = dwarves.adults().map((id) => ({ id, level: dwarves.skill(id, skill) })).filter((p) => p.level < level).sort((a, b) => b.level - a.level || a.id - b.id)[0]?.id ?? 0;
    if (pupil !== 0) grantXp(ctx.world.entities, ctx.registry, pupil, skill, MAKER_XP, ctx.emit);
    this.goOut(ctx, now, 'lesson', { item: now.item, skill, ...(pupil === 0 ? {} : { pupil }) });
  }

  // ---------- § Kin ----------

  private kin(ctx: TickContext, now: GuestState, hour: number): void {
    const dead = this.dead(ctx, now.dead ?? 0);
    const id = now.ids[0] ?? 0;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    if (dead !== undefined && dead.graveId !== 0) {
      const tile = buildings.get(dead.graveId)?.origin ?? -1;
      if (now.found === undefined) {
        if (this.goBeside(ctx, now, tile)) { const { since: _since, ...rest } = now; this.set({ ...rest, since: ctx.tick, found: ctx.tick }); }
        // A tomb shut to them is as good a grave: they sit outside it.
        else if (this.daysSince(ctx, now.since) >= KIN_WAIT_DAYS) this.set({ ...now, found: ctx.tick });
        return;
      }
      if (this.daysSince(ctx, now.found) >= KIN_SIT_DAYS && hour >= THANE_LEAVE_HOUR && this.quiet(ctx)) { this.kinDone(ctx, now); return; }
      if (LOOK_HOURS.includes(hour)) this.goBeside(ctx, now, tile);
      else if (SEAT_HOURS.includes(hour)) this.sit(ctx, now);
      return;
    }
    if (hour === VIGIL_HOUR && now.night === undefined && this.lingers(ctx, now.dead ?? 0)) {
      this.set({ ...now, night: ctx.tick });
      ctx.emit({ type: 'GuestLine', id, line: 'sat_up', name: now.name, dead: now.dead, deadName: now.deadName });
      return;
    }
    const waited = this.daysSince(ctx, now.since);
    if (waited >= KIN_WAIT_DAYS && this.quiet(ctx)) {
      const { corpseId = 0 } = dead ?? {};
      const free = corpseId !== 0 && liesFree(ctx, corpseId);
      if (free && this.goBeside(ctx, now, ctx.readers.of<ItemsReader>('13').tileOf(corpseId))) {
        this.lift(ctx, corpseId);
        this.goOut(ctx, now, 'took', { dead: now.dead, deadName: now.deadName });
      } else if (!free || waited >= KIN_WAIT_DAYS + 1) this.goOut(ctx, now, 'without', { dead: now.dead, deadName: now.deadName });
      return;
    }
    if (hour % 6 === 0) this.sit(ctx, now);
  }

  /** A body goes with them; what it wore stays where it lay. */
  private lift(ctx: TickContext, corpseId: EntityId): void {
    const { entities, services } = ctx.world;
    const tile = ctx.readers.of<ItemsReader>('13').tileOf(corpseId);
    const corpse = entities.get(corpseId, C.Corpse);
    if (corpse !== undefined && tile >= 0) {
      for (const worn of corpse.wornItems) if (entities.alive(worn)) services.items?.dropAt(worn, tile);
      entities.add(corpseId, C.Corpse, { ...corpse, wornItems: [] });
    }
    services.items?.destroy(corpseId, 'taken_home');
  }

  private lingers(ctx: TickContext, dwarfId: EntityId): boolean {
    return ctx.readers.of<DwarvesReader>('10').lingerers().some((id) => {
      const l = ctx.world.entities.get(id, C.Lingering);
      return l?.dwarfId === dwarfId && l.atRest === undefined;
    });
  }

  /** They have sat by the grave: one in four stays; the others leave their mug. */
  private kinDone(ctx: TickContext, now: GuestState): void {
    const rng = RngStream.forStream(ctx.world.seed, `28.kin.${now.dead ?? 0}`);
    const id = now.ids[0] ?? 0;
    const fields = { dead: now.dead, deadName: now.deadName };
    if (rng.chance(KIN_STAY_PERMILLE)) {
      const trade = rng.pick(KEY_PROFESSIONS.filter((p) => ctx.registry.table('skills').has(p.primary)));
      const stays = joinHall(ctx, `28.kin.${now.dead ?? 0}`, { id, name: now.name, sex: now.sex, skill: trade.primary, level: rng.int(3, 6) });
      if (stays !== 0) {
        ctx.emit({ type: 'GuestGone', id: stays, kind: now.kind, name: now.name, civ: now.civ, end: 'stayed', ...fields });
        ctx.emit({ type: 'ImmigrantsArrived', ids: [stays], count: 1, children: 0, guaranteed: false, guest: now.kind });
        this.done(ctx, now);
        return;
      }
    }
    this.leave(ctx, this.standsAt(ctx, id), 'mug', 'silver', 3);
    this.goOut(ctx, now, 'sat', fields);
  }

  // ---------- § The captain's mother ----------

  private mother(ctx: TickContext, now: GuestState): void {
    const { dead = 0 } = now;
    const items = ctx.readers.of<ItemsReader>('13');
    const free = ctx.world.entities.alive(dead) && liesFree(ctx, dead);
    if (free && this.goBeside(ctx, now, items.tileOf(dead))) {
      this.lift(ctx, dead);
      this.goOut(ctx, now, 'bones', { deadName: now.deadName });
    } else if ((!free || this.daysSince(ctx, now.since) >= GUEST_FIND_DAYS) && this.quiet(ctx)) this.goOut(ctx, now, 'earth', { deadName: now.deadName });
  }

  // ---------- § The Thane next door ----------

  /** How many of them the hall is to feast on an evening to come: from the player's yes to the feast. */
  supperGuests(): number {
    const now = this.state.now;
    return now?.kind === 'thane' && (now.phase === 'road' || now.phase === 'guest') && now.grade === undefined ? THANE_PARTY : 0;
  }

  /** The tick by which a Thane and those with them sit down, as things stand: the last hour of the first evening they can be here; now when none is to come. */
  supperAt(tick: Tick): Tick {
    const now = this.state.now;
    if (now?.kind !== 'thane' || now.grade !== undefined) return tick;
    const till = (now.ids.length > 0 ? THANE_LAST_HOUR : THANE_HOUR) * TICKS_PER_HOUR;
    const day = Math.max(Math.ceil((tick - till) / TICKS_PER_DAY), now.ids.length > 0 ? 0 : Math.floor((now.due ?? 0) / TICKS_PER_DAY));
    return day * TICKS_PER_DAY + THANE_LAST_HOUR * TICKS_PER_HOUR;
  }

  private road(ctx: TickContext, now: GuestState, hour: number): void {
    const { due = 0 } = now;
    if (now.told === undefined && ctx.tick >= due - THANE_SOON_DAYS * TICKS_PER_DAY) {
      this.set({ ...now, told: 'soon' });
      const short = thaneParts(ctx, this.supperAt(ctx.tick)).filter((p) => p.have < p.need).map((p) => p.part);
      ctx.emit({ type: 'GuestLine', id: 0, line: 'soon', name: now.name, hall: now.hall, due, short });
      return;
    }
    if (ctx.tick < due || hour !== THANE_HOUR) return;
    const found = this.quiet(ctx) && !this.traveller() ? this.wayIn(ctx, now.civ) : null;
    // 21 § Arrival, Hunters on the way: they wait for those too, but for the last day they can.
    if (found === null || (ctx.tick < due + THANE_PUT_OFF_DAYS * TICKS_PER_DAY && huntersNear(ctx, huntersAbout(ctx), found.way).length > 0) || !this.arrive(ctx, now, found)) {
      if (ctx.tick >= due + THANE_PUT_OFF_DAYS * TICKS_PER_DAY) this.close(ctx, now, 'turned_back');
      else if (now.told !== 'late') { this.set({ ...now, told: 'late' }); ctx.emit({ type: 'GuestLine', id: 0, line: 'late', name: now.name, hall: now.hall }); }
    }
  }

  private arrive(ctx: TickContext, now: GuestState, { open }: HallWay): boolean {
    const { pathing } = ctx.readers;
    const tiles = findEdgeTiles(ctx.world.map, this.edge(now.civ), THANE_PARTY, ARRIVAL_SPREAD, (t) => pathing.passable(t, 'walker') && pathing.reachable(t, open.tile, 'walker'));
    if (tiles.length === 0) return false;
    const rng = RngStream.forStream(ctx.world.seed, `28.party.${now.due ?? 0}`);
    const names = ctx.registry.derived<NamesTable>('names');
    const taken = takenNames(ctx).add(now.name);
    const dwarf = ctx.registry.table('creatures').index('dwarf');
    const ids: EntityId[] = [];
    for (let k = 0; k < THANE_PARTY; k += 1) {
      const sex = k === 0 ? now.sex : rng.int(0, 1) as 0 | 1;
      const name = k === 0 ? now.name : uniqueName(rng, names, sex, taken);
      taken.add(name);
      const tile = tiles[k % tiles.length] as TileIndex;
      const id = ctx.spawn.creature(dwarf, tile, `trader:${now.civ}`, { name, sex });
      equipStartingClothes(ctx.world as World, id, tile);
      const clothing = ctx.world.entities.get(id, C.Equipment)?.clothing;
      equipGuard(ctx, id, tile, now.civ, 0);
      const eq = ctx.world.entities.get(id, C.Equipment);
      if (eq !== undefined && clothing !== undefined) ctx.world.entities.add(id, C.Equipment, { ...eq, clothing });
      ids.push(id);
    }
    this.sit(ctx, { ...now, phase: 'guest', ids, since: ctx.tick });
    ctx.emit({ type: 'GuestLine', id: ids[0] ?? 0, line: 'arrived', name: now.name, hall: now.hall, tile: tiles[0] });
    return true;
  }

  private thane(ctx: TickContext, now: GuestState, hour: number): void {
    if (now.grade === undefined && hour >= THANE_FEAST_HOUR && hour <= THANE_LAST_HOUR && this.quiet(ctx) && this.indoors(ctx, now.ids[0] ?? 0) &&
      // They are given time to find their seats.
      ((now.walks ?? []).length === 0 || hour >= THANE_LAST_HOUR - 1)) {
      const parts = thaneParts(ctx, ctx.tick);
      const grade = thaneGrade(parts);
      const short = parts.filter((p) => p.have < p.need).map((p) => p.part);
      const ale = parts.find((p) => p.part === 'ale');
      this.set({ ...now, grade, ...(ale !== undefined && ale.have >= ale.need ? { drunk: true as const } : {}) });
      ctx.emit({ type: 'GuestFeast', id: now.ids[0] ?? 0, name: now.name, hall: now.hall, guests: now.ids.length, grade, short });
      return;
    }
    const over = now.grade !== undefined || this.daysSince(ctx, now.since) >= GUEST_FIND_DAYS;
    if (over && hour === THANE_LEAVE_HOUR && this.quiet(ctx)) { this.thaneGoes(ctx, now); return; }
    if (hour % 6 === 0 && hour !== THANE_FEAST_HOUR) this.sit(ctx, now);
  }

  private indoors(ctx: TickContext, id: EntityId): boolean {
    const at = this.standsAt(ctx, id);
    return at >= 0 && !ctx.world.map.hasFlag(at, TileFlag.Outdoor);
  }

  /** They go home, and say what they think of the hall; who drank most may not go. */
  private thaneGoes(ctx: TickContext, now: GuestState): void {
    const rng = RngStream.forStream(ctx.world.seed, `28.left.${now.due ?? 0}`);
    const id = now.ids[0] ?? 0;
    const at = this.standsAt(ctx, id);
    const grade = now.grade ?? 'poor';
    const end = now.fought === true ? 'fought' : grade;
    if (at >= 0 && (end === 'great' || end === 'fought')) this.leave(ctx, at, rng.pick(['great_axe', 'warhammer', 'breastplate', 'shield']), 'steel', 3);
    else if (at >= 0 && end === 'fair') {
      const barrel = this.leave(ctx, at, 'barrel', 'oak', 1);
      if (barrel !== 0) this.leave(ctx, { containerId: barrel }, 'drink', 'black_ale', 0, 10);
    }
    let ids = now.ids;
    let left: { id: EntityId; name: string } | undefined;
    const last = now.ids[now.ids.length - 1] ?? 0;
    if (now.drunk === true && now.ids.length > 1 && rng.chance(THANE_LEFT_PERMILLE)) {
      const who = ctx.world.entities.get(last, C.Creature);
      const trade = rng.pick(KEY_PROFESSIONS.filter((p) => ctx.registry.table('skills').has(p.primary)));
      const name = who?.name ?? '';
      const stays = joinHall(ctx, `28.left.${now.due ?? 0}`, { id: last, name, sex: who?.sex === 1 ? 1 : 0, skill: trade.primary, level: rng.int(3, 6) });
      if (stays !== 0) { left = { id: stays, name }; ids = now.ids.slice(0, -1); }
    }
    this.goOut(ctx, { ...now, ids }, end, { hall: now.hall });
    if (left === undefined) return;
    ctx.emit({ type: 'GuestLine', id: left.id, line: 'left', name: left.name, hall: now.hall });
    ctx.emit({ type: 'ImmigrantsArrived', ids: [left.id], count: 1, children: 0, guaranteed: false, guest: now.kind });
  }

  // ---------- the way out ----------

  /** The way to the edge of their own people for each, or none while the hall is shut with them in it. */
  private waysOut(ctx: TickContext, now: GuestState): (readonly [EntityId, TileIndex])[] {
    const { pathing } = ctx.readers;
    return now.ids.flatMap((id) => {
      const here = this.standsAt(ctx, id);
      const to = here < 0 ? undefined : findEdgeTiles(ctx.world.map, this.edge(now.civ), 1, ARRIVAL_SPREAD, (t) => pathing.passable(t, 'walker') && pathing.reachable(here, t, 'walker'))[0];
      return to === undefined ? [] : [[id, to] as const];
    });
  }

  /** Off they go: `GuestGone`, by how it ended. */
  private goOut(ctx: TickContext, now: GuestState, end: string, fields: Readonly<Record<string, unknown>> = {}): void {
    this.set({ ...now, phase: 'leaving', until: ctx.tick + GUEST_LEAVE_DAYS * TICKS_PER_DAY, walks: this.waysOut(ctx, now) });
    ctx.emit({ type: 'GuestGone', id: now.ids[0] ?? 0, kind: now.kind, name: now.name, civ: now.civ, end, ...fields });
  }

  /** It ends on the road, before any of them came. */
  private close(ctx: TickContext, now: GuestState, end: string): void {
    ctx.emit({ type: 'GuestGone', id: 0, kind: now.kind, name: now.name, civ: now.civ, end, hall: now.hall });
    this.done(ctx, now);
  }

  /** Nobody of them is here any more. */
  private done(ctx: TickContext, now: GuestState): void {
    const { now: _now, ...rest } = this.state;
    this.state = {
      ...rest, last: ctx.tick, lastKind: now.kind,
      ...(now.dead === undefined ? {} : { asked: [...rest.asked ?? [], now.dead].slice(-ASKED_KEPT) }),
      ...(now.itemId === undefined ? {} : { seen: [...rest.seen ?? [], now.itemId].slice(-ASKED_KEPT) }),
    };
  }

  // ---------- each tick ----------

  tick(ctx: TickContext): void {
    const { now } = this.state;
    if (now === undefined || now.ids.length === 0 || ((now.walks ?? []).length === 0 && now.phase !== 'leaving' && now.kind !== 'thane')) return;
    const { movement, combat } = ctx.world.services;
    if (movement === null) return;
    if (now.kind === 'thane' && ctx.tick % LOOK_TICKS === 0) this.stand(ctx, now);
    if (now.took !== undefined && ctx.tick % LOOK_TICKS === 0 && this.stopped(ctx, now)) return;
    const { entities } = ctx.world;
    const at = this.state.now ?? now;
    const over = at.phase === 'leaving' && ctx.tick >= (at.until ?? 0);
    const walks: (readonly [EntityId, TileIndex])[] = [];
    const off: EntityId[] = [];
    for (const id of at.ids) {
      const to = (at.walks ?? []).find(([who]) => who === id)?.[1];
      // Who lies senseless does not walk off, and who fights does not either.
      if (entities.get(id, C.Body)?.conscious === false) { if (to !== undefined) walks.push([id, to]); continue; }
      if (!over && (combat?.targetOf(id) ?? 0) !== 0) { if (to !== undefined) walks.push([id, to]); continue; }
      const status = to === undefined ? null : movement.walkTo(id, to, 'caravan', ctx);
      if (to !== undefined && status !== 'arrived' && status !== 'unreachable') walks.push([id, to]);
      if (over || (at.phase === 'leaving' && status === 'arrived')) off.push(id);
    }
    if (off.length > 0 || walks.length !== (at.walks ?? []).length) this.set({ ...at, walks, ids: at.ids.filter((id) => !off.includes(id)) });
    for (const id of off) this.depart(ctx, at, id);
    if (off.length > 0 && this.state.now?.ids.length === 0) this.done(ctx, at);
  }

  /** Over the edge of the map, with what they carry. */
  private depart(ctx: TickContext, now: GuestState, id: EntityId): void {
    const { took = 0 } = now;
    if (took !== 0 && ctx.world.entities.get(took, C.Item)?.carriedBy === id) {
      if (ctx.world.entities.get(took, C.Item)?.art !== undefined) ctx.world.services.items?.loseArtifact?.(took, 'stolen', now.civ);
      ctx.emit({ type: 'GuestGone', id, kind: now.kind, name: now.name, civ: now.civ, end: 'robbed', item: now.item });
    }
    removeLeavingEquipment(ctx.world, id);
    ctx.world.entities.destroy(id);
  }

  /** § The maker: with the piece under their coat they walk into a guard, or a dog. */
  private stopped(ctx: TickContext, now: GuestState): boolean {
    const { took = 0 } = now;
    const id = now.ids[0] ?? 0;
    const at = this.standsAt(ctx, id);
    if (at < 0 || ctx.world.entities.get(took, C.Item)?.carriedBy !== id) return false;
    const by = watchedAt(ctx, at, MAKER_WATCH_TILES / 2);
    if (by === 0) return false;
    ctx.world.services.items?.dropAt(took, at);
    const { took: _took, ...rest } = now;
    this.goOut(ctx, rest, 'caught', { item: now.item, byId: by });
    return true;
  }

  /** § The Thane next door: a foe near them is theirs too. */
  private stand(ctx: TickContext, now: GuestState): void {
    const { entities, map, services } = ctx.world;
    const { combat } = services;
    if (combat === null) return;
    const seen = (id: EntityId): boolean => { const h = entities.get(id, C.Hostile); return h?.stealthed !== true && h?.quiet !== true; };
    const foes = entities.with(C.Hostile).filter((id) => entities.alive(id) && seen(id) && /^hostile/.test(entities.get(id, C.Creature)?.faction ?? '') && entities.get(id, C.Body)?.conscious !== false && (entities.get(id, C.Creature)?.cagedIn ?? 0) === 0);
    let fought = now.fought === true;
    for (const id of now.ids) {
      const at = this.standsAt(ctx, id);
      if (at < 0 || combat.targetOf(id) !== 0 || entities.get(id, C.Body)?.conscious === false) continue;
      const far = (foe: EntityId): number => {
        const p = this.standsAt(ctx, foe);
        return p < 0 || map.zOf(p) !== map.zOf(at) ? Infinity : Math.max(Math.abs(map.xOf(p) - map.xOf(at)), Math.abs(map.yOf(p) - map.yOf(at)));
      };
      const foe = foes.map((f) => ({ f, d: far(f) })).filter(({ d }) => d <= THANE_FIGHT_TILES).sort((a, b) => a.d - b.d || a.f - b.f)[0]?.f;
      if (foe === undefined) continue;
      combat.setTarget(id, foe);
      fought = true;
    }
    if (fought && now.fought !== true) this.set({ ...now, fought: true });
  }

  // ---------- what happens to them ----------

  /** A raid, or an ambush that has sprung, or the end of one: the road is quiet again some days after. */
  stirred(tick: Tick): void {
    this.state = { ...this.state, stirred: tick };
  }

  /** One of `GUEST_ASKS`: the player has something else to see to. */
  asked(tick: Tick): void {
    this.state = { ...this.state, busy: tick };
  }

  /** `CreatureDied`: their people hear of it, and some day somebody comes to ask. */
  died(ctx: TickContext, id: EntityId, called: string): void {
    const { now } = this.state;
    if (now === undefined || !now.ids.includes(id)) return;
    const first = now.ids[0] === id;
    const ids = now.ids.filter((who) => who !== id);
    const name = first ? now.name : called;
    this.set({ ...now, ids, walks: (now.walks ?? []).filter(([who]) => who !== id) });
    ctx.emit({ type: 'GuestDied', id, kind: now.kind, name, civ: now.civ, first });
    if (ids.length === 0) this.done(ctx, now);
    else if (first && now.phase !== 'leaving') this.goOut(ctx, this.state.now as GuestState, 'bereft', { hall: now.hall });
  }

  // ---------- the save ----------

  serialize(): { guests?: GuestsState } {
    return Object.keys(this.state).length === 0 ? {} : { guests: structuredClone(this.state) };
  }

  restore(state: GuestsState | undefined): void {
    this.state = state === undefined ? {} : structuredClone(state);
  }
}
