/**
 * `readers.of('10')`: `02-systems/10-dwarves.md` § Interfaces › Reader. Arrays are fresh copies.
 */

import { avoidsFire } from './fire';
import { C, type Attributes, type Needs } from '@core/components';
import { TICKS_PER_YEAR } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { Registry } from '@core/registry';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { ADULT_AGE_YEARS, FLED_AVOID_TICKS } from './constants';
import { tierName } from './rules/skills';
import type { EmbersView } from './embers';
import type { HarvestView } from './harvest';
import type { Feasting, MidwinterView, SetAside } from './midwinter';
import type { InspirationMark, InspirationView, InspireKept } from './inspiration';
import type { BodyState, Fallen } from './lingering';
import type { TitleName } from './state';
import type { WhimBed, WhimPiece } from './whims';
import { isUnclothed } from './clothing';

export interface DwarvesReader {
  /** Every living dwarf, ascending. */
  list(): EntityId[];
  /** The hall's dwarves: those of `list()` and those `away()`. */
  population(): number;
  /** The hall's dwarves who are off the map with one of its raids (27 § Being away), ascending; none is in `list()`. */
  away(): EntityId[];
  adults(): EntityId[];
  children(): EntityId[];
  isChild(id: EntityId): boolean;
  title(id: EntityId): string;
  /** All roles held, in title-table order (D-121). */
  titles(id: EntityId): TitleName[];
  holder(title: TitleName): EntityId;
  isUnclothed(id: EntityId): boolean;
  skill(id: EntityId, skillId: string): number;
  skillTier(id: EntityId, skillId: string): string;
  attribute(id: EntityId, attr: keyof Attributes): number;
  need(id: EntityId, need: keyof Needs): number;
  behavior(id: EntityId): string;
  activityText(id: EntityId): string;
  /** Percent: mood multiplier (15) × wound modifier (17); 100 until those systems exist. */
  productivity(id: EntityId): number;
  friends(id: EntityId): EntityId[];
  isFriend(a: EntityId, b: EntityId): boolean;
  /** Last seen tile of a still-near, living hostile; -1 without a remembered civilian threat. */
  avoidedThreatTile(id: EntityId): TileIndex;
  /** The hostile whose last seen tile `avoidedThreatTile` gives, or 0 (the Jobs panel names it). */
  avoidedThreat(id: EntityId): EntityId;
  /** Whether the dwarf fled a fire within `FIRE_AVOID_TICKS`: 11 offers it no job worked near a fire. */
  avoidsFire(id: EntityId): boolean;
  /** The living hostile that drove the dwarf off within `FLED_AVOID_TICKS`, wherever it is now, or 0; 0 for a soldier on duty. */
  fledFrom(id: EntityId): EntityId;
  /** The living dwarf walking to or sleeping in this bed, or 0. */
  bedHolder(bedId: EntityId): EntityId;
  /** Whether the dwarf drank spirits within `TIPSY_TICKS` (`10` § Tipsy). */
  isTipsy(id: EntityId): boolean;
  /**
   * `dwarves.whim()`: the Thane's whim of the season, its text, its kind, the count it asks for, how
   * much of it the fortress has now and whether it is met now, or null (`10` § The Thane's whim).
   */
  whim(): WhimView | null;
  /** `dwarves.whimBed()`: while a wish for a made-up bed stands and is not met, the bed 13 makes up first and the stuffing it takes; else null. */
  whimBed(): WhimBed | null;
  /**
   * `dwarves.unsheltered()`: the living civilians the `hearth` alert finds no shelter for (19 `retreatTile`
   * gave none at their last ask: the watched shut-out ids of § Behavior selection, step 2), ascending; empty
   * under another alert.
   */
  unsheltered(): EntityId[];
  /** Whether the dwarf is one of `unsheltered()`: 11 offers it every job it would be offered under a `watchful` alert. */
  isUnsheltered(id: EntityId): boolean;
  /** The wagon's tile from the arrival (02 § Arrival), the idle anchor before a hearth hall (D-057); -1 with no arrival. */
  wagonTile(): TileIndex;
  /** The dead who have not left (§ The lingering), ascending; none is a living dwarf and none is in `list()`. */
  lingerers(): EntityId[];
  /** What is left of the body of a dead dwarf that lingers or may yet. */
  bodyState(dwarfId: EntityId): BodyState;
  /** Who the dead dwarf was whose body an item is, how it died, and whether it lingers; null when nothing is kept of it (§ The lingering). */
  fallen(corpseId: EntityId): Fallen | null;
  /** The lingerers whose habit it is to keep watch, while they stand there (`10` § The lingering, habits; 18 § Stealth). */
  nightWatch(): EntityId[];
  /** The ideas offered, held and worked (`10` § Inspiration), in the order they came. */
  inspirations(): InspirationView[];
  /** Whether an idea of the hall's has the name. */
  hasIdeaNamed(name: string): boolean;
  /** Whose each of them is and where it stands, without its lines: the map asks each frame (23 § Compositor). */
  inspired(): InspirationMark[];
  /** The masters who have no new idea for a while, and the days left, soonest first. */
  restingMakers(): { dwarfId: EntityId; days: number }[];
  /** What the held ideas keep from orders that name no material (12 § Materials kept for orders). */
  keptByInspirations(): InspireKept[];
  /** The `inspired_work` job made for this bench, or 0. */
  inspiredJob(benchId: EntityId): number;
  /** This winter's feast, from its offer to its evening; null at any other time (`10` § The midwinter feast). */
  midwinter(): MidwinterView | null;
  /** The evening of the midwinter feast, or of one for guests (28), while it lasts: when it ends, and who has sat down to it; null at any other time. */
  feasting(): Feasting | null;
  /** Word of a great midwinter feast goes round in this season of this year: the spring after it. */
  feastWord(season: number, year: number): boolean;
  /** This year's harvest evening, from its offer to its evening; null at any other time (`10` § The harvest evening). */
  harvest(): HarvestView | null;
  /** The tile of the harvest fire while it burns, or -1. */
  harvestFire(): TileIndex;
  /** Whether the seed of this kind (a material's id) is the best of the last harvest evening, so that each plant gives one more. */
  goodSeed(kind: string): boolean;
  /** What a feast for the hall and `n` guests takes, and what of it the hall will have at the tick `evening`: ale, good meals that keep till then, and seats (`28` § The Thane next door). */
  guestTable(n: number, evening: Tick): MidwinterView['parts'];
  /** The good meals set aside for the midwinter feast that is called or for a Thane who is to come, and how many more than it takes there are; null with neither (`10` § The midwinter feast). */
  setAside(): SetAside | null;
  /** Who carries the embers of the old hearth to the new one now, and who walks behind; null when none do (`14` § Carry the hearth). */
  embers(): EmbersView | null;
  /** The tile a dwarf standing on `from` would drink water from, beside a working well or open water (`10` § Eating and drinking), or -1. A search of the map: ask it seldom. */
  drinkingWater(from: TileIndex): TileIndex;
}

