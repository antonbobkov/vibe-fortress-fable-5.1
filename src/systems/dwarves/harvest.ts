/**
 * `02-systems/10-dwarves.md` § The harvest evening: offered late in summer, called or let go by the player, and
 * kept at sunset late in autumn, out of doors round a fire. It asks for a few things that come in with the season:
 * of those this hall can really get, the ones it has least of. It counts what is brought in from the offer on, not
 * what is in store. With all of them the best of the harvest is put by for seed. Nothing is drawn; a hall that says no is as it was.
 * The evening itself (who comes, the watch, the alarm that ends it) is the midwinter feast's (`midwinter.ts`).
 */
import { dayOfSeasonOf, seasonOf, yearOf } from '@core/calendar';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import { C, ItemFlag, type Item } from '@core/components';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind } from '@core/map3d';
import type { InitContext, ReaderSetLike, TickContext } from '@core/system';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import type { HallMoment } from '@systems/legend';
import type { PlantsReader } from '@systems/plants';
import { SOWING_MARGIN_DAYS } from '@systems/plants/constants';
import { seasonGrowthOf } from '@systems/plants/growth';
import type { WeatherReader } from '@systems/weather';
import { brewByMaterial } from '@systems/workshops/operate';
import {
  FEAST_DAY,
  HARVEST_BASKET_MAX, HARVEST_BASKET_MIN, HARVEST_COLD_C, HARVEST_DAY, HARVEST_DRINKS_EACH, HARVEST_FAR, HARVEST_HOURS, HARVEST_KINDS, HARVEST_KINDS_LARGE, HARVEST_LARGE_HALL, HARVEST_LAST_DAY,
  HARVEST_LINE_HOURS, HARVEST_LOGS, HARVEST_MORNING_HOUR, HARVEST_NEAR, HARVEST_OFFER_DAY, HARVEST_OFFER_LAST_DAY, HARVEST_OTHERS, HARVEST_PART, HARVEST_RING_MAX, HARVEST_RING_MIN, HARVEST_SEARCH_TILES, HARVEST_SHARE, HARVEST_WILD_SPARE,
} from './constants';
import { deadSince, type FeastEvening, type Midwinter } from './midwinter';
import { quiet, type Mourning } from './mourning';
import type { DwarvesReader } from './reader';
import { HELD } from './whims';

const SUMMER = 1;
const AUTUMN = 2;
const WINTER = 3;
const EVENING_HOUR = 18;
const RAW = 'plant_food';
const WET: readonly string[] = ['rain', 'storm'];
const LOG = 'log';
/** What a brew, a roast, a catch, the yard and a wood heap are counted by. */
const PARTS: Readonly<Record<string, readonly string[]>> = {
  brew: ['drink'], roast: ['raw_meat'], fish: ['raw_fish'], yard: ['egg', 'cheese', 'honey', 'honeycomb', 'milk'], wood: [LOG],
};
/** Every item that is counted as it comes in. */
const COUNTED: ReadonlySet<string> = new Set([RAW, ...Object.values(PARTS).flat()]);
/** The wants that take turns from year to year, after the crops; the wood heap only where there is little else. */
const TURNS: readonly HarvestWantId[] = ['brew', 'roast', 'yard', 'fish'];

/** `crop`: a basket of one kind that grows; `brew`: drink the cellar had none of; `roast`: fresh meat; `fish`; `yard`: eggs, cheese, milk or honey; `wood`: logs. */
export type HarvestWantId = 'crop' | 'brew' | 'roast' | 'fish' | 'yard' | 'wood';

export interface HarvestWant {
  readonly id: HarvestWantId;
  /** `crop`: its material. */
  readonly kind?: string;
  /** `crop`: off the bushes, not out of a field. */
  readonly wild?: true;
  /** Units. */
  readonly need: number;
  /** It was met. */
  met?: true;
}

/** Why the hall sits at its hearth and not out of doors: `door`, no level ground before the way out; `shut`, no way out at all. */
export type HarvestIndoors = 'rain' | 'cold' | 'wood' | 'door' | 'shut';

/** Where the hall will sit: the fire's tile and the ring round it, none by the hearth, and why there; `blocker`: the building that shuts the way out (`shut`), 0 when no one of them does. */
interface HarvestPlace { readonly ring: readonly TileIndex[]; readonly indoors: HarvestIndoors | ''; readonly blocker?: EntityId }

/** What is still to be told of an evening: a tale and a scene that night, and the morning. */
interface HarvestTelling { readonly at: Tick; readonly line: 'tale' | 'scene' | 'morning' }

/** `DwarvesState.harvest`: this year's harvest evening, or the last. */
export interface HarvestState {
  readonly year: number;
  state: 'offered' | 'called' | 'declined' | 'held' | 'passed';
  readonly wants: HarvestWant[];
  /** What has come in since the offer: `item:material`, and how much. */
  brought: [string, number][];
  /** Who brought the crops in: the dwarf and the units. */
  hands: [EntityId, number][];
  /** The drinks (materials) in the cellar at the offer, which are no new ones. */
  readonly cellar: readonly string[];
  /** The kinds on the last table; absent before the first. */
  table?: readonly string[];
  /** The tile of the fire, while it burns. */
  fire?: TileIndex;
  /** Lines still to come. */
  telling?: HarvestTelling[];
  /** The scenes of the years before, the latest last, and the tales told. */
  scenes?: string[];
  tales?: string[];
  /** The line about the place of the fire, the day before, is out. */
  placed?: true;
  /** Whether everything asked was there, for the morning. */
  full?: true;
  /** § The seed put by: the kinds, and the tick to which each plant gives one more. */
  seed?: { readonly until: Tick; readonly kinds: readonly string[] };
}

export interface HarvestWantView {
  readonly id: HarvestWantId;
  readonly kind?: string;
  readonly wild?: true;
  readonly need: number;
  /** Units, or what is over the need. */
  readonly have: number;
  readonly met: boolean;
  /** `crop` out of a field, not met yet: the last day it can be sown to be ripe in time (its first tick; -1 when that is past), and the units that stand in the fields and will be. */
  readonly sow?: { readonly by: Tick; readonly stands: number };
}

