/**
 * `02-systems/10-dwarves.md` § The midwinter feast: offered in early winter, called or let go by the
 * player, and held at midwinter's sunset out of what the hall then has. How it goes is worked out from
 * three counts, the same the offer shows, so nothing is drawn. The evening lasts `FEAST_HOURS`: whoever
 * is free in any of them comes, the squads too but for a watch, and how it went is told once they sit there.
 */
import { dayOfSeasonOf, seasonOf, yearOf } from '@core/calendar';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C, ItemFlag, type Brain, type Item, type Needs, type Squad } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import type { HealthReader } from '@systems/health';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import type { ThreatsReader } from '@systems/threats';
import type { WeatherReader } from '@systems/weather';
import type { Activities } from './activities';
import { hasHostileInSight } from './brain';
import {
  FEAST_ALE_EACH, FEAST_CALL_TICKS, FEAST_DAY, FEAST_FAIR_PERCENT, FEAST_HOURS, FEAST_LARGE_HALL, FEAST_LARGE_OFFER_DAY, FEAST_LAST_DAY, FEAST_MOURN_DAYS, FEAST_NEW_DRINKS, FEAST_OFFER_DAY,
  FEAST_OFFER_LAST_DAY, FEAST_SEATS_MAX, FEAST_TIPSY_TICKS, FEAST_TOLD_HOURS, FEAST_TOLD_LAST_HOURS, HARVEST_TOLD_HOURS, HARVEST_TOLD_LAST_HOURS, MIST_JOY, NEED_DEFER_PRIORITY, SIT_TICKS,
} from './constants';
import type { HarvestIndoors } from './harvest';
import { quiet, type Mourning } from './mourning';
import type { DwarvesReader } from './reader';
import { HELD } from './whims';

const SPRING = 0;
const AUTUMN = 2;
const WINTER = 3;
/** The hour it is held at with no weather to say when the sun sets. */
const EVENING_HOUR = 18;
/** `12` § Quality: fine. */
const FINE = 2;
const DRINK_CATEGORY = 'drink';
/** `13`: what a porter does with goods on their way to a stockpile. */
const STORING_JOB = 'haul_to_stockpile';
const MEAL_CATEGORY = 'food/meal';
/** The good meals of any quality, the one that keeps least first; any other meal is one of fine quality or better. */
const GOOD_MEALS: readonly string[] = ['food/meal/feast', 'food/meal/fine', 'food/meal/lavish'];

/** `great`: all it asks; `fair`; `poor`: under `FEAST_FAIR_PERCENT` of the ale or of the meals. */
export type FeastGrade = 'great' | 'fair' | 'poor';
export type FeastPart = 'ale' | 'meals' | 'seats';

/** `DwarvesState.midwinter`: this winter's feast, or the last one's, and the winter of the last great one. */
export interface MidwinterState {
  readonly year: number;
  readonly state: 'offered' | 'called' | 'declined' | 'held' | 'passed';
  /** The year of the last great feast that was not one too soon after another. */
  readonly great?: number;
  /** The drinks on that feast's table, by material, ascending; absent in older saves. */
  readonly drinks?: readonly number[];
  /** The evening under way, from its sunset to its end; absent at any other time. */
  readonly evening?: FeastEvening;
}

/** A feast under way: how it goes was settled at its sunset, when the food and the drink were set out. */
export interface FeastEvening {
  readonly since: Tick;
  readonly grade: FeastGrade;
  /** A great one too soon after another, with nothing new on the table. */
  readonly again: boolean;
  /** A great one the winter after another, with something new on the table. */
  readonly more?: true;
  readonly ale: number;
  readonly meals: number;
  readonly short: string;
  readonly tipsy: boolean;
  /** Who has sat down to it, in the order they came. */
  came: EntityId[];
  /** `MidwinterFeast` is out. */
  told?: true;
  /** No midwinter: the hall sits down with guests (28 § The Thane next door), and 21 tells how it goes. */
  readonly guests?: true;
  /** No midwinter: the harvest evening (`harvest.ts`), which lasts `hours`: the fire's tile and the places round it, none by the hearth, and why it is there. */
  readonly harvest?: { readonly ring: readonly TileIndex[]; readonly hours: number };
  readonly indoors?: HarvestIndoors | '';
  /** What shuts the way out, when that is why. */
  readonly blocker?: EntityId;
}

/** `MidwinterView.more`: what makes a feast great the winter after a great one: either of the two. */
export interface FeastMore {
  /** Meals of fine quality or better. */
  readonly dishes: { readonly have: number; readonly need: number };
  /** Drinks of kinds that were not on last winter's table, and those that were, by material. */
  readonly drink: { readonly have: number; readonly need: number; readonly last: readonly number[] };
  readonly met: boolean;
}

