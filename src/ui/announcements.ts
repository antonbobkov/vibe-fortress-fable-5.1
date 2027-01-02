/**
 * The announcement registry and the log.
 *
 * `02-systems/24-ui-and-input.md` § Announcements and the log: "The announcement registry maps
 * event types to `{ severity, text, focus }` (from `register.announcement`). Text comes from the
 * strings table with placeholders filled from the event and readers." `note` is appended in gray;
 * `alert` in yellow and the strip flashes for one second; `danger` in red, the game pauses when
 * `auto-pause on danger` is on (default on), the view centres on the focus and the strip shows the
 * line until any key dismisses it. "Log size `LOG_MAX_LINES` in memory"; "Repeated identical
 * announcements within `LOG_DEDUP_TICKS`, or within one day, are merged with a count ("×3")."
 */

import { dayIndexOf, dayOfSeasonOf, SEASON_NAMES, seasonOf } from '@core/calendar';
import { C, type BeastTook, ItemFlag } from '@core/components';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { AnnouncementSpec } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { AnimalsReader } from '@systems/animals';
import { HIVE_FLOWERS_MIN, HIVE_FLOWER_RADIUS } from '@systems/animals/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { CombatReader } from '@systems/combat';
import { activityLabel } from './panels/units';
import type { ItemsReader } from '@systems/items';
import { DAYS_PER_SEASON, DAYS_PER_YEAR, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { FIGHT_HELP_TICKS, FIGHT_NEAR_TILES, FIGHT_QUIET_TICKS, GUARD_TILES, TREASURE_QUIET_DAYS, PLACED_WAIT_DAYS, HIVE_EMPTY_DAYS, HERD_NEWS_MIN, HERD_NEWS_SIZE, HERD_WINTER_NOTE_DAYS, HINT_FOOD_DAYS_PER_ITEM, PASTURE_BARE_WARN_DAYS, REVENANT_TIMES_TOLD, ROT_SURPLUS_BIG_DAYS, ROT_SURPLUS_BIG_PERCENT, ROT_SURPLUS_NOTE_DAYS, WAY_WORD_TILES, LOG_BLEEDING_NAMES, LOG_STARVING_NAMES, LOG_CUT_OFF_NAMES, CUT_OFF_MEANT_DAYS, LOG_SHUT_OUT_NAMES, LOG_BURIED_NAMES, LOG_DEDUP_TICKS, LOG_ENGAGEMENT_SAME_TICKS, LOG_ENGAGEMENT_TICKS, LOG_ANIMALS_KILLED_MIN, LOG_ANIMALS_KILLED_TICKS, LOG_IMMIGRANT_NAMES, LOG_MAX_LINES, LOG_MISERABLE_REASONS, LOG_SEASON_NOTES, LOG_DAILY_ALERTS, LOG_ROT_ALERTS, LOG_ROT_GAP_DAYS, LOG_STANDING_AGAIN_DAY, LOG_STANDING_ALERTS, LOG_CROWDS, LOG_FIGHT_KINDS, ROT_ALERT_DAYS, LIGHTNING_FIRE_TICKS } from './constants';
import type { DwarvesReader } from '@systems/dwarves';
import { artifactFrom } from './panels/look-artifact';
import { dayWords, deadNames, grantedWords, lingererTile, seekParams } from './panels/look-lingerer';
import { seasonName } from './panels/calendar';
import type { MoraleReader } from '@systems/morale';
import { UNBURIED_DAYS } from '@systems/morale/constants';
import { tierOf } from '@systems/morale/mood';
import { IMMIGRATION_SPIRIT_MIN, POPULATION_CAP_MIN } from '@systems/immigration/constants';
import { HOSPITAL_ALERT_DWARVES } from '@systems/health/constants';
import { barrowLineParams, toldByBarrow } from './barrows';
import { hallCanWork } from './hall-can-work';
import { noDressingToBeHad } from './hospital';
import type { ThreatsReader } from '@systems/threats/reader';
import { cavernOver } from '@systems/terrain/api';
import { RESTLESS_LEASH } from '@systems/threats/constants';
import { REVENANT_SPECIES } from '@systems/threats/revenant';
import { numberWord } from './carvings';
import { farBedNews } from './far-bed';
import type { TerrainReader } from '@systems/terrain/reader';
import { plotWaitNews } from './plot-wait';
import { looseGoods, type LooseGoods } from './loose-goods';
import { namedWaitNews } from './named-wait';
import { careKeptNews } from './care-kept';
import { standsInRooms } from './panels/look-artifact';
import { recipeInputFilter, type RecipeRow, type WorkshopsReader } from '@systems/workshops';
import { droveWords } from './drove-off';
import { artifactWords, betweenText, capitalize, deadName, enchantedName, finePiece, huntersText, qualityNamed, inputLackOf, inputNamed, inputWords, itemName, itemPlural, lackItemName, listText, matchName, propertyWord, miasmaSource, materialItemName, stockpileName, buildingName, zoneName, itemPlace, speciesPlural, stackName, tradeWaitFor, whimBackText, whimHowText, whimProgressText, withArticle, zonesByNumber, type NamedInput } from './messages';
import { markFigure } from './panels/context';
import { NAMES_LONG, NAMES_READ } from '@systems/dwarves/constants';
import { moodTierName } from './panels/mood';
import { grassOutlook, overGrazed, pastureFeed, shutInOf, sparePasture } from './pasture';
import { fishingTrouble } from './fishing';
import { inspirationParams } from './inspiration';
import { harvestParams } from './harvest-lines';
import { calledDead, lastOfFirst } from './persons';
import { fineStoneNews } from './fine-stone';
import { freshVoices, remember, Voices, whenOf, type VoiceMemory } from './voices';
import { midwinterLacks, midwinterOf } from './panels/units-midwinter';
import { groundHelp } from './archers';
import { habitParams } from './habits';
import { TileFlag } from '@core/map3d';
import type { PlantsReader } from '@systems/plants';
import { BEAST_PURPOSE, beastGoneText, beastName, beastTookText } from './beast-lines';
import { aimWarned } from './aim-lines';
import { aboutTime, atVein } from './hollow-lines';
import { bringing, calmTail, helpTail, civAdjective, civWords, faceWords, beastTail, raidArrival, raidEndedText, raidGone, raidGoneLine, sideWords, sizeWords, tunnelLeftOpen, stolenGoodsText, stolenOf, theftKey, warningWhen, withWords, type Stolen } from './raid-lines';
import { wreckSaid } from './wreck-lines';
import { baySaid } from './bay-lines';
import { openHallSaid, type HallSays } from './open-hall';
import { wishMade } from './wish-made';
import { canBuildText } from './workshop-cost';
import { newcomersHungry, wealthFell } from './wealth-mark';
import type { ImmigrationReader } from '@systems/immigration/reader';
import { carverText, firstMetal } from './first-metal';
import { brinkWords, farShoreFinds, farShoreParams, feastTile, paleFrom, treasureTaken, vaultHolds, vaultTaken, wonderText } from './great-moments';
import { oreSignWords } from './ore-hint';
import { longestOtherBeds } from './other-beds';
import { placedWait } from './placed-wait';
import { toolOutNews } from './tool-out';
import { inClosedCavern, hasRiver, infectionCare, killedByOurs, orderWaitingFor, othersWell, pileFull, quarry, rotPiles, wantsRoom } from './small-lines';
import type { SortiesReader } from '@systems/sorties';
import type { OpenHall } from '@systems/threats';
import type { PocketTaking } from '@core/pocket';
import { placeCalled, placeGoodText, placeHeldBy, placeRoad, placeTitle, rareWord, takingsText, takingsWorth } from './place-lines';
import { calledNames, musterPlace } from './sorties/muster-words';
import { awayWarned, placeWords } from './sorties/words';
import { grudgeSubject, struckText, thingsText, writtenText } from './sorties/grudge-words';
import { ShutInWatch, forbiddenBefore, shutAway, treeBefore } from './shut-in';
import { HeatWatch } from './farm-heat';
import { fireNear, fireSays, firesFound, newFire, type FireTold } from './fire-watch';
import type { MaterialsReader } from '@systems/materials';
import { direNews, direWords, type DireMemory } from './dire-need';
import { drinkStock, drinkWords, makesDrink, type DrinkStock, type FoodTold } from './drink-low';
import { DEATH_WAIT_DAYS } from '@systems/jobs/constants';
import { deathPlaces, deathWaitWords, leaveOffer } from './death-places';
import { atPost, onDuty, tilesApart } from './fight-watch';
import { cutOffBelow, keepOutOffer, keepOutView, shutBehind, theBeasts, theKeptBeasts } from './keep-out';
import { foodFor, foodGone } from './larder-days';
import { treeName } from './bridge-landing';
import type { CutOff } from './cut-off';
import type { NoWayHome } from './way-home';
import type { PostCutOff } from './post-cut-off';
import { bleedsOutNews } from './bleeds-out';
import { shutBeforeHome, type DoorGaveUp, type ShutOut } from './shut-out';
import { huntAmmo } from './hunt-ammo';
import { isRisenDwarf } from './creature-name';
import { wentAstray } from '@systems/combat/factions';
import { missileOf } from '@systems/combat/mishap';
import { fortressLabels, reachesFortress } from './cavern-reach';
import { cageArtifacts } from './full-cages';
import { noCageFor, spentTraps } from './spent-traps';
import { cureTodo, woundedWait } from './wounded-wait';
import { coffinBefore, coffinLack, coffinReached, stairsCut } from './seal-check';
import { hearthForNothing } from './status';
import type { Strings } from './strings';

/** The lines that say the alert can come down (18 § Player-facing behavior); the last is said once, the day after one of the others. */
const LOWERS_THE_ALERT: ReadonlySet<string> = new Set(['announce.raid_gone', 'announce.raid_gone_left', 'announce.beast.gone_alert', 'announce.alert_still_up']);

export type Severity = 'note' | 'alert' | 'danger';

export interface LogLine {
  tick: number;
  severity: Severity;
  text: string;
  /** How many identical lines were merged into this one. */
  count: number;
  focus?: TileIndex;
  category?: string;
  /**
   * The creature or item the line names, when one existed as it was announced (T-679): the log panel's
   * `[v]` opens its view while it still exists. Presentation state, saved with the line.
   */
  subject?: EntityId;
  /**
   * The string key the line's text was filled from (T-725), as it reads now: a line that grows
   * ("3 dwarves are starving: …") takes the key of its new words. The legend's last words fold by it.
   * Set on every line the announcer writes; a line the UI writes itself (a refused command, a save's
   * note, a hint) and a line of an older save have none. Presentation state, saved with the line.
   */
  key?: string;
  /**
   * The days in a row a standing alert has come (T-741), when more than one: its line of the day
   * before took the newest words. Presentation state, saved with the line; absent is one day.
   */
  days?: number;
  /** The tick a standing alert last came, when its line was not told again that day ({@link AnnouncementLog.fold}); absent: `tick`. Saved with the line. */
  last?: number;
  /**
   * The creatures the line names, in the order it names them, when it names each by name: the
   * immigrants line's newcomers (graphics mode puts each one's portrait before its name).
   * Presentation state, saved with the line.
   */
  named?: EntityId[];
  /** The inspiration the line is about, by its number: while the idea lasts the line opens it (10 § Inspiration). Saved with the line. */
  idea?: number;
  /** The line is the offer of a midwinter feast: while it may be answered the line opens it (10 § The midwinter feast). Saved with the line. */
  feast?: true;
  /** The line is the offer of a harvest evening, which it opens as a feast's does. Saved with the line. */
  harvest?: true;
  /** The line is the offer of raiders shut in, by their party: while it stands it opens the Threats panel (18 § Party AI, Shut in). Saved with the line. */
  raiders?: EntityId;
  /** The line is the return of a party with a tale, by its raid's id: it opens the tale (27 § The tale). Saved with the line. */
  tale?: number;
  /** The line is of costly goods that no stockpile takes: it opens the Zones panel, where the stockpiles are (24 § Announcements and the log, Loose and costly). Saved with the line. */
  goods?: true;
}

/** A line's words and the string key they were filled from (T-725). */
export interface Said {
  readonly key: string;
  readonly text: string;
}

/** The lines of what comes of a far place that belong to no one raid (27 § The taken; 18 § The answer): worded as a raid's own are. */
const ABROAD_LINES: ReadonlySet<string> = new Set(['CaptiveHeld', 'CaptiveReturned', 'RansomAsked', 'RansomPaid', 'StrangerFreed', 'ReprisalOwed', 'GoblinsQuiet', 'GraveRobbed', 'GraveWalkerCame', 'GraveWalkerGone', 'BeastRobbed']);

/** The newcomers an `ImmigrantsArrived` names (its `ids`), in its order. */
function immigrantIds(fields: Record<string, unknown>): EntityId[] {
  return Array.isArray(fields['ids']) ? (fields['ids'] as unknown[]).filter((id): id is number => typeof id === 'number') : [];
}

/** The strip's prefix per severity: "danger lines are prefixed `!!`, alerts `!`". */
export function prefixOf(severity: Severity): string {
  return severity === 'danger' ? '!! ' : severity === 'alert' ? '! ' : '';
}

/**
 * A line only the Combat tab lists: a combat note, a blow or a kill (16 § Combat log). The All tab
 * and the strip leave them out, so a fight does not bury the rest of the log.
 */
export function combatOnly(line: LogLine): boolean {
  return line.category === 'combat' && line.severity === 'note';
}

/** The standing alerts that stand in Jobs while they wait for the player ({@link AnnouncementLog.wants}). */
const WANTS: ReadonlySet<string> = new Set(Object.keys(LOG_STANDING_ALERTS).filter((key) => key !== 'announce.unburied.placed' &&
  /^announce\.(rot_soon|unburied|hospital_no_dressing|no_hospital|wounded_wait|pasture_bare|fishing_no_path)/.test(key)));

/**
 * A line as the strip and the log panel print it, with its merge count; a standing alert that has
 * come on more days than one is marked with them instead, as the legend's last words are
 * ("! 113 food will rot within 3 days; … (6 days)", T-741).
 */
export function lineText(line: LogLine, strings: Strings): string {
  const days = line.days ?? 1;
  // One that waits for the player says, from the day it is told no more, where it stands.
  const text = days >= LOG_STANDING_AGAIN_DAY && WANTS.has(line.key ?? '') ? strings.get('announce.stands', { text: line.text }) : line.text;
  if (days > 1) return strings.get('ui.legend.folded', { line: `${prefixOf(line.severity)}${text}`, n: days });
  return `${prefixOf(line.severity)}${line.text}${line.count > 1 ? ` ×${line.count}` : ''}`;
}

interface NamedRow {
  readonly id: string;
  readonly name: string;
  readonly plural?: string;
}

/** A creature in the fortress's engagement, as it was when it first fought in it. */
interface Fighter {
  readonly id: number;
  readonly species: number;
  readonly name: string;
  /** A cavern monster (`hostile:cavern`) or a creature of the Deep. */
  readonly deep: boolean;
  /** It has died since (T-1783). */
  fallen?: true;
}

/** The fortress's open engagement (16 § Combat log): its line, who has fought in it on each side, and its last blow. */
interface Engagement {
  readonly line: LogLine;
  readonly ours: Fighter[];
  readonly foes: Fighter[];
  last: number;
  /** Where a cavern or Deep foe has fought, the halls before a cavern: the line is a danger line in the words of that place. '' without one. */
  where: '' | 'cavern' | 'vein' | 'halls';
  /** The cavern of it (`where` cavern). */
  cavern: number;
  /** What follows the fighters: where a foe on another level stands, the Calm tail, and how to send help. */
  tail: string;
  /** Its first blow. */
  readonly since: number;
  /** How to send help has been told of it (T-1872), once a fight. */
  help?: true;
  /** The tile of its last blow: a blow far from it is another fight. */
  at: TileIndex | null;
  /** The raiding parties its foes are of: a raid is one fight, however wide. */
  readonly parties: Set<EntityId>;
  /** The fight whose dead are counted together ({@link AnnouncementLog.fightOf}): a line opened anew for the same foe or party within a day is the same one. */
  readonly fight: number;
  /** The tile where guards at their post last struck or were struck, while they hold it (T-1889); null once others are drawn in. */
  guarded: TileIndex | null;
  /** What of the fight has been told as a danger, over every line of it: its beginning, and that it is in the halls. */
  readonly told: { begun?: true; halls?: true };
}

/** Whether a faction is the caverns' or the Deep's. */
const ofTheDeep = (faction: string | undefined): boolean => faction === 'hostile:cavern' || faction === 'deep';

/** A fortress dwarf's death line, for the titles its death vacates (`announceTitleVacated`; not saved). */
interface DeathRecord {
  readonly line: LogLine;
  readonly key: string;
  readonly params: Readonly<Record<string, string | number>>;
  readonly tick: number;
  readonly name: string;
  readonly titles: string[];
  vacated?: LogLine;
  /** The count of the fight's fallen its line carries ({@link AnnouncementLog.countFallen}). */
  fallen?: { readonly key: string; readonly n: number };
}

/** A reason on the miserable line: a negative thought's text and its weight (its value, made positive). */
interface Reason {
  readonly text: string;
  readonly weight: number;
}

/** What announcing one event produced. */
export interface Announced {
  readonly line: LogLine;
  readonly severity: Severity;
  readonly focus: TileIndex | undefined;
  /** No news: a standing alert folded into its line of the day before (T-741), or a day's line that only grew. It neither flashes the strip nor pauses. */
  readonly folded?: true;
  /** A fight that has stopped the game before, or that guards hold at their post (T-1889): it does no more than an alert does. */
  readonly held?: true;
}

/** An event field's list of names. */
function stringsOf(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

/** 18 § Siege breakers, the powder crew (T-826): its lines, each naming its face. */
const POWDER_EVENTS: readonly string[] = ['PowderPacking', 'PowderFuseLit', 'PowderBlown', 'PowderMisfired', 'PowderDrowned'];
/** 18 § Siege breakers, ladders and the catapult: the lines that name the face, a built wall's unless they say. */
const SIEGE_FACE_EVENTS: readonly string[] = ['LadderRaised', 'LadderClimbed', 'LadderPushed', 'EngineSet'];

/** 18 § Siege breakers, the rockgnaw (T-825): its tunnel's lines, where the rock rings. */
const TUNNEL_ROCK: Readonly<Record<string, string>> = {
  'announce.tunnel_heard': 'announce.tunnel_heard_rock',
  'announce.tunnel_heard_miner': 'announce.tunnel_heard_miner_rock',
  'announce.tunnel_close': 'announce.tunnel_close_rock',
  'announce.tunnel_broke': 'announce.tunnel_broke_rock',
  'announce.tunnel_close_into': 'announce.tunnel_close_into_rock',
  'announce.tunnel_broke_into': 'announce.tunnel_broke_into_rock',
};

/** 18 § Siege breakers, diggers (T-824): a tunnel's lines with no tile to give a side. */
const TUNNEL_UNPLACED: Readonly<Record<string, string>> = {
  'announce.tunnel_heard': 'announce.tunnel_heard_unplaced',
  'announce.tunnel_heard_miner': 'announce.tunnel_heard_miner_unplaced',
  'announce.tunnel_close': 'announce.tunnel_close_unplaced',
  'announce.tunnel_broke': 'announce.tunnel_broke_unplaced',
  // T-825: the rockgnaw's.
  'announce.tunnel_heard_rock': 'announce.tunnel_heard_rock_unplaced',
  'announce.tunnel_heard_miner_rock': 'announce.tunnel_heard_miner_rock_unplaced',
  'announce.tunnel_close_rock': 'announce.tunnel_close_rock_unplaced',
  'announce.tunnel_broke_rock': 'announce.tunnel_broke_rock_unplaced',
  'announce.engraving_defaced': 'announce.engraving_defaced_unplaced',
};

/** 08 § Vermin: what the hall's animals caught of one kind this season, and the kinds that did, by content id. */
export interface VerminTaken {
  readonly species: string;
  readonly by: string[];
  n: number;
}

/** 05 § Player-facing behavior: the lines that keep up with a fire while it burns. */
const FIRE_BURNS: ReadonlySet<string> = new Set(['announce.fire_started', 'announce.wildfire.forest', 'announce.wildfire.grass']);

/** 27 § The tale: whether the hall keeps a tale of a raid of its own. */
export function taleTold(readers: ReaderSet, sortieId: unknown): boolean {
  return readers.has('27') && readers.of<SortiesReader>('27').sent().find((s) => s.id === sortieId)?.tale !== undefined;
}

/** Whether the last raid of the hall's own on a place brought anything away: else its people come for their dead alone. */
function causeOf(readers: ReaderSet, place: string): 'cause' | 'cause_dead' | 'cause_seen' {
  const sorties = readers.has('27') ? readers.of<SortiesReader>('27') : undefined;
  const told = sorties?.sent().filter((s) => s.order.place === place && s.told !== undefined && s.order.way !== 'scout').at(-1)?.told;
  if (told === undefined || (told.takings ?? []).length > 0) return 'cause';
  return told.outcome === 'won' || (sorties?.seenPlace(place)?.fewer ?? 0) > 0 ? 'cause_dead' : 'cause_seen';
}

/** Whether the hearth hall has a tile under a roof. */
function hallRoofed(readers: ReaderSet): boolean {
  return readers.has('14') && readers.of<BuildingsReader>('14').hearthHallTiles().some((t) => (readers.map.flagsAt(t) & TileFlag.Outdoor) === 0);
}

export class AnnouncementLog {
  /** The fortress's engagements with a line each while their blows keep coming (presentation state, not saved). */
  private engagements: Engagement[] = [];
  private fights = 0;
  /** Fortress dwarves whose death line named the killer: their `KillRecorded` makes no line. */
  private readonly killsTold = new Set<number>();
  /** One of a caravan's people whose death was told, by id, until its `KillRecorded` names it too. */
  private readonly tradersFallen = new Map<number, string>();
  readonly lines: LogLine[] = [];
  private readonly specs = new Map<string, AnnouncementSpec[]>();
  private readonly seen = new Set<string>();
  /** The open frost line of each plot and crop (`announceFrost`). */
  private readonly frostLines = new Map<string, { line: LogLine; n: number }>();
  /** The day's obsidian line and its count (`announceObsidian`; not saved). */
  private obsidianLine: { line: LogLine; n: number } | null = null;
  /** When each restless dead last traded a blow with one of ours, and the last night on which one had a dwarf in reach was told of (not saved). */
  private readonly restlessBlows = new Map<number, number>();
  private restlessNight = -1;
  /** The season and the walled-in coffins the unburied's alert last spoke of (not saved). */
  private shutCoffins = '';
  /** The last day on which water let in by a dig was told of (not saved). */
  private waterDay = -1;
  private bedDay = -1;
  /** The last sunrise's line of a kind of dead and its count (`announceDawn`; not saved). */
  private dawnLine: { kind: string; line: LogLine; n: number } | null = null;
  /** The open line of what each party escaped with (`announceTheft`). */
  private readonly theftLines = new Map<number, { line: LogLine; stolen: Stolen[] }>();
  /** The line of the feast or the harvest evening that is on, and the count it gives. */
  private evening: { readonly line: LogLine; came: number; readonly hall: number; readonly enough: boolean } | null = null;
  /** The day's line of the dwarves starving behind one thing that shuts them in, by need, walker region and what opens it. */
  private readonly shutTogether = new Map<string, { line: LogLine; day: number; who: Map<EntityId, string> }>();
  /** The day's starving line of each need and the dwarves it names (`announceStarving`). */
  private readonly starving = new Map<string, { line: LogLine; ids: number[]; names: string[]; told: { readonly n: number; readonly tick: number }; dire: string }>();
  /** The once-per-alert lines of sheltering dwarves locked away from their drink or food (`announceShutIn`; not saved). */
  private readonly shutIn = new ShutInWatch();
  /** 16 § Squads, a foe inside the doors: when the log last told of a soldier called from what he was at. */
  private calledTold = -Infinity;
  /** The same for one of theirs who is fought, by the foe's kind, and `post` for a foe near the station (16 § Squads). */
  private readonly ownCalled = new Map<number | 'post', number>();
  /** 18 § The Deep, Behind a shut door: each of the Hollow-born at a door, with the tick at which theirs last stopped the game. */
  private readonly deepAtDoor = new Map<EntityId, number>();
  /** The once-a-season lines of farm plots whose crops the heat has stopped (`announceHeat`; not saved). */
  private heat = new HeatWatch();
  /** The day's line of each kind of news that comes to one dwarf after another (`LOG_CROWDS`) and the dwarves it names (`announceCrowd`; not saved). */
  private readonly crowds = new Map<string, { line: LogLine; ids: number[]; names: string[]; told: { readonly n: number; readonly tick: number } }>();
  /** The day's miserable line, the dwarves it names and the reasons each gave (`announceMiserable`). */
  private miserable: { line: LogLine; ids: number[]; names: string[]; reasons: Reason[][] } | null = null;
  /** The day's line of fortress animals bleeding with no dressing and the animals it names (`announceBleedingAnimal`). */
  private bleeding: { line: LogLine; ids: number[]; names: string[] } | null = null;
  /** The day's burial line, the dead it names and the tomb every burial of it was in ('' for none or several; `announceBuried`). */
  private burials: { line: LogLine; names: string[]; tomb: string } | null = null;
  /** Each crafter's masterworks of the season, by item name in the order first made, and their line (`announceMasterwork`; not saved). */
  private readonly masterworks = new Map<number, { line: LogLine; season: number; items: Map<string, number>; n: number }>();
  /** The last raid's end and who the event says did it, for the hall's line about it (`droveWords`; not saved). */
  private drove: { tick: number; by: Readonly<Record<string, unknown>> } | null = null;
  /** The open line of each announced thought this tick and the dwarves it names (`announceThought`; not saved). */
  /** While what waits for the player is asked for ({@link wants}): the alerts, which are not written then. */
  private collecting: LogLine[] | null = null;
  private readonly thoughtLines = new Map<string, { line: LogLine; tick: number; ids: number[]; names: string[]; thought: string }>();
  /** Where each party's last line put it, for a line that comes after it left the map (a theft, its raid's end; not saved). */
  private readonly partyTiles = new Map<number, TileIndex>();
  /** The day's line of each cavern's monsters and the species it counts, in the order they came (`announceMonster`; not saved). */
  private readonly monsterLines = new Map<string, { line: LogLine; counts: Map<number, number>; tile: TileIndex }>();
  /** The fortress dwarves whose death lines came within the day, by id (`rememberDeath`; not saved). */
  private readonly deaths = new Map<number, DeathRecord>();
  /** The tiles lightning struck lately and the tick of each, until their fire starts (`announceFire`; not saved). */
  private readonly strikes = new Map<TileIndex, number>();
  /** 08 § Player-facing behavior: the dangerous animals told as driven off, each once while the game is open. */
  private readonly drivenOff = new Set<EntityId>();
  /** The stockpiles with no tile free that are not told yet: some tile is only promised to a hauler, or nothing lies outside for want of the room (`announceFilled`; not saved). */
  private readonly filling = new Set<EntityId>();
  /** The wild animals of one kind that arrive in one tick, and their line once they have one (`announceWild`; not saved). */
  private arriving: { species: string; tick: number; n: number; line: LogLine | null } | null = null;
  private readonly voices: Voices;
  /** The standing alerts' templates as patterns (`templateOf`). */
  private readonly templates = new Map<string, RegExp>();

  constructor(
    /** The game's strings, which every line is worded from. */
    readonly strings: Strings,
    private readonly registry: Registry,
    private readonly history: { miasmaAdvised?: boolean; waterFroze?: boolean; cropHarvested?: boolean; verminTaken?: VerminTaken[]; fires?: FireTold[] | null; voices?: VoiceMemory; dire?: DireMemory } = {},
    /** The world's seed: where each world begins in a line's wordings (`voices.ts`). */
    seed: () => string = () => '',
  ) {
    this.voices = new Voices(() => (this.history.voices ??= freshVoices()), seed);
  }

  /** A story line's words: its own, or another of its wordings (24 § Announcements and the log, More than one voice). The line keeps its key. */
  private voiced(key: string, params: Readonly<Record<string, string | number>> = {}, when: readonly string[] = []): string {
    return this.voices.say(key, this.strings.get(key), params, when);
  }

  /**
   * Another fortress, or this one from an earlier save: nothing is told of yet. What was told last is told by its tick, and a tick of
   * the game before may lie years ahead of the clock: until then "once a day" would be never.
   */
  reset(): void {
    this.lines.length = 0;
    this.engagements = [];
    this.obsidianLine = this.dawnLine = this.evening = this.miserable = this.bleeding = this.burials = this.drove = this.arriving = this.awaited = null;
    this.restlessNight = this.waterDay = this.bedDay = -1;
    this.shutCoffins = '';
    this.calledTold = -Infinity;
    this.shutIn.reset();
    this.heat = new HeatWatch();
    for (const told of [this.killsTold, this.tradersFallen, this.seen, this.frostLines, this.restlessBlows, this.theftLines, this.starving, this.shutTogether, this.ownCalled, this.deepAtDoor, this.crowds, this.masterworks,
      this.thoughtLines, this.partyTiles, this.monsterLines, this.deaths, this.strikes, this.drivenOff, this.filling]) told.clear();
  }

  /** Load the rows systems registered (`register.announcement`). */
  register(rows: readonly { type: EventType; spec: AnnouncementSpec }[]): void {
    for (const row of rows) {
      const specs = this.specs.get(row.type) ?? [];
      specs.push(row.spec);
      this.specs.set(row.type, specs);
    }
  }

  private artifactParams(e: Record<string, unknown>, readers: ReaderSet): Record<string, string> {
    const itemId = Number(e['itemId'] ?? 0);
    const item = itemId === 0 ? undefined : readers.entities.get(itemId, C.Item);
    const items = this.registry.table<NamedRow>('items');
    const materials = this.registry.table<NamedRow>('materials');
    const row = item === undefined ? items.byId(String(e['itemType'] ?? '')) : items.byIndex(item.type);
    const material = item === undefined ? materials.byId(String(e['material'] ?? '')) : materials.byIndex(item.material);
    const parts = itemId === 0 || !readers.has('13') ? null : readers.of<ItemsReader>('13').artifactParts(itemId);
    const by = readers.entities.get(Number(e['byId'] ?? 0), C.Creature)?.name;
    return {
      artifact: artifactWords(this.strings, String(e['name'] ?? ''), row, material?.name ?? ''),
      lines: parts === null ? (Array.isArray(e['lines']) ? e['lines'].join(' ') : '') : [...parts.traits, ...(parts.quirk === undefined ? [] : [parts.quirk])].map((p) => p.line).join(' '),
      told: parts?.byOrder === true && standsInRooms(readers, itemId) === null ? ` ${this.strings.get('announce.artifact.told')}` : '',
      from: item?.art?.from === undefined ? this.strings.get('announce.artifact.a_foe') : artifactFrom(this.strings, item.art),
      ...(by === undefined || by === null ? {} : { dwarf: by }),
    };
  }

  specFor(type: string): AnnouncementSpec | undefined {
    const specs = this.specs.get(type);
    return specs?.[specs.length - 1];
  }

  /** The placeholders an event offers: its fields, with ids and indices named through the readers. */
  params(event: GameEvent, readers: ReaderSet): Record<string, string | number> {
    const out: Record<string, string | number> = {};
    for (const [key, value] of Object.entries(event)) {
      if (typeof value === 'string' || typeof value === 'number') out[key] = value;
    }
    const e = event as unknown as Record<string, unknown>;
    const deadId = e['id'];
    // A death or a lost limb names the creature from the event, which carries the name taken when it happened.
    if ((event.type === 'CreatureDied' || event.type === 'LimbLost') && typeof deadId === 'number') {
      const creature = readers.entities.get(deadId, C.Creature);
      const rawName = typeof e['name'] === 'string' && e['name'].length > 0 ? e['name'] : creature?.name;
      const speciesIdx = typeof e['species'] === 'number' ? e['species'] : creature?.species;
      const trader = this.traderWords(e['faction'] ?? creature?.faction, speciesIdx, Array.isArray(e['wornItems']) ? e['wornItems'].length > 0 : readers.entities.has(deadId, C.Equipment));
      if (trader !== null && event.type === 'CreatureDied') this.tradersFallen.set(deadId, trader);
      const formatted = trader ?? this.formatCreatureName(rawName, speciesIdx);
      out['name'] = formatted;
      out['dwarf'] = formatted;
    }
    const trapped = e['creatureId'];
    if (typeof trapped === 'number') {
      const creature = readers.entities.get(trapped, C.Creature);
      if (creature !== undefined) out['species'] = this.registry.table<NamedRow>('creatures').byIndex(creature.species)?.name ?? '';
    }
    if (out['dwarf'] === undefined) {
      for (const key of ['finderId', 'minerId', 'dwarfId', 'thaneId', 'id', 'previousId'] as const) {
        const who = e[key];
        if (typeof who === 'number') {
          const creature = readers.entities.get(who, C.Creature);
          if (creature !== undefined) {
            out['dwarf'] = this.formatCreatureName(creature.name, creature.species);
            break;
          }
        }
      }
    }
    // A spell names its caster and its target (25 § Spells, a firebloom that caught a fortress creature).
    const caster = e['casterId'];
    if (typeof caster === 'number' && caster !== 0) {
      const who = readers.entities.get(caster, C.Creature);
      out['caster'] = this.formatCreatureName(who?.name, who?.species);
      const target = e['targetId'];
      const whom = typeof target === 'number' ? readers.entities.get(target, C.Creature) : undefined;
      out['target'] = this.formatCreatureName(whom?.name, whom?.species);
    }
    // A hunt names its hunter and its prey (09 § Registrations, T-M7-10).
    const hunter = e['hunterId'];
    if (typeof hunter === 'number' && hunter !== 0) {
      const who = readers.entities.get(hunter, C.Creature);
      out['hunter'] = this.formatCreatureName(who?.name, who?.species);
    }
    const prey = e['targetId'];
    if (typeof prey === 'number' && prey !== 0) {
      const species = readers.entities.get(prey, C.Creature)?.species ?? (typeof e['targetSpecies'] === 'number' ? e['targetSpecies'] : undefined);
      out['prey'] = this.formatCreatureName(undefined, species);
      // 09 § Hunting, somebody on the line: whom the hunter would have hit.
      if (event.type === 'HuntAbandoned' && typeof e['inTheWay'] === 'number') out['whom'] = this.creatureLabel(readers, e['inTheWay'], false);
    }
    // A species field, as an index or a content id, reads as the species' name (a creature's, or a
    // plant's for a farm plot's seeds); the event's raw field was copied above, so it is replaced
    // unless a caught creature already named it.
    const speciesOf = e['species'];
    if (!(typeof trapped === 'number' && readers.entities.get(trapped, C.Creature) !== undefined)) {
      const table = this.registry.table<NamedRow>('creatures');
      const plants = this.registry.hasTable('plants') ? this.registry.table<NamedRow>('plants') : null;
      if (typeof speciesOf === 'number') out['species'] = table.byIndex(speciesOf)?.name ?? '';
      else if (typeof speciesOf === 'string') out['species'] = table.byId(speciesOf)?.name ?? plants?.byId(speciesOf)?.name ?? speciesOf.replace(/_/g, ' ');
    }
    // A species with its article, for a line that names one: "An elk has arrived.", "The cage trap has caught a boar.".
    if (typeof out['species'] === 'string' && out['species'] !== '') {
      out['a_species'] = withArticle(this.strings, out['species']);
      out['a_species_cap'] = capitalize(out['a_species']);
    }
    // 08 § Player-facing behavior: a pet by its own name, else as "The cat" ("The cat has adopted Ketil Ironvein.").
    if (event.type === 'PetAdopted' && typeof e['animalId'] === 'number') out['pet'] = capitalize(this.animalWords(e['animalId'], readers));
    // A civilization reads as its name without the article, as the panels write it ("Hillfolk");
    // the strings put "the" before it where the sentence wants one.
    const civ = e['civ'];
    if (typeof civ === 'string' && this.registry.hasTable('civilizations')) {
      const name = this.registry.table<NamedRow>('civilizations').byId(civ)?.name ?? civ;
      // 18 § Arrival and warning: a warning's stands before a noun, "goblin raiders".
      out['civ'] = event.type === 'ThreatWarning' ? civAdjective(this.strings, this.registry, civ) : capitalize(name.replace(/^the /, ''));
    }
    // 20 § Movement step 5: a missile gone astray names whose it was and whom it hit ("a Wildwood merchant").
    if (event.type === 'CaravanHitAstray') {
      out['shooter'] = this.creatureLabel(readers, Number(e['shooterId']), true);
      out['whom'] = this.creatureLabel(readers, Number(e['id']), false);
      const missile = String(e['missile']);
      out['missile'] = missile === 'spell' ? this.strings.get('announce.missile_spell') : itemName(this.registry, this.strings, missile, 1);
    }
    // 20 § Reputation effects: the year's fading, every people in one line: "the Hillfolk and the Mountainhome".
    if (event.type === 'StandingFaded' && Array.isArray(e['civs'])) {
      const table = this.registry.table<NamedRow>('civilizations');
      out['civs'] = listText(this.strings, (e['civs'] as readonly string[]).map((id) => this.strings.get('announce.standing_faded.people', { civ: capitalize((table.byId(id)?.name ?? id).replace(/^the /, '')) })), 'and');
    }
    // 27 § What the hall knows: a far place as the hall may be told of it when the line is drawn.
    if (event.type === 'PlaceLearned' && readers.has('27')) {
      const place = readers.of<SortiesReader>('27').seenPlace(String(e['place']));
      if (place !== undefined) Object.assign(out, { place: placeTitle(this.strings, this.registry, place, true), road: placeRoad(this.strings, place), holders: placeHeldBy(this.strings, this.registry, place), ...(place.said === undefined ? {} : { good: rareWord(this.strings, this.registry, place.said) }) });
    }
    if ((event.type === 'GrudgeWritten' || event.type === 'GrudgeStruck') && readers.has('27')) Object.assign(out, this.grudgeParams(e, readers));
    // 27 § The road and § Coming home: our own raid.
    if (typeof e['sortieId'] === 'number' || ABROAD_LINES.has(event.type)) Object.assign(out, this.sortieParams(e, readers));
    // 19 § Levers: a pull that moved nothing names its lever.
    if (event.type === 'LeverIdle' && typeof e['leverId'] === 'number') out['building'] = buildingName({ readers, registry: this.registry }, e['leverId']);
    // 20 § Movement: a caravan's lines name its depot ("Trade depot #1") and its edge ("west"); so does the goods' return.
    if ((event.type === 'CaravanWaiting' || event.type === 'CaravanAtDepot' || event.type === 'DepotGoodsReturned') && typeof e['depotId'] === 'number') {
      out['depot'] = buildingName({ readers, registry: this.registry }, e['depotId']) || this.strings.get('ui.depot.a_depot');
    }
    // 20 § The session: a caravan leaving with a trade request unserved says why, as the depot's line would.
    if (event.type === 'TradeMissed' && readers.has('10') && readers.has('11')) {
      out['why'] = e['reason'] === 'merchants_down' ? this.strings.get('ui.trade.wait.late_merchants') : tradeWaitFor({ readers, registry: this.registry, strings: this.strings }, 0, Number(e['traderId'] ?? 0), -1, true, Number(e['depotId'] ?? 0));
    }
    const edge = e['edge'];
    if ((event.type === 'CaravanWaiting' || event.type === 'CaravanHeld' || event.type === 'CaravanTurnedBack' || event.type === 'RaidArrived' || event.type === 'BeastArrived') && typeof edge === 'string' && this.strings.has(`ui.edge.${edge}`)) out['edge'] = this.strings.get(`ui.edge.${edge}`);
    // 18 § Arrival and warning: a warning names the edge as a place ("the eastern edge").
    if (event.type === 'ThreatWarning' && typeof edge === 'string' && this.strings.has(`ui.edge.side.${edge}`)) out['edge'] = this.strings.get(`ui.edge.side.${edge}`);
    // 16 § Squads, giving ground: the squad's name, and the foe's kind ("the hill giant").
    if (event.type === 'SquadGaveGround' || event.type === 'SquadGoesForBeast') {
      out['squad'] = readers.entities.get(Number(e['squadId'] ?? 0), C.Squad)?.name ?? '';
      out['foe'] = theCreature(this.strings, this.registry, readers.entities.get(Number(e['targetId'] ?? 0), C.Creature));
      const squad = readers.entities.get(Number(e['squadId'] ?? 0), C.Squad);
      out['help'] = squad === undefined ? '' : groundHelp(readers, this.registry, this.strings, squad, Number(e['targetId'] ?? 0));
    }
    // 16 § Squads, brought in: who carries him, and the door that opens for the two.
    if (event.type === 'CarryInBegan' || event.type === 'CarryInStopped') {
      out['bearer'] = readers.entities.get(Number(e['bearerId'] ?? 0), C.Creature)?.name ?? '';
      out['door'] = buildingName({ readers, registry: this.registry }, Number(e['doorId'] ?? 0));
    }
    if (event.type === 'TrainingIdle' || event.type === 'SquadHoldsStair') out['squad'] = readers.entities.get(Number(e['squadId'] ?? 0), C.Squad)?.name ?? '';
    if (event.type === 'SquadsStoodDown') {
      const ids = Array.isArray(e['squads']) ? e['squads'] as EntityId[] : [];
      Object.assign(out, { n: ids.length, squads: this.squadNames(readers, ids) });
    }
    // 18 § Great beasts: who struck it, and what it ate.
    if (event.type === 'BeastEngaged') {
      const who = readers.entities.get(Number(e['by'] ?? 0), C.Creature);
      out['by'] = capitalize(this.formatCreatureName(who?.name, who?.species));
    }
    // An animal it took was told as it was taken.
    if (event.type === 'BeastFed') out['list'] = beastTookText(this.strings, this.registry, ((e['took'] as readonly BeastTook[] | undefined) ?? []).filter((t) => t.what !== 'animal'));
    // 08 § Habits and § Vermin (T-1566): the kind as a plural, its voice, the place, and the thing.
    if (event.type === 'SentryCalled' || event.type === 'HeraldGathered' || event.type === 'HabitActed' || event.type === 'VerminSeen' || event.type === 'HerdMoved' || event.type === 'HerdPassage' || event.type === 'AnimalLostNerve') {
      Object.assign(out, habitParams({ readers, registry: this.registry, strings: this.strings }, e));
    }
    // A warning words its size band ("a horde") and the day its party comes, as the Coming line does.
    if (event.type === 'ImmigrantsWaiting' && (typeof e['species'] === 'number' || typeof e['species'] === 'string')) out['foes'] = capitalize(huntersText(this.strings, this.registry, e['species'], Number(e['n'])));
    if (event.type === 'ThreatWarning') {
      if (typeof e['sizeBand'] === 'string') out['band'] = sizeWords(this.strings, e['sizeBand']);
      out['when'] = warningWhen(this.strings, readers, e);
      // 18 § The answer: whom it comes for.
      // § What an old hall is worth: what else it comes for.
      // Whom it calls out or what road it lies on comes after the day it comes; a reprisal's reason before it.
      out['aim'] = e['aim'] !== undefined ? ` ${aimWarned(this.strings, this.registry, e).trim()}` : '';
      out['cause'] = e['aim'] !== undefined ? '' : typeof e['cause'] === 'string' ? this.strings.get(`announce.reprisal.${causeOf(readers, e['cause'])}`, { place: placeWords({ readers, registry: this.registry, strings: this.strings }, e['cause']) }) : '';
      // 18 § Party AI, Heard of the gateway (T-1562): somebody else goes ahead of their captain.
      out['heard'] = e['wary'] === true ? this.strings.get('announce.threat_warning.heard') : '';
      // 18 § Siege breakers: ", with trollkin and a ram".
      out['with'] = withWords(this.strings, String(e['kind'] ?? ''), bringing({ ...(Array.isArray(e['breakers']) ? { breakers: e['breakers'] as string[] } : {}), bonecaller: e['bonecaller'] }));
    }
    // 18 § Siege breakers: a broken door or wall by its side of the hearth and its material ("north door (granite)").
    if (event.type === 'DoorBroken' || event.type === 'WallBroken') {
      const kind = event.type === 'WallBroken' ? 'wall' : 'door';
      out['face'] = typeof e['tile'] === 'number' && e['tile'] >= 0 ? faceWords(this.strings, this.registry, readers, e['tile'], kind, String(e['material'] ?? ''))
        : this.strings.get(`ui.breaker.face_${kind}_unplaced`);
    }
    if (event.type === 'RamAtFace') out['face'] = faceWords(this.strings, this.registry, readers, Number(e['tile']), String(e['kind']), String(e['material']));
    // 18 § Siege breakers, the picklock (T-823): the lock by its side of the hearth and its material.
    if (event.type === 'LockPicked' || event.type === 'LockPickHeard') {
      const kind = e['kind'] === 'hatch' ? 'hatch' : 'door';
      out['face'] = typeof e['tile'] === 'number' && e['tile'] >= 0 ? faceWords(this.strings, this.registry, readers, e['tile'], kind, String(e['material'] ?? ''))
        : this.strings.get(`ui.breaker.face_${kind}_unplaced`);
    }
    // 11 § Job steps, *Turned back*: the place, and the hostile where one drove them off.
    if (event.type === 'JobTurnedBack' && typeof e['tile'] === 'number' && e['tile'] >= 0) {
      const by = readers.entities.get(Number(e['hostileId'] ?? 0), C.Creature);
      const kind = by === undefined ? undefined : this.registry.table<NamedRow>('creatures').byIndex(by.species)?.name;
      Object.assign(out, readers.map.unpack(e['tile']), { creature: withArticle(this.strings, kind ?? this.strings.get('ui.creature.unknown')) });
    }
    // 18 § Siege breakers, the powder crew (T-826): its face by its side of the hearth and its material.
    if (POWDER_EVENTS.includes(event.type)) {
      const kind = e['kind'] === 'wall' || e['kind'] === 'rock' || e['kind'] === 'bridge' ? e['kind'] : 'door';
      out['face'] = typeof e['tile'] === 'number' && e['tile'] >= 0 ? faceWords(this.strings, this.registry, readers, e['tile'], kind, String(e['material'] ?? ''))
        : this.strings.get(`ui.breaker.face_${kind}_unplaced`);
      if (event.type === 'PowderMisfired') out['caught'] = String(e['caught'] ?? 0);
    }
    // 18 § Siege breakers, ladders and the catapult: the face by its side of the hearth and its material.
    if (SIEGE_FACE_EVENTS.includes(event.type)) {
      const kind = e['kind'] === 'door' ? 'door' : 'wall';
      out['face'] = typeof e['tile'] === 'number' && e['tile'] >= 0 ? faceWords(this.strings, this.registry, readers, e['tile'], kind, String(e['material'] ?? ''))
        : this.strings.get(`ui.breaker.face_${kind}_unplaced`);
    }
    if (event.type === 'EngineTaken') out['logs'] = String(e['logs'] ?? 0);
    if (event.type === 'AmbushSprung' || event.type === 'RestlessNear') {
      const on = e[event.type === 'AmbushSprung' ? 'onId' : 'targetId'];
      out['who'] = (typeof on === 'number' ? readers.entities.get(on, C.Creature)?.name : undefined) ?? this.strings.get('announce.unknown_dwarf');
      out['place'] = this.zoneWords(readers, e['tile']);
      if (typeof e['tile'] === 'number') Object.assign(out, readers.map.unpack(e['tile']));
    }
    if (event.type === 'WebsHold') Object.assign(out, readers.map.unpack(Number(e['tile'])), { n: capitalize(numberWord(this.strings, Number(e['count']))) });
    if (event.type === 'RestlessRose' && typeof e['tile'] === 'number') {
      out['n'] = capitalize(numberWord(this.strings, Number(e['count'])));
      out['side'] = sideWords(this.strings, readers, e['tile']);
      out['reach'] = RESTLESS_LEASH;
    }
    // 18 § Party AI, Left behind: "Two thieves lie dead under the snow, to the west. Nobody came back for them."
    if (event.type === 'LeftToFrost' && typeof e['tile'] === 'number') {
      const n = Number(e['count']);
      out['who'] = this.strings.get(`announce.left_to_frost.${e['thieves'] === true ? (n === 1 ? 'thief' : 'thieves') : n === 1 ? 'raider' : 'raiders'}`, { n: capitalize(numberWord(this.strings, n)) });
      out['lies'] = this.strings.get(n === 1 ? 'announce.left_to_frost.lies' : 'announce.left_to_frost.lie');
      out['under'] = this.strings.get(e['snow'] === true ? 'announce.left_to_frost.snow' : 'announce.left_to_frost.frost');
      out['side'] = sideWords(this.strings, readers, e['tile']);
    }
    // 18 § Siege breakers, the sapper (T-824): a tunnel by its side of the hearth, and the room it broke into.
    // T-825: the engraving a rockgnaw's driver defaced, by the room it faced, else its side.
    if ((event.type === 'TunnelHeard' || event.type === 'TunnelClose' || event.type === 'TunnelBroke' || event.type === 'EngravingDefaced') && typeof e['tile'] === 'number' && e['tile'] >= 0) {
      out['side'] = sideWords(this.strings, readers, e['tile']);
      const into = event.type === 'EngravingDefaced' ? engravedRoomTile(readers, e['tile']) : e['into'];
      const zone = event.type !== 'TunnelHeard' && typeof into === 'number' && into >= 0 && readers.has('14') ? readers.of<BuildingsReader>('14').zoneAt(into) : 0;
      out['place'] = zone === 0 ? '' : zoneName({ readers, strings: this.strings }, zone);
    }
    // 25 § Spells, Dread: "Steinar Cragaxe runs in dread from a goblin hexer."
    if (event.type === 'PutToFlight') out['foe'] = this.creatureLabel(readers, Number(e['sourceId']), false);
    // 18 § Morale, Nerve: "A goblin warrior has lost its nerve and runs."
    if (event.type === 'HostileFled') {
      const species = typeof speciesOf === 'number' ? speciesOf : readers.entities.get(Number(e['id']), C.Creature)?.species;
      const name = this.formatCreatureName(undefined, species);
      out['raider'] = name.charAt(0).toUpperCase() + name.slice(1);
    }
    // 10 § The Thane's whim: `{whim}` is the whim row's text.
    const whimId = e['whimId'];
    if (whimId !== undefined) {
      const row = typeof whimId === 'string' && this.registry.hasTable('whims') ? this.registry.table<{ id: string; text: string }>('whims').byId(whimId) : undefined;
      out['whim'] = row?.text ?? String(whimId);
      // The wish says how far the fortress is with it: "3 of 20 fine meals in stock", "0 of 1 in place".
      const view = readers.has('10') ? readers.of<DwarvesReader>('10').whim() : null;
      out['progress'] = view?.id === whimId
        ? whimProgressText(this.strings, this.registry, String(whimId), view.have, view.count, view.made === true)
        : whimProgressText(this.strings, this.registry, String(whimId), 0);
      out['how'] = event.type === 'WhimNone' ? whimBackText(this.registry, String(whimId), this.strings, readers) : whimHowText(this.registry, String(whimId), this.strings, readers);
      if (event.type === 'WhimWaiting') out['n'] = Number(e['daysLeft'] ?? 0);
    }
    // 10 § The midwinter feast: how long there is and what is wanting; what it had, and what it was shortest of.
    if (event.type === 'MidwinterOffered') {
      const feast = midwinterOf(readers);
      out['n'] = Number(e['days'] ?? 0);
      out['lacks'] = feast === null ? '' : midwinterLacks(this.strings, feast);
    }
    // 03 § Registrations (T-1637): what there is to see in a cavern as it is seen for the first time.
    if (event.type === 'CavernBreached') out['wonder'] = wonderText(readers, this.strings, e['cavern'], Number(e['tile']));
    // 03 § Discovery, the word at the brink, and the pale metal in a hall that had its word before.
    if (event.type === 'FarShoreSeen') Object.assign(out, farShoreParams(readers, this.registry, this.strings, e));
    if (event.type === 'FarShoreReached') Object.assign(out, farShoreFinds(readers, this.registry, this.strings, e));
    if (event.type === 'OreNoticed') Object.assign(out, oreSignWords(this.registry, this.strings, { material: this.registry.table('materials').index(String(e['material'])), dx: Number(e['dx']), dy: Number(e['dy']), dz: Number(e['dz']), plain: e['plain'] === true, z: readers.map.unpack(Number(e['tile'])).z }));
    if (event.type === 'CavernWord') out['things'] = brinkWords(readers, this.registry, this.strings, Number(e['cavern']), Number(e['tile']), Number(e['vein'] ?? -1));
    // 03 § The lanternwood grove: how many there are to fell or to keep.
    if (event.type === 'GroveSeen') {
      const n = readers.of<TerrainReader>('03').lanternGrove().length;
      out['trees'] = n === 1 ? this.strings.get('announce.grove_seen.last') : this.strings.get('announce.grove_seen.trees', { n: numberWord(this.strings, n) });
    }
    if (event.type === 'DeepsilverWord') out['way'] = paleFrom(readers, this.strings, Number(e['vein']));
    if (event.type === 'MidwinterFeast') out['short'] = e['short'] === '' ? '' : this.strings.get(`announce.midwinter.short.${String(e['short'])}`);
    if (event.type === 'MidwinterFeast') out['who'] = this.feastCame(Number(e['came'] ?? 0), Number(e['hall'] ?? 0), e['grade'] === 'great') + this.feastWatch(readers, e);
    // 10 § The harvest evening: what it asks, what came in, how it is kept, and what is told there.
    if (/^Harvest/.test(event.type)) Object.assign(out, harvestParams({ readers, registry: this.registry, strings: this.strings, voice: (key, words) => this.voiced(key, words) }, e));
    if (event.type === 'HarvestEvening') out['who'] = this.feastCame(Number(e['came'] ?? 0), Number(e['hall'] ?? 0), false) + this.feastWatch(readers, e);
    // 10 § Titles: a title reads by its name ("is now the Thane"); the line of a title taken away names who held it.
    if (event.type === 'TitleAssigned' && typeof e['title'] === 'string' && this.strings.has(`ui.title.${e['title']}`)) out['title'] = this.strings.get(`ui.title.${e['title']}`);
    const skill = e['skill'];
    if (typeof skill === 'string' && this.registry.hasTable('skills')) {
      out['skill'] = this.registry.table<NamedRow>('skills').byId(skill)?.name ?? skill;
    }
    // 10 § Skills: a master is named by what they do, not by the skill.
    if (event.type === 'LegendaryReached' && typeof skill === 'string') {
      const row = this.registry.table<{ id: string; name: string; profession: string | null; military: string | null }>('skills').byId(skill);
      out['who'] = (row?.military ?? row?.profession ?? row?.name ?? skill).toLowerCase();
      if ((row?.military ?? null) !== null) out['who'] = withArticle(this.strings, String(out['who']));
    }
    if (event.type === 'FortressShutOut' && Array.isArray(e['doors'])) {
      out['doors'] = (e['doors'] as number[]).map((door) => buildingName({ readers, registry: this.registry }, door)).join(', ');
    }
    if ((event.type === 'WorkshopBlocked' || event.type === 'WorkOrderSkipped') && typeof e['workshopId'] === 'number') {
      out['workshop'] = buildingName({ readers, registry: this.registry }, e['workshopId']);
      out['input'] = typeof e['input'] === 'string' ? inputNamed({ readers, registry: this.registry, strings: this.strings }, e['input'], recipesTaking(readers, e['workshopId'], e['input'], e['recipeId'])) : this.strings.get('ui.workshop.input_unspecified');
      // T-1443: an input the recipe takes only of some materials is named with the property, and with
      // the units of the item that do not have it: "no brewable plant (98 plants, none brewable)".
      if (event.type === 'WorkshopBlocked' && e['reason'] === 'missing_input' && typeof e['input'] === 'string') {
        const named = propertyInputName({ readers, registry: this.registry, strings: this.strings }, e['workshopId'], e['input']);
        if (named !== null) out['input'] = named;
      }
      if (typeof e['input'] === 'string' && takesFlux(readers, e['workshopId'], e['input'], e['recipeId'])) out['input'] = this.strings.get('ui.orders.input.flux');
    }
    // 12 § Studies: a study done names the workshop it opens, or its recipes, and where it was done;
    // a workshop brought names the workshop with its article.
    if (event.type === 'StudyCompleted' || event.type === 'WorkshopBrought') {
      const buildings = this.registry.table<NamedRow>('buildings');
      const typeName = (type: unknown): string => typeof type === 'string' ? (buildings.byId(type)?.name ?? type.replace(/_/g, ' ')).toLowerCase() : '';
      if (event.type === 'WorkshopBrought') {
        out['workshop'] = withArticle(this.strings, typeName(e['workshopType']));
        out['skill'] = String(out['skill'] ?? '').toLowerCase();
      } else {
        const study = this.registry.hasTable('studies')
          ? this.registry.table<{ id: string; name: string; at: string; recipes?: readonly string[] }>('studies').byId(String(e['studyId'])) : undefined;
        const recipes = this.registry.table<NamedRow>('recipes');
        out['workshop'] = typeName(e['workshopType']);
        out['can'] = canBuildText({ readers, registry: this.registry, strings: this.strings }, String(e['workshopType'] ?? ''));
        // A study this content does not hold (an old save's, a test's) still reads as a sentence.
        out['host'] = typeName(study?.at) || 'workshop';
        out['study'] = study?.name ?? String(e['studyId'] ?? '').replace(/_/g, ' ');
        out['recipes'] = (study?.recipes ?? []).map((id) => (recipes.byId(id)?.name ?? id).toLowerCase()).join(', ') || String(out['study']);
      }
    }
    // 12 § Registrations: a skipped order is named by its recipe ("its make steel order").
    const recipeId = e['recipeId'];
    if (event.type === 'WorkOrderSkipped' && (typeof recipeId === 'string' || typeof recipeId === 'number')) {
      const name = readers.has('12') ? readers.of<WorkshopsReader>('12').recipe(recipeId)?.name : undefined;
      out['recipe'] = name === undefined ? String(recipeId).replace(/_/g, ' ') : name.charAt(0).toLowerCase() + name.slice(1);
    }
    // 18 § Player-facing behavior: a breach names its place ("Cavern 2 is open at (2,14,z13)."), as
    // does a vein seen and not dug (03 § Discovery: "Deepsilver has been seen at (20,21,z4)."), and the revenant's skull, his rising and his axe.
    if ((event.type === 'CavernBreached' || event.type === 'CavernOpened' || event.type === 'CavernHallSeen' || event.type === 'FarShoreSeen' || event.type === 'GroveLit' || event.type === 'VaultFound' || event.type === 'VaultCarvingRead' || event.type === 'VaultOpened' || event.type === 'VeinFound' || event.type === 'WaterStruck' || event.type === 'WaterOverhead' || event.type === 'MagmaLoose' || REVENANT_PLACED.has(event.type)) && typeof e['tile'] === 'number' && e['tile'] >= 0) {
      const at = readers.map.unpack(e['tile']);
      out['x'] = at.x;
      out['y'] = at.y;
      out['z'] = at.z;
    }
    // 03 § Blasting: a charge's, a blast's and spoiled powder's lines name their place, and the powder's carrier.
    if (BLAST_UNPLACED[event.type] !== undefined) {
      if (typeof e['tile'] === 'number' && e['tile'] >= 0) Object.assign(out, readers.map.unpack(e['tile']));
      if (typeof e['carrierId'] === 'number') {
        out['carrier'] = this.formatCreatureName(String(e['carrierName'] ?? ''), Number(e['carrierSpecies'] ?? 0));
        const powder = this.registry.table<NamedRow>('items').byIndex(Number(e['powder'] ?? 0))?.name.toLowerCase();
        if (powder === undefined) delete out['powder'];
        else out['powder'] = powder;
      }
    }
    // 25 § Hexers, The bone-caller: a raising and a risen's fall name the body and the place.
    if (RISEN_PLACED[event.type] === true && typeof e['tile'] === 'number' && e['tile'] >= 0) {
      Object.assign(out, readers.map.unpack(e['tile']));
      out['body'] = this.registry.table<NamedRow>('creatures').byIndex(Number(e['fromSpecies'] ?? 0))?.name ?? this.strings.get('ui.creature.unknown');
    }
    // 03 § Sealed vaults: a king's tomb's relic by its material and type ("deepsilver warhammer").
    if (event.type === 'VaultOpened' && typeof e['relicType'] === 'string') {
      const material = this.registry.table<NamedRow>('materials').byId(String(e['relicMaterial'] ?? ''))?.name ?? '';
      out['relicItem'] = materialItemName(material, this.registry.table<NamedRow>('items').byId(e['relicType']) ?? { name: '' });
    }
    if (event.type === 'VaultOpened') Object.assign(out, vaultHolds(readers, this.registry, this.strings, Number(e['vault'])));
    if (event.type === 'VaultEntered') Object.assign(out, vaultTaken(readers, this.registry, this.strings, e));
    // 18 § Mist nights: the mere's lines by their place, the bog bodies that lie out, what came up with one, the count.
    if (event.type === 'MistGathering' || event.type === 'BogBodySurfaced') Object.assign(out, readers.map.unpack(Number(e['tile'])));
    if (event.type === 'MistGathering') {
      const places = ((e['bodies'] as readonly { tile: TileIndex }[] | undefined) ?? []).filter((b) => b.tile >= 0)
        .map((b) => this.strings.get('announce.mist.gathering.place', { ...readers.map.unpack(b.tile) }));
      out['bodies'] = places.length === 0 ? ''
        : this.strings.get(places.length === 1 ? 'announce.mist.gathering.body' : 'announce.mist.gathering.bodies', { places: listText(this.strings, places, 'and') }) + coffinLack(readers, this.strings);
    }
    if (event.type === 'BogBodySurfaced') out['coffin'] = coffinLack(readers, this.strings);
    const found = event.type === 'BogBodySurfaced' && typeof e['findType'] === 'string' ? this.registry.table<NamedRow>('items').byId(e['findType']) : undefined;
    if (found !== undefined) {
      const material = this.registry.table<NamedRow>('materials').byId(String(e['findMaterial'] ?? ''))?.name ?? '';
      out['find'] = withArticle(this.strings, materialItemName(material, found).toLowerCase());
    }
    if (event.type === 'RemainsBuried') {
      const mist = readers.has('18') ? readers.of<{ mist?(): { buried: number; total: number } | null }>('18').mist?.() ?? null : null;
      out['buried'] = mist?.buried ?? 1;
      out['total'] = mist?.total ?? 1;
    }
    if (event.type === 'IceMelted') out['place'] = this.icePlace(readers, (e['tiles'] as readonly TileIndex[] | undefined) ?? []);
    // 08 § Pastures and feeding, *Breaking out*: the grazers by their plural, and the pasture they left.
    if (event.type === 'PastureBrokenOut') {
      out['pasture'] = zoneName({ readers, strings: this.strings }, Number(e['zoneId'])) || this.strings.get('ui.zone.type.pasture');
      out['animals'] = speciesPlural(this.registry.table<NamedRow & { plural?: string }>('creatures').byIndex(Number(e['species'] ?? 0)));
    }
    // 14 § Rooms: which room, by its zone's name ("Hearth hall #1").
    if (event.type === 'RoomQualityChanged') out['room'] = zoneName({ readers, strings: this.strings }, Number(e['zoneId'])) || this.strings.get('ui.room.unnamed');
    if (event.type === 'PlotNeedsSeeds') out['plot'] = zoneName({ readers, strings: this.strings }, Number(e['zoneId'])) || this.strings.get('ui.zone.type.farm_plot');
    // A workshop waiting for an empty container names the container class (12 § Operation 3).
    if (event.type === 'WorkshopBlocked' && typeof e['container'] === 'string') out['container'] = itemName(this.registry, this.strings, e['container']);
    // 13 § Artifacts: "Stormfell, a bronze great axe", what it does, whose it was and who took it up.
    if (event.type === 'RequestMisread') {
      const n = Number(e['count']);
      const id = String(e['itemType']);
      const words = this.strings.get('announce.request_misread.words').split(',');
      const many = words[n - 4] ?? String(n);
      const beasts = this.registry.table<{ id: string; name: string; plural?: string }>('creatures');
      const type = this.registry.table<{ id: string; name: string; plural?: string; category?: string }>('items').byId(id);
      const material = this.registry.table<{ id: string; name: string }>('materials').byId(String(e['material']))?.name ?? '';
      Object.assign(out, { n, many, manyBig: capitalize(many), goods: type === undefined ? speciesPlural(beasts.byId(id)) : materialItemName(material, type, n) });
    }
    if (event.type === 'TreasureTaken') Object.assign(out, treasureTaken(readers, this.registry, this.strings, e));
    if (event.type === 'ArtifactGained' || event.type === 'ArtifactLost' || event.type === 'TraderArtifactShown' || event.type === 'CaptainArtifactWarned' || event.type === 'BearerSet') Object.assign(out, this.artifactParams(e, readers));
    if (event.type === 'BearerSet') {
      out['dwarf'] = String(e['bearer'] ?? '');
      if (typeof e['tile'] === 'number' && e['tile'] >= 0) Object.assign(out, readers.map.unpack(e['tile']));
    }
    const crafter = e['crafterId'];
    if (typeof crafter === 'number') out['crafter'] = readers.entities.get(crafter, C.Creature)?.name ?? '';
    // An engraved masterwork's place: the zone its tile lies in ("Hearth hall #1"), or none.
    if (event.type === 'MasterworkCreated' && typeof e['tile'] === 'number') {
      const zone = readers.has('14') ? readers.of<BuildingsReader>('14').zoneAt(e['tile']) : 0;
      out['place'] = zone === 0 ? '' : zoneName({ readers, strings: this.strings }, zone);
    }
    // 15 § Sulks: a tantrum names the piece it smashes ("a chair") and the room it stood in ("Hearth hall #1").
    const piece = sulkPiece(event, readers);
    if (piece !== null) {
      const row = this.registry.table<NamedRow>('buildings').byId(piece.typeId);
      out['piece'] = withArticle(this.strings, (row?.name ?? piece.typeId.replace(/_/g, ' ')).toLowerCase());
      const zone = readers.of<BuildingsReader>('14').zoneAt(piece.tile);
      out['place'] = zone === 0 ? '' : zoneName({ readers, strings: this.strings }, zone);
    }
    const smith = e['smithId'];
    if (typeof smith === 'number') out['smith'] = readers.entities.get(smith, C.Creature)?.name ?? '';
    const itemId = e['itemId'];
    if (typeof itemId === 'number') {
      const item = readers.entities.get(itemId, C.Item);
      if (item !== undefined) out['item'] = this.registry.table<NamedRow>('items').byIndex(item.type)?.name ?? '';
      // A set stone names the whole item with its suffix: "steel axe of embers".
      if (item !== undefined && event.type === 'StoneSet') {
        const material = this.registry.table<NamedRow>('materials').byIndex(item.material)?.name ?? '';
        const type = this.registry.table<NamedRow>('items').byIndex(item.type);
        out['item'] = enchantedName(readers, itemId, materialItemName(material, type ?? { name: '' }));
      }
    }
    const tier = e['tier'];
    if (typeof tier === 'number' && this.registry.hasTable('roomTiers')) {
      const tiers = this.registry.table<{ id: string; tier: number }>('roomTiers');
      out['tierName'] = tiers.ids().find((id) => tiers.byId(id)?.tier === tier) ?? String(tier);
    }
    const material = e['material'];
    if (typeof material === 'number' || typeof material === 'string') {
      const table = this.registry.table<NamedRow>('materials');
      const row = typeof material === 'number' ? materialByIndex(table, material) : table.byId(material);
      out['material'] = row?.name ?? String(material);
    }
    const thoughtId = e['thoughtId'];
    if (typeof thoughtId === 'string' && this.registry.hasTable('thoughts')) {
      const thoughtRow = this.registry.table<{ id: string; text?: string }>('thoughts').byId(thoughtId);
      // A thought's detail fills its text's word: "The old king's {relic} is ours now." (15 § Likes).
      const detail = e['detail'];
      if (thoughtRow?.text !== undefined) out['thought'] = typeof detail === 'string' ? thoughtRow.text.replace(/\{[a-z]+\}/, detail) : thoughtRow.text;
    }
    // 16 § Ranged resolution, A missile gone astray: what one of ours was shot with by mistake.
    if (event.type === 'AttackResolved' && wentAstray(readers.entities, event)) out['missile'] = missileWord(this.strings, this.registry, missileOf(readers.entities, this.registry, e['attackerId'] as EntityId));
    if (typeof e['mistake'] === 'string') out['missile'] = missileWord(this.strings, this.registry, e['mistake']);
    // A creature with a name of its own by that name (a blow by its first word: "Halvar hits a
    // goblin archer"), any other by its species with an article, never its content id; one that is
    // gone by the time the line is drawn is "a creature".
    const short = event.type === 'AttackResolved';
    const attackerId = e['attackerId'] ?? e['attacker'];
    if (typeof attackerId === 'number' && attackerId !== 0) out['attacker'] = this.creatureLabel(readers, attackerId, short);
    const defenderId = e['defenderId'] ?? e['defender'];
    if (typeof defenderId === 'number' && defenderId !== 0) out['defender'] = this.creatureLabel(readers, defenderId, short);
    const killerId = e['killerId'];
    if (event.type === 'KillRecorded') {
      // The event carries the names taken when the victim died; the creatures may be gone by now.
      const named = (name: unknown, species: unknown): string => this.formatCreatureName(typeof name === 'string' ? name : undefined, typeof species === 'number' ? species : undefined);
      // A trap is a building, named as what it is: "a stone-fall trap".
      const trap = typeof e['killerName'] === 'string' && readers.entities.get(Number(killerId ?? 0) as EntityId, C.Building) !== undefined ? killerWords(this.strings, this.registry, e['killerName'], undefined) : '';
      out['killer'] = this.traderOf(readers, Number(killerId ?? 0)) ?? (trap === '' ? named(e['killerName'], e['killerSpecies']) : trap);
      out['victim'] = this.tradersFallen.get(Number(e['victimId'] ?? 0)) ?? named(e['victimName'], e['victimSpecies']);
      this.tradersFallen.delete(Number(e['victimId'] ?? 0));
      return out;
    }
    if ((event.type === 'CreatureDied' || event.type === 'RevenantFell' || event.type === 'GraveWalkerGone') && typeof killerId === 'number' && killerId !== 0) {
      // A death names its killer from the event, which carries the name taken when it happened ("a boar", a trap by its building).
      const creature = readers.entities.get(killerId, C.Creature);
      const name = typeof e['killerName'] === 'string' && e['killerName'].length > 0 ? e['killerName'] : creature?.name;
      const species = typeof e['killerSpecies'] === 'number' ? e['killerSpecies'] : creature?.species;
      out['killer'] = killerWords(this.strings, this.registry, name, species);
    } else if (typeof killerId === 'number' && killerId !== 0) {
      out['killer'] = this.creatureLabel(readers, killerId, false);
    }
    // §4.5: a reason code reads as words ("No immigrants this season: hall spirit must
    // reach 55 (now 38, Unhappy)", "…fallen: they were offered wooden goods"); a stockpile by name.
    if (event.type === 'ImmigrationSkipped' || event.type === 'ReputationChanged') {
      const reason = String(e['reason'] ?? '');
      // The spirit as it was at the skip (21): the hour's mood may have moved it since.
      const spirit = typeof e['spirit'] === 'number' ? e['spirit'] : readers.has('15') ? Math.floor(readers.of<MoraleReader>('15').hallSpirit()) : 0;
      const spiritWords = { min: Number(e['asked'] ?? IMMIGRATION_SPIRIT_MIN), spirit, tier: moodTierName(this.strings, tierOf(spirit)) };
      const keyOf = (code: string): string => event.type === 'ImmigrationSkipped' ? `announce.immigration_skipped.reason.${code}` : `announce.reputation_changed.reason.${code}`;
      // A wealth skip names the fortress's wealth and the bar the wave asked (21 § Player-facing behavior).
      const figures = { wealth: markFigure(Number(e['wealth'] ?? 0)), need: markFigure(Number(e['need'] ?? 0)),
        cap: readers.has('21') ? readers.of<ImmigrationReader>('21').cap() : 0 };
      // The dead that linger are part of a low spirit (10 § The lingering): the line names them.
      const dead = reason === 'spirit' && event.type === 'ImmigrationSkipped' ? deadNames(readers, this.strings) : '';
      if (dead !== '') out['reason'] = this.strings.get(keyOf('spirit_dead'), { ...spiritWords, dead });
      // A mark that was met and nobody came: the line says that it was met (21 § Player-facing behavior).
      else if (reason === 'luck' && typeof e['need'] === 'number') out['reason'] = this.strings.get(keyOf('luck_met'), figures);
      else out['reason'] = this.strings.has(keyOf(reason)) ? this.strings.get(keyOf(reason), { ...spiritWords, ...figures }) : this.strings.get(keyOf('other'));
    }
    if (event.type === 'StockpileFull' && typeof deadId === 'number') out['zone'] = stockpileName({ readers, strings: this.strings }, deadId) || this.strings.get('ui.zone.type.stockpile');
    // 16 § Combat log: a civilian that gives up a fight it cannot win names the foe it leaves (10 § Behavior selection).
    const hostileId = e['hostileId'];
    if (event.type === 'FightGivenUp' && typeof hostileId === 'number') out['foe'] = this.creatureLabel(readers, hostileId, false);
    const victimId = e['victimId'];
    if (typeof victimId === 'number' && victimId !== 0) out['victim'] = this.creatureLabel(readers, victimId, false);
    return out;
  }

  /** 10 § The Thane's whim: the line of a wish met by what was just made, or null when it is gone already. */
  private whimMetKey(e: Record<string, unknown>, readers: ReaderSet, params: Record<string, string | number>): string | null {
    const item = readers.entities.get(Number(e['itemId']), C.Item);
    const maker = readers.entities.get(Number(e['byId'] ?? 0), C.Creature)?.name;
    if (item === undefined || maker === undefined) return null;
    if (e['byId'] === e['thaneId']) { params['item'] = finePiece(this.registry, item, this.strings); return 'announce.thane_whim_met_own'; }
    params['maker'] = maker.split(' ')[0] as string;
    params['item'] = qualityNamed(this.strings, item.quality, this.registry.table<NamedRow>('items').byIndex(item.type)?.name.toLowerCase() ?? '');
    // A Thane away with a raid has seen nothing of it.
    const away = readers.has('10') && readers.of<DwarvesReader>('10').away().includes(Number(e['thaneId']));
    return away ? 'announce.thane_whim_met_away' : 'announce.thane_whim_met_made';
  }

  /**
   * 08 § Player-facing behavior: a starving animal by its own name or as "The cow", and, on a pasture
   * whose grass feeds fewer grazers than it holds, that pasture and its count ("The cow is starving:
   * Pasture #1 feeds 0 of 6 grazers."). Sets `{animal}` (and the pasture's placeholders) in `params`.
   */
  /**
   * 09 § Hunting: the `no_ammo` alert with where the launcher's ammunition lies, "… and can fetch none:
   * 32 bolts loose on the ground, none in a stockpile."; null (the plain line) when the fortress has
   * none of it but what others carry.
   */
  private huntAmmoKey(hunter: EntityId, readers: ReaderSet, params: Record<string, string | number>): string | null {
    const where = huntAmmo(readers, this.registry, hunter);
    if (where === null) return null;
    // Named, since the stock bar's Ammo counts bolts, arrows and stones together.
    params['ammo'] = itemName(this.registry, this.strings, where.ammo, 2);
    if (where.loose + where.stocked === 0) return 'announce.hunt_no_ammo_named';
    params['loose'] = `${where.loose} ${itemName(this.registry, this.strings, where.ammo, where.loose)}`;
    params['stocked'] = `${where.stocked} ${itemName(this.registry, this.strings, where.ammo, where.stocked)}`;
    return where.stocked === 0 ? 'announce.hunt_no_ammo_loose' : where.loose === 0 ? 'announce.hunt_no_ammo_stocked' : 'announce.hunt_no_ammo_both';
  }

  private animalStarvingKey(id: unknown, readers: ReaderSet, params: Record<string, string | number>): string {
    const creature = typeof id === 'number' ? readers.entities.get(id, C.Creature) : undefined;
    const row = creature === undefined ? undefined : this.registry.table<NamedRow>('creatures').byIndex(creature.species);
    const own = creature !== undefined && creature.name !== '' && creature.name !== row?.name && creature.name !== row?.id;
    params['animal'] = own ? creature.name : capitalize(this.strings.get('ui.creature.the_species', { species: row?.name ?? this.strings.get('ui.creature.unknown_animal') }));
    const pasture = typeof id === 'number' && readers.has('08') ? readers.of<AnimalsReader>('08').pastureOf(id) : 0;
    // One still in its crate finds no grass anywhere: the line says where it sits, and what lets it out.
    const shut = typeof id === 'number' ? shutInOf(readers, id) : null;
    if (shut !== null) {
      params['where'] = this.strings.get(shut.kind === 'cage' ? 'announce.animal_starving.in_cage' : shut.atDepot ? 'announce.animal_starving.in_crate_depot' : 'announce.animal_starving.in_crate');
      // T-1792: with no pasture drawn there is none to give, and [n] [p] offers nothing.
      if (pasture === 0 && (!readers.has('14') || readers.of<BuildingsReader>('14').zonesOfType('pasture').length === 0)) return 'announce.animal_starving.shut_none';
      return pasture === 0 ? 'announce.animal_starving.shut' : 'announce.animal_starving.shut_waits';
    }
    const feed = pasture === 0 ? null : pastureFeed(readers, pasture);
    // A pasture with grass to spare is named, so the player can move the herd there; not while a beast would take it (18).
    const hunted = readers.has('18') && readers.of<ThreatsReader>('18').beastAfterHerd?.() === true;
    const spare = hunted ? null : sparePasture(readers, pasture);
    if (spare !== null) {
      params['spare'] = zoneName({ readers, strings: this.strings }, spare.zoneId);
      params['grass'] = spare.grass;
    }
    if (feed === null || !overGrazed(feed)) return spare === null ? 'announce.animal_starving' : 'announce.animal_starving.spare';
    params['pasture'] = zoneName({ readers, strings: this.strings }, pasture);
    params['fed'] = feed.supported;
    params['n'] = feed.grazers;
    return spare === null ? 'announce.animal_starving.pasture' : 'announce.animal_starving.pasture_spare';
  }

  /** A creature in a line: {@link creatureWords}, its own name's first word when `short`, "a creature" when it is gone; a trap that strikes by its building ("a weapon trap"). */
  private creatureLabel(readers: ReaderSet, id: number, short: boolean): string {
    const creature = readers.entities.get(id, C.Creature);
    if (creature === undefined) {
      const type = readers.entities.get(id, C.Building)?.type;
      const trap = type === undefined ? undefined : this.registry.table<NamedRow>('buildings').byIndex(type)?.name;
      return trap === undefined ? creatureWords(this.strings, this.registry, undefined, undefined) : killerWords(this.strings, this.registry, trap, undefined);
    }
    const words = this.traderOf(readers, id) ?? creatureWords(this.strings, this.registry, creature.name, creature.species);
    if (short && isRisenDwarf(this.registry, creature)) return creatureWords(this.strings, this.registry, creature.name.split(' ')[0], creature.species);
    return short && words === creature.name ? words.split(' ')[0] ?? words : words;
  }

  /**
   * `IceMelted`'s `{place}` (05 § Ice constructions): the zone on or beside the first melted tile
   * ("Stockpile #2"), else "the surface" for ice that stood outdoors, else "the halls".
   */
  private icePlace(readers: ReaderSet, tiles: readonly TileIndex[]): string {
    const first = tiles[0];
    const map = readers.map;
    if (first === undefined || first < 0 || first >= map.w * map.h * map.d) return this.strings.get('announce.ice_melted.place.halls');
    if (readers.has('14')) {
      const zones = readers.of<BuildingsReader>('14');
      const { x, y, z } = map.unpack(first);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          if (!map.inBounds(x + dx, y + dy, z)) continue;
          const zone = zones.zoneAt(map.index(x + dx, y + dy, z));
          if (zone !== 0) return zoneName({ readers, strings: this.strings }, zone);
        }
      }
    }
    // The melted tile is open now: outdoors when the sky reaches it.
    return map.isOutdoor(first)
      ? this.strings.get('announce.ice_melted.place.surface')
      : this.strings.get('announce.ice_melted.place.halls');
  }

  /**
   * 17 § Registrations: a death's line by its cause (`announce.died.<cause>`): "has bled to death",
   * "has starved to death", "has been killed by a boar"; a blow with no killer known "has died of
   * wounds". A cause with no line of its own keeps the plain "has died." (null).
   */
  private deathKey(cause: unknown, killer: unknown, untreated?: unknown): string | null {
    return deathLineKey(this.strings, cause, killer, untreated);
  }

  /** 27 § The grudge book: the lines written or struck, in a few words each, and the place. */
  private grudgeParams(e: Record<string, unknown>, readers: ReaderSet): Record<string, string | number> {
    const words = { readers, registry: this.registry, strings: this.strings };
    const sorties = readers.of<SortiesReader>('27');
    const place = sorties.seenPlace(String(e['place']));
    const ids = Array.isArray(e['lines']) ? (e['lines'] as readonly number[]) : [];
    const lines = sorties.grudges().filter((l) => ids.includes(l.id)).reverse();
    // Of a line that stays open, what came home this minute.
    const some = sorties.grudges().filter((l) => l.place === e['place'] && l.closed === undefined).flatMap((l) => (l.things ?? []).filter((t) => t.home === readers.calendar.tick));
    return {
      place: place === undefined ? this.strings.get('ui.sorties.somewhere') : placeCalled(this.strings, this.registry, place),
      n: Math.max(1, ids.length),
      what: e['how'] === 'struck' ? struckText(words, lines) : e['how'] === 'some' ? thingsText(this.strings, this.registry, some).text
        : e['how'] === 'sold' ? listText(this.strings, lines.map((l) => grudgeSubject(words, l).text), 'and')
          : writtenText(words, lines, readers.calendar.tick),
    };
  }

  /** Whether those of an order go only to look. */
  private isScouting(readers: ReaderSet, sortieId: unknown): boolean {
    return readers.has('27') && readers.of<SortiesReader>('27').sent().find((s) => s.id === sortieId)?.order.way === 'scout';
  }

  /** 27 § Coming home: the place by what the hall calls it, who went or fell by name, and the day they are looked for. */
  private sortieParams(e: Record<string, unknown>, readers: ReaderSet): Record<string, string | number> {
    const out: Record<string, string | number> = {};
    const place = readers.has('27') ? readers.of<SortiesReader>('27').seenPlace(String(e['place'])) : undefined;
    out['place'] = place === undefined ? '' : placeCalled(this.strings, this.registry, place);
    const ids = (key: string): readonly number[] => (Array.isArray(e[key]) ? (e[key] as readonly number[]) : []);
    const names = (list: readonly number[]): string => listText(this.strings, list.map((id) => readers.entities.get(id, C.Creature)?.name ?? '').filter((n) => n !== ''), 'and');
    const told = (key: 'hurt' | 'dead' | 'taken'): string => (ids(key).length === 0 ? '' : this.strings.get(`announce.sortie.${key}`, { names: names(ids(key)) }));
    out['n'] = ids('dwarves').length;
    const words = { readers, registry: this.registry, strings: this.strings };
    if (e['type'] === 'SortieMustering') out['where'] = musterPlace(words);
    if (e['type'] === 'SortieCancelled' || e['type'] === 'SortieShort') {
      out['raid'] = this.strings.get(`announce.sortie.${this.isScouting(readers, e['sortieId']) ? 'scouting' : 'raid'}`, { place: out['place'] });
      out['raidBig'] = capitalize(out['raid']);
    }
    if (e['type'] === 'SortieLeft') {
      const stayed = ids('stayed');
      const dwarves = stayed.filter((id) => readers.entities.has(id, C.Attributes)).length;
      out['party'] = dwarves === 0 ? this.strings.get('announce.sortie.party', { n: Number(out['n']) }) : this.strings.get('announce.sortie.party_of', { n: Number(out['n']), of: Number(out['n']) + dwarves });
      out['stayed'] = stayed.length === 0 ? '' : this.strings.get('announce.sortie.stayed', { names: calledNames(words, stayed, Infinity) });
    }
    if (Array.isArray(e['missing'])) {
      out['missing'] = capitalize(calledNames(words, ids('missing')));
      if (e['type'] === 'SortieShort') out['n'] = ids('missing').length;
    }
    out['names'] = names(ids('dwarves'));
    out['hurt'] = told('hurt');
    out['dead'] = told('dead');
    // A lost raid's dead are gone from the hall when the word is read: it brings their names.
    if (e['type'] === 'SortieLost' && ids('dead').length > 0) {
      const fallen = Array.isArray(e['names']) ? (e['names'] as readonly string[]) : [];
      out['dead'] = fallen.length === 0 ? this.strings.get('announce.sortie.dead_unknown') : this.strings.get('announce.sortie.dead', { names: listText(this.strings, fallen, 'and') });
    }
    out['taken'] = told('taken');
    if (typeof e['lie'] === 'number') out['lie'] = e['lie'];
    out['home'] = ids('home').length;
    if (Array.isArray(e['graves'])) out['n'] = e['graves'].length;
    // 18 § What a grave wants back: what it comes for, and what it has.
    const own = (e['type'] === 'GraveWalkerCame' ? e['goods'] : e['type'] === 'GraveWalkerGone' ? e['took'] : undefined) as readonly { readonly type: string; readonly material: string }[] | undefined;
    if (own !== undefined) out['goods'] = listText(this.strings, own.map((g) => placeGoodText(this.strings, this.registry, { what: 'item', good: g.type, material: g.material, count: 1 }, true)), 'and');
    if (Array.isArray(e['takings'])) {
      const takings = e['takings'] as readonly PocketTaking[];
      out['takings'] = takings.length > 0 ? this.strings.get('announce.sortie.takings', { goods: takingsText(this.strings, this.registry, takings), worth: takingsWorth(this.registry, takings).toLocaleString('en-US') })
        : Number(e['ours'] ?? 0) > 0 ? this.strings.get('announce.sortie.what_was_ours') : e['outcome'] === 'looked' || e['outcome'] === 'turned_back' ? '' : this.strings.get('announce.sortie.no_takings');
    }
    // 27 § The tale: the line of a party's return offers it; when somebody died the game has stopped, and the line says how to go on.
    if (e['type'] === 'SortieReturned') out['tale'] = !taleTold(readers, e['sortieId']) ? '' : this.strings.get(ids('dead').length > 0 ? 'announce.sortie.home_tale_dead' : 'announce.sortie.home_tale');
    out['beasts'] = ids('beasts').length === 0 ? '' : this.strings.get('announce.sortie.beasts', { n: ids('beasts').length });
    if (typeof e['dueTick'] === 'number') out['date'] = dayWords(e['dueTick']);
    if (typeof e['dwarfId'] === 'number') out['name'] = names([e['dwarfId']]);
    if (typeof e['days'] === 'number') out['days'] = e['days'];
    if (place?.people !== undefined) out['folk'] = capitalize(this.registry.table<NamedRow>('civilizations').byId(place.people)?.name ?? '');
    if (typeof e['kept'] === 'string') {
      const his = this.strings.get(readers.entities.get(Number(e['dwarfId']), C.Creature)?.sex === 1 ? 'ui.tale.her' : 'ui.tale.his');
      out['kept'] = this.strings.get('announce.sortie.kept', { his, arm: this.registry.table<NamedRow>('items').byId(e['kept'])?.name ?? e['kept'] });
    } else out['kept'] = '';
    if (typeof e['ransom'] === 'boolean') out['hope'] = this.strings.get(`announce.sortie.held.${typeof e['until'] === 'number' ? 'until' : e['ransom'] ? 'ransom' : 'none'}`, { ...(typeof e['until'] === 'number' ? { date: dayWords(e['until']) } : {}), name: String(out['name'] ?? '') });
    if (typeof e['good'] === 'string') out['goods'] = placeGoodText(this.strings, this.registry, { what: 'item', good: e['good'], material: String(e['material']), count: Number(e['count']) }, true);
    if (typeof e['skill'] === 'string') out['learned'] = this.strings.get(`announce.sortie.learned.${e['skill']}`, { name: String(out['name'] ?? '').split(' ')[0] ?? '' });
    else out['learned'] = '';
    if (e['type'] === 'StrangerFreed') {
      out['who'] = this.strings.get(`announce.sortie.stranger.who.${String(e['civ'])}`);
      out['people'] = capitalize(this.registry.table<NamedRow>('civilizations').byId(String(e['civ']))?.name ?? '');
    }
    for (const key of ['until', 'notBefore']) if (typeof e[key] === 'number') out['date'] = dayWords(e[key]);
    if (typeof e['animalId'] === 'number') out['animal'] = capitalize(this.animalWords(e['animalId'], readers));
    return out;
  }

  /**
   * 21 § Registrations: the immigrants line names a wave of up to `LOG_IMMIGRANT_NAMES` newcomers,
   * each with their best skill and its level, a child as a child: "Vigga Pinegate (Farming 5), Ivar
   * Coaleye (Woodcutting 3) and Ottar Brightfist have come to join the hall." A larger wave is
   * counted, with where to see them ("[u] lists them"). Sets `{names}` and returns the key; null
   * when the event names nobody, which keeps the plain count.
   */
  private immigrantsLine(fields: Record<string, unknown>, readers: ReaderSet, params: Record<string, string | number>): string | null {
    const ids = immigrantIds(fields);
    if (ids.length === 0) return null;
    const children = typeof fields['children'] === 'number' ? fields['children'] : 0;
    const counted = children === 0 ? 'announce.immigrants_counted' : 'announce.immigrants_counted_children';
    if (ids.length > LOG_IMMIGRANT_NAMES) return counted;
    const dwarves = readers.has('10') ? readers.of<{ isChild(id: number): boolean }>('10') : null;
    const skills = this.registry.hasTable('skills') ? this.registry.table<NamedRow>('skills') : null;
    const names: string[] = [];
    for (const id of ids) {
      const name = readers.entities.get(id, C.Creature)?.name;
      if (name === undefined || name === '') return counted;
      if (dwarves?.isChild(id) === true) { names.push(this.strings.get('announce.immigrant_child', { name })); continue; }
      // The highest level, ties by the skill table's order (the units panel's profession rule).
      const levels = readers.entities.get(id, C.Skills)?.level ?? [];
      let best = -1;
      levels.forEach((level, index) => { if (level > 0 && (best < 0 || level > (levels[best] ?? 0))) best = index; });
      const skill = best < 0 ? undefined : skills?.byIndex(best)?.name;
      names.push(skill === undefined ? name : this.strings.get('announce.immigrant_skilled', { name, skill, level: levels[best] ?? 0 }));
    }
    params['names'] = names.length === 1 ? names[0] as string
      : this.strings.get('announce.list_and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] as string });
    return names.length === 1 ? 'announce.immigrant_named' : 'announce.immigrants_named';
  }

  /** A room as people on the road speak of it: "the dining hall", "Revna Ironvein's bedroom". */
  private heardRoom(readers: ReaderSet, type: string, zoneId: number): string {
    const owner = readers.has('14') ? readers.of<BuildingsReader>('14').ownerOf(zoneId) : 0;
    const name = owner === 0 ? '' : readers.entities.get(owner, C.Creature)?.name ?? '';
    const room = this.strings.get(`ui.zone.type.${type}`).toLowerCase();
    return name === '' ? this.strings.get('announce.immigrants_heard.the_room', { room }) : this.strings.get('announce.immigrants_heard.whose_room', { name, room });
  }

  /** 21 § Arrival, Their work: a line of its own says that newcomers left some trades to better hands. */
  private tradesLeft(fields: Record<string, unknown>, readers: ReaderSet, tick: number): void {
    const n = immigrantIds(fields).filter((id) => (readers.entities.get(id, C.Labors)?.left?.length ?? 0) > 0).length;
    if (n > 0) this.append('note', this.strings.get('announce.immigrants_trades', { n }), tick, undefined, undefined, 'announce.immigrants_trades');
  }

  /** 21 § Evaluation: what a wave had heard of: a midwinter feast, a fine room, or both. */
  private feastTail(fields: Record<string, unknown>, type: string, readers: ReaderSet): string | null {
    if (type !== 'ImmigrantsArrived') return null;
    const feast = fields['feast'] === true;
    if (typeof fields['heard'] !== 'string') return feast ? this.strings.get('announce.immigrants_feast') : null;
    const room = this.heardRoom(readers, fields['heard'], Number(fields['zoneId']));
    return this.strings.get(feast ? 'announce.immigrants_heard.feast' : fields['heardTier'] === 'royal' ? 'announce.immigrants_heard.royal' : 'announce.immigrants_heard.grand', { room });
  }

  /** 14 § Registrations (T-1664): a room that has become grand or royal names who carved it. */
  private roomTail(event: GameEvent, readers: ReaderSet): string | null {
    return event.type !== 'RoomQualityChanged' ? null : carverText({ readers, registry: this.registry, strings: this.strings }, Number((event as unknown as { zoneId: number }).zoneId));
  }

  /** Whether the log holds this room's line for this tier or a finer one. */
  private roomTold(room: string, tier: number): boolean {
    const tiers = this.registry.table<{ id: string; tier: number }>('roomTiers');
    const said = tiers.ids().filter((id) => (tiers.byId(id)?.tier ?? 0) >= tier).map((id) => this.strings.get('announce.room_quality', { room, tierName: id }));
    return this.lines.some((l) => l.key === 'announce.room_quality' && said.some((text) => l.text.startsWith(text)));
  }

  /** 20 § Registrations (T-1643): a caravan at the depot of a hall with no Broker says so. */
  private depotTail(event: GameEvent, readers: ReaderSet): string | null {
    if (event.type !== 'CaravanAtDepot' || !readers.has('10')) return null;
    return readers.of<DwarvesReader>('10').holder('broker') === 0 ? this.strings.get('ui.trade.wait.no_broker') : null;
  }

  /** 10 § The midwinter feast, § The harvest evening: the dead it drank to first, in a line of their own after the feast's (T-1637); none, no line. */
  private feastMourned(names: readonly string[], tick: number, focus: TileIndex | undefined): void {
    if (names.length === 0) return;
    const told = names.slice(-NAMES_READ).reverse();
    this.append('note', this.voiced('announce.midwinter.mourned', { names: listText(this.strings, names.length > told.length ? [...told, this.strings.get('announce.names_read.more', { n: names.length - told.length })] : told, 'and') }),
      tick, focus, undefined, 'announce.midwinter.mourned');
  }

  /**
   * One of a caravan's people, which have no names: "a Mountainhome guard", "a Hillfolk merchant", so that a dwarf of
   * theirs that falls is not taken for one of ours. Null for anybody else, and for their pack animals.
   */
  private traderWords(faction: unknown, species: unknown, armed: boolean): string | null {
    const civ = typeof faction === 'string' && faction.startsWith('trader:') ? faction.slice('trader:'.length) : '';
    const row = this.registry.table<{ id: string; merchantSpecies?: string }>('civilizations').byId(civ);
    if (row === undefined || typeof species !== 'number' || this.registry.table<{ id: string }>('creatures').byIndex(species)?.id !== row.merchantSpecies) return null;
    return withArticle(this.strings, this.strings.get(armed ? 'announce.trader.guard' : 'announce.trader.merchant', { civ: civWords(this.registry, civ) }));
  }

  /** The same for one on the map. */
  private traderOf(readers: ReaderSet, id: EntityId): string | null {
    const c = readers.entities.get(id, C.Creature);
    return c === undefined ? null : this.traderWords(c.faction, c.species, readers.entities.has(id, C.Equipment));
  }

  private formatCreatureName(name: string | undefined, speciesIndex: number | undefined): string {
    return creatureWords(this.strings, this.registry, name, speciesIndex);
  }

  /**
   * Map an event through the registry and append it; `null` when the event has no row. A blow
   * (`AttackResolved`) is its own line, a note; the fortress's engagement line is {@link engage}'s.
   * `told` is `UiState.onceTold`: a `once` row joins it, so a loaded hall does not hear it again.
   */
  announce(event: GameEvent, readers: ReaderSet, tick: number, told: string[] = []): Announced | null {
    const done = this.announceLine(event, readers, tick, told);
    if (done === null) return null;
    // T-679: every line keeps a place to go to and what it names, as far as the event tells them.
    const line = done.line;
    const partyId = (event as unknown as Record<string, unknown>)['partyId'];
    if (line.focus === undefined && typeof partyId === 'number') {
      const last = this.partyTiles.get(partyId);
      if (last !== undefined) line.focus = last;
    }
    if (typeof partyId === 'number' && line.focus !== undefined) this.partyTiles.set(partyId, line.focus);
    if (line.subject === undefined) {
      const subject = subjectOf(event, readers);
      if (subject !== undefined) line.subject = subject;
    }
    const idea = (event as unknown as Record<string, unknown>)['inspirationId'];
    if (typeof idea === 'number' && event.type !== 'ArtifactMade') line.idea = idea;
    if (event.type === 'MidwinterFeast' || event.type === 'HarvestEvening') {
      const { came, hall, grade } = event as unknown as { came: number; hall: number; grade: string };
      this.evening = { line, came, hall, enough: event.type === 'MidwinterFeast' && grade === 'great' };
    }
    if (event.type === 'MidwinterOffered') line.feast = true;
    if (event.type === 'HarvestOffered') line.harvest = true;
    const sortieId = (event as unknown as Record<string, unknown>)['sortieId'];
    if (event.type === 'SortieReturned' && taleTold(readers, sortieId)) line.tale = sortieId as number;
    if (event.type === 'RaidersOffer') line.raiders = event['partyId'] as EntityId;
    return line.focus === done.focus ? done : { ...done, focus: line.focus };
  }

  /** 08 § Vermin: whether a creature of a species is vermin, or hunts them (`ratter`), by its index. */
  private isVermin(species: unknown, word: 'vermin' | 'ratter' = 'vermin'): boolean {
    return typeof species === 'number' && this.registry.table<{ id: string; flags?: Readonly<Record<string, unknown>> }>('creatures').byIndex(species)?.flags?.[word] === true;
  }

  /**
   * 08 § Vermin: a rat's coming, wounds and death make no line: the season's note tells of them, and what the
   * animals of the hall caught is counted for its last day ({@link announceVerminTaken}).
   */
  private ofVermin(event: GameEvent, readers: ReaderSet): boolean {
    const e = event as unknown as Record<string, unknown>;
    const speciesOf = (id: unknown): number | undefined => (typeof id === 'number' ? readers.entities.get(id, C.Creature)?.species : undefined);
    if (event.type === 'AttackResolved') {
      const [struck, by] = [speciesOf(e['defenderId']), speciesOf(e['attackerId'])];
      // What a cat struck and is gone already was a rat, or nothing anybody could name.
      return this.isVermin(struck) || this.isVermin(by) || (struck === undefined && this.isVermin(by, 'ratter'));
    }
    if (event.type === 'CreatureDied' || event.type === 'LimbLost') return this.isVermin(e['species']);
    if (event.type === 'KillRecorded') return this.isVermin(e['victimSpecies']);
    if (event.type === 'AnimalSpawned') return this.isVermin(speciesOf(e['id']));
    if (event.type !== 'VerminKilled') return false;
    const by = typeof e['by'] === 'number' && readers.entities.has(e['by'], C.Tame) ? this.registry.table<{ id: string }>('creatures').byIndex(speciesOf(e['by']) ?? -1)?.id : undefined;
    if (by === undefined) return true;
    const taken = this.history.verminTaken ??= [];
    const row = taken.find((t) => t.species === e['species']);
    if (row === undefined) taken.push({ species: String(e['species']), by: [by], n: 1 });
    else {
      row.n += 1;
      if (!row.by.includes(by)) row.by.push(by);
    }
    return true;
  }

  /** 08 § Player-facing behavior (T-1623): a wild animal told as a danger that runs hurt from one of the fortress: "The wolf is hurt and driven off." Any other flight makes no line. */
  private announceDrivenOff(id: EntityId, from: EntityId, readers: ReaderSet, tick: number): Announced | null {
    const creature = readers.entities.get(id, C.Creature);
    if (creature?.faction !== 'wild' || this.drivenOff.has(id) || readers.entities.get(from, C.Creature)?.faction !== 'fortress' || !readers.has('08')) return null;
    const animals = readers.of<AnimalsReader>('08');
    if (!animals.isDangerous(creature.species) || !animals.drivenOff(id)) return null;
    this.drivenOff.add(id);
    const said = this.say('announce.animal_driven_off', { species: (animals.def(creature.species)?.name ?? '').toLowerCase() });
    const p = readers.entities.get(id, C.Position);
    return this.done(this.append('note', said.text, tick, p === undefined ? undefined : readers.map.index(p.x, p.y, p.z), undefined, said.key));
  }

  private squadNames(readers: ReaderSet, ids: readonly EntityId[]): string {
    return listText(this.strings, ids.map((id) => readers.entities.get(id, C.Squad)?.name ?? ''), 'and');
  }

  /** The season's last note of the vermin its animals took: "The cats and dogs took 26 rats this season."; none for a season without. */
  private announceVerminTaken(tick: number): void {
    const table = this.registry.table<NamedRow & { plural?: string }>('creatures');
    for (const t of this.history.verminTaken ?? []) {
      const who = listText(this.strings, t.by.map((id) => speciesPlural(table.byId(id))), 'and');
      const what = t.n === 1 ? withArticle(this.strings, table.byId(t.species)?.name ?? t.species) : `${t.n} ${speciesPlural(table.byId(t.species))}`;
      const key = 'announce.vermin_taken';
      this.append('note', this.voiced(key, { who, what }), tick, undefined, undefined, key);
    }
    this.history.verminTaken = [];
  }

  private announceLine(event: GameEvent, readers: ReaderSet, tick: number, told: string[]): Announced | null {
    const fields = event as unknown as Record<string, unknown>;
    // 16 § Kills and loot: a fortress dwarf's death line that named its killer is the kill's only line.
    if (event.type === 'KillRecorded' && typeof fields['victimId'] === 'number' && this.killsTold.delete(fields['victimId'])) return null;
    if (this.ofVermin(event, readers)) return null;
    // 25 § Spells, Dread: a foe that runs from a wand of ours is seen to run; one of the hall leaves its post, and that is told.
    if (event.type === 'PutToFlight' && !readers.entities.has(Number(fields['id']), C.Brain)) return null;
    // 17 § Registrations: with nobody left who could be a medic there is no labor to turn on.
    if (event.type === 'NoMedic' && !othersWell(readers, Number(fields['id']))) return null;
    if (event.type === 'SeasonChanged') this.announceVerminTaken(tick);
    if (event.type === 'AlertChanged') this.shutIn.reset();
    // 16 § Squads, a foe inside the doors: one line a day tells of it, the first soldier's.
    if (event.type === 'SoldierCalled') {
      if (typeof fields['who'] === 'number') {
        const who = fields['who'];
        const species = readers.entities.get(Number(fields['foe']) as EntityId, C.Creature)?.species ?? -1;
        // One a day for a post, and one for each kind of foe: a second of ours at the same beast is in the fight's own line.
        const told = who === 0 ? 'post' : species;
        if (tick - (this.ownCalled.get(told) ?? -Infinity) < TICKS_PER_DAY) return null;
        this.ownCalled.set(told, tick);
        const dwarf = this.creatureLabel(readers, Number(fields['id']), false);
        const kind = this.registry.table<NamedRow>('creatures').byIndex(species);
        const said = who === 0 ? this.say('announce.soldier_called.station', { dwarf })
          : this.say(`announce.soldier_called.own.${String(fields['from'])}`, { dwarf, who: this.creatureLabel(readers, who, false), foe: withArticle(this.strings, (kind?.name ?? 'foe').toLowerCase()) });
        const p = readers.entities.get((who === 0 ? Number(fields['foe']) : who) as EntityId, C.Position);
        return this.done(this.append('note', said.text, tick, p === undefined ? undefined : readers.map.index(p.x, p.y, p.z), undefined, said.key));
      }
      if (tick - this.calledTold < TICKS_PER_DAY) return null;
      this.calledTold = tick;
    }
    // 06 § Registrations: the spring line says the river runs again only after outdoor water froze or thawed.
    if (event.type === 'TileFrozen' || event.type === 'TileThawed') { this.history.waterFroze = true; return null; }
    if (event.type === 'CreatureFled') return this.announceDrivenOff(Number(fields['id']) as EntityId, Number(fields['from'] ?? 0) as EntityId, readers, tick);
    // 05 § Player-facing behavior: a strike makes no line; nor does the fire it starts, until it spreads.
    if (event.type === 'LightningStrike' && typeof fields['tile'] === 'number') { this.strikes.set(fields['tile'], tick); return null; }
    if (['FireStarted', 'FireSpread', 'FireOut', 'BurnDamage'].includes(event.type) || (event.type === 'ItemDestroyed' && fields['reason'] === 'burned')) return this.announceFire(event, readers, tick);
    if (event.type === 'HourPassed') {
      this.announceFilled(readers, tick);
      const heat = this.announceHeat(readers, tick);
      return this.announceShutIn(readers, tick) ?? heat;
    }
    // 10 § Titles: the titles a dwarf's death vacates are told with its death.
    const dead = event.type === 'TitleAssigned' && fields['dwarfId'] === 0 && typeof fields['previousId'] === 'number' ? this.deaths.get(fields['previousId']) : undefined;
    if (dead !== undefined) return this.announceTitleVacated(fields, dead, tick);
    // 13 § Stockpiles: a pile is told full when things lie on its tiles, not while haulers are on their way (T-1641),
    // and when something lies outside for want of its room, not before (T-1793).
    if (event.type === 'StockpileFull' && typeof fields['id'] === 'number' && (pileFull(readers, fields['id']) === 'coming' || !wantsRoom(readers, fields['id']))) {
      this.filling.add(fields['id']);
      return null;
    }
    const spec = this.specs.get(event.type)?.find((candidate) => {
      if (candidate.atLeast !== undefined) {
        const value = fields[candidate.atLeast.field];
        if (typeof value !== 'number' || value < candidate.atLeast.value) return false;
      }
      if (candidate.atMost !== undefined) {
        const value = fields[candidate.atMost.field];
        if (typeof value !== 'number' || value > candidate.atMost.value) return false;
      }
      return candidate.oneOf === undefined || candidate.oneOf.values.includes(fields[candidate.oneOf.field] as string | number | boolean);
    });
    if (spec === undefined) return null;
    // 17 § Registrations: a patient gone before its line is made (it died in the same frame's ticks, at 4x) has
    // no line; its death line names it.
    if (event.type === 'PatientAdmitted' && typeof fields['id'] === 'number' && !readers.entities.has(fields['id'], C.Creature)) return null;
    // 20 § Reputation effects: the year's fading is told in one line for every people, `StandingFaded`.
    if (event.type === 'ReputationChanged' && fields['reason'] === 'yearly_drift') return null;
    // 03 § Barrows: a barrow's own line tells the standing it cost.
    if (event.type === 'ReputationChanged' && toldByBarrow(fields['reason'])) return null;
    // 18 § Siege breakers, Wrecking (T-1563).
    if (event.type === 'RaidShutOut' || event.type === 'PartyFreezing' || event.type === 'OutdoorWrecked' || event.type === 'YardLost' || event.type === 'SiegeTalk') {
      const said = wreckSaid(this.strings, this.registry, readers, event);
      if (said === null) return null;
      const tile = typeof fields['tile'] === 'number' ? fields['tile'] : undefined;
      return this.done(this.append(spec.severity, said.text, tick, tile, spec.category, said.key));
    }
    // 18 § Party AI, Shut in (T-1751).
    if (event.type === 'RaidersShutIn' || event.type === 'RaidersOffer') {
      const said = baySaid(this.strings, this.registry, readers, event);
      return this.done(this.append(spec.severity, said.text, tick, Number(fields['tile']) >= 0 ? Number(fields['tile']) : undefined, spec.category, said.key));
    }
    // 03 § Blasting, a stair broken: a stair with another way round it is no news.
    if (event.type === 'StairsBlown' && !stairsCut(readers, fields)) return null;
    if (event.type === 'CropDied') return this.announceFrost(fields, readers, tick, spec);
    if (event.type === 'ObsidianFormed') return this.announceObsidian(fields, readers, tick, spec);
    if (event.type === 'MistProduced') return this.announceMist(fields, readers, tick, spec);
    if (event.type === 'Starving') return this.announceStarving(event, readers, tick, spec);
    if (event.type === 'MoodTierChanged') return this.announceMiserable(event, readers, tick, spec);
    if (event.type === 'ThoughtGained') return this.announceThought(event, readers, tick, spec);
    if (event.type === 'MasterworkCreated' && typeof fields['tile'] !== 'number' && typeof fields['crafterId'] === 'number') return this.announceMasterwork(event, fields['crafterId'], readers, tick, spec);
    if (event.type === 'NoDressing' && typeof fields['id'] === 'number' && !readers.entities.has(fields['id'], C.Attributes)) {
      return this.announceBleedingAnimal(event, fields['id'], readers, tick, spec);
    }
    if (event.type === 'MiasmaSpread') return this.announceMiasma(fields, readers, tick, spec);
    if (event.type === 'WakeHeld') return this.announceWake(event, readers, tick, spec);
    if (event.type === 'NamesRead') return this.announceNames(event, readers, tick, spec);
    if (['Lingered', 'LingererSeen', 'LaidToRest', 'WishChanged', 'HabitDone', 'LingererWeek'].includes(event.type)) return this.announceLingerer(event, readers, tick, spec);
    if (event.type === 'ThiefSpotted' && typeof fields['byId'] === 'number') return this.announceWatch(fields['byId'], readers, tick, spec);
    if (event.type === 'Buried') return this.announceBuried(fields, readers, tick, spec);
    if (event.type === 'ThiefEscaped') return this.announceTheft(fields, readers, tick, spec);
    // 09 § Registrations (T-1793): a hunt has one line, its kill's. Neither a blow at the quarry nor its death by our hand is another.
    const struck = event.type === 'AttackResolved' ? fields['defenderId'] : event.type === 'LimbLost' ? fields['id'] : 0;
    if (quarry(readers, struck) && readers.entities.get(Number(struck), C.Wild)?.state !== 'attack') return null;
    if (event.type === 'CreatureDied' && killedByOurs(readers, fields) && quarry(readers, fields['id'])) return null;
    // 16 § Announcements: a blow at one who is gone already is no news; its death has its own line.
    if (event.type === 'AttackResolved' && typeof fields['defenderId'] === 'number' && !readers.entities.has(fields['defenderId'], C.Creature)) return null;
    if (event.type === 'RaidEnded') return this.announceRaidEnded(fields, readers, tick, spec);
    if (event.type === 'BeastLeft') return this.announceBeastLeft(fields, readers, tick, spec);
    if (event.type === 'MonsterSpawned') return this.announceMonster(fields, readers, tick, spec);
    if (event.type === 'DeadAwaited') return this.announceAwaited(fields, readers, tick, spec);
    if (event.type === 'CavernKeptOut') {
      const { cavern, beasts: about, below } = keepOutView(readers, Number(fields['cavern']));
      const beasts = about.length === 0 ? [Number(fields['id'])] : about;
      const said = this.say(beasts.length === 1 ? 'announce.cavern_kept_out' : 'announce.cavern_kept_out_many', { cavern, beasts: theBeasts(readers, this.registry, this.strings, beasts) });
      const cut = cutOffBelow(readers, below);
      const lies = below.filter((id) => readers.entities.get(id, C.Body)?.conscious === false);
      // One beside a beast already does not wait: it goes the nearest way out.
      const near = readers.of<ThreatsReader>('18').keptBeastGround();
      const waits = cut.filter((id) => { const p = readers.entities.get(id, C.Position); return !lies.includes(id) && p !== undefined && near?.has(readers.map.index(p.x, p.y, p.z)) !== true; }).length;
      // One who lies there with no clear way to him has a line of his own (`WoundedCutOff`).
      const text = [said.text, ...([['come_up', below.length - lies.length - waits], ['wait', waits], ['fetch', lies.filter((id) => !cut.includes(id)).length]] as const).flatMap(([what, n]) => (n === 0 ? [] : [this.strings.get(`announce.cavern_kept_out.${what}`, { n })]))].join(' ');
      return { line: this.append(spec.severity, text, tick, undefined, spec.category, said.key), severity: spec.severity, focus: undefined };
    }
    if (event.type === 'CavernFreed') {
      // Free of its beasts, and yet behind another cavern that nobody goes into.
      const cavern = Number(fields['cavern']);
      const through = shutBehind(readers, cavern);
      if (through !== 0) {
        const said = this.say(`announce.cavern_freed_behind.${fields['how'] === 'lifted' ? 'lifted' : 'gone'}`, { cavern, through });
        return { line: this.append(spec.severity, said.text, tick, undefined, spec.category, said.key), severity: spec.severity, focus: undefined };
      }
    }
    if (event.type === 'MonsterEmerged') return this.announceEmerged(fields, readers, tick, spec);
    if (event.type === 'HollowAtDoor') return this.announceHollowDoor(fields, readers, tick, spec);
    const creatureId = fields['id'];
    const dwarfDeath = event.type === 'CreatureDied' && typeof creatureId === 'number' &&
      (readers.entities.has(creatureId, C.Brain) ||
        (fields['species'] === this.registry.table('creatures').index('dwarf') && fields['faction'] === 'fortress'));
    // 08 § Death: a pet's death is an alert. The pet is gone when the line is drawn, so the event says whose it was.
    const petDeath = event.type === 'CreatureDied' && typeof fields['petOf'] === 'number' && fields['petOf'] !== 0;
    if (event.type === 'CreatureUnconscious' && (typeof creatureId !== 'number' || !readers.entities.has(creatureId, C.Brain))) return null;
    // 18 § Siege breakers, the catapult: a machine has no death line; `EngineSmashed` tells it.
    if (event.type === 'CreatureDied' && typeof fields['species'] === 'number' &&
      this.registry.table<{ id: string; flags?: { construct?: boolean } }>('creatures').byIndex(fields['species'])?.flags?.construct === true) return null;
    // 18 § The revenant: `RevenantFell` tells his end, at dawn or struck down.
    if (event.type === 'CreatureDied' && typeof fields['species'] === 'number' &&
      this.registry.table<{ id: string }>('creatures').byIndex(fields['species'])?.id === REVENANT_SPECIES) return null;
    // A creature that dies on a tile the player has not discovered (a cavern nobody has found) has no line. The
    // hall's own animal in a crate or a cage stands on no tile (-1), and its death is told.
    if (event.type === 'CreatureDied' && !dwarfDeath && !petDeath && typeof fields['tile'] === 'number' &&
      !(fields['tile'] < 0 && fields['faction'] === 'fortress') && !discovered(readers, fields['tile'])) return null;
    // 25 § Summons, The risen: the end of a raised dwarf is `RisenFell`'s line, however it fell.
    if (event.type === 'CreatureDied' && isRisenDwarf(this.registry, { name: String(fields['name'] ?? ''), species: Number(fields['species'] ?? -1) })) return null;
    // 18 § Party AI, Left behind: `LeftToFrost` tells of those the frost took.
    if (event.type === 'CreatureDied' && fields['cause'] === 'cold') return null;
    // 18 § Party AI, Shut in: raiders dead of hunger are told in one line (`RaidersShutIn`).
    // 13 § Value, Old treasure: its other pieces were told with the first.
    if (event.type === 'TreasureTaken' && this.lines.some((l) => l.key === 'announce.treasure_taken' && tick - l.tick < TREASURE_QUIET_DAYS * TICKS_PER_DAY)) return null;
    if (event.type === 'CreatureDied' && fields['cause'] === 'starvation' && String(fields['faction']).startsWith('hostile:')) return null;
    // 18 § Great beasts: the statue is told by the end of its visit, and dust is none of it.
    if (event.type === 'CreatureDied' && fields['cause'] === 'dawn' && String(fields['faction']) === `hostile:${BEAST_PURPOSE}`) return null;
    if (event.type === 'BeastFed' && ((fields['took'] as readonly BeastTook[] | undefined) ?? []).every((t) => t.what === 'animal')) return null;
    // 18 § Mist nights: a kind of the dead who rise with a dawn line of its own is counted in it.
    if (event.type === 'CreatureDied' && fields['cause'] === 'dawn' && typeof fields['species'] === 'number') {
      const kind = this.registry.table<{ id: string }>('creatures').byIndex(fields['species'])?.id ?? '';
      if (this.strings.has(`announce.died.dawn.${kind}`)) return this.announceDawn(kind, tick, focusOf(event, readers));
      // 18 § Party composition: a restless dead that falls to dust is no news but to who was fighting it.
      if (kind === 'restless_dead' && tick - (this.restlessBlows.get(Number(creatureId)) ?? -Infinity) > LOG_ENGAGEMENT_TICKS) return null;
    }
    if (spec.once === true) {
      if (this.seen.has(event.type) || told.includes(event.type)) return null;
      this.seen.add(event.type);
      told.push(event.type);
    }
    let key = spec.keyField === undefined ? spec.stringKey : `${spec.stringKey}.${String(fields[spec.keyField])}`;
    // 06 § Registrations: a word of the ice only on a map whose outdoor water froze since the last spring line, and of the river only where one runs (T-1852).
    if (event.type === 'SeasonChanged' && fields['season'] === 0) {
      if (this.history.waterFroze === true) key = hasRiver(readers) ? 'announce.season.0_thaw' : 'announce.season.0_ice';
      this.history.waterFroze = false;
    }
    // §4.5: "drop the clause when 0" children came.
    if (event.type === 'ImmigrantsArrived' && fields['children'] === 0) key = 'announce.immigrants_arrived_adults';
    if (event.type === 'LegendaryReached') {
      const skill = this.registry.table<{ id: string; military: string | null }>('skills').byId(String(fields['skill']));
      if (this.strings.has(`announce.legendary.${String(fields['skill'])}`)) key = `announce.legendary.${String(fields['skill'])}`;
      else if ((skill?.military ?? null) !== null) key = 'announce.legendary.arms';
    }
    if (event.type === 'MidwinterFeast' && fields['grade'] === 'great' && (fields['again'] === true || fields['more'] === true)) key = `announce.midwinter.great_${fields['more'] === true ? 'more' : 'again'}`;
    // 18 § Arrival and warning: a raid's warning by its size band, a siege's by its kind.
    if (event.type === 'ThreatWarning') {
      const which = fields['kind'] === 'siege' ? 'siege' : fields['kind'] === 'raid' ? String(fields['sizeBand']) : '';
      if (this.strings.has(`announce.threat_warning.${which}`)) key = `announce.threat_warning.${which}`;
      // 18 § Great beasts: each kind's warning is its own.
      if (fields['kind'] === 'beast') key = `announce.beast.${String(fields['species'])}.warned`;
    }
    // § What an old hall is worth: it makes for the road, or comes to speak first.
    if (event.type === 'RaidArrived' && typeof fields['aim'] === 'string') key = `announce.raid_arrived.${fields['aim']}`;
    // 19 § Player-facing behavior: a catch that still wears an artifact says so; a cage trap says when no empty cage is left.
    const kept = event.type === 'CreatureCaged' ? cageArtifacts(this.strings, this.registry, readers, Number(fields['cageItemId'])) : [];
    if (kept.length > 0) key = 'announce.creature_caged.artifact';
    else if (event.type === 'CreatureCaged' && fields['yielded'] === true) key = 'announce.creature_caged.yielded';
    if (event.type === 'TrapSpent' && noCageFor(this.registry, readers, Number(fields['trapId']))) key = 'announce.trap_spent.no_cage';
    if (event.type === 'BeastCalledOff' && fields['why'] === 'no_way') key = 'announce.beast.no_way';
    if (event.type === 'BeastArrived') key = `announce.beast.${String(fields['species'])}.arrived`;
    if (event.type === 'BeastEngaged') {
      const own = `announce.beast.${String(fields['species'])}.engaged`;
      if (Number(fields['by'] ?? 0) === 0) key = 'announce.beast.engaged_trap';
      else if (this.strings.has(own)) key = own;
    }
    // 18 § Stealth: on whom the ambush fell, and where.
    if (event.type === 'AmbushSprung') key = ambushKey(readers, fields, typeof fields['onId'] === 'number' && this.zoneWords(readers, fields['tile']) !== '');
    // 18 § Party composition: the restless dead of an old battlefield are told of on the first night of the autumn, and after it only as one has a dwarf in reach, once a night.
    if (event.type === 'RestlessRose' && fields['rising'] === undefined && dayOfSeasonOf(tick) !== 1) return null;
    // 03 § Digging as a job, Water let in: once a day, however many tiles of a dig meet it.
    if (event.type === 'WaterStruck') {
      const day = Math.floor(tick / TICKS_PER_DAY);
      if (this.waterDay === day) return null;
      this.waterDay = day;
    }
    // Water overhead: the same, for a bed that holds.
    if (event.type === 'WaterOverhead') {
      const day = Math.floor(tick / TICKS_PER_DAY);
      if (this.bedDay === day) return null;
      this.bedDay = day;
    }
    if (event.type === 'RestlessNear') {
      const night = Math.floor((tick - TICKS_PER_DAY / 2) / TICKS_PER_DAY);
      if (this.restlessNight === night) return null;
      this.restlessNight = night;
    }
    // 18 § Party composition: the dead who rise, each kind by its row's line.
    if (event.type === 'RestlessRose' && typeof fields['rising'] === 'string') {
      key = this.registry.derived<readonly { id: string; line: string }[]>('risings').find((r) => r.id === fields['rising'])?.line ?? key;
    }
    // 18 § Siege breakers: a door broken at a known tile says which, and the ram's says so.
    if (event.type === 'DoorBroken' && typeof fields['tile'] === 'number' && fields['tile'] >= 0) {
      key = fields['by'] === 'ram' ? 'announce.door_broken_ram' : fields['by'] === 'engine' ? 'announce.door_broken_engine' : 'announce.door_broken_at';
    }
    // 18 § Siege breakers, ladders and the catapult: a catapult's stone, a ladder's fall, a catapult left.
    if (event.type === 'WallBroken' && fields['by'] === 'engine') key = 'announce.wall_broken_engine';
    if (event.type === 'LadderPushed') key = fields['broken'] === true ? 'announce.ladder_pushed_broken' : Number(fields['fell'] ?? 0) !== 0 ? 'announce.ladder_pushed_fell' : 'announce.ladder_pushed';
    if (event.type === 'EngineTaken' && fields['cause'] === 'left') key = 'announce.engine_taken_left';
    // 18 § Siege breakers, the picklock (T-823): a dog's bark and the candle light put it to flight.
    if (event.type === 'LockPickHeard' && (fields['by'] === 'dog' || fields['by'] === 'light' || fields['by'] === 'soldier')) {
      key = fields['by'] === 'dog' ? 'announce.lock_pick_heard_dog' : fields['by'] === 'soldier' ? 'announce.lock_pick_heard_soldier' : 'announce.lock_pick_heard_light';
    }
    // 18 § Siege breakers, the sapper (T-824): a miner hears farther; a breakthrough into a room names it.
    if (event.type === 'TunnelHeard' && fields['by'] === 'miner') key = 'announce.tunnel_heard_miner';
    // 17 § Registrations: a hall that has rooms under a roof is told who was out, and for what.
    if (event.type === 'Frostbitten' && hallRoofed(readers)) {
      key = readers.entities.get(Number(fields['id']), C.Soldier)?.onDuty === true ? 'announce.frostbitten.duty' : 'announce.frostbitten.work';
    }
    if (event.type === 'CreatureDied' && typeof creatureId === 'number' && !dwarfDeath) {
      key = fields['cause'] === 'faded' ? 'announce.summon_faded'
        : petDeath ? 'announce.pet_died' : 'announce.creature_died';
    }
    const params = this.params(event, readers);
    if (key === 'announce.frostbitten.work') params['doing'] = (activityLabel({ readers, registry: this.registry, strings: this.strings }, Number(fields['id'])) || this.strings.get('ui.units.idle')).replace(/^./, (c) => c.toLowerCase());
    if (kept.length > 0) params['artifact'] = listText(this.strings, kept, 'and');
    // 10 § Inspiration: the thing, what it still wants, and the finished work in its own words.
    if (typeof fields['inspirationId'] === 'number') Object.assign(params, inspirationParams({ registry: this.registry, strings: this.strings, readers }, fields));
    if (key === 'announce.inspiration.waiting.held' && params['missing'] === '') key = 'announce.inspiration.waiting.held_bench';
    // 10 § The Thane's whim: a wish for any masterwork names the one that met it.
    if (event.type === 'WhimJudged' && typeof fields['itemId'] === 'number') key = this.whimMetKey(fields, readers, params) ?? key;
    if (event.type === 'ArtifactMade' && !bearsQuality(this.registry, readers, fields['itemId'])) key = 'announce.artifact.made_plain';
    // 03 § Barrows: a barrow's line names its place, what its keeper does and the Hillfolk's standing.
    if (typeof fields['barrow'] === 'number') Object.assign(params, barrowLineParams(readers, this.strings, this.registry, event.type, fields['barrow'], tick) ?? {});
    // 17 § Registrations: a death says how it came, by its cause ("Ketil Ironvein has bled to death.").
    // T-1364: a dwarf that bled to death unbandaged says why: no dressing, no medic, no way to it.
    if (event.type === 'CreatureDied' && key !== 'announce.summon_faded') key = this.deathKey(fields['cause'], params['killer'], dwarfDeath && (fields['untreated'] !== 'no_medic' || othersWell(readers, Number(creatureId))) ? fields['untreated'] : undefined) ?? key;
    // 18 § Great beasts: an animal a beast eats is told as it is taken: "The roc has taken a goat."
    if (event.type === 'CreatureDied' && fields['cause'] === 'eaten' && typeof creatureId === 'number') {
      key = 'announce.beast.fed';
      params['species'] = beastName(this.registry, this.registry.table<{ id: string }>('creatures').byIndex(Number(fields['killerSpecies'] ?? -1))?.id ?? '');
      params['list'] = String(params['name'] ?? '');
      this.killsTold.add(creatureId);
    }
    // A fortress dwarf killed by a creature: the death line names the killer and is a combat line too.
    // So is a wild animal's that one of ours killed (T-1793).
    const killTold = key === 'announce.died.killed_by' && typeof creatureId === 'number' && (dwarfDeath || killedByOurs(readers, fields));
    // 16 § Kills and loot: one of ours whom one of ours shot died of a mistake, and nobody slew it.
    if (killTold && typeof fields['mistake'] === 'string') key = 'announce.killed_by_mistake';
    if (event.type === 'KillRecorded') {
      if (typeof fields['mistake'] === 'string') key = 'announce.kill_recorded.mistake';
      else if (isRisenDwarf(this.registry, { name: String(fields['victimName'] ?? ''), species: Number(fields['victimSpecies'] ?? -1) })) key = 'announce.kill_recorded.risen';
    }
    if (event.type === 'AttackResolved' && params['missile'] !== undefined && (fields['outcome'] === 'hit' || fields['outcome'] === 'blocked')) {
      key = `announce.attack_astray.${fields['outcome'] === 'hit' && fields['amount'] === 0 ? 'harmless' : fields['outcome']}`;
    }
    if (killTold) this.killsTold.add(creatureId);
    if (event.type === 'SortieCancelled' && fields['why'] === 'threat' && this.isScouting(readers, fields['sortieId'])) key = 'announce.sortie.cancelled.threat_scouts';
    if (event.type === 'WoundedCutOff' && typeof fields['friendId'] === 'number') {
      key = 'announce.wounded_cut_off.held';
      params['friend'] = readers.entities.get(fields['friendId'], C.Creature)?.name ?? this.strings.get('announce.unknown_dwarf');
    }
    if (event.type === 'SortieShort' && Array.isArray(fields['here']) && fields['here'].length === 0) key = 'announce.sortie.short_alone';
    if (event.type === 'SortieLeft' && key === 'announce.sortie.left.scout' && Number(params['n']) > 1) key = 'announce.sortie.left.scouts';
    if (event.type === 'PlaceLearned' && fields['known'] === 'scouted' && params['holders'] === '') key = 'announce.place_learned.scouted_empty';
    if (event.type === 'PlaceLearned' && fields['known'] === 'known' && typeof fields['said'] === 'string') key = 'announce.place_learned.known_for';
    if (event.type === 'PlaceLearned' && (fields['from'] === 'tracks' || fields['from'] === 'ruin')) key = `announce.place_learned.${fields['from']}`;
    if (event.type === 'CaptiveReturned' && params['folk'] !== undefined && (fields['how'] === 'freed' || fields['how'] === 'walked')) key = 'announce.sortie.captive_back.fetched';
    if (event.type === 'ImmigrantsArrived') key = this.immigrantsLine(fields, readers, params) ?? key;
    // 11 § Labors, Trades left to better hands.
    if (event.type === 'TradesTakenUp') {
      const labors = this.registry.table<NamedRow>('labors');
      params['trades'] = listText(this.strings, stringsOf(fields['labors']).map((id) => (labors.byId(id)?.name ?? id).toLowerCase()), 'and');
      params['n'] = Array.isArray(fields['ids']) ? fields['ids'].length : 0;
    }
    // A breach that names no cavern or place keeps the plain line.
    if ((event.type === 'CavernBreached' || event.type === 'CavernOpened') && (typeof fields['cavern'] !== 'number' || params['x'] === undefined)) key = 'announce.cavern_breached_unplaced';
    // T-1783: with what lives there all on far shores, nothing can walk in, and the line says that.
    else if (fields['hole'] !== true && (event.type === 'CavernOpened' || (event.type === 'CavernBreached' && fields['open'] !== false)) && keptFromUs(readers, Number(fields['cavern']))) key = `${key}_kept`;
    if (event.type === 'AnimalStarving') key = this.animalStarvingKey(creatureId, readers, params);
    // 09 § Hunting: a hunter out of ammunition that can fetch none says where its launcher's lies.
    if (event.type === 'HuntAbandoned' && fields['reason'] === 'no_ammo' && typeof fields['hunterId'] === 'number') key = this.huntAmmoKey(fields['hunterId'], readers, params) ?? key;
    // 03 § Blasting: a charge's lines name its tile; one with no tile keeps the plain line.
    if (BLAST_UNPLACED[event.type] !== undefined && params['x'] === undefined) key = BLAST_UNPLACED[event.type] as string;
    else if (params['carrier'] !== undefined && params['powder'] !== undefined) key = fields['cause'] === 'jolt' ? 'announce.oil_jolted_carried' : 'announce.powder_ignited_carried';
    // 03 § Sealed vaults: a vault's lines name its tile; one with no tile keeps the plain line.
    if (event.type === 'VaultFound' && params['x'] === undefined) key = 'announce.vault_found_unplaced';
    if (event.type === 'MereKnown' && params['x'] === undefined) key = 'announce.mere.known_unplaced';
    if (event.type === 'BogBodySurfaced' && params['find'] !== undefined) key = 'announce.bog_body.surfaced_find';
    if (event.type === 'MereQuiet' && fields['buried'] !== fields['total']) key = 'announce.mere.quiet_gone';
    if (((event.type === 'VaultCarvingRead' && params['x'] === undefined) || (event.type === 'VaultOpened' && (params['x'] === undefined || params['hoard'] === undefined)))) key = `${event.type === 'VaultOpened' ? 'announce.vault_opened_unplaced' : 'announce.vault_read_unplaced'}.${String(fields['kind'])}`;
    if (event.type === 'OreNoticed' && fields['waited'] === true) key = 'announce.ore_noticed_waited';
    // 14 § Doors and hatches: the alert's end opens its doors, and lowers no bridge.
    if (event.type === 'AlertLocksCleared') {
      const up = this.leveredBridgeUp(readers);
      if (up !== null) { key = 'announce.alert_locks_cleared.bridge'; params['bridge'] = up.bridge; params['lever'] = up.lever; }
    }
    if (event.type === 'ArtifactGained' && fields['how'] === 'vault' && params['dwarf'] === undefined) key = 'announce.artifact.gained.vault_held';
    // 27 § What is brought home: a party laid it down at the hearth, and nobody of the hall found it alone.
    if (event.type === 'ArtifactGained' && fields['how'] === 'found' && fields['byId'] === undefined) key = 'announce.artifact.gained.brought';
    if (event.type === 'HarvestPassed' && fields['unanswered'] === true) key = 'announce.harvest.passed_unanswered';
    // 03 § Discovery: a vein seen when its tiles were discovered has no finder.
    if (event.type === 'VeinFound' && fields['finderId'] === 0 && params['x'] !== undefined) key = 'announce.vein_seen';
    // 03 § Digging as a job: an engraved masterwork is a tile, named by the room it is in.
    if (event.type === 'MasterworkCreated' && typeof fields['tile'] === 'number') key = params['place'] === '' ? 'announce.masterwork_engraved_unplaced' : 'announce.masterwork_engraved';
    // 17 § Player-facing behavior (T-1373): cloth the fortress has, but behind the locks or out of every carer's reach.
    if (event.type === 'NoDressing' && fields['reason'] === 'dressing_shut_out') key = 'announce.dressing_shut_out';
    if (event.type === 'NoDressing' && fields['reason'] === 'dressing_out_of_reach') key = 'announce.dressing_out_of_reach';
    // All of it at a depot: the line names it.
    if (event.type === 'NoDressing' && typeof fields['depotId'] === 'number') {
      key = `${key}.depot`;
      params['depot'] = buildingName({ readers, registry: this.registry }, fields['depotId']);
    }
    // T-1442: cloth the fortress has, all of it held by other wounded's dressing jobs.
    if (event.type === 'NoDressing' && (fields['reason'] === 'dressing_held' || fields['reason'] === 'dressing_promised')) key = `announce.${fields['reason']}`;
    // 07 § Registrations: a plot some of whose tiles are being planted is short of seeds, not without them.
    if (event.type === 'PlotNeedsSeeds' && Number(fields['planting'] ?? 0) > 0) key = 'announce.plot_short_of_seeds';
    if (event.type === 'TunnelBroke' && typeof params['place'] === 'string' && params['place'] !== '') key = 'announce.tunnel_broke_into';
    // Before they are through, the same room: where a wall or a squad still helps.
    if (event.type === 'TunnelClose' && typeof params['place'] === 'string' && params['place'] !== '') key = 'announce.tunnel_close_into';
    // 18 § Siege breakers, the rockgnaw (T-825): the rock rings; its tunnel's lines are its own.
    const tunnel = event.type === 'TunnelHeard' || event.type === 'TunnelClose' || event.type === 'TunnelBroke';
    if (tunnel && fields['digger'] === 'rockgnaw') key = TUNNEL_ROCK[key] ?? key;
    if (event.type === 'RockgnawLoose' && fields['cause'] === 'driver') key = 'announce.rockgnaw_loose_driver';
    // 18 § Siege breakers, the powder crew (T-826): an early blast that caught more than its packer counts them.
    if (event.type === 'PowderMisfired' && Number(fields['caught'] ?? 0) > 1) key = 'announce.powder_misfired_many';
    // A blast at a drawbridge brings it down; whether the way is open is the channel's (T-870).
    if (event.type === 'PowderBlown' && fields['kind'] === 'bridge') key = 'announce.powder_blown_bridge';
    // 18 § Artifacts in captains' hands: a piece of furniture of ours is carried along, not used.
    if (event.type === 'CaptainArtifactWarned' && fields['returned'] === true) {
      const kind = this.registry.table<{ id: string; category: string }>('items').byId(String(fields['itemType']))?.category ?? '';
      if (kind.startsWith('furniture/')) key = kind === 'furniture/chair' ? 'announce.captain_artifact.seat' : 'announce.captain_artifact.piece';
    }
    if (event.type === 'EngravingDefaced' && params['place'] !== undefined && params['place'] !== '') key = 'announce.engraving_defaced_in';
    // 15 § Sulks: a tantrum's line names the piece and its room; one that found nothing to smash says so.
    if (event.type === 'SulkHappened' && fields['kind'] === 'break') key = params['piece'] === undefined ? 'announce.sulk_break_nothing' : params['place'] === '' ? 'announce.sulk_break_unplaced' : 'announce.sulk_break';
    // 18 § The revenant: brought down by no one (a fall, a drowning), he has only fallen.
    if (event.type === 'RevenantFell' && params['killer'] === undefined) key = 'announce.revenant.fell.dawn';
    // 18 § What a grave wants back.
    if (event.type === 'GraveRobbed' && params['n'] === 1) key = 'announce.grave.robbed_one';
    if (event.type === 'BeastRobbed' && event['out'] === true) key = 'announce.beast.robbed_out';
    if (event.type === 'GraveWalkerGone') {
      if (fields['how'] === 'slain') {
        const by = Number(fields['killerId'] ?? 0) as EntityId;
        if (readers.entities.has(by, C.Building)) key = 'announce.grave.gone.slain_trap';
        else if (params['killer'] === undefined) key = 'announce.grave.gone.slain_plain';
      } else if (fields['how'] !== 'has' && fields['again'] !== true) key = 'announce.grave.gone.dawn_last';
      else if (fields['how'] === 'dawn' && (fields['took'] as readonly unknown[] | undefined)?.length) key = 'announce.grave.gone.dawn_part';
    }
    // A tunnel line with no tile keeps a line with no side.
    if ((tunnel || event.type === 'EngravingDefaced') && params['side'] === undefined) key = TUNNEL_UNPLACED[key] ?? key;
    // 14 § Room behaviors, Bedroom: who has taken the dormitory, by title when he has one (T-1643).
    if (event.type === 'RoomAssigned') {
      const id = Number(fields['dwarfId'] ?? 0) as EntityId;
      const title = readers.entities.get(id, C.Title)?.title;
      const beds = Number(fields['beds'] ?? 0);
      params['who'] = title !== undefined && title !== 'none' && this.strings.has(`ui.title.${title}`)
        ? this.strings.get('announce.bedroom_taken.title', { title: this.strings.get(`ui.title.${title}`) }) : this.creatureLabel(readers, id, false);
      params['zone'] = zoneName({ readers, strings: this.strings }, Number(fields['zoneId'] ?? 0) as EntityId);
      params['beds'] = this.strings.get(beds === 2 ? 'announce.bedroom_taken.two' : 'announce.bedroom_taken.all', { n: beds });
    }
    // 16 § Squads, Standing down.
    if (event.type === 'AlertChanged' && Array.isArray(fields['back'])) {
      key = 'announce.alert_changed.back';
      const back = fields['back'] as EntityId[];
      Object.assign(params, { n: back.length, squads: this.squadNames(readers, back) });
    }
    // 17 § Registrations: what will be done about an infection (T-1643).
    if (event.type === 'InfectionStarted' && typeof creatureId === 'number' && readers.entities.has(creatureId, C.Attributes)) {
      const care = infectionCare(readers, creatureId);
      if (care !== null && (care.how !== 'no_medic' || othersWell(readers, creatureId))) {
        key = `announce.infection.${care.how}`;
        params['n'] = care.n;
        params['cure'] = itemName(this.registry, this.strings, care.item);
        if (care.how === 'no_cure') params['todo'] = cureTodo({ readers, registry: this.registry, strings: this.strings });
      }
    }
    // 12 § Registrations: the order the missing input holds up (T-1641).
    if (key === 'announce.workshop_missing_input' && typeof fields['workshopId'] === 'number' && typeof fields['input'] === 'string') {
      const order = orderWaitingFor({ readers, registry: this.registry, strings: this.strings }, fields['workshopId'], fields['input']);
      if (order !== null) {
        params['recipe'] = order;
        key = 'announce.workshop_missing_input.order';
      }
    }
    // A line never shows a raw `{dwarf}`: a subject the readers no longer know is "a dwarf".
    if (event.type === 'WentPastBeast' || event.type === 'WoundedCutOff') params['beasts'] = theKeptBeasts(readers, this.registry, this.strings, Number(fields['dwarfId']));
    if (params['dwarf'] === undefined) params['dwarf'] = this.strings.get('announce.unknown_dwarf');
    const said = this.voiced(key, params, whenOf(event, readers, this.voices, params));
    remember(event, this.voices);
    // 18 § Registrations: under a Calm alert a raid's danger line says what the alert does and its keys, as true then.
    // 03 § Sealed vaults: a carving read names the artifact.
    const stay = event.type === 'AlertChanged' && Array.isArray(fields['stay']) ? fields['stay'] as EntityId[] : [];
    const own = stay.length > 0 ? this.strings.get('announce.alert_changed.stay', { n: stay.length, squads: this.squadNames(readers, stay) }) : raidArrival(fields) ? beastTail(this.strings, this.registry, readers, fields, String(params['name'] ?? '')) ?? calmTail(this.strings, readers) : this.beastWarnedTail(fields) ?? this.carvingTail(event) ?? this.spentTail(fields, readers) ?? this.revenantTail(event, readers) ?? this.feastTail(fields, event.type, readers) ?? this.depotTail(event, readers) ?? this.roomTail(event, readers);
    // 27: who of ours is out and does not know of it.
    const abroad = event.type === 'ThreatWarning' ? awayWarned({ readers, registry: this.registry, strings: this.strings }) : null;
    const tail = own === null ? abroad : abroad === null ? own : `${abroad} ${own}`;
    // 18 § Stealth: an ambush comes with no warning, so the door that locks on alert is not locked.
    const door = event.type === 'AmbushSprung' && readers.has('18') && readers.of<ThreatsReader>('18').openFrontDoor() !== 0 ? `${this.strings.get('announce.ambush_sprung.door_open')} ` : '';
    const text = tail === null ? `${said} ${door}`.trimEnd() : `${said} ${door}${tail}`;
    // A tantrum's line shows the piece it smashes, not the sulker.
    // A pet's adoption shows the pet, not its dwarf (08 § Player-facing behavior).
    const pet = event.type === 'PetAdopted' && typeof fields['animalId'] === 'number' ? fields['animalId'] : undefined;
    const focus = (pet === undefined ? undefined : entityTile(readers, pet)) ?? sulkPiece(event, readers)?.tile ?? focusOf(event, readers) ??
      (event.type === 'StockpileFull' ? zoneFocus(readers, fields['id']) : event.type === 'MidwinterCalled' || event.type === 'MidwinterFeast' || event.type === 'HarvestEvening' ? feastTile(readers) : undefined);
    const category = killTold ? 'combat' : spec.category;
    let severity = spec.severity;
    if (event.type === 'CreatureDied' && typeof creatureId === 'number' && !dwarfDeath) {
      severity = petDeath ? 'alert' : 'note';
    }
    // 17 § Registrations: a foe's or a wild animal's lost limb is the fight's news (the Combat tab), a tame one's a note, and one's that is gone none; a foe's infection is its own affair.
    if ((event.type === 'LimbLost' || event.type === 'InfectionStarted') && typeof creatureId === 'number' && !readers.entities.has(creatureId, C.Brain)) {
      const faction = readers.entities.get(creatureId, C.Creature)?.faction;
      const ours = faction === 'fortress';
      if (event.type === 'InfectionStarted') {
        if (faction === undefined || !ours) return null;
      } else {
        if (faction === undefined && fields['species'] === this.registry.table('creatures').index('dwarf')) return null;
        if (!ours) return this.done(this.append('note', text, tick, focus, 'combat', key));
      }
      severity = 'note';
    }
    // 15 § Registrations: a quarrel says with whom; both dwarves' "Had an argument." is then no line of its own.
    if (key === 'announce.sulk.argue' && Number(fields['partnerId'] ?? 0) !== 0 && readers.entities.has(Number(fields['partnerId']), C.Creature)) {
      const one = this.strings.get('announce.sulk.argue.with', { ...params, other: this.creatureLabel(readers, Number(fields['partnerId']) as EntityId, false) });
      if (typeof creatureId === 'number' && readers.entities.has(creatureId, C.Brain)) return this.announceCrowd(readers, creatureId, key, params, one, severity, tick, focus);
    }
    if (LOG_CROWDS.includes(key) && typeof creatureId === 'number' && readers.entities.has(creatureId, C.Brain)) return this.announceCrowd(readers, creatureId, key, params, text, severity, tick, focus);
    // 08 § Registrations: two cats, one dwarf, one hour: one line.
    if (event.type === 'PetAdopted') {
      const open = this.adopted;
      const dwarfId = Number(fields['dwarfId']);
      if (open !== null && open.dwarfId === dwarfId && tick - open.line.tick < TICKS_PER_HOUR && this.lines.includes(open.line)) {
        open.n += 1;
        const species = pet === undefined ? undefined : readers.entities.get(pet, C.Creature)?.species;
        const said = this.say('announce.pet_adopted.many', { n: open.n, dwarf: params['dwarf'] ?? '', pets: speciesPlural(species === undefined ? undefined : this.registry.table<NamedRow & { plural?: string }>('creatures').byIndex(species)) });
        open.line.text = said.text;
        open.line.key = said.key;
        return { ...this.done(open.line), folded: true };
      }
      const line = this.append(severity, text, tick, focus, category, key);
      if (pet !== undefined && readers.entities.has(pet, C.Creature)) line.subject = pet;
      this.adopted = { dwarfId, line, n: 1 };
      return this.done(line);
    }
    // 08 § Registrations: a horde among the animals is one line after the first few, with their number.
    if (this.slain !== null && tick - this.slain.tick > LOG_ANIMALS_KILLED_TICKS) this.slain = null;
    if (event.type === 'LimbLost' && this.slain !== null && this.slain.n > LOG_ANIMALS_KILLED_MIN) return null;
    if (event.type === 'CreatureDied' && !dwarfDeath && fields['faction'] === 'fortress' && this.byFoe(fields, readers)) {
      const run = this.slain ??= { n: 0, tick, line: null };
      run.n += 1;
      run.tick = tick;
      if (run.n > LOG_ANIMALS_KILLED_MIN) return this.animalsKilled(run, this.zoneWords(readers, fields['tile']), tick, focus);
    }
    // 14 § Registrations: a room the log has already told as fine as this, or finer, is no news (a chair moved and put back).
    if (key === 'announce.room_quality' && this.roomTold(String(params['room'] ?? ''), Number(fields['tier']))) severity = 'note';
    // A blow that does no damage says so, rather than "0 edge".
    if (key === 'announce.attack_resolved.hit' && fields['amount'] === 0) {
      return this.done(this.append(severity, this.strings.get('announce.attack_harmless', params), tick, focus, category, 'announce.attack_harmless'));
    }
    // 08 § Registrations (T-1793): what comes in a cavern nobody can walk to can be neither hunted nor feared.
    if (key === 'announce.animal_spawned' && focus !== undefined && inClosedCavern(readers, focus)) return null;
    if (key === 'announce.animal_spawned') return this.announceWild(fields['species'], text, tick, focus, spec);
    if (key === 'announce.hunt_escaped' && !this.huntNews(fields['species'], String(params['species']), readers)) return null;
    // A seasonal note already told this season (a stockpile full again) adds no line.
    if (LOG_SEASON_NOTES.includes(key) && this.toldThisSeason(key, text, tick)) return null;
    // An idle workshop's order is told once: after that its own row says it (T-1793).
    if (key === 'announce.workshop_missing_input.order' && this.toldThisYear(key, text, tick)) return null;
    // 11 § Blocking and retry, *Where one of us fell*: nobody goes there now, and the key that says so for longer.
    const offer = dwarfDeath && typeof creatureId === 'number' ? leaveOffer({ readers, registry: this.registry, strings: this.strings }, creatureId) : '';
    const done = this.appendStanding(severity, offer === '' ? text : `${text} ${offer}`, tick, focus, category, key);
    if (pet !== undefined && readers.entities.has(pet, C.Creature)) done.line.subject = pet;
    // 21 § Registrations: the newcomers a named wave's line names, in its order.
    if (key === 'announce.immigrant_named' || key === 'announce.immigrants_named') done.line.named = immigrantIds(fields);
    if (event.type === 'ImmigrantsArrived') this.tradesLeft(fields, readers, tick);
    if (event.type === 'MidwinterFeast' || event.type === 'HarvestEvening') this.feastMourned(stringsOf(fields['names']), tick, focus);
    if (dwarfDeath && typeof creatureId === 'number') this.rememberDeath(creatureId, done.line, key, params, tick);
    return done;
  }

  /**
   * 11 § Blocking and retry, *Where one of us fell*: what becomes of a body that lies where a beast is about. Those of one tick
   * are one line, with every name.
   */
  private announceAwaited(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const env = { readers, registry: this.registry, strings: this.strings };
    const place = deathPlaces(readers).find((p) => p.id === fields['id']);
    const how = fields['how'] === 'wait' && place?.waits !== true ? 'now' : String(fields['how']);
    const last = this.awaited;
    const same = last !== null && last.tick === tick && last.how === how && this.lines.includes(last.line);
    const names = [...(same ? last.names : []), String(fields['name'] ?? '')];
    const who = names.length === 1 ? names[0] as string : this.strings.get('announce.list_and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] as string });
    const beast = place === undefined ? this.strings.get('announce.keep_out.beast') : deathWaitWords(env, place).beast;
    const said = this.say(`announce.dead_awaited.${how}`, { who, beast, n: names.length, days: DEATH_WAIT_DAYS });
    if (same) {
      last.line.text = said.text;
      this.awaited = { ...last, names };
      return null;
    }
    const focus = typeof fields['tile'] === 'number' && fields['tile'] >= 0 ? fields['tile'] : undefined;
    const line = this.append(spec.severity, said.text, tick, focus, spec.category, said.key);
    this.awaited = { tick, how, names, line };
    return { line, severity: spec.severity, focus };
  }

  /** The last adoption's line, and how many of its kind took to the same dwarf within the hour (not saved). */
  private adopted: { readonly dwarfId: EntityId; readonly line: LogLine; n: number } | null = null;
  /** The hall's animals killed one after another: how many, when the last was, and their line once there is one (not saved). */
  private slain: { n: number; tick: number; line: LogLine | null } | null = null;

  /** A death by a creature that is none of ours: a foe's or a wild beast's, alive or not by now. */
  private byFoe(fields: Record<string, unknown>, readers: ReaderSet): boolean {
    const killer = Number(fields['killerId'] ?? 0);
    if (killer === 0) return false;
    const faction = readers.entities.get(killer, C.Creature)?.faction;
    return faction === undefined ? typeof fields['killerSpecies'] === 'number' && fields['killerSpecies'] !== this.registry.table('creatures').index('dwarf') : faction !== 'fortress';
  }

  /** 08 § Registrations: the one line of the animals killed after the first few; it goes to the latest, and its number grows in place. */
  private animalsKilled(run: { n: number; line: LogLine | null }, place: string, tick: number, focus: TileIndex | undefined): Announced {
    const open = run.line !== null && this.lines.includes(run.line) ? run.line : null;
    const said = this.say(place === '' ? 'announce.animals_killed.nowhere' : 'announce.animals_killed', { place, n: run.n });
    if (open === null) return this.done(run.line = this.append('alert', said.text, tick, focus, undefined, said.key));
    open.text = said.text;
    open.key = said.key;
    open.tick = tick;
    if (focus !== undefined) open.focus = focus;
    return { ...this.done(open), folded: true };
  }

  /** The line of the bodies left or fetched this tick ({@link announceAwaited}). */
  private awaited: { readonly tick: number; readonly how: string; readonly names: readonly string[]; readonly line: LogLine } | null = null;

  /**
   * 08 § Registrations (T-1641): the harmless wild animals of one kind that arrive in one tick are one line.
   * The log tells of the first of each kind ("A deer has arrived.", "3 deer have arrived."); after that only
   * of a herd, `HERD_NEWS_MIN` or more of a kind of at least size `HERD_NEWS_SIZE`, once a season.
   */
  private announceWild(speciesOf: unknown, one: string, tick: number, focus: TileIndex | undefined, spec: AnnouncementSpec): Announced | null {
    const table = this.registry.table<NamedRow & { id: string; plural?: string; size?: number }>('creatures');
    const row = typeof speciesOf === 'string' ? table.byId(speciesOf) : typeof speciesOf === 'number' ? table.byIndex(speciesOf) : undefined;
    const species = row?.id ?? String(speciesOf);
    const many = (n: number): string => this.strings.get('announce.animals_spawned', { n, species: row === undefined ? species : speciesPlural(row) });
    const group = this.arriving !== null && this.arriving.species === species && this.arriving.tick === tick ? this.arriving : (this.arriving = { species, tick, n: 0, line: null });
    group.n += 1;
    if (group.line !== null) {
      group.line.text = many(group.n);
      group.line.key = 'announce.animals_spawned';
      return null;
    }
    const herds = this.lines.filter((l) => l.key === 'announce.animals_spawned' && l.text.replace(/^\d+/, '0') === many(0));
    if (herds.length > 0 || this.lines.some((l) => l.key === 'announce.animal_spawned' && l.text === one)) {
      const season = (t: number): number => Math.floor(dayIndexOf(t) / DAYS_PER_SEASON);
      if (group.n < HERD_NEWS_MIN || (row?.size ?? 0) < HERD_NEWS_SIZE || herds.some((l) => season(l.tick) === season(tick))) return null;
    }
    group.line = this.append(spec.severity, group.n === 1 ? one : many(group.n), tick, focus, spec.category, group.n === 1 ? 'announce.animal_spawned' : 'announce.animals_spawned');
    return this.done(group.line);
  }

  /** 09 § Registrations (T-1641): an animal that got away from its hunter is told for the first of its kind, and for a dangerous one each time. */
  private huntNews(speciesOf: unknown, species: string, readers: ReaderSet): boolean {
    if ((typeof speciesOf === 'string' || typeof speciesOf === 'number') && readers.has('08') && readers.of<AnimalsReader>('08').isDangerous(speciesOf)) return true;
    return !this.lines.some((l) => l.key === 'announce.hunt_escaped' && this.templateOf('announce.hunt_escaped').exec(l.text)?.groups?.['species'] === species);
  }

  /** Each game hour: the stockpiles that were filling and now have things on all their tiles are told full; one with room again is not (T-1641). */
  private announceFilled(readers: ReaderSet, tick: number): void {
    for (const id of Array.from(this.filling)) {
      const full = pileFull(readers, id);
      if (full === 'coming' || (full === 'lies' && !wantsRoom(readers, id))) continue;
      this.filling.delete(id);
      if (full === 'free') continue;
      const text = this.strings.get('announce.stockpile_full', { zone: stockpileName({ readers, strings: this.strings }, id) });
      if (!this.toldThisSeason('announce.stockpile_full', text, tick)) this.append('note', text, tick, zoneFocus(readers, id), undefined, 'announce.stockpile_full');
    }
  }

  /** 18 § Great beasts: a beast's warning ends with where its answer stands; the black hound's says it itself. Null for any other line. */
  private beastWarnedTail(fields: Record<string, unknown>): string | null {
    return fields['type'] === 'ThreatWarning' && fields['kind'] === 'beast' && typeof fields['marked'] !== 'number' ? this.strings.get('announce.beast.answers') : null;
  }

  /** 19 § Player-facing behavior: a raid's or a siege's warning ends with the traps that are spent. */
  private spentTail(fields: Record<string, unknown>, readers: ReaderSet): string | null {
    const spent = fields['type'] === 'ThreatWarning' && fields['kind'] !== 'beast' ? spentTraps(this.strings, this.registry, readers) : [];
    return spent.length === 0 ? null : spent.map((s) => s.text).join(' ');
  }

  /** 03 § Sealed vaults, the artifact: "The carving names a weapon, lightly cut."; null for a vault that holds none. */
  private carvingTail(event: GameEvent): string | null {
    if (event.type !== 'VaultCarvingRead' || typeof event['artClass'] !== 'string') return null;
    return this.strings.get('announce.vault_carving_names', {
      class: this.strings.get(`ui.vault.art.${event['artClass']}`), cut: this.strings.get(`ui.vault.cut.${String(event['artCut'])}`),
    });
  }

  /**
   * 18 § The revenant: what a line of his ends with. He fell, and will rise again while his skull lies
   * unburied, and how often the hall has struck him down, from the third time; his skull is buried, and
   * only autumn will tell.
   */
  private revenantTail(event: GameEvent, readers: ReaderSet): string | null {
    if (event.type === 'RemainsBuried') {
      const skull = readers.has('18') ? readers.of<ThreatsReader>('18').revenant?.()?.skullId : undefined;
      return skull !== undefined && skull === event['itemId'] ? this.strings.get('announce.revenant.autumn_will_tell') : null;
    }
    if (event.type !== 'RevenantFell') return null;
    const times = Number(event['times'] ?? 0);
    const parts = [
      ...(event['again'] === true ? [this.strings.get('announce.revenant.again')] : []),
      ...(event['by'] === 'slain' && times >= REVENANT_TIMES_TOLD ? [this.strings.get('announce.revenant.times', { n: times })] : []),
    ];
    return parts.length === 0 ? null : parts.join(' ');
  }

  /**
   * 05 § Player-facing behavior, a fire that spreads ({@link fireSays}): a fire has one alert when it has grown,
   * whose words keep up with it where it stands, one more when it first reaches something of the hall's, and one
   * note when it is out. A `FireStarted` on a tile lightning struck within `LIGHTNING_FIRE_TICKS` makes no line,
   * nor one beside a fire that burns; any other keeps its own alert, which takes the words of the fire it grows to.
   * What raiders set fire to (`set`) is told by its own line.
   */
  private announceFire(event: GameEvent, readers: ReaderSet, tick: number): Announced | null {
    const fields = event as unknown as Record<string, unknown>;
    if (fields['set'] === true || !readers.has('05')) return null;
    const materials = readers.of<MaterialsReader>('05');
    const named = new Set(Array.isArray(fields['tiles']) ? fields['tiles'] as TileIndex[] : [fields['tile'] as TileIndex]);
    const fires = this.history.fires ??= firesFound(readers, materials.burningTiles().filter((t) => !named.has(t) && materials.burnableTile(t)));
    if (event.type === 'FireStarted') {
      const tile = fields['tile'];
      if (typeof tile !== 'number') return null;
      for (const [struck, at] of this.strikes) if (tick - at > LIGHTNING_FIRE_TICKS) this.strikes.delete(struck);
      const lightning = this.strikes.delete(tile);
      if (fireNear(readers, fires, tile) !== undefined) return this.announceFire({ type: 'FireSpread', tiles: [tile] } as unknown as GameEvent, readers, tick);
      const fire = newFire(readers, tile);
      fires.push(fire);
      if (lightning) return null;
      fire.told = true;
      const line = this.append('alert', this.strings.get('announce.fire_started'), tick, tile, undefined, 'announce.fire_started');
      // A second fire's alert merged into the day's line goes to the newer fire.
      line.focus = tile;
      return this.done(line);
    }
    let shown: Announced | null = null;
    for (const said of fireSays({ readers, registry: this.registry, strings: this.strings }, fires, event)) {
      if (said.what === 'grows') {
        const line = [...this.lines].reverse().find((l) => l.focus === said.focus && FIRE_BURNS.has(l.key ?? ''));
        if (line !== undefined) { line.text = said.text; line.key = said.key; line.count = 1; }
        continue;
      }
      const line = this.append(said.what === 'out' ? 'note' : 'alert', said.text, tick, said.focus, undefined, said.key);
      if (shown === null || said.what === 'burning') shown = this.done(line);
    }
    return shown;
  }

  /**
   * 24 § Announcements and the log: a later death of a fight that paused at its first says how many
   * have fallen since (`announce.fallen_since_pause`; with the auto-pause off, how many have fallen in
   * the fight, `announce.fallen_in_fight`): "Njal Ironvein has been killed by a goblin. Fallen since
   * the pause: 2.". The line keeps its death's key; the titles its death vacates keep the count.
   */
  countFallen(line: LogLine, key: 'announce.fallen_since_pause' | 'announce.fallen_in_fight', n: number): void {
    for (const record of this.deaths.values()) if (record.line === line) record.fallen = { key, n };
    line.text = this.strings.get(key, { death: line.text, n });
  }

  /** The tick of the latest blow of the fortress's engagements ({@link engage}), or null before any (the fight watch reads it). */
  get lastBlow(): number | null {
    return this.engagements.length === 0 ? null : Math.max(...this.engagements.map((f) => f.last));
  }

  /** A fortress dwarf's death line, kept a day for the titles its death vacates (`announceTitlesVacated`). */
  private rememberDeath(id: number, line: LogLine, key: string, params: Record<string, string | number>, tick: number): void {
    for (const [dead, record] of this.deaths) if (tick - record.tick > TICKS_PER_DAY) this.deaths.delete(dead);
    this.deaths.set(id, { line, key, params, tick, name: String(params['dwarf'] ?? params['name'] ?? ''), titles: [] });
  }

  /**
   * 10 § Titles: a title holder's death vacates its titles (`TitleAssigned { dwarfId: 0, previousId }`
   * after its `CreatureDied`). The death line names the titles ("Jorund Saltvein, Thane, has bled to
   * death."), and one alert per death says they are vacant and how to fill them ("Jorund Saltvein was
   * the Thane and the Broker. The titles are vacant: [u] [t] names others."). The first title opens
   * the alert; each later one changes both lines in place and returns null.
   */
  private announceTitleVacated(fields: Record<string, unknown>, record: DeathRecord, tick: number): Announced | null {
    const title = String(fields['title'] ?? '');
    const word = this.strings.has(`ui.title.${title}`) ? this.strings.get(`ui.title.${title}`) : title.replace(/_/g, ' ');
    if (!record.titles.includes(word)) record.titles.push(word);
    const listed = (words: readonly string[]): string => words.length === 1 ? words[0] as string
      : this.strings.get('announce.list_and', { list: words.slice(0, -1).join(', '), last: words[words.length - 1] as string });
    // "Thane and Broker" after the name; "the Thane and the Broker" after "was".
    const titled = this.strings.get('announce.titled_name', { name: record.name, titles: listed(record.titles) });
    const death = capitalize(this.strings.get(record.key, { ...record.params, name: titled, dwarf: titled }));
    record.line.text = record.fallen === undefined ? death : this.strings.get(record.fallen.key, { death, n: record.fallen.n });
    const the = record.titles.map((t, k) => k === 0 ? t : this.strings.get('announce.the_title', { title: t }));
    const said = this.say(record.titles.length === 1 ? 'announce.title_vacated_died' : 'announce.title_vacated_died_many', { dwarf: record.name, titles: listed(the) });
    if (record.vacated !== undefined && this.lines.includes(record.vacated)) {
      record.vacated.text = capitalize(said.text);
      record.vacated.key = said.key;
      record.vacated.tick = tick;
      return null;
    }
    record.vacated = this.append('alert', said.text, tick, record.line.focus, undefined, said.key);
    return this.done(record.vacated);
  }

  private done(line: LogLine): Announced {
    return { line, severity: line.severity, focus: line.focus };
  }

  /**
   * 16 § Combat log: a blow between a fortress creature and a foe opens the fortress's engagement
   * line, an alert ("4 dwarves and a dog are fighting 9 goblin warriors and a goblin captain."), or
   * refreshes the open one: its text counts everyone who has fought in it, it takes the time and the
   * place of the latest blow, and it keeps its place in the log. A foe is a raider or a creature of
   * the Deep, a wild animal that attacks, or anything that strikes a fortress creature (a fortress
   * creature hunting a deer is no engagement). The engagement ends when no blow of it has come for
   * `LOG_ENGAGEMENT_TICKS`. A cavern monster or a creature of the Deep makes it a danger line in the
   * words of the place: in the halls ({@link inHalls}) with the Calm tail ("A blind stalker is in the
   * halls! 3 dwarves are fighting it. The alert is Calm: …"), on a cavern's ground the cavern's ("A
   * blind stalker is fighting Bera Saltheart in cavern 2."); an open line turns into one at the first
   * such blow, and from the cavern's into the halls'. Ours are the living, with the dead named after
   * them (T-1783). A civilian who has fought alone outside for an hour under Calm adds how to send help
   * ({@link helpTail}), and the line is told anew that once. It is news once as it begins and once as it comes into the halls,
   * however many lines it takes: any other is `held`, and so is one that only guards at their post are in ({@link atPost}), until a dwarf who
   * is no soldier on duty is drawn in or it is fought in the halls away from the post (T-1889). Returns the line it opened, turned or told
   * anew; null when it refreshed one or the blow is none of the fortress's.
   */
  engage(event: GameEvent, readers: ReaderSet, tick: number): Announced | null {
    const fields = event as unknown as Record<string, unknown>;
    if (event.type === 'CreatureDied') this.fighterFell(Number(fields['id']), tick);
    if (event.type !== 'AttackResolved') return null;
    const attacker = fields['attackerId'];
    const defender = fields['defenderId'];
    if (typeof attacker !== 'number' || typeof defender !== 'number') return null;
    if (this.ofVermin(event, readers)) return null;
    const open = this.openFight(attacker, defender, readers, tick);
    const side = (id: number): 'ours' | 'foe' | 'other' | null => {
      if (open?.ours.some((f) => f.id === id) === true) return 'ours';
      if (open?.foes.some((f) => f.id === id) === true) return 'foe';
      const creature = readers.entities.get(id, C.Creature);
      if (creature === undefined) return null;
      if (creature.faction === 'fortress') return 'ours';
      if (creature.faction.startsWith('hostile') || creature.faction === 'deep') return 'foe';
      if (creature.faction === 'wild' && readers.entities.get(id, C.Wild)?.state === 'attack') return 'foe';
      return 'other';
    };
    const a = side(attacker);
    const d = side(defender);
    let ours: number;
    let foe: number;
    if (a === 'ours' && d === 'foe') {
      ours = attacker;
      foe = defender;
    } else if (d === 'ours' && (a === 'foe' || a === 'other')) {
      ours = defender;
      foe = attacker;
    } else {
      // A blow of the open engagement on a creature already gone (a killing blow) only keeps it open.
      const known = (s: typeof a): boolean => s === 'ours' || s === 'foe';
      if (open !== null && ((known(a) && d === null) || (known(d) && a === null))) open.last = tick;
      return null;
    }
    const focus = focusOf({ type: 'AttackResolved', defenderId: defender, attackerId: attacker } as unknown as GameEvent, readers);
    const party = readers.entities.get(foe, C.Hostile)?.partyId ?? 0;
    const guard = atPost(readers, ours) ? focus ?? null : null;
    const before = open === null ? this.foughtBefore(foe, party, ours, tick) : undefined;
    const fight: Engagement = open ?? { line: { tick, severity: 'alert', text: '', count: 1 }, ours: [], foes: [], last: tick, where: '', cavern: 0, tail: '', since: tick,
      at: null, parties: new Set(), fight: before?.fight ?? (this.fights += 1), told: before?.told ?? {}, guarded: guard };
    if (party !== 0) fight.parties.add(party);
    if (focus !== undefined) fight.at = focus;
    this.enlist(fight.ours, ours, readers);
    this.enlist(fight.foes, foe, readers);
    fight.last = tick;
    if (readers.entities.get(foe, C.Hostile)?.rose !== undefined) this.restlessBlows.set(foe, tick);
    // A cavern or Deep foe makes the line a danger line; an open one turns into it once, and once more when it comes into the halls.
    let turned = false;
    if (fight.where !== 'halls' && focus !== undefined && fight.foes.some((f) => f.deep)) {
      const cavern = cavernOver(readers.map, focus);
      const where = atVein(readers, focus) ? 'vein' : inHalls(readers, focus) ? 'halls' : cavern !== 0 ? 'cavern' : fight.where;
      turned = where !== fight.where;
      fight.where = where;
      if (cavern !== 0) fight.cavern = cavern;
    }
    // T-1889: what guards hold at their post is let run; whoever else is drawn in, or the halls away from the post, stops the game as a fight that begins.
    let broken = false;
    if (guard !== null && fight.guarded !== null) fight.guarded = guard;
    else if (open !== null && open.guarded !== null) {
      const duty = onDuty(readers, ours);
      const beside = duty && focus !== undefined && tilesApart(readers, open.guarded, focus) <= GUARD_TILES;
      broken = !beside && (fight.where === 'halls' || (readers.entities.has(ours, C.Brain) && !duty));
      if (broken) fight.guarded = null;
    }
    // T-1768: a foe up a shaft is looked for in vain on the level of the one it fights.
    const [mine, its] = [readers.entities.get(ours, C.Position), readers.entities.get(foe, C.Position)];
    const at = mine === undefined || its === undefined || mine.z === its.z ? '' : this.strings.get('announce.engagement.foe_at', { x: its.x, y: its.y, z: its.z });
    const help = fight.where === '' && tick - fight.since >= FIGHT_HELP_TICKS ? helpTail(this.strings, readers, fight.ours.filter((f) => f.fallen !== true).map((f) => f.id), fight.foes.map((f) => f.id)) : '';
    fight.tail = [at, fight.where === 'halls' ? calmTail(this.strings, readers) ?? '' : '', help].filter((t) => t !== '').join(' ');
    // T-1872: the line is told anew once, when it first says how to send help.
    const helps = help !== '' && fight.help !== true;
    if (helps) fight.help = true;
    const said = this.fightText(fight);
    if (open !== null) {
      open.line.text = said.text;
      open.line.key = said.key;
      open.line.tick = tick;
      if (focus !== undefined) open.line.focus = focus;
      open.line.subject = foe;
      if (turned) open.line.severity = 'danger';
      return broken || turned || helps ? this.fightDone(open) : null;
    }
    const line = this.append(fight.where === '' ? 'alert' : 'danger', said.text, tick, focus, 'combat', said.key);
    line.subject = foe;
    const opened: Engagement = { ...fight, line };
    this.engagements = [...this.engagements.filter((f) => tick - f.last <= FIGHT_QUIET_TICKS), opened];
    return this.fightDone(opened);
  }

  private fightDone(fight: Engagement): Announced {
    const { told } = fight;
    const inside = fight.where === 'halls';
    const news = fight.line.severity === 'danger' && fight.guarded === null && (inside ? told.halls : told.begun) !== true;
    if (news) told.begun = true;
    if (news && inside) told.halls = true;
    return { ...this.done(fight.line), ...(news || fight.line.severity !== 'danger' ? {} : { held: true as const }) };
  }

  /**
   * The engagement of the last day that a blow after a quiet goes on with: a raiding party's or raider's, or one of the same two. A beast of the caverns
   * or the Deep that comes on somebody else of ours by then begins a new fight: he is in danger, and nobody has been told.
   */
  private foughtBefore(foe: number, party: EntityId, ours: number, tick: number): Engagement | undefined {
    return this.engagements.filter((f) => tick - f.last <= FIGHT_QUIET_TICKS
      && ((party !== 0 && f.parties.has(party)) || f.foes.some((x) => x.id === foe && (!x.deep || f.ours.some((o) => o.id === ours))))).pop();
  }

  /**
   * The fight a dwarf of ours died in (24 § Announcements and the log, Deaths in a fight), by its number: the latest of the last day that names it, else
   * the one its killer or one of his party is in, else, of one who bled to death of a wound no line knows of, the latest; null for none.
   */
  fightOf(id: number, killer: number, readers: ReaderSet, tick: number): number | null {
    const late = this.engagements.filter((f) => tick - f.last <= FIGHT_QUIET_TICKS);
    const party = readers.entities.get(killer, C.Hostile)?.partyId ?? 0;
    return (late.filter((f) => f.ours.some((x) => x.id === id)).pop()
      ?? late.filter((f) => f.foes.some((x) => x.id === killer) || (party !== 0 && f.parties.has(party))).pop() ?? late.pop())?.fight ?? null;
  }

  /** One of an engagement of the last day has died: its line counts the living and names the dead (T-1783). An older line keeps its words: that fight is over. */
  private fighterFell(id: number, tick: number): void {
    for (const fight of this.engagements) {
      if (tick - fight.last > FIGHT_QUIET_TICKS) continue;
      const fighter = [...fight.ours, ...fight.foes].find((f) => f.id === id);
      if (fighter === undefined) continue;
      fighter.fallen = true;
      const said = this.fightText(fight);
      fight.line.text = said.text;
      fight.line.key = said.key;
    }
  }

  /**
   * The fight a blow belongs to: the latest that the foe or one of its party is in, else, within `FIGHT_NEAR_TILES` of its last blow, the latest that
   * the one of ours is in, else the latest of its kind there. A beast of the caverns or the Deep and a wolf at the farms are two
   * fights with a line each: one line would put the wolf in the halls. So are two foes far from each other (T-1889): the second is news.
   */
  private openFight(attacker: number, defender: number, readers: ReaderSet, tick: number): Engagement | null {
    const named = (f: Engagement, id: number): boolean => [...f.ours, ...f.foes].some((x) => x.id === id);
    // The same two at it again within half a day are no news: the line they stand in is theirs still.
    const open = this.engagements.filter((f) => this.lines.includes(f.line)
      && tick - f.last <= (named(f, attacker) && named(f, defender) ? LOG_ENGAGEMENT_SAME_TICKS : LOG_ENGAGEMENT_TICKS));
    const latest = (of: readonly Engagement[]): Engagement | null => of.reduce<Engagement | null>((best, f) => (best === null || f.last >= best.last ? f : best), null);
    const both = [attacker, defender];
    const deep = both.some((id) => ofTheDeep(readers.entities.get(id, C.Creature)?.faction));
    const parties = both.map((id) => readers.entities.get(id, C.Hostile)?.partyId ?? 0).filter((p) => p !== 0);
    const at = focusOf({ type: 'AttackResolved', defenderId: defender, attackerId: attacker } as unknown as GameEvent, readers);
    const near = open.filter((f) => f.at === null || at === undefined || tilesApart(readers, f.at, at) <= FIGHT_NEAR_TILES);
    return latest(open.filter((f) => f.foes.some((x) => both.includes(x.id)) || parties.some((p) => f.parties.has(p))))
      ?? latest(near.filter((f) => both.some((id) => named(f, id)))) ?? latest(near.filter((f) => f.foes.some((x) => x.deep) === deep));
  }

  /**
   * An engagement's words: "A blind stalker is in the halls! 3 dwarves are fighting it. Aud Pineward has fallen.", "2 cave
   * crawlers are fighting Asa Forgehall in cavern 1.", "4 dwarves and a dog are fighting 9 goblin warriors and a goblin
   * captain." A cavern's beasts are counted living, while one of them lives; other foes as many as have fought.
   */
  private fightText(fight: Engagement): Said {
    const living = (side: readonly Fighter[]): readonly Fighter[] => side.filter((f) => f.fallen !== true);
    const many = (side: readonly Fighter[]): string => side.length === 1 ? 'one' : 'many';
    const ours = living(fight.ours);
    const dead = fight.ours.filter((f) => f.fallen === true);
    const foes = fight.where === '' || living(fight.foes).length === 0 ? fight.foes : living(fight.foes);
    const params = { ours: this.fightersText(ours), foes: this.fightersText(foes), cavern: fight.cavern };
    const said = ours.length === 0
      ? this.say(`announce.engagement.${fight.where === '' ? 'over' : fight.where}.${fight.where === '' ? many(dead) : many(foes)}_none`, { ...params, fallen: this.fightersText(dead) })
      : fight.where === 'halls' ? this.say(`announce.engagement.halls.${many(foes)}_${many(ours)}`, { ...params, ours: capitalize(params.ours) })
        : fight.where !== '' ? this.say(`announce.engagement.${fight.where}.${many(foes)}`, params)
          : this.say(`announce.engagement.${many(ours)}`, params);
    const fallen = dead.length === 0 || (ours.length === 0 && fight.where === '') ? ''
      : capitalize(this.strings.get(`announce.engagement.fallen.${many(dead)}`, { fallen: this.fightersText(dead) }));
    // With every foe down there is nobody to send a squad at, nor a place where one stands.
    const tail = living(fight.foes).length === 0 ? '' : fight.tail;
    return { key: said.key, text: [capitalize(said.text), fallen, tail].filter((t) => t !== '').join(' ') };
  }

  private enlist(side: Fighter[], id: number, readers: ReaderSet): void {
    if (side.some((f) => f.id === id)) return;
    const creature = readers.entities.get(id, C.Creature);
    if (creature === undefined) return;
    side.push({ id, species: creature.species, name: creature.name, deep: ofTheDeep(creature.faction) });
  }

  /** A template's words and its key (T-725). */
  private say(key: string, params: Readonly<Record<string, string | number>> = {}): Said {
    return { key, text: this.strings.get(key, params) };
  }

  /** A side of an engagement by species, in the order they joined: one by its name or "a dog", more counted ("4 dwarves"); past `LOG_FIGHT_KINDS` kinds the rest are "14 others". */
  private fightersText(fighters: readonly Fighter[]): string {
    const groups = new Map<number, Fighter[]>();
    for (const f of fighters) groups.set(f.species, [...groups.get(f.species) ?? [], f]);
    const table = this.registry.table<NamedRow & { plural?: string }>('creatures');
    const parts = [...groups.values()].map((group) => {
      const first = group[0] as Fighter;
      if (group.length === 1) return creatureWords(this.strings, this.registry, first.name, first.species);
      return `${group.length} ${speciesPlural(table.byIndex(first.species))}`;
    });
    // A siege of eleven kinds is no line: the first kinds, and how many others.
    if (parts.length > LOG_FIGHT_KINDS + 1) {
      const others = [...groups.values()].slice(LOG_FIGHT_KINDS).reduce((n, group) => n + group.length, 0);
      parts.splice(LOG_FIGHT_KINDS, parts.length, this.strings.get('announce.engagement.others', { n: others }));
    }
    if (parts.length <= 1) return parts[0] ?? '';
    return this.strings.get('announce.list_and', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
  }

  /**
   * 07 § Registrations (T-516): a frost kills a plot's crops one `CropDied { reason: frost }` each,
   * often on one hour and sometimes over a night. The kills of one crop on one plot within the
   * dedup window (`LOG_DEDUP_TICKS`, or the same day) count up in a single line ("Frost killed 12
   * plants of strawberry on Farm plot #3."); a later frost starts a new one.
   */
  private announceFrost(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced {
    const tile = typeof fields['tile'] === 'number' ? fields['tile'] : undefined;
    const zoneId = tile !== undefined && readers.has('14') ? readers.of<BuildingsReader>('14').zoneAt(tile) : 0;
    const species = String(fields['species'] ?? '');
    const key = `${zoneId}:${species}`;
    const prev = this.frostLines.get(key);
    const merges = prev !== undefined && this.lines.includes(prev.line) &&
      (tick - prev.line.tick <= LOG_DEDUP_TICKS || dayIndexOf(prev.line.tick) === dayIndexOf(tick));
    const n = merges ? prev.n + 1 : 1;
    const crop = this.registry.hasTable('plants') ? this.registry.table<NamedRow>('plants').byId(species)?.name ?? species : species;
    const plot = zoneName({ readers, strings: this.strings }, zoneId) || this.strings.get('ui.zone.type.farm_plot');
    const text = this.strings.get(spec.stringKey, { n, crop, plot });
    if (merges) {
      prev.n = n;
      prev.line.text = text.charAt(0).toUpperCase() + text.slice(1);
      prev.line.tick = tick;
      return { line: prev.line, severity: prev.line.severity, focus: prev.line.focus };
    }
    const line = this.append(spec.severity, text, tick, tile, spec.category, spec.stringKey);
    this.frostLines.set(key, { line, n });
    return { line, severity: spec.severity, focus: tile };
  }

  /** The name of the zone a tile is in; '' for none. */
  private zoneWords(readers: ReaderSet, tile: unknown): string {
    const zone = typeof tile === 'number' && tile >= 0 && readers.has('14') ? readers.of<BuildingsReader>('14').zoneAt(tile) : 0;
    return zone === 0 ? '' : zoneName({ readers, strings: this.strings }, zone);
  }

  /** The dead of one kind that a sunrise lays to rest are one line ("3 drowned dead have gone back to the water."). */
  private announceDawn(kind: string, tick: number, focus: TileIndex | undefined): Announced {
    const prev = this.dawnLine;
    const key = `announce.died.dawn.${kind}`;
    if (prev !== null && prev.kind === kind && prev.line.tick === tick && this.lines.includes(prev.line)) {
      prev.n += 1;
      prev.line.text = this.strings.get(`${key}_many`, { n: prev.n });
      return { line: prev.line, severity: prev.line.severity, focus: prev.line.focus };
    }
    const line = this.append('note', this.strings.get(key), tick, focus, undefined, key);
    this.dawnLine = { kind, line, n: 1 };
    return { line, severity: 'note', focus };
  }

  /**
   * 04 § Player-facing behavior: obsidian formed on a tile the player has not discovered has no line
   * (it is found with its cavern); the rest of a day's are one line that counts them and centres on
   * the first ("Obsidian has formed: 12 tiles near (40,45,z17).").
   */
  private announceObsidian(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const tile = typeof fields['tile'] === 'number' ? fields['tile'] : -1;
    const map = readers.map;
    if (tile < 0 || (map.flagsAt(tile) & TileFlag.Discovered) === 0) return null;
    const prev = this.obsidianLine;
    const merges = prev !== null && this.lines.includes(prev.line) && dayIndexOf(prev.line.tick) === dayIndexOf(tick);
    const n = merges ? prev.n + 1 : 1;
    const focus = merges ? (prev.line.focus ?? tile) : tile;
    const { x, y, z } = map.unpack(focus);
    const text = this.strings.get(spec.stringKey, { n, x, y, z });
    if (merges) {
      prev.n = n;
      prev.line.text = text;
      prev.line.tick = tick;
      return { line: prev.line, severity: prev.line.severity, focus: prev.line.focus };
    }
    const line = this.append(spec.severity, text, tick, focus, spec.category, spec.stringKey);
    this.obsidianLine = { line, n };
    return { line, severity: spec.severity, focus };
  }

  /** 24 § Announcements and the log, Quiet weeks: the evening's small line, with the way to whom it is about. */
  quiet(said: { readonly id: string; readonly text: string; readonly who: readonly EntityId[] }, readers: ReaderSet): LogLine {
    const about = said.who[0];
    const line = this.append('note', said.text, readers.calendar.tick, about === undefined ? undefined : entityTile(readers, about), undefined, `announce.quiet.${said.id}`);
    if (about !== undefined) line.subject = about;
    return line;
  }

  /** 10 § Mourning: a wake names the first of its dead and counts the others. */
  private announceWake(event: GameEvent, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const fields = event as unknown as Record<string, unknown>;
    const names = stringsOf(fields['names']);
    if (names.length === 0) return null;
    const key = names.length > 1 ? 'announce.wake.more' : spec.stringKey;
    const text = this.voiced(key, { name: names[0] as string, n: names.length - 1, came: Number(fields['came'] ?? 0) }, whenOf(event, readers, this.voices, {}));
    return { line: this.append(spec.severity, text, tick, undefined, spec.category, key), severity: spec.severity, focus: undefined };
  }

  /** 10 § Mourning: the Night of Names tells its reader, how many names were read and the latest of them. */
  private announceNames(event: GameEvent, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const fields = event as unknown as Record<string, unknown>;
    const n = Number(fields['count'] ?? 0);
    // The dead by name and by what they were in life (24 § Inspection, Epitaphs).
    const names = stringsOf(fields['names']).map((name) => calledDead({ readers, registry: this.registry, strings: this.strings }, name));
    if (names.length === 0) return null;
    const listed = n > names.length ? [...names, this.strings.get('announce.names_read.more', { n: n - names.length })] : names;
    const last = listed[listed.length - 1] as string;
    const list = listed.length === 1 ? last : this.strings.get('announce.list_and', { list: listed.slice(0, -1).join(', '), last });
    const key = n >= NAMES_LONG ? 'announce.names_read.long' : spec.stringKey;
    const reader = readers.entities.get(fields['readerId'] as number, C.Creature)?.name ?? '';
    // The dead that linger stood at the hearth and heard no name of theirs (10 § Mourning).
    const unread = stringsOf(fields['unread']);
    const told = this.voiced(key, { reader, n, names: list }, whenOf(event, readers, this.voices, {}));
    remember(event, this.voices);
    const tail = unread.length === 0 ? '' : ` ${this.voiced(unread.length === 1 ? 'announce.names_read.unread' : 'announce.names_read.unread_many',
      { names: unread.length === 1 ? unread[0] as string : this.strings.get('announce.list_and', { list: unread.slice(0, -1).join(', '), last: unread[unread.length - 1] as string }) })}`;
    // The last of the first seven, the first year that name is read (14 § Burial, The remembered).
    const lastOne = this.voices.last('first_seven') === undefined ? lastOfFirst(readers, stringsOf(fields['names'])) : null;
    if (lastOne !== null) this.voices.note('first_seven', lastOne);
    const first = lastOne === null ? '' : ` ${this.strings.get('announce.names_read.last_of_first', { name: lastOne })}`;
    return { line: this.append(spec.severity, `${told}${first}${tail}`, tick, undefined, spec.category, key), severity: spec.severity, focus: undefined };
  }

  /**
   * 04 § Player-facing behavior: a new mist area with no discovered tile has no line; the mist "fills
   * the hall" when one of its discovered tiles is in a zone (a room), else "fills the cavern". It
   * centres on its first discovered tile. Each is said once a day.
   */
  private announceMist(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const map = readers.map;
    const tiles = Array.isArray(fields['tiles']) ? (fields['tiles'] as unknown[]).filter((t): t is number => typeof t === 'number') : [];
    const seen = tiles.filter((t) => (map.flagsAt(t) & TileFlag.Discovered) !== 0);
    const first = seen[0];
    if (first === undefined) return null;
    const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
    const inHall = buildings !== null && seen.some((t) => buildings.zoneAt(t) !== 0);
    const key = inHall ? spec.stringKey : 'announce.mist_produced.cavern';
    // Once a day: a plate at the hall's door would tell it at every step.
    if (this.lines.some((said) => said.key === key && dayIndexOf(said.tick) === dayIndexOf(tick))) return null;
    const line = this.append(spec.severity, this.strings.get(key), tick, first, spec.category, key);
    return { line, severity: spec.severity, focus: first };
  }

  /**
   * 18 § Player-facing behavior: a `ThiefEscaped` names what was taken ("A thief has escaped with an
   * iron short sword!"). The escapes of one party within the dedup window (`LOG_DEDUP_TICKS`, or the
   * same day) are one line that counts and lists them ("Raiders have escaped with 14 goods: iron
   * bars ×6, oak logs ×7 and an iron short sword!"); bandits and raiders are named as such.
   */
  private announceTheft(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced {
    const partyId = typeof fields['partyId'] === 'number' ? fields['partyId'] : 0;
    const stolen = stolenOf(this.strings, this.registry, fields);
    const prev = partyId === 0 ? undefined : this.theftLines.get(partyId);
    const merges = prev !== undefined && stolen !== null && this.lines.includes(prev.line) &&
      (tick - prev.line.tick <= LOG_DEDUP_TICKS || dayIndexOf(prev.line.tick) === dayIndexOf(tick));
    const all = merges ? [...prev.stolen, stolen] : stolen === null ? [] : [stolen];
    const goods = all.length === 0 ? this.strings.get('announce.goods_unknown') : stolenGoodsText(this.strings, all);
    const said = this.say(theftKey(readers, partyId), { goods });
    if (merges) {
      prev.stolen = all;
      prev.line.text = capitalize(said.text);
      prev.line.key = said.key;
      prev.line.tick = tick;
      return { line: prev.line, severity: prev.line.severity, focus: prev.line.focus };
    }
    // The thief has left the map with it: the line's place is where its party was last told of (`announce`).
    const line = this.append(spec.severity, said.text, tick, undefined, spec.category, said.key);
    if (partyId !== 0 && stolen !== null) this.theftLines.set(partyId, { line, stolen: all });
    return { line, severity: line.severity, focus: undefined };
  }

  /**
   * 18 § Player-facing behavior: a raid's end by its outcome with the party's counts ("The goblins
   * raid is over: 6 raiders fled with 14 goods, 3 fell."), an alert when it escaped with loot. When
   * no other raid is left and the alert is still up, an alert says it can come down ("The goblin raid is
   * gone: [m] [1] lowers the alert."), or, while a warned party is still to come, what comes and to
   * keep the alert (`raidGoneLine`). A tunnel its diggers broke through and nobody has shut since has
   * an alert of its own (`tunnelLeftOpen`).
   */
  private announceRaidEnded(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    this.drove = { tick, by: fields };
    const partyId = Number(fields['partyId']);
    const outcome = String(fields['outcome'] ?? '');
    const severity: Severity = outcome === 'looted' ? 'alert' : spec.severity;
    const said = raidEndedText(this.strings, this.registry, readers, partyId, outcome);
    const purpose = readers.has('18') ? readers.of<{ party(id: number): { purpose: string } | undefined }>('18').party(partyId)?.purpose : undefined;
    // A thief that got away with something was told by its theft line.
    const told = said === null ? this.say(spec.stringKey) : { key: said.key, text: this.voices.say(said.key, said.text, {}) };
    const line = said === null && purpose === 'thief' ? null : this.append(severity, told.text, tick, undefined, spec.category, told.key);
    const hole = tunnelLeftOpen(readers, partyId);
    if (hole !== null) {
      const at = readers.map.unpack(hole);
      this.append('alert', this.strings.get('announce.tunnel_left_open', { x: at.x, y: at.y, z: at.z }), tick, hole, undefined, 'announce.tunnel_left_open');
    }
    const goneLine = raidGone(readers, partyId) ? raidGoneLine(this.strings, this.registry, readers, partyId) : null;
    const gone = goneLine === null ? null : this.append('alert', goneLine.text, tick, undefined, undefined, goneLine.key);
    const shown = gone ?? line;
    return shown === null ? null : { line: shown, severity: shown.severity, focus: undefined };
  }

  /** 18 § Great beasts: the end of a visit by its outcome, with what it took; then, as after a raid, that a raised alert can come down. */
  private announceBeastLeft(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced {
    const said = beastGoneText(this.strings, this.registry, { species: String(fields['species']), outcome: String(fields['outcome']), took: (fields['took'] as readonly BeastTook[] | undefined) ?? [] });
    const line = this.append(spec.severity, this.voices.say(said.key, said.text, {}), tick, undefined, spec.category, said.key);
    const gone = raidGone(readers, Number(fields['partyId'])) ? this.say('announce.beast.gone_alert') : null;
    if (gone !== null) this.append('alert', gone.text, tick, undefined, undefined, gone.key);
    return { line, severity: line.severity, focus: undefined };
  }

  /**
   * 18 § The Deep: an emergence says where the rock cracked and what came up, counted by species in
   * the order they came: "The rock cracks at (20,23,z5): 3 hollow crawlers come up." Its focus is the
   * emergence base, so [Enter] goes there.
   */
  private announceEmerged(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const tile = fields['tile'];
    const ids = Array.isArray(fields['ids']) ? (fields['ids'] as unknown[]).filter((id): id is number => typeof id === 'number') : [];
    if (typeof tile !== 'number' || tile < 0 || ids.length === 0) return null;
    const monsters = this.kindsWords(ids, readers);
    if (monsters === '') return null;
    const at = readers.map.unpack(tile);
    const said = this.say(ids.filter((id) => readers.entities.has(id, C.Creature)).length === 1 ? 'announce.monster_emerged' : 'announce.monster_emerged_many', { monsters, x: at.x, y: at.y, z: at.z });
    const line = this.append(spec.severity, said.text, tick, tile, spec.category, said.key);
    return { line, severity: spec.severity, focus: tile };
  }

  /** Creatures counted by species, in the order they come: "2 hollow stalkers and 3 hollow crawlers", "a hollow stalker"; '' for none. */
  private kindsWords(ids: readonly number[], readers: ReaderSet): string {
    const counts = new Map<number, number>();
    for (const id of ids) {
      const species = readers.entities.get(id, C.Creature)?.species;
      if (species !== undefined) counts.set(species, (counts.get(species) ?? 0) + 1);
    }
    const table = this.registry.table<NamedRow & { plural?: string }>('creatures');
    const parts = Array.from(counts, ([species, n]) => n === 1
      ? creatureWords(this.strings, this.registry, undefined, species)
      : `${n} ${speciesPlural(table.byIndex(species))}`);
    return parts.length <= 1 ? parts[0] ?? ''
      : this.strings.get('announce.list_and', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
  }

  /**
   * 18 § The Deep, Behind a shut door: which door the Hollow-born break and about how long it holds, a danger line, and an alert for a
   * further door of the same ones within a day; or that it keeps out those there, a note. Its focus is the door.
   */
  private announceHollowDoor(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const tile = Number(fields['tile'] ?? -1);
    const held = fields['how'] === 'held';
    const ids = Array.isArray(fields['ids']) ? fields['ids'] as EntityId[] : [];
    const who = this.kindsWords(ids, readers);
    if (tile < 0 || who === '') return null;
    const said = this.say(held ? 'announce.hollow_at_door_held' : 'announce.hollow_at_door', {
      face: faceWords(this.strings, this.registry, readers, tile, 'door', String(fields['material'] ?? '')), who, time: aboutTime(this.strings, Number(fields['ticks'] ?? 0)),
    });
    const stopped = Math.max(...ids.map((id) => this.deepAtDoor.get(id) ?? -Infinity));
    const later = !held && tick - stopped < TICKS_PER_DAY;
    if (!held) for (const id of ids) this.deepAtDoor.set(id, later ? stopped : tick);
    const severity = held ? 'note' : later ? 'alert' : spec.severity;
    const line = this.append(severity, said.text, tick, tile, spec.category, said.key);
    return { line, severity, focus: tile };
  }

  /**
   * 18 § Player-facing behavior: a `MonsterSpawned` names its species and its cavern ("A blind stalker
   * has appeared in cavern 2."). The monsters of one cavern on one day are one line, counted by
   * species in the order they came ("2 cave crawlers and a giant cave spider have appeared in cavern
   * 1."). A monster that cannot walk to any fortress dwarf ({@link reachesFortress}) makes no line;
   * the Threats panel counts it. A later monster of the line changes it in place: `folded`, or null for a note. One that
   * lives there as its cavern is breached is a note; one that wakes, comes, or is let in by a way that was
   * made is an alert that says it can walk in, with the way's place (T-1783).
   */
  private announceMonster(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const id = Number(fields['id'] ?? 0);
    const creature = readers.entities.get(id, C.Creature);
    if (creature === undefined || !reachesFortress(readers, id, fortressLabels(readers))) return null;
    const cavern = Number(fields['cavern'] ?? 0);
    const how = fields['how'] === 'way' ? 'way' : fields['how'] === 'woke' || fields['how'] === 'came' ? 'came' : '';
    const lines = `${cavern} ${how}`;
    const open = this.monsterLines.get(lines);
    const same = open !== undefined && this.lines.includes(open.line) && dayIndexOf(open.line.tick) === dayIndexOf(tick);
    const counts = same ? open.counts : new Map<number, number>();
    counts.set(creature.species, (counts.get(creature.species) ?? 0) + 1);
    const table = this.registry.table<NamedRow & { plural?: string }>('creatures');
    const parts = Array.from(counts, ([species, n]) => n === 1
      ? creatureWords(this.strings, this.registry, undefined, species)
      : `${n} ${speciesPlural(table.byIndex(species))}`);
    const monsters = parts.length === 1 ? parts[0] as string
      : this.strings.get('announce.list_and', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
    const total = Array.from(counts.values()).reduce((a, b) => a + b, 0);
    const tile = how === 'way' && typeof fields['tile'] === 'number' ? fields['tile'] : same ? open.tile : -1;
    const one = how === '' ? spec.stringKey : how === 'came' ? 'announce.monster_came' : tile < 0 ? 'announce.monster_way' : 'announce.monster_way_at';
    const { key, text } = this.say(total === 1 || how === 'way' ? one : `${one}_many`, { monsters, cavern, ...(tile < 0 ? {} : readers.map.unpack(tile)) });
    const by = tile < 0 ? undefined : nearestOfOurs(readers, tile);
    // Keep out: the key that keeps everyone away until it is gone, with what that would cost.
    const offer = how === '' ? '' : keepOutOffer(readers, this.strings, cavern);
    const said = { key, text: [text, ...(by === undefined ? [] : [this.strings.get('announce.monster_way_said', { dwarf: by })]), ...(offer === '' ? [] : [offer])].join(' ') };
    if (same) {
      open.line.text = capitalize(said.text);
      open.line.key = said.key;
      open.line.tick = tick;
      return how === '' ? null : { line: open.line, severity: spec.severity, focus: open.line.focus, folded: true };
    }
    const line = this.append(spec.severity, capitalize(said.text), tick, tile >= 0 ? tile : focusOf({ type: 'MonsterSpawned', id } as unknown as GameEvent, readers), spec.category, said.key);
    if (tile < 0) line.subject = id;
    this.monsterLines.set(lines, { line, counts, tile });
    return { line, severity: spec.severity, focus: line.focus };
  }

  /**
   * 10 § Needs: one `Starving` comes for each starving dwarf each day, naming its need. A day's of one
   * need are one line, which names each dwarf once as it comes: "Asa Forgehall is starving.", then
   * "3 dwarves are starving: Asa, Njal, Liv." (first names); thirst reads "Asa Forgehall is dying of
   * thirst.", "3 dwarves are dying of thirst: Asa, Njal, Liv.", at most `LOG_STARVING_NAMES` of them by
   * name. Its focus is the first dwarf's tile; a new day starts a new line. It is news (a flash, a
   * pause) when it names twice as many as when it was last, or half a day after; else it only grows.
   * The first time in a spell that several are dying at once ({@link direNews}) it is a danger line, and
   * says what can be done.
   */
  private announceStarving(event: GameEvent, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced {
    const fields = event as unknown as Record<string, unknown>;
    const id = Number(fields['id']);
    const need = fields['need'] === 'thirst' ? 'thirst' : 'hunger';
    const name = String(this.params(event, readers)['dwarf'] ?? '');
    if (shutAway(readers, id, need)) return this.announceShutAway(id, name, need, readers, tick, spec);
    const open = this.starving.get(need);
    const today = open !== undefined && this.lines.includes(open.line) && dayIndexOf(open.line.tick) === dayIndexOf(tick) ? open : null;
    if (today !== null && !today.ids.includes(id)) { today.ids.push(id); today.names.push(name); }
    const { spell, stop } = direNews(readers, need, this.history.dire?.[need], today?.names.length ?? 1, tick);
    this.history.dire = { ...this.history.dire, [need]: spell };
    const dire = stop ? direWords({ readers, registry: this.registry, strings: this.strings }, need) : '';
    const words = (said: Said, what: string): string => this.underHearth(readers, what === '' ? said.text : `${said.text} ${what}`);
    if (today !== null) {
      if (stop) { today.dire = dire; today.line.severity = 'danger'; }
      const said = this.starvingText(today.names, need, spec);
      today.line.text = words(said, today.dire);
      today.line.key = said.key;
      today.line.tick = tick;
      const news = stop || this.starvingNews(today.told, today.names.length, tick);
      if (news) today.told = { n: today.names.length, tick };
      // The line stays red for the day; only the event that stops the game is danger, and what comes after is news as ever.
      return { line: today.line, severity: stop ? 'danger' : spec.severity, focus: today.line.focus, ...(news ? {} : { folded: true }) };
    }
    const focus = focusOf(event, readers);
    const said = this.starvingText([name], need, spec);
    const severity = stop ? 'danger' : spec.severity;
    const line = this.append(severity, words(said, dire), tick, focus, spec.category, said.key);
    const news = stop || open === undefined || this.starvingNews(open.told, 1, tick);
    this.starving.set(need, { line, ids: [id], names: [name], told: news ? { n: 1, tick } : open.told, dire });
    return { line, severity, focus, ...(news ? {} : { folded: true }) };
  }

  /** What keeps a hall from its still and its kitchen for weeks after the raiders are gone: "… Under the Hearth alert nobody works: [m] [1] lowers it." */
  private underHearth(readers: ReaderSet, text: string): string {
    return readers.has('16') && readers.of<CombatReader>('16').alert() === 'hearth' ? `${text} ${this.strings.get('announce.starving.hearth')}` : text;
  }

  /** Whether the starving line of `n` dwarves is news after it was last told. */
  private starvingNews(told: { readonly n: number; readonly tick: number }, n: number, tick: number): boolean {
    return n >= 2 * told.n || tick - told.tick >= TICKS_PER_DAY / 2;
  }

  /**
   * 24 § Announcements and the log: a starving dwarf that the fortress's food (drink) is out of reach
   * of ({@link shutAway}) has a line of its own, which says where it is shut in and focuses there:
   * "Lida Crageye is starving, shut in at (10,13,z14) with no way to food." Shut in by forbidden traffic it names that
   * tile and what to do ({@link forbiddenBefore}); shut from home by a lock or a raised bridge, what opens it
   * ({@link shutBeforeHome}), and behind a tree that it is to be felled ({@link treeBefore}). A standing alert, one per
   * dwarf: the day after, it folds into its line ("… (14 days)"). Those who are shut in together are one
   * line from the second on, a standing one too: "72 dwarves are dying of thirst, shut in with no way to drink: Asa, Njal, … and 67 more."
   */
  private announceShutAway(id: number, name: string, need: 'hunger' | 'thirst', readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced {
    const gate = forbiddenBefore(readers, id, need);
    const key = `announce.${need === 'thirst' ? 'thirsting' : 'starving'}_${gate < 0 ? 'shut_in' : 'forbidden'}`;
    const p = gate < 0 ? readers.entities.get(id, C.Position) : readers.map.unpack(gate);
    const at = p === undefined ? { x: 0, y: 0, z: 0 } : p;
    const focus = p === undefined ? undefined : readers.map.index(p.x, p.y, p.z);
    // T-1827: dying of thirst behind a wall is a life lost unless the player acts, so it stops the clock, for the first of them in a day.
    const first = need === 'thirst' && !this.lines.some((l) => l.key === key && l.severity === 'danger' && tick - (l.last ?? l.tick) < TICKS_PER_DAY && l.subject !== id);
    const shut = gate < 0 ? shutBeforeHome(readers, id) : null;
    const tree = gate < 0 && shut === null ? treeBefore(readers, id) : -1;
    const opens = tree >= 0 ? ` ${this.strings.get('announce.shut_away.tree', { what: capitalize(withArticle(this.strings, treeName(this.registry, readers.map, tree))), ...readers.map.unpack(tree) })}`
      : shut === null ? '' : ` ${this.strings.get(`announce.shut_away.open.${shut.by}`, { what: buildingName({ readers, registry: this.registry }, shut.id) })}`;
    const together = `${need} ${focus === undefined ? 0 : readers.pathing.labelOf(focus, 'walker')} ${opens}`;
    const open = gate < 0 ? this.shutTogether.get(together) : undefined;
    const today = dayIndexOf(tick);
    if (open !== undefined && this.lines.includes(open.line) && (open.day === today || (open.day === today - 1 && open.who.size > 1))) {
      if (open.day !== today) {
        open.day = today;
        open.line.days = (open.line.days ?? 1) + 1;
        open.line.last = tick;
        for (const other of open.who.keys()) if (!readers.entities.alive(other)) open.who.delete(other);
      }
      open.who.set(id, name);
      if (open.who.size > 1) {
        const all = Array.from(open.who.values(), (n) => n.split(' ')[0] ?? n);
        const names = all.slice(0, LOG_STARVING_NAMES);
        if (all.length > names.length) names.push(this.strings.get('announce.shut_out.more', { more: all.length - names.length }));
        open.line.text = `${this.strings.get(`${key}_many`, { n: all.length, names: listText(this.strings, names, 'and') })}${opens}`;
      }
      return { line: open.line, severity: spec.severity, focus: open.line.focus, folded: true };
    }
    const text = `${this.strings.get(key, { dwarf: name, x: at.x, y: at.y, z: at.z })}${opens}`;
    const done = this.appendStanding(first ? 'danger' : spec.severity, text, tick, focus, spec.category, key);
    done.line.subject = id;
    if (gate < 0) this.shutTogether.set(together, { line: done.line, day: today, who: new Map([[id, name]]) });
    return done;
  }

  /**
   * 19 § Hearth alert retreat: once in a Hearth or Watch alert for each need, the alert that the dwarves
   * the locks hold in cannot reach their drink or their food behind the locked doors, with the count cut off
   * now and what to do ("The drink is outside the locked doors: 8 dwarves are thirsty. [m] [1] opens
   * them; …"). Checked each game hour (`ShutInWatch`); its focus is the first such dwarf's tile.
   */
  private announceShutIn(readers: ReaderSet, tick: number): Announced | null {
    let done: Announced | null = null;
    for (const { need, ids } of this.shutIn.check(readers)) {
      const key = `announce.shut_in.${need}`;
      const first = readers.entities.get(ids[0] as EntityId, C.Position);
      const focus = first === undefined ? undefined : readers.map.index(first.x, first.y, first.z);
      const line = this.append('alert', this.strings.get(key, { n: ids.length }), tick, focus, undefined, key);
      done = { line, severity: 'alert', focus };
    }
    return done;
  }

  /** A drawbridge that stands raised and the lever that lowers it, by name; null when none does. */
  private leveredBridgeUp(readers: ReaderSet): { bridge: string; lever: string } | null {
    const buildings = readers.of<BuildingsReader>('14');
    for (const leverId of buildings.byTag('lever')) {
      const up = buildings.get(leverId)?.linkedIds.find((id) => buildings.byTag('bridge').includes(id) && buildings.mechanismState(id) === 'raised');
      if (up !== undefined) return { bridge: buildingName({ readers, registry: this.registry }, up), lever: buildingName({ readers, registry: this.registry }, leverId) };
    }
    return null;
  }

  /** Whether the log has the line of the alarm that stands: one told since the last alarm's doors opened. */
  postCutOffTold(): boolean {
    const last = (key: string): number => this.lines.reduce((tick, line) => (line.key?.startsWith(key) === true ? Math.max(tick, line.tick) : tick), -1);
    return last('announce.post_cut_off.') > last('announce.alert_locks_cleared');
  }

  /**
   * 24 § Announcements and the log, Cut off from the post: the squads that the alert's locked doors keep from their posts, and the doors: "The Cold Bolts and
   * The Iron Shields cannot get to their posts: the south hatch is locked. [m] [1] opens it." One line for an alarm: a squad cut off later joins it where it stands.
   */
  postCutOffAlert(readers: ReaderSet, cut: PostCutOff & { readonly first: boolean }, tick: number): Announced {
    const s = this.strings;
    const buildings = readers.of<BuildingsReader>('14');
    const faces = cut.doors.flatMap((id) => {
      const door = buildings.get(id);
      return door === undefined ? [] : [s.get('announce.post_cut_off.door', { face: faceWords(s, this.registry, readers, door.origin, door.typeId === 'hatch' ? 'hatch' : 'door', '') })];
    });
    const names = cut.squads.map((id) => readers.entities.get(id, C.Squad)?.name ?? '');
    const doors = [...new Set(faces)];
    const key = names.length === 1 ? 'announce.post_cut_off.one' : 'announce.post_cut_off.many';
    // Two doors of one side read as one name: then they are "the doors".
    const locked = s.get(faces.length === 1 ? 'announce.post_cut_off.locked' : 'announce.post_cut_off.locked_many',
      { doors: doors.length === 0 || doors.length < faces.length ? s.get('announce.post_cut_off.doors') : listText(s, doors, 'and') });
    const text = s.get(key, { squads: listText(s, names, 'and'), locked });
    const told = cut.first ? undefined : this.lines.filter((line) => line.key?.startsWith('announce.post_cut_off.') === true).pop();
    if (told !== undefined) {
      told.text = text;
      told.key = key;
      return { ...this.done(told), folded: true };
    }
    return this.done(this.append('alert', text, tick, cut.doors[0] === undefined ? undefined : buildings.get(cut.doors[0])?.origin, undefined, key));
  }

  /**
   * 24 § Announcements and the log, Shut outside: the dwarves a closing left with no way home, by name (a
   * title in brackets), where they are, and what lets them in: "Dain Pinehammer (Thane) and Jarl
   * Stormfist are shut outside, at (52,40,z32) and near: open a way in for them." Its focus and its
   * subject are the first. With one of them wounded it is a danger line (T-1732).
   */
  shutOutAlert(readers: ReaderSet, shut: ShutOut, tick: number, gaveUp: DoorGaveUp | null = null): Announced | null {
    const first = shut.ids[0];
    const at = first === undefined ? undefined : readers.entities.get(first, C.Position);
    if (first === undefined || at === undefined) return null;
    const s = this.strings;
    const names = this.shutNames(readers, shut.ids);
    const open = s.get(`announce.shut_out.open.${shut.by}`, { what: buildingName({ readers, registry: this.registry }, shut.buildingId) });
    const key = shut.wounded === true ? (shut.ids.length === 1 ? 'announce.shut_out.wounded' : 'announce.shut_out.wounded_all') : shut.ids.length === 1 ? 'announce.shut_out.one' : shut.near ? 'announce.shut_out.near' : 'announce.shut_out.apart';
    const focus = readers.map.index(at.x, at.y, at.z);
    const severity = shut.bleeds === true ? 'danger' : 'alert';
    const said = s.get(key, { names: listText(s, names, 'and'), x: at.x, y: at.y, z: at.z, open });
    const text = gaveUp === null ? said : this.gaveUpText(readers, gaveUp, said);
    const line = this.append(severity, text, tick, focus, undefined, key);
    line.subject = first;
    return { line, severity, focus };
  }

  /** The same section, A door that stopped waiting: why it shut, before who is outside. */
  private gaveUpText(readers: ReaderSet, { id, foes, steps }: DoorGaveUp, rest: string): string {
    return this.strings.get('announce.door_gave_up', { what: buildingName({ readers, registry: this.registry }, id), n: foes, steps, rest });
  }

  /** The same, with nobody outside but those the line above does not name, soldiers on duty: "Door #2 has shut: 3 foes were within 6 steps of it. Orm Brightborn is still outside, at (47,42,z28): [m] [1] opens it." */
  doorGaveUpAlert(readers: ReaderSet, gaveUp: DoorGaveUp, tick: number): Announced | null {
    const ids = gaveUp.outside.filter((id) => readers.entities.alive(id) && readers.entities.has(id, C.Position));
    const at = ids[0] === undefined ? undefined : readers.entities.get(ids[0], C.Position);
    if (at === undefined) return null;
    const s = this.strings;
    const rest = s.get(ids.length === 1 ? 'announce.door_gave_up.one' : 'announce.door_gave_up.many', { names: listText(s, this.shutNames(readers, ids), 'and'), x: at.x, y: at.y, z: at.z });
    const focus = readers.map.index(at.x, at.y, at.z);
    const line = this.append('alert', this.gaveUpText(readers, gaveUp, rest), tick, focus, undefined, 'announce.door_gave_up');
    line.subject = ids[0] as EntityId;
    return { line, severity: 'alert', focus };
  }

  /**
   * 24 § Announcements and the log, Cut off: the thing that keeps dwarves from the drink or the food in the stores, its
   * place, and who they are: "Weapon rack #1 at (12,30,z27) shuts 11 dwarves off from the drink and the food. [u]
   * lists them first." Its focus is the thing, its subject the first of them.
   */
  cutOffAlert(readers: ReaderSet, cut: CutOff, tick: number): Announced {
    const s = this.strings;
    const names = cut.ids.map((id) => readers.entities.get(id, C.Creature)?.name ?? s.get('announce.unknown_dwarf'));
    const who = names.length > LOG_CUT_OFF_NAMES ? s.get('announce.cut_off.many', { n: names.length }) : listText(s, names, 'and');
    const goods = listText(s, cut.needs.map((need) => s.get(`announce.cut_off.goods.${need}`)), 'and');
    const { x, y, z } = readers.map.unpack(cut.tile);
    const key = `announce.cut_off.${cut.by}`;
    const text = s.get(key, { what: cut.by === 'tree' ? capitalize(withArticle(s, treeName(this.registry, readers.map, cut.tile))) : cut.buildingId === 0 ? '' : buildingName({ readers, registry: this.registry }, cut.buildingId), x, y, z, who, have: s.get(names.length === 1 ? 'announce.cut_off.has' : 'announce.cut_off.have'), goods });
    const line = this.append('alert', text, tick, cut.tile, undefined, key);
    line.subject = cut.ids[0] as EntityId;
    return { line, severity: 'alert', focus: cut.tile };
  }

  /** Those shut out or in, by name, a title in brackets; past `LOG_SHUT_OUT_NAMES` the rest are counted. */
  private shutNames(readers: ReaderSet, ids: readonly EntityId[]): string[] {
    const s = this.strings;
    const dwarves = readers.of<DwarvesReader>('10');
    const names = ids.slice(0, LOG_SHUT_OUT_NAMES).map((id) => {
      const name = readers.entities.get(id, C.Creature)?.name ?? s.get('announce.unknown_dwarf');
      const title = dwarves.titles(id)[0];
      return title === undefined ? name : s.get('announce.shut_out.titled', { name, title: s.get(`ui.title.${title}`) });
    });
    const more = ids.length - LOG_SHUT_OUT_NAMES;
    if (more > 0) names.push(s.get('announce.shut_out.more', { more }));
    return names;
  }

  /**
   * 24 § Announcements and the log, No way home: who is shut in, where, and the one cut that lets them out: "Frida
   * Oakhand (Thane) is shut in at (69,60,z9), with no way home. Only the rock at (70,63,z9) is between: dig it out,
   * [d]." An alert; its focus is the place, its subject the first of them.
   */
  noWayHomeNote(readers: ReaderSet, shut: NoWayHome, tick: number): Announced {
    const s = this.strings;
    const { map } = readers;
    const env = { readers, registry: this.registry, strings: s };
    const others = readers.of<DwarvesReader>('10').list().filter((id) => !shut.ids.includes(id));
    const out = shut.out === null ? betweenText(env, shut.tile, others) ?? s.get('announce.no_way_home.out.stair')
      : s.get(`announce.no_way_home.out.${shut.out.by}`, { ...map.unpack(shut.out.tile) });
    const key = `announce.no_way_home.${shut.ids.length === 1 ? 'one' : 'many'}`;
    const line = this.append('alert', s.get(key, { who: listText(s, this.shutNames(readers, shut.ids), 'and'), ...map.unpack(shut.tile), out }), tick, shut.tile, undefined, key);
    line.subject = shut.ids[0] as EntityId;
    return { line, severity: 'alert', focus: shut.tile };
  }

  /** Whether that note named the first of `ids` within `CUT_OFF_MEANT_DAYS`, by the lines still in the log. */
  noWayHomeTold(ids: readonly EntityId[], tick: number): boolean {
    return this.lines.some((line) => line.key?.startsWith('announce.no_way_home.') === true && tick - line.tick < CUT_OFF_MEANT_DAYS * TICKS_PER_DAY && ids.includes(line.subject ?? 0));
  }

  /** When the line above last named something on one of `tiles`, or anything with null, by the lines still in the log. */
  cutOffTold(tiles: readonly TileIndex[] | null): number | undefined {
    for (let k = this.lines.length - 1; k >= 0; k -= 1) {
      const line = this.lines[k] as LogLine;
      if (line.key?.startsWith('announce.cut_off.') === true && (tiles === null || (line.focus !== undefined && tiles.includes(line.focus)))) return line.tick;
    }
    return undefined;
  }

  /** The great moments, the first bar and the first forged piece (T-1664): each once in a hall, its focus the thing made, else the workshop. */
  firstMetalAlerts(events: readonly GameEvent[], readers: ReaderSet, told: string[], tick: number): Announced[] {
    return firstMetal(events, { readers, registry: this.registry, strings: this.strings }, told).map(({ key, text, itemId, workshopId }) => {
      const focus = entityTile(readers, itemId) ?? entityTile(readers, workshopId);
      return { line: this.append('alert', text, tick, focus, undefined, key), severity: 'alert', focus };
    });
  }

  /** The piece a wish of the Thane's waits for, made (10 § The Thane's whim): its focus the thing. */
  wishMadeAlerts(events: readonly GameEvent[], readers: ReaderSet, tick: number): Announced[] {
    return wishMade(events, readers, this.registry, this.strings).map(({ text, itemId }) => {
      const focus = entityTile(readers, itemId);
      return { line: this.append('alert', text, tick, focus, undefined, 'announce.thane_whim_made'), severity: 'alert', focus };
    });
  }

  /** Placed and waiting (T-1665): asked once a day, told once in a hall; its focus is the first thing placed. */
  placedWaitAlert(readers: ReaderSet, told: string[], tick: number): Announced | null {
    const wait = told.includes('placed') ? null : placedWait({ readers, registry: this.registry, strings: this.strings });
    if (wait === null) return null;
    told.push('placed');
    const focus = entityTile(readers, wait.buildingId);
    return { line: this.append('alert', wait.text, tick, focus, undefined, wait.key), severity: 'alert', focus };
  }

  /** 24 § Announcements and the log, No pick is free ({@link toolOutNews}): asked once a day, told once a season; `told` is `UiState.onceTold`. */
  toolOutAlert(readers: ReaderSet, told: string[], tick: number): Announced | null {
    const news = toolOutNews({ readers, registry: this.registry, strings: this.strings }, told, tick);
    if (news === null) return null;
    return { line: this.append('alert', news.text, tick, news.tile, undefined, news.key), severity: 'alert', focus: news.tile };
  }

  /** 14 § Zones, Another kind of bed (T-1803): asked once a day, told once a season; its focus is the bed that has waited longest. */
  bedsWaitAlert(readers: ReaderSet, told: string[], tick: number): Announced | null {
    const beds = longestOtherBeds({ readers, registry: this.registry, strings: this.strings });
    if (beds === null || tick - beds.since < PLACED_WAIT_DAYS * TICKS_PER_DAY) return null;
    const season = `beds:${Math.floor(dayIndexOf(tick) / DAYS_PER_SEASON)}`;
    if (told.includes(season)) return null;
    told.splice(0, told.length, ...told.filter((key) => !key.startsWith('beds:')), season);
    const n = beds.waiting.length;
    const key = `announce.beds_wait.${n === 1 ? 'one' : 'many'}`;
    const text = this.strings.get(key, { n, days: Math.floor((tick - beds.since) / TICKS_PER_DAY), lie: beds.text });
    const focus = entityTile(readers, beds.waiting[0] ?? 0);
    return { line: this.append('alert', text, tick, focus, undefined, key), severity: 'alert', focus };
  }

  /** 07 § Player-facing behavior (T-1790): an empty plot nobody sows; asked once a day, told once a season for each plot. */
  plotWaitNote(readers: ReaderSet, told: string[], tick: number): Announced | null {
    const said = plotWaitNews({ readers, registry: this.registry, strings: this.strings }, told);
    if (said === null) return null;
    return { line: this.append('note', said.text, tick, said.tile, undefined, 'announce.plot_waits'), severity: 'note', focus: said.tile };
  }

  /** Loose and costly (T-1780): asked once a day, told once a season; its focus is the first of the things. */
  looseGoodsNote(readers: ReaderSet, ui: { looseGoods: LooseGoods | null }, tick: number): Announced | null {
    const { state, line: said } = looseGoods({ readers, registry: this.registry, strings: this.strings }, ui.looseGoods, tick);
    ui.looseGoods = state;
    if (said === null) return null;
    const focus = entityTile(readers, said.itemId);
    const line = this.append('note', said.text, tick, focus, undefined, 'announce.loose_goods');
    line.goods = true;
    return { line, severity: 'note', focus };
  }

  /** 13 § Artifacts, A named piece first: one that waited a day for room in a stockpile, once a piece; `told` is `UiState.onceTold`. */
  namedWaitNote(readers: ReaderSet, told: string[], tick: number): Announced | null {
    const news = namedWaitNews({ readers, registry: this.registry, strings: this.strings }, told);
    if (news === null) return null;
    const line = this.append('note', news.text, tick, news.tile, undefined, 'announce.named_waits');
    line.goods = true;
    return { line, severity: 'note', focus: news.tile };
  }

  /** 18 § Player-facing behavior, The hall lies open: the way in that the Hearth alert's doors leave open, or would; its focus is the place. */
  openHallAlert(readers: ReaderSet, open: OpenHall, tick: number, says: HallSays = 'still', set: 'door' | 'hatch' = 'door'): Announced {
    const said = openHallSaid(this.strings, this.registry, readers, open, says, set);
    return { line: this.append('alert', said.text, tick, open.tile, undefined, said.key), severity: 'alert', focus: open.tile };
  }

  /**
   * 07 § Player-facing behavior: once a season, a farm plot whose growing crops the heat has stopped
   * (each over its species' `maxC`) is an alert naming the species with most such tiles ("Farm plot #1:
   * the heat has stopped the barley (19 of 19 crops over 30°C). …"). Checked each game hour
   * (`HeatWatch`); its focus is the first such crop's tile.
   */
  private announceHeat(readers: ReaderSet, tick: number): Announced | null {
    let done: Announced | null = null;
    for (const stall of this.heat.check(readers)) {
      const key = 'announce.crop_heat';
      const zone = zoneName({ readers, strings: this.strings }, stall.zoneId);
      const text = this.strings.get(key, { zone, name: stall.plant.name, n: stall.n, m: stall.m, max: stall.plant.maxC });
      const line = this.append('alert', text, tick, stall.tile, undefined, key);
      done = { line, severity: 'alert', focus: stall.tile };
    }
    return done;
  }

  /**
   * 15 § Registrations: a dwarf who falls to Miserable is told once a day, with its reasons, its three
   * strongest negative thoughts in their own words: 'Asa Forgehall is miserable: "I am hungry. Slept
   * on the floor. I have no room of my own."'. A day's are one line, as the starving line is, which
   * names each dwarf once: '3 dwarves are miserable: Asa, Njal, Liv. "I am hungry. …"', the reasons
   * weighing most over the dwarves named. A dwarf already named today makes no line. Its focus is the
   * first dwarf's tile; a new day starts a new line.
   */
  private announceMiserable(event: GameEvent, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const id = Number((event as unknown as Record<string, unknown>)['id']);
    const name = String(this.params(event, readers)['dwarf'] ?? '');
    const thoughts = readers.has('15') ? readers.of<MoraleReader>('15').thoughts(id) : [];
    const reasons = thoughts.filter((t) => t.value < 0).slice(0, LOG_MISERABLE_REASONS).map((t) => ({ text: t.text, weight: -t.value }));
    const open = this.miserable;
    if (open !== null && this.lines.includes(open.line) && dayIndexOf(open.line.tick) === dayIndexOf(tick)) {
      if (open.ids.includes(id)) return null;
      open.ids.push(id);
      open.names.push(name);
      open.reasons.push(reasons);
      const said = this.miserableText(open.names, open.reasons, spec);
      open.line.text = said.text;
      open.line.key = said.key;
      open.line.tick = tick;
      return { line: open.line, severity: open.line.severity, focus: open.line.focus };
    }
    const focus = focusOf(event, readers);
    const said = this.miserableText([name], [reasons], spec);
    const line = this.append(spec.severity, said.text, tick, focus, spec.category, said.key);
    this.miserable = { line, ids: [id], names: [name], reasons: [reasons] };
    return { line, severity: spec.severity, focus };
  }

  /** The miserable line's text and its key (T-731): `announce.mood_tier[_why]` for one dwarf, `announce.mood_tier_many[_why]` for more. */
  private miserableText(names: readonly string[], reasons: readonly (readonly Reason[])[], spec: AnnouncementSpec): Said {
    // The reasons weighing most over everyone named, the first named first on a tie.
    const weights = new Map<string, number>();
    for (const list of reasons) for (const r of list) weights.set(r.text, (weights.get(r.text) ?? 0) + r.weight);
    const why = Array.from(weights).sort((a, b) => b[1] - a[1]).slice(0, LOG_MISERABLE_REASONS).map(([text]) => text).join(' ');
    if (names.length === 1) {
      const dwarf = names[0] ?? '';
      const said = why === '' ? this.say(spec.stringKey, { dwarf }) : this.say('announce.mood_tier_why', { dwarf, why });
      return { key: said.key, text: capitalize(said.text) };
    }
    const first = this.firstNames(names);
    return this.say(why === '' ? 'announce.mood_tier_many' : 'announce.mood_tier_many_why', { n: names.length, names: first, why });
  }

  /**
   * 24 § Announcements and the log: the news of `LOG_CROWDS`, which a fight brings to one dwarf after another, is one line a day,
   * as the starving line is, and it moves to the newest place when it is news: "Ivar Coaleye is wounded and needs care.", then "3 dwarves are wounded and need care: Ivar, Asa, Liv."
   * It goes to the latest dwarf, and it is news (a flash, a pause) by the starving line's rule. A dwarf it names already makes none.
   * One that has died since is named no more; with none of them left alive the line stays as it was and a new one begins (T-1827).
   */
  private announceCrowd(readers: ReaderSet, id: number, key: string, params: Readonly<Record<string, string | number>>, one: string, severity: Severity, tick: number, focus: TileIndex | undefined): Announced | null {
    const name = String(params['dwarf'] ?? '');
    const open = this.crowds.get(key);
    const alive = (who: number): boolean => who === id || readers.entities.has(who, C.Brain);
    if (open === undefined || !this.lines.includes(open.line) || dayIndexOf(open.line.tick) !== dayIndexOf(tick) || (!open.ids.includes(id) && !open.ids.some(alive))) {
      const line = this.append(severity, one, tick, focus, undefined, key);
      line.subject = id;
      this.crowds.set(key, { line, ids: [id], names: [name], told: { n: 1, tick } });
      return { line, severity, focus };
    }
    if (open.ids.includes(id)) return null;
    const living = open.ids.map(alive);
    open.names = open.names.filter((_, k) => living[k]);
    open.ids = open.ids.filter((_, k) => living[k]);
    open.ids.push(id);
    open.names.push(name);
    const said = this.say(`${key}.many`, { ...params, count: open.names.length, names: this.firstNames(open.names) });
    open.line.text = said.text;
    open.line.key = said.key;
    open.line.tick = tick;
    open.line.subject = id;
    if (focus !== undefined) open.line.focus = focus;
    const news = this.starvingNews(open.told, open.names.length, tick);
    if (news) {
      open.told = { n: open.names.length, tick };
      this.lines.splice(this.lines.indexOf(open.line), 1);
      this.lines.push(open.line);
    }
    return { line: open.line, severity, focus: open.line.focus, ...(news ? {} : { folded: true }) };
  }

  /** The first names of a day's line, at most `LOG_STARVING_NAMES`, and how many more: "Asa, Njal, Liv", "Jarl, Signe, Asa, Njal, Liv, Dain and 25 more". */
  private firstNames(names: readonly string[]): string {
    const first = names.slice(0, LOG_STARVING_NAMES).map((n) => n.split(' ')[0] ?? n).join(', ');
    const more = names.length - LOG_STARVING_NAMES;
    return more > 0 ? this.strings.get('announce.names_more', { names: first, more }) : first;
  }

  /**
   * 17 § Player-facing behavior (T-723): a fortress animal's `NoDressing`. The day's are one line that
   * names each animal once, by its own name or as "the dog" ("the war dog"), and counts more than
   * `LOG_BLEEDING_NAMES`. Only the first is announced (its flash and pause); a later one changes the
   * line in place, its focus and subject the latest animal, and returns null.
   */
  private announceBleedingAnimal(event: GameEvent, id: number, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const name = this.animalWords(id, readers);
    const focus = focusOf(event, readers);
    const open = this.bleeding;
    if (open !== null && this.lines.includes(open.line) && dayIndexOf(open.line.tick) === dayIndexOf(tick)) {
      if (!open.ids.includes(id)) { open.ids.push(id); open.names.push(name); }
      const said = this.bleedingText(open.names);
      open.line.text = said.text;
      open.line.key = said.key;
      open.line.tick = tick;
      if (focus !== undefined) open.line.focus = focus;
      const subject = subjectOf(event, readers);
      if (subject !== undefined) open.line.subject = subject;
      return null;
    }
    const said = this.bleedingText([name]);
    const line = this.append(spec.severity, said.text, tick, focus, spec.category, said.key);
    this.bleeding = { line, ids: [id], names: [name] };
    return { line, severity: spec.severity, focus };
  }

  private bleedingText(names: readonly string[]): Said {
    if (names.length > LOG_BLEEDING_NAMES) return this.say('announce.no_dressing.animals_counted', { n: names.length });
    if (names.length === 1) {
      const said = this.say('announce.no_dressing.animal', { animal: names[0] ?? '' });
      return { key: said.key, text: capitalize(said.text) };
    }
    const animals = this.strings.get('announce.list_and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] as string });
    const said = this.say('announce.no_dressing.animals', { animals });
    return { key: said.key, text: capitalize(said.text) };
  }

  /** The line of the week's words, by the deed; a door by whether it is locked. */
  private weekKey(e: Record<string, unknown>, readers: ReaderSet): string {
    const key = `announce.lingerer_week.${String(e['deed'])}`;
    const door = typeof e['doorId'] === 'number' ? readers.entities.get(e['doorId'], C.Building) : undefined;
    if (door?.mode === 'locked') return `${key}.locked`;
    return this.strings.has(key) ? key : 'announce.lingerer_week.stands';
  }

  /**
   * 10 § The lingering: who has not left, and where the body lies or that it is lost; who saw it first; a
   * habit of the night; a wish that cannot be granted; and that it has gone, by what let it go. The line
   * goes to the lingerer, by day to its haunt.
   */
  private announceLingerer(event: GameEvent, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const e = event as unknown as Record<string, unknown>;
    const name = String(e['name'] ?? '');
    const tile = Number(e['tile'] ?? -1);
    const params: Record<string, string | number> = { name, short: name.split(' ')[0] ?? name, date: dayWords(Number(e['diedTick'] ?? 0)) };
    if (tile >= 0) Object.assign(params, readers.map.unpack(tile));
    if (typeof e['byId'] === 'number') params['by'] = this.creatureLabel(readers, e['byId'], false);
    if (typeof e['material'] === 'string') params['drink'] = (this.registry.table<{ id: string; name: string }>('materials').byId(e['material'])?.name ?? e['material']).toLowerCase();
    if (typeof e['what'] === 'string') {
      params['what'] = grantedWords(this.registry, this.strings, String(e['wish']), e['what']);
      params['victim'] = capitalize(params['what']);
    }
    if (event.type === 'LingererWeek') {
      const l = readers.entities.get(Number(e['id']), C.Lingering);
      if (l?.seek !== undefined) Object.assign(params, seekParams({ readers, registry: this.registry, strings: this.strings }, l.seek));
      params['n'] = Number(e['n'] ?? 0);
      const key = this.weekKey(e, readers);
      // The plain line, that it is still here, is worth a smile once a season; what one of them does is told each week.
      if (key === 'announce.lingerer_week.stands' && this.keyThisSeason(key, tick)) return null;
      const at = lingererTile(readers, Number(e['id']));
      const line = this.append(spec.severity, this.voiced(key, params), tick, at >= 0 ? at : undefined, spec.category, key);
      if (l !== undefined) line.subject = Number(e['id']);
      return { line, severity: spec.severity, focus: at >= 0 ? at : undefined };
    }
    const key = event.type !== 'LaidToRest' || e['by'] === 'grave' ? spec.stringKey : `announce.laid_to_rest.${String(e['wish'])}`;
    const at = event.type === 'Lingered' || event.type === 'WishChanged' ? lingererTile(readers, Number(e['id'])) : tile;
    const focus = at >= 0 ? at : undefined;
    const line = this.append(spec.severity, this.voiced(key, params, whenOf(event, readers, this.voices, params)), tick, focus, spec.category, key);
    if (readers.entities.has(Number(e['id']), C.Lingering)) line.subject = Number(e['id']);
    return { line, severity: spec.severity, focus };
  }

  /** 18 § Stealth: a thief a lingerer on watch has seen, in its name, and that it is dead. */
  private announceWatch(byId: EntityId, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced {
    const key = `${spec.stringKey}.by_the_dead`;
    const tile = lingererTile(readers, byId);
    const died = readers.entities.get(byId, C.Lingering)?.diedTick ?? 0;
    const params = { name: this.creatureLabel(readers, byId, false), ...readers.map.unpack(tile), season: seasonName(this.strings, SEASON_NAMES[seasonOf(died)] ?? '') };
    const line = this.append(spec.severity, this.voiced(key, params), tick, tile, spec.category, key);
    line.subject = byId;
    return { line, severity: spec.severity, focus: tile };
  }

  /**
   * 14 § Registrations: a burial names the dead and the tomb its coffin stands in ("Helga Ashhold has
   * been laid to rest in Tomb #2."). The burials of a day are one line, which names each dead dwarf
   * once as it comes, up to `LOG_BURIED_NAMES`, and counts the rest ("Helga Ashhold and 6 others have
   * been laid to rest."); it names the tomb while every burial of the line was in it. The line keeps
   * its place, takes the time of the latest, and focuses the latest coffin.
   */
  private announceBuried(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const name = typeof fields['name'] === 'string' && fields['name'] !== '' ? deadName({ registry: this.registry, strings: this.strings }, fields['name']) : this.strings.get('announce.buried.nameless');
    const coffinId = Number(fields['coffinId'] ?? 0);
    const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
    const coffinTile = coffinId === 0 ? undefined : buildings?.get(coffinId)?.footprint[0];
    const tombId = coffinTile === undefined ? 0 : buildings?.zonesAt(coffinTile).find((zone) => buildings.zone(zone)?.type === 'tomb') ?? 0;
    const tomb = tombId === 0 ? '' : zoneName({ readers, strings: this.strings }, tombId);
    const open = this.burials;
    if (open !== null && this.lines.includes(open.line) && dayIndexOf(open.line.tick) === dayIndexOf(tick)) {
      open.names.push(name);
      if (open.tomb !== tomb) open.tomb = '';
      const said = this.buriedText(open.names, open.tomb);
      open.line.text = said.text;
      open.line.key = said.key;
      open.line.tick = tick;
      if (coffinTile !== undefined) open.line.focus = coffinTile;
      if (coffinId !== 0) open.line.subject = coffinId;
      return null;
    }
    const said = this.buriedText([name], tomb);
    const line = this.append(spec.severity, said.text, tick, coffinTile, spec.category, said.key);
    if (coffinId !== 0) line.subject = coffinId;
    this.burials = { line, names: [name], tomb };
    return { line, severity: spec.severity, focus: coffinTile };
  }

  private buriedText(names: readonly string[], tomb: string): Said {
    const place = tomb === '' ? '' : '.tomb';
    if (names.length > LOG_BURIED_NAMES) {
      const said = this.say(`announce.buried.counted${place}`, { dwarf: names[0] as string, n: names.length - 1, tomb });
      return { key: said.key, text: capitalize(said.text) };
    }
    const dwarves = listText(this.strings, names, 'and');
    const said = this.say(names.length === 1 ? `announce.buried${place}` : `announce.buried.many${place}`, { dwarf: names[0] as string, dwarves, tomb });
    return { key: said.key, text: capitalize(said.text) };
  }

  /** An animal by its own name, else "the dog", "the war dog" or "the hunting dog" (as `animalStarvingKey` names one). */
  private animalWords(id: number, readers: ReaderSet): string {
    const creature = readers.entities.get(id, C.Creature);
    const row = creature === undefined ? undefined : this.registry.table<NamedRow>('creatures').byIndex(creature.species);
    if (creature !== undefined && creature.name !== '' && creature.name !== row?.name && creature.name !== row?.id) return creature.name;
    const species = row?.name ?? 'animal';
    const trained = readers.entities.get(id, C.Tame)?.trained;
    const key = trained === 'war' ? 'announce.no_dressing.the_war' : trained === 'hunting' ? 'announce.no_dressing.the_hunting' : 'ui.creature.the_species';
    return this.strings.get(key, { species });
  }

  /**
   * 15 § Registrations: a thought many dwarves gain from one event (`raid_repelled`, `hearth_lit`, an
   * argument's pair) is one line. The `ThoughtGained` events of one thought in one tick grow one line:
   * one dwarf reads 'Asa Forgehall: "We drove them off."', two are named ('Asa Forgehall and Njal
   * Coaleye: "Had an argument."'), more are counted ('13 dwarves: "We drove them off."'). The line
   * keeps its place and the first dwarf's focus; once it names more than one it has no subject. A
   * later event of the line returns null: it changes the line in place.
   */
  private announceThought(event: GameEvent, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const fields = event as unknown as Record<string, unknown>;
    const id = Number(fields['id']);
    const thoughtId = String(fields['thoughtId'] ?? '');
    // A crafter's thought on its masterwork is said with the season's first masterwork only (`announceMasterwork`).
    const row = this.registry.table<{ id: string; trigger?: { event?: string } }>('thoughts').byId(thoughtId);
    if (row?.trigger?.event === 'MasterworkCreated' && (this.masterworks.get(id)?.n ?? 0) > 1) return null;
    const params = this.params(event, readers);
    const name = String(params['dwarf'] ?? '');
    // One that is gone by the time its line is made (dead in the same ticks) says nothing.
    if (name === '') return null;
    if (thoughtId === 'argued' && this.lines.slice(-40).some((l) => l.key?.startsWith('announce.sulk.argue') === true && tick - l.tick <= 1)) return null;
    const did = thoughtId === 'raid_repelled' && this.drove !== null && tick - this.drove.tick <= 1 ? droveWords(this.strings, this.registry, this.drove.by, tick) : null;
    const open = this.thoughtLines.get(thoughtId);
    if (open !== undefined && open.tick === tick && this.lines.includes(open.line)) {
      if (open.ids.includes(id)) return null;
      open.ids.push(id);
      open.names.push(name);
      const said = this.thoughtText(open.names, open.thought, spec, did?.fallen);
      if (open.line.count > 1) {
        // The first dwarf's words had merged into an earlier identical line: that line keeps its own, less one.
        open.line.count -= 1;
        open.line = this.append(spec.severity, said.text, tick, open.line.focus, spec.category, said.key);
      } else {
        open.line.text = said.text;
        open.line.key = said.key;
      }
      delete open.line.subject;
      return null;
    }
    const focus = focusOf(event, readers);
    const thought = did?.thought ?? (thoughtId === 'raid_repelled' ? this.raidWords(String(params['thought'] ?? ''), tick) : String(params['thought'] ?? ''));
    const said = this.thoughtText([name], thought, spec, did?.fallen);
    const line = this.append(spec.severity, said.text, tick, focus, spec.category, said.key);
    this.thoughtLines.set(thoughtId, { line, tick, ids: [id], names: [name], thought });
    return { line, severity: spec.severity, focus };
  }

  /** What the hall says when it has beaten a raid together: by whether one of ours died of late, and whether any of them went home. */
  private raidWords(own: string, tick: number): string {
    const fell = [...this.deaths.values()].some((d) => tick - d.tick <= TICKS_PER_DAY);
    return fell ? this.voices.say('thought.raid_repelled.fell', null, {}) : this.voices.say('thought.raid_repelled', own, {}, [], this.drove === null ? [] : [this.drove.by['outcome'] === 'wiped' ? 'wiped' : 'fled']);
  }

  /**
   * 12 § Quality, 24 § Announcements and the log: a crafter's masterworks of one season are one line. The first
   * is the plain note ("Vera Runeshield has created a masterwork amulet."); each later one rewrites it, counted
   * by item in the order first made, and moves it to the newest place: "Vera Runeshield has made 3 masterworks
   * this season: 2 amulets and a ring." (`announce.masterwork_many`). A later event of the line is no news.
   */
  private announceMasterwork(event: GameEvent, crafter: number, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    const params = this.params(event, readers);
    const item = String(params['item'] ?? '');
    const season = Math.floor(dayIndexOf(tick) / DAYS_PER_SEASON);
    const open = this.masterworks.get(crafter);
    const k = open === undefined ? -1 : this.lines.indexOf(open.line);
    if (open !== undefined && k >= 0 && open.season === season) {
      open.n += 1;
      open.items.set(item, (open.items.get(item) ?? 0) + 1);
      const parts = [...open.items].map(([name, n]) => (n === 1 ? withArticle(this.strings, name) : `${n} ${itemPlural(name)}`));
      const list = parts.length === 1 ? parts[0] as string
        : this.strings.get('announce.list_and', { list: parts.slice(0, -1).join(', '), last: parts[parts.length - 1] as string });
      open.line.text = capitalize(this.strings.get('announce.masterwork_many', { crafter: String(params['crafter'] ?? ''), n: open.n, list }));
      open.line.key = 'announce.masterwork_many';
      open.line.tick = tick;
      open.line.count = 1;
      this.lines.splice(k, 1);
      this.lines.push(open.line);
      return { line: open.line, severity: open.line.severity, focus: open.line.focus, folded: true };
    }
    const focus = focusOf(event, readers);
    const line = this.append(spec.severity, this.strings.get(spec.stringKey, params), tick, focus, spec.category, spec.stringKey);
    this.masterworks.set(crafter, { line, season, items: new Map([[item, 1]]), n: 1 });
    return { line, severity: spec.severity, focus };
  }

  /** The thought line's words and key: `announce.thought` for one dwarf, `announce.thought_pair` for two, `announce.thought_many` for more. */
  private thoughtText(names: readonly string[], thought: string, spec: AnnouncementSpec, fallen?: string): Said {
    if (fallen !== undefined) {
      const said = this.thoughtText(names, thought, spec);
      return { key: said.key, text: this.strings.get('announce.drove.unheard', { line: said.text, name: fallen }) };
    }
    if (names.length === 1) return this.say(spec.stringKey, { dwarf: names[0] ?? '', thought });
    if (names.length === 2) return this.say('announce.thought_pair', { dwarf: names[0] ?? '', other: names[1] ?? '', thought });
    return this.say('announce.thought_many', { n: names.length, thought });
  }

  /** The starving line's words and key by its need: `announce.starving` and `_many`, or `announce.thirsting` and `_many`. */
  private starvingText(names: readonly string[], need: 'hunger' | 'thirst', spec: AnnouncementSpec): Said {
    const one = need === 'thirst' ? 'announce.thirsting' : spec.stringKey;
    if (names.length === 1) return { key: one, text: capitalize(this.strings.get(one, { dwarf: names[0] ?? '' })) };
    const first = names.slice(0, LOG_STARVING_NAMES).map((n) => n.split(' ')[0] ?? n).join(', ');
    const more = names.length - LOG_STARVING_NAMES;
    if (more > 0) return this.say(need === 'thirst' ? 'announce.thirsting_counted' : 'announce.starving_counted', { n: names.length, names: first, more });
    return this.say(need === 'thirst' ? 'announce.thirsting_many' : 'announce.starving_many', { n: names.length, names: first });
  }

  /**
   * 13 § Rot, miasma: the line names what rots and where, from the rotting stacks on the event's
   * tiles (the largest, summed by material within its place): "Miasma spreads from 20 rotten turnip
   * in Stockpile #2 (Food)." The fortress's first such line adds where rotten food belongs; with no
   * rotting item found there or beside, it names the places the miasma has come to, in one line a day. Only the
   * event's discovered tiles count: with none, there is no line. A place with a heap has one line a day, which
   * takes the newest heap's words and counts the times it came.
   */
  private announceMiasma(fields: Record<string, unknown>, readers: ReaderSet, tick: number, spec: AnnouncementSpec): Announced | null {
    // Miasma spreading only over tiles the player has not discovered, or in the open, where it harms nobody, has no line, and the line names
    // only rot on discovered tiles.
    const tiles = (Array.isArray(fields['tiles']) ? fields['tiles'] as TileIndex[] : []).filter((t) => discovered(readers, t) && (readers.map.flagsAt(t) & TileFlag.Outdoor) === 0);
    if (tiles.length === 0) return null;
    // The event's tiles are those the miasma is new on: the rot may lie beside them, on a tile it had already.
    const env = { readers, registry: this.registry, strings: this.strings };
    const source = miasmaSource(env, tiles) ?? miasmaSource(env, this.beside(readers, tiles));
    // What rots is gone from sight: a hauler has it on his back, and the hall is told nothing it could still do.
    if (source === null) return null;
    if (source.food && foodSurplus(readers)) {
      // Rotten food of a fortress with a season's food to spare: a note, once in `ROT_SURPLUS_NOTE_DAYS`, that says why and what to do.
      const since = this.lastOf('announce.miasma_surplus');
      if (since !== null && tick - since < ROT_SURPLUS_NOTE_DAYS * TICKS_PER_DAY) return null;
      // Before a farm of the fortress has borne, the surplus is the party's provisions: the note does not say the hall grows more than it eats.
      const parts = [this.strings.get('announce.miasma_surplus', { what: source.what, place: source.place }),
        this.history.cropHarvested === false || !growing(readers) ? '' : this.strings.get('announce.miasma_grows'), this.rotAdvice(readers)];
      const note = this.append('note', parts.filter((part) => part !== '').join(' '), tick, source.tile, spec.category, 'announce.miasma_surplus');
      return { line: note, severity: 'note', focus: note.focus };
    }
    const key = 'announce.miasma_from';
    let text = this.strings.get(key, { what: source.what, place: source.place });
    const advice = !source.food ? this.bodyAdvice(readers, source.item) : this.history.miasmaAdvised !== true ? this.rotAdvice(readers) : '';
    if (advice !== '') {
      if (source.food) this.history.miasmaAdvised = true;
      text = `${text} ${advice}`;
    }
    const today = this.lineToday(key, text, tick);
    if (today !== null) {
      // One line a day for the hall: the day's first place, with its newest heap.
      if (this.templateOf(key).exec(today.text)?.groups?.['place'] !== this.templateOf(key).exec(text)?.groups?.['place']) return null;
      // The advice, once given in the day's line, stays.
      const was = this.templateOf(key).exec(today.text)?.[0] ?? today.text;
      today.text = advice === '' ? text + today.text.slice(was.length) : text;
      if (today.last === undefined) today.tick = tick;
      else today.last = tick;
      today.count += 1;
      today.focus = source.tile;
      return { line: today, severity: spec.severity, focus: today.focus, folded: true };
    }
    return this.appendStanding(spec.severity, text, tick, source.tile, spec.category, key);
  }

  /** What to do about a rotting body that nobody fetches since no stockpile takes it: the Refuse preset takes none. A dwarf's is buried (14). */
  private bodyAdvice(readers: ReaderSet, item: EntityId): string {
    const foe = readers.entities.get(item, C.Corpse)?.dwarfName === null;
    return foe && readers.of<ItemsReader>('13').haulState(item) === 'no_stockpile' ? this.strings.get('announce.miasma_body_advice') : '';
  }

  /** What to do about rotten food (T-1641): a refuse stockpile, with none; a larger one, with every one full; nothing, while one has room for it. */
  private rotAdvice(readers: ReaderSet): string {
    const piles = rotPiles(readers);
    if (piles.room) return '';
    return piles.full === 0 ? this.strings.get('announce.miasma_advice')
      : this.strings.get('announce.miasma_refuse_full', { zone: stockpileName({ readers, strings: this.strings }, piles.full) });
  }

  /**
   * 13 § Rot, the alert before food rots: the caller asks once a day, on `DayPassed`. When the edible
   * units that will rot within `ROT_ALERT_DAYS` at the speed they rot now would feed the fortress
   * for a day (a unit for each `HINT_FOOD_DAYS_PER_ITEM` dwarves), an alert names the units, the
   * largest such stack and its place, and focuses that stack's tile. Merchants' goods are not the
   * fortress's. Returns what it appended, or null when no alert is due. `harvested`: a farm of the
   * fortress has borne (07's `CropHarvested`); before that, and before a winter
   * the stock would not outlast, the surplus note does not say to farm less.
   */
  rotAlert(readers: ReaderSet, tick: number, harvested = true): Announced | null {
    if (!readers.has('13') || !readers.has('10')) return null;
    const items = readers.of<ItemsReader>('13');
    const population = readers.of<{ population(): number }>('10').population();
    if (population <= 0) return null;
    const within = ROT_ALERT_DAYS * TICKS_PER_DAY;
    let n = 0;
    let food = 0;
    let largest: { id: number; count: number } | null = null;
    for (const id of readers.entities.with(C.Item)) {
      const it = items.get(id);
      if (it === undefined || it.rotStage >= 2 || (it.flags & ItemFlag.Merchant) !== 0 || items.def(it.type)?.edible !== true) continue;
      food += it.count;
      const outlook = items.rotOutlook(id);
      if (outlook === null || outlook.toRot === null || outlook.toRot > within) continue;
      n += it.count;
      if (largest === null || it.count > largest.count) largest = { id, count: it.count };
    }
    if (largest === null || n * HINT_FOOD_DAYS_PER_ITEM < population) return null;
    const tile = items.tileOf(largest.id);
    const env = { readers, registry: this.registry, strings: this.strings };
    // A surplus: what is left after the rot still feeds the fortress a season. A calm note, once in `ROT_SURPLUS_NOTE_DAYS`, that says so.
    if (food - n >= foodFor(population, DAYS_PER_SEASON)) {
      const since = this.lastOf('announce.rot_surplus');
      if (this.collecting !== null) return null;
      const quiet = n * 100 >= food * ROT_SURPLUS_BIG_PERCENT ? ROT_SURPLUS_BIG_DAYS : ROT_SURPLUS_NOTE_DAYS;
      if (since !== null && tick - since < quiet * TICKS_PER_DAY) return null;
      // T-1677: what rots later is not eaten either, so the days are those the stores feed the hall, not their units.
      const days = Math.floor(foodLasts(readers));
      // From autumn on, a stock is too much only when it outlasts the winter, when no field grows, and the season its crops need.
      const { season, dayOfSeason } = readers.calendar;
      const winter = season >= 2 ? (4 - season) * DAYS_PER_SEASON - dayOfSeason : 0;
      // Before it, what is sown now is eaten a season hence: a store for that season and the next is no surplus.
      const over = days >= DAYS_PER_SEASON + Math.max(winter, DAYS_PER_SEASON);
      // "Farm less" only while something grows, "cook it" only while no kitchen has an order to.
      const key = `${harvested && over && growing(readers) ? 'announce.rot_surplus' : 'announce.rot_surplus_unfarmed'}${cooks(readers, this.registry) ? '.cooked' : ''}`;
      // Both wordings are one note, keyed as the surplus note, so either keeps the other back.
      const note = this.append('note', this.strings.get(key, { n, days: ROT_ALERT_DAYS, food, eating: days }), tick, tile >= 0 ? tile : undefined, undefined, 'announce.rot_surplus');
      note.subject = largest.id;
      return { line: note, severity: 'note', focus: note.focus };
    }
    const text = this.strings.get('announce.rot_soon', { n, days: ROT_ALERT_DAYS, stack: stackName(env, largest.id), place: itemPlace(env, tile) });
    const focus = tile >= 0 ? tile : undefined;
    const done = this.appendStanding('alert', text, tick, focus, undefined, 'announce.rot_soon');
    done.line.subject = largest.id;
    return done;
  }

  /** The tick of the newest line of `key`, or null. */
  private lastOf(key: string): number | null {
    for (let k = this.lines.length - 1; k >= 0; k -= 1) if (this.lines[k]?.key === key) return (this.lines[k] as LogLine).tick;
    return null;
  }

  /**
   * 08 § Player-facing behavior: the caller asks once a day, on `DayPassed`. For each pasture whose
   * grass will be bare within `PASTURE_BARE_WARN_DAYS` at its grazers ({@link grassOutlook}), a
   * standing alert (it folds by day): "Pasture #4 will be bare in 5 days: 9 grazers, 40 grass.", and
   * the pasture with the most grass to spare when there is one ("Pasture #2 has 237 grass: [n] [p].").
   */
  herdAlerts(readers: ReaderSet, tick: number): Announced[] {
    if (!readers.has('14') || !readers.has('08')) return [];
    const out: Announced[] = [];
    const env = { readers, strings: this.strings };
    for (const zoneId of readers.of<BuildingsReader>('14').zonesOfType('pasture')) {
      const outlook = grassOutlook(readers, zoneId);
      if (outlook === null || outlook.days === null || outlook.days >= PASTURE_BARE_WARN_DAYS) continue;
      const spare = sparePasture(readers, zoneId);
      const params = { pasture: zoneName(env, zoneId), days: outlook.days, n: outlook.grazers, grass: outlook.grass };
      const key = `announce.pasture_bare${outlook.days < 1 ? '.now' : ''}${spare === null ? '' : '.spare'}`;
      const text = this.strings.get(key, spare === null ? params : { ...params, spare: zoneName(env, spare.zoneId), spareGrass: spare.grass });
      const zone = readers.of<BuildingsReader>('14').zone(zoneId);
      out.push(this.appendStanding('alert', text, tick, zone?.tiles[0], undefined, key));
    }
    return out;
  }

  /**
   * 08 § Hives (T-1677): the caller asks once a day, on `DayPassed`. A hive that has stood `HIVE_EMPTY_DAYS` out of the
   * winter with no comb and too few flowers is told once, with how many it has. `told` is `UiState.onceTold`: the day
   * a hive was first seen so (`hive:<id>:<day>`), then that it was told (`hive:<id>`).
   */
  hiveAlerts(readers: ReaderSet, told: string[], tick: number): Announced[] {
    if (!readers.has('08') || !readers.has('14') || readers.calendar.season === 3) return [];
    const animals = readers.of<AnimalsReader>('08');
    const day = dayIndexOf(tick);
    const out: Announced[] = [];
    for (const id of animals.hives()) {
      if (told.includes(`hive:${id}`)) continue;
      const mark = told.findIndex((t) => t.startsWith(`hive:${id}:`));
      const flowers = animals.hiveFlowers(id);
      if (flowers >= HIVE_FLOWERS_MIN || animals.hiveCombs(id) > 0) { if (mark >= 0) told.splice(mark, 1); continue; }
      if (mark < 0) { told.push(`hive:${id}:${day}`); continue; }
      const days = day - Number((told[mark] as string).split(':')[2]);
      if (days < HIVE_EMPTY_DAYS) continue;
      told[mark] = `hive:${id}`;
      const env = { readers, registry: this.registry, strings: this.strings };
      const focus = entityTile(readers, id) ?? undefined;
      const text = this.strings.get('announce.hive_empty', { hive: buildingName(env, id), days, n: flowers, r: HIVE_FLOWER_RADIUS, min: HIVE_FLOWERS_MIN });
      out.push({ line: this.append('note', text, tick, focus, undefined, 'announce.hive_empty'), severity: 'note', focus });
    }
    return out;
  }

  /**
   * 09 § Player-facing behavior: the caller asks once a day, on `DayPassed`. A fishing zone whose
   * `fish` job no dwarf can reach ({@link fishingTrouble}) is a standing alert: "Fishing #1: no dwarf
   * can reach it."
   */
  fishingAlerts(readers: ReaderSet, tick: number): Announced[] {
    if (!readers.has('14')) return [];
    const buildings = readers.of<BuildingsReader>('14');
    const out: Announced[] = [];
    for (const zoneId of buildings.zonesOfType('fishing')) {
      if (fishingTrouble(readers, zoneId) !== 'no_path') continue;
      const text = this.strings.get('announce.fishing_no_path', { zone: zoneName({ readers, strings: this.strings }, zoneId) });
      out.push(this.appendStanding('alert', text, tick, buildings.zone(zoneId)?.tiles[0], undefined, 'announce.fishing_no_path'));
    }
    return out;
  }

  /**
   * 08 § Pastures and feeding, winter feeding: the caller asks once a day, on `DayPassed`. On the day
   * `HERD_WINTER_NOTE_DAYS` before winter, while the fortress keeps tame grazers and none of its
   * pastures has grass under a roof (cave moss), a note says what winter does to them.
   */
  herdWinterNote(readers: ReaderSet, tick: number): Announced | null {
    const calendar = readers.calendar;
    if (calendar.season !== 2 || calendar.dayOfSeason !== DAYS_PER_SEASON - HERD_WINTER_NOTE_DAYS + 1) return null;
    if (!readers.has('08') || !readers.has('14') || !readers.has('07')) return null;
    const animals = readers.of<AnimalsReader>('08');
    const grazers = animals.tameList().filter((id) => {
      const creature = readers.entities.get(id, C.Creature);
      return creature !== undefined && !creature.faction.startsWith('trader:') && animals.def(creature.species)?.diet === 'grazer';
    });
    if (grazers.length === 0) return null;
    const plants = readers.of<PlantsReader>('07');
    const buildings = readers.of<BuildingsReader>('14');
    const map = readers.map;
    const cave = buildings.zonesOfType('pasture').some((id) => (buildings.zone(id)?.tiles ?? []).some((t) => (map.flagsAt(t) & TileFlag.Outdoor) === 0 && plants.hasGrass(t)));
    if (cave) return null;
    const line = this.append('note', this.strings.get('announce.herd_winter', { days: HERD_WINTER_NOTE_DAYS, n: grazers.length }), tick, undefined, undefined, 'announce.herd_winter');
    return { line, severity: 'note', focus: line.focus };
  }

  /**
   * 24 § Announcements and the log, food a standing order eats: the caller asks once a day, on
   * `DayPassed`. While the fortress's edible units, less what its standing `once` orders will still
   * take of them, are fewer than a season's eating for its dwarves (`DAYS_PER_SEASON` days, a unit
   * for each `HINT_FOOD_DAYS_PER_ITEM` dwarves a day, as the food hint counts) and some standing order
   * turns food into something that is not ({@link foodOrders}: a brew), an alert says so and names the
   * first such order and its workshop: "Food is running low: 40 left, and the hall eats 49 a season.
   * The brew drink order at Still #1 takes brewable plants: [o] lower or remove it."; while the food itself is a
   * season's or more, it says what the orders will take: "The brew drink order at Still #1 will take
   * 40 of the 69 food, and the hall eats 49 a season: [o] lower or remove it." Its focus is the
   * order's workshop. Null when no alert is due. `ui` keeps what it told last ({@link FoodTold}): it comes
   * once, and again when half of the food it told of is gone; not before the food left over has been twice
   * a season's, or a season has gone by.
   */
  foodOrderAlert(readers: ReaderSet, tick: number, ui: { foodTold: FoodTold | null } = { foodTold: null }): Announced | null {
    if (!readers.has('10') || !readers.has('12') || !readers.has('13')) return null;
    const population = readers.of<{ population(): number }>('10').population();
    if (population <= 0) return null;
    const food = readers.of<ItemsReader>('13').countMatching({ edible: true });
    const need = foodFor(population, DAYS_PER_SEASON);
    const orders = foodOrders(readers, this.registry);
    const planned = orders.reduce((sum, order) => sum + order.planned, 0);
    if (food - planned >= 2 * need) ui.foodTold = null;
    if (food - planned >= need) return null;
    // With less drink than dwarves a brew is what the hall needs too: it is named, with no word of taking its order down.
    const brew = food < need && (drinkStock(readers)?.left ?? population) < population ? orders.find((order) => makesDrink(this.registry, order.recipe)) : undefined;
    const first = brew ?? orders[0];
    if (first === undefined) return null;
    if (ui.foodTold !== null && 2 * food > ui.foodTold.food && tick - ui.foodTold.tick < DAYS_PER_SEASON * TICKS_PER_DAY) return null;
    ui.foodTold = { food, tick };
    const env = { readers, registry: this.registry, strings: this.strings };
    const name = first.recipe.name;
    const params = {
      food, need, more: orders.length - 1, planned: Math.min(food, planned),
      recipe: name.charAt(0).toLowerCase() + name.slice(1),
      where: first.workshopId === 0 ? this.strings.get('announce.food_order.any_workshop') : buildingName(env, first.workshopId),
      input: first.property === undefined ? inputWords(env, first.row, 2)
        : this.strings.get('ui.block.property_item', { property: propertyWord(this.strings, first.property), item: matchName(this.registry, first.input, 2, this.strings) }),
    };
    const key = food >= need ? (orders.length === 1 ? 'announce.food_order_plan' : 'announce.food_order_plan_many')
      : brew !== undefined ? 'announce.food_order_dry' : orders.length === 1 ? 'announce.food_order' : 'announce.food_order_many';
    const focus = first.workshopId === 0 || !readers.has('14') ? undefined : readers.of<BuildingsReader>('14').get(first.workshopId)?.footprint[0];
    return { line: this.append('alert', this.strings.get(key, params), tick, focus, undefined, key), severity: 'alert', focus };
  }

  /**
   * 24 § Announcements and the log, Drink runs low: the hall's drink in units and days, and why no more
   * is on its way ({@link drinkWords}). Its focus is the still it names. A note, not an alert, for a hall
   * that has water to drink, unless winter is about to freeze it. The caller asks each game hour and tells it when it is news (`drinkNews`).
   */
  drinkAlert(readers: ReaderSet, stock: DrinkStock, tick: number): Announced {
    const { text, key, focus } = drinkWords({ readers, registry: this.registry, strings: this.strings }, stock);
    const severity = stock.water === undefined || stock.freezes === true ? 'alert' : 'note';
    return { line: this.append(severity, text, tick, focus, undefined, key), severity, focus };
  }

  /** 10 § The midwinter feast: how many of the hall came, "14 came, and drank for 65.", or that all did; '' for an event that does not say. */
  private feastCame(came: number, hall: number, enough: boolean): string {
    if (hall === 0) return '';
    if (came >= hall) return this.strings.get('announce.midwinter.came.all');
    return this.strings.get(`announce.midwinter.came.${enough && came * 2 < hall ? 'few' : 'some'}`, { came, hall });
  }

  /** T-1827: some come to the fire hours after the line was told. While they sit there its count is of those who have come. */
  followEvening(readers: ReaderSet): void {
    const told = this.evening;
    if (told === null) return;
    const guests = readers.has('10') ? readers.of<DwarvesReader>('10').feasting()?.guests.length : undefined;
    if (guests === undefined || !this.lines.includes(told.line)) { this.evening = null; return; }
    if (guests <= told.came) return;
    const [before, now] = [this.feastCame(told.came, told.hall, told.enough), this.feastCame(guests, told.hall, told.enough)];
    told.line.text = told.line.text.replace(before, () => now);
    told.came = guests;
  }

  /** 24 § Announcements and the log, Fine stone: told once a season for the same order. */
  fineStoneNote(readers: ReaderSet, tick: number): void {
    const key = 'announce.fine_stone';
    const news = fineStoneNews(readers, this.registry, this.strings);
    if (news === null || this.toldThisSeason(key, news.text, tick)) return;
    this.append('note', news.text, tick, news.workshopId === 0 ? undefined : entityTile(readers, news.workshopId), undefined, key);
  }

  /** The same: who stood the watch meanwhile, and whether an alarm broke the feast up. */
  private feastWatch(readers: ReaderSet, e: Record<string, unknown>): string {
    const names = (Array.isArray(e['watch']) ? (e['watch'] as EntityId[]) : []).map((id) => this.creatureLabel(readers, id, false));
    return `${names.length === 0 ? '' : this.strings.get('announce.midwinter.came.watch', { names: listText(this.strings, names, 'and') })}${e['alarm'] === true ? this.strings.get('announce.midwinter.came.alarm') : ''}`;
  }

  /**
   * 15 § Registrations, the unburied dead: the caller asks once a day, on `DayPassed`. While some
   * dwarf's body has lain unburied past `UNBURIED_DAYS` (the `unburied_dead` thought's condition),
   * an alert counts every unburied dwarf body and says what holds the burials back, the first that
   * applies: bodies no living dwarf can walk to, when the free coffins (14's `freeCoffins`) are
   * enough for the rest (named, with where the oldest lies, and the memorial slab once it can bear the name); free coffins that no dwarf can walk to, when those it can are too few; every tomb full; then the coffins missing, to build while some are in stock and to order
   * (or set the first tomb's coffins ready) while none are; of coffins placed or on order for every one missing it says so
   * instead, and nothing before `UNBURIED_DAYS` when all are placed. Its focus is the oldest body, or the
   * oldest out of reach. A standing alert: it folds by day. Returns what it appended, or null when no
   * alert is due.
   */
  unburiedAlert(readers: ReaderSet, tick: number): Announced | null {
    if (!readers.has('13') || !readers.has('14')) return null;
    const items = readers.of<ItemsReader>('13');
    // 15 § The unburied dead: a body no living dwarf can walk to (its walker label is none of
    // theirs); with no living dwarf, none is told out of reach.
    const labels = fortressLabels(readers);
    const reached = (tile: TileIndex): boolean => labels === null || labels.size === 0 ||
      (tile >= 0 && labels.has(readers.pathing.labelOf(tile, 'walker')));
    let n = 0;
    let oldest: { id: EntityId; died: number } | null = null;
    let far = 0;
    let farOldest: { id: EntityId; died: number; name: string; tile: TileIndex } | null = null;
    for (const id of readers.entities.with(C.Corpse, C.Item)) {
      const corpse = readers.entities.get(id, C.Corpse);
      if (corpse === undefined || corpse.dwarfName === null || corpse.memorialized === true) continue;
      n += 1;
      if (oldest === null || corpse.diedTick < oldest.died) oldest = { id, died: corpse.diedTick };
      const tile = items.tileOf(id);
      if (reached(tile)) continue;
      far += 1;
      if (farOldest === null || corpse.diedTick < farOldest.died) farOldest = { id, died: corpse.diedTick, name: corpse.dwarfName, tile };
    }
    if (oldest === null) return null;
    const buildings = readers.of<BuildingsReader>('14');
    const coffins = buildings.freeCoffins();
    const shut = coffins.filter((id) => !coffinReached(readers, id, reached));
    const free = coffins.length - shut.length;
    // The bodies a hauler can carry to a coffin.
    const need = n - far;
    const coming = coffinsComing(readers);
    // Every one missing is placed already: the builders have it, and the player has nothing to do, for the days haulers would have.
    const placed = free < need && free + coming.placed >= need;
    if (placed && tick - oldest.died <= UNBURIED_DAYS * TICKS_PER_DAY) return null;
    // With a coffin for each, haulers have `UNBURIED_DAYS` to bring them; short of coffins, it is told the first morning (T-1643).
    if (tick - oldest.died <= UNBURIED_DAYS * TICKS_PER_DAY && free >= need) return null;
    const env = { readers, strings: this.strings };
    let key: string;
    let params: Record<string, string | number>;
    let subject = oldest.id;
    let tile = items.tileOf(oldest.id);
    const tombs = zonesByNumber(buildings, buildings.zonesOfType('tomb'));
    const awaited = deathPlaces(readers).find((p) => p.waits);
    if (readers.has('16') && readers.of<CombatReader>('16').alert() === 'hearth') {
      // 19 § Hearth alert retreat: nobody carries a body now, and nobody builds a coffin.
      key = 'announce.unburied.hearth';
      params = { n };
    } else if (farOldest !== null && free >= need) {
      // Every body that can be reached has its coffin: what holds the rest back is the way to them.
      const p = readers.map.unpack(farOldest.tile);
      // 14 § Burial: bones, and a body that has lain there long enough, can have a slab.
      const slab = buildings.memorialEligible(buildings.deadOf(farOldest.id));
      key = slab ? 'announce.unburied.unreachable_slab' : 'announce.unburied.unreachable';
      const who = far === 1 ? farOldest.name : this.strings.get('announce.unburied.who_more', { name: farOldest.name, more: far - 1 });
      params = { n, who, far, x: p.x, y: p.y, z: p.z };
      subject = farOldest.id;
      tile = farOldest.tile;
    } else if (free < need && shut.length > 0 && free + shut.length >= need) {
      // 14 § Burial: coffins stand free behind something that shuts the way to them.
      subject = shut[0] as EntityId;
      tile = buildings.get(subject)?.origin ?? tile;
      key = 'announce.unburied.shut';
      params = { n, shut: shut.length, ...readers.map.unpack(tile) };
      // One coffin set before another: which to take up, not that "something" stands there (T-1722).
      const before = coffinBefore(readers, subject, reached);
      if (before !== 0) {
        const at = readers.map.unpack(buildings.get(before)?.origin ?? tile);
        key = 'announce.unburied.shut_coffin';
        params = { ...params, bx: at.x, by: at.y, bz: at.z };
      }
    } else if (free < need && !placed && tombs.length > 0 && tombs.every((z) => buildings.tombFull(z))) {
      // 14 § Burial, Coffins ready: no tomb can take another coffin, the first thing to fix.
      key = tombs.length === 1 ? 'announce.unburied.tomb_full' : 'announce.unburied.tombs_full';
      params = { n, tomb: zoneName(env, tombs[0] as EntityId) };
    } else if (free >= need && awaited !== undefined) {
      // 11 § Blocking and retry, *Where one of us fell*: a beast is about where they lie, and nobody goes.
      key = 'announce.unburied.awaited';
      params = { n, who: awaited.name, beast: deathWaitWords({ readers, registry: this.registry, strings: this.strings }, awaited).beast };
    } else {
      // 14 § Burial: with coffins in stock the line says to build them; with none, to order them.
      const match = buildings.types().find((row) => row.tags.includes('coffin'))?.inputs[0]?.match;
      const types = match === undefined ? [] : buildings.inputTypes(match);
      const stock = types.length === 0 ? 0 : items.countAvailable({ types, unoccupied: true });
      // The first tomb the player made (14 § Names and numbers), not the lowest slot.
      const tomb = tombs[0];
      key = free >= need ? 'announce.unburied.free'
        : placed ? 'announce.unburied.placed'
        : stock === 0 && free + coming.placed + coming.ordered >= need ? 'announce.unburied.ordered'
        : stock > 0 ? (free === 0 ? 'announce.unburied' : 'announce.unburied.few')
        : free > 0 ? 'announce.unburied.few_order'
        : tomb === undefined ? 'announce.unburied.order_no_tomb' : 'announce.unburied.order';
      params = { n, free, placed: coming.placed, ordered: coming.ordered, more: need - free - shut.length, tomb: tomb === undefined ? '' : zoneName(env, tomb) };
    }
    // Those still missing are told first, then the coffins that stand but cannot be reached, with the coffin that shuts
    // them in; that is told once in a season, for they may stand so for years (T-1740).
    let text = this.strings.get(key, params);
    const season = Math.floor(tick / (TICKS_PER_DAY * DAYS_PER_SEASON));
    if (!key.startsWith('announce.unburied.shut') && free < need && shut.length > 0 && this.shutCoffins !== `${season}:${shut.join()}`) {
      this.shutCoffins = `${season}:${shut.join()}`;
      const first = shut[0] as EntityId;
      const before = coffinBefore(readers, first, reached);
      const at = readers.map.unpack(buildings.get(before)?.origin ?? 0);
      text += ` ${this.strings.get(before === 0 ? 'announce.unburied.shut_too' : 'announce.unburied.shut_too_coffin',
        { shut: shut.length, ...readers.map.unpack(buildings.get(first)?.origin ?? 0), bx: at.x, by: at.y, bz: at.z })}`;
    }
    // T-1672, T-1805: nobody can bring such a body, and a coffin may stand shut in for long, so either line comes again only by the week.
    if (this.collecting === null && ['announce.unburied.unreachable_slab', 'announce.unburied.awaited', 'announce.unburied.shut', 'announce.unburied.shut_coffin'].includes(key) && this.lines.some((l) => l.key === key && l.subject === subject && l.text === text &&
      tick - (l.last ?? l.tick) < 7 * TICKS_PER_DAY)) return null;
    const focus = tile >= 0 ? tile : undefined;
    const done = this.appendStanding('alert', text, tick, focus, undefined, key);
    done.line.subject = subject;
    return done;
  }

  /** 21 § Player-facing behavior: late in winter, the hall's wealth fallen below the mark that newcomers ask; asked once a day. */
  wealthFellAlert(readers: ReaderSet, tick: number, ui: { wealthStood: number }): Announced | null {
    const bar = wealthFell(readers, tick, ui);
    if (bar === null) return null;
    const key = 'announce.wealth_fell';
    const text = this.strings.get(key, { wealth: markFigure(Math.floor(bar.wealth)), need: markFigure(bar.need) });
    return { line: this.append('alert', text, tick, undefined, undefined, key), severity: 'alert', focus: undefined };
  }

  /** 21 § Player-facing behavior: some days before the season turns, that newcomers may come to a hall short of food for them. The caller asks once a day. */
  newcomersAlert(readers: ReaderSet, tick: number): Announced | null {
    const wave = newcomersHungry({ readers, registry: this.registry, strings: this.strings }, tick);
    if (wave === null) return null;
    const season = seasonName(this.strings, readers.of<ImmigrationReader>('21').nextEvaluation());
    // A cap cannot be set below its least: a small hall can only lay in food.
    const key = wave.mouths > POPULATION_CAP_MIN ? 'announce.newcomers_food_cap' : 'announce.newcomers_food';
    const text = this.strings.get(key, { season, n: wave.n, food: wave.food, days: wave.days, mouths: wave.mouths });
    return { line: this.append('alert', text, tick, undefined, undefined, key), severity: 'alert', focus: undefined };
  }

  /**
   * 17 § Player-facing behavior, the hospital's standing alert: the caller asks once a day, on
   * `DayPassed`. Once a patient has been admitted (`patientSeen`, or one is under care now) or the
   * fortress counts `HOSPITAL_ALERT_DWARVES` living dwarves: with no hospital zone, "No hospital";
   * with one, while no bandage and no cloth is to be had, that the hospital has none. A standing
   * alert: it folds by day. Returns what it appended, or null when no alert is due.
   */
  hospitalAlert(readers: ReaderSet, tick: number, patientSeen: boolean): Announced | null {
    if (!readers.has('13') || !readers.has('14')) return null;
    const dwarves = readers.has('10') ? readers.of<{ list(): readonly EntityId[] }>('10').list().length : 0;
    const underCare = readers.entities.with(C.Patient).some((id) => readers.entities.get(id, C.Creature)?.faction === 'fortress');
    if (!patientSeen && !underCare && dwarves < HOSPITAL_ALERT_DWARVES) return null;
    const hospital = readers.of<BuildingsReader>('14').zonesOfType('hospital')[0];
    const key = hospital === undefined ? 'announce.no_hospital'
      : noDressingToBeHad({ readers, registry: this.registry }) ? 'announce.hospital_no_dressing' : null;
    if (key === null) return null;
    const tile = hospital === undefined ? undefined : readers.of<BuildingsReader>('14').zone(hospital)?.tiles[0];
    const done = this.appendStanding('alert', this.strings.get(key), tick, tile, undefined, key);
    if (hospital !== undefined) done.line.subject = hospital;
    return done;
  }

  /** 18 § Player-facing behavior, "The alert can come down": the day after the line that said so, once more while the alert is Hearth and no foe is about. */
  alertStillUp(readers: ReaderSet, tick: number): Announced | null {
    if (!hearthForNothing(readers)) return null;
    const said = [...this.lines].reverse().find((line) => line.key !== undefined && LOWERS_THE_ALERT.has(line.key));
    if (said === undefined || said.key === 'announce.alert_still_up' || dayIndexOf(tick) - dayIndexOf(said.tick) !== 1) return null;
    const line = this.append('alert', this.strings.get('announce.alert_still_up'), tick, undefined, undefined, 'announce.alert_still_up');
    return { line, severity: 'alert', focus: undefined };
  }

  /** 18 § Player-facing behavior, The hall can work ({@link hallCanWork}): asked each game hour, said once of a party that waits. */
  hallCanWorkAlert(readers: ReaderSet, tick: number): Announced | null {
    const key = 'announce.hall_can_work';
    const party = hallCanWork(readers);
    if (party === null || this.lines.some((line) => line.key === key && line.tick >= party.arrivedTick)) return null;
    return { line: this.append('alert', this.strings.get(key), tick, undefined, undefined, key), severity: 'alert', focus: undefined };
  }

  /** 17 § Player-facing behavior, the wounded who wait ({@link woundedWait}): the caller asks once a day, on `DayPassed`. A standing alert: it folds by day. */
  woundedAlert(readers: ReaderSet, tick: number): Announced | null {
    const told = woundedWait({ readers, registry: this.registry, strings: this.strings }, tick);
    if (told === null) return null;
    const first = told.ids[0] as EntityId;
    const done = this.appendStanding('alert', told.text, tick, entityTile(readers, first), undefined, 'announce.wounded_wait');
    done.line.subject = first;
    return done;
  }

  /** 17 § Player-facing behavior, Nobody goes to them ({@link careKeptNews}): asked each game hour, once a bleeding; `told` is `UiState.onceTold`. */
  careKeptAlert(readers: ReaderSet, told: string[], tick: number): Announced | null {
    const news = careKeptNews({ readers, strings: this.strings }, told);
    if (news === null) return null;
    const focus = entityTile(readers, news.id);
    const line = this.append('danger', news.text, tick, focus, undefined, 'announce.care_kept');
    line.subject = news.id;
    return { line, severity: 'danger', focus };
  }

  /** 17 § Player-facing behavior, He will bleed to death ({@link bleedsOutNews}): once a bleeding, each hour's own after {@link careKeptAlert}. */
  bleedsOutAlerts(readers: ReaderSet, told: string[], tick: number): Announced[] {
    return bleedsOutNews({ readers, strings: this.strings }, told).map(({ id, text }) => {
      const focus = entityTile(readers, id);
      const line = this.append('danger', text, tick, focus, undefined, 'announce.bleeds_out');
      line.subject = id;
      return { line, severity: 'danger', focus };
    });
  }

  /** 17 § Player-facing behavior, a bed too far off ({@link farBedNews}): once a season; `told` is `UiState.onceTold`. */
  farBedAlert(events: readonly GameEvent[], readers: ReaderSet, told: string[], tick: number): Announced | null {
    const said = farBedNews(events, readers, this.strings, told);
    if (said === null) return null;
    const line = this.append('alert', said.text, tick, said.tile, undefined, 'announce.far_bed');
    line.subject = said.id;
    return { line, severity: 'alert', focus: said.tile };
  }

  /**
   * 24 § Announcements and the log: a standing alert (`LOG_STANDING_ALERTS`) that comes again on the day after its line of one
   * key and one condition last came folds into that line, with the newest words, place and one more day. It is told on its
   * first day and on day `LOG_STANDING_AGAIN_DAY`, when the line takes the time and the newest place in the log; on the other
   * days it stays where it is, and what waits for the player stands in Jobs ({@link wants}). A life in danger
   * (`LOG_DAILY_ALERTS`) is told every day. A day without it ends the run (for rot, `LOG_ROT_GAP_DAYS` of them), so a later
   * one starts a line of its own. Anything else, and a standing alert with no such line, is appended as {@link append} does.
   */
  private appendStanding(severity: Severity, text: string, tick: number, focus: TileIndex | undefined, category: string | undefined, key: string): Announced {
    if (this.collecting !== null) {
      const line: LogLine = { tick, severity, text: capitalize(text), count: 1, key, ...(focus === undefined ? {} : { focus }) };
      this.collecting.push(line);
      return { line, severity, focus };
    }
    const folded = severity !== 'note' && category !== 'combat' ? this.fold(text, tick, focus, key) : null;
    if (folded !== null) return { line: folded, severity: folded.severity, focus: folded.focus, folded: true };
    const line = this.append(severity, text, tick, focus, category, key);
    return { line, severity, focus };
  }

  private fold(text: string, tick: number, focus: TileIndex | undefined, key: string): LogLine | null {
    if (LOG_STANDING_ALERTS[key] === undefined) return null;
    const words = text.length > 0 ? text.charAt(0).toUpperCase() + text.slice(1) : text;
    const which = this.condition(key, words);
    const day = dayIndexOf(tick);
    for (let k = this.lines.length - 1; k >= 0; k -= 1) {
      const prev = this.lines[k] as LogLine;
      if (prev.key !== key || prev.severity === 'note' || prev.category === 'combat' || this.condition(key, prev.text) !== which) continue;
      // The newest line of this condition: it folds only when it came the day before, or, told on an earlier day, came today already.
      const since = day - dayIndexOf(prev.last ?? prev.tick);
      if (since > (LOG_ROT_ALERTS.includes(key) ? LOG_ROT_GAP_DAYS : 1) || (since === 0 && prev.last === undefined)) return null;
      if (since > 0) prev.days = (prev.days ?? 1) + 1;
      const days = prev.days ?? 1;
      prev.text = words;
      prev.count = 1;
      if (focus === undefined) delete prev.focus;
      else prev.focus = focus;
      delete prev.subject;
      if (since === 0 || (days !== LOG_STANDING_AGAIN_DAY && !LOG_DAILY_ALERTS.includes(key))) {
        prev.last = tick;
        return prev;
      }
      prev.tick = tick;
      delete prev.last;
      this.lines.splice(k, 1);
      this.lines.push(prev);
      return prev;
    }
    return null;
  }

  /**
   * What waits for the player now (24 § Announcements and the log), for the Jobs panel: the standing alerts that are asked for
   * once a day, asked now and written nowhere. `ui`: what the hospital's and the rot's alert know of the hall.
   */
  wants(readers: ReaderSet, tick: number, ui: { readonly patientSeen: boolean; readonly cropHarvested: boolean }): readonly LogLine[] {
    const out: LogLine[] = [];
    this.collecting = out;
    try {
      this.unburiedAlert(readers, tick);
      this.woundedAlert(readers, tick);
      this.hospitalAlert(readers, tick, ui.patientSeen);
      this.rotAlert(readers, tick, ui.cropHarvested);
      this.herdAlerts(readers, tick);
      this.fishingAlerts(readers, tick);
    } finally {
      this.collecting = null;
    }
    return out;
  }

  /** The newest line of a standing alert's key and condition ({@link condition}), when it last came on the day of `tick`; null otherwise. */
  private lineToday(key: string, text: string, tick: number): LogLine | null {
    const which = this.condition(key, text);
    const day = dayIndexOf(tick);
    for (let k = this.lines.length - 1; k >= 0; k -= 1) {
      const prev = this.lines[k] as LogLine;
      if (prev.key === key && this.condition(key, prev.text) === which) return dayIndexOf(prev.last ?? prev.tick) === day ? prev : null;
    }
    return null;
  }

  /** The discovered tiles beside `tiles` on their levels, each once, ascending. */
  private beside(readers: ReaderSet, tiles: readonly TileIndex[]): TileIndex[] {
    const near = new Set<TileIndex>();
    const map = readers.map;
    for (const t of tiles) {
      const { x, y, z } = map.unpack(t);
      for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
        if (map.inBounds(x + dx, y + dy, z) && discovered(readers, map.index(x + dx, y + dy, z))) near.add(map.index(x + dx, y + dy, z));
      }
    }
    return Array.from(near).sort((a, b) => a - b);
  }

  /** Whether the log holds a line of the key with these words (as the log capitalizes them) from the season of `tick`. */
  private toldThisSeason(key: string, text: string, tick: number): boolean {
    return this.toldSince(key, text, tick, Math.floor(dayIndexOf(tick) / DAYS_PER_SEASON) * DAYS_PER_SEASON);
  }

  /** Whether the log holds this very line from the year up to `tick`. */
  private toldThisYear(key: string, text: string, tick: number): boolean {
    return this.toldSince(key, text, tick, dayIndexOf(tick) - DAYS_PER_YEAR);
  }

  /** Whether the log holds this very line from the day `from` on. */
  private toldSince(key: string, text: string, tick: number, from: number): boolean {
    // A count in brackets may change: "no brewable plant (98 plants, none brewable)" is told, however many the plants.
    const plain = (words: string): string => words.replace(/ \(\d+ [^)]*\)/g, '');
    const words = plain(text.length > 0 ? text.charAt(0).toUpperCase() + text.slice(1) : text);
    return this.lines.some((line) => line.key === key && plain(line.text) === words && line.tick !== tick && dayIndexOf(line.tick) >= from);
  }

  /** Whether the log holds a line of the key from the season of `tick`, whatever its words. */
  private keyThisSeason(key: string, tick: number): boolean {
    const season = Math.floor(dayIndexOf(tick) / DAYS_PER_SEASON);
    return this.lines.some((line) => line.key === key && Math.floor(dayIndexOf(line.tick) / DAYS_PER_SEASON) === season);
  }

  /** The condition a standing alert's line tells of: its key's naming placeholders as its text fills them ('' for the fortress's own). */
  private condition(key: string, text: string): string {
    const fields = LOG_STANDING_ALERTS[key] ?? [];
    if (fields.length === 0) return '';
    const read = this.templateOf(key).exec(text);
    // A text its template does not read (an older template's words) is a condition of its own.
    if (read === null) return text;
    return fields.map((field) => read.groups?.[field] ?? '').join('|');
  }

  /** A key's template as a pattern that reads its placeholders back from the start of a line (case aside: the log capitalizes the first letter). */
  private templateOf(key: string): RegExp {
    let re = this.templates.get(key);
    if (re === undefined) {
      const template = this.strings.get(key);
      const seen = new Set<string>();
      let source = '';
      let at = 0;
      for (const match of template.matchAll(/\{(\w+)(?:\|[^|}]+\|[^|}]+)?\}/g)) {
        const name = match[1] as string;
        source += escapeRegExp(template.slice(at, match.index));
        source += seen.has(name) ? '.+?' : `(?<${name}>.+?)`;
        seen.add(name);
        at = match.index + match[0].length;
      }
      source += escapeRegExp(template.slice(at));
      re = new RegExp(`^${source}`, 'si');
      this.templates.set(key, re);
    }
    return re;
  }

  /**
   * `ui.announce(severity, text, focus?, category?)`, with the dedup rule. `key` is the string key
   * the text was filled from (T-725); an identical line merged into one without a key gives it its own.
   */
  append(severity: Severity, text: string, tick: number, focus?: TileIndex, category?: string, key?: string): LogLine {
    if (text.length > 0) {
      text = text.charAt(0).toUpperCase() + text.slice(1);
    }
    // An identical line merges within `LOG_DEDUP_TICKS`, and within the same day however many lines came between.
    const day = dayIndexOf(tick);
    for (let k = this.lines.length - 1; k >= 0; k -= 1) {
      const prev = this.lines[k] as LogLine;
      // A line from an earlier day outside the window is no candidate, but a later one may still be: scan on.
      if (tick - prev.tick > LOG_DEDUP_TICKS && dayIndexOf(prev.tick) !== day) continue;
      if (prev.text === text && prev.severity === severity && prev.category === category) {
        prev.count += 1;
        prev.tick = tick;
        if (prev.key === undefined && key !== undefined) prev.key = key;
        return prev;
      }
    }
    const line: LogLine = {
      tick,
      severity,
      text,
      count: 1,
      ...(focus === undefined ? {} : { focus }),
      ...(category === undefined ? {} : { category }),
      ...(key === undefined ? {} : { key }),
    };
    this.lines.push(line);
    if (this.lines.length > LOG_MAX_LINES) this.lines.splice(0, this.lines.length - LOG_MAX_LINES);
    return line;
  }

  /** T-684: the lines whose subject is a stack that merged (13's `ItemMerged`, `id` → `into`) name the stack it joined, through every merge of the batch. */
  followMerges(merges: ReadonlyMap<EntityId, EntityId>): void {
    for (const line of this.lines) {
      let id = line.subject;
      for (let hops = 0; id !== undefined && hops < 64 && merges.has(id); hops += 1) id = merges.get(id);
      if (id !== undefined && id !== line.subject) line.subject = id;
    }
  }

  /** The last `n` lines, oldest first (the strip shows the newest at the bottom). */
  tail(n: number): LogLine[] {
    return this.lines.slice(Math.max(0, this.lines.length - n));
  }
}

/**
 * 17 § Registrations: the string key of a death's line by its cause (`announce.died.<cause>`); a
 * blow names its killer when one is known, and a dwarf that bled to death unbandaged why it was not
 * bandaged (`announce.died.bled_out.<untreated>`, T-1364). Null for a cause with no line of its own.
 */
export function deathLineKey(strings: Strings, cause: unknown, killer: unknown, untreated?: unknown): string | null {
  if (typeof cause !== 'string') return null;
  if (cause === 'bled_out' && typeof untreated === 'string' && strings.has(`announce.died.bled_out.${untreated}`)) return `announce.died.bled_out.${untreated}`;
  if (cause === 'killed') return typeof killer === 'string' && killer !== '' ? 'announce.died.killed_by' : 'announce.died.killed';
  const key = `announce.died.${cause}`;
  return strings.has(key) ? key : null;
}

/** What a mistaken shot was: "arrow", "bolt", "spell", or "shot" when nobody can say (`missileOf`). */
export function missileWord(strings: Strings, registry: Registry, missile: string): string {
  return missile === 'spell' || missile === 'shot' ? strings.get(`announce.missile_${missile}`) : itemName(registry, strings, missile, 1);
}

/** A creature as a line names it: its own name ("the risen Dagny Copperspark" for a raised dwarf), else its species with an article ("a deer"). */
export function creatureWords(strings: Strings, registry: Registry, name: string | undefined, speciesIndex: number | undefined): string {
  const table = registry.table<NamedRow>('creatures');
  const speciesRow = typeof speciesIndex === 'number' ? table.byIndex(speciesIndex) : undefined;
  if (name && (!speciesRow || (name !== speciesRow.id && name !== speciesRow.name))) {
    // 25 § Summons, The risen: a raised dwarf is never the dwarf whose name it bears.
    return speciesIndex !== undefined && isRisenDwarf(registry, { name, species: speciesIndex }) ? strings.get('ui.creature.risen_named', { name }) : name;
  }
  return withArticle(strings, speciesRow?.name ?? speciesRow?.id ?? strings.get('ui.creature.unknown'));
}

/** A creature the line has in view: its name, or "the hill giant". */
export function theCreature(strings: Strings, registry: Registry, creature: { readonly name?: string; readonly species?: number } | undefined): string {
  const words = creatureWords(strings, registry, creature?.name, creature?.species);
  const bare = words.replace(/^an? /, '');
  return bare === words ? words : strings.get('ui.creature.the_species', { species: bare });
}

/** A death's killer as its line names it: a creature by {@link creatureWords}, a trap by its building ("a stone-fall trap"), or ''. */
export function killerWords(strings: Strings, registry: Registry, name: string | undefined, species: number | undefined): string {
  if (species === undefined) return name === undefined || name === '' ? '' : withArticle(strings, name.toLowerCase());
  return creatureWords(strings, registry, name, species);
}

/**
 * 16 § Combat log: a blow struck inside the fortress, on a tile under a roof (no `outdoor` flag) that is no
 * cavern's: neither in a cavern's band, dug or not, nor on the ground under its air ({@link cavernOver}).
 */
export function inHalls(readers: ReaderSet, tile: TileIndex | undefined): boolean {
  if (tile === undefined || tile < 0) return false;
  return !readers.map.isOutdoor(tile) && cavernOver(readers.map, tile) === 0;
}

/** T-1783: something lives in a cavern and none of it can walk to the fortress. */
function keptFromUs(readers: ReaderSet, cavern: number): boolean {
  const ids = readers.has('18') ? readers.of<ThreatsReader>('18').cavernMonsters(cavern) : [];
  if (ids.length === 0) return false;
  const labels = fortressLabels(readers);
  return !ids.some((id) => reachesFortress(readers, id, labels));
}

/** The name of the fortress dwarf nearest a tile, on its level and within `WAY_WORD_TILES` of it. */
function nearestOfOurs(readers: ReaderSet, tile: TileIndex): string | undefined {
  const at = readers.map.unpack(tile);
  let best: { name: string; off: number } | undefined;
  for (const id of readers.entities.with(C.Brain)) {
    const [p, creature] = [readers.entities.get(id, C.Position), readers.entities.get(id, C.Creature)];
    if (p === undefined || creature?.faction !== 'fortress' || p.z !== at.z) continue;
    const off = Math.max(Math.abs(p.x - at.x), Math.abs(p.y - at.y));
    if (off <= WAY_WORD_TILES && off < (best?.off ?? Infinity)) best = { name: creature.name, off };
  }
  return best?.name;
}

/**
 * 18 § Siege breakers, the rockgnaw (T-825): the room an engraved wall faces, a zoned tile beside it
 * on its level (the four sides first), or -1.
 */
function engravedRoomTile(readers: ReaderSet, tile: TileIndex): TileIndex {
  if (!readers.has('14')) return -1;
  const b = readers.of<BuildingsReader>('14');
  const map = readers.map;
  const { x, y, z } = map.unpack(tile);
  for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    if (!map.inBounds(x + dx, y + dy, z)) continue;
    const t = map.index(x + dx, y + dy, z);
    if (b.zoneAt(t) !== 0) return t;
  }
  return -1;
}

/** A zone's first tile, for a line about the zone. */
function zoneFocus(readers: ReaderSet, id: unknown): TileIndex | undefined {
  if (typeof id !== 'number' || !readers.has('14')) return undefined;
  return readers.of<BuildingsReader>('14').zone(id)?.tiles[0];
}

function materialByIndex(table: { ids(): readonly string[]; byId(id: string): NamedRow | undefined; index(id: string): number }, index: number): NamedRow | undefined {
  for (const id of table.ids()) if (table.index(id) === index) return table.byId(id);
  return undefined;
}

/** The focus of an event: its `tile`, the first of its `tiles`, or an involved entity's position. */
/** The furniture a tantrum (15's `SulkHappened` of kind `break`) smashes while it stands: its type and tile; null for any other event. */
function sulkPiece(event: GameEvent, readers: ReaderSet): { typeId: string; tile: TileIndex } | null {
  const e = event as unknown as Record<string, unknown>;
  const id = e['buildingId'];
  if (event.type !== 'SulkHappened' || e['kind'] !== 'break' || typeof id !== 'number' || !readers.has('14')) return null;
  const view = readers.of<BuildingsReader>('14').get(id);
  const tile = view?.footprint[0];
  return view === undefined || tile === undefined ? null : { typeId: view.typeId, tile };
}

/** Whether the player has discovered the tile (03 § Discovery); a tile off the map is not. */
function discovered(readers: ReaderSet, tile: TileIndex): boolean {
  const map = readers.map;
  return tile >= 0 && tile < map.w * map.h * map.d && (map.flagsAt(tile) & TileFlag.Discovered) !== 0;
}

/** 18 § Stealth: the line of a sprung ambush: on our raiders or scouts who are going out or coming home, on a dwarf (`placed`: in a zone with a name), or only where. */
function ambushKey(readers: ReaderSet, fields: Readonly<Record<string, unknown>>, placed: boolean): string {
  if (typeof fields['tile'] !== 'number') return 'announce.ambush_sprung';
  const on = fields['onId'];
  if (typeof on !== 'number') return 'announce.ambush_sprung.at';
  const sortie = readers.has('27') ? readers.of<SortiesReader>('27').current() : undefined;
  const road = sortie?.state === 'returning' ? 'home' : sortie?.state === 'leaving' ? 'out' : null;
  if (sortie !== undefined && road !== null && (sortie.members.includes(on) || sortie.hands.includes(on))) {
    return `announce.ambush_sprung.${sortie.order.way === 'scout' ? 'scouts' : 'raiders'}_${road}`;
  }
  return placed ? 'announce.ambush_sprung.place' : 'announce.ambush_sprung.on';
}

export function focusOf(event: GameEvent, readers?: ReaderSet): TileIndex | undefined {
  const e = event as unknown as Record<string, unknown>;
  // 08 § Habits: a thing taken to a nest is found at the nest, not where it lay.
  if (typeof e['nest'] === 'number') return e['nest'];
  // 03 § Sealed vaults: an opened vault is looked at in its middle, not at the hole in its wall.
  if (event.type === 'VaultOpened' && typeof e['centre'] === 'number') return e['centre'];
  if (typeof e['tile'] === 'number') return e['tile'] < 0 ? undefined : e['tile'];
  const tiles = e['tiles'];
  if (Array.isArray(tiles) && typeof tiles[0] === 'number') return tiles[0];
  if (readers !== undefined) {
    const workshopId = e['workshopId'];
    if (typeof workshopId === 'number' && readers.has('14')) {
      const tile = readers.of<BuildingsReader>('14').get(workshopId)?.footprint[0];
      if (tile !== undefined) return tile;
    }
    // A caravan's line about its depot shows the depot (20 § Registrations).
    const depotId = e['depotId'];
    if (typeof depotId === 'number' && readers.has('14')) {
      const tile = readers.of<BuildingsReader>('14').get(depotId)?.footprint[0];
      if (tile !== undefined) return tile;
    }
    const partyId = e['partyId'];
    if (typeof partyId === 'number') {
      const party = readers.entities.get(partyId, C.Party);
      const member = party?.members.find((id) => readers.entities.has(id, C.Position));
      const pos = member === undefined ? undefined : readers.entities.get(member, C.Position);
      if (pos !== undefined) return readers.map.index(pos.x, pos.y, pos.z);
    }
    for (const key of PLACE_KEYS) {
      const id = e[key];
      const tile = typeof id === 'number' && id !== 0 ? entityTile(readers, id) : undefined;
      if (tile !== undefined) return tile;
    }
    const ids = e['ids'];
    if (Array.isArray(ids) && typeof ids[0] === 'number') {
      const tile = entityTile(readers, ids[0]);
      if (tile !== undefined) return tile;
    }
    // A line about a zone (a plot with no seed, a room's new tier) shows the zone (T-679).
    const zoneId = e['zoneId'];
    if (typeof zoneId === 'number') return zoneFocus(readers, zoneId);
  }
  return undefined;
}

/**
 * The ids an event may name whose place is the line's, in the order the place is taken from them: the
 * blow's, the victim's, the subject's (a creature, then an item), then whoever else it names, then the
 * building (T-679).
 */
/** 25 § Hexers: the lines of a raising that name the body and its tile. */
const RISEN_PLACED: Readonly<Record<string, true>> = { Raised: true, RisenFell: true };
/** 03 § Blasting: the charge's lines name its tile; these are the lines for one with no tile. */
const BLAST_UNPLACED: Readonly<Record<string, string>> = {
  ChargePacked: 'announce.charge_packed_unplaced',
  FuseLit: 'announce.fuse_lit_unplaced',
  ChargeMisfired: 'announce.charge_misfired_unplaced',
  Blasted: 'announce.blasted_unplaced',
  StairsBlown: 'announce.stairs_blown',
  ChargeDrowned: 'announce.charge_drowned_unplaced',
  PowderSpoiled: 'announce.powder_spoiled_unplaced',
};

/** 18 § The revenant: the lines that name a place. */
const REVENANT_PLACED: ReadonlySet<string> = new Set(['RevenantKnown', 'RevenantStirs', 'RevenantRose', 'RevenantRested', 'GraveWalkerCame', 'GraveWalkerGone']);

const PLACE_KEYS = ['defenderId', 'attackerId', 'victimId', 'id', 'creatureId', 'itemId', 'dwarfId', 'animalId', 'hunterId', 'targetId',
  'killerId', 'thaneId', 'minerId', 'finderId', 'casterId', 'crafterId', 'smithId', 'coffinId', 'cageItemId', 'trapId', 'buildingId'] as const;

/** The ids an event may name that a line's `[v]` can open, the one it is about first (T-679). */
const SUBJECT_KEYS = ['id', 'creatureId', 'itemId', 'dwarfId', 'victimId', 'defenderId', 'attackerId', 'animalId', 'hunterId', 'targetId',
  'killerId', 'thaneId', 'minerId', 'finderId', 'casterId', 'crafterId', 'smithId', 'coffinId', 'cageItemId'] as const;

/**
 * 24 § Announcements and the log, food a standing order eats: the standing orders that turn food into something that is not food (a
 * brew of plants into drink, a draught of them), in the orders' list order (each workshop's, then the
 * global ones). An order stands while it has work to do: a `once` order with some left, a `maintain`
 * order below its threshold and not held by the food kept for eating (12 § Food kept for eating), at a
 * workshop that is not suspended. `input` is the edible input's match; `planned` the food a `once`
 * order will still take (its input's count times what is left of it), 0 for a `maintain` order.
 */
export function foodOrders(readers: ReaderSet, registry?: Registry): { workshopId: EntityId; recipe: RecipeRow; workshop: string; input: string; row: NamedInput; property?: string; planned: number }[] {
  if (!readers.has('12') || !readers.has('13')) return [];
  const workshops = readers.of<WorkshopsReader>('12');
  const items = readers.of<ItemsReader>('13');
  // 12 § Food kept for eating: a `maintain` order takes none of the food kept for eating.
  const kept = workshops.keptFood();
  const food = items.countAvailable({ edible: true });
  const out: { workshopId: EntityId; recipe: RecipeRow; workshop: string; input: string; row: NamedInput; property?: string; planned: number }[] = [];
  for (const { workshopId, order } of workshops.allOrders()) {
    if (order.mode === 'maintain' ? workshops.orderStock(order) >= order.threshold : order.remaining <= 0) continue;
    if (workshopId !== 0 && readers.entities.get(workshopId, C.Workshop)?.suspended === true) continue;
    const recipe = workshops.recipe(order.recipe);
    const at = recipe === undefined ? undefined : workshops.foodInputs(recipe.id)[0];
    const input = at === undefined ? undefined : recipe?.inputs[at];
    if (recipe === undefined || input === undefined) continue;
    if (order.mode === 'maintain' && kept > 0 && food - input.count < kept) continue;
    // T-1443: only the food the recipe can take counts (a brew takes brewable plants, not turnips):
    // an order that can take none of it now takes no food.
    const usable = registry === undefined ? Infinity : items.countAvailable(recipeInputFilter(registry, input, order));
    if (usable < input.count) continue;
    out.push({ workshopId, recipe, workshop: recipe.workshop, input: input.match, row: input, ...(input.materialProperty === undefined ? {} : { property: input.materialProperty }),
      planned: order.mode === 'once' ? Math.min(input.count * order.remaining, usable) : 0 });
  }
  return out;
}

/** The coffins on their way: those placed and not built yet, and those the orders still have to make. */
function coffinsComing(readers: ReaderSet): { placed: number; ordered: number } {
  const buildings = readers.of<BuildingsReader>('14');
  const placed = buildings.byTag('coffin').filter((id) => ['planned', 'constructing'].includes(buildings.get(id)?.state ?? '')).length;
  if (!readers.has('12')) return { placed, ordered: 0 };
  const workshops = readers.of<WorkshopsReader>('12');
  let ordered = 0;
  for (const { order } of workshops.allOrders()) {
    if (workshops.recipe(order.recipe)?.outputs.some((output) => output.item === 'coffin') !== true) continue;
    ordered += order.mode === 'once' ? order.remaining : Math.max(0, order.threshold - workshops.orderStock(order));
  }
  return { placed, ordered };
}

/** Whether something grows on a plot of the hall. */
function growing(readers: ReaderSet): boolean {
  return readers.entities.with(C.Crop).length > 0;
}

/** Whether a kitchen's order cooks the hall's food now. */
function cooks(readers: ReaderSet, registry: Registry): boolean {
  return foodOrders(readers, registry).some((o) => o.workshop === 'kitchen');
}

/** Whether the input a workshop's order lacks is steel's flux stone, not any stone: the order's recipe, or with none named one ordered there, says so. */
function takesFlux(readers: ReaderSet, workshopId: EntityId, input: string, recipeId: unknown): boolean {
  if (!readers.has('12')) return false;
  const workshops = readers.of<WorkshopsReader>('12');
  const flux = (id: string | number): boolean => workshops.recipe(id)?.inputs.some((i) => i.match === input && i.material === 'flux') === true;
  if (typeof recipeId === 'string' || typeof recipeId === 'number') return flux(recipeId);
  const orders = workshops.allOrders().filter((o) => o.workshopId === workshopId || o.workshopId === 0);
  const taking = orders.filter((o) => workshops.recipe(o.order.recipe)?.inputs.some((i) => i.match === input) === true);
  return taking.length > 0 && taking.every((o) => flux(o.order.recipe));
}

/** The recipes a workshop's line about an input speaks of: the one it names, else those of the orders there that take the input. */
function recipesTaking(readers: ReaderSet, workshopId: EntityId, input: string, recipeId: unknown) {
  if (!readers.has('12')) return [];
  const workshops = readers.of<WorkshopsReader>('12');
  if (typeof recipeId === 'string' || typeof recipeId === 'number') return [workshops.recipe(recipeId)];
  return workshops.allOrders().filter((o) => o.workshopId === workshopId || o.workshopId === 0).map((o) => workshops.recipe(o.order.recipe)).filter((r) => r?.inputs.some((i) => i.match === input) === true);
}

/**
 * T-1443: a workshop's missing input as its idle note names it when an order there takes the input
 * only of some materials (brew: brewable plants): "brewable plant", and the units of the item it
 * cannot take, "brewable plant (98 plants, none brewable)". Null for an input with no property.
 */
function propertyInputName(env: { readers: ReaderSet; registry: Registry; strings: Strings }, workshopId: EntityId, input: string): string | null {
  if (!env.readers.has('12')) return null;
  const workshops = env.readers.of<WorkshopsReader>('12');
  for (const { workshopId: at, order } of workshops.allOrders()) {
    if (at !== workshopId && at !== 0) continue;
    const recipe = workshops.recipe(order.recipe);
    const row = recipe?.inputs.find((i) => i.match === input && i.materialProperty !== undefined);
    if (recipe === undefined || row === undefined) continue;
    const lack = inputLackOf(env, recipe, row, order);
    if (lack?.property === undefined) continue;
    const item = lackItemName(env, lack);
    const other = (lack.plain ?? 0) - lack.have;
    if (other <= 0) return item;
    return env.strings.get('ui.workshop.input_property_none', { item, other, others: matchName(env.registry, input, other, env.strings), property: propertyWord(env.strings, lack.property) });
  }
  return null;
}

/** Where an entity is: a creature's tile, an item's (through its carrier or container), a building's first tile. */
function entityTile(readers: ReaderSet, id: number): TileIndex | undefined {
  const pos = readers.entities.get(id, C.Position);
  if (pos !== undefined) return readers.map.index(pos.x, pos.y, pos.z);
  if (readers.entities.has(id, C.Item) && readers.has('13')) {
    const tile = readers.of<ItemsReader>('13').tileOf(id);
    if (tile >= 0) return tile;
  }
  if (readers.has('14')) return readers.of<BuildingsReader>('14').get(id)?.footprint[0];
  return undefined;
}

/** The creature on the map or the item an event names, the one it is about first; undefined when it names none that exists (T-679). */
export function subjectOf(event: GameEvent, readers: ReaderSet): EntityId | undefined {
  const e = event as unknown as Record<string, unknown>;
  const ids: unknown[] = SUBJECT_KEYS.map((key) => e[key]);
  if (Array.isArray(e['ids'])) ids.push(e['ids'][0]);
  for (const id of ids) {
    if (typeof id !== 'number' || id === 0) continue;
    if (readers.entities.has(id, C.Creature) && readers.entities.has(id, C.Position)) return id;
    if (readers.entities.has(id, C.Item)) return id;
  }
  return undefined;
}

/** Whether an item's type has qualities at all. */
function bearsQuality(registry: Registry, readers: ReaderSet, itemId: unknown): boolean {
  const item = typeof itemId === 'number' ? readers.entities.get(itemId, C.Item) : undefined;
  return item === undefined || registry.table<{ id: string; quality?: boolean }>('items').byIndex(item.type)?.quality === true;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 13 § Rot: the days the fortress's food feeds its dwarves (`HINT_FOOD_DAYS_PER_ITEM` dwarves a unit a day),
 * eaten in the order it rots: what is not eaten by the day it rots feeds nobody.
 */
export function foodLasts(readers: ReaderSet): number {
  if (!readers.has('13') || !readers.has('10')) return 0;
  const population = readers.of<{ population(): number }>('10').population();
  if (population <= 0) return 0;
  const items = readers.of<ItemsReader>('13');
  const stacks: { count: number; until: number }[] = [];
  for (const id of readers.entities.with(C.Item)) {
    const it = items.get(id);
    if (it !== undefined && it.rotStage < 2 && (it.flags & ItemFlag.Merchant) === 0 && items.def(it.type)?.edible === true) stacks.push({ count: it.count, until: (items.rotOutlook(id)?.toRot ?? Infinity) / TICKS_PER_DAY });
  }
  const gone = foodGone(population);
  return stacks.sort((a, b) => a.until - b.until).reduce((day, s) => Math.max(day, Math.min(s.until, gone(s.count, day))), 0);
}

/** 13 § Rot: the fortress's food feeds its dwarves a season or more before it rots. */
export function foodSurplus(readers: ReaderSet): boolean {
  return foodLasts(readers) >= DAYS_PER_SEASON;
}
