/**
 * `02-systems/10-dwarves.md` § The midwinter feast: offered in early winter, called or let go by the
 * player, and held at midwinter's sunset out of what the hall then has. How it goes is worked out from
 * three counts, the same the offer shows, so nothing is drawn.
 */
import { dayOfSeasonOf, seasonOf, yearOf } from '@core/calendar';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C, type Item, type Needs } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, Tick } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { ThreatsReader } from '@systems/threats';
import type { WeatherReader } from '@systems/weather';
import type { Activities } from './activities';
import {
  FEAST_ALE_EACH, FEAST_DAY, FEAST_FAIR_PERCENT, FEAST_LAST_DAY, FEAST_MOURN_DAYS, FEAST_OFFER_DAY, FEAST_OFFER_LAST_DAY, FEAST_SEATS_MAX, FEAST_TIPSY_TICKS, MIST_JOY,
} from './constants';
import { calm, type Mourning } from './mourning';
import type { DwarvesReader } from './reader';
import { HELD } from './whims';

const SPRING = 0;
const WINTER = 3;
/** The hour it is held at with no weather to say when the sun sets. */
const EVENING_HOUR = 18;
/** `12` § Quality: fine. */
const FINE = 2;
const DRINK_CATEGORY = 'drink';
const MEAL_CATEGORY = 'food/meal';
/** The good meals of any quality, the one that keeps least first; any other meal is one of fine quality or better. */
const GOOD_MEALS = ['food/meal/feast', 'food/meal/fine', 'food/meal/lavish'];

/** `great`: all it asks; `fair`; `poor`: under `FEAST_FAIR_PERCENT` of the ale or of the meals. */
export type FeastGrade = 'great' | 'fair' | 'poor';
export type FeastPart = 'ale' | 'meals' | 'seats';

/** `DwarvesState.midwinter`: this winter's feast, or the last one's, and the winter of the last great one. */
export interface MidwinterState {
  readonly year: number;
  readonly state: 'offered' | 'called' | 'declined' | 'held' | 'passed';
  /** The year of the last great feast that was not one too soon after another. */
  readonly great?: number;
}

/** `dwarves.midwinter()`: the feast as the units panel's page shows it. */
export interface MidwinterView {
  readonly state: 'offered' | 'called' | 'declined';
  /** Days to its evening; 0 on the day. */
  readonly days: number;
  readonly guests: number;
  readonly parts: readonly { readonly part: FeastPart; readonly have: number; readonly need: number }[];
  /** How it would go with what the hall has now. */
  readonly grade: FeastGrade;
  /** The hall had a great one last winter: another pays less. */
  readonly again: boolean;
}

interface ItemRow { readonly id: string; readonly category: string }

export class Midwinter {
  private feast: MidwinterState | null = null;

  constructor(private readonly activities: Activities, private readonly mourning: Mourning) {}

  // ---------- what it takes ----------

  /** Where an item stands in the order the feast's meals are eaten in; -1 for what is no good meal. */
  private static mealRank(row: ItemRow | undefined, quality: number): number {
    if (row === undefined) return -1;
    const rank = GOOD_MEALS.indexOf(row.category);
    return rank >= 0 ? rank : row.category.startsWith(MEAL_CATEGORY) && quality >= FINE ? GOOD_MEALS.length : -1;
  }

  /** The hall's drinks and good meals in stock (available), each with its place in the order they are used. */
  private stock(entities: Pick<EntityStore, 'with' | 'get'>, registry: Registry): { ale: [number, EntityId, number][]; meals: [number, EntityId, number][] } {
    const items = registry.table<ItemRow>('items');
    const ale: [number, EntityId, number][] = [];
    const meals: [number, EntityId, number][] = [];
    for (const id of entities.with(C.Item)) {
      const it = entities.get(id, C.Item) as Item;
      if ((it.flags & HELD) !== 0 || it.carriedBy !== 0) continue;
      const row = items.byIndex(it.type);
      if (row?.category === DRINK_CATEGORY || row?.category.startsWith(`${DRINK_CATEGORY}/`) === true) ale.push([0, id, it.count]);
      const rank = Midwinter.mealRank(row, it.quality);
      if (rank >= 0) meals.push([rank, id, it.count]);
    }
    const order = (a: [number, EntityId, number], b: [number, EntityId, number]): number => a[0] - b[0] || a[1] - b[1];
    return { ale: ale.sort(order), meals: meals.sort(order) };
  }