/** `dwarves.harvest()`: the harvest evening as the units panel's page shows it. */
export interface HarvestView {
  readonly state: 'offered' | 'called' | 'declined';
  /** Days to its evening; 0 on the day. */
  readonly days: number;
  readonly wants: readonly HarvestWantView[];
  /** The drinks that are no new ones (materials). */
  readonly cellar: readonly string[];
  /** What the evening uses up besides. */
  readonly drinks: number;
  readonly logs: number;
  readonly full: boolean;
  /** From the day before on: where the fire will burn, as things stand and in dry weather, or why there will be none; `tile` -1 by the hearth. */
  readonly place?: { readonly tile: TileIndex; readonly indoors: HarvestIndoors | ''; readonly blocker?: EntityId };
}

/** A kind of crop within reach: how much of it the hall has, in store and in its fields; how much more there is to be had in the fields, with its seed for the plots that will be free, and on the bushes. */
interface Reach { readonly kind: string; has: number; field: number; bush: number }

interface PlantLike {
  readonly id: string; readonly kind: string; readonly stageDays?: number; readonly seasons?: readonly number[];
  readonly minC?: number; readonly maxC?: number; readonly yield?: readonly [number, number]; readonly yieldItem?: string; readonly yieldMaterial?: string;
}

/** What one plant gives, about. */
const givesOf = (row: PlantLike): number => ((row.yield?.[0] ?? 1) + (row.yield?.[1] ?? 1)) / 2;
const kindOf = (row: PlantLike): string => row.yieldMaterial ?? row.id;
const wantKey = (want: HarvestWant): string => (want.kind === undefined ? want.id : `${want.id}:${want.kind}`);
/** A basket for a hall of so many. */
const basketOf = (hall: number): number => Math.min(HARVEST_BASKET_MAX, Math.max(HARVEST_BASKET_MIN, Math.ceil(hall / HARVEST_SHARE)));

/** The growth a crop has from `from` days on to the eve of an evening `days` off, in hundredths of a day; a surface crop has it in the seasons it grows in, where the nights are not too cold for it and the days not too hot on the whole. */
function growthTill(readers: ReaderSetLike, days: number): (row: PlantLike, from: number) => number {
  const growth = seasonGrowthOf(readers);
  const weather = readers.has('06') ? readers.of<WeatherReader>('06') : undefined;
  const summer = Math.max(0, days - HARVEST_DAY);
  return (row, from) => {
    const left = Math.max(0, days - from - 1);
    if (row.kind === 'cave_crop') return left * 100;
    const grows = (season: number): number => {
      if (row.seasons?.includes(season) === false) return 0;
      if (weather === undefined) return growth(season);
      const [low, high] = weather.seasonDayTempsC(season);
      // The mean of the day is over a crop's maximum where the heat stops it (07 § Growth and stages).
      return low >= (row.minC ?? -99) && (low + high) / 2 <= (row.maxC ?? 999) ? growth(season) : 0;
    };
    const warm = Math.max(0, summer - from);
    return warm * grows(SUMMER) + Math.min(HARVEST_DAY - 1, left) * grows(AUTUMN);
  };
}

export class HarvestEvening {
  private now: HarvestState | null = null;

  constructor(private readonly midwinter: Midwinter, private readonly mourning: Mourning) {
    midwinter.harvestTold = (ctx, evening, alarm, dwarves) => this.told(ctx, evening, alarm, dwarves);
    midwinter.harvestOver = (ctx) => this.fireOut(ctx);
  }

  /** The days since the offer's season began: 1 to 28 in summer, on through autumn; 0 in any other season. */
  private static day(tick: Tick): number {
    const season = seasonOf(tick);
    return season === SUMMER || season === AUTUMN ? dayOfSeasonOf(tick) + (season - SUMMER) * DAYS_PER_SEASON : 0;
  }

  private standing(tick: Tick): HarvestState | null {
    return this.now !== null && this.now.year === yearOf(tick) && !['held', 'passed'].includes(this.now.state) ? this.now : null;
  }

  /** The tile of the harvest fire while it burns, or -1. */
  fire(): TileIndex {
    return this.now?.fire ?? -1;
  }

  /** § The seed put by: whether the seed of this kind is of the best. */
  goodSeed(kind: string, tick: Tick): boolean {
    const seed = this.now?.seed;
    return seed !== undefined && tick < seed.until && seed.kinds.includes(kind);
  }

  // ---------- the offer ----------

  /** `DayPassed`: offered on the first calm day from `HARVEST_OFFER_DAY` of summer to `HARVEST_OFFER_LAST_DAY` of autumn, to a hall with its hearth lit that can bring two things in. */
  offer(ctx: TickContext, dwarves: DwarvesReader): void {
    const day = HarvestEvening.day(ctx.tick);
    const year = yearOf(ctx.tick);
    if (day < HARVEST_OFFER_DAY || day > DAYS_PER_SEASON + HARVEST_OFFER_LAST_DAY || this.now?.year === year) return;
    if (dwarves.adults().length === 0 || !this.hearthLit(ctx) || !quiet(ctx)) return;
    const left = DAYS_PER_SEASON + HARVEST_DAY - day;
    const { reach, trees } = this.within(ctx, left);
    const cellar = this.cellar(ctx);
    const wants = this.wants(ctx, dwarves, reach, cellar, trees, year);
    // A hall that can bring in one thing or none keeps its peace.
    const last = this.now;
    this.now = {
      year, state: wants.length < 2 ? 'passed' : 'offered', wants, cellar, brought: [], hands: [],
      ...(last?.table === undefined ? {} : { table: last.table }), ...(last?.scenes === undefined ? {} : { scenes: last.scenes }),
      ...(last?.tales === undefined ? {} : { tales: last.tales }), ...(last?.seed === undefined ? {} : { seed: last.seed }),
    };
    if (wants.length >= 2) ctx.emit({ type: 'HarvestOffered', days: left });
  }

  private hearthLit(ctx: TickContext): boolean {
    if (!ctx.readers.has('14')) return false;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    return buildings.get(buildings.hearth())?.state === 'built';
  }