/** `dwarves.whim()`: the whim of the season as the units panel's Thane line reads it. */
export interface WhimView {
  readonly id: string;
  readonly text: string;
  readonly met: boolean;
  readonly kind: 'stock' | 'room' | 'tier' | 'engraved' | 'smoothed';
  /** The units (`stock`), buildings (`room`), tier (`tier`) or tiles (`engraved`, `smoothed`) the whim asks for. */
  readonly count: number;
  /** How many of them the fortress has now, as the judgement counts them. */
  readonly have: number;
  /** `have` is what was made this season, more than is in stock. */
  readonly made?: true;
  /** A `room` whim's building types, each with how many are in place and those that would answer it but stand somewhere else. */
  readonly pieces?: readonly WhimPiece[];
  /** It was judged met this season, and stays met. */
  readonly done?: true;
}

export function makeReader(entities: EntityStore, registry: Registry, titles: () => Record<TitleName, EntityId>, moodProductivity: (id: EntityId) => number = () => 100, avoidedThreatTile: (id: EntityId) => TileIndex = () => -1, bedHolder: (bedId: EntityId) => EntityId = () => 0, tick: () => number = () => 0, tipsy: (id: EntityId) => boolean = () => false, whim: () => WhimView | null = () => null, unsheltered: () => EntityId[] = () => [], isUnsheltered: (id: EntityId) => boolean = () => false, wagonTile: () => TileIndex = () => -1, downActivity: (id: EntityId) => string | null = () => null, avoidedThreat: (id: EntityId) => EntityId = () => 0,
  dead: Pick<DwarvesReader, 'lingerers' | 'bodyState' | 'fallen' | 'nightWatch' | 'inspirations' | 'hasIdeaNamed' | 'inspired' | 'restingMakers' | 'keptByInspirations' | 'inspiredJob' | 'drinkingWater' | 'midwinter' | 'feasting' | 'feastWord' | 'harvest' | 'harvestFire' | 'goodSeed' | 'guestTable' | 'setAside' | 'embers'> = { lingerers: () => [], bodyState: () => 'lost', fallen: () => null, nightWatch: () => [], inspirations: () => [], hasIdeaNamed: () => false, inspired: () => [], restingMakers: () => [], keptByInspirations: () => [], inspiredJob: () => 0, drinkingWater: () => -1, midwinter: () => null, feasting: () => null, feastWord: () => false, harvest: () => null, harvestFire: () => -1, goodSeed: () => false, guestTable: () => [], setAside: () => null, embers: () => null },
  whimBed: () => WhimBed | null = () => null): DwarvesReader {
  const skills = registry.table('skills');
  const list = (): EntityId[] => entities.with(C.Brain, C.Creature).filter((id) => entities.alive(id));
  const away = (): EntityId[] => entities.with(C.Away, C.Attributes).filter((id) => entities.alive(id));
  const isChild = (id: EntityId): boolean => {
    const c = entities.get(id, C.Creature);
    return c !== undefined && c.ageTicks < ADULT_AGE_YEARS * TICKS_PER_YEAR;
  };
  const skill = (id: EntityId, skillId: string): number => {
    const s = entities.get(id, C.Skills);
    return s === undefined || !skills.has(skillId) ? 0 : ((s.level[skills.index(skillId)] ?? 0) as number);
  };
  return {
    list,
    population: () => list().length + away().length,
    away,
    adults: () => list().filter((id) => !isChild(id)),
    children: () => list().filter(isChild),
    isChild,
    title: (id) => entities.get(id, C.Title)?.title ?? 'none',
    titles: (id) => (['thane', 'warden', 'broker', 'chief_medic'] as const).filter((name) => titles()[name] === id),
    holder: (title) => titles()[title] ?? 0,
    isUnclothed: (id) => isUnclothed(entities.get(id, C.Equipment), (item) => item !== 0 && entities.has(item, C.Item)),
    skill,
    skillTier: (id, skillId) => tierName(skill(id, skillId)),
    attribute: (id, attr) => entities.get(id, C.Attributes)?.[attr] ?? 0,
    need: (id, need) => entities.get(id, C.Needs)?.[need] ?? 0,
    behavior: (id) => entities.get(id, C.Brain)?.behavior ?? '',
    activityText: (id) => downActivity(id) ?? entities.get(id, C.Brain)?.activity ?? '',
    productivity: moodProductivity,
    friends: (id) => (entities.get(id, C.Relationships)?.friends ?? []).slice(),
    isFriend: (a, b) => (entities.get(a, C.Relationships)?.friends ?? []).includes(b),
    avoidedThreatTile,
    avoidedThreat,
    avoidsFire: (id) => avoidsFire(entities.get(id, C.Brain)?.fireFlight, tick()),
    fledFrom: (id) => {
      const brain = entities.get(id, C.Brain);
      const from = brain?.fledFrom ?? 0;
      return from !== 0 && tick() - (brain?.fledTick ?? 0) < FLED_AVOID_TICKS && entities.alive(from) && entities.get(id, C.Soldier)?.onDuty !== true ? from : 0;
    },
    bedHolder,
    isTipsy: tipsy,
    whim,
    whimBed,
    unsheltered,
    isUnsheltered,
    wagonTile,
    ...dead,
  };
}
