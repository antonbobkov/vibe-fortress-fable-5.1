/**
 * Threats reader implementation: `02-systems/18-threats-monsters-and-raids.md` § Reader.
 */

import type { CaptainArt, CaptainArtSeen } from './captain-art';
import type { BeastOutlook } from './beast-schedule';
import type { MistSeen } from './mist';
import type { HallWay, OpenHall } from './open-hall';
import { SEASON_NAMES } from '@core/calendar';
import { C, type Party, type PartyAim } from '@core/components';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { EntityId, Tick, TileIndex } from '@core/types';
import type { ThreatScheduleEntry } from './schedule';
import type { RevenantState } from './revenant';
import type { PendingArrivalState } from './state';
import { hasMorale, moraleOf, moraleWord, type MoraleWord } from './morale';

/** A party that a `ThreatWarning` has announced and that has not arrived yet (18 § Arrival and warning). */
export interface ComingParty {
  readonly kind: string;
  readonly civ: string;
  /** The warning's size band, never the exact count; the UI words it ("a horde of Gloam"). */
  readonly sizeBand: SizeBand;
  readonly edge: 'n' | 'e' | 's' | 'w';
  readonly arrivalTick: number;
  /** 18 § Siege breakers: the breaker roles its warning named; absent: none. */
  readonly breakers?: readonly string[];
  /** 25 § Hexers: a bone-caller comes with it; absent: none. */
  readonly bonecaller?: true;
  /** 18 § Artifacts in captains' hands: what its captain carries, as its warning said; absent: nothing. */
  readonly artifact?: CaptainArtSeen;
  /** 18 § The answer: the far place it comes for; absent: none. */
  readonly cause?: string;
  /** 18 § What an old hall is worth: what it comes for in place of the hearth, as its warning said; absent: the hearth. */
  readonly aim?: PartyAim;
}

/** 18 § The answer: what the goblins owe the hall, and until when they keep away. */
export interface GoblinsAnswer {
  readonly owed: readonly { readonly place: string; readonly notBefore: Tick }[];
  readonly lull?: { readonly place: string; readonly until: Tick };
  /** 18 § Schedule, After a siege: until when no raid is warned of; absent: no siege ended lately. */
  readonly rest?: Tick;
  /** Until when a camp taken at `tick` would keep their raids away; null: they are used to it. */
  ifTaken(tick: Tick): Tick | null;
}

/** When a threat kind is first possible: a season and a year (1 is the first), never the exact tick. */
export interface SchedulePreview {
  readonly season: (typeof SEASON_NAMES)[number];
  readonly year: number;
}

/** 18 § Siege breakers: a breaker role, the season and year it can first come, and its renown floor. */
export interface BreakerPreview extends SchedulePreview {
  readonly role: string;
  readonly renown: number;
}

/** The season and year of `tick` (year 1 is the first), as the schedule preview gives them. */
function previewOf(tick: number): SchedulePreview {
  const dayIndex = Math.floor(tick / TICKS_PER_DAY);
  const year = Math.floor(dayIndex / DAYS_PER_YEAR) + 1;
  const season = SEASON_NAMES[Math.floor((dayIndex % DAYS_PER_YEAR) / DAYS_PER_SEASON)] ?? 'spring';
  return { season, year };
}

/** 18 § Renown: what renown is made of. Goods, trade and people are their season's means; deeds are kept as earned. */
export interface RenownBreakdown {
  readonly goods: number;
  readonly trade: number;
  readonly people: number;
  readonly deeds: number;
}

/** A warned party's size band (18 § Arrival and warning): fewer than 6, 6 to 15, more. */
export type SizeBand = 'few' | 'band' | 'horde';

/** The warning's size band of a party of `members` members, every one that comes (18 § Arrival and warning). */
export function sizeBandOf(members: number): SizeBand {
  return members < 6 ? 'few' : members <= 15 ? 'band' : 'horde';
}

/** 18 § What a grave wants back, as the panels read it: whence, not before when, the one who walks, and how many things it wants. */
export interface GraveView {
  readonly place: string;
  readonly due: Tick;
  readonly walks: EntityId;
  readonly things: number;
  /** Where it lies in the ground until the next night. Absent: it has not come yet. */
  readonly rests?: TileIndex;
}