  /** The kinds a hall may still bring in within `days`: what stands in its fields and will be ripe, what it has seed and ground for that ripens in time, and the bushes of the open ground; and whether a tree stands there. */
  private within(ctx: TickContext, days: number): { reach: Reach[]; trees: boolean } {
    const out = new Map<string, Reach>();
    let trees = false;
    if (!ctx.readers.has('07')) return { reach: [], trees };
    const plants = ctx.readers.of<PlantsReader>('07');
    const has = growthTill(ctx.readers, days);
    const at = (kind: string): Reach => {
      let reach = out.get(kind);
      if (reach === undefined) out.set(kind, reach = { kind, has: 0, field: 0, bush: 0 });
      return reach;
    };
    // The days until each tile of a plot is free, by the plot's ground; a crop that will not ripen keeps its tile.
    const free: Record<'cave' | 'surface', number[]> = { cave: [], surface: [] };
    const zones = ctx.readers.of<BuildingsReader>('14');
    for (const plot of plants.plots()) for (const tile of zones.zone(plot)?.tiles ?? []) {
      const ground = plants.plotKind(plot) === 'cave' ? 'cave' : 'surface';
      const crop = plants.cropInfo(plants.cropAt(tile));
      if (crop === undefined) { if (plants.unplantableReason(tile) === null) free[ground].push(0); continue; }
      const row = plants.def(crop.species) as PlantLike | undefined;
      const wants = (row?.stageDays ?? 0) * (400 - crop.stage * 100 - crop.percent);
      if (row === undefined || wants > has(row, 0)) continue;
      free[ground].push(Math.ceil(wants / 100));
      if (row.yieldItem === RAW) { at(kindOf(row)).has += givesOf(row); at(kindOf(row)).field += givesOf(row); }
    }
    const items = ctx.registry.table('items');
    const [seed, raw] = [items.has('seed') ? items.index('seed') : -1, items.has(RAW) ? items.index(RAW) : -1];
    const materials = ctx.registry.table('materials');
    const [seeds, stored] = [new Map<number, number>(), new Map<number, number>()];
    for (const id of ctx.world.entities.with(C.Item)) {
      const it = ctx.world.entities.get(id, C.Item) as Item;
      if ((it.type !== seed && it.type !== raw) || (it.flags & HELD) !== 0) continue;
      const by = it.type === seed ? seeds : stored;
      by.set(it.material, (by.get(it.material) ?? 0) + it.count);
    }
    for (const [material, n] of seeds) {
      const row = plants.def(materials.byIndex(material)?.id ?? '') as PlantLike | undefined;
      if (row === undefined || row.yieldItem !== RAW) continue;
      const tiles = free[row.kind === 'cave_crop' ? 'cave' : 'surface'].filter((from) => (row.stageDays ?? 0) * 400 <= has(row, from + SOWING_MARGIN_DAYS)).length;
      at(kindOf(row)).field += Math.min(n, tiles) * givesOf(row);
    }
    const { map } = ctx.world;
    for (let y = 0; y < map.h; y += 1) for (let x = 0; x < map.w; x += 1) {
      const z = map.columnSurfaceZ(x, y);
      if (z < 0) continue;
      const tile = map.index(x, y, z);
      const kind = map.kindAt(tile);
      if (kind === TileKind.Tree) trees = true;
      if (kind !== TileKind.Shrub || !plants.shrubReady(tile)) continue;
      const row = plants.def(plants.speciesAt(tile)) as PlantLike | undefined;
      if (row !== undefined && row.yieldItem === RAW) at(kindOf(row)).bush += givesOf(row);
    }
    for (const [material, n] of stored) { const reach = out.get(materials.byIndex(material)?.id ?? ''); if (reach !== undefined) reach.has += n; }
    return { reach: Array.from(out.values()).filter((reach) => reach.field + reach.bush > 0).sort((a, b) => (a.kind < b.kind ? -1 : 1)), trees };
  }

  /** The drinks in store, by material. */
  private cellar(ctx: TickContext): string[] {
    return Array.from(new Set((this.stock(ctx).get('drink') ?? []).map((d) => d.material).filter((m) => m !== ''))).sort();
  }

  /** What this hall is asked for: baskets of what it has least of, and two of the rest, which take turns from year to year; more baskets where there is less of the rest. */
  private wants(ctx: TickContext, dwarves: DwarvesReader, reach: readonly Reach[], cellar: readonly string[], trees: boolean, year: number): HarvestWant[] {
    const hall = dwarves.list().length;
    const basket = basketOf(hall);
    const part = Math.max(HARVEST_BASKET_MIN / 2, Math.ceil(basket / HARVEST_PART));
    const drinks = brewByMaterial(ctx.registry);
    const can: Readonly<Record<string, () => boolean>> = {
      // Something in reach or in store makes a drink the cellar has not.
      brew: () => this.stands(ctx, 'still') && [...reach.filter((r) => r.field + r.bush >= basket).map((r) => r.kind), ...(this.stock(ctx).get(RAW) ?? []).map((r) => r.material)].some((kind) => drinks.has(kind) && !cellar.includes(drinks.get(kind) as string)),
      roast: () => this.stands(ctx, 'butcher') && (this.herd(ctx, hall) || this.hunts(ctx, dwarves)),
      yard: () => this.stands(ctx, 'nest_box') || this.stands(ctx, 'beehive'),
      fish: () => ctx.readers.of<BuildingsReader>('14').zonesOfType('fishing').length > 0,
    };
    const rest: HarvestWant[] = [];
    for (let k = 0; k < TURNS.length && rest.length < HARVEST_OTHERS; k += 1) {
      const id = TURNS[(year - 1 + k) % TURNS.length] as HarvestWantId;
      if (can[id]?.() === true) rest.push({ id, need: id === 'brew' ? dwarves.adults().length * HARVEST_DRINKS_EACH : part });
    }
    // The field's first, what it is short of; between them one off the bushes; last what last year's table had, and what there is plenty of.
    const last = this.now?.table ?? [];
    const plenty = (r: Reach): number => (last.includes(r.kind) ? 2 : 0) + (r.has >= 2 * basket ? 1 : 0);
    const sorted = reach.slice().sort((a, b) => plenty(a) - plenty(b) || a.has - b.has || (a.kind < b.kind ? -1 : 1));
    const [field, wild] = [sorted.filter((r) => r.field >= basket), sorted.filter((r) => r.field < basket && r.bush >= HARVEST_WILD_SPARE * basket)];
    const pick: Reach[] = [];
    const kinds = (hall > HARVEST_LARGE_HALL ? HARVEST_KINDS_LARGE : HARVEST_KINDS) + HARVEST_OTHERS - rest.length;
    while (pick.length < kinds && field.length + wild.length > 0) {
      const from = pick.length % 2 === 0 && field.length > 0 && (plenty(field[0] as Reach) === 0 || wild.length === 0 || plenty(wild[0] as Reach) > plenty(field[0] as Reach)) ? field : wild.length > 0 ? wild : field;
      pick.push(from.shift() as Reach);
    }
    const out: HarvestWant[] = [...pick.map((r) => ({ id: 'crop' as const, kind: r.kind, need: basket, ...(r.field < basket ? { wild: true as const } : {}) })), ...rest];
    if (out.length < 2 && trees) out.push({ id: 'wood', need: HARVEST_LOGS + part });
    return out;
  }