/** One of the things a feast takes, and what of it there will be on the evening. */
export interface FeastNeed {
  readonly part: FeastPart;
  readonly have: number;
  readonly need: number;
  /** How many more there are now that will have rotted by then; absent for none. */
  readonly spoils?: number;
}

/** `dwarves.setAside()`: the good meals a feast to come takes, and how many more than it takes there are (less than none: how many are wanting). */
export interface SetAside {
  readonly ids: ReadonlySet<EntityId>;
  readonly spare: number;
  /** The drinks it takes. */
  readonly ale: number;
}

/** `dwarves.midwinter()`: the feast as the units panel's page shows it. */
export interface MidwinterView {
  readonly state: 'offered' | 'called' | 'declined';
  /** Days to its evening; 0 on the day. */
  readonly days: number;
  readonly guests: number;
  readonly parts: readonly FeastNeed[];
  /** How it would go with what the hall has now. */
  readonly grade: FeastGrade;
  /** The hall had a great one last winter: another pays less, unless it has `more`. */
  readonly again: boolean;
  /** What another asks for on top; null when last winter had no great one. */
  readonly more: FeastMore | null;
}

/** `dwarves.feasting()`: the feast under way: the tick its evening ends, and who has sat down to it, in the order they came. */
export interface Feasting {
  readonly until: Tick;
  readonly guests: readonly EntityId[];
}

interface ItemRow { readonly id: string; readonly category: string }

/** What the hall has for the table: drinks and good meals, in the order they are used. */
interface Table { readonly ale: Stack[]; readonly meals: Stack[]; /** Good meals that will have rotted by the evening. */ readonly spoils: Stack[] }
interface Stack { readonly rank: number; readonly id: EntityId; readonly count: number; readonly material: number; readonly quality: number }

const units = (stacks: readonly Stack[]): number => stacks.reduce((n, stack) => n + stack.count, 0);

/** Whether a party that was warned of is here before `tick`. */
function raidBefore(ctx: TickContext, tick: Tick): boolean {
  if (!ctx.readers.has('18')) return false;
  const threats = ctx.readers.of<ThreatsReader>('18');
  const mist = threats.mist();
  return threats.coming().some((party) => party.arrivalTick < tick) || mist?.state === 'night' || (mist?.state === 'gathering' && mist.night < tick) || (threats.revenant()?.due ?? null) !== null;
}

/** Whether anything is warned of, however far off, or a party that is no caravan and that the hall has seen is on the map: the squads stay as they are. */
function foesAbout(ctx: TickContext): boolean {
  if (!ctx.readers.has('18')) return false;
  const threats = ctx.readers.of<ThreatsReader>('18');
  return threats.coming().length > 0 || raidBefore(ctx, ctx.tick + TICKS_PER_DAY) || threats.activeParties().some((id) => threats.party(id)?.purpose === 'beast');
}

/** A squad with nobody to go for, to follow or to stand by. */
function spares(squad: Squad): boolean {
  return squad.standBy === undefined && !squad.orders.some((order) => order.kind === 'kill' || order.kind === 'follow');
}

/** The hall's dead who died since a tick, buried or not, in the order they died. */
export function deadSince(ctx: TickContext, since: number): readonly { readonly name: string; readonly buried: boolean }[] {
  if (!ctx.readers.has('14')) return [];
  return ctx.readers.of<BuildingsReader>('14').hallDead().filter((dead) => (dead.died ?? -1) >= since).sort((a, b) => (a.died ?? 0) - (b.died ?? 0) || a.id - b.id);
}

export class Midwinter {
  private feast: MidwinterState | null = null;

  constructor(private readonly activities: Activities, private readonly mourning: Mourning) {
    // Whoever sits down stays to the end.
    activities.feastUntil = (tick) => (this.until > tick ? this.until : tick + SIT_TICKS);
    activities.keepsMeals = (ctx) => this.keptMeals(ctx);
  }

  /** The good meals set aside, with the tick and the state of the store they were counted at. Derived. */
  private aside: { readonly key: string; readonly meals: SetAside | null } = { key: '', meals: null };

  /** § The midwinter feast, What it takes: from the call to the evening the good meals are kept while there are no more than it takes, and so for a Thane who is to come (28), for the guests' share too; null while none are. */
  private keptMeals(ctx: TickContext): ReadonlySet<EntityId> | null {
    const meals = this.setAside(ctx.world.entities, ctx.registry, ctx.readers, ctx.tick, () => ctx.readers.of<DwarvesReader>('10'));
    return meals === null || meals.spare > 0 ? null : meals.ids;
  }