/** 18 § The revenant, as the panels read him. */
export interface RevenantView extends Readonly<RevenantState> {
  readonly due: 'tomorrow' | 'tonight' | null;
}

/** A war party due (`dueWithin`). */
export interface DueParty {
  readonly kind: string;
  readonly edge: string;
  readonly tick: Tick;
}

export interface ThreatsReader {
  activeParties(): readonly EntityId[];
  party(id: EntityId): Party | undefined;
  /** How many of an arrived party have still to step onto the map (§ Arrival and warning). */
  stillToCome(partyId: EntityId): number;
  partyOf(creatureId: EntityId): Party | undefined;
  /** 18 § Morale: a party's morale in words ('' for a party without morale or no party). */
  moraleWord(partyId: EntityId): MoraleWord | '';
  isHostile(id: EntityId): boolean;
  isStealthed(id: EntityId): boolean;
  isSpotted(id: EntityId): boolean;
  renown(): number;
  /** 18 § Renown: what renown is made of, its smoothed goods, trade and people, and its deeds. */
  renownParts(): RenownBreakdown;
  /** Per kind, the season and year it is first possible in, or `null` for a kind that never comes; never the exact next date. */
  schedulePreview(): Readonly<Record<string, SchedulePreview | null>>;
  /** 18 § Siege breakers: each role that can come at the schedule peril, when it first can and its renown floor, soonest first. */
  breakerPreview(): readonly BreakerPreview[];
  /** 18 § Schedule peril: the peril whose rows the schedule reads, the region's plus renown's steps. */
  schedulePeril(): number;
  /** 18 § Schedule peril: the renown at which the schedule next reads a higher peril, or `null` where it cannot. */
  nextPerilRenown(): number | null;
  deepPressure(): number;
  deepLevel(): number;
  deepNextThreshold(): number;
  monstersInCavern(n: number): number;
  /** The living, uncaged monsters of cavern `n`, ascending (the Threats panel reads which can reach the halls). */
  cavernMonsters(n: number): EntityId[];
  /** Those who are about in cavern `n`: awake, with a walk to the halls, and one of its monsters or standing in it (§ Cavern monsters, Keep out). */
  aboutInCavern(n: number): EntityId[];
  /** The caverns nobody goes to until what is about there is gone, ascending (§ Cavern monsters, Keep out). */
  keptOutOf(): readonly number[];
  /** Whether a tile lies in, or beyond, a cavern that nobody goes to now. */
  keptOut(tile: TileIndex): boolean;
  /** The tiles that keeping out of cavern `n` shuts off: as they were last looked at while it is kept out of, else as the map stands. */
  shutOff(n: number): ReadonlySet<TileIndex>;
  /** The tile to walk to next from a tile that is shut off: a leg of a way up that no beast stands by; -1 while there is none. */
  wayUp(from: TileIndex): TileIndex;
  /** Whether a way up leads from a shut-off tile that no beast stands by, the tile itself included; this tick's answer. */
  wayClear(from: TileIndex): boolean;
  /** Those of some shut-off tiles that no way up leads from but by a beast, as things stand now. */
  cutOff(tiles: readonly TileIndex[]): readonly TileIndex[];
  /** The ground of the beasts that caverns are kept out of for: the tiles within their reach; null while there is none. */
  keptBeastGround(): ReadonlySet<TileIndex> | null;
  /** The warned parties still to come, soonest first. */
  coming(): readonly ComingParty[];
  /** 18 § The answer: the raids that will come for what the hall did abroad, and the quiet it has won. */
  answer(): GoblinsAnswer;
  /**
   * 08 § Habits, `signal`: the raids, sieges and ambushes whose warning, or whose coming when they give
   * none, falls within `days` days, soonest first: the kind, the edge and the tick; no size and no hour.
   */
  dueWithin(days: number): readonly DueParty[];
  /** The living Hollow-born, ascending (the Threats panel's Deep count). */
  hollowBorn(): EntityId[];
  /** 18 § The revenant: the named dead of an old battlefield, and when he rises next, once warned of; null for none. */
  /** 18 § What a grave wants back: the robbed dead who have yet to come, or who walk now (`walks`, else 0). Absent: none. */
  graves?(): readonly GraveView[];
  revenant(): RevenantView | null;
  /** The tile the next emergence would crack at (§ The Deep), or -1 with no base. */
  emergenceBase(): TileIndex;
  /** 18 § Mist nights: what the player may know of the black mere, or null on a map without one. */
  mist(): MistSeen | null;
  /** 18 § Great beasts: what the player may know of them. */
  beasts(): BeastOutlook | null;
  /** 18 § Great beasts: whether one that takes animals is on the map, or due within `BEAST_HERD_TICKS` (08 keeps herds in under a roof). */
  beastAfterHerd(): boolean;
  /** 18 § The black hound: whether the dwarf a beast comes for is where it could come at them now, with no door between; null for a beast that wants none, or no beast. */
  markedOut(): boolean | null;
  /** 18 § Great beasts: the hidden great beasts that show their two eyes, ascending; never another hidden foe. */
  hiddenEyes(): readonly EntityId[];
  /**
   * 18 § Player-facing behavior, The hall lies open: where a raid would find a way to the hearth under a `hearth` alert,
   * its doors shut; null for none and under any other alert. Looked for again at most hourly, or `now`.
   */
  openHall(now?: boolean): OpenHall | null;
  /** The same search whatever the alert, made as it is asked: the way in with its tiles, `shut` for a hall with none, null with no hall to judge. */
  hallWay(): HallWay | 'shut' | null;
  /** The door set to Lock on alert that raiders would come to first on their way in now, while it is not locked; 0 for none. Made as it is asked. */
  openFrontDoor(): EntityId;
}