  private stands(ctx: TickContext, type: string): boolean {
    const buildings = ctx.readers.of<BuildingsReader>('14');
    return buildings.byType(type).some((id) => buildings.get(id)?.state === 'built');
  }

  /** A herd that can spare one, or two in a large hall: three of a kind, none of them somebody's pet. */
  private herd(ctx: TickContext, hall: number): boolean {
    const { entities } = ctx.world;
    const by = new Map<number, number>();
    for (const id of entities.with(C.Tame)) {
      const species = entities.get(id, C.Creature);
      if (species?.faction !== 'fortress' || entities.get(id, C.Tame)?.petOf !== 0) continue;
      const row = ctx.registry.table<{ id: string; meatValue: number; diet: string }>('creatures').byIndex(species.species);
      // Nobody is asked for the dogs.
      if ((row?.meatValue ?? 0) > 0 && row?.diet !== 'none') by.set(species.species, (by.get(species.species) ?? 0) + 1);
    }
    return Math.max(0, ...by.values()) >= (hall > HARVEST_LARGE_HALL ? 4 : 3);
  }

  private hunts(ctx: TickContext, dwarves: DwarvesReader): boolean {
    const labors = ctx.registry.table('labors');
    if (!labors.has('hunting')) return false;
    const bit = labors.index('hunting');
    const creatures = ctx.registry.table<{ id: string; meatValue: number }>('creatures');
    const game = ctx.world.entities.with(C.Creature).some((id) => {
      const c = ctx.world.entities.get(id, C.Creature);
      return c?.faction === 'wild' && (creatures.byIndex(c.species)?.meatValue ?? 0) > 0;
    });
    return game && dwarves.adults().some((id) => ((ctx.world.entities.get(id, C.Labors)?.enabled[bit >> 3] ?? 0) & (1 << (bit & 7))) !== 0);
  }

  /** `AnswerHarvest { answer }`: called, or let go or called off; it may be answered anew till its evening. */
  answer(cmd: Command, ctx: TickContext): CommandResult {
    const { answer } = cmd;
    if (answer !== 'yes' && answer !== 'no') return reject('bad_setting');
    const now = this.standing(ctx.tick);
    if (now === null) return reject('no_feast');
    now.state = answer === 'yes' ? 'called' : 'declined';
    return OK;
  }

  // ---------- what comes in ----------

  /** `ItemCreated`: whatever the hall itself brings in or makes, from the offer to the evening. */
  created(event: GameEvent, ctx: TickContext): void {
    const now = this.standing(ctx.tick);
    const type = event['itemType'];
    if (now === null || typeof type !== 'string' || !COUNTED.has(type)) return;
    const it = ctx.world.entities.get(event['id'] as EntityId, C.Item);
    if (it !== undefined && (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) !== 0) return;
    const key = `${type}:${String(event['material'])}`;
    const at = now.brought.find(([k]) => k === key);
    if (at === undefined) now.brought = [...now.brought, [key, Number(event['count'])] as [string, number]].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    else at[1] += Number(event['count']);
    for (const want of now.wants) {
      if (want.met === true || HarvestEvening.have(now, want) < want.need) continue;
      want.met = true;
      if (now.state === 'called') ctx.emit({ type: 'HarvestBrought', want: want.id, kind: want.kind ?? '', n: want.need, missing: HarvestEvening.missing(now) });
    }
  }

  /** The wants still open: `crop:turnip`, `roast`. */
  private static missing(now: HarvestState): string[] {
    return now.wants.filter((w) => w.met !== true).map(wantKey);
  }

  /** `CropHarvested`: whose hands. */
  harvested(event: GameEvent, tick: Tick): void {
    const now = this.standing(tick);
    const id = Number(event['farmerId'] ?? 0);
    if (now === null || id === 0) return;
    const at = now.hands.find(([who]) => who === id);
    if (at === undefined) now.hands = [...now.hands, [id, Number(event['count'] ?? 0)] as [EntityId, number]].sort((a, b) => a[0] - b[0]);
    else at[1] += Number(event['count'] ?? 0);
  }

  /** Units that have come in of what a want asks for. */
  private static have(now: HarvestState, want: HarvestWant): number {
    const parts = PARTS[want.id] ?? [];
    return now.brought.reduce((n, [key, count]) => {
      const [item, material] = key.split(':') as [string, string];
      const counts = want.id === 'crop' ? item === RAW && material === want.kind : parts.includes(item) && (want.id !== 'brew' || !now.cellar.includes(material));
      return counts ? n + count : n;
    }, 0);
  }