  /** `dwarves.setAside()`: the good meals that will still be good on the evening of a feast that is called, or of a Thane's supper; null with neither to come. */
  setAside(entities: Pick<EntityStore, 'with' | 'get' | 'revision'>, registry: Registry, readers: ReaderSetLike, tick: Tick, reader: () => Pick<DwarvesReader, 'list' | 'adults'>): SetAside | null {
    const guests = readers.has('21') ? readers.of<{ supperGuests?(): number; supperAt?(): Tick }>('21') : null;
    const strangers = guests?.supperGuests?.() ?? 0;
    if (strangers === 0 && this.standing(tick)?.state !== 'called') return null;
    const key = `${tick}|${entities.revision(C.Item)}`;
    if (this.aside.key !== key) {
      const { meals } = this.stock(entities, registry, readers, tick, strangers === 0 ? Midwinter.eveningAt(readers, tick) : guests?.supperAt?.() ?? tick);
      const dwarves = reader();
      this.aside = { key, meals: { ids: new Set(meals.map((m) => m.id)), spare: units(meals) - dwarves.list().length - strangers, ale: (dwarves.adults().length + strangers) * FEAST_ALE_EACH } };
    }
    return this.aside.meals;
  }

  /** The day of winter; none, or less, in the autumn before it. */
  private static winterDay(tick: Tick): number {
    return dayOfSeasonOf(tick) - (WINTER - seasonOf(tick)) * DAYS_PER_SEASON;
  }

  /** The hour the sun sets, when the feast begins. */
  private static sunset(readers: ReaderSetLike): number {
    return readers.has('06') ? readers.of<WeatherReader>('06').daylightHours()[1] : EVENING_HOUR;
  }

  /** The tick of the next sunset the feast may begin at. */
  private static eveningAt(readers: ReaderSetLike, tick: Tick): Tick {
    const today = tick - tick % TICKS_PER_DAY + Midwinter.sunset(readers) * TICKS_PER_HOUR;
    return today + Math.max(today < tick ? 1 : 0, FEAST_DAY - Midwinter.winterDay(tick)) * TICKS_PER_DAY;
  }

  // ---------- what it takes ----------

  /** Where an item stands in the order the feast's meals are eaten in; -1 for what is no good meal. */
  private static mealRank(row: ItemRow | undefined, quality: number): number {
    if (row === undefined) return -1;
    const rank = GOOD_MEALS.indexOf(row.category);
    return rank >= 0 ? rank : row.category.startsWith(MEAL_CATEGORY) && quality >= FINE ? GOOD_MEALS.length : -1;
  }

  /**
   * The hall's drinks and good meals in stock, in the order they are used: what is available, and what a porter has in hand
   * for a stockpile. A meal that will have rotted by `evening`, as it lies now, is apart from the others.
   */
  private stock(entities: Pick<EntityStore, 'with' | 'get'>, registry: Registry, readers: ReaderSetLike, tick: Tick, evening: Tick): Table {
    const items = registry.table<ItemRow>('items');
    const jobs = readers.has('11') ? readers.of<Partial<JobsReader>>('11') : null;
    const store = readers.has('13') ? readers.of<Partial<ItemsReader>>('13') : null;
    const keeps = (id: EntityId): boolean => {
      const left = evening <= tick ? null : store?.rotOutlook?.(id)?.toRot ?? null;
      return left === null || tick + left > evening;
    };
    const ale: Stack[] = [];
    const meals: Stack[] = [];
    const spoils: Stack[] = [];
    for (const id of entities.with(C.Item)) {
      const it = entities.get(id, C.Item) as Item;
      const held = it.flags & HELD;
      if ((held !== 0 || it.carriedBy !== 0) && !(held === ItemFlag.Reserved && it.reservedBy !== 0 && jobs?.typeOf?.(it.reservedBy) === STORING_JOB)) continue;
      const row = items.byIndex(it.type);
      const { count, material, quality } = it;
      if (row?.category === DRINK_CATEGORY || row?.category.startsWith(`${DRINK_CATEGORY}/`) === true) ale.push({ rank: 0, id, count, material, quality });
      const rank = Midwinter.mealRank(row, quality);
      if (rank >= 0) (keeps(id) ? meals : spoils).push({ rank, id, count, material, quality });
    }
    const order = (a: Stack, b: Stack): number => a.rank - b.rank || a.id - b.id;
    return { ale: ale.sort(order), meals: meals.sort(order), spoils };
  }