  private parts(entities: Pick<EntityStore, 'with' | 'get'>, registry: Registry, readers: ReaderSetLike, dwarves: Pick<DwarvesReader, 'list' | 'adults'>): MidwinterView['parts'] {
    const { ale, meals } = this.stock(entities, registry);
    const sum = (stacks: readonly [number, EntityId, number][]): number => stacks.reduce((n, stack) => n + stack[2], 0);
    const guests = dwarves.list().length;
    return [
      { part: 'ale', have: sum(ale), need: dwarves.adults().length * FEAST_ALE_EACH },
      { part: 'meals', have: sum(meals), need: guests },
      { part: 'seats', have: readers.has('14') ? readers.of<BuildingsReader>('14').diningSeats().length : 0, need: Math.min(FEAST_SEATS_MAX, guests) },
    ];
  }

  private static grade(parts: MidwinterView['parts']): FeastGrade {
    if (parts.every((p) => p.have >= p.need)) return 'great';
    // Some may stand: seats alone never make a feast a poor one.
    return parts.some((p) => p.part !== 'seats' && p.have * 100 < p.need * FEAST_FAIR_PERCENT) ? 'poor' : 'fair';
  }

  // ---------- the offer ----------

  /** This winter's feast while its evening is still to come. */
  private standing(tick: Tick): MidwinterState | null {
    return this.feast !== null && this.feast.year === yearOf(tick) && seasonOf(tick) === WINTER && !['held', 'passed'].includes(this.feast.state) ? this.feast : null;
  }

  private again(year: number): boolean {
    return this.feast?.great === year - 1;
  }

  view(entities: Pick<EntityStore, 'with' | 'get'>, registry: Registry, readers: ReaderSetLike, dwarves: DwarvesReader, tick: Tick): MidwinterView | null {
    const feast = this.standing(tick);
    if (feast === null) return null;
    const parts = this.parts(entities, registry, readers, dwarves);
    return { state: feast.state as MidwinterView['state'], days: Math.max(0, FEAST_DAY - dayOfSeasonOf(tick)), guests: dwarves.list().length, parts, grade: Midwinter.grade(parts), again: this.again(feast.year) };
  }

  /** `21` § Evaluation: word of a great feast goes round in the spring after it. */
  word(season: number, year: number): boolean {
    return season === SPRING && this.feast?.great === year - 1;
  }

  /** `DayPassed`: the offer, on the first calm day from `FEAST_OFFER_DAY` on, to a hall with its hearth lit. */
  day(ctx: TickContext, dwarves: DwarvesReader): void {
    const day = dayOfSeasonOf(ctx.tick);
    const year = yearOf(ctx.tick);
    if (seasonOf(ctx.tick) !== WINTER || day < FEAST_OFFER_DAY || day > FEAST_OFFER_LAST_DAY || this.feast?.year === year) return;
    if (dwarves.adults().length === 0 || !this.hearthLit(ctx) || !this.quiet(ctx)) return;
    this.feast = { ...this.feast, year, state: 'offered' };
    ctx.emit({ type: 'MidwinterOffered', days: FEAST_DAY - day });
  }

  private hearthLit(ctx: TickContext): boolean {
    if (!ctx.readers.has('14')) return false;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    return buildings.get(buildings.hearth())?.state === 'built';
  }