  /** How a crop of the fields stands for the evening, `days` off: the last day to sow it, with the margin the plots keep, and what will be ripe. */
  private static sowing(readers: ReaderSetLike, kind: string, tick: Tick, days: number): HarvestWantView['sow'] {
    if (!readers.has('07') || !readers.has('14')) return undefined;
    const plants = readers.of<PlantsReader>('07');
    const row = plants.def(kind) as PlantLike | undefined;
    if (row === undefined) return undefined;
    const has = growthTill(readers, days);
    let last = -1;
    for (let from = 0; from < days && (row.stageDays ?? 0) * 400 <= has(row, from + SOWING_MARGIN_DAYS); from += 1) last = from;
    let stands = 0;
    for (const plot of plants.plots()) for (const tile of readers.of<BuildingsReader>('14').zone(plot)?.tiles ?? []) {
      const crop = plants.cropInfo(plants.cropAt(tile));
      if (crop?.species === kind && (row.stageDays ?? 0) * (400 - crop.stage * 100 - crop.percent) <= has(row, 0)) stands += givesOf(row);
    }
    return { by: last < 0 ? -1 : (Math.floor(tick / TICKS_PER_DAY) + last) * TICKS_PER_DAY, stands: Math.floor(stands) };
  }

  view(ctx: InitContext, dwarves: DwarvesReader, tick: Tick): HarvestView | null {
    const now = this.standing(tick);
    if (now === null) return null;
    const days = Math.max(0, DAYS_PER_SEASON + HARVEST_DAY - HarvestEvening.day(tick));
    const sow = (want: HarvestWant): Pick<HarvestWantView, 'sow'> => {
      const how = want.id === 'crop' && want.wild !== true && want.met !== true && want.kind !== undefined ? HarvestEvening.sowing(ctx.readers, want.kind, tick, days) : undefined;
      return how === undefined ? {} : { sow: how };
    };
    const place = days <= 1 && now.state === 'called' ? this.placeNow(ctx, dwarves) : null;
    const wants = now.wants.map((want) => ({ id: want.id, need: want.need, have: HarvestEvening.have(now, want), ...(want.kind === undefined ? {} : { kind: want.kind }), ...(want.wild === true ? { wild: true as const } : {}), met: want.met === true, ...sow(want) }));
    return {
      state: now.state as HarvestView['state'], days, wants, cellar: now.cellar,
      drinks: dwarves.adults().length * HARVEST_DRINKS_EACH, logs: HarvestEvening.logs(dwarves.list().length), full: wants.every((w) => w.met),
      ...(place === null ? {} : { place: { tile: place.ring[0] ?? -1, indoors: place.indoors, ...(place.blocker === undefined ? {} : { blocker: place.blocker }) } }),
    };
  }

  private static logs(hall: number): number {
    return HARVEST_LOGS + Math.floor(hall / HARVEST_LARGE_HALL);
  }

  // ---------- the evening ----------