  private parts({ ale, meals, spoils }: Table, readers: ReaderSetLike, dwarves: Pick<DwarvesReader, 'list' | 'adults'>, strangers = 0): MidwinterView['parts'] {
    const guests = dwarves.list().length + strangers;
    return [
      { part: 'ale', have: units(ale), need: (dwarves.adults().length + strangers) * FEAST_ALE_EACH },
      { part: 'meals', have: units(meals), need: guests, ...(spoils.length === 0 ? {} : { spoils: units(spoils) }) },
      { part: 'seats', have: readers.has('14') ? readers.of<BuildingsReader>('14').diningSeats().length : 0, need: Math.min(FEAST_SEATS_MAX, guests) },
    ];
  }

  /** § The midwinter feast, The winter after: what a hall that kept a great one last winter must have besides. */
  private more({ ale, meals }: Table, guests: number): FeastMore {
    const dishes = { have: units(meals.filter((m) => m.quality >= FINE)), need: guests };
    const last = this.feast?.drinks ?? Midwinter.usual(ale);
    const drink = { have: units(ale.filter((a) => !last.includes(a.material))), need: FEAST_NEW_DRINKS, last };
    return { dishes, drink, met: dishes.have >= dishes.need || drink.have >= drink.need };
  }

  /** The hall's commonest drink, for a save that does not know last winter's table. */
  private static usual(ale: readonly Stack[]): number[] {
    const by = new Map<number, number>();
    for (const a of ale) by.set(a.material, (by.get(a.material) ?? 0) + a.count);
    return Array.from(by).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, 1).map(([material]) => material);
  }

  private static grade(parts: MidwinterView['parts']): FeastGrade {
    if (parts.every((p) => p.have >= p.need)) return 'great';
    // Some may stand: seats alone never make a feast a poor one.
    return parts.some((p) => p.part !== 'seats' && p.have * 100 < p.need * FEAST_FAIR_PERCENT) ? 'poor' : 'fair';
  }

  // ---------- the offer ----------

  /** This winter's feast while its evening is still to come. */
  private standing(tick: Tick): MidwinterState | null {
    return this.feast !== null && this.feast.year === yearOf(tick) && !['held', 'passed'].includes(this.feast.state) ? this.feast : null;
  }

  private again(year: number): boolean {
    return this.feast?.great === year - 1;
  }

  view(entities: Pick<EntityStore, 'with' | 'get'>, registry: Registry, readers: ReaderSetLike, dwarves: DwarvesReader, tick: Tick): MidwinterView | null {
    const feast = this.standing(tick);
    if (feast === null) return null;
    const table = this.stock(entities, registry, readers, tick, Midwinter.eveningAt(readers, tick));
    const parts = this.parts(table, readers, dwarves);
    const guests = dwarves.list().length;
    const again = this.again(feast.year);
    return { state: feast.state as MidwinterView['state'], days: Math.max(0, FEAST_DAY - Midwinter.winterDay(tick)), guests, parts, grade: Midwinter.grade(parts), again,
      more: again ? this.more(table, guests) : null };
  }

  /** `dwarves.feasting()`: null at any time but the feast's evening. */
  feasting(): Feasting | null {
    const guests = this.feast?.evening?.came;
    return guests === undefined ? null : { until: this.until, guests };
  }

  /** `21` § Evaluation: word of a great feast goes round in the spring after it. */
  word(season: number, year: number): boolean {
    return season === SPRING && this.feast?.great === year - 1;
  }

  /** `DayPassed`: the offer, on the first calm day from `FEAST_OFFER_DAY` on, or from `FEAST_LARGE_OFFER_DAY` of autumn to a large hall, with its hearth lit. */
  day(ctx: TickContext, dwarves: DwarvesReader): void {
    const season = seasonOf(ctx.tick);
    if (season !== WINTER && season !== AUTUMN) return;
    const day = Midwinter.winterDay(ctx.tick);
    const year = yearOf(ctx.tick);
    const from = dwarves.list().length > FEAST_LARGE_HALL ? FEAST_LARGE_OFFER_DAY - DAYS_PER_SEASON : FEAST_OFFER_DAY;
    if (day < from || day > FEAST_OFFER_LAST_DAY || this.feast?.year === year) return;
    if (dwarves.adults().length === 0 || !this.hearthLit(ctx) || !quiet(ctx)) return;
    const { evening: _over, ...last } = this.feast ?? {};
    this.feast = { ...last, year, state: 'offered' };
    ctx.emit({ type: 'MidwinterOffered', days: FEAST_DAY - day });
  }

  private hearthLit(ctx: TickContext): boolean {
    if (!ctx.readers.has('14')) return false;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    return buildings.get(buildings.hearth())?.state === 'built';
  }

  /** `AnswerMidwinter { answer }`: called, or let go or called off; it may be answered anew till its evening. */
  answer(cmd: Command, ctx: TickContext): CommandResult {
    const { answer } = cmd;
    if (answer !== 'yes' && answer !== 'no') return reject('bad_setting');
    const feast = this.standing(ctx.tick);
    if (feast === null) return reject('no_feast');
    this.feast = { ...feast, state: answer === 'yes' ? 'called' : 'declined' };
    return OK;
  }

  // ---------- the evening ----------

  /** `HourPassed`: at sunset from `FEAST_DAY` on, the feast that was called is held, or waits for a calm evening. */
  hour(ctx: TickContext, hour: number, dwarves: DwarvesReader): void {
    const feast = this.standing(ctx.tick);
    const day = Midwinter.winterDay(ctx.tick);
    if (feast === null || day < FEAST_DAY || hour !== Midwinter.sunset(ctx.readers)) return;
    if (feast.state !== 'called') { this.feast = { ...feast, state: 'passed' }; return; }
    if (quiet(ctx) && !raidBefore(ctx, ctx.tick + TICKS_PER_DAY) && this.sitDown(ctx, feast, dwarves)) return;
    const over = day >= FEAST_LAST_DAY;
    if (over) this.feast = { ...feast, state: 'passed' };
    if (over || day === FEAST_DAY) ctx.emit({ type: 'MidwinterPutOff', over });
  }

  /** The feast begins: food and drink are set out, and the hall is called; false when nobody can come. */
  private sitDown(ctx: TickContext, feast: MidwinterState, dwarves: DwarvesReader): boolean {
    const table = this.stock(ctx.world.entities, ctx.registry, ctx.readers, ctx.tick, ctx.tick);
    const parts = this.parts(table, ctx.readers, dwarves);
    const grade = Midwinter.grade(parts);
    this.until = ctx.tick + FEAST_HOURS * TICKS_PER_HOUR;
    if (this.call(ctx, dwarves, []) === 0 && !dwarves.list().some((id) => this.atTable(id))) { this.until = 0; return false; }
    const after = grade === 'great' && this.again(feast.year);
    const more = after ? this.more(table, dwarves.list().length) : null;
    // What is new comes to the table first.
    const fresh = (stack: Stack): number => (more?.drink.last.includes(stack.material) === false ? 0 : 1);
    const ale = more === null ? table.ale : table.ale.slice().sort((a, b) => fresh(a) - fresh(b) || a.id - b.id);
    const meals = more === null ? table.meals : table.meals.slice().sort((a, b) => (b.quality >= FINE ? 1 : 0) - (a.quality >= FINE ? 1 : 0) || a.rank - b.rank || a.id - b.id);
    // The hall eats and drinks its shares, those of the watch and the sick too.
    const need = (part: FeastPart): number => parts.find((p) => p.part === part)?.need ?? 0;
    const drinks = new Set<number>();
    const drunk = this.use(ctx, ale, need('ale'), drinks);
    const eaten = this.use(ctx, meals, need('meals'));
    const pays = grade === 'great' && (more === null || more.met);
    this.feast = {
      ...feast, state: 'held', ...(pays ? { great: feast.year, drinks: Array.from(drinks).sort((a, b) => a - b) } : {}),
      evening: {
        since: ctx.tick, grade, again: more !== null && !more.met, ...(more?.met === true ? { more: true as const } : {}), ale: drunk, meals: eaten,
        // What the hall was shortest of, for its line.
        short: parts.filter((p) => p.have < p.need).sort((a, b) => a.have * b.need - b.have * a.need)[0]?.part ?? '',
        tipsy: drunk * 100 >= need('ale') * FEAST_FAIR_PERCENT, came: [],
      },
    };
    ctx.emit({ type: 'MidwinterCalled', hall: dwarves.list().length });
    return true;
  }

  /** `dwarves.guestTable(n, evening)`: what a feast for the hall and `n` guests takes, and what of it there will be at `evening` (28 § The Thane next door). */
  guestTable(entities: Pick<EntityStore, 'with' | 'get'>, registry: Registry, readers: ReaderSetLike, dwarves: DwarvesReader, strangers: number, tick: Tick, evening: Tick): MidwinterView['parts'] {
    return this.parts(this.stock(entities, registry, readers, tick, evening), readers, dwarves, strangers);
  }

  /** `GuestFeast`: the hall sits down with its guests, as at midwinter; the ale and the meals of all of them are set out. */
  host(ctx: TickContext, strangers: number, grade: FeastGrade, dwarves: DwarvesReader): void {
    if (ctx.tick < this.until) return;
    const table = this.stock(ctx.world.entities, ctx.registry, ctx.readers, ctx.tick, ctx.tick);
    const [ale, meals] = this.parts(table, ctx.readers, dwarves, strangers).map((p) => p.need);
    this.until = ctx.tick + FEAST_HOURS * TICKS_PER_HOUR;
    this.call(ctx, dwarves, []);
    const drunk = this.use(ctx, table.ale, ale ?? 0);
    const eaten = this.use(ctx, table.meals, meals ?? 0);
    this.feast = { ...(this.feast ?? { year: 0, state: 'passed' }), evening: {
      since: ctx.tick, grade, again: false, ale: drunk, meals: eaten, short: '', tipsy: drunk * 100 >= (ale ?? 0) * FEAST_FAIR_PERCENT, came: [], guests: true,
    } };
  }

  // ---------- the harvest evening ----------

  /** The harvest evening's own part: the hall sits there, and it is over (`harvest.ts`). */
  harvestTold: (ctx: TickContext, evening: FeastEvening, alarm: boolean, dwarves: DwarvesReader) => void = () => undefined;
  harvestOver: (ctx: TickContext) => void = () => undefined;

  /** `10` § The harvest evening: the hall sits down round `ring`'s first tile, or by its hearth with an empty one; false when nobody can come. */
  gather(ctx: TickContext, dwarves: DwarvesReader, harvest: { readonly ring: readonly TileIndex[]; readonly hours: number }): boolean {
    if (ctx.tick < this.until) return false;
    this.until = ctx.tick + harvest.hours * TICKS_PER_HOUR;
    const before = this.feast;
    this.feast = { ...(before ?? { year: 0, state: 'passed' }), evening: { since: ctx.tick, grade: 'fair', again: false, ale: 0, meals: 0, short: '', tipsy: false, came: [], harvest } };
    if (this.call(ctx, dwarves, []) > 0) return true;
    this.until = 0;
    this.feast = before;
    return false;
  }

  /** What was laid out for it: food for so many, and drinks. */
  setTable(food: number, ale: number, indoors: HarvestIndoors | '', blocker?: EntityId): void {
    const evening = this.feast?.evening;
    if (evening !== undefined) this.feast = { ...(this.feast as MidwinterState), evening: { ...evening, meals: food, ale, indoors, ...(blocker === undefined ? {} : { blocker }) } };
  }

  /** Whether a party that was warned of is due within a day. */
  threatened(ctx: TickContext): boolean {
    return raidBefore(ctx, ctx.tick + TICKS_PER_DAY);
  }

  watching(ctx: TickContext, dwarves: DwarvesReader): EntityId[] {
    return Array.from(this.watch(ctx, dwarves));
  }

  /** The places of the evening under way that are not at a table: round the fire, or (empty) in the hearth hall; undefined at any feast. */
  private places(): readonly TileIndex[] | undefined {
    const harvest = this.feast?.evening?.harvest;
    return harvest === undefined ? undefined : harvest.ring.slice(1);
  }

  /** The tick the feast under way ends; 0 with none (rebuilt at load). */
  until = 0;

  /** At the feast, or at a wake this evening, which sits at the same tables. */
  private atTable(id: EntityId): boolean {
    const plan = this.activities.plans.get(id);
    return plan?.feast === true || plan?.wake !== undefined;
  }

  /** Each tick of the evening: who has arrived, who may come now, the line, and the end. */
  tick(ctx: TickContext, dwarves: DwarvesReader): void {
    const evening = this.feast?.evening;
    if (evening === undefined) return;
    const over = ctx.tick >= this.until;
    // An alarm empties the tables: whoever has a post or a shelter goes to it.
    const alarm = !quiet(ctx);
    if (!over && !alarm && (ctx.tick - evening.since) % FEAST_CALL_TICKS !== 0) return;
    this.arrivals(ctx, evening, dwarves);
    if (evening.told === undefined && (alarm || this.seated(ctx, evening, dwarves))) this.tell(ctx, evening, dwarves, alarm);
    if (over || alarm) {
      this.until = 0;
      for (const id of dwarves.list()) if (this.activities.plans.get(id)?.feast === true) this.release(ctx, id);
      const { evening: _over, ...rest } = this.feast as MidwinterState;
      this.feast = rest;
      if (evening.harvest !== undefined) this.harvestOver(ctx);
      return;
    }
    const watch = this.watch(ctx, dwarves);
    for (const id of watch) if (this.activities.plans.get(id)?.feast === true) this.release(ctx, id);
    this.sendToCare(ctx, dwarves);
    this.call(ctx, dwarves, evening.came, watch);
  }

  /** Whether it is time to look at the hall: everyone but the sick and the watch sits there, or it grows late. */
  private seated(ctx: TickContext, evening: FeastEvening, dwarves: DwarvesReader): boolean {
    const ticks = ctx.tick - evening.since;
    const [soon, late] = evening.harvest === undefined ? [FEAST_TOLD_HOURS, FEAST_TOLD_LAST_HOURS] : [HARVEST_TOLD_HOURS, HARVEST_TOLD_LAST_HOURS];
    if (ticks < soon * TICKS_PER_HOUR) return false;
    if (ticks >= late * TICKS_PER_HOUR) return true;
    const watch = this.watch(ctx, dwarves);
    const health = ctx.readers.has('17') ? ctx.readers.of<HealthReader>('17') : null;
    return dwarves.list().every((id) => evening.came.includes(id) || watch.has(id) || health?.isPatient(id) === true);
  }

  /** Those who have sat down: fed and in drink, as far as both went round. */
  private arrivals(ctx: TickContext, evening: FeastEvening, dwarves: DwarvesReader): void {
    const entities = ctx.world.entities;
    for (const id of dwarves.list()) {
      if (evening.came.includes(id) || !this.atTable(id) || this.activities.plans.get(id)?.phase !== 'use') continue;
      const n = entities.get(id, C.Needs);
      if (n === undefined) continue;
      const after: Needs = { ...n, ...(evening.came.length < evening.meals ? { hunger: 0 } : {}), ...(evening.ale > 0 ? { thirst: 0 } : {}), joy: Math.max(0, n.joy - MIST_JOY) };
      entities.add(id, C.Needs, after);
      if (evening.tipsy && !dwarves.isChild(id)) this.activities.tipsyUntil.set(id, Math.max(this.activities.tipsyUntil.get(id) ?? 0, ctx.tick + FEAST_TIPSY_TICKS));
      evening.came.push(id);
    }
  }

  /** `MidwinterFeast`: who has sat down to it by now. */
  private tell(ctx: TickContext, evening: FeastEvening, dwarves: DwarvesReader, alarm: boolean): void {
    evening.told = true;
    if (evening.harvest !== undefined) { this.harvestTold(ctx, evening, alarm, dwarves); return; }
    if (evening.guests === true) return;
    const hall = dwarves.list();
    const came = evening.came.length;
    const since = ctx.tick - FEAST_MOURN_DAYS * TICKS_PER_DAY;
    const names = ctx.readers.has('14') ? [...ctx.readers.of<BuildingsReader>('14').remembered().filter((dead) => dead.tick >= since).map((dead) => dead.name), ...deadSince(ctx, since).filter((dead) => !dead.buried).map((dead) => dead.name)] : [];
    const { grade, again, more, ale, meals, short } = evening;
    const watch = Array.from(this.watch(ctx, dwarves)).filter((id) => !evening.came.includes(id));
    ctx.emit({ type: 'MidwinterFeast', grade, again, ...(more === true ? { more } : {}), came, hall: hall.length, ale, meals, short, names,
      ...(watch.length === 0 ? {} : { watch }), ...(alarm ? { alarm } : {}) });
  }

  /** Calls whoever may come now and has not been there; how many set out. */
  private call(ctx: TickContext, dwarves: DwarvesReader, came: readonly EntityId[], watch: ReadonlySet<EntityId> = this.watch(ctx, dwarves)): number {
    let n = 0;
    for (const id of dwarves.list()) {
      if (came.includes(id) || this.atTable(id) || !this.freeOf(ctx, id, watch) || hasHostileInSight(ctx, id)) continue;
      if (this.mourning.call(ctx, id, dwarves, (brain) => this.activities.startFeastErrand(ctx, id, brain, this.places()))) n += 1;
    }
    return n;
  }

  /** `10` § Behavior selection: a dwarf choosing what to do goes to the feast that is on; whether it set out. */
  choose(ctx: TickContext, id: EntityId, b: Brain, dwarves: DwarvesReader): boolean {
    const evening = this.feast?.evening;
    if (evening === undefined || ctx.tick >= this.until || evening.came.includes(id) || !quiet(ctx) || !this.freeOf(ctx, id, this.watch(ctx, dwarves))) return false;
    if (!this.mourning.mayComeNow(ctx, id, dwarves) || this.careWaitsFor(ctx, id) || !this.activities.canStartHallErrand(ctx, id)) return false;
    if ((ctx.world.entities.get(id, C.Worker)?.jobId ?? 0) !== 0) ctx.jobs.interrupt(id, true);
    return this.activities.startFeastErrand(ctx, id, b, this.places());
  }

  // ---------- the squads that evening ----------

  /** Whether a dwarf's squad spares it: always for one off duty; none while a party is warned of or a foe is about; else all but the watch and those with a foe to go for. */
  private freeOf(ctx: TickContext, id: EntityId, watch: ReadonlySet<EntityId>): boolean {
    if (!ctx.readers.has('16')) return true;
    const combat = ctx.readers.of<CombatReader>('16');
    if (!combat.onDuty(id)) return true;
    const squad = combat.squadOf(id);
    return squad !== undefined && !watch.has(id) && spares(squad) && !foesAbout(ctx);
  }

  /** The watch: of each squad that has a post, the first of those whose turn it is at it who is up and well. */
  private watch(ctx: TickContext, dwarves: DwarvesReader): ReadonlySet<EntityId> {
    const out = new Set<EntityId>();
    if (!ctx.readers.has('16')) return out;
    const combat = ctx.readers.of<CombatReader>('16');
    const hall = new Set(dwarves.list());
    const health = ctx.readers.has('17') ? ctx.readers.of<HealthReader>('17') : null;
    for (const squad of combat.squads()) {
      if (squad.station === null && (squad.patrol ?? []).length === 0 && squad.orders.length === 0) continue;
      const one = squad.members.filter((id) => hall.has(id) && combat.onDuty(id) && !combat.onlyTrains(id) && health?.isConscious(id) !== false && health?.isPatient(id) !== true &&
        this.activities.plans.get(id)?.need !== 'rest').sort((a, b) => a - b)[0];
      if (one !== undefined) out.add(one);
    }
    return out;
  }

  // ---------- who is needed elsewhere ----------

  private careWaitsFor(ctx: TickContext, id: EntityId): boolean {
    if (!ctx.readers.has('11')) return false;
    const jobs = ctx.readers.of<JobsReader>('11');
    return jobs.careWaiting() > 0 && jobs.hasUrgent(id, NEED_DEFER_PRIORITY);
  }

  /** One guest for each patient's job that waits gets up from the table. */
  private sendToCare(ctx: TickContext, dwarves: DwarvesReader): void {
    if (!ctx.readers.has('11')) return;
    const jobs = ctx.readers.of<JobsReader>('11');
    let waits = jobs.careWaiting();
    if (waits === 0) return;
    for (const id of dwarves.list()) {
      if (waits === 0) return;
      if (this.activities.plans.get(id)?.feast !== true || !jobs.hasUrgent(id, NEED_DEFER_PRIORITY)) continue;
      this.release(ctx, id);
      waits -= 1;
    }
  }

  /** Up from the table: the dwarf chooses anew this tick. */
  private release(ctx: TickContext, id: EntityId): void {
    const brain = ctx.world.entities.get(id, C.Brain);
    if (brain === undefined) return;
    this.activities.cancel(ctx, id);
    ctx.world.services.movement?.stopWalking(id);
    ctx.world.entities.add(id, C.Brain, { ...(ctx.world.entities.get(id, C.Brain) ?? brain), behavior: 'idle', activity: '', behaviorUntil: ctx.tick, targetTile: -1 });
  }

  private use(ctx: TickContext, stacks: readonly Stack[], need: number, kinds?: Set<number>): number {
    let left = need;
    for (const { id, count, material } of stacks) {
      if (left <= 0) break;
      kinds?.add(material);
      const n = Math.min(left, count);
      ctx.world.services.items?.consume(id, n);
      left -= n;
    }
    return need - left;
  }

  // ---------- the save ----------

  serialize(): { midwinter?: MidwinterState } {
    if (this.feast === null) return {};
    const { evening } = this.feast;
    return { midwinter: { ...this.feast, ...(evening === undefined ? {} : { evening: { ...evening, came: evening.came.slice() } }) } };
  }

  restore(state: MidwinterState | undefined): void {
    const evening = state?.evening;
    this.feast = state === undefined ? null : { ...state, ...(evening === undefined ? {} : { evening: { ...evening, came: evening.came.slice() } }) };
    this.until = evening === undefined ? 0 : evening.since + (evening.harvest?.hours ?? FEAST_HOURS) * TICKS_PER_HOUR;
  }
}