  /** No alarm, and no battle on the map: a raid, a siege or an ambush that has sprung. */
  private quiet(ctx: TickContext): boolean {
    if (!calm(ctx)) return false;
    if (!ctx.readers.has('18')) return true;
    const threats = ctx.readers.of<ThreatsReader>('18');
    return !threats.activeParties().some((id) => {
      const party = threats.party(id);
      return party?.purpose === 'raid' || party?.purpose === 'siege' || (party?.purpose === 'ambush' && party.ambushSprung === true);
    });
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
    const day = dayOfSeasonOf(ctx.tick);
    if (feast === null || day < FEAST_DAY || hour !== (ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours()[1] : EVENING_HOUR)) return;
    if (feast.state !== 'called') { this.feast = { ...feast, state: 'passed' }; return; }
    if (this.quiet(ctx) && this.hold(ctx, feast, dwarves)) return;
    const over = day >= FEAST_LAST_DAY;
    if (over) this.feast = { ...feast, state: 'passed' };
    if (over || day === FEAST_DAY) ctx.emit({ type: 'MidwinterPutOff', over });
  }

  /** The feast itself; false when nobody can come. */
  private hold(ctx: TickContext, feast: MidwinterState, dwarves: DwarvesReader): boolean {
    const entities = ctx.world.entities;
    const parts = this.parts(entities, ctx.registry, ctx.readers, dwarves);
    const grade = Midwinter.grade(parts);
    // Those already called to a wake this evening are at the same tables.
    const guests = dwarves.list().filter((id) => this.activities.plans.get(id)?.wake !== undefined || this.mourning.call(ctx, id, dwarves, (brain) => this.activities.startFeastErrand(ctx, id, brain)));
    if (guests.length === 0) return false;
    // The hall eats and drinks its shares, those of the watch and the sick too.
    const { ale, meals } = this.stock(entities, ctx.registry);
    const need = (part: FeastPart): number => parts.find((p) => p.part === part)?.need ?? 0;
    const drunk = this.use(ctx, ale, need('ale'));
    const eaten = this.use(ctx, meals, need('meals'));
    guests.forEach((id, k) => {
      const n = entities.get(id, C.Needs);
      if (n === undefined) return;
      const after: Needs = { ...n, ...(k < eaten ? { hunger: 0 } : {}), ...(drunk > 0 ? { thirst: 0 } : {}), joy: Math.max(0, n.joy - MIST_JOY) };
      entities.add(id, C.Needs, after);
      if (drunk * 100 >= need('ale') * FEAST_FAIR_PERCENT && !dwarves.isChild(id)) this.activities.tipsyUntil.set(id, ctx.tick + FEAST_TIPSY_TICKS);
    });
    const again = grade === 'great' && this.again(feast.year);
    this.feast = { ...feast, state: 'held', ...(grade === 'great' && !again ? { great: feast.year } : {}) };
    const since = ctx.tick - FEAST_MOURN_DAYS * TICKS_PER_DAY;
    const names = ctx.readers.has('14') ? ctx.readers.of<BuildingsReader>('14').remembered().filter((dead) => dead.tick >= since).map((dead) => dead.name) : [];
    // What the hall was shortest of, for its line.
    const short = parts.filter((p) => p.have < p.need).sort((a, b) => a.have * b.need - b.have * a.need)[0]?.part ?? '';
    ctx.emit({ type: 'MidwinterFeast', grade, again, came: guests.length, ale: drunk, meals: eaten, short, names });
    return true;
  }

  private use(ctx: TickContext, stacks: readonly [number, EntityId, number][], need: number): number {
    let left = need;
    for (const [, id, count] of stacks) {
      if (left <= 0) break;
      const n = Math.min(left, count);
      ctx.world.services.items?.consume(id, n);
      left -= n;
    }
    return need - left;
  }

  // ---------- the save ----------

  serialize(): { midwinter?: MidwinterState } {
    return this.feast === null ? {} : { midwinter: { ...this.feast } };
  }

  restore(state: MidwinterState | undefined): void {
    this.feast = state === undefined ? null : { ...state };
  }
}