  /** `HourPassed`: at sunset from `HARVEST_DAY` of autumn on it is kept, or waits for a quiet evening with no wake; and the lines that are due. */
  hour(ctx: TickContext, hour: number, dwarves: DwarvesReader, wake: boolean): void {
    // A save of a build that asked about midwinter in the middle of the evening: its fire burnt on for ever.
    if (this.midwinter.feasting() === null) this.fireOut(ctx);
    this.tell(ctx, dwarves);
    this.tellPlace(ctx, hour, dwarves);
    const now = this.standing(ctx.tick);
    const day = HarvestEvening.day(ctx.tick) - DAYS_PER_SEASON;
    if (now === null || seasonOf(ctx.tick) !== AUTUMN || day < HARVEST_DAY || hour !== (ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').daylightHours()[1] : EVENING_HOUR)) return;
    if (now.state !== 'called') {
      // Let go it needs no line. An offer nobody answered may have been missed: that is said, once.
      if (now.state === 'offered') ctx.emit({ type: 'HarvestPassed', unanswered: true });
      now.state = 'passed';
      return;
    }
    if (quiet(ctx) && !wake && !this.midwinter.threatened(ctx) && this.sitDown(ctx, now, dwarves)) return;
    if (day < HARVEST_LAST_DAY) return;
    now.state = 'passed';
    ctx.emit({ type: 'HarvestPassed' });
  }

  /** Where they would sit as things stand, whatever the sky; asked once a tick. Derived. */
  private asked: { tick: Tick; place: HarvestPlace } | null = null;

  private placeNow(ctx: InitContext, dwarves: DwarvesReader): HarvestPlace {
    const { tick } = ctx.world.calendar;
    if (this.asked?.tick !== tick) this.asked = { tick, place: this.ground(ctx, dwarves.list().length, this.stock(ctx)) };
    return this.asked.place;
  }

  /** The morning before: where the fire will burn, or what keeps the hall by its hearth, while there is a day to see to it. */
  private tellPlace(ctx: TickContext, hour: number, dwarves: DwarvesReader): void {
    const now = this.standing(ctx.tick);
    if (now === null || now.state !== 'called' || now.placed === true || hour < HARVEST_MORNING_HOUR || HarvestEvening.day(ctx.tick) !== DAYS_PER_SEASON + HARVEST_DAY - 1) return;
    now.placed = true;
    const { ring, indoors, blocker } = this.placeNow(ctx, dwarves);
    ctx.emit({ type: 'HarvestPlace', indoors, tile: ring[0] ?? (blocker === undefined ? -1 : ctx.readers.of<BuildingsReader>('14').get(blocker)?.origin ?? -1), ...(blocker === undefined ? {} : { blocker }) });
  }

  private sitDown(ctx: TickContext, now: HarvestState, dwarves: DwarvesReader): boolean {
    const hall = dwarves.list().length;
    const stock = this.stock(ctx);
    const { ring, indoors, blocker } = this.place(ctx, hall, stock);
    if (!this.midwinter.gather(ctx, dwarves, { ring, hours: HARVEST_HOURS })) return false;
    // What was asked and came in goes on the table, as far as it is still there; the new drink before the old.
    const table: string[] = [];
    let food = 0;
    for (const want of now.wants) {
      if (want.met !== true) continue;
      if (want.id === 'crop') { table.push(want.kind ?? ''); food += this.use(ctx, stock, RAW, want.need, want.kind); }
      else if (want.id === 'roast' || want.id === 'fish' || want.id === 'yard') {
        let left = want.need;
        for (const part of PARTS[want.id] ?? []) { const n = this.use(ctx, stock, part, left); left -= n; food += n; }
      }
    }
    stock.get('drink')?.sort((a, b) => Number(now.cellar.includes(a.material)) - Number(now.cellar.includes(b.material)) || a.id - b.id);
    // One for everybody is left for the morning.
    const cellar = (stock.get('drink') ?? []).reduce((n, d) => n + d.count, 0);
    const drinks = this.use(ctx, stock, 'drink', Math.max(0, Math.min(dwarves.adults().length * HARVEST_DRINKS_EACH, cellar - dwarves.list().length)));
    const fire = ring[0] ?? -1;
    if (fire >= 0) {
      this.use(ctx, stock, LOG, HarvestEvening.logs(hall));
      now.fire = fire;
      ctx.emit({ type: 'HarvestFire', tile: fire, lit: true });
    }
    now.state = 'held';
    const full = now.wants.every((w) => w.met === true);
    if (full) now.full = true;
    now.table = table.slice().sort();
    this.midwinter.setTable(food, drinks, indoors, blocker);
    ctx.emit({ type: 'HarvestCalled', hall, where: fire >= 0 ? 'fire' : 'hearth', ...(fire >= 0 ? { tile: fire } : {}) });
    return true;
  }

  /** What the hall has, by item, in the order it is used: the oldest first. */
  private stock(ctx: InitContext): Map<string, { id: EntityId; material: string; count: number }[]> {
    const out = new Map<string, { id: EntityId; material: string; count: number }[]>();
    const items = ctx.registry.table('items');
    const materials = ctx.registry.table('materials');
    const { entities } = ctx.world;
    for (const id of entities.with(C.Item)) {
      const it = entities.get(id, C.Item) as Item;
      if ((it.flags & HELD) !== 0 || it.carriedBy !== 0) continue;
      const type = items.idOf(it.type);
      if (!COUNTED.has(type)) continue;
      const list = out.get(type) ?? [];
      // A log out of a building whose material nobody wrote down has none: it burns as well as another.
      list.push({ id, material: materials.byIndex(it.material)?.id ?? '', count: it.count });
      out.set(type, list);
    }
    for (const list of Array.from(out.values())) list.sort((a, b) => a.id - b.id);
    return out;
  }

  private use(ctx: TickContext, stock: ReturnType<HarvestEvening['stock']>, type: string, need: number, material?: string): number {
    let left = need;
    for (const stack of stock.get(type) ?? []) {
      if (left <= 0) break;
      if (material !== undefined && stack.material !== material) continue;
      const n = Math.min(left, stack.count);
      if (n > 0) ctx.world.services.items?.consume(stack.id, n);
      stack.count -= n;
      left -= n;
    }
    return need - left;
  }

  /** Where they sit this evening: under a wet or a snowy sky by the hearth, else as {@link ground} has it. */
  private place(ctx: TickContext, hall: number, stock: ReturnType<HarvestEvening['stock']>): HarvestPlace {
    const sky = ctx.readers.has('06') ? ctx.readers.of<WeatherReader>('06').state() : 'clear';
    if (sky === 'snow') return { ring: [], indoors: 'cold' };
    if (WET.includes(sky)) return { ring: [], indoors: 'rain' };
    const place = this.ground(ctx, hall, stock);
    if (place.ring.length === 0) return place;
    const { ring } = place;
    if (ctx.readers.has('05') && ctx.readers.of<{ temperatureAt(i: TileIndex): number }>('05').temperatureAt(ring[0] as TileIndex) < HARVEST_COLD_C) return { ring: [], indoors: 'cold' };
    return place;
  }

  /** The fire's tile and the ring round it, before the way out; none by the hearth, and why: the way first, then the ground, then the wood. */
  private ground(ctx: InitContext, hall: number, stock: ReturnType<HarvestEvening['stock']>): HarvestPlace {
    const { ring, out } = this.outside(ctx, hall);
    if (!out) return { ring: [], indoors: 'shut', blocker: this.inTheWay(ctx) };
    if (ring.length === 0) return { ring: [], indoors: 'door' };
    if ((stock.get(LOG) ?? []).length === 0) return { ring: [], indoors: 'wood' };
    return { ring, indoors: '' };
  }

  /** The building that shuts the hearth off from the sky: the nearest to the hearth, by a walker's steps, that has a way out behind it, a door before anything else; 0 when no one of them does. */
  private inTheWay(ctx: InitContext): EntityId {
    const { map } = ctx.world;
    const { pathing } = ctx.readers;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const hearth = buildings.get(buildings.hearth())?.origin ?? -1;
    if (hearth < 0) return 0;
    const steps = pathing.searchEdges('walker');
    const inside = new Set<TileIndex>(map.neighbors26(hearth).filter((t) => map.zOf(t) === map.zOf(hearth) && pathing.passable(t, 'walker')));
    const stands: EntityId[] = [];
    /** Goes over all that is joined to `from`; whether it came out under the sky. */
    const walk = (from: readonly TileIndex[], seen: Set<TileIndex>, each: (t: TileIndex) => void): boolean => {
      const queue = from.slice();
      for (let k = 0; k < queue.length && k < HARVEST_SEARCH_TILES; k += 1) {
        const cur = queue[k] as TileIndex;
        if (map.hasFlag(cur, TileFlag.Outdoor)) return true;
        each(cur);
        steps(cur, (to) => { if (!seen.has(to)) { seen.add(to); queue.push(to); } });
      }
      return false;
    };
    walk(Array.from(inside), inside, (t) => {
      for (const next of map.neighbors(t)) {
        const id = inside.has(next) || pathing.passable(next, 'walker') ? 0 : buildings.at(next);
        if (id !== 0 && id !== buildings.hearth() && !stands.includes(id)) stands.push(id);
      }
    });
    const seen = new Set(inside);
    // A locked door is what shuts a hall; a lantern or a window by the hearth may have the open behind it as well, and is no way out.
    const doors = new Set(buildings.byTag('door'));
    return [...stands.filter((id) => doors.has(id)), ...stands.filter((id) => !doors.has(id))].find((id) => {
      const beyond = (buildings.get(id)?.footprint ?? []).flatMap((t) => (map.hasFlag(t, TileFlag.Outdoor) ? [t] : map.neighbors(t).filter((n) => !seen.has(n) && pathing.passable(n, 'walker'))));
      for (const t of beyond) seen.add(t);
      return beyond.length > 0 && walk(beyond, seen, () => undefined);
    }) ?? 0;
  }

  /** From the hearth outward, a walker's steps, to the open ground before the way out: the nearest tile there with room round it for the hall; and whether there is a way out at all. */
  private outside(ctx: InitContext, hall: number): { readonly ring: TileIndex[]; readonly out: boolean } {
    const { map } = ctx.world;
    const { pathing } = ctx.readers;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const hearth = buildings.get(buildings.hearth())?.origin ?? -1;
    if (hearth < 0) return { ring: [], out: false };
    const from = map.neighbors26(hearth).filter((t) => map.zOf(t) === map.zOf(hearth) && pathing.passable(t, 'walker'));
    const steps = pathing.searchEdges('walker');
    const seen = new Map<TileIndex, number>(from.map((t) => [t, -1]));
    const queue = from.slice();
    const free = (t: TileIndex): boolean => map.kindAt(t) === TileKind.Floor && map.hasFlag(t, TileFlag.Outdoor) && buildings.at(t) === 0 && buildings.zoneAt(t) === 0 && seen.has(t);
    const offsets: [number, number, number][] = [];
    for (let dy = -HARVEST_RING_MAX; dy <= HARVEST_RING_MAX; dy += 1) for (let dx = -HARVEST_RING_MAX; dx <= HARVEST_RING_MAX; dx += 1) {
      const d = dx * dx + dy * dy;
      if (d >= HARVEST_RING_MIN * HARVEST_RING_MIN && d <= HARVEST_RING_MAX * HARVEST_RING_MAX) offsets.push([dx, dy, d]);
    }
    offsets.sort((a, b) => a[2] - b[2] || a[1] - b[1] || a[0] - b[0]);
    const open: TileIndex[] = [];
    let out = -1;
    for (let k = 0; k < queue.length && k < HARVEST_SEARCH_TILES; k += 1) {
      const cur = queue[k] as TileIndex;
      const far = seen.get(cur) as number;
      if (far > HARVEST_FAR) break;
      if (far >= 0 || map.hasFlag(cur, TileFlag.Outdoor)) {
        if (out < 0) out = k;
        if (far >= HARVEST_NEAR) open.push(cur);
      }
      // Steps are counted from the first tile under the sky.
      steps(cur, (to) => {
        if (seen.has(to)) return;
        seen.set(to, far >= 0 ? far + 1 : map.hasFlag(to, TileFlag.Outdoor) ? 0 : -1);
        queue.push(to);
      });
    }
    let best: TileIndex[] = [];
    for (const centre of open) {
      if (!free(centre)) continue;
      const seats = offsets.map(([dx, dy]) => map.offset(centre, dx, dy, 0)).filter((t) => t >= 0 && free(t));
      if (Math.min(seats.length, hall) > Math.min(best.length - 1, hall)) best = [centre, ...seats];
      if (seats.length >= hall) break;
    }
    // Half of them at least find a place in the light.
    return { ring: (best.length - 1) * 2 >= hall ? best : [], out: out >= 0 };
  }

  /** The hall sits there: the line, and what is still to be told. */
  private told(ctx: TickContext, evening: FeastEvening, alarm: boolean, dwarves: DwarvesReader): void {
    const now = this.now;
    if (now === null) return;
    const best = now.hands.filter(([id, n]) => n > 0 && evening.came.includes(id)).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0] ?? 0;
    const watch = this.midwinter.watching(ctx, dwarves).filter((id) => !evening.came.includes(id));
    // Those of last winter were drunk to at midwinter.
    const midwinter = (((now.year - 2) * 4 + WINTER) * DAYS_PER_SEASON + FEAST_DAY - 1) * TICKS_PER_DAY;
    ctx.emit({
      type: 'HarvestEvening', grade: now.full === true ? 'full' : now.wants.some((w) => w.met === true) ? 'some' : 'bare', indoors: evening.indoors ?? '', ...(evening.blocker === undefined ? {} : { blocker: evening.blocker }), came: evening.came.length, hall: dwarves.list().length, names: deadSince(ctx, midwinter).map((dead) => dead.name),
      kinds: now.table ?? [], extras: now.wants.filter((w) => w.met === true && ['roast', 'fish', 'yard', 'brew'].includes(w.id)).map((w) => w.id), ale: evening.ale, best,
      ...(now.fire === undefined ? {} : { tile: now.fire }), ...(watch.length === 0 ? {} : { watch }), ...(alarm ? { alarm } : {}),
    });
    const morning = (Math.floor(ctx.tick / TICKS_PER_DAY) + 1) * TICKS_PER_DAY + HARVEST_MORNING_HOUR * TICKS_PER_HOUR;
    now.telling = [
      ...(alarm ? [] : [{ at: ctx.tick + HARVEST_LINE_HOURS * TICKS_PER_HOUR, line: 'tale' as const }, { at: ctx.tick + 2 * HARVEST_LINE_HOURS * TICKS_PER_HOUR, line: 'scene' as const }]),
      { at: morning, line: 'morning' },
    ];
  }

  /** Each hour: the lines whose time has come. A tale or a scene is told only while they sit there. */
  private tell(ctx: TickContext, dwarves: DwarvesReader): void {
    const now = this.now;
    if (now?.telling === undefined) return;
    const due = now.telling.filter((t) => t.at <= ctx.tick);
    if (due.length === 0) return;
    now.telling = now.telling.filter((t) => t.at > ctx.tick);
    if (now.telling.length === 0) delete now.telling;
    const came = this.midwinter.feasting()?.guests ?? [];
    for (const { line } of due) {
      if (line === 'morning') this.morning(ctx, now);
      else if (came.length < 2) continue;
      else if (line === 'tale') this.tale(ctx, now, came, dwarves);
      else this.scene(ctx, now, came, dwarves);
    }
  }

  /** The best of what was on the table is put by for seed, if nothing was wanting. */
  private morning(ctx: TickContext, now: HarvestState): void {
    const kinds = now.full === true ? now.table ?? [] : [];
    if (kinds.length > 0) now.seed = { until: ((now.year * 4 + AUTUMN) * DAYS_PER_SEASON + HARVEST_DAY) * TICKS_PER_DAY, kinds };
    delete now.full;
    ctx.emit({ type: 'HarvestLine', line: 'morning', kinds, missing: HarvestEvening.missing(now) });
  }

  /** Something that happened in this hall, told by one who was not the one it happened to; what was told before is told again only when there is nothing else, and has grown. */
  private tale(ctx: TickContext, now: HarvestState, came: readonly EntityId[], dwarves: DwarvesReader): void {
    const moments = ctx.readers.has('24') ? ctx.readers.of<{ moments?(): readonly HallMoment[] }>('24').moments?.() ?? [] : [];
    const keyOf = (m: HallMoment): string => `${m.k}:${m.who ?? ''}:${m.what ?? ''}`;
    const fit = moments.filter((m) => TALES.includes(m.k) && (m.who !== undefined || !NAMED.includes(m.k)));
    const before = now.tales ?? [];
    // The best first, the latest of equals.
    const rank = (m: HallMoment): number => TALES.indexOf(m.k);
    const fresh = fit.filter((m) => !before.includes(keyOf(m))).sort((a, b) => rank(a) - rank(b) || b.t - a.t)[0];
    const m = fresh ?? fit.sort((a, b) => before.indexOf(keyOf(a)) - before.indexOf(keyOf(b)))[0];
    const adults = came.filter((id) => !dwarves.isChild(id));
    const tellers = adults.filter((id) => ctx.world.entities.get(id, C.Creature)?.name !== m?.who);
    const by = tellers[now.year % Math.max(1, tellers.length)];
    if (m === undefined || by === undefined) return;
    now.tales = [...before.filter((k) => k !== keyOf(m)), keyOf(m)].slice(-HARVEST_TALES_KEPT);
    ctx.emit({ type: 'HarvestLine', line: 'tale', by, k: m.k, ...(m.who === undefined ? {} : { who: m.who }), ...(m.what === undefined ? {} : { what: m.what }), ...(m.n === undefined ? {} : { n: m.n }), ...(fresh === undefined ? { again: true } : {}) });
  }

  /** One small thing that is seen at the fire, true of who and what is there, and none of the last years'. */
  private scene(ctx: TickContext, now: HarvestState, came: readonly EntityId[], dwarves: DwarvesReader): void {
    const { entities } = ctx.world;
    const thane = dwarves.holder('thane');
    const adults = came.filter((id) => !dwarves.isChild(id));
    const child = came.find((id) => dwarves.isChild(id)) ?? 0;
    const since = ctx.tick - DAYS_PER_SEASON * TICKS_PER_DAY;
    const lost = deadSince(ctx, since).at(-1)?.name ?? '';
    const pet = entities.with(C.Tame).find((id) => (entities.get(id, C.Tame)?.petOf ?? 0) !== 0 && came.includes(entities.get(id, C.Tame)?.petOf ?? 0) && this.dog(ctx, id)) ?? 0;
    const table = now.table ?? [];
    const who = (skip = 0): EntityId => adults.filter((id) => id !== thane && id !== skip)[now.year % Math.max(1, adults.filter((id) => id !== thane && id !== skip).length)] ?? 0;
    const out = now.fire !== undefined;
    const can: readonly (readonly [string, boolean, Record<string, unknown>])[] = [
      ['empty_place', lost !== '', { who: lost }],
      ['child', child !== 0 && table.length > 0, { id: child, kind: table[0] ?? '' }],
      ['pumpkin', table.includes('pumpkin') && who() !== 0, { id: who() }],
      ['speech', thane !== 0 && came.includes(thane) && table.length > 0, { id: thane, kind: table[0] ?? '' }],
      ['dog', pet !== 0, { who: entities.get(pet, C.Creature)?.name ?? '' }],
      ['straw', true, {}],
      ['stars', out && who() !== 0, { id: who() }],
      ['bench', !out && who() !== 0, { id: who() }],
      ['count', table.length > 1 && who() !== 0, { id: who(), kind: table[table.length - 1] ?? '' }],
    ];
    const before = now.scenes ?? [];
    const fit = can.filter(([, ok]) => ok);
    // Grief first; else each in its turn, the one longest unseen.
    const [scene, , fields] = fit.slice().sort((a, b) => (a[0] === 'empty_place' ? -1 : before.indexOf(a[0])) - (b[0] === 'empty_place' ? -1 : before.indexOf(b[0])))[0] as (typeof can)[number];
    now.scenes = [...before.filter((s) => s !== scene), scene];
    ctx.emit({ type: 'HarvestLine', line: 'scene', scene, ...fields });
  }

  private dog(ctx: TickContext, id: EntityId): boolean {
    return ctx.registry.table('creatures').idOf(ctx.world.entities.get(id, C.Creature)?.species ?? 0) === 'dog';
  }

  private fireOut(ctx: TickContext): void {
    if (this.now?.fire === undefined) return;
    ctx.emit({ type: 'HarvestFire', tile: this.now.fire, lit: false });
    delete this.now.fire;
  }

  // ---------- the save ----------

  serialize(): { harvest?: HarvestState } {
    return this.now === null ? {} : { harvest: structuredClone(this.now) };
  }

  restore(state: HarvestState | undefined): void {
    this.now = state === undefined ? null : structuredClone(state);
  }

  /** Whether a wake is waiting for this sunset (asked before it is held). */
  wakeWaits(): boolean {
    return this.mourning.wake.length > 0;
  }
}

const HARVEST_TALES_KEPT = 12;
/** The moments fit for a fire, the best first. */
const TALES: readonly HallMoment['k'][] = [
  'beast_slain', 'siege', 'raid_wiped', 'captain', 'pet_stand', 'kill', 'pet_kill', 'raid_shut', 'raid_fled', 'cavern', 'vault', 'barrow', 'fall', 'blast', 'trap', 'thief', 'spit', 'artifact', 'hart',
  'bones', 'star', 'broke', 'caravan', 'arrivals', 'hunt', 'fish', 'hearth',
];
/** Those that are nothing without a name. */
const NAMED: readonly HallMoment['k'][] = ['captain', 'pet_stand', 'kill', 'pet_kill', 'fall', 'blast', 'spit', 'artifact', 'hart', 'bones', 'star', 'broke', 'hunt', 'fish'];
