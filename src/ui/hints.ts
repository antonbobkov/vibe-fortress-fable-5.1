/** 24 § Hints; ui-keymap-and-screens.md § Hints. Presentation state is saved in the ui section. */
import { C } from '@core/components';
import { DAYS_PER_SEASON, SKILL_MAX_LEVEL, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { Command } from '@core/commands';
import type { GameEvent } from '@core/events';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { ReaderSet } from '@core/readers';
import type { Registry } from '@core/registry';
import type { AnimalsReader } from '@systems/animals';
import { keptDressings } from '@systems/health/supplies';
import { HIVE_FLOWERS_MIN } from '@systems/animals/constants';
import type { BuildingsReader } from '@systems/buildings';
import type { MaterialsReader } from '@systems/materials';
import type { CombatReader } from '@systems/combat';
import { attacksFromRange } from '@systems/combat/threats';
import type { ItemsReader } from '@systems/items';
import { MAKING_SKILLS, type DwarvesReader } from '@systems/dwarves';
import type { Job, JobsReader } from '@systems/jobs';
import type { PlantsReader } from '@systems/plants';
import { HAULER_WARNING_MIN_WORKERS, IDLE_HAULER_WARNING } from '@systems/jobs/constants';
import { BUTCHER_ROT_LIMIT } from '@systems/foraging/constants';
import type { WorkshopsReader } from '@systems/workshops';
import type { UiState } from './ui-state';
import type { AnnouncementLog } from './announcements';
import { othersWell } from './small-lines';
import { HINT_CHECK_HOURS, HINT_FOOD_DAYS, QUALITY_HINT_TIER, THANE_HINT_DWARVES, WALK_HINT_ERRANDS, WALK_HINT_TILES } from './constants';
import { foodFor } from './larder-days';
import { siteFewTrees, type LocalMapSpec } from '@systems/embark';
import type { TerrainReader } from '@systems/terrain';
import { itemName, qualityNamed, speciesPlural, studyHostOf, withArticle } from './messages';
import { raidArrival, theftKey, withRam } from './raid-lines';
import { DESIGNATION_IDS, fortressReach } from './panels/designate';
import { foodAtHand } from './food-at-hand';
import { roomWaitText } from './room-wait';
import { lootDrawsRaids } from './loot-renown';
import { soilHintText } from './soil-rooms';
import { onlyTraded } from './workshop-cost';
import { CARAVAN_DAY_MIN } from '@systems/trade/constants';
import { magmaAt, noOreYet, oreSeenText } from './ore-hint';
import { starvingShutIn } from './shut-in';
import { anyPowderPileNearFire } from './powder-warning';

/** 10's events that end a sleep, a meal or a drink, each with the tiles `walked` to it (`hint_walk_beds`, `hint_walk_food`). */
const WALK_EVENTS: Readonly<Record<string, 'beds' | 'food'>> = { Slept: 'beds', MealEaten: 'food', DrankAlcohol: 'food', DrankWater: 'food', DrankFromPlant: 'food' };

/**
 * The mean of the latest walks of one kind once there are `WALK_HINT_ERRANDS` of them, else -1
 * (`hint_walk_beds`, `hint_walk_food`).
 */
export function walkMean(walks: readonly number[]): number {
  if (walks.length < WALK_HINT_ERRANDS) return -1;
  return walks.reduce((sum, n) => sum + n, 0) / walks.length;
}

/** The string key the miserable line is filled from (`announce.mood_tier`, `_why`, `_many`, `_many_why`). */
const MISERABLE_KEY = 'announce.mood_tier';

export interface HintRow { readonly id: string; readonly trigger: string; readonly text: string }

export interface HintFacts {
  tick: number; year: number; season: number; day: number;
  stillMissing: boolean; drinkLow: boolean; stockpileMissing: boolean; groundItems: number;
  hearthMissing: boolean; hasDiningHall: boolean; bedrooms: number; containersMissing: boolean;
  fuelBlocked: boolean; barrelBlocked: boolean; hunterReady: boolean; farmRejected: boolean; harvested: boolean;
  bareRoomDays: number; threatWarned: boolean; seriousWound: boolean;
  immigrationSkipped: boolean; raidEnded: boolean; cageTrapBuilt: boolean; ramWarned: boolean; siegeWarned?: boolean; lockPicked: boolean; thiefGone?: boolean; tunnelBroke?: boolean; rockgnawHeard?: boolean;
  deepsilverFound: boolean; magmaSeen: boolean;
  haulingPressure?: boolean;
  /** Many idle while much waits for room (`roomWait`; shown on `DayPassed`, T-1864). */
  roomWanted?: boolean;
  roomsInSoil?: boolean;
  lootDraws?: boolean;
  /** The third cavern was breached (the way to deepsilver). */
  cavernThreeBreached?: boolean;
  squadExists?: boolean;
  predatorArrived?: boolean;
  /** A beast that hunts dwarves came while the fortress had no shelter for the Hearth alert. */
  predatorNoShelter?: boolean;
  foodShort?: boolean;
  /** Shown on its `Starving` event with the food at hand (`onEvents`), never by the hourly facts. */
  starving?: boolean;
  /** Shown on the `MoodTierChanged` event that made the fortress's first miserable line (`onEvents`), never by the hourly facts. */
  miserableLine?: boolean;
  noMiners?: boolean;
  noPath?: boolean;
  /** 25 § Player-facing behavior: the runecraft hints, each on stock or buildings. */
  glowcapSeeds?: boolean;
  /** A sanctum zone or a rune circle exists while no glowcap seeds are in stock (`hint_glowcap`). */
  runecraftWithoutSeeds?: boolean;
  /** The first glowcap patch was discovered (`hint_glowcap_patch`). */
  glowcapPatch?: boolean;
  /** The first spider's web was discovered (`hint_web`, T-1765). */
  webSeen?: boolean;
  /** A cave farm lies where the winter nights are too cold for every cave crop (`hint_shallow_farm`, T-1850). */
  shallowFarm?: boolean;
  runeforgePlaced?: boolean;
  runeforgeBuilt?: boolean;
  /** 19 § Hearth alert retreat: the first shot from range by a hostile that hit a civilian of the fortress (shown on its event). */
  shotIntoHall?: boolean;
  /** 19 § Player-facing behavior: a fortification is placed (planned or built; `hint_fortify`), or one was built since the last look. */
  fortificationPlaced?: boolean;
  channelInStock?: boolean;
  sanctumExists?: boolean;
  runecasterExists?: boolean;
  draughtInStock?: boolean;
  herbsEaten?: boolean;
  /** 13 § Aging in a cellar: a stockpile with the cellar setting on is not a working cellar. */
  cellarFailing?: boolean;
  /** 14 § Beds: a dwarf slept on the floor while a pallet's materials were in stock. */
  palletMaterials?: boolean;
  bedsWaitForCloth?: boolean;
  /** 14 § The drying rack: the first drying rack was built. */
  rackBuilt?: boolean;
  /** 08 § Hives: a built hive has too few flowers in reach. */
  hiveShort?: boolean;
  /** 14 § Constructions, Glass: the first glass floor was built over open space (a skylight). */
  skylightBuilt?: boolean;
  /** 08 § Cages: the first caged spider was placed in a cage building. */
  spiderRanch?: boolean;
  /** 13 § Rot: the first food item of the fortress turned stale. */
  foodStale?: boolean;
  /** 03 § Blasting, the hazards: a stockpile that takes powder lies within reach of a fire. */
  powderNearFire?: boolean;
  /** 03 § Caverns: the first cavern was breached. */
  cavernBreached?: boolean;
  /** D-253: a panel's own letter acted where that letter also opens a panel (the screen shows it at once). */
  panelLetterShadowed?: boolean;
  /** Work was ordered while the fortress had not run since it was entered (the screen shows it at once). */
  pausedOrder?: boolean;
  /** A dig was marked that lets deep water in (the screen shows it at once). */
  waterLetIn?: boolean;
  /** 21 § Population cap: the living dwarves of the fortress have reached its cap. */
  populationCapped?: boolean;
  /** Shown on 10's sleep (`walkBeds`) or meal and drink (`walkFood`) events when the latest walks run long (`onEvents`), never by the hourly facts. */
  walkBeds?: boolean;
  walkFood?: boolean;
  /** `hint_quality`: the first item of fine quality or better was made (shown on its `ItemCrafted`). */
  qualityMade?: boolean;
  /** 14 § The pyre: `PYRE_HINT_BODIES` bodies that could be raised lie in the open, and no pyre stands. */
  deadInTheOpen?: boolean;
  /** 12 § Studies: Build › Workshops was shown while some workshop is not known (the screen shows it at once). */
  studyList?: boolean;
  /** 12 § Studies: the fortress's first `StudyCompleted` (shown on its event). */
  studyDone?: boolean;
  /** `hint_thane`: a second season change in a row with no Thane in a fortress of `THANE_HINT_DWARVES` (on the event only). */
  thaneVacant?: boolean;
  /** 12 § Studies: the fortress's first `WorkshopBrought` (shown on its event). */
  workshopBrought?: boolean;
  /** 10 § Inspiration: the first idea, and the first yes to one (each on its event only). */
  inspired?: boolean;
  ideaHeld?: boolean;
  /** 12 § Studies: a corpse that could be butchered lies on the map and the butcher's shop is not known. */
  butcherUnknown?: boolean;
  /** 13 § Artifacts: the fortress's first `ArtifactGained` (shown on its event). */
  artifactGained?: boolean;
  youngBorn?: boolean;
  carvingMade?: boolean;
  /** 18 § Artifacts in captains' hands: the first warning of a captain with an artifact (shown on its event). */
  captainNamed?: boolean;
  /** 12: a workshop first stood idle for want of a stone, with none in the fortress (`onEvents`), never by the hourly facts. */
  stoneMissing?: boolean;
  /** 12: a workshop first had no ore, or the Orders search said it is wanted (`showOre`), never by the hourly facts. */
  oreMissing?: boolean;
  /** 03 § Discovery, ore signs: the first `OreNoticed` (shown on its event). */
  oreNoticed?: boolean;
  /** The tutorial runs, whose own step teaches digging (`hint_dig`). */
  tutorial?: boolean;
  /** 12 § Studies: the hall has no forge, no anvil and none asked for, and the one people that brings one is soon due. */
  anvilWanted?: boolean;
  /** 10 § Inspiration: from the autumn of Year 2 on nobody of the hall is on the way to master a making skill. */
  noHandAtACraft?: boolean;
  /** 02 § Site summary: few trees grow on the site. */
  fewTrees?: boolean;
}

/** Each row is the predicate stated by its `03-content/ui-keymap-and-screens.md` content trigger. */
export function hintPredicate(id: string, f: HintFacts): boolean {
  switch (id) {
    case 'hint_shelter': return f.year === 1 && f.season === 0 && f.day >= 3 && f.squadExists === false;
    case 'hint_predator': return f.predatorArrived === true;
    case 'hint_predator_open': return f.predatorNoShelter === true;
    case 'hint_food': return f.foodShort === true;
    case 'hint_starving': return f.starving === true;
    case 'hint_mood': return f.miserableLine === true;
    case 'hint_no_miners': return f.noMiners === true;
    case 'hint_no_path': return f.noPath === true;
    case 'hint_haulers': return f.haulingPressure === true;
    case 'hint_no_room': return f.roomWanted === true;
    case 'hint_soil': return f.roomsInSoil === true;
    case 'hint_loot': return f.lootDraws === true;
    case 'hint_dig': return f.tick >= 1 && f.tutorial !== true;
    case 'hint_still': return f.stillMissing && f.drinkLow;
    case 'hint_stockpile': return f.stockpileMissing && f.groundItems > 20;
    case 'hint_winter': return f.year === 1 && f.season === 0 && f.day >= WINTER_HINT_DAY;
    case 'hint_hearth': return f.hearthMissing && (f.hasDiningHall || f.bedrooms >= 5);
    case 'hint_containers': return f.containersMissing;
    case 'hint_barrel': return f.barrelBlocked;
    case 'hint_fuel': return f.fuelBlocked;
    case 'hint_hunter': return f.hunterReady;
    case 'hint_farm': return f.farmRejected;
    case 'hint_seeds': return f.harvested;
    case 'hint_room': return f.bareRoomDays >= 3;
    case 'hint_alert': return f.threatWarned;
    case 'hint_depot': return f.year === 1 && ((f.season === 0 && f.day >= CARAVAN_HINT_DAY) || (f.season === 1 && f.day < CARAVAN_DAY_MIN));
    case 'hint_hospital': return f.seriousWound;
    case 'hint_immigration': return f.immigrationSkipped;
    case 'hint_gate': return f.raidEnded;
    case 'hint_cage': return f.cageTrapBuilt;
    case 'hint_fortify': return f.fortificationPlaced === true;
    case 'hint_line_of_fire': return f.shotIntoHall === true;
    case 'hint_troll': return f.ramWarned;
    case 'hint_siege': return f.siegeWarned === true;
    case 'hint_picklock': return f.lockPicked;
    case 'hint_thief': return f.thiefGone === true;
    case 'hint_sapper': return f.tunnelBroke === true;
    case 'hint_rockgnaw': return f.rockgnawHeard === true;
    case 'hint_deep': return f.deepsilverFound;
    case 'hint_magma': return f.magmaSeen;
    case 'hint_deep_cavern': return f.cavernThreeBreached === true;
    case 'hint_glowcap': return f.glowcapSeeds === true || f.runecraftWithoutSeeds === true;
    case 'hint_glowcap_patch': return f.glowcapPatch === true;
    case 'hint_shallow_farm': return f.shallowFarm === true;
    case 'hint_web': return f.webSeen === true;
    case 'hint_runeforge': return f.runeforgePlaced === true;
    case 'hint_staff': return f.runeforgeBuilt === true;
    case 'hint_wand': return f.channelInStock === true;
    case 'hint_sanctum': return f.sanctumExists === true;
    case 'hint_rune_metal': return f.runecasterExists === true;
    case 'hint_draught': return f.draughtInStock === true;
    case 'hint_herbs_eaten': return f.herbsEaten === true;
    case 'hint_cellar': return f.cellarFailing === true;
    case 'hint_pallet': return f.palletMaterials === true;
    case 'hint_pyre': return f.deadInTheOpen === true;
    case 'hint_straw': return f.bedsWaitForCloth === true;
    case 'hint_rack': return f.rackBuilt === true;
    case 'hint_powder_fire': return f.powderNearFire === true;
    case 'hint_hive': return f.hiveShort === true;
    case 'hint_skylight': return f.skylightBuilt === true;
    case 'hint_spider_ranch': return f.spiderRanch === true;
    case 'hint_rot': return f.foodStale === true;
    case 'hint_breach': return f.cavernBreached === true;
    case 'hint_panel_letters': return f.panelLetterShadowed === true;
    case 'hint_paused': return f.pausedOrder === true;
    case 'hint_water': return f.waterLetIn === true;
    case 'hint_cap': return f.populationCapped === true;
    case 'hint_quality': return f.qualityMade === true;
    case 'hint_walk_beds': return f.walkBeds === true;
    case 'hint_walk_food': return f.walkFood === true;
    case 'hint_study': return f.studyList === true;
    case 'hint_study_done': return f.studyDone === true;
    case 'hint_inspiration': return f.inspired === true;
    case 'hint_inspiration_yes': return f.ideaHeld === true;
    case 'hint_thane': return f.thaneVacant === true;
    case 'hint_brought': return f.workshopBrought === true;
    case 'hint_butcher_unknown': return f.butcherUnknown === true;
    case 'hint_artifact': return f.artifactGained === true;
    case 'hint_born': return f.youngBorn === true;
    case 'hint_carving': return f.carvingMade === true;
    case 'hint_named_captain': return f.captainNamed === true;
    case 'hint_stone': return f.stoneMissing === true;
    case 'hint_ore': return f.oreMissing === true;
    case 'hint_ore_sign': return f.oreNoticed === true;
    case 'hint_anvil': return f.anvilWanted === true;
    case 'hint_dry_land': return f.fewTrees === true && f.year === 1 && ((f.season === 0 && f.day >= DRY_LAND_HINT_DAY) || f.season === 1);
    case 'hint_master': return f.noHandAtACraft === true;
    default: return false;
  }
}

/** Whether a workshop's orders wait for fuel: the reader says `missing_input` without naming an input. */
export function fuelShort(readers: ReaderSet, workshopId: number): boolean {
  if (!readers.has('12')) return false;
  const reader = readers.of<WorkshopsReader>('12');
  return reader.ordersOf(workshopId).some((order) => {
    const recipe = reader.recipe(order.recipe);
    return recipe !== undefined && reader.isRunnable(recipe.id, workshopId).reason === 'missing_input';
  });
}

/**
 * 12 § Studies, 24 § Hints: the workshop types a hint's text names. In a fortress that studies, the
 * hint adds, for each it has not worked out, where the hall works it out (`ui.hint.study_where`).
 */
export const HINT_WORKSHOPS: Readonly<Record<string, readonly string[]>> = {
  hint_containers: ['clothier'],
  hint_fuel: ['wood_furnace'],
  hint_cage: ['kennel'],
  hint_thief: ['kennel'],
  hint_magma: ['forge'],
  hint_glowcap: ['jeweler'],
  hint_cap: ['runeforge'],
  hint_anvil: ['forge'],
};

/** The day of spring, in Year 1, that tells of the first caravan: at least a week before it, three at most. A hint held for the lesson may come later, until the caravan may be there. */
const CARAVAN_HINT_DAY = 26;
/** The day of the first spring that tells of winter. A hint held for the lesson may come later in that spring. */
const WINTER_HINT_DAY = 20;

/** The day of the first spring that tells what a land of few trees lives on. A hint held for the lesson may come later, until the autumn. */
const DRY_LAND_HINT_DAY = 6;

/** 24 § Hints, The lesson: the danger and the full stockpile, which are told during the lesson too, at once. */
const URGENT: ReadonlySet<string> = new Set([
  'hint_predator', 'hint_predator_open', 'hint_alert', 'hint_food', 'hint_starving', 'hint_hospital', 'hint_water', 'hint_powder_fire', 'hint_breach', 'hint_no_room',
  'hint_troll', 'hint_siege', 'hint_line_of_fire', 'hint_sapper', 'hint_rockgnaw', 'hint_picklock', 'hint_named_captain',
]);
/** Those of a moment that comes again: held back they are not kept, and show at the next such moment. */
const OF_THE_MOMENT: ReadonlySet<string> = new Set(['hint_panel_letters', 'hint_paused', 'hint_study', 'hint_farm', 'hint_haulers', 'hint_stone', 'hint_ore', 'hint_walk_beds', 'hint_walk_food', 'hint_thane']);
/** Those whose time runs out: first of the ones that wait. */
const DATED: readonly string[] = ['hint_winter', 'hint_depot'];

/** The hints held back for the lesson (saved): the day the last of them was shown, -1 before the first, and those of an event that is past. */
export interface HintHold {
  last: number;
  waiting: { readonly id: string; readonly text?: string }[];
}

/** 24 § Hints, A fight and a death: those told in a fight too, at once: they are about the danger. */
const IN_A_FIGHT: ReadonlySet<string> = new Set([...URGENT].filter((id) => id !== 'hint_food' && id !== 'hint_no_room'));
/** How long after the last blow of a fight, and after a death in the hall, the other hints wait. */
const AFTER_BLOW_TICKS = TICKS_PER_HOUR;
const AFTER_DEATH_TICKS = 6 * TICKS_PER_HOUR;

/** The hints held back for a fight or a death (saved): until when, and those of an event that is past. */
export interface HintQuiet {
  until: number;
  waiting: { readonly id: string; readonly text?: string }[];
}

/** The day of winter from which `hint_anvil` may show. */
const ANVIL_HINT_DAY = 20;
/** `hint_master`: how many dwarves the hall has, and the level that is on the way to mastery (unmeasured). */
const MASTER_HINT_DWARVES = 12;
const MASTER_HINT_LEVEL = 5;
/** `hint_pyre`: the bodies in the open that raise it. */
const PYRE_HINT_BODIES = 10;

/** 24 § Hints: one tip for one thing (T-1852): each of these, once shown, says what the others would. */
const SAYS_ALSO: Readonly<Record<string, readonly string[]>> = {
  hint_study: ['hint_study_done', 'hint_brought'],
  hint_study_done: ['hint_brought'],
  hint_walk_beds: ['hint_walk_food'],
  hint_walk_food: ['hint_walk_beds'],
  hint_predator: ['hint_alert'],
  hint_alert: ['hint_predator'],
  hint_sapper: ['hint_soil'],
};

/** What the fortress's map was made from; null for a map of no site. */
const siteSpec = (readers: ReaderSet): LocalMapSpec | null => (readers.has('03') ? readers.of<TerrainReader>('03').spec() : null);

export class HintEngine {
  readonly registered: HintRow[] = [];
  /** Whether the tutorial runs; the app says. */
  tutorial: () => boolean = () => false;
  /** Whether the tutorial has steps left; the app says. */
  lesson: () => boolean = () => false;
  constructor(private readonly registry: Registry, private readonly ui: UiState, private readonly log: AnnouncementLog) {
    for (const id of registry.table<HintRow>('hints').ids()) this.hint(registry.table<HintRow>('hints').byId(id) as HintRow);
  }

  /** 24 § Interfaces: `ui.registerHint(hint)`; content rows register in their authored order. */
  hint(row: HintRow): void {
    if (!this.registered.some((old) => old.id === row.id)) this.registered.push(row);
  }

  /** Shows a hint once; `text` replaces the row's text for a hint whose words are made when it shows (`hint_starving`). */
  show(id: string, tick: number, enabled = true, text?: string): boolean {
    if (!enabled || this.ui.hintsShown.includes(id)) return false;
    const row = this.registered.find((hint) => hint.id === id);
    if (row === undefined || this.holds(id, tick, text)) return false;
    this.tell(row, tick, text);
    return true;
  }

  private tell(row: HintRow, tick: number, text?: string): void {
    const { id } = row;
    this.log.append('note', `☼ ${text ?? row.text}`, tick, undefined, 'hint');
    this.ui.hintsShown.push(id);
    this.ui.hintsShown.sort();
    this.forget(id);
    for (const other of SAYS_ALSO[id] ?? []) this.known(other);
  }

  /** Nothing of the hint waits any more. */
  private forget(id: string): void {
    this.ui.hintPending = this.ui.hintPending.filter((pending) => pending !== id);
    for (const held of [this.ui.hintHold, this.ui.hintQuiet]) if (held !== null) held.waiting = held.waiting.filter((one) => one.id !== id);
  }

  /** 24 § Hints, A fight and a death: a blow by or at one of the hall, or the death of one, and the hints wait a while. */
  private quieten(event: GameEvent, readers: ReaderSet): void {
    if (event.type !== 'CreatureDied' && event.type !== 'AttackResolved') return;
    const { tick } = readers.calendar;
    const e = event as Readonly<Record<string, unknown>>;
    let until = 0;
    if (event.type === 'CreatureDied' && ((typeof e['id'] === 'number' && readers.entities.has(e['id'], C.Brain)) ||
      (e['faction'] === 'fortress' && e['species'] === this.registry.table('creatures').index('dwarf')))) until = tick + AFTER_DEATH_TICKS;
    if (event.type === 'AttackResolved') {
      const [by, at] = [Number(e['attackerId']), Number(e['defenderId'])];
      const ours = (id: number): boolean => this.fortressDwarf(readers, id);
      if (ours(at) ? !ours(by) : ours(by) && readers.entities.has(at, C.Hostile)) until = tick + AFTER_BLOW_TICKS;
    }
    if (until === 0) return;
    this.ui.hintQuiet ??= { until, waiting: [] };
    this.ui.hintQuiet.until = Math.max(this.ui.hintQuiet.until, until);
  }

  /** A hint is kept for later, with the words it has now. */
  private keep(held: { waiting: { readonly id: string; readonly text?: string }[] }, id: string, text?: string): void {
    const at = held.waiting.findIndex((one) => one.id === id);
    const kept = { id, ...(text === undefined ? {} : { text }) };
    if (at < 0) held.waiting.push(kept);
    else held.waiting[at] = kept;
  }

  /** The fight is over and the hours after a death are out: what waited for it comes, one an hour. */
  private nextAfterQuiet(tick: number, now: readonly { readonly id: string; readonly text?: string }[]): void {
    const quiet = this.ui.hintQuiet;
    if (quiet === null || tick < quiet.until) return;
    const next = quiet.waiting[0] ?? now[0];
    if (next === undefined) { this.ui.hintQuiet = null; return; }
    const row = this.registered.find((hint) => hint.id === next.id);
    if (row !== undefined) this.tell(row, tick, next.text);
    else this.forget(next.id);
  }

  /** The lesson runs, in the first spring: from here on hints are held back. */
  private running(tick: number): boolean {
    const runs = this.lesson() && tick < DAYS_PER_SEASON * TICKS_PER_DAY;
    if (runs) this.ui.hintHold ??= { last: -1, waiting: [] };
    return runs;
  }

  /**
   * 24 § Hints, The lesson: whether a hint is held back now. While the lesson runs in the first spring, all
   * but the urgent are; when it is over, those kept come one a day (`nextHeld`), until none waits.
   */
  private holds(id: string, tick: number, text?: string): boolean {
    const quiet = this.ui.hintQuiet;
    if (quiet !== null && tick < quiet.until && !IN_A_FIGHT.has(id)) {
      if (!OF_THE_MOMENT.has(id)) this.keep(URGENT.has(id) ? quiet : this.ui.hintHold ?? quiet, id, text);
      return true;
    }
    if (URGENT.has(id)) return false;
    const running = this.running(tick);
    const hold = this.ui.hintHold;
    if (hold === null) return false;
    if (OF_THE_MOMENT.has(id)) {
      const day = Math.floor(tick / TICKS_PER_DAY);
      if (running || day <= hold.last) return true;
      hold.last = day;
      return false;
    }
    this.keep(hold, id, text);
    return true;
  }

  /** The next held hint, once the lesson is over and none was shown today: `now` are those whose trigger holds at this hour. */
  private nextHeld(readers: ReaderSet, now: readonly { readonly id: string; readonly text?: string }[]): void {
    const hold = this.ui.hintHold;
    const { tick } = readers.calendar;
    if (hold === null || this.running(tick) || tick < (this.ui.hintQuiet?.until ?? 0)) return;
    const day = Math.floor(tick / TICKS_PER_DAY);
    if (day <= hold.last) return;
    const next = now.find((one) => DATED.includes(one.id)) ?? hold.waiting[0] ?? now[0];
    if (next === undefined) { this.ui.hintHold = null; return; }
    hold.last = day;
    const row = this.registered.find((hint) => hint.id === next.id);
    if (row !== undefined) this.tell(row, tick, next.text);
    else this.forget(next.id);
  }

  /** A hint the player no longer needs: it counts as shown, and says nothing. */
  known(id: string): void {
    this.forget(id);
    if (this.ui.hintsShown.includes(id)) return;
    this.ui.hintsShown.push(id);
    this.ui.hintsShown.sort();
  }

  /** 24 § Hints: no tip for what the player has already done (T-1852). */
  learned(readers: ReaderSet): void {
    if (!readers.has('14')) return;
    const buildings = readers.of<BuildingsReader>('14');
    const shown = (id: string): boolean => this.ui.hintsShown.includes(id);
    const raised = readers.has('16') && readers.of<CombatReader>('16').alert() !== 'calm';
    if (!(shown('hint_alert') && shown('hint_predator')) && (raised || ['door', 'hatch'].some((tag) => buildings.byTag(tag).some((id) => buildings.get(id)?.mode === 'lock_on_alert')))) {
      this.known('hint_alert');
      this.known('hint_predator');
    }
    if (!shown('hint_farm') && buildings.zonesOfType('farm_plot').length > 0) this.known('hint_farm');
    for (const [hint, types] of [['hint_depot', ['trade_depot']], ['hint_gate', ['drawbridge']], ['hint_pallet', ['pallet', 'straw_pallet']]] as const) {
      if (!shown(hint) && types.some((type) => buildings.byType(type).length > 0)) this.known(hint);
    }
  }

  /** `hint_ore` (T-1642): how to look for ore, with what the rock seen so far may hold. Shown when a workshop first has none (a smelter, or the bench that works the smelter out), or the Orders search first says it is wanted. */
  showOre(readers: ReaderSet, enabled = true): void {
    if (!enabled || this.ui.hintsShown.includes('hint_ore')) return;
    const text = this.registered.find((hint) => hint.id === 'hint_ore')?.text ?? '';
    this.show('hint_ore', readers.calendar.tick, true, text.replace(/\{seen\}/, () => oreSeenText({ readers, registry: this.registry, strings: this.log.strings })));
  }

  onEvents(events: readonly GameEvent[], readers: ReaderSet, enabled = true): void {
    for (const event of events) {
      if (event.type === 'JobUnblocked' || event.type === 'JobCompleted' || event.type === 'JobCancelled' || (event.type === 'JobBlocked' && event['reason'] !== 'unreachable')) {
        this.ui.hintUnreachableSince = this.ui.hintUnreachableSince.filter(([id]) => id !== event['jobId']);
      }
    }
    if (!enabled) {
      // The Jobs panel reads the clock of the jobs with no way to them, hints or no hints.
      if (events.some((event) => event.type === 'HourPassed') && readers.calendar.hour % HINT_CHECK_HOURS === 0) this.noPath(readers);
      return;
    }
    for (const event of events) this.quieten(event, readers);
    for (const event of events) {
      this.mark(event, readers);
      // 24 § Hints: a raid or an ambush at a Calm fortress shows the alert hint again, a season after it last showed.
      if (raidArrival(event as Readonly<Record<string, unknown>>) && readers.has('16') && readers.of<CombatReader>('16').alert() === 'calm') { this.learned(readers); this.show('hint_alert', readers.calendar.tick); }
      // The first `Starving` for hunger names the food at hand, after the day's starving line.
      if (event.type === 'Starving' && event['need'] === 'hunger' && !this.ui.hintsShown.includes('hint_starving')) {
        this.show('hint_starving', readers.calendar.tick, true, this.starvingText(readers));
      }
      // The first item of fine quality or better says how quality is made, naming its maker and the item.
      // A beginner's hint: a Legendary crafter's work does not call it (a save with no hints seen, written headless, would).
      if (event.type === 'ItemCrafted' && Number(event['quality'] ?? 0) >= QUALITY_HINT_TIER && !this.ui.hintsShown.includes('hint_quality') && !this.legendaryCrafter(readers, event as Readonly<Record<string, unknown>>)) {
        this.show('hint_quality', readers.calendar.tick, true, this.qualityText(readers, event as Readonly<Record<string, unknown>>));
      }
      // A long average walk to bed, or to food and drink, says where to put them.
      const walk = WALK_EVENTS[event.type];
      if (walk !== undefined && typeof event['walked'] === 'number') this.walked(walk, event['walked'], readers.calendar.tick);
      // The first miserable line of the fortress says where to read what helps, after it.
      if (event.type === 'MoodTierChanged' && !this.ui.hintsShown.includes('hint_mood') && this.log.lines.some((line) => line.key?.startsWith(MISERABLE_KEY) === true)) {
        this.show('hint_mood', readers.calendar.tick);
      }
      // 12 § Studies: the first study done, and the first workshop a dwarf brings, say how studies go.
      if (event.type === 'StudyCompleted') this.show('hint_study_done', readers.calendar.tick);
      // 18 § Siege breakers: what stops a ram, under the first warning that names a ram or trollkin.
      if (event.type === 'ThreatWarning' && withRam(event as Readonly<Record<string, unknown>>)) this.show('hint_troll', readers.calendar.tick);
      // 19 § Player-facing behavior: where the squads belong, under the first warning of a siege (T-1746).
      if (event.type === 'ThreatWarning' && event['kind'] === 'siege') this.show('hint_siege', readers.calendar.tick);
      // 18 § Siege breakers: what stops a sapper, a day before the first one digs, while there is still time to prepare.
      if (event.type === 'ThreatWarning' && Array.isArray(event['breakers']) && event['breakers'].includes('sapper')) this.show('hint_sapper', readers.calendar.tick);
      // 12 § Registrations: the first workshop idle for want of a stone, and for want of ore, after its line (T-1642, T-1643).
      if (event.type === 'WorkshopBlocked' && event['reason'] === 'missing_input') {
        if (event['input'] === 'raw_stone' && readers.has('13') && readers.of<ItemsReader>('13').count('raw_stone') === 0) this.show('hint_stone', readers.calendar.tick);
        if (event['input'] === 'ore') this.showOre(readers);
      }
      // 03 § Discovery, ore signs (T-1795): the first word of a miner says how to follow it; and a hall that has dug and has none is told how to look.
      if (event.type === 'OreNoticed') this.show('hint_ore_sign', readers.calendar.tick);
      if (event.type === 'DayPassed' && !this.ui.hintsShown.includes('hint_ore') && readers.calendar.year * 4 + readers.calendar.season > 4 && noOreYet(readers, this.registry)) this.showOre(readers);
      if (event.type === 'CaptainArtifactWarned') this.show('hint_named_captain', readers.calendar.tick);
      if (event.type === 'SeasonChanged') this.thaneVacant(readers);
      if (event.type === 'WorkshopBrought') this.show('hint_brought', readers.calendar.tick);
      // 10 § Inspiration: the first idea, and the first yes.
      if (event.type === 'InspirationOffered') this.show('hint_inspiration', readers.calendar.tick);
      if (event.type === 'InspirationAnswered' && event['answer'] === 'yes') this.show('hint_inspiration_yes', readers.calendar.tick);
      // 08 § Breeding: the hall's first young; 03 § Engravings: its first carving can be read.
      if (event.type === 'AnimalBorn' && !this.ui.hintsShown.includes('hint_born')) this.show('hint_born', readers.calendar.tick, true, this.bornText(events));
      if (event.type === 'JobCompleted' && event['jobType'] === 'engrave') this.show('hint_carving', readers.calendar.tick);
      if (event.type === 'ArtifactGained') this.show('hint_artifact', readers.calendar.tick);
      // 18 § Siege breakers, A hall in soil: the rooms a sapper can dig into, a season before the first may come.
      if (event.type === 'DayPassed' && !this.ui.hintsShown.includes('hint_soil') && !this.ui.hintsShown.includes('hint_sapper')) {
        const soil = soilHintText({ readers, registry: this.registry, strings: this.log.strings });
        if (soil !== '') this.show('hint_soil', readers.calendar.tick, true, soil);
      }
      // 18 § Renown, What loot does: the spare arms raids have left here bring bigger ones.
      if (event.type === 'DayPassed' && !this.ui.hintsShown.includes('hint_loot') && lootDrawsRaids(readers, this.registry)) this.show('hint_loot', readers.calendar.tick);
      if (event.type === 'DayPassed' && readers.has('11')) {
        const jobs = readers.of<JobsReader>('11');
        if (jobs.wantsHaulingCount() > IDLE_HAULER_WARNING && jobs.workersWithLabor('hauling').length < HAULER_WARNING_MIN_WORKERS) {
          this.show('hint_haulers', readers.calendar.tick);
        }
        // T-1864: the idle have nothing to carry, for want of room. Once in a hall.
        const room = this.ui.hintsShown.includes('hint_no_room') ? '' : roomWaitText(readers, this.log.strings, 'hint.hint_no_room');
        if (room !== '') this.show('hint_no_room', readers.calendar.tick, true, room);
      }
      if (event.type === 'HourPassed' && readers.calendar.hour % HINT_CHECK_HOURS === 0) this.evaluate(readers);
    }
  }

  /**
   * `hint_walk_beds` or `hint_walk_food`: the latest `WALK_HINT_ERRANDS` walks of the kind are kept, and
   * the hint shows, naming their mean, once that mean reaches `WALK_HINT_TILES`.
   */
  private walked(kind: 'beds' | 'food', tiles: number, tick: number): void {
    const id = kind === 'beds' ? 'hint_walk_beds' : 'hint_walk_food';
    if (this.ui.hintsShown.includes(id)) return;
    const list = this.ui.hintWalks[kind];
    list.push(tiles);
    if (list.length > WALK_HINT_ERRANDS) list.splice(0, list.length - WALK_HINT_ERRANDS);
    const mean = walkMean(list);
    if (mean >= WALK_HINT_TILES && this.show(id, tick, true, this.log.strings.get(`hint.${id}`, { tiles: Math.round(mean) }))) list.length = 0;
  }

  /**
   * `hint_starving`'s words: with food in the stores that some starving dwarf cannot reach, that it is
   * there and how many cannot reach it; else the food at hand now, or the advice for none.
   */
  private starvingText(readers: ReaderSet): string {
    const strings = this.log.strings;
    const shut = starvingShutIn(readers);
    if (shut.length > 0) return strings.get('ui.starving_hint.shut_in', { n: shut.length });
    const food = foodAtHand(readers, this.registry, strings);
    return food.length === 0 ? strings.get('ui.starving_hint.none') : strings.get('hint.hint_starving', { food: food.join('; ') });
  }

  /**
   * `hint_thane` (10 § Titles): a fortress of `THANE_HINT_DWARVES` with no living Thane at a season change is
   * marked; at the next with neither changed the hint shows. A Thane named, or fewer dwarves, clears the mark.
   */
  private thaneVacant(readers: ReaderSet): void {
    const id = 'hint_thane';
    if (this.ui.hintsShown.includes(id) || !readers.has('10')) return;
    const dwarves = readers.of<{ population(): number; holder(title: string): number }>('10');
    const thane = dwarves.holder('thane');
    const vacant = (thane === 0 || !readers.entities.alive(thane)) && dwarves.population() >= THANE_HINT_DWARVES;
    if (!vacant) { this.ui.hintPending = this.ui.hintPending.filter((pending) => pending !== id); return; }
    if (this.pending(id)) this.show(id, readers.calendar.tick);
    else this.markId(id);
  }

  /** `hint_born`'s words: the young of the first kind born, counted ("The hall's first litter: 3 dogs. …"). */
  private bornText(events: readonly GameEvent[]): string {
    const born = events.filter((event) => event.type === 'AnimalBorn');
    const species = String(born[0]?.['species'] ?? '');
    const row = this.registry.table<{ id: string; name: string; plural?: string }>('creatures').byId(species);
    const n = born.filter((event) => event['species'] === species).length;
    const young = n === 1 ? withArticle(this.log.strings, row?.name ?? species) : `${n} ${speciesPlural(row)}`;
    return this.log.strings.get('hint.hint_born', { young });
  }

  /** The crafter of an `ItemCrafted` is Legendary in its recipe's skill. */
  private legendaryCrafter(readers: ReaderSet, event: Readonly<Record<string, unknown>>): boolean {
    if (!readers.has('10')) return false;
    const skill = this.registry.table<{ id: string; skill?: string }>('recipes').byId(String(event['recipeId'] ?? ''))?.skill;
    return skill !== undefined && readers.of<{ skill(id: number, skillId: string): number }>('10').skill(Number(event['crafterId'] ?? 0), skill) >= SKILL_MAX_LEVEL;
  }

  /** `hint_quality`'s words: "Frode Brightward made a fine figurine. Quality comes from skill: …". */
  private qualityText(readers: ReaderSet, event: Readonly<Record<string, unknown>>): string {
    const strings = this.log.strings;
    const dwarf = readers.entities.get(Number(event['crafterId'] ?? 0), C.Creature)?.name ?? '';
    const item = readers.has('13') ? readers.of<ItemsReader>('13').get(Number(event['itemId'] ?? 0)) : undefined;
    const typeId = item === undefined ? '' : this.registry.table<{ id: string }>('items').byIndex(item.type)?.id ?? '';
    const quality = Number(event['quality'] ?? 0);
    const what = withArticle(strings, typeId === '' ? strings.get(`ui.item.quality.${quality}`) : qualityNamed(strings, quality, itemName(this.registry, strings, typeId)));
    return strings.get('hint.hint_quality', { dwarf, what });
  }

  private pending(id: string): boolean { return this.ui.hintPending.includes(id); }
  private markId(id: string): void {
    if (!this.ui.hintsShown.includes(id) && !this.pending(id)) this.ui.hintPending.push(id);
  }

  private mark(event: GameEvent, readers: ReaderSet): void {
    const fields = event as Record<string, unknown>;
    if (event.type === 'CropHarvested') this.markId('hint_seeds');
    if (event.type === 'ThreatWarning') this.markId('hint_alert');
    // A beast that hunts dwarves has come (08 § Registrations), or one has wounded a fortress dwarf.
    if (event.type === 'AnimalSpawned' && typeof fields['species'] === 'string') {
      const creatures = this.registry.table<{ id: string }>('creatures');
      if (creatures.has(fields['species']) && readers.has('08') && readers.of<AnimalsReader>('08').huntsDwarves(fields['species'])) {
        // With no shelter yet the alert would only stop the work (19 § Hearth alert retreat): the hint says a hall comes first.
        this.markId(this.hasShelter(readers) ? 'hint_predator' : 'hint_predator_open');
      }
    }
    if (event.type === 'AttackResolved' && fields['outcome'] === 'hit' && this.animalWoundedDwarf(readers, Number(fields['attackerId']), Number(fields['defenderId']))) this.markId('hint_alert');
    if (event.type === 'ImmigrationSkipped' && fields['reason'] === 'spirit') this.markId('hint_immigration');
    // 25 § Draughts: a raw plant eaten while a draught brewed from plants is ordered (a fun feature: the herbs are food too).
    if (event.type === 'MealEaten' && fields['kind'] === 'raw' && fields['mealType'] === 'plant_food' && this.draughtWantsPlants(readers)) this.markId('hint_herbs_eaten');
    if (event.type === 'RaidEnded') this.markId('hint_gate');
    // 14 § Beds: someone slept on the floor with a pallet's materials (cloth, wool, straw or reeds) in stock.
    if (event.type === 'Slept' && fields['onFloor'] === true && this.palletMaterials(readers)) this.markId('hint_pallet');
    // 12 § Cloth kept for dressings: a bed waits for the kept cloth, and nothing else for one is in stock.
    if (((event.type === 'WorkshopBlocked' && fields['reason'] === 'cloth_kept') || (event.type === 'BuildingPlaced' && fields['buildingType'] === 'pallet')) && !this.palletMaterials(readers)) this.markId('hint_straw');
    // 18 § Siege breakers, the picklock (T-823): the first lock it picks.
    if (event.type === 'LockPicked') this.markId('hint_picklock');
    // 18 § Stealth: the first theft by a thief: what would have seen it (play-test 71).
    if (event.type === 'ThiefEscaped' && theftKey(readers, fields['partyId']) === 'announce.thief_escaped') this.markId('hint_thief');
    // 18 § Siege breakers, the sapper (T-824): the first tunnel that breaks through.
    if (event.type === 'TunnelBroke' && fields['digger'] === undefined) this.markId('hint_sapper');
    // 18 § Siege breakers, the rockgnaw (T-825): the first time the rock rings.
    if ((event.type === 'TunnelHeard' || event.type === 'TunnelClose') && fields['digger'] === 'rockgnaw') this.markId('hint_rockgnaw');
    // 03 § Fluids: a forge over magma is news once magma has been seen (T-1643).
    if (event.type === 'TilesDiscovered' && Array.isArray(fields['tiles']) && (fields['tiles'] as unknown[]).some((tile) => typeof tile === 'number' && magmaAt(readers, tile))) this.markId('hint_magma');
    // 03 stage 7: deepsilver lies within two tiles of magma, at z6 and below; the third cavern is the way there. A map of a poor region has none.
    if (event.type === 'CavernBreached' && fields['cavern'] === 3 && (!readers.has('03') || readers.of<{ hasDeepsilver(): boolean }>('03').hasDeepsilver())) this.markId('hint_deep_cavern');
    // 03 § Discovery: the walling advice waits until something can walk in.
    if ((event.type === 'CavernBreached' && fields['open'] !== false) || event.type === 'CavernOpened') this.markId('hint_breach');
    // 25 § Player-facing behavior: the first glowcap patch seen says what it gives.
    if (event.type === 'TilesDiscovered' && Array.isArray(fields['tiles']) && readers.has('07') &&
      (fields['tiles'] as unknown[]).some((tile) => typeof tile === 'number' && readers.of<PlantsReader>('07').speciesAt(tile) === 'glowcap_patch')) this.markId('hint_glowcap_patch');
    if (event.type === 'TilesDiscovered' && Array.isArray(fields['tiles']) &&
      (fields['tiles'] as unknown[]).some((tile) => typeof tile === 'number' && (readers.map.flagsAt(tile) & TileFlag.Web) !== 0)) this.markId('hint_web');
    // 13 § Rot: stage 1 is stale; a corpse is not food.
    if (event.type === 'ItemRotStage' && fields['stage'] === 1 && this.isFood(readers, Number(fields['id']))) this.markId('hint_rot');
    if (event.type === 'VeinFound' && typeof fields['material'] === 'string' &&
      this.registry.table<{ id: string; deepsilver?: boolean }>('minerals').byId(fields['material'])?.deepsilver === true) this.markId('hint_deep');
    if (event.type === 'BuildingCompleted' && fields['buildingType'] === 'cage_trap') this.markId('hint_cage');
    if (event.type === 'BuildingCompleted' && fields['buildingType'] === 'fortification') this.markId('hint_fortify');
    // 19 § Hearth alert retreat: a hostile shooter's first hit from range on a civilian says where the danger shows.
    if (event.type === 'AttackResolved' && fields['outcome'] === 'hit' && this.shotCivilian(readers, Number(fields['attackerId']), Number(fields['defenderId']))) this.markId('hint_line_of_fire');
    if (event.type === 'BuildingCompleted' && fields['buildingType'] === 'drying_rack') this.markId('hint_rack');
    if (event.type === 'BuildingCompleted' && fields['buildingType'] === 'floor' && this.skylight(readers, Number(fields['id']))) this.markId('hint_skylight');
    // 08 § Cages: the first caged spider placed in a cage building (a spider ranch).
    if (event.type === 'BuildingCompleted' && this.spiderCaged(readers, Number(fields['id']))) this.markId('hint_spider_ranch');
    // The hospital is for the fortress's own dwarves: a wounded beast or invader does not call for one.
    if (event.type === 'WoundInflicted' && (fields['severity'] === 'serious' || fields['severity'] === 'grievous') && this.fortressDwarf(readers, Number(fields['id']))) this.markId('hint_hospital');
    if (event.type === 'CommandRejected') {
      const command = fields['command'] as { type?: string; zoneType?: string } | undefined;
      if (command?.type === 'CreateZone' && command.zoneType === 'farm_plot') this.markId('hint_farm');
    }
    // 12 names the container class of a wait for an empty container; the hint is about barrels.
    if (event.type === 'WorkshopBlocked' && fields['reason'] === 'no_empty_container' && fields['container'] === 'barrel') this.markId('hint_barrel');
    if (event.type === 'WorkshopBlocked' && readers.has('14')) {
      const id = Number(fields['workshopId']);
      // 12 reports a fuel shortage as `missing_input` (only an input names itself, "waiting for
      // <input>"), so the reader's runnable check of the orders tells fuel apart (Q12).
      const fuel = fields['reason'] === 'no_fuel' || (fields['reason'] === 'missing_input' && fuelShort(readers, id));
      const type = readers.of<BuildingsReader>('14').get(id)?.typeId;
      if (fuel && (type === 'smelter' || type === 'forge')) this.markId('hint_fuel');
    }
  }

  /**
   * Whether the Hearth alert has somewhere to send civilians (19 § Hearth alert retreat): a hearth
   * hall, a built door (a room behind it) or a bedroom.
   */
  private hasShelter(readers: ReaderSet): boolean {
    if (!readers.has('14')) return false;
    const buildings = readers.of<BuildingsReader>('14');
    return buildings.hearthHallTiles().length > 0 || buildings.zonesOfType('bedroom').length > 0 ||
      buildings.byTag('door').some((id) => buildings.get(id)?.state === 'built');
  }

  /** A finished glass floor with a skylit room under it, not a wall: a skylight built over open space (`hint_skylight`). */
  private skylight(readers: ReaderSet, id: number): boolean {
    if (!readers.has('14')) return false;
    const origin = readers.of<BuildingsReader>('14').get(id)?.origin;
    const map = readers.map;
    if (origin === undefined || !map.isGlass(origin)) return false;
    const below = origin - map.w * map.h;
    return below >= 0 && (map.flagsAt(below) & TileFlag.Skylit) !== 0 && map.kindAt(below) !== TileKind.Wall;
  }

  /** 02 § Site summary: few trees grow on the fortress's site (`hint_dry_land`). */
  private fewTrees(readers: ReaderSet): boolean {
    const spec = siteSpec(readers);
    return spec !== null && siteFewTrees(spec, this.registry);
  }

  /** Whether some farm plot in the dark lies where a clear winter night is under what every cave crop bears (05 § Temperature model). */
  private shallowFarm(readers: ReaderSet): boolean {
    if (!readers.has('05') || !readers.has('07') || !readers.has('14')) return false;
    const plants = readers.of<PlantsReader>('07');
    const rows = this.registry.table<{ id: string; kind?: string; minC?: number }>('plants').rows;
    const bears = rows.reduce((least, row) => (row?.kind === 'cave_crop' && row.minC !== undefined ? Math.min(least, row.minC) : least), Infinity);
    return plants.plots().some((id) => plants.plotKind(id) === 'cave' &&
      (readers.of<BuildingsReader>('14').zone(id)?.tiles ?? []).some((tile) => readers.of<MaterialsReader>('05').seasonTempRangeAt(tile, 3)[0] < bears));
  }

  /** Units of a pallet's materials in stock: cloth, wool, straw or reeds (`hint_pallet`). */
  private palletMaterials(readers: ReaderSet): boolean {
    if (!readers.has('13') || !readers.has('14')) return false;
    const b14 = readers.of<BuildingsReader>('14');
    const types = b14.types().filter((row) => row.labor === 'hauling' && row.tags.includes('sleep'))
      .flatMap((row) => row.inputs.flatMap((input) => b14.inputTypes(input.match)));
    const items = readers.of<ItemsReader>('13');
    // 12 § Cloth kept for dressings: the last cloth is kept for wounds, and no pallet takes it (T-1643).
    const table = this.registry.table<{ id: string; category?: string }>('items');
    const cloth = (type: string | number): boolean => (typeof type === 'number' ? table.byIndex(type) : table.byId(type))?.category === 'textile/cloth';
    const spare = items.countAvailable({ category: 'textile/cloth' }) + items.countAvailable({ category: 'medical/bandage' }) - keptDressings(b14);
    return types.some((type) => items.available(type) > 0 && (!cloth(type) || spare > 0));
  }

  /** A work order stands for a draught recipe (a spoilable one) with a plant among its inputs. */
  private draughtWantsPlants(readers: ReaderSet): boolean {
    if (!readers.has('12')) return false;
    const workshops = readers.of<WorkshopsReader>('12');
    return workshops.allOrders().some(({ order }) => {
      const recipe = workshops.recipe(order.recipe);
      return recipe?.spoilable === true && recipe.inputs.some((input) => input.match === 'plant_food');
    });
  }

  /** Whether a creature is a dwarf of the fortress. */
  /** A built cage building holding a living giant cave spider (`hint_spider_ranch`). */
  private spiderCaged(readers: ReaderSet, id: number): boolean {
    if (!readers.has('14')) return false;
    const b14 = readers.of<BuildingsReader>('14');
    if (b14.get(id)?.state !== 'built') return false;
    const occupant = b14.cageOccupant(id);
    const species = occupant === 0 ? undefined : readers.entities.get(occupant, C.Creature)?.species;
    return species !== undefined && this.registry.table<{ id: string }>('creatures').byIndex(species)?.id === 'giant_cave_spider';
  }

  /** An item of the `food` category (13's category path), read while it is still there. */
  private isFood(readers: ReaderSet, id: number): boolean {
    const item = readers.entities.get(id, C.Item);
    if (item === undefined) return false;
    const category = this.registry.table<{ id: string; category?: string }>('items').byIndex(item.type)?.category ?? '';
    return category === 'food' || category.startsWith('food/');
  }

  /** A hostile that attacks from range hit a dwarf of the fortress indoors that is not on duty, from beyond arm's reach. */
  private shotCivilian(readers: ReaderSet, attacker: number, defender: number): boolean {
    if (!this.fortressDwarf(readers, defender)) return false;
    const faction = readers.entities.get(attacker, C.Creature)?.faction ?? '';
    if (!(faction.startsWith('hostile') || faction === 'deep') || !attacksFromRange(readers.entities, this.registry, attacker)) return false;
    if (readers.has('16') && readers.of<CombatReader>('16').onDuty(defender)) return false;
    const a = readers.entities.get(attacker, C.Position);
    const d = readers.entities.get(defender, C.Position);
    // The hint is about the halls: a dwarf shot under the open sky is no shot into them.
    return a !== undefined && d !== undefined && !readers.map.isOutdoor(readers.map.index(d.x, d.y, d.z)) && (a.z !== d.z || Math.max(Math.abs(a.x - d.x), Math.abs(a.y - d.y)) > 1);
  }

  private fortressDwarf(readers: ReaderSet, id: number): boolean {
    const creature = readers.entities.get(id, C.Creature);
    return creature !== undefined && creature.faction === 'fortress' && creature.species === this.registry.table('creatures').index('dwarf');
  }

  /** A wild animal's hit on a dwarf of the fortress. */
  private animalWoundedDwarf(readers: ReaderSet, attacker: number, defender: number): boolean {
    const a = readers.entities.get(attacker, C.Creature);
    return a !== undefined && a.faction === 'wild' && this.fortressDwarf(readers, defender);
  }

  /**
   * `hint_butcher_unknown`: the fortress studies and does not know the butcher's shop, and a corpse of
   * a butcherable species, fresh enough to butcher (09 § Butchering), lies on the map.
   */
  private butcherUnknown(readers: ReaderSet): boolean {
    if (this.ui.hintsShown.includes('hint_butcher_unknown') || !readers.has('12') || !readers.has('13')) return false;
    const workshops = readers.of<WorkshopsReader>('12');
    if (!workshops.studying() || workshops.knowsWorkshop('butcher')) return false;
    const items = readers.of<ItemsReader>('13');
    const species = this.registry.table<{ id: string; flags?: Readonly<Record<string, unknown>> }>('creatures');
    return readers.entities.with(C.Corpse, C.Item).some((id) => {
      const corpse = readers.entities.get(id, C.Corpse);
      return corpse !== undefined && species.byIndex(corpse.species)?.flags?.['butcherable'] === true && items.rotStage(id) <= BUTCHER_ROT_LIMIT;
    });
  }

  /** `hint_pyre`: enough dead foes in the open that a pyre is worth its wood, and none stands or is asked for. */
  private deadInTheOpen(readers: ReaderSet): boolean {
    if (this.ui.hintsShown.includes('hint_pyre') || !readers.has('13') || !readers.has('14')) return false;
    if (readers.of<BuildingsReader>('14').byType('pyre').length > 0) return false;
    return readers.of<ItemsReader>('13').bodiesInTheOpen() >= PYRE_HINT_BODIES;
  }

  /** `hint_anvil` (T-1662): in the last week of winter and the first days of spring, before the one caravan that brings an anvil. */
  private anvilWanted(readers: ReaderSet): boolean {
    if (this.ui.hintsShown.includes('hint_anvil')) return false;
    const { season, dayOfSeason: day, year } = readers.calendar;
    if (!(season === 3 && day >= ANVIL_HINT_DAY) && !(season === 0 && year >= 2 && day < CARAVAN_DAY_MIN)) return false;
    return onlyTraded({ readers, registry: this.registry, strings: this.log.strings }, 'forge')?.asked === false;
  }

  /** `hint_master`: a hall of `MASTER_HINT_DWARVES` in which, from the autumn of Year 2 on, nobody has reached `MASTER_HINT_LEVEL` in a making skill. */
  private noHandAtACraft(readers: ReaderSet): boolean {
    const { year, season } = readers.calendar;
    if (this.ui.hintsShown.includes('hint_master') || year < 2 || (year === 2 && season < 2) || !readers.has('10')) return false;
    const dwarves = readers.of<DwarvesReader>('10');
    return dwarves.population() >= MASTER_HINT_DWARVES &&
      !dwarves.adults().some((id) => MAKING_SKILLS.some((skill) => dwarves.skill(id, skill) >= MASTER_HINT_LEVEL));
  }

  private evaluate(readers: ReaderSet): void {
    this.learned(readers);
    const f = this.facts(readers);
    const now: { id: string; text?: string }[] = [];
    const afterQuiet: { id: string; text?: string }[] = [];
    this.running(f.tick);
    for (const row of this.registered) {
      if (!hintPredicate(row.id, f) || this.ui.hintsShown.includes(row.id)) continue;
      const text = row.id === 'hint_winter' ? this.log.strings.get('hint.hint_winter', { days: 3 * DAYS_PER_SEASON - f.day + 1 })
        : row.id === 'hint_dry_land' ? this.log.strings.get('hint.hint_dry_land', { shore: (siteSpec(readers)?.seaEdges?.length ?? 0) > 0 ? this.log.strings.get('ui.hint.dry_land_shore') : '' })
          : this.studyWhere(row, readers);
      // Held back, one whose trigger is read each hour is not kept: it is read again when its turn comes.
      if (!URGENT.has(row.id) && this.ui.hintHold !== null) now.push({ id: row.id, ...(text === undefined ? {} : { text }) });
      else if (!IN_A_FIGHT.has(row.id) && this.ui.hintQuiet !== null) afterQuiet.push({ id: row.id, ...(text === undefined ? {} : { text }) });
      else this.show(row.id, readers.calendar.tick, true, text);
    }
    this.nextAfterQuiet(f.tick, afterQuiet);
    this.nextHeld(readers, now);
  }

  /**
   * A hint's text with a sentence for each workshop it names ({@link HINT_WORKSHOPS}) that the fortress
   * has not worked out: "The hall researches the clothier's shop at the carpenter's workshop before it
   * can build one." Undefined (the row's own text) when there is none.
   */
  private studyWhere(row: HintRow, readers: ReaderSet): string | undefined {
    const strings = this.log.strings;
    const buildings = this.registry.table<{ id: string; name: string }>('buildings');
    const notes = (HINT_WORKSHOPS[row.id] ?? []).flatMap((type) => {
      const host = studyHostOf(this.registry, readers, type, strings);
      if (host === null) return [];
      const workshop = strings.get('ui.study.the', { name: (buildings.byId(type)?.name ?? type).toLowerCase() });
      return [strings.get('ui.hint.study_where', { workshop, host })];
    });
    return notes.length === 0 ? undefined : [row.text, ...notes].join(' ');
  }

  /** True when a living fortress dwarf has the labor's bit set in its `Labors.enabled` bitset. */
  private laborEnabledByDwarf(readers: ReaderSet, labor: number): boolean {
    const dwarf = this.registry.table('creatures').index('dwarf');
    return readers.entities.with(C.Creature, C.Labors).some(id => {
      const creature = readers.entities.get(id, C.Creature);
      return readers.entities.alive(id) && creature?.faction === 'fortress' && creature.species === dwarf &&
        (((readers.entities.get(id, C.Labors)?.enabled[labor >> 3] ?? 0) as number) & (1 << (labor & 7))) !== 0;
    });
  }

  private noMiners(readers: ReaderSet): boolean {
    // With no dwarf left on his feet the hall is silent: nobody is there to turn the labor on for.
    if (!readers.entities.with(C.Creature).some((id) => readers.entities.alive(id) && this.fortressDwarf(readers, id)) || !othersWell(readers, 0)) return false;
    const enabled = this.laborEnabledByDwarf(readers, this.registry.table('labors').index('mining'));
    if (enabled) return false;
    const map = readers.map;
    for (let i = 0; i < map.w * map.h * map.d; i++) if (map.designationAt(i) === Designation.Dig) return true;
    return false;
  }
  /** The digs out of reach only until the digs before them are done: the inside of a room dug from its door. */
  private waitsForDigs(readers: ReaderSet, jobs: readonly Job[]): ReadonlySet<number> {
    const digs = jobs.flatMap((j) => {
      const tile = j.producer === 'terrain' ? j.target.ref : -1;
      const kind = tile < 0 ? undefined : DESIGNATION_IDS[readers.map.designationAt(tile)];
      return kind === undefined ? [] : [{ id: j.id, tile, kind }];
    });
    if (digs.length === 0 || !readers.has('10')) return new Set();
    const planned: Command[] = [];
    for (const d of digs) planned.push({ type: 'Designate', kind: d.kind, tiles: [d.tile] });
    const reach = fortressReach(readers, readers.of<DwarvesReader>('10').list(), planned);
    const never = new Set(reach?.unreachable ?? digs.map((d) => d.tile));
    return new Set(digs.filter((d) => !never.has(d.tile)).map((d) => d.id));
  }

  /**
   * Since when each job has had no way to it, by job id: the clock of `hint_no_path`, which the Jobs
   * panel reads too (`panels.md` § Jobs). Null until the first hourly check, or a save that holds one.
   */
  noPathClock(): ReadonlyMap<number, number> | null {
    return this.clocked || this.ui.hintUnreachableSince.length > 0 ? new Map(this.ui.hintUnreachableSince) : null;
  }

  /** The hourly check has run in this session. */
  private clocked = false;

  private noPath(readers: ReaderSet): boolean {
    this.clocked = true;
    const since = new Map(this.ui.hintUnreachableSince);
    const jobs = readers.has('11') ? readers.of<JobsReader>('11').list().filter(j => j.state === 'blocked' && j.blockedReason === 'unreachable' && readers.of<JobsReader>('11').typeOf(j.id) !== 'hunt') : [];
    const waits = this.waitsForDigs(readers, jobs);
    this.ui.hintUnreachableSince = jobs.filter(j => !waits.has(j.id))
      .map((j): [number, number] => [j.id, since.get(j.id) ?? readers.calendar.tick]).sort((a, b) => a[0] - b[0]);
    // 24 § Hints: behind doors shut for an alert, work without a way is no news.
    if (readers.has('16') && readers.of<CombatReader>('16').alert() !== 'calm') return false;
    return this.ui.hintUnreachableSince.some(([, tick]) => readers.calendar.tick - tick >= TICKS_PER_DAY);
  }

  private facts(readers: ReaderSet): HintFacts {
    const cal = readers.calendar;
    const buildings = readers.has('14') ? readers.of<BuildingsReader>('14') : null;
    const items = readers.has('13') ? readers.of<ItemsReader>('13') : null;
    const zones = (type: string): number[] => buildings?.zonesOfType(type) ?? [];
    const byType = (type: string): number[] => buildings?.byType(type) ?? [];
    const stockpiles = zones('stockpile');
    const containersMissing = stockpiles.some((id) => {
      const pile = items?.stockpile(id);
      const tiles = buildings?.zone(id)?.tiles ?? [];
      const has = (cls: string): boolean => tiles.some((tile) => items?.at(tile).some((item) => items.containerRecord(item)?.classId === cls));
      const categories = pile?.filter.categories ?? [];
      return (categories.some((c) => c === 'drink' || c.startsWith('drink/')) && !has('barrel')) ||
        (categories.some((c) => c === 'seed' || c.startsWith('seed/')) && !has('bag'));
    });
    const bare = new Map(this.ui.hintBareSince);
    for (const id of zones('bedroom')) {
      if (buildings?.room(id)?.tier === 0) { if (!bare.has(id)) bare.set(id, cal.tick); }
      else bare.delete(id);
    }
    for (const id of Array.from(bare.keys())) if (!zones('bedroom').includes(id)) bare.delete(id);
    this.ui.hintBareSince = Array.from(bare).sort((a, b) => a[0] - b[0]);
    const bareRoomDays = Math.max(0, ...Array.from(bare.values(), (since) => (cal.tick - since) / TICKS_PER_DAY));
    const runeforges = byType('runeforge');
    const seed = this.registry.table('items').has('seed') ? this.registry.table('items').index('seed') : -1;
    const glowcap = this.registry.table('materials').has('glowcap') ? this.registry.table('materials').index('glowcap') : -1;
    const hunting = this.registry.table('labors').has('hunting') ? this.registry.table('labors').index('hunting') : 0;
    const hunterLabor = hunting > 0 && this.laborEnabledByDwarf(readers, hunting);
    const glowcapSeeds = items !== null && seed >= 0 && glowcap >= 0 && items.countMatching({ type: seed, materialId: glowcap }) > 0;
    return {
      noMiners: this.noMiners(readers), noPath: this.noPath(readers),
      squadExists: readers.has('16') && readers.of<CombatReader>('16').squads().length > 0,
      predatorArrived: this.pending('hint_predator'),
      predatorNoShelter: this.pending('hint_predator_open'),
      foodShort: readers.has('10') && items !== null &&
        items.countMatching({ edible: true }) < foodFor(readers.of<{ population(): number }>('10').population(), HINT_FOOD_DAYS),
      tick: cal.tick, year: cal.year, season: cal.season, day: cal.dayOfSeason,
      stillMissing: byType('still').every((id) => buildings?.get(id)?.state === 'ruined'), drinkLow: (items?.count('drink') ?? 0) < 40,
      stockpileMissing: stockpiles.length === 0, groundItems: readers.entities.with(C.Item, C.Position).length,
      hearthMissing: (buildings?.hearth() ?? 0) === 0, hasDiningHall: zones('dining_hall').length > 0,
      bedrooms: zones('bedroom').length, containersMissing,
      fuelBlocked: this.pending('hint_fuel'), barrelBlocked: this.pending('hint_barrel'),
      hunterReady: hunterLabor && (items?.count('bow') ?? 0) + (items?.count('crossbow') ?? 0) === 0,
      farmRejected: this.pending('hint_farm'), harvested: this.pending('hint_seeds'), bareRoomDays,
      threatWarned: this.pending('hint_alert'),
      seriousWound: this.pending('hint_hospital') && zones('hospital').length === 0,
      immigrationSkipped: this.pending('hint_immigration'), raidEnded: this.pending('hint_gate'),
      cageTrapBuilt: this.pending('hint_cage'), ramWarned: this.pending('hint_troll'), siegeWarned: this.pending('hint_siege'), lockPicked: this.pending('hint_picklock'), thiefGone: this.pending('hint_thief'), tunnelBroke: this.pending('hint_sapper'), rockgnawHeard: this.pending('hint_rockgnaw'),
      deepsilverFound: this.pending('hint_deep'), magmaSeen: this.pending('hint_magma'),
      cavernThreeBreached: this.pending('hint_deep_cavern'),
      glowcapSeeds,
      runecraftWithoutSeeds: !glowcapSeeds && (zones('sanctum').length > 0 || (buildings?.byTag('rune_circle').length ?? 0) > 0),
      glowcapPatch: this.pending('hint_glowcap_patch'), webSeen: this.pending('hint_web'),
      fewTrees: cal.year === 1 && !this.ui.hintsShown.includes('hint_dry_land') && this.fewTrees(readers),
      shallowFarm: !this.ui.hintsShown.includes('hint_shallow_farm') && this.shallowFarm(readers),
      runeforgePlaced: runeforges.length > 0,
      fortificationPlaced: byType('fortification').length > 0 || this.pending('hint_fortify'),
      shotIntoHall: this.pending('hint_line_of_fire'),
      runeforgeBuilt: runeforges.some((id) => buildings?.get(id)?.state === 'built'),
      channelInStock: (items?.count('wand') ?? 0) + (items?.count('staff') ?? 0) > 0,
      sanctumExists: zones('sanctum').length > 0,
      runecasterExists: readers.entities.with(C.Rune).some((id) => readers.entities.get(id, C.Creature)?.faction === 'fortress'),
      draughtInStock: items !== null && items.countMatching({ tag: 'draught' }) > 0,
      herbsEaten: this.pending('hint_herbs_eaten'),
      cellarFailing: stockpiles.some((id) => {
        const pile = items?.stockpile(id);
        return pile?.cellar === true && pile.cellarOk !== true;
      }),
      palletMaterials: this.pending('hint_pallet'),
      bedsWaitForCloth: this.pending('hint_straw'),
      rackBuilt: this.pending('hint_rack'),
      deadInTheOpen: this.deadInTheOpen(readers),
      powderNearFire: !this.ui.hintsShown.includes('hint_powder_fire') && anyPowderPileNearFire(readers),
      spiderRanch: this.pending('hint_spider_ranch'),
      anvilWanted: this.anvilWanted(readers), noHandAtACraft: this.noHandAtACraft(readers), tutorial: this.tutorial(),
      hiveShort: readers.has('08') && readers.of<AnimalsReader>('08').hives()
        .some((id) => readers.of<AnimalsReader>('08').hiveFlowers(id) < HIVE_FLOWERS_MIN),
      skylightBuilt: this.pending('hint_skylight'),
      foodStale: this.pending('hint_rot'),
      cavernBreached: this.pending('hint_breach'),
      panelLetterShadowed: this.pending('hint_panel_letters'),
      pausedOrder: this.pending('hint_paused'),
      waterLetIn: this.pending('hint_water'),
      butcherUnknown: this.butcherUnknown(readers),
      populationCapped: readers.has('10') && readers.has('21') &&
        readers.of<{ population(): number }>('10').population() >= readers.of<{ cap(): number }>('21').cap(),
    };
  }
}