const NO_TILES: ReadonlySet<TileIndex> = new Set();

/** What the system answers of the caverns that are kept out of (`keep-out.ts`). */
export interface KeepOutLook {
  about(n: number): EntityId[];
  caverns(): readonly number[];
  has(tile: TileIndex): boolean;
  shutOff(n: number): ReadonlySet<TileIndex>;
  wayUp(from: TileIndex): TileIndex;
  wayClear(from: TileIndex): boolean;
  cutOff(tiles: readonly TileIndex[]): readonly TileIndex[];
  beastGround(): ReadonlySet<TileIndex> | null;
}

export function makeThreatsReader(
  entities: EntityStore,
  getRenown: () => number,
  getSchedule: () => ReadonlyMap<string, ThreatScheduleEntry>,
  getDeepPressure: () => number,
  getDeepLevel: () => number,
  getMonstersInCavern?: (n: number) => number,
  getDeepNextThreshold?: () => number,
  getPendingArrivals?: () => readonly PendingArrivalState[],
  getCavernMonsters?: (n: number) => EntityId[],
  getHollowBorn?: () => EntityId[],
  getEmergenceBase?: () => TileIndex,
  getNextPerilRenown?: () => number | null,
  getRenownParts?: () => RenownBreakdown,
  getBreakerFirsts?: () => readonly { readonly role: string; readonly tick: number; readonly renown: number }[],
  getRevenant?: () => RevenantView | null,
  getGraves?: () => readonly GraveView[],
  getMist?: () => MistSeen | null,
  seenArt?: (art: CaptainArt) => CaptainArtSeen | null,
  getBeasts?: () => BeastOutlook,
  getDue?: (days: number) => readonly DueParty[],
  getHiddenEyes?: () => readonly EntityId[],
  getStillToCome?: (partyId: EntityId) => number,
  getOpenHall?: (now: boolean) => OpenHall | null,
  getMarkedOut?: () => boolean | null,
  getBeastAfterHerd?: () => boolean,
  getHallWay?: () => HallWay | 'shut' | null,
  getFrontDoor?: () => EntityId,
  getAnswer?: () => GoblinsAnswer,
  keepOut?: KeepOutLook,
): ThreatsReader {
  return {
    dueWithin: (days) => getDue?.(days) ?? [],
    mist: () => getMist?.() ?? null,
    beasts: () => getBeasts?.() ?? null,
    hiddenEyes: () => getHiddenEyes?.() ?? [],
    beastAfterHerd: () => getBeastAfterHerd?.() ?? false,
    markedOut: () => getMarkedOut?.() ?? null,
    openHall: (now = false) => getOpenHall?.(now) ?? null,
    hallWay: () => getHallWay?.() ?? null,
    openFrontDoor: () => getFrontDoor?.() ?? 0,
    answer: () => getAnswer?.() ?? { owed: [], ifTaken: () => null },
    aboutInCavern: (n) => keepOut?.about(n) ?? [],
    keptOutOf: () => keepOut?.caverns() ?? [],
    keptOut: (tile) => keepOut?.has(tile) ?? false,
    shutOff: (n) => keepOut?.shutOff(n) ?? NO_TILES,
    wayUp: (from) => keepOut?.wayUp(from) ?? -1,
    wayClear: (from) => keepOut?.wayClear(from) ?? true,
    cutOff: (tiles) => keepOut?.cutOff(tiles) ?? [],
    keptBeastGround: () => keepOut?.beastGround() ?? null,
    activeParties: () => {
      const parties: EntityId[] = [];
      for (const id of entities.with(C.Party)) {
        if (entities.alive(id)) {
          const p = entities.get(id, C.Party);
          if (p && p.state !== 'gone') parties.push(id);
        }
      }
      return parties;
    },
    party: (id: EntityId) => entities.get(id, C.Party),
    stillToCome: (partyId) => getStillToCome?.(partyId) ?? 0,
    partyOf: (creatureId: EntityId) => {
      const h = entities.get(creatureId, C.Hostile);
      return h && h.partyId !== 0 ? entities.get(h.partyId, C.Party) : undefined;
    },
    moraleWord: (partyId: EntityId) => {
      const p = entities.get(partyId, C.Party);
      return p !== undefined && hasMorale(p) ? moraleWord(moraleOf(p)) : '';
    },
    isHostile: (id: EntityId) => entities.has(id, C.Hostile),
    isStealthed: (id: EntityId) => entities.get(id, C.Hostile)?.stealthed === true,
    isSpotted: (id: EntityId) => entities.get(id, C.Hostile)?.spotted === true,
    renown: getRenown,
    renownParts: () => getRenownParts?.() ?? { goods: getRenown(), trade: 0, people: 0, deeds: 0 },
    schedulePreview: () => {
      const preview: Record<string, SchedulePreview | null> = {};
      for (const [kind, entry] of getSchedule()) preview[kind] = entry.earliestTick < 0 ? null : previewOf(entry.earliestTick);
      return preview;
    },
    breakerPreview: () => (getBreakerFirsts?.() ?? []).map((b) => ({ role: b.role, renown: b.renown, ...previewOf(b.tick) })),
    schedulePeril: () => getSchedule().get('thief')?.peril ?? 0,
    nextPerilRenown: () => getNextPerilRenown?.() ?? null,
    deepPressure: getDeepPressure,
    deepLevel: getDeepLevel,
    deepNextThreshold: () => getDeepNextThreshold?.() ?? 50,
    monstersInCavern: (n: number) => getMonstersInCavern?.(n) ?? 0,
    cavernMonsters: (n: number) => getCavernMonsters?.(n) ?? [],
    hollowBorn: () => getHollowBorn?.() ?? [],
    revenant: () => getRevenant?.() ?? null,
    graves: () => getGraves?.() ?? [],
    emergenceBase: () => getEmergenceBase?.() ?? -1,
    coming: () => (getPendingArrivals?.() ?? [])
      .filter((a) => a.warningEmitted)
      .map((a) => {
        const artifact = a.captainArt === undefined ? null : seenArt?.(a.captainArt) ?? null;
        return {
          kind: a.kind, civ: a.civ, sizeBand: sizeBandOf(a.members ?? a.size), edge: a.edge, arrivalTick: a.arrivalTick,
          ...(a.breakers !== undefined && a.breakers.length > 0 ? { breakers: a.breakers } : {}), ...(a.bonecaller === true ? { bonecaller: true as const } : {}),
          ...(artifact === null ? {} : { artifact }), ...(a.cause === undefined ? {} : { cause: a.cause }), ...(a.aim === undefined ? {} : { aim: a.aim }),
        };
      })
      .sort((a, b) => a.arrivalTick - b.arrivalTick),
  };
}
