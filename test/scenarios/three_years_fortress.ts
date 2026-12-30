/**
 * Shared fortress setup and management logic for the three-years scenarios and performance tests.
 *
 * Used by:
 * - test/scenarios/three_years.scenario.ts
 * - test/perf/three_years_seeds.test.ts
 * - test/perf/mood_breakdown.test.ts
 *
 * Ensures all three test harnesses run the exact same fortress layout, designations, work orders,
 * and labor priorities, guaranteeing deterministic parity and consistent measurements.
 */

import { HeadlessGame, regionSpec, FLAT_TEST_SURFACE_Z, type HeadlessEmbark } from '@app/headless';
import { contentRegistry } from '@content/loader';
import { Map3D } from '@core/map3d';
import { generateLocal } from '@systems/terrain/generate';
import { DAYS_PER_YEAR, LOCAL_MAP_Z, NEED_MAX, TICKS_PER_DAY, WORLD_SIZE_STANDARD } from '@core/constants';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import { C, ItemFlag } from '@core/components';
import type { Registry } from '@core/registry';
import type { TileIndex } from '@core/types';
import { EmbarkSession } from '@systems/embark';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { CombatReader, SquadWithId } from '@systems/combat/reader';
import { getSkill, weaponOf as wieldedWeapon } from '@systems/combat/melee';
import { findAmmoForShooter } from '@systems/combat/ranged';
import type { ItemsReader } from '@systems/items';
import type { HallWay } from '@systems/threats/open-hall';
import type { ThreatsReader } from '@systems/threats';
import type { TerrainReader } from '@systems/terrain/reader';
import type { AnimalsReader } from '@systems/animals';
import type { DwarvesReader } from '@systems/dwarves';
import { CRITICAL, WANT } from '@systems/dwarves/needs';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from './test-world';
import { edgeSite } from '@systems/embark/edge-site';
import { command, EVERYTHING_WITH_REFUSE, isKeptOff } from './script-commands';
import { ambushFromDay, armingSquad, assignBroker, BUILD, cavePlotTiles, dedicate, specialistCandidates, checkEconomy, stepTrading, KIT_FIRST, METAL_BUILD, owned, placeEconomyBuilding, ROUTINE, SQUAD_KIT, SQUAD_SIZE, HUNT_KIT, type EconomyState } from './three_years_economy';
import { attachThreeYearsMeasurements, note, observeImmigration, stepThreeYears, type ThreeYearsMeasurements } from './three_years_measurements';
import { keepWaterInside, watchCistern } from './three_years_cistern';
import type { CisternWork } from './cistern-well';
import { askGalleryHatch, galleryColumn, galleryFloor, galleryPost, galleryShut, galleryReserved, keepGallery, keepGalleryHatch, type Gallery } from './three_years_army';
import { closeOpenWay, closeTunnelWay, letOutOfTunnels, POCKET } from './three_years_open_way';
import { GATE_JOURNAL, journalGate } from './three_years_gate_journal';
import { SAPPER_DEPTH, SAPPER_START_RADIUS } from '@systems/threats/constants';
import { keepMasonStone, stoneInReach } from './three_years_mason';
import { SortiesSystem, type SortiesReader } from '@systems/sorties';
import { generate, type WorldMap } from '@systems/worldgen';
import { STUDIES_AT_EMBARK } from '@systems/workshops/constants';

export const Z = FLAT_TEST_SURFACE_Z;
// Six levels below the surface puts rooms below Serene Vale's deeper soil.
export const HALL_Z = 26;
/** T-448: the halls lie this many levels below the surface level of the gate's column. */
export const SURFACE_TO_HALL = Z - HALL_Z;
/** T-451: tiles around the gate's stair a moved zone keeps off: its walls, doors and the tiles outside them. */
const GATE_CLEARANCE = 2;
/** T-448: how far the script looks for another site for a zone whose designed one has no tile at the fortress's level. */
const SITE_SEARCH = 12;

/**
 * F-17g: the labors given one step: the food chain. Hauling keeps the default: everybody but the
 * miners hauls, so its jobs (which default to 6) are done between crafts and never ahead of one.
 */
const STEP_LABORS: readonly string[] = ['farming', 'brewing', 'cooking'];

/** Labors every dwarf but the two miners keeps on beside its craft. */
const EVERYBODY: readonly string[] = ['hauling', 'medicine'];

/** Ticks between two looks at the map for danger: a player who watches the screen. */
const WATCH_EVERY = 20;
/** A dangerous wild animal this near the gate or a dwarf is answered (tiles, Chebyshev). */
const WILD_NEAR = 14;
/** The alert stands down after this long with no danger near. */
const ALL_CLEAR_TICKS = 300;
/** T-387: a threat warning's lead (a day, 18 § Schedule) and the first raider's arrival after it. */
const WARNED_TICKS = TICKS_PER_DAY + 100;
/**
 * T-1175: how long a raid's party may stand on the map before the squads posted on the gatehouse stair are brought
 * below the second line. The alert locks the gate above them and the line below, so they stand shut in with no
 * drink or food: on `three-years-p2-1` at shift 50 (T-1155) a soldier stood twenty hours at a critical thirst there
 * through a four-day alert, while the Gloam worked at the gate. A siege is waited for below from the start (T-518).
 */
const RAID_POST_TICKS = TICKS_PER_DAY;
/** T-387: the longest a hearth alert stands for wild animals that nobody hunts. */
const WILD_ALERT_TICKS = TICKS_PER_DAY / 2;
/**
 * T-567: the longest a hearth alert stands while the mustered squad hunts wild animals. On seed p2-4
 * at shift 0 a hunt in metal after two wolves held the alert from day 241 to day 258: the fortress
 * sheltered behind its doors with its food work outside them, and 35 dwarves starved on one day.
 * The player calls the squad back after a day and the fortress goes back to work.
 */
export const WILD_HUNT_TICKS = TICKS_PER_DAY;
/** T-387: after such an alert is lifted, wild animals alone raise no alert for this long. */
const WILD_QUIET_TICKS = TICKS_PER_DAY;
/**
 * T-539: a wild-only alert raised again this soon after the last one was lowered is the same
 * episode (the pack is still about), and WILD_ALERT_TICKS counts from the episode's first alert.
 */
const WILD_EPISODE_GAP_TICKS = TICKS_PER_DAY / 2;
/** T-539: the squad sets out after wild animals once this many of its armed members stand this near its post. */
const MUSTER_RADIUS = 3;
/**
 * T-601: the bars a squad clears to fight a sprung ambush larger than its armed soldiers, set from
 * the ambush arena's rows with two medics (reports/audits/2026-11-18-t600-ambush-arena.md). The full
 * squad, AMBUSH_SOLDIERS soldiers in steel at AMBUSH_SKILL (Proficient) and AMBUSH_MARKS marksdwarves,
 * won 144 of 144 against 6 to 10 and lost 0.21 to 0.50 a fight; the soldiers alone won 24 of 24
 * against 6 and lost 0.46, but 0.96 against 8, more than the 0.9 an ambush kills when the fortress
 * hides. Both need cloth for the medics: without a medic the full squad loses 0.75 to 1.46 a fight.
 */
export const AMBUSH_SKILL = 10;
export const AMBUSH_SOLDIERS = 5;
export const AMBUSH_MARKS = 2;
/** T-601: units of cloth in stock that the bars ask for: bandages for the one or two a fight wounds. */
export const AMBUSH_CLOTH = 2;
/** T-601: the largest ambush the full squad fights, and the soldiers alone. */
export const AMBUSH_FULL_SIZE = 10;
export const AMBUSH_SOLDIERS_SIZE = 6;
/** The founders who stand in the squad: the woodcutter, the mason, the seventh, and the two miners. */
const MILITIA: readonly number[] = [2, 3, 6, 0, 1];
/** Barrels made before anything else at the carpenter's. */
const FIRST_BARRELS = 6;

/** D-225: ordinary wealth-2 generation, compact dimensions for the long-running tests. */
/**
 * T-448: the relief of the three-year regions, the median of temperate forest over twelve standard
 * worlds (reports/audits/2026-10-30-instrument-relief.md, reports/audits/2026-10-31-three-year-script-on-relief.md).
 */
export const THREE_YEARS_RELIEF = 1;

/**
 * T-1227: the three-year fortress stands for a new game, so it studies (`12` § Studies) when
 * `STUDIES_AT_EMBARK` is on; `DEEPHOLM_STUDIES=1` or `0` forces it either way, for a measurement
 * made before the switch. Its script orders the studies it needs (`script-studies.ts`).
 */
export function threeYearsStudies(): boolean {
  const forced = process.env['DEEPHOLM_STUDIES'];
  return forced === '1' ? true : forced === '0' ? false : STUDIES_AT_EMBARK;
}

/**
 * The world about the fortress, for its own raids (`THREE_YEARS_RAIDS`, test/perf/raid_habit.ts): a standard world and a region of it
 * with the fixture's biome and peril. The fortress's own map stays the fixture's, so that its timeline is that of the sweeps until a
 * party is sent. Null in every other run: 27 then has no places. `THREE_YEARS_SHIFT` picks another region.
 */
export function threeYearsLand(seed: string, peril: number, biome: string, registry: Registry): { readonly map: WorldMap; readonly region: number } | null {
  if ((process.env['THREE_YEARS_RAIDS'] ?? '') === '') return null;
  const map = generate(`raids-${seed}`, WORLD_SIZE_STANDARD, registry);
  const homes = Object.values(map.civHomes);
  const land = map.regions.filter((r) => r.biome !== 'ocean' && r.biome !== 'glacier' && !homes.includes(r.id));
  const fits = [land.filter((r) => r.peril === peril && r.biome === biome), land.filter((r) => r.peril === peril), land].find((some) => some.length > 0) as typeof land;
  const pick = Number(process.env['THREE_YEARS_SHIFT'] ?? 0) / 25;
  return { map, region: (fits[(Math.floor(fits.length / 2) + 7 * Math.floor(pick)) % fits.length] as (typeof land)[number]).id };
}

export function threeYearsWorld(seed: string, peril = 0, surfaceWildlife?: 'none', relief: 0 | 1 | 2 | 3 = THREE_YEARS_RELIEF, studies = threeYearsStudies(),
  biome = 'temperate_forest'): TestWorld {
  const registry = contentRegistry();
  // `biome`: the fixture's temperate forest, or another for a probe (T-1314's stone site on grassland).
  const spec = regionSpec(seed, { peril, wealth: 2, biome, geology: 'mixed', traits: peril === 0 ? ['serene_vale'] : [], relief,
    river: { class: 'brook', inflow: ['w'], outflow: 's' } }, registry);
  const map = new Map3D(48, 48, LOCAL_MAP_Z);
  const local = generateLocal(spec, map, registry);
  let instrument: ThreeYearsMeasurements | null = null;
  const land = threeYearsLand(seed, peril, biome, registry);
  const systems = HeadlessGame.standardSystems(spec, local.layerStack, local).map((s) =>
    s.id === '21' ? observeImmigration(s, () => instrument) : land !== null && s.id === '27' ? new SortiesSystem({ spec: { regionId: land.region }, world: land.map }) : s);
  const w = new TestWorld({ seed, registry, map, spec,
    systems,
    ...(land === null ? {} : { worldMap: land.map }),
    ...(surfaceWildlife === undefined ? {} : { surfaceWildlife }),
    ...(studies ? { studies: true } : {}),
    embark: threeYearsEmbark(registry, seed, peril) });
  instrument = attachThreeYearsMeasurements(w, seed);
  return w;
}

/**
 * The three-year fortress knowing every workshop and recipe whatever `STUDIES_AT_EMBARK` says (12 §
 * Studies): for a test that replays one piece of the script on the fortress as it played before the
 * Four Benches, and places its workshops itself.
 */
export function threeYearsWorldKnowingAll(seed: string, peril = 0, surfaceWildlife?: 'none', relief: 0 | 1 | 2 | 3 = THREE_YEARS_RELIEF): TestWorld {
  return threeYearsWorld(seed, peril, surfaceWildlife, relief, false);
}

/**
 * Real embark path for the three-year fortress, through EmbarkSession and the Balanced preset.
 * F-17i: the seventh founder's ten skill points buy the metal crafts the fortress actually uses
 * instead of medicine, crossbow and hunting; no attribute or seed is rerolled. Three iron spears
 * replace supplies the fortress never uses, for the wild animals of the map.
 * At perils 2 and 4 the peril budget bonus covers e_anvil (270 marks); peril 0 buys its anvil
 * from the first Mountainhome caravan, so the peaceful baseline remains comparable.
 */
export function threeYearsEmbark(registry: Registry, seed: string, peril: number): HeadlessEmbark {
  const session = new EmbarkSession(registry, seed, peril);
  const rPreset = session.apply({ type: 'ApplyPreset', preset: 'balanced' });
  if (!rPreset.ok) throw new Error(`threeYearsEmbark ApplyPreset failed: ${rPreset.reason}`);
  // Keep the mason's five masonry points and put his five secondary points into stone crafts.
  // The second miner similarly keeps mining and learns the gem work the deeper mine supplies.
  for (const [dwarf, primary, craft] of [[3, 'masonry', 'crafting'], [1, 'mining', 'gem_cutting']] as const) {
    for (const skill of Object.keys(session.party[dwarf]!.skills)) session.apply({ type: 'SetSkill', dwarf, skill, level: 0 });
    for (const skill of [primary, craft]) {
      const result = session.apply({ type: 'SetSkill', dwarf, skill, level: 5 });
      if (!result.ok) throw new Error(`threeYearsEmbark SetSkill ${skill}: ${result.reason}`);
    }
  }
  const smith = 6;
  for (const skill of Object.keys(session.party[smith]!.skills)) session.apply({ type: 'SetSkill', dwarf: smith, skill, level: 0 });
  for (const [skill, level] of [['armorsmithing', 3], ['weaponsmithing', 3], ['metalcrafting', 4]] as const) {
    const rSkill = session.apply({ type: 'SetSkill', dwarf: smith, skill, level });
    if (!rSkill.ok) throw new Error(`threeYearsEmbark SetSkill ${skill} failed: ${rSkill.reason}`);
  }
  // Boar country: three clubs lose to one boar and three iron spears do not, so the squad's
  // weapons come in the wagon. They are paid for with what this fortress never uses: the crossbow,
  // its bolts and quiver (the seventh founder is a smith, and a stray bolt hits a friend), the
  // strawberry and flax seed, the mechanism, the leather, and the table and chairs the mason makes
  // on site. Balanced brings one spear. Where the anvil comes too there is money for two, not three.
  const unused = ['e_crossbow', 'e_bolts_copper', 'e_quiver', 'e_seed_strawberry', 'e_seed_flax', 'e_leather', 'e_table', 'e_chair'];
  // The mechanism stays where traps are built (perils 2 and 4, which buy one spear fewer).
  for (const entry of peril >= 2 ? unused : [...unused, 'e_mechanism']) {
    const rDrop = session.apply({ type: 'SetSupply', entry, count: 0 });
    if (!rDrop.ok) throw new Error(`threeYearsEmbark SetSupply ${entry} failed: ${rDrop.reason}`);
  }
  const rSpears = session.apply({ type: 'SetSupply', entry: 'e_spear_iron', count: peril >= 2 ? SQUAD_SIZE - 1 : SQUAD_SIZE });
  if (!rSpears.ok) throw new Error(`threeYearsEmbark SetSupply e_spear_iron failed: ${rSpears.reason}`);
  if (peril >= 2) {
    // The anvil (270 marks) and, since Balanced brings no bars, five iron bars (90) for the forge's
    // first kit on day 1, as a player who buys an anvil buys something to forge.
    const forging = 270 + 90;
    if (session.budget() < session.total() + forging) {
      // At peril 2 the budget is 1700 (+200 peril bonus over the 1500 base), and the trimmed loadout
      // with its two spears is 1360, 20 marks short. A player drops two of the three starter beds
      // (24 marks; the table and chairs are already gone), which the carpenter makes on site.
      session.apply({ type: 'SetSupply', entry: 'e_table', count: 0 });
      session.apply({ type: 'SetSupply', entry: 'e_chair', count: 0 });
      session.apply({ type: 'SetSupply', entry: 'e_bed', count: 1 });
    }
    const rSupply = session.apply({ type: 'SetSupply', entry: 'e_anvil', count: 1 });
    if (!rSupply.ok) throw new Error(`threeYearsEmbark SetSupply e_anvil failed: ${rSupply.reason}`);
    const rBars = session.apply({ type: 'SetSupply', entry: 'e_bars_iron', count: 1 });
    if (!rBars.ok) throw new Error(`threeYearsEmbark SetSupply e_bars_iron failed: ${rBars.reason}`);
  }
  const rConfirm = session.apply({ type: 'ConfirmEmbark' });
  if (!rConfirm.ok) throw new Error(`threeYearsEmbark ConfirmEmbark failed: ${rConfirm.reason}`);
  return { session };
}

/** The bedroom plan that becomes the hospital. */
const HOSPITAL_ROOM = 1;

export interface BedroomPlan {
  readonly id: number;
  readonly isThane?: boolean;
  readonly x1: number;
  readonly x2: number;
  readonly y1: number;
  readonly y2: number;
  readonly doorX: number;
  readonly doorY: number;
  readonly bedX: number;
  readonly bedY: number;
  readonly tableX?: number;
  readonly tableY?: number;
  readonly chairX?: number;
  readonly chairY?: number;
  readonly statueX?: number;
  readonly statueY?: number;
  readonly chestX?: number;
  readonly chestY?: number;
  tiles: number[];
  designated: boolean;
  setup: boolean;
  setupDay?: number;
}

/** T-571: a dormitory: its rock, dug as one designation, and the beds placed in it so far. */
export interface Dormitory {
  readonly tiles: number[];
  readonly beds: number[];
}

/** T-571: a dormitory is four tiles by five, every tile a free bed (beds do not block a walk). */
export const DORMITORY_W = 4;
export const DORMITORY_H = 5;

/** T-582: a tomb is three tiles by four, dug off a corridor of the hall level once a dwarf has died. */
export const TOMB_W = 3;
export const TOMB_H = 4;

/** T-582: the fortress's dead: its tombs, the deaths read so far, and the dead a slab was ordered for. */
export interface Burial {
  day: number;
  eventsRead: number;
  readonly dead: number[];
  readonly tombs: { readonly tiles: number[]; zoneId: number }[];
  readonly memorials: number[];
}

export interface FortressState {
  readonly economy: EconomyState;
  readonly cx: number;
  readonly cy: number;
  /** T-448: the surface level of the fortress (the wagon's) and the level of its halls below the gate. */
  readonly z: number;
  readonly hallZ: number;
  /**
   * T-916: the surface stockpile by the gate (everything) and the drink stockpile by the still, as
   * set up (0 where none was made). The routines that change what they keep find them by these ids:
   * where the planned rectangle had no tile that qualifies, setup placed them elsewhere (`siteTiles`).
   */
  readonly surfaceStockpileId: number;
  readonly surfaceDrinkStockpileId: number;
  readonly placedIds: Record<string, number>;
  readonly orderedWorkshops: Set<string>;
  readonly bedroomPlans: BedroomPlan[];
  readonly hearthHallTiles: number[];
  readonly diningHallTiles: number[];
  readonly pantryTiles: number[];
  readonly caveTiles1: number[];
  readonly caveTiles2: number[];
  hearthHallSetup: boolean;
  diningHallSetup: boolean;
  /** T-488: the halls' hearth, tables and chairs, where the script placed them, to place again when one is gone. */
  hallFurniture?: { readonly type: string; readonly origin: number; readonly priority: number }[];
  caveFarmId1: number;
  caveFarmId2: number;
  hearthBuildingId: number;
  gateDoorId: number;
  gateDoorPlaced: boolean;
  /** T-426: the tick a gate wall was first seen missing after the walls stood, or 0. */
  gateWallLostTick: number;
  gateDoorId2: number;
  gateDoorPlaced2: boolean;
  /**
   * T-846: the tick a gate door was found broken by breakers, moved on to each later tick the alert
   * is raised while a gate door is down; 0 (or absent) once both doors stand. T-1211: any gate door
   * lost that the script did not take down itself.
   */
  gateDoorBrokenTick?: number;
  /** T-1211: the gate doors the script has seen standing built (a door lost after that was taken from it). */
  gateDoorsStood?: number[];
  /**
   * T-902: the tick the script last took a gate door down to hang it again (the iron swap, a worn
   * door); absent before the first. The witness reads it.
   */
  gateDoorSwapTick?: number;
  /**
   * T-518: the second line, the doors on the four ways out of the stair's foot on the hall level
   * (west, east, north, south; 0 until placed), and when the short way round them was last asked for.
   */
  innerDoorIds?: number[];
  innerRingAsked?: number;
  /**
   * T-824: the tunnels sappers dug through (the last tile dug, beside the fortress's), walled up after;
   * T-884: `sealed` once a wall was placed to shut it (none can be, for a tunnel all of stairs with
   * no floor beside its mouth). T-922: `insideEnd`, the index of the route past its inside (`tunnelInside`):
   * the wall's tile, or the route's length when it is walled beside its mouth. T-1876: `walledAt`, the tick its walls were placed.
   */
  tunnels?: { tile: number; into: number; route: number[]; walled: boolean; sealed?: boolean; insideEnd?: number; walledAt?: number }[];
  /** T-913: the open ground beside a tunnel's stair under the ground (`hollowSides`), being filled. */
  hollowSides?: number[];
  /** T-1876: somebody shut in behind a tunnel's wall is being let out (`letOutOfTunnels`): since when, the tile that comes down, and the pocket he is in. */
  lettingOut?: { since: number; down: number; pocket: number[] };
  /** T-913: the day and the ground beside a tunnel's stair last left unfilled, as the hollow's only way out (noted once). */
  hollowKept?: string;
  /** T-893: the routes of the tunnels heard and not (yet) through, whose stairs from the ground are filled in too. */
  heardTunnels?: number[][];
  /** T-835: the soil at the gate's foot is being lined against sappers, the soil tiles dug for its walls, and the day last looked at. */
  soilLining?: boolean;
  soilDug?: number[];
  soilLinedDay?: number;
  /**
   * T-904: every dug tile in front of the line the lining's search has found, sorted; the search goes
   * on through one of them that a blast has since opened to the sky (`keepSoilLined`).
   */
  soilInside?: number[];
  /** T-908: the soil tiles under the cave farm's tiles that the lining has taken to dig and wall (`farmUnderside`). */
  underFarm?: number[];
  /** T-908: the tiles under the farm to dig and wall, each with its distance along the way from the shaft (`keepFarmUnderside`). */
  underFarmPlan?: [number, number][];
  /** T-885: the tick the halls were first seen cut off from the gate under a calm alert; 0 (or absent) while they are joined. */
  wayCutTick?: number;
  /** T-518: the last threat warning was of a siege (a party that may bring door-breakers). */
  siegeWarned?: boolean;
  squadId: number;
  /** The dangers the squad's current orders answer, and when a danger was last near. */
  answered: string;
  lastDangerTick: number;
  /** The alert was lifted because it had locked every dwarf outside the gate (T-363). */
  shutOut: boolean;
  /**
   * Where the anvil came in the wagon: the founders' bedrooms, the hospital and the corridor to
   * them, dug at the kit's priority before the squad's ore is opened (empty elsewhere).
   */
  readonly shelterTiles: number[];
  /** How many of the world's events the script has read, for the threat warnings. */
  eventsRead: number;
  /** A threat warning keeps the fortress on alert until this tick, or until its party comes. */
  warnedUntil: number;
  /** When the hearth alert was last raised. */
  alertSince: number;
  /** No alert is raised for wild animals alone before this tick. */
  wildQuietUntil: number;
  /** T-539: when the current episode of wild-only alerts began, and when its last alert was lowered. */
  wildEpisodeSince?: number | undefined;
  wildCalmTick?: number;
  /** T-539: under this alert the squad has mustered at its post, and hunts the wild animals together. */
  mustered?: boolean;
  /** T-575: the ambushes on the map that have sprung, counted for the journal's census until they are gone. */
  ambushes?: AmbushCount[];
  /** T-575: the soldiers stood down from the squad for an ambush that outnumbers them, put back once the alert is down. */
  stoodDown?: number[];
  /** T-601: how the sprung ambushes were answered, each by its first answer (journal only). */
  ambushAnswers?: Record<string, number>;
  /** T-601: the strongest squad the fortress has fielded, looked at once a day (journal only). */
  bestSquad?: SquadReach;
  squadSeenDay?: number;
  /** T-603: the first day the squad cleared each ambush bar (journal only). */
  barDays?: Partial<Record<'full squad' | 'soldiers alone', number>>;
  /** T-580: the gate's two watch squads, north door and south, each with its one watchman (0 while none). */
  watch?: { squadId: number; dwarfId: number }[];
  /** T-603: the squad is built toward the ambush bars (perils 2 and 4, where ambushes come); false in the defence fortress, which trains its own. */
  strongSquad?: boolean;
  /** T-603: the strong squad's barracks, its marksdwarves' squad and the dwarves it has taken from civilian work. */
  strong?: StrongSquad;
  /** T-603: a squad that fought a sprung ambush under the current alert; the alert is lowered as soon as the danger is gone. */
  ambushFought?: boolean;
  /** T-653: when the script last lowered the alert (journal only). */
  calmTick?: number;
  /** T-653: the current alert has answered a raid, a siege, an ambush or a threat warning. */
  raidAlert?: boolean;
  /** T-653: the gate is being looked at before the alert comes down: since when, and since when each watch post (by squad) has been held. */
  looking?: { since: number; held: Record<string, number> } | undefined;
  /** T-603: each sprung ambush's toll by its first answer (journal only). */
  ambushToll?: Record<string, { ambushes: number; deaths: number; soldiers: number; fell: number }>;
  /** T-580: false where no watch is posted at the north door and no dog is trained: the defence fortress, whose kill corridor and traps lie before that door. */
  northWatch?: boolean;
  hospitalSetup: boolean;
  /**
   * The last tick, as `checkFortressRooms` saw it, that the fortress had fewer than
   * ROOMS_WITNESS_POPULATION adults; undefined while it never has. The rooms witness waits
   * ROOMS_WITNESS_DAYS after it (T-629).
   */
  roomsShortTick?: number;
  /**
   * T-571: dormitories dug once the bedroom plans are spent, each a block of free beds, so a dwarf
   * without a room of its own sleeps in a bed and not on the floor (10 § Sleeping: the floor rests less and thinks worse of it).
   */
  dormitories?: Dormitory[];
  /** T-582: the tombs dug once a dwarf has died, and the dead a memorial slab has been ordered for. */
  burial?: Burial;
  forgePlaced: boolean;
  /** Trees around the settlement, felled in batches as the log stock runs down. */
  readonly timberTiles: number[];
  forgeBuiltDay?: number;
  /** T-663: the cistern under the hearth hall and its well (null where the brook is too far; undefined until planned). */
  cistern?: CisternWork | null;
  /** T-1857: whether the Hearth alert stood at the last look, whether it named a way in not yet closed, the tick that was last looked at, the way it named, a door hung to close one, the walls built, each with the tick it was last looked at, where a wall shut somebody in (`closeOpenWay`); T-1876: when the ways through tunnels were last looked at (`closeTunnelWay`). */
  openWay?: { alert: boolean; open: boolean; looked: number; found?: HallWay; door?: number; walls?: { tile: number; looked: number }[]; shutIn?: number[]; tunnels?: number };
  /** T-663: false where the script does not bring water inside (the defence fortress); on by default. */
  waterInside?: boolean;
  /** T-835: the gate's gallery for the marksdwarves (three_years_army.ts; null where no site fits, undefined until planned). */
  gallery?: Gallery | null;
  /** T-835: the day a gallery site was last looked for. */
  galleryLooked?: number;
  /** T-835: the squad each soldier stood down for an ambush came from, to put it back there. */
  stoodDownFrom?: Record<number, number>;
  /** T-835: the marksdwarves are posted at the gallery under the current alert. */
  galleryManned?: boolean;
  /** T-835: the second line stands open under the alert to let in the dwarves shut between it and the gate. */
  lettingIn?: boolean;
  /**
   * T-897: the look found something: the dwarves who stood in front of the second line then, whom it
   * stands open for until they are through, dead, or the tick `until` (`keepInnerLine`).
   */
  foundLetIn?: { ids: number[]; until: number } | undefined;
  /** T-835: the alert (by its raising tick) under which the journal last noted the line opened (journal only). */
  letInAlert?: number;
  /** T-835: the alert (by its raising tick) under which the army last sallied against a raid (journal only). */
  sallyAlert?: number;
  /**
   * T-1175: the alert (by its raising tick) under which the melee squads were brought below the second line after a
   * raid had stood a day outside (`RAID_POST_TICKS`); they wait there for the rest of that alert.
   */
  belowAlert?: number;
}


export function buildBedroomPlans(cx: number, cy: number, mapW: number, mapH: number): BedroomPlan[] {
  const plans: BedroomPlan[] = [];

  // Room 0: Thane's 4x4 suite on South corridor (West side)
  plans.push({
    id: 0,
    isThane: true,
    x1: cx + 1, x2: cx + 4, y1: cy + 10, y2: cy + 13,
    doorX: cx + 5, doorY: cy + 11,
    bedX: cx + 2, bedY: cy + 11,
    tableX: cx + 3, tableY: cy + 12,
    chairX: cx + 3, chairY: cy + 11,
    statueX: cx + 2, statueY: cy + 12,
    chestX: cx + 2, chestY: cy + 10,
    tiles: [], designated: false, setup: false,
  });

  // Room 1: East side opposite Thane's suite (4x4)
  plans.push({
    id: 1,
    x1: cx + 8, x2: cx + 11, y1: cy + 10, y2: cy + 13,
    doorX: cx + 7, doorY: cy + 11,
    bedX: cx + 10, bedY: cy + 11,
    tableX: cx + 9, tableY: cy + 12,
    chairX: cx + 9, chairY: cy + 11,
    tiles: [], designated: false, setup: false,
  });

  // Rooms 2-17: South corridor pairs (3x3 each) going south from y = cy + 15
  let nextId = 2;
  for (let k = 0; k < 8; k += 1) {
    const yBase = cy + 15 + k * 4;
    plans.push(
      { id: nextId++, x1: cx + 2, x2: cx + 4, y1: yBase, y2: yBase + 2, doorX: cx + 5, doorY: yBase + 1, bedX: cx + 2, bedY: yBase + 1, tiles: [], designated: false, setup: false },
      { id: nextId++, x1: cx + 8, x2: cx + 10, y1: yBase, y2: yBase + 2, doorX: cx + 7, doorY: yBase + 1, bedX: cx + 10, bedY: yBase + 1, tiles: [], designated: false, setup: false },
    );
  }

  // Rooms 18-19: West corridor pairs (3x3 each) for population expansion in Y2/Y3
  plans.push(
    { id: 18, x1: cx - 4, x2: cx - 2, y1: cy + 7, y2: cy + 9, doorX: cx - 3, doorY: cy + 6, bedX: cx - 4, bedY: cy + 8, tiles: [], designated: false, setup: false },
    { id: 19, x1: cx - 8, x2: cx - 6, y1: cy + 7, y2: cy + 9, doorX: cx - 7, doorY: cy + 6, bedX: cx - 8, bedY: cy + 8, tiles: [], designated: false, setup: false },
  );

  // Filter out any out-of-bounds coordinates
  return plans.filter((p) => p.x1 >= 1 && p.x2 < mapW - 1 && p.y1 >= 1 && p.y2 < mapH - 1 && p.doorX >= 1 && p.doorX < mapW - 1 && p.doorY >= 1 && p.doorY < mapH - 1);
}

/**
 * T-448: a tile a dig designation accepts (03's precondition: natural wall or boulder; an
 * undiscovered tile is accepted blind). On a map with relief a designed rectangle may cross the
 * surface or open ground; the script digs only what it can.
 */
function diggable(w: TestWorld, t: number): boolean {
  if (!w.map.hasFlag(t, TileFlag.Discovered)) return true;
  const k = w.map.kindAt(t);
  return (k === TileKind.Wall || k === TileKind.Boulder) && !w.map.hasFlag(t, TileFlag.Constructed);
}

/**
 * T-455: whether digging a tile would open the fortress to the hillside: an outdoor tile, dry, lies
 * beside it on its level. The gate seals the stair; a room that breaks out of the slope lets a raid
 * walk round it. On level ground nothing below the surface has an outdoor neighbour but the brook.
 */
export function opensToHillside(w: TestWorld, t: number): boolean {
  return w.map.neighbors8(t).some((n) => w.map.hasFlag(n, TileFlag.Outdoor) && w.map.kindAt(n) !== TileKind.Wall && w.map.fluidLevelAt(n) === 0);
}

/**
 * T-455: the cave farm: twenty tiles beside the stair and twelve beyond them, one level below the
 * surface, east of the stair. Where a slope would open that plot to the hillside, it takes the side
 * of the stair and the level, down to three below the surface, with the most soil that can be dug
 * shut and joined to the stair; only those tiles are planned, so the plot can be finished.
 */
function caveSite(w: TestWorld, cx: number, cy: number, z: number): { near: number[]; far: number[] } {
  const map = w.map;
  const inMap = (x: number, y: number): boolean => x >= 1 && x < map.w - 1 && y >= 1 && y < map.h - 1;
  const plan = (side: 'east' | 'west', level: number): { near: number[]; far: number[]; door: number } => {
    const near: number[] = [];
    const far: number[] = [];
    // Twenty tiles for the twenty dimcap seeds, twelve for the ten cavewheat seeds: every cave
    // seed in the wagon is in the ground (07: one harvest returns one seed, so seeds cap the farm).
    const [nearX0, nearX1, farX0, farX1] = side === 'east' ? [cx + 7, cx + 11, cx + 12, cx + 14] : [cx + 1, cx + 5, cx - 2, cx];
    for (let y = cy + 4; y <= cy + 7; y += 1) {
      for (let x = nearX0; x <= nearX1; x += 1) if (inMap(x, y)) near.push(w.index(x, y, level));
      for (let x = farX0; x <= farX1; x += 1) if (inMap(x, y)) far.push(w.index(x, y, level));
    }
    return { near, far, door: w.index(side === 'east' ? cx + 7 : cx + 5, cy + 6, level) };
  };
  const first = plan('east', z - 1);
  if (![...first.near, ...first.far].some((t) => opensToHillside(w, t))) return first;
  const soil = w.game.registry.table<{ id: string; class: string }>('materials');
  let best = { near: [] as number[], far: [] as number[] };
  let bestScore = -1;
  for (const level of [z - 1, z - 2, z - 3]) for (const side of ['east', 'west'] as const) {
    const site = plan(side, level);
    const open = new Set([...site.near, ...site.far].filter((t) => map.kindAt(t) === TileKind.Wall && !opensToHillside(w, t)));
    const joined = new Set<number>();
    const todo = open.has(site.door) ? [site.door] : [];
    while (todo.length > 0) {
      const t = todo.pop()!;
      if (joined.has(t)) continue;
      joined.add(t);
      for (const n of map.neighbors8(t)) if (open.has(n) && !joined.has(n)) todo.push(n);
    }
    const score = [...joined].filter((t) => soil.byIndex(map.materialAt(t))?.class === 'soil').length;
    if (score > bestScore) {
      bestScore = score;
      best = { near: site.near.filter((t) => joined.has(t)), far: site.far.filter((t) => joined.has(t)) };
    }
  }
  return best.near.length > 0 ? best : first;
}

/** T-448: designate the diggable tiles of `tiles`; nothing when none is. */
export function designateDig(w: TestWorld, tiles: readonly number[], priority: number): void {
  const ok = tiles.filter((t) => diggable(w, t) && !opensToHillside(w, t));
  if (ok.length > 0) command(w, { type: 'Designate', kind: 'dig', priority, tiles: ok });
}

/** T-451: whether the dwarves at the wagon can walk to a tile. */
export function onWagonSide(w: TestWorld, t: number): boolean {
  const wagon = w.game.arrival!.wagon;
  return w.readers.pathing.labelOf(t, 'walker') === w.readers.pathing.labelOf(w.index(wagon.x, wagon.y, wagon.z), 'walker');
}

/** T-451: whether the dwarves at the wagon can reach a tree, on a tile beside it. */
function treeInReach(w: TestWorld, t: number): boolean {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
    for (const dz of [0, 1, -1]) {
      const at = w.map.offset(t, dx, dy, dz);
      if (at >= 0 && onWagonSide(w, at)) return true;
    }
  }
  return false;
}

/**
 * T-451: the tree on a column's surface: at the fortress's level as ever, and on any other surface
 * level the dwarves can reach. -1 when the column has none.
 */
function surfaceTree(w: TestWorld, x: number, y: number, z: number): number {
  const level = w.index(x, y, z);
  if (w.map.kindAt(level) === TileKind.Tree) return level;
  const top = w.map.columnSurfaceZ(x, y);
  if (top < 0 || top === z) return -1;
  const t = w.index(x, y, top);
  return w.map.kindAt(t) === TileKind.Tree && treeInReach(w, t) ? t : -1;
}

/**
 * T-448: the qualifying, unzoned tiles of a `width` × `height` rectangle at level `z`; when the one
 * at (`x`, `y`) has none (on relief it may lie on another level), the nearest rectangle of that
 * size within `SITE_SEARCH` tiles that has the most. T-451: only tiles the dwarves at the wagon can
 * walk to; a brook may cut a site in two.
 */
export function siteTiles(w: TestWorld, zoneType: string, x: number, y: number, width: number, height: number, z: number, gate: { x: number; y: number }, enough = 1): number[] {
  const buildings = w.readers.of<BuildingsReader>('14');
  const at = (x0: number, y0: number): number[] => {
    const out: number[] = [];
    for (let yy = y0; yy < y0 + height; yy += 1) for (let xx = x0; xx < x0 + width; xx += 1) {
      if (xx < 1 || yy < 1 || xx >= w.map.w - 1 || yy >= w.map.h - 1) continue;
      // The gate's walls and doors will stand here: a zone under them would strand what is hauled to it.
      if (Math.abs(xx - gate.x) <= GATE_CLEARANCE && Math.abs(yy - gate.y) <= GATE_CLEARANCE) continue;
      const t = w.index(xx, yy, z);
      if (buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies(zoneType, t) && onWagonSide(w, t)) out.push(t);
    }
    return out;
  };
  const here = at(x, y);
  if (here.length >= enough) return here;
  let best: number[] = [];
  let bestD = Number.MAX_SAFE_INTEGER;
  for (let dy = -SITE_SEARCH; dy <= SITE_SEARCH; dy += 1) for (let dx = -SITE_SEARCH; dx <= SITE_SEARCH; dx += 1) {
    const d = Math.abs(dx) + Math.abs(dy);
    const tiles = at(x + dx, y + dy);
    if (tiles.length > best.length || (tiles.length === best.length && tiles.length > 0 && d < bestD)) { best = tiles; bestD = d; }
  }
  return best;
}

/**
 * T-1203: where the script wants its gate stair, from the wagon: east of it and north of it, so
 * the wagon stands by the south side of the surface stockpile (x cx − 5 … cx + 2, y cy + 4 …
 * cy + 9, the gate at cx + 6, cy + 6) and the founders carry its goods a few tiles, as a player
 * lays a fortress out round the wagon. Until T-1203 the plan stayed at the wagon site by the
 * arrival edge of before T-1191, some twenty tiles from the wagon at the centre, and the founders
 * carried the wagon's goods there across open ground.
 */
export const GATE_FROM_WAGON = { dx: 8, dy: -5 } as const;
/**
 * T-1203: the columns and rows the gate is kept within where a site there will do: the plan runs
 * from the gate to the east by nine tiles (the hearth hall and the cave farm) and to the west by
 * twenty (the corridor, the fields, the smelters), and its bedroom pairs run south of the gate
 * from nine rows below it, so a gate north of row 21 leaves five pairs of the eight on the 48-tile
 * map (seven by the edge).
 */
export const GATE_COLUMNS = { min: 22, max: 35 } as const;
export const GATE_ROWS = { min: 8, max: 20 } as const;
/**
 * T-1203: a level of the surface between the wagon's and a gate site's counts as this many tiles
 * of distance: on relief the wagon may stand on a hilltop too small for the plan, and the gate
 * then goes to the ground beside the hill, not to a far patch of the hilltop's level.
 */
const GATE_LEVEL_TILES = 4;
/**
 * T-1203: the tiles of the surface stockpile's 8×6 rectangle that a gate site must leave at its
 * level, where a site that does will do: on relief the rectangle may run off the gate's level.
 */
const GATE_PILE_TILES = 16;
/** T-1203: the caravan road's columns, west and east of cx: the trade depot's (cx − 9) and the gate's (cx + 6), with room for a caravan beside them. */
const ROAD_WEST = 12;
const ROAD_EAST = 10;

/** T-1203: the surface rectangles of the plan from its gate (x0, y0, x1, y1 from the gate): the stockpiles, the meeting alley, the field and the pasture. */
const SURFACE_PLAN: readonly (readonly [number, number, number, number])[] = [
  [-11, -2, -4, 3], [-6, 7, -4, 8], [-3, 4, -3, 7], [-14, 10, -11, 13], [-4, 10, 0, 13],
];

/**
 * T-1203: the gate stair of the plan and the plan's surface level. A site is a 3×3 of open ground
 * or trees at its column's surface, with the tiles outside its two doors the same, off the wagon,
 * joined on foot to the wagon, with the wagon off the plan's surface rectangles and
 * `GATE_PILE_TILES` of the stockpile's at its level; the one
 * nearest `GATE_FROM_WAGON` from the wagon (kept within `GATE_COLUMNS` and `GATE_ROWS`), each
 * level away from the wagon's counted as `GATE_LEVEL_TILES`, among those within the columns and
 * rows; else among all; else (T-448) any site on the map, the wagon on the plan or not.
 */
export function fortressGate(w: TestWorld): { x: number; y: number; z: number } {
  const wagon = w.game.arrival?.wagon;
  if (!wagon) throw new Error('three_years: no wagon');
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const want = {
    x: Math.min(GATE_COLUMNS.max, Math.max(GATE_COLUMNS.min, wagon.x + GATE_FROM_WAGON.dx)),
    y: Math.min(GATE_ROWS.max, Math.max(GATE_ROWS.min, wagon.y + GATE_FROM_WAGON.dy)),
  };
  // Choose a gate site clear of shrubs and saplings, as a player picks open ground first.
  const open = (x: number, y: number, z: number): boolean => {
    const t = w.index(x, y, z);
    const kind = map.kindAt(t);
    return (kind === TileKind.Floor || kind === TileKind.Tree) && buildings.at(t) === 0;
  };
  const onPlan = (x: number, y: number): boolean => SURFACE_PLAN.some(([x0, y0, x1, y1]) =>
    wagon.x + 1 >= x + x0 && wagon.x - 1 <= x + x1 && wagon.y + 1 >= y + y0 && wagon.y - 1 <= y + y1);
  const pile = (x: number, y: number, z: number): number => {
    let n = 0;
    for (let yy = y - 2; yy <= y + 3; yy += 1) for (let xx = x - 11; xx <= x - 4; xx += 1) {
      if (xx >= 1 && xx < map.w - 1 && yy >= 1 && yy < map.h - 1 && buildings.zoneTileQualifies('stockpile', w.index(xx, yy, z))) n += 1;
    }
    return n;
  };
  const sites: { x: number; y: number; z: number; distance: number; within: boolean; clear: boolean }[] = [];
  for (let y = 3; y <= map.h - 4; y += 1) for (let x = 2; x <= map.w - 3; x += 1) {
    const z = map.columnSurfaceZ(x, y);
    if (z < 0) continue;
    let usable = true;
    for (let dy = -1; dy <= 1 && usable; dy += 1) for (let dx = -1; dx <= 1; dx += 1) if (!open(x + dx, y + dy, z)) usable = false;
    // Both tiles outside the future doors must also be clearable before enclosing the stair.
    if (!usable || !open(x, y - 2, z) || !open(x, y + 2, z) || !onWagonSide(w, w.index(x, y + 2, z))) continue;
    sites.push({ x, y, z, distance: Math.abs(x - want.x) + Math.abs(y - want.y) + GATE_LEVEL_TILES * Math.abs(z - wagon.z),
      within: x >= GATE_COLUMNS.min && x <= GATE_COLUMNS.max && y >= GATE_ROWS.min && y <= GATE_ROWS.max, clear: !onPlan(x, y) && pile(x, y, z) >= GATE_PILE_TILES });
  }
  sites.sort((a, b) => a.distance - b.distance || a.y - b.y || a.x - b.x);
  const site = sites.find((s) => s.within && s.clear) ?? sites.find((s) => s.clear) ?? sites[0];
  if (!site) throw new Error('three_years: no usable gate site');
  return { x: site.x, y: site.y, z: site.z };
}

/**
 * T-1203: the gate stair the plan had before T-1203, drawn from the wagon site by the arrival edge
 * of before T-1191 (`edgeSite`): in the window x 28 … 35, y 8 … 13 at that site's level, the site
 * nearest six tiles east and south of it; else (T-448) any on the map at that level. For the unit
 * tests pinned on a fortress laid out there (`setupThreeYearsFortress(w, edgeFortressGate(w))`);
 * the script itself lays its fortress out round the wagon (`fortressGate`).
 */
export function edgeFortressGate(w: TestWorld): { x: number; y: number; z: number } {
  const site = edgeSite(w.map, w.readers.of<TerrainReader>('03').spec()?.arrivalEdge ?? 'n', false);
  if (site === null) throw new Error('three_years: no fortress anchor by the arrival edge');
  const { z } = site;
  const map = w.map;
  const usable = (x: number, y: number): boolean => {
    for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
      const kind = map.kindAt(w.index(x + dx, y + dy, z));
      if (kind !== TileKind.Floor && kind !== TileKind.Tree) return false;
    }
    for (const dy of [-2, 2]) {
      const kind = map.kindAt(w.index(x, y + dy, z));
      if (kind !== TileKind.Floor && kind !== TileKind.Tree) return false;
    }
    return true;
  };
  const sites: { x: number; y: number; distance: number }[] = [];
  for (let y = 8; y <= 13; y += 1) for (let x = 28; x <= 35; x += 1) {
    if (usable(x, y)) sites.push({ x, y, distance: Math.abs(x - site.x - 6) + Math.abs(y - site.y - 6) });
  }
  if (sites.length === 0) {
    for (let y = 3; y <= map.h - 4; y += 1) for (let x = 2; x <= map.w - 3; x += 1) {
      if (usable(x, y)) sites.push({ x, y, distance: Math.abs(x - site.x - 6) + Math.abs(y - site.y - 6) });
    }
  }
  sites.sort((a, b) => a.distance - b.distance || a.y - b.y || a.x - b.x);
  if (!sites[0]) throw new Error('three_years: no usable gate site');
  return { x: sites[0].x, y: sites[0].y, z };
}

/**
 * Lays the fortress out from its gate stair (`gate`, at cx + 6, cy + 6 of the plan, on the
 * fortress's surface level): T-1203, round the wagon (`fortressGate`) unless a test gives another.
 */
export function setupThreeYearsFortress(w: TestWorld, gate: { x: number; y: number; z: number } = fortressGate(w)): FortressState {
  const arrival = w.game.arrival;
  if (!arrival) throw new Error('three_years: no arrival');
  const cx = gate.x - 6;
  const cy = gate.y - 6;
  const { z } = gate;
  // T-448: the fortress's levels come from the map: the surface is the gate's level, so the hall
  // lies SURFACE_TO_HALL below its column.
  const hallZ = z - SURFACE_TO_HALL;
  const map = w.map;

  // F-17g/F-17i: the founders keep their professions, as a player sets them in the labor manager,
  // instead of every job being made urgent: the two miners mine, the woodcutter
  // fells and saws, the farmer farms and brews, the cook cooks, brews and helps build. The mason
  // and the seventh founder keep the general labors (building, hauling, the remaining crafts).
  // Everybody but the two miners also hauls and tends the wounded, as the labor defaults have it.
  const professions: Record<number, readonly string[]> = {
    0: ['mining'], 1: ['mining', 'masonry'], 2: ['woodcutting', 'carpentry', ...EVERYBODY],
    3: ['masonry', 'smelting', 'construction', 'trading', ...EVERYBODY],
    4: ['farming', 'brewing', ...EVERYBODY], 5: ['cooking', 'brewing', 'construction', ...EVERYBODY],
  };
  for (const [index, id] of arrival.dwarves.entries()) {
    for (const row of w.game.registry.table<{ id: string; defaultOn: boolean }>('labors').rows.slice(1)) {
      const on = professions[index]?.includes(row.id) ?? (row.defaultOn && !['mining', 'woodcutting'].includes(row.id));
      command(w, { type: 'SetLabor', dwarfId: id, labor: row.id, on });
    }
  }

  // Chop real generated trees near the settlement; the generated brook supplies fallback water.
  const treeTiles: number[] = [];
  for (let y = cy; y <= cy + 29; y += 1) {
    for (let x = cx - 22; x <= cx + 15; x += 1) {
      if (x >= 1 && x < map.w - 1 && y >= 1 && y < map.h - 1) {
        const t = surfaceTree(w, x, y, z);
        if (t >= 0) treeTiles.push(t);
      }
    }
  }
  // The caravan road: from the north edge to the plan's top row, between the depot's columns and the
  // gate's. T-1203: by the edge it was every column of the few rows above the plan; with the plan
  // round the wagon the rows are many, and a road the map's width would fell twice the trees.
  const roadTrees: number[] = [];
  for (let y = 0; y <= cy + 3; y += 1) for (let x = Math.max(0, cx - ROAD_WEST); x <= Math.min(map.w - 1, cx + ROAD_EAST); x += 1) {
    const t = surfaceTree(w, x, y, z);
    if (t >= 0) roadTrees.push(t);
  }

  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;

  // 2. Stockpiles
  // 2a. General surface stockpile (8x6)
  const spTiles: number[] = [];
  for (let y = cy + 4; y <= cy + 9; y += 1) {
    for (let x = cx - 5; x <= cx + 2; x += 1) {
      if (x >= 1 && x < map.w - 1 && y >= 1 && y < map.h - 1) {
        const t = w.index(x, y, z);
        if (buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('stockpile', t)) spTiles.push(t);
      }
    }
  }
  if (spTiles.length === 0) spTiles.push(...siteTiles(w, 'stockpile', cx - 5, cy + 4, 8, 6, z, { x: cx + 6, y: cy + 6 }));
  const rSp = command(w, { type: 'CreateZone', zoneType: 'stockpile', tiles: spTiles });
  if (!rSp.ok) throw new Error(`Stockpile CreateZone failed: ${rSp.reason}`);
  const spId = bSystem.lastCreatedZone;
  command(w, { type: 'SetStockpileFilter', zoneId: spId, filter: EVERYTHING_WITH_REFUSE });

  // 2b. Surface dedicated drink stockpile directly south of the still (3x2: x = cx..cx + 2, y = cy + 13..cy + 14)
  const drinkSpSurfaceTiles: number[] = [];
  for (let y = cy + 13; y <= cy + 14; y += 1) {
    for (let x = cx; x <= cx + 2; x += 1) {
      const t = w.index(x, y, z);
      if (buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('stockpile', t)) drinkSpSurfaceTiles.push(t);
    }
  }
  if (drinkSpSurfaceTiles.length === 0) drinkSpSurfaceTiles.push(...siteTiles(w, 'stockpile', cx, cy + 13, 3, 2, z, { x: cx + 6, y: cy + 6 }));
  const rDrinkSp = drinkSpSurfaceTiles.length > 0 ? command(w, { type: 'CreateZone', zoneType: 'stockpile', tiles: drinkSpSurfaceTiles }) : { ok: false };
  let drinkSpId = 0;
  if (rDrinkSp.ok) {
    const dSpId = bSystem.lastCreatedZone;
    drinkSpId = dSpId;
    command(w, { type: 'SetStockpileFilter', zoneId: dSpId, filter: 'drink' });
    command(w, { type: 'SetStockpilePriority', zoneId: dSpId, priority: ROUTINE });
    // Loose drink keeps on a stockpile only in a barrel there (13 § Stockpiles), and 10 drinks
    // stocked barrels before the brook and the brook before brew left at the still. A third of the
    // tiles hold empty barrels; the rest stay free for the full barrels the still makes.
    command(w, { type: 'SetStockpileContainers', zoneId: dSpId, wants: { barrel: Math.ceil(drinkSpSurfaceTiles.length / 3) } });
  }

  // 3. F-17g: labors keep the default priority. Routine work is not urgent, so a dwarf eats,
  // drinks, sits and talks at the want threshold instead of deferring to the critical one. One real
  // bottleneck gets one step: the food chain (planting, harvesting, brewing, cooking).
  for (const row of w.game.registry.table<{ id: string }>('labors').rows.slice(1)) {
    command(w, { type: 'SetLaborPriority', labor: row.id, priority: STEP_LABORS.includes(row.id) ? ROUTINE - 1 : ROUTINE });
  }

  // 4. Stairwell to rock layer (z = hallZ). The gate site is cleared first by sequence, not by
  // urgency: its trees are the only ones designated until they are down.
  const gateTrees = treeTiles.filter((t) => Math.abs(map.xOf(t) - cx - 6) <= 2 && Math.abs(map.yOf(t) - cy - 6) <= 2);
  if (gateTrees.length) {
    command(w, { type: 'Designate', kind: 'chop', priority: ROUTINE, tiles: gateTrees });
    const end = w.tick + 6 * TICKS_PER_DAY;
    while (w.tick < end && !gateTrees.every((t) => map.kindAt(t) === TileKind.Floor)) stepThreeYears(w, 1);
  }
  const rStairs = command(w, { type: 'DesignateStairwell', x: cx + 6, y: cy + 6, zTop: z, zBottom: hallZ, priority: ROUTINE });
  if (!rStairs.ok) throw new Error(`DesignateStairwell failed: ${rStairs.reason}`);
  // The caravan road is cleared outright; the rest of the wood is felled in batches as the
  // log stock runs down (checkEconomy), so the haulers are not buried under a clear-cut forest.
  const road = roadTrees.filter((t) => map.kindAt(t) === TileKind.Tree);
  if (road.length) command(w, { type: 'Designate', kind: 'chop', priority: ROUTINE, tiles: road });

  // 5. Cave farm at z = 31
  const { near: caveTiles1, far: caveTiles2 } = caveSite(w, cx, cy, z);
  designateDig(w, [...caveTiles1, ...caveTiles2], ROUTINE);

  // 6. Underground designations at z = hallZ
  // Corridors
  const corridorTiles: number[] = [];
  // Central cross
  corridorTiles.push(w.index(cx + 5, cy + 6, hallZ)); // to dining hall
  corridorTiles.push(w.index(cx + 7, cy + 6, hallZ)); // to hearth hall
  // South corridor (y = cy + 7 .. cy + 45)
  for (let y = cy + 7; y <= Math.min(map.h - 3, cy + 45); y += 1) corridorTiles.push(w.index(cx + 6, y, hallZ));
  // North corridor (y = cy - 15 .. cy + 5)
  for (let y = Math.max(1, cy - 15); y <= cy + 5; y += 1) corridorTiles.push(w.index(cx + 6, y, hallZ));
  // West corridor (x = cx - 13 .. cx + 4, y = cy + 6)
  for (let x = Math.max(1, cx - 13); x <= cx + 4; x += 1) corridorTiles.push(w.index(x, cy + 6, hallZ));

  // Hearth Hall (6x5): x: cx + 8..cx + 13, y: cy + 4..cy + 8
  const hearthHallTiles: number[] = [];
  for (let y = cy + 4; y <= cy + 8; y += 1) {
    for (let x = cx + 8; x <= cx + 13; x += 1) hearthHallTiles.push(w.index(x, y, hallZ));
  }

  // Dining Hall (5x5): x: cx..cx + 4, y: cy + 4..cy + 8
  const diningHallTiles: number[] = [];
  for (let y = cy + 4; y <= cy + 8; y += 1) {
    for (let x = cx; x <= cx + 4; x += 1) diningHallTiles.push(w.index(x, y, hallZ));
  }

  // Underground drink stockpile annex (3x2) beside dining hall
  const drinkSpUndergroundTiles: number[] = [];
  for (let y = cy + 4; y <= cy + 5; y += 1) {
    for (let x = cx - 3; x <= cx - 1; x += 1) {
      if (x >= 1 && y >= 1) drinkSpUndergroundTiles.push(w.index(x, y, hallZ));
    }
  }

  const pantryTiles: number[] = [];
  for (let y = cy + 3; y <= cy + 5; y += 1) for (let x = cx - 8; x <= cx - 4; x += 1) pantryTiles.push(w.index(x, y, hallZ));
  const hallDigTiles: number[] = [...corridorTiles, ...hearthHallTiles, ...diningHallTiles, ...drinkSpUndergroundTiles, ...pantryTiles];
  // F-17h: with the anvil in the wagon the trunk corridor to the mine shaft goes a step ahead of
  // the halls, so ore for the squad's kit is reached first.
  const arming = w.readers.of<ItemsReader>('13').count('anvil') > 0;
  const trunk = corridorTiles.filter((t) => map.xOf(t) === cx + 6 && map.yOf(t) >= cy + 7 && map.yOf(t) <= Math.min(map.h - 3, cy + 15));
  if (arming) {
    designateDig(w, trunk, KIT_FIRST);
  }
  // Bedroom plans
  const bedroomPlans = buildBedroomPlans(cx, cy, map.w, map.h);
  const initialRooms = bedroomPlans.slice(0, arrival.dwarves.length + 2);
  // T-387: where the anvil came in the wagon the site is dangerous, and the founders' bedrooms,
  // the hospital and the corridor that reaches them are dug with the trunk, at the kit's
  // priority, before the squad's ore is opened (checkEconomy): the dwarves sleep, and the
  // wounded lie, below ground from the first weeks instead of on the surface.
  const shelterTiles: number[] = [];
  if (arming) {
    const lastDoorY = Math.max(...initialRooms.map((bp) => bp.doorY));
    const corridor = corridorTiles.filter((t) => map.xOf(t) === cx + 6 && map.yOf(t) > cy + 15 && map.yOf(t) <= lastDoorY);
    shelterTiles.push(...corridor);
    for (const bp of initialRooms) {
      shelterTiles.push(w.index(bp.doorX, bp.doorY, hallZ));
      for (let y = bp.y1; y <= bp.y2; y += 1) for (let x = bp.x1; x <= bp.x2; x += 1) shelterTiles.push(w.index(x, y, hallZ));
    }
    designateDig(w, shelterTiles, KIT_FIRST);
  }
  const ahead = new Set([...(arming ? trunk : []), ...shelterTiles]);
  designateDig(w, hallDigTiles.filter((t) => !ahead.has(t)), ROUTINE);

  // Fill in tile indices for all bedroom plans
  for (const bp of bedroomPlans) {
    bp.tiles = [];
    for (let y = bp.y1; y <= bp.y2; y += 1) {
      for (let x = bp.x1; x <= bp.x2; x += 1) {
        bp.tiles.push(w.index(x, y, hallZ));
      }
    }
  }

  // Dig for the actual embark party, with the hospital and one spare room; expand when immigrants arrive.
  const initialDigTiles: number[] = [];
  for (let i = 0; i < arrival.dwarves.length + 2 && i < bedroomPlans.length; i += 1) {
    const bp = bedroomPlans[i]!;
    bp.designated = true;
    initialDigTiles.push(w.index(bp.doorX, bp.doorY, hallZ));
    initialDigTiles.push(...bp.tiles);
  }
  designateDig(w, initialDigTiles.filter((t) => !ahead.has(t)), ROUTINE);

  // 7. Surface workshops
  const placedIds: Record<string, number> = {};

  // 8. Surface meeting spot in the alley between the still and the kitchen, where the workers
  // are: a dwarf who wants company finds it beside the benches instead of waiting in a far field.
  const meetTiles: number[] = [];
  for (let y = cy + 10; y <= cy + 13; y += 1) {
    const t = w.index(cx + 3, y, z);
    if (buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('meeting_area', t)) meetTiles.push(t);
  }
  if (meetTiles.length > 0) command(w, { type: 'CreateZone', zoneType: 'meeting_area', tiles: meetTiles });

  // 9. Surface barley and turnip farm
  stepThreeYears(w, 5);
  const farmTiles: number[] = [];
  for (let y = cy + 16; y <= cy + 19; y += 1) {
    for (let x = cx - 8; x <= cx - 5; x += 1) {
      const t = w.index(x, y, z);
      if (buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('farm_plot', t)) farmTiles.push(t);
    }
  }
  if (farmTiles.length === 0) farmTiles.push(...siteTiles(w, 'farm_plot', cx - 8, cy + 16, 4, 4, z, { x: cx + 6, y: cy + 6 }));
  const rFarm = farmTiles.length > 0 ? command(w, { type: 'CreateZone', zoneType: 'farm_plot', tiles: farmTiles }) : { ok: false };
  if (rFarm.ok) {
    const farmId = bSystem.lastCreatedZone;
    command(w, { type: 'SetPlotCrop', zoneId: farmId, season: 0, speciesId: 'barley' });
    command(w, { type: 'SetPlotCrop', zoneId: farmId, season: 1, speciesId: 'barley' });
    command(w, { type: 'SetPlotCrop', zoneId: farmId, season: 2, speciesId: 'turnip' });
  }

  // 10. Surface pasture
  const pastureTiles: number[] = [];
  for (let y = cy + 16; y <= cy + 19; y += 1) {
    for (let x = cx + 2; x <= cx + 6; x += 1) {
      const t = w.index(x, y, z);
      if (buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('pasture', t)) pastureTiles.push(t);
    }
  }
  if (pastureTiles.length === 0) pastureTiles.push(...siteTiles(w, 'pasture', cx + 2, cy + 16, 5, 4, z, { x: cx + 6, y: cy + 6 }));
  const rPasture = pastureTiles.length > 0 ? command(w, { type: 'CreateZone', zoneType: 'pasture', tiles: pastureTiles }) : { ok: false };
  if (rPasture.ok) {
    const pastureId = bSystem.lastCreatedZone;
    // Only a tame grazer goes to pasture (08 § Pastures): the dogs and cats stay at home.
    const animals = w.readers.of<AnimalsReader>('08');
    for (const id of animals.tameList()) {
      if (animals.def(w.game.world.entities.get(id, C.Creature)?.species ?? -1)?.diet !== 'grazer') continue;
      command(w, { type: 'AssignPasture', animalId: id, zoneId: pastureId });
    }
  }

  // 11. Gather zone on the shrubs of the woods around the settlement: ripe brambles and
  // nutbushes are food. Only the shrub tiles themselves are zoned, so no building site is taken.
  const gatherTiles: number[] = [];
  for (let y = Math.max(1, cy - 6); y <= Math.min(map.h - 2, cy + 26); y += 1) {
    for (let x = Math.max(1, cx - 16); x <= Math.min(map.w - 2, cx + 18); x += 1) {
      const t = w.index(x, y, z);
      if (map.kindAt(t) === TileKind.Shrub && buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('gather', t)) gatherTiles.push(t);
    }
  }
  if (gatherTiles.length) command(w, { type: 'CreateZone', zoneType: 'gather', tiles: gatherTiles });

  return {
    economy: { lastDay: -1, phases: new Set(), traded: new Set(), mined: new Set(), workings: new Set(), specialists: {}, farmPlans: [], cavePlans: [] },
    cx,
    cy,
    z,
    hallZ,
    surfaceStockpileId: spId,
    surfaceDrinkStockpileId: drinkSpId,
    placedIds,
    orderedWorkshops: new Set<string>(),
    bedroomPlans,
    hearthHallTiles,
    diningHallTiles,
    pantryTiles,
    caveTiles1,
    caveTiles2,
    hearthHallSetup: false,
    diningHallSetup: false,
    caveFarmId1: 0,
    caveFarmId2: 0,
    hearthBuildingId: 0,
    gateDoorId: 0,
    gateDoorPlaced: false,
    gateWallLostTick: 0,
    gateDoorId2: 0,
    gateDoorPlaced2: false,
    innerDoorIds: [0, 0, 0, 0],
    innerRingAsked: -1,
    siegeWarned: false,
    squadId: 0,
    answered: '',
    lastDangerTick: -1,
    shutOut: false,
    shelterTiles,
    eventsRead: 0,
    warnedUntil: -1,
    alertSince: -1,
    wildQuietUntil: -1,
    hospitalSetup: false,
    forgePlaced: false,
    timberTiles: treeTiles.filter((t) => !roadTrees.includes(t)),
    // T-603: where ambushes come the squad is built toward the ambush bars.
    strongSquad: ambushFromDay(w) !== null,
  };
}


/** A standing `maintain` order of the script's: the recipe and the stock it keeps. */
export interface StandingOrder { readonly recipeId: string; readonly threshold: number }

/**
 * The carpenter's standing orders, after the first barrels, the chest and the bucklers. T-577: it
 * keeps two wooden chairs and two wooden tables in stock ahead of the barrels, so the halls'
 * furniture never waits for stone. Only the mason made chairs, and the carpenter's tables stood
 * behind the barrels, whose order grows with the fortress and is seldom met. In `three-years-p4-4`
 * at shift 100 the mason cut ten stone tables and four chairs (the hearth hall's) in the first year
 * while 60 stones lay in stock; the stone went to the depot and a caravan took it about day 130,
 * and the mine's few stones then went to blocks and stone crafts: the dining hall's four chairs
 * waited from day 28 to the end of year 3. With the mason's chairs put before its tables instead,
 * `three-years-p4-1` at shift 50 made 26 chairs and 2 tables and ended with one table, in a bedroom.
 */
export const CARPENTER_ORDERS: readonly StandingOrder[] = [
  { recipeId: 'make_chair_wood', threshold: 2 },
  { recipeId: 'make_table_wood', threshold: 2 },
  // T-691: buckets for the medics' cleaning and the patients' water, a log each, ahead of the barrels
  // (whose order is seldom met): `three-years-p2-1` at shift 0 had none when a wildfire burned its dwarves.
  { recipeId: 'make_bucket', threshold: 3 },
  // A container's keep order counts only the empty ones (12 § Work orders): eight empties to start;
  // `checkEconomy` sets it each day to the barrels wanted in all less those that hold something.
  { recipeId: 'make_barrel', threshold: 8 },
];

/** The mason's standing orders, in the order the workshop walks them (12 § Operation). Stone blocks maintain 30: vital for the hearth, constructions and workshops. */
export const MASON_ORDERS: readonly StandingOrder[] = [
  { recipeId: 'make_stone_block', threshold: 30 },
  { recipeId: 'make_door_stone', threshold: 4 },
  { recipeId: 'make_table_stone', threshold: 6 },
  { recipeId: 'make_chair_stone', threshold: 14 },
];

/** Adds a workshop's standing orders at ROUTINE, or at the priority `priorities` gives a recipe. */
export function standingOrders(w: TestWorld, workshopId: number, orders: readonly StandingOrder[], priorities: Readonly<Record<string, number>> = {}): void {
  for (const { recipeId, threshold } of orders) {
    command(w, { type: 'AddWorkOrder', workshopId, order: { recipeId, mode: 'maintain', threshold, priority: priorities[recipeId] ?? ROUTINE } });
  }
}

export function checkFortressWorkOrders(w: TestWorld, state: FortressState): void {
  checkEconomy(w, state);
  const buildings = w.readers.of<BuildingsReader>('14');
  const ordered = state.orderedWorkshops;
  const placedIds = state.placedIds;

  if (!ordered.has('carpenter') && buildings.get(placedIds['carpenter']!)?.state === 'built') {
    ordered.add('carpenter');
    // The still cannot brew without empty barrels and the wagon's drink lasts two weeks, so the
    // first few barrels are made at once; then the hospital's chest and a wooden buckler for
    // each of the militia. Beds come before the standing barrel order (checkEconomy).
    for (const [recipeId, remaining] of [['make_barrel', FIRST_BARRELS], ['make_chest_wood', 1], ['make_buckler_wood', MILITIA.length]] as const) {
      command(w, { type: 'AddWorkOrder', workshopId: placedIds['carpenter'],
        order: { recipeId, mode: 'once', remaining, priority: ROUTINE } });
    }
    standingOrders(w, placedIds['carpenter']!, CARPENTER_ORDERS);
  }
  if (!ordered.has('mason') && buildings.get(placedIds['mason']!)?.state === 'built') {
    ordered.add('mason');
    // F-17h: while the squad waits for its kit the forge's blocks go a step ahead.
    standingOrders(w, placedIds['mason']!, MASON_ORDERS, armingSquad(state) ? { make_stone_block: KIT_FIRST } : {});
  }
  if (!ordered.has('craftdwarf') && buildings.get(placedIds['craftdwarf']!)?.state === 'built') {
    ordered.add('craftdwarf');
    command(w, {
      type: 'AddWorkOrder',
      workshopId: placedIds['craftdwarf'],
      order: { recipeId: 'craft_stone', mode: 'maintain', threshold: 60, priority: ROUTINE },
    });
  }
  if (!ordered.has('still') && buildings.get(placedIds['still']!)?.state === 'built') {
    ordered.add('still');
    command(w, {
      type: 'AddWorkOrder',
      workshopId: placedIds['still'],
      // Drink has first call on the plants: the one order a step ahead of the kitchen's.
      order: { recipeId: 'brew', mode: 'maintain', threshold: 80, priority: ROUTINE - 1 },
    });
  }
  if (!ordered.has('kitchen') && buildings.get(placedIds['kitchen']!)?.state === 'built') {
    ordered.add('kitchen');
    command(w, {
      type: 'AddWorkOrder',
      workshopId: placedIds['kitchen'],
      order: { recipeId: 'cook_easy_meal', mode: 'maintain', threshold: 20, priority: ROUTINE },
    });
    command(w, {
      type: 'AddWorkOrder',
      workshopId: placedIds['kitchen'],
      order: { recipeId: 'cook_fine_meal', mode: 'maintain', threshold: 10, priority: ROUTINE },
    });
  }

  // Forge: built as soon as balance.md year-one table allows (day 30–56, as soon as day 30 is reached and anvil available)
  // F-17h: from day 1 when the anvil came in the wagon and the squad waits for its kit.
  if (!state.forgePlaced && (w.tick >= 30 * TICKS_PER_DAY || armingSquad(state))) {
    const hasAnvil = owned(w, 'anvil') > 0;
    if (hasAnvil) {
      placeEconomyBuilding(w, state, 'forge', 12, 10, armingSquad(state) ? KIT_FIRST : BUILD);
      const forgeId = placedIds['forge'];
      if (forgeId) {
        const forge = buildings.get(forgeId)!;
        state.forgePlaced = true;
        const corners = [0, 2, 6, 8].map((i) => forge.footprint[i]!);
        command(w, { type: 'SetTraffic', tiles: corners, mode: 'forbidden' });
      }
    }
  }

  if (!ordered.has('forge') && state.placedIds['forge'] !== undefined && buildings.get(state.placedIds['forge'])?.state === 'built') {
    ordered.add('forge');
    state.forgeBuiltDay = Math.floor(w.tick / TICKS_PER_DAY) + 1;
    const corners = [0, 2, 6, 8].map((i) => buildings.get(state.placedIds['forge']!)!.footprint[i]!);
    command(w, { type: 'SetTraffic', tiles: corners, mode: 'normal' });
    if (armingSquad(state)) {
      // F-17h: the three soldiers' mail, shields and swords are the forge's only orders, ahead of
      // all routine work, until every piece is forged. Tools and export goods follow (checkEconomy).
      for (const recipeId of SQUAD_KIT) {
        command(w, { type: 'AddWorkOrder', workshopId: state.placedIds['forge'],
          order: { recipeId, mode: 'maintain', threshold: SQUAD_SIZE, materialFilter: 'iron', priority: KIT_FIRST } });
      }
      // T-544: then their helms and greaves, so they are armed in metal and hunt wolves and bears.
      for (const recipeId of HUNT_KIT) {
        command(w, { type: 'AddWorkOrder', workshopId: state.placedIds['forge'],
          order: { recipeId, mode: 'maintain', threshold: SQUAD_SIZE, materialFilter: 'iron', priority: ROUTINE } });
      }
    } else {
      // Replace tools first, then equip the squad before producing export goods.
      command(w, { type: 'AddWorkOrder', workshopId: state.placedIds['forge'],
        order: { recipeId: 'forge_pick', mode: 'once', remaining: 2, materialFilter: 'iron', priority: ROUTINE } });
      for (const recipeId of SQUAD_KIT) {
        command(w, { type: 'AddWorkOrder', workshopId: state.placedIds['forge'],
          order: { recipeId, mode: 'maintain', threshold: SQUAD_SIZE, materialFilter: 'iron', priority: ROUTINE } });
      }
    }
  }
}

export function designateSmoothTiles(w: TestWorld, tiles: readonly number[], priority: number = ROUTINE): void {
  const terrain = w.readers.of<TerrainReader>('03');
  const candidateTiles = new Set<number>(tiles);
  for (const t of tiles) {
    for (let dy = -1; dy <= 1; dy += 1) {
      for (let dx = -1; dx <= 1; dx += 1) {
        if (dx === 0 && dy === 0) continue;
        const n = w.map.offset(t, dx, dy, 0);
        if (n >= 0 && w.map.kindAt(n) === TileKind.Wall) {
          candidateTiles.add(n);
        }
      }
    }
  }
  const smoothTiles: number[] = [];
  const mats = w.game.registry.table<{ id: string; class: string }>('materials');
  for (const t of candidateTiles) {
    const k = w.map.kindAt(t);
    if ((k === TileKind.Wall || k === TileKind.Floor) &&
        !w.map.hasFlag(t, TileFlag.Constructed) &&
        !w.map.hasFlag(t, TileFlag.Smoothed) && terrain.designationAt(t) === null) {
      const m = w.map.materialAt(t);
      if (mats.byIndex(m)?.class === 'stone') {
        smoothTiles.push(t);
      }
    }
  }
  if (smoothTiles.length > 0) {
    command(w, { type: 'Designate', kind: 'smooth', priority, tiles: smoothTiles });
  }
}

/** The tiles and the walls around them (the eight neighbours), as a room's border counts them. */
export function withBorderWalls(w: TestWorld, tiles: readonly number[]): number[] {
  const borders = new Set(tiles);
  for (const t of tiles) for (let dy = -1; dy <= 1; dy += 1) for (let dx = -1; dx <= 1; dx += 1) {
    const n = w.map.offset(t, dx, dy, 0);
    if (n >= 0 && w.map.kindAt(n) === TileKind.Wall) borders.add(n);
  }
  return [...borders];
}

/** Designates for engraving the smoothed, unengraved tiles of `tiles` and the walls around them that have no designation. */
export function designateEngraveTiles(w: TestWorld, tiles: readonly number[], priority: number = ROUTINE): void {
  const terrain = w.readers.of<TerrainReader>('03');
  const engrave = withBorderWalls(w, tiles).filter((t) => w.map.hasFlag(t, TileFlag.Smoothed) && !w.map.hasFlag(t, TileFlag.Engraved) && !terrain.designationAt(t));
  if (engrave.length) command(w, { type: 'Designate', kind: 'engrave', tiles: engrave, priority });
}

/**
 * T-488: a hearth, table or chair of the halls that is gone (a miserable dwarf breaks the nearest
 * poor chair or table, 15 � Sulks) is placed again where it stood, as a player replaces it; the
 * builders bring a new one from stock. In `three-years-p2-7` (master 37da07a4) sulks of year 3
 * broke the dining hall's table and all four chairs and the 68-dwarf fortress ended without one.
 */
export function keepHallFurniture(w: TestWorld, state: FortressState): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;
  for (const { type, origin, priority } of state.hallFurniture ?? []) {
    if (buildings.at(origin) !== 0 || buildings.ghost(type, origin, 0).reason !== null) continue;
    if (!command(w, { type: 'PlaceBuilding', buildingType: type, origin, orientation: 0, materialChoice: 0, priority }).ok) continue;
    if (type === 'hearth') state.hearthBuildingId = bSystem.lastPlacedBuilding;
  }
}

export function checkFortressRooms(w: TestWorld, state: FortressState): void {
  noteRoomsPopulation(w, state);
  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const { cx, cy } = state;

  // Finish the shelter and its supply workshops before assigning cosmetic stone work.
  const foundationReady = buildings.get(state.hearthBuildingId)?.state === 'built' &&
    ['still', 'kitchen', 'wood_furnace', 'smelter'].every(type => buildings.get(state.placedIds[type] ?? 0)?.state === 'built');
  const smooth = (tiles: readonly number[]): void => { if (foundationReady) designateSmoothTiles(w, tiles, ROUTINE); };

  // 1. Hearth Hall setup: reaches Tier 2 Decent (score >= 60)
  if (!state.hearthHallSetup && state.hearthHallTiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
    const doorOrigin = w.index(cx + 7, cy + 6, state.hallZ);
    if (w.map.kindAt(doorOrigin) === TileKind.Floor) {
      state.hearthHallSetup = true;
      // Hearth in center
      const hearthOrigin = w.index(cx + 10, cy + 6, state.hallZ);
      const rHearth = command(w, { type: 'PlaceBuilding', buildingType: 'hearth', origin: hearthOrigin, orientation: 0, materialChoice: 0, priority: BUILD - 1 });
      if (rHearth.ok) state.hearthBuildingId = bSystem.lastPlacedBuilding;
      (state.hallFurniture ??= []).push({ type: 'hearth', origin: hearthOrigin, priority: BUILD - 1 });

      // Chairs for hearth-side sitting (all passable)
      const c1 = w.index(cx + 9, cy + 6, state.hallZ);
      const c2 = w.index(cx + 11, cy + 6, state.hallZ);
      const c3 = w.index(cx + 10, cy + 5, state.hallZ);
      const c4 = w.index(cx + 10, cy + 7, state.hallZ);
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c1, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c2, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c3, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c4, orientation: 0, materialChoice: 0, priority: BUILD });
      for (const origin of [c1, c2, c3, c4]) state.hallFurniture.push({ type: 'chair', origin, priority: BUILD });

      // Create zones
      command(w, { type: 'CreateZone', zoneType: 'hearth_hall', tiles: state.hearthHallTiles });
      command(w, { type: 'CreateZone', zoneType: 'meeting_area', tiles: state.hearthHallTiles });

      // Smooth floors and bordering walls at the default priority (exclude hearth origin)
      smooth(state.hearthHallTiles.filter((t) => t !== hearthOrigin));
    }
  }

  // 2. Dining Hall setup
  const kitchenBuilt = buildings.get(state.placedIds['kitchen']!)?.state === 'built';
  // T-683: once the kitchen stands, the dining hall's last digs go a step before the routine mining. At
  // ROUTINE they waited behind nearer digs of the same priority, and then behind the miners' picks, for the
  // whole run (three-years-p2-4 at shift 0: five tiles from day 1 to the end, and no dining hall).
  if (!state.diningHallSetup && kitchenBuilt) {
    const left = state.diningHallTiles.filter((t) => w.map.designationAt(t) !== 0 && w.map.designationPriorityAt(t) >= ROUTINE);
    if (left.length > 0) command(w, { type: 'SetDesignationPriority', tiles: left, priority: ROUTINE - 1 });
  }
  if (!state.diningHallSetup && kitchenBuilt && state.diningHallTiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
    const doorOrigin = w.index(cx + 5, cy + 6, state.hallZ);
    if (w.map.kindAt(doorOrigin) === TileKind.Floor) {
      state.diningHallSetup = true;
      // Tables and chairs
      const t1 = w.index(cx + 2, cy + 5, state.hallZ);
      const c1 = w.index(cx + 1, cy + 5, state.hallZ);
      const c2 = w.index(cx + 3, cy + 5, state.hallZ);
      const t2 = w.index(cx + 2, cy + 7, state.hallZ);
      const c3 = w.index(cx + 1, cy + 7, state.hallZ);
      const c4 = w.index(cx + 3, cy + 7, state.hallZ);
      command(w, { type: 'PlaceBuilding', buildingType: 'table', origin: t1, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c1, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c2, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'table', origin: t2, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c3, orientation: 0, materialChoice: 0, priority: BUILD });
      command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: c4, orientation: 0, materialChoice: 0, priority: BUILD });
      for (const [type, origin] of [['table', t1], ['chair', c1], ['chair', c2], ['table', t2], ['chair', c3], ['chair', c4]] as const) {
        (state.hallFurniture ??= []).push({ type, origin, priority: BUILD });
      }

      // Create dining_hall zone
      command(w, { type: 'CreateZone', zoneType: 'dining_hall', tiles: state.diningHallTiles });

      // Create underground drink stockpile beside dining hall (cx - 3..cx - 1, cy + 4..cy + 5)
      const ugDrinkTiles: number[] = [];
      for (let y = cy + 4; y <= cy + 5; y += 1) {
        for (let x = cx - 3; x <= cx - 1; x += 1) {
          const t = w.index(x, y, state.hallZ);
          if (w.map.kindAt(t) === TileKind.Floor && buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('stockpile', t)) {
            ugDrinkTiles.push(t);
          }
        }
      }
      if (ugDrinkTiles.length > 0) {
        const rD = command(w, { type: 'CreateZone', zoneType: 'stockpile', tiles: ugDrinkTiles });
        if (rD.ok) {
          const zid = bSystem.lastCreatedZone;
          command(w, { type: 'SetStockpileFilter', zoneId: zid, filter: 'drink' });
          command(w, { type: 'SetStockpilePriority', zoneId: zid, priority: ROUTINE });
          command(w, { type: 'SetStockpileContainers', zoneId: zid, wants: { barrel: Math.ceil(ugDrinkTiles.length / 3) } });
        }
      }

      smooth(state.diningHallTiles);
    }
  }

  keepHallFurniture(w, state);

  if (!state.economy.phases.has('pantry') && state.pantryTiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
    // Whatever the fortress has zoned there meanwhile keeps its tiles: the pantry takes the rest.
    const free = state.pantryTiles.filter((t) => buildings.zoneAt(t) === 0);
    const result = command(w, { type: 'CreateZone', zoneType: 'stockpile', tiles: free });
    if (result.ok) {
      const id = bSystem.lastCreatedZone;
      command(w, { type: 'SetStockpileFilter', zoneId: id, filter: 'food' });
      command(w, { type: 'SetStockpilePriority', zoneId: id, priority: ROUTINE });
      state.economy.phases.add('pantry');
    }
  }

  // 3. Bedrooms setup
  for (const bp of state.bedroomPlans) {
    if (bp.designated && !bp.setup && bp.tiles.length > 0 && bp.tiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
      const doorOrigin = w.index(bp.doorX, bp.doorY, state.hallZ);
      if (w.map.kindAt(doorOrigin) !== TileKind.Floor) continue;
      bp.setup = true;
      bp.setupDay = Math.floor(w.tick / TICKS_PER_DAY);

      // Bed: of wood, or of stone once the wood is gone (T-890)
      const bedOrigin = w.index(bp.bedX, bp.bedY, state.hallZ);
      command(w, { type: 'PlaceBuilding', buildingType: bedType(w, state), origin: bedOrigin, orientation: 0, materialChoice: 0, priority: BUILD });

      // Thane's suite fine furniture (table, chair)
      if (bp.isThane) {
        if (bp.tableX !== undefined && bp.tableY !== undefined) {
          command(w, { type: 'PlaceBuilding', buildingType: 'table', origin: w.index(bp.tableX, bp.tableY, state.hallZ), orientation: 0, materialChoice: 0, priority: BUILD });
        }
        if (bp.chairX !== undefined && bp.chairY !== undefined) {
          command(w, { type: 'PlaceBuilding', buildingType: 'chair', origin: w.index(bp.chairX, bp.chairY, state.hallZ), orientation: 0, materialChoice: 0, priority: BUILD });
        }
      }

      // Do not place doors at bedroom entrances to prevent creature collision blocks
      // Smooth room floors and walls at the default priority (score >= 60 guarantees tier >= 2 Decent)

      // Zone: the room across the corridor from the Thane's suite is the hospital, with its chest.
      if (bp.id === HOSPITAL_ROOM) {
        command(w, { type: 'PlaceBuilding', buildingType: 'chest', origin: w.index(bp.bedX, bp.bedY + 1, state.hallZ), orientation: 0, materialChoice: 0, priority: BUILD });
        state.hospitalSetup = command(w, { type: 'CreateZone', zoneType: 'hospital', tiles: bp.tiles }).ok;
      } else command(w, { type: 'CreateZone', zoneType: 'bedroom', tiles: bp.tiles });

      // Smooth room floors and walls at the default priority
      smooth(bp.tiles);
    }
  }

  if (foundationReady && !state.economy.phases.has('room finishing')) {
    state.economy.phases.add('room finishing');
    smooth(state.hearthHallTiles.filter(t => t !== w.index(cx + 10, cy + 6, state.hallZ)));
    smooth(state.diningHallTiles);
    for (const bp of state.bedroomPlans) if (bp.setup) smooth(bp.tiles);
  }

  // 4. Dynamic bedroom expansion: keep bedrooms ahead of living population
  const livingPop = w.game.world.entities.with(C.Labors).filter((id) => w.game.world.entities.get(id, C.Creature)?.faction === 'fortress').length;
  const designatedCount = state.bedroomPlans.filter((bp) => bp.designated).length;
  if (livingPop + 2 > designatedCount) {
    const nextToDesignate = state.bedroomPlans.filter((bp) => !bp.designated).slice(0, livingPop + 2 - designatedCount);
    if (nextToDesignate.length > 0) {
      const digTiles: number[] = [];
      for (const bp of nextToDesignate) {
        bp.designated = true;
        digTiles.push(w.index(bp.doorX, bp.doorY, state.hallZ));
        digTiles.push(...bp.tiles);
      }
      // T-156: only rock is designated. A tile of the plan already open (a mine drift or a corridor
      // through it) fails 03's dig precondition, and with it the whole designation.
      const rock = digTiles.filter((t) => w.map.kindAt(t) === TileKind.Wall && !opensToHillside(w, t));
      if (rock.length > 0) command(w, { type: 'Designate', kind: 'dig', priority: ROUTINE, tiles: rock });
    }
  }
  keepDormitories(w, state, livingPop);
  keepStoneBeds(w, state);
  keepMasonStone(w, state);
  keepTheDead(w, state);
  keepWaterInside(w, state);
}

/**
 * T-571: when the bedroom plans are spent and the fortress outgrows them, a player digs a
 * dormitory and fills it with beds: a dwarf on the floor rests less than one in a bed and thinks worse
 * of it (10 § Sleeping), and by the third year two dwarves in five have no room of their own. Each
 * dormitory is a block of rock beside a dug corridor or drift of the hall level; once dug, a bed goes
 * on each of its tiles while a dwarf is without one. The carpenter's bed order counts them
 * (three_years_economy.ts, `bedPlaces`).
 */
export function keepDormitories(w: TestWorld, state: FortressState, livingPop: number): void {
  const dorms = state.dormitories ?? (state.dormitories = []);
  if (state.bedroomPlans.some((bp) => !bp.designated)) return;
  const places = state.bedroomPlans.length + dorms.reduce((n, d) => n + d.tiles.length, 0) + (state.strong?.quarters?.tiles.length ?? 0);
  if (livingPop + 2 > places) {
    const tiles = dormitorySite(w, state);
    if (tiles !== null) {
      dorms.push({ tiles, beds: [] });
      command(w, { type: 'Designate', kind: 'dig', priority: ROUTINE, tiles });
    }
  }
  const buildings = w.readers.of<BuildingsReader>('14');
  let wanted = livingPop + 1 - buildings.byTag('sleep').length;
  for (const dorm of dorms) {
    if (wanted <= 0) break;
    if (!dorm.tiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
      // A designation lost before it was dug is asked for again.
      const rock = dorm.tiles.filter((t) => w.map.kindAt(t) === TileKind.Wall && w.map.designationAt(t) === 0);
      if (rock.length > 0) command(w, { type: 'Designate', kind: 'dig', priority: ROUTINE, tiles: rock });
      continue;
    }
    for (const t of dorm.tiles) {
      if (wanted <= 0) break;
      if (dorm.beds.includes(t) || buildings.at(t) !== 0) continue;
      // A tile something else has taken meanwhile (a boulder left by a cave-in, a pile) is passed over.
      if (command(w, { type: 'PlaceBuilding', buildingType: bedType(w, state), origin: t, orientation: 0, materialChoice: 0, priority: ROUTINE }, ['bad_placement', 'not_discovered']).ok) {
        dorm.beds.push(t);
        wanted -= 1;
      }
    }
  }
}

/**
 * T-890: the timber plan's trees standing below which, with no log in stock, the wood is gone: half
 * the batch the script designates at a time (three_years_economy.ts, `TIMBER_BATCH`).
 */
export const STONE_BEDS_TIMBER = 4;

/**
 * T-1354: the days with no log in stock, while a wooden bed waits at a bedroom or a dormitory, after
 * which the script beds the fortress in stone though trees still stand: a season.
 */
export const STONE_BEDS_DROUGHT_DAYS = 28;

/**
 * T-890: true once the fortress's wood is gone: no log in stock and fewer than STONE_BEDS_TIMBER
 * trees of the timber plan standing. Felling and fire take the plan's trees and a sapling takes
 * years to grow (07), so the answer is kept (the `stone beds` phase). In `three-years-p4-4` at
 * shift 50 fires burnt more than half the plan's 171 trees in Year 1, the last stood until day 153,
 * and the carpenter's bed order waited on a log for the rest of the run: the fortress grew to 37
 * with five beds and ended Year 3 with four bedrooms.
 * T-1354: or once no log has been in stock for STONE_BEDS_DROUGHT_DAYS while a wooden bed waits for
 * one, as a player whose carpenter has waited a season puts the mason on the beds. In
 * `three-years-p4-6` at shift 50 the founding woodcutter, who held the only axe, fell in a raid on
 * day 65 and the raiders took his axe; the forge's came on day 150 to dwarves who took their other
 * work first, wolves killed both, and their axes lay a month where they fell. The fortress had no
 * log for most of days 78 to 150 and 210 to 285 with 150 trees standing, the few felled
 * went to the charcoal kiln, and the fortress slept 13 to 23 dwarves in six beds from day 85 to the
 * end: five bedrooms of seven.
 */
export function woodGone(w: TestWorld, state: FortressState): boolean {
  const { phases } = state.economy;
  if (phases.has('stone beds')) return true;
  if (w.readers.of<ItemsReader>('13').available('log') > 0) {
    state.economy.logSeenTick = w.tick;
    return false;
  }
  const seen = state.economy.logSeenTick ??= w.tick;
  // T-894: the trees the script fells beyond its plan count as the plan's do.
  const standing = state.timberTiles.filter((t) => w.map.kindAt(t) === TileKind.Tree).length;
  const drought = w.tick - seen >= STONE_BEDS_DROUGHT_DAYS * TICKS_PER_DAY && woodenBedsWaiting(w, state);
  if (!drought && (standing >= STONE_BEDS_TIMBER || standing + treesBeyondPlan(w, state).length >= STONE_BEDS_TIMBER)) return false;
  phases.add('stone beds');
  return true;
}

/** T-890: the tiles of the script's bed sites: each set-up bedroom's (the hospital's too) and each dormitory bed's. */
function bedSites(w: TestWorld, state: FortressState): number[] {
  return [
    ...state.bedroomPlans.filter((bp) => bp.setup).map((bp) => w.index(bp.bedX, bp.bedY, state.hallZ)),
    ...(state.dormitories ?? []).flatMap((d) => d.beds),
  ];
}

/** T-1354: whether a wooden bed placed at one of the script's bed sites still waits to be built. */
function woodenBedsWaiting(w: TestWorld, state: FortressState): boolean {
  const buildings = w.readers.of<BuildingsReader>('14');
  return bedSites(w, state).some((t) => { const b = buildings.get(buildings.at(t)); return b?.typeId === 'bed' && b.state === 'planned'; });
}

/**
 * T-894: the trees standing beyond the timber plan that the script fells once the plan runs low
 * (three_years_economy.ts, the timber batch), nearest the gate stair first: every surface tree the
 * dwarves at the wagon can reach on a tile beside it (`surfaceTree`), not of the plan. The plan is
 * fixed at the opening, and in `three-years-p4-4` at shift 50 fire and the axe took all of it by
 * day 153 while some 80 trees stood elsewhere: the fortress had no log for the rest of the run, so
 * no barrel and no drink. Where ambushes are possible (from peril 1, 18) the axe goes no farther
 * from the gate than the plan sent it (the Chebyshev distance of the plan's farthest tree), since
 * a dwarf caught far out when an ambush springs is cut down on the way in (T-580). Trees regrown on
 * the cleared road count as any other: the caravan's way is the better for their felling.
 */
export function treesBeyondPlan(w: TestWorld, state: FortressState): number[] {
  const map = w.map;
  const gx = state.cx + 6, gy = state.cy + 6;
  const plan = new Set(state.timberTiles);
  const out: number[] = [];
  for (let y = 1; y < map.h - 1; y += 1) for (let x = 1; x < map.w - 1; x += 1) {
    const t = surfaceTree(w, x, y, state.z);
    if (t >= 0 && !plan.has(t) && (map.zOf(t) !== state.z || treeInReach(w, t))) out.push(t);
  }
  if (out.length === 0) return out;
  const far = (t: number): number => Math.max(Math.abs(map.xOf(t) - gx), Math.abs(map.yOf(t) - gy));
  const reach = ambushFromDay(w) === null ? Infinity : Math.max(0, ...state.timberTiles.map(far));
  return out.filter((t) => far(t) <= reach).sort((a, b) => far(a) - far(b) || a - b);
}

/** T-890: the bed the script places in a bedroom or a dormitory: of wood, or of stone once the wood is gone. */
export function bedType(w: TestWorld, state: FortressState): 'bed' | 'stone_bed' {
  return woodGone(w, state) ? 'stone_bed' : 'bed';
}

/**
 * T-890: once the wood is gone a player beds the fortress in stone: each wooden bed still waiting
 * for its bed in a bedroom (the hospital's too) or a dormitory is cancelled and a stone bed placed in
 * its stead, at its priority, and the mason makes them, stuffed with straw (`make_stone_bed_straw`;
 * 14 § Beds: a stone bed rests at 95 against a wooden bed's 100), first among his orders. The
 * carpenter's bed order is dropped (three_years_economy.ts). A wooden bed already brought to its
 * site is left to be built.
 */
export function keepStoneBeds(w: TestWorld, state: FortressState): void {
  if (!woodGone(w, state)) return;
  const buildings = w.readers.of<BuildingsReader>('14');
  for (const t of bedSites(w, state)) {
    const id = buildings.at(t);
    const b = id === 0 ? undefined : buildings.get(id);
    if (b?.typeId !== 'bed' || b.state !== 'planned') continue;
    const priority = (b.settings['priority'] as number | undefined) ?? ROUTINE;
    if (!command(w, { type: 'CancelBuilding', buildingId: id }).ok) continue;
    command(w, { type: 'PlaceBuilding', buildingType: 'stone_bed', origin: t, orientation: 0, materialChoice: 0, priority }, ['bad_placement', 'not_discovered']);
  }
  const mason = state.placedIds['mason'] ?? 0;
  if (buildings.get(mason)?.state !== 'built') return;
  const ent = w.game.world.entities;
  const stoneBed = w.game.registry.table('items').index('stone_bed');
  let loose = 0;
  for (const id of ent.with(C.Item)) {
    const it = ent.get(id, C.Item)!;
    if (it.type === stoneBed && (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed)) === 0) loose += it.count;
  }
  const recipe = w.game.registry.table('recipes').index('make_stone_bed_straw');
  const onOrder = (ent.get(mason, C.Workshop)?.orders ?? []).filter((o) => o.recipe === recipe).reduce((n, o) => n + o.remaining, 0);
  const waiting = buildings.byType('stone_bed').filter((id) => buildings.get(id)?.state === 'planned').length;
  const short = waiting - loose - onOrder;
  if (short <= 0) return;
  if (command(w, { type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_stone_bed_straw', mode: 'once', remaining: short, priority: ROUTINE } }).ok) {
    const last = (ent.get(mason, C.Workshop)?.orders.length ?? 1) - 1;
    if (last > 0) command(w, { type: 'ReorderWorkOrder', workshopId: mason, from: last, to: 0 });
  }
}

/**
 * T-571: the dormitory's rock, `DORMITORY_W` by `DORMITORY_H` either way round on the hall level,
 * nearest the stair's foot, reached from the south corridor below it: every tile undug, undesignated, dry rock that opens to no hillside and
 * belongs to no plan of the script, every tile around it rock or a dug tile of no zone that the
 * halls reach (a corridor, a mine drift), and at least one of those beside a side. Null when the
 * level has no such block.
 */
export function dormitorySite(w: TestWorld, state: FortressState): number[] | null {
  return hallBlockSite(w, state, DORMITORY_W, DORMITORY_H);
}

/**
 * T-582: a block of rock `width` by `height`, either way round, chosen as `dormitorySite` chooses a
 * dormitory's; T-619: nearest `near` (where the block's centre is measured to) when given, else the
 * stair's foot, and entered through the room of zone `through` as through a corridor when given.
 * T-1215: on level `z` (the hall level unless given), and with `solid`, only over rock (no tile below
 * it open, so a block dug below the halls never opens into a cavern or a room under it).
 */
export function hallBlockSite(w: TestWorld, state: FortressState, width: number, height: number, near?: { readonly x: number; readonly y: number }, through = 0,
  z = state.hallZ, solid = false): number[] | null {
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const hallLabel = w.readers.pathing.labelOf(behindTheLine(w, state), 'walker');
  const planned = new Set<number>([...state.economy.workings, ...(state.dormitories ?? []).flatMap((d) => d.tiles),
    ...state.bedroomPlans.flatMap((bp) => [...bp.tiles, w.index(bp.doorX, bp.doorY, z)]), ...(state.economy.larder?.tiles ?? []),
    ...(state.economy.larder?.drinkTiles ?? []), ...(state.economy.workHall?.tiles ?? []), ...(state.burial?.tombs ?? []).flatMap((t) => t.tiles),
    ...(state.strong?.barracks?.tiles ?? []), ...(state.strong?.quarters?.tiles ?? []), ...(state.economy.seedStore?.tiles ?? [])]);
  const rock = (t: number): boolean => map.kindAt(t) === TileKind.Wall && !map.hasFlag(t, TileFlag.Constructed) &&
    map.fluidLevelAt(t) === 0 && map.designationAt(t) === 0 && !planned.has(t) && !isKeptOff(w, t);
  const corridor = (t: number): boolean => map.kindAt(t) === TileKind.Floor && (buildings.zoneAt(t) === 0 || (through !== 0 && buildings.zoneAt(t) === through)) &&
    w.readers.pathing.labelOf(t, 'walker') === hallLabel;
  let best: number[] | null = null, bestDistance = Infinity;
  for (const [rw, rh] of [[width, height], [height, width]] as const) {
    for (let y0 = 2; y0 + rh <= map.h - 2; y0 += 1) for (let x0 = 2; x0 + rw <= map.w - 2; x0 += 1) {
      const distance = Math.abs(x0 + rw / 2 - (near?.x ?? state.cx + 6)) + Math.abs(y0 + rh / 2 - (near?.y ?? state.cy + 6));
      if (distance >= bestDistance) continue;
      const tiles: number[] = [];
      let ok = true;
      for (let y = y0; ok && y < y0 + rh; y += 1) for (let x = x0; ok && x < x0 + rw; x += 1) {
        const t = w.index(x, y, z);
        ok = rock(t) && !opensToHillside(w, t) && (!solid || (z > 0 && map.kindAt(w.index(x, y, z - 1)) === TileKind.Wall));
        tiles.push(t);
      }
      if (!ok) continue;
      let entries = 0;
      for (let y = y0 - 1; ok && y <= y0 + rh; y += 1) for (let x = x0 - 1; ok && x <= x0 + rw; x += 1) {
        if (x >= x0 && x < x0 + rw && y >= y0 && y < y0 + rh) continue;
        const t = w.index(x, y, z);
        const side = (x >= x0 && x < x0 + rw) || (y >= y0 && y < y0 + rh);
        if (corridor(t)) entries += side ? 1 : 0;
        else ok = map.kindAt(t) === TileKind.Wall && map.fluidLevelAt(t) === 0;
      }
      if (ok && entries > 0) { best = tiles; bestDistance = distance; }
    }
  }
  return best;
}

/**
 * T-582: the fortress buries its dead, as a player does. A body left unburied gives every dwarf the
 * standing `unburied_dead` (15 § Grief) and holds the hall spirit under what immigration asks
 * (21); the script made no coffin, and every body lay where it fell to the end of the run. Once a
 * dwarf has died the script digs a tomb off a corridor of the hall level, a step ahead of routine
 * work, and keeps a free coffin ahead of the unburied dead: placed in the tomb, made at the mason's
 * of stone (or at the carpenter's of wood when no stone is free) when none is in stock, and 14's
 * `bury` job, a step ahead of routine hauling, carries the body there. A dead dwarf with no intact body (rotted to a skeleton, or gone) gets a memorial slab
 * that names it, placed in the tomb (14 § Burial), whichever comes first.
 */
export function keepTheDead(w: TestWorld, state: FortressState): void {
  const day = Math.floor(w.tick / TICKS_PER_DAY);
  const burial = state.burial ??= { day: -1, eventsRead: 0, dead: [], tombs: [], memorials: [] };
  if (burial.day === day) return;
  burial.day = day;
  const events = w.allEvents();
  const dwarf = w.game.registry.table('creatures').index('dwarf');
  for (; burial.eventsRead < events.length; burial.eventsRead += 1) {
    const e = events[burial.eventsRead]!;
    if (e.type === 'CreatureDied' && e['species'] === dwarf) burial.dead.push(e['id'] as number);
  }
  if (burial.dead.length === 0) return;
  const ent = w.game.world.entities;
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;

  // The tombs: dug, then zoned once every tile is open.
  for (const tomb of burial.tombs) {
    if (tomb.zoneId !== 0) continue;
    if (!tomb.tiles.every((t) => map.kindAt(t) === TileKind.Floor)) {
      // A designation lost before it was dug is asked for again.
      const rock = tomb.tiles.filter((t) => map.kindAt(t) === TileKind.Wall && map.designationAt(t) === 0);
      if (rock.length > 0) command(w, { type: 'Designate', kind: 'dig', priority: ROUTINE - 1, tiles: rock });
      continue;
    }
    const free = tomb.tiles.filter((t) => buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('tomb', t));
    if (free.length > 0 && command(w, { type: 'CreateZone', zoneType: 'tomb', tiles: free }).ok) tomb.zoneId = bSystem.lastCreatedZone;
  }
  const site = (): number => {
    for (const tomb of burial.tombs) {
      if (tomb.zoneId === 0) continue;
      const t = tombSite(w, state, tomb.tiles);
      if (t >= 0) return t;
    }
    return -1;
  };

  // The unburied bodies, and the coffins standing or placed for them, with one more ahead.
  let bodies = 0;
  for (const id of ent.with(C.Corpse, C.Item)) {
    const corpse = ent.get(id, C.Corpse)!;
    if (corpse.dwarfName !== null && corpse.memorialized !== true) bodies += 1;
  }
  const coffins = buildings.byType('coffin');
  const placed = coffins.filter((id) => buildings.get(id)?.state !== 'built').length;
  const free = buildings.freeCoffins().length;
  let wanted = bodies + 1 - free - placed;
  for (let t = wanted > 0 ? site() : -1; wanted > 0 && t >= 0; t = site()) {
    if (buildings.ghost('coffin', t, 0).reason !== null) break;
    if (!command(w, { type: 'PlaceBuilding', buildingType: 'coffin', origin: t, orientation: 0, materialChoice: 0, priority: ROUTINE }).ok) break;
    wanted -= 1;
  }
  // A body waiting for its hauler goes a step ahead of routine hauling, with the food chain: on
  // `three-years-p4-1` the first coffin stood on day 184 and the body, at the stair's foot, was
  // carried to it on day 194. The tomb is dug a step ahead too.
  const jobs = w.readers.of<JobsReader>('11');
  for (const job of jobs.list('open')) {
    if (jobs.typeOf(job.id) === 'bury' && job.priority > ROUTINE - 1) command(w, { type: 'SetJobPriority', jobId: job.id, priority: ROUTINE - 1 });
  }
  // Every tomb full (or none yet): another is dug, one at a time.
  if (wanted > 0 && burial.tombs.every((tomb) => tomb.zoneId !== 0)) {
    const tiles = hallBlockSite(w, state, TOMB_W, TOMB_H);
    if (tiles !== null) {
      burial.tombs.push({ tiles, zoneId: 0 });
      command(w, { type: 'Designate', kind: 'dig', priority: ROUTINE - 1, tiles });
    }
  }

  // The coffins still to make: those the free ones fall short of, less those in stock and on order.
  const types = w.game.registry.table('items');
  const recipes = w.game.registry.table('recipes');
  const coffin = types.index('coffin'), slab = types.index('memorial_slab');
  let loose = 0;
  const slabs: number[] = [];
  for (const id of ent.with(C.Item)) {
    const it = ent.get(id, C.Item)!;
    if ((it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Installed)) !== 0) continue;
    if (it.type === coffin) loose += it.count;
    else if (it.type === slab && it.memorialDwarfId !== undefined) slabs.push(it.memorialDwarfId);
  }
  const shops = ['mason', 'carpenter'].map((key) => state.placedIds[key] ?? 0).filter((id) => buildings.get(id)?.state === 'built');
  const coffinRecipes = new Set([recipes.index('make_coffin_stone'), recipes.index('make_coffin_wood')]);
  const slabRecipe = recipes.index('make_memorial_slab');
  let onOrder = 0;
  const named = new Set<number>(slabs);
  for (const id of shops) {
    const orders = ent.get(id, C.Workshop)?.orders ?? [];
    // A slab ordered for a dwarf since buried in a coffin is no longer wanted.
    for (let i = orders.length - 1; i >= 0; i -= 1) {
      const o = orders[i]!;
      if (o.recipe === slabRecipe && o.memorialDwarfId !== undefined && !buildings.memorialEligible(o.memorialDwarfId)) command(w, { type: 'RemoveWorkOrder', workshopId: id, index: i });
    }
    for (const o of ent.get(id, C.Workshop)?.orders ?? []) {
      if (coffinRecipes.has(o.recipe)) onOrder += o.remaining;
      if (o.recipe === slabRecipe && o.memorialDwarfId !== undefined) named.add(o.memorialDwarfId);
    }
  }
  const short = bodies + 1 - free - loose - onOrder;
  const first = (workshopId: number): void => {
    const last = (ent.get(workshopId, C.Workshop)?.orders.length ?? 1) - 1;
    if (last > 0) command(w, { type: 'ReorderWorkOrder', workshopId, from: last, to: 0 });
  };
  const mason = state.placedIds['mason'] ?? 0, carpenter = state.placedIds['carpenter'] ?? 0;
  const masonBuilt = buildings.get(mason)?.state === 'built', carpenterBuilt = buildings.get(carpenter)?.state === 'built';
  const items = w.readers.of<ItemsReader>('13');
  if (short > 0 && (masonBuilt || carpenterBuilt)) {
    // T-902: of stone when the mason can reach two stones: three lay shut in under furniture on
    // `three-years-p4-2` and were counted in stock, and the coffins waited at the mason for months.
    // The reach is read only while no alert is up: under one the surface stockpile's stone is behind
    // the locked gate, and coffins sent to the carpenter in a raid's alert cost the defence seeds
    // six raids of 64 turned back (each the first place its timeline parted), and gained none.
    const calm = w.game.world.fortress.alert === 'calm';
    const stone = masonBuilt && ((calm ? stoneInReach(w, mason) : items.available('raw_stone')) >= 2 || !carpenterBuilt || items.available('log') < 2);
    // T-902: the journal says when the reach, not the stock, sent the coffins to the carpenter.
    if (!stone && masonBuilt && items.available('raw_stone') >= 2) note('three_years_mason', { day: day + 1, coffinsOfWood: short, stock: items.available('raw_stone') });
    const shop = stone ? mason : carpenter;
    command(w, { type: 'AddWorkOrder', workshopId: shop, order: { recipeId: stone ? 'make_coffin_stone' : 'make_coffin_wood', mode: 'once', remaining: short, priority: ROUTINE } });
    first(shop);
  }

  // A memorial slab for each dead dwarf with no intact body, ordered once and placed in a tomb.
  if (masonBuilt) {
    for (const id of burial.dead) {
      if (named.has(id) || !buildings.memorialEligible(id)) continue;
      command(w, { type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_memorial_slab', mode: 'once', remaining: 1, priority: ROUTINE, memorialDwarfId: id } });
      first(mason);
      named.add(id);
      if (!burial.memorials.includes(id)) burial.memorials.push(id);
    }
  }
  let unplaced = slabs.filter((id) => buildings.memorialEligible(id)).length - buildings.byType('memorial_slab').filter((id) => buildings.get(id)?.state !== 'built').length;
  for (let t = unplaced > 0 ? site() : -1; unplaced > 0 && t >= 0; t = site()) {
    if (buildings.ghost('memorial_slab', t, 0).reason !== null) break;
    if (!command(w, { type: 'PlaceBuilding', buildingType: 'memorial_slab', origin: t, orientation: 0, materialChoice: 0, priority: ROUTINE }).ok) break;
    unplaced -= 1;
  }
}

/**
 * T-582: the tile of a tomb where the next coffin or slab goes, or -1: the open tile farthest from
 * the corridor whose taking leaves every other open tile of the tomb joined to the corridor, and
 * every coffin and slab beside one of them or the corridor (a coffin blocks the way, 14).
 */
export function tombSite(w: TestWorld, state: FortressState, tiles: readonly number[]): number {
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const hallLabel = w.readers.pathing.labelOf(behindTheLine(w, state), 'walker');
  const inTomb = new Set(tiles);
  const sides = (t: number): number[] => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => map.offset(t, dx!, dy!, 0)).filter((n) => n >= 0);
  const entries = new Set<number>();
  for (const t of tiles) for (const n of sides(t)) if (!inTomb.has(n) && hallLabel !== 0 && w.readers.pathing.labelOf(n, 'walker') === hallLabel) entries.add(n);
  if (entries.size === 0) return -1;
  const open = tiles.filter((t) => map.kindAt(t) === TileKind.Floor && buildings.at(t) === 0);
  const taken = tiles.filter((t) => buildings.at(t) !== 0);
  // Distance of each open tile from the corridor, walking the tomb's open tiles.
  const reach = (without: number): Map<number, number> => {
    const free = new Set(open.filter((t) => t !== without));
    const dist = new Map<number, number>();
    let frontier = [...entries];
    for (let d = 1; frontier.length > 0; d += 1) {
      const next: number[] = [];
      for (const f of frontier) for (const n of sides(f)) if (free.has(n) && !dist.has(n)) { dist.set(n, d); next.push(n); }
      frontier = next;
    }
    return dist;
  };
  // T-982: the groups of the tomb's entries joined to one another through its open tiles (or side
  // by side), without the tile `without`.
  const joined = (without: number): number => {
    const nodes = new Set([...entries, ...open.filter((t) => t !== without)]);
    const seen = new Set<number>();
    let groups = 0;
    for (const e of entries) {
      if (seen.has(e)) continue;
      groups += 1;
      const todo = [e];
      seen.add(e);
      while (todo.length > 0) for (const n of sides(todo.pop()!)) if (nodes.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); }
    }
    return groups;
  };
  const full = reach(-1);
  const through = joined(-1);
  const order = open.filter((t) => full.has(t)).sort((a, b) => full.get(b)! - full.get(a)! || a - b);
  for (const t of order) {
    const dist = reach(t);
    if (open.some((o) => o !== t && !dist.has(o))) continue;
    // T-982: a tomb that is a way through (a dormitory dug off its far side) keeps that way open.
    if (joined(t) > through) continue;
    if ([...taken, t].every((b) => sides(b).some((n) => entries.has(n) || dist.has(n)))) return t;
  }
  return -1;
}

export function checkFortressCaveFarm(w: TestWorld, state: FortressState): void {
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;

  if (state.caveFarmId1 === 0 && state.caveTiles1.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
    const plantable1 = cavePlotTiles(w, state.caveTiles1);
    if (plantable1.length > 0) {
      const c1 = command(w, { type: 'CreateZone', zoneType: 'farm_plot', tiles: plantable1 });
      if (c1.ok) {
        state.caveFarmId1 = bSystem.lastCreatedZone;
        for (const s of [0, 1, 2, 3]) {
          command(w, { type: 'SetPlotCrop', zoneId: state.caveFarmId1, season: s, speciesId: 'dimcap' });
        }
      }
    }
  }
  if (state.caveFarmId2 === 0 && state.caveTiles2.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
    const plantable2 = cavePlotTiles(w, state.caveTiles2);
    if (plantable2.length > 0) {
      const c2 = command(w, { type: 'CreateZone', zoneType: 'farm_plot', tiles: plantable2 });
      if (c2.ok) {
        state.caveFarmId2 = bSystem.lastCreatedZone;
        for (const s of [0, 1, 2, 3]) {
          command(w, { type: 'SetPlotCrop', zoneId: state.caveFarmId2, season: s, speciesId: 'cavewheat' });
        }
      }
    }
  }
}

/** The six gate walls around the entrance stair. */
export function gateWallTiles(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy'> & { z?: number }): TileIndex[] {
  const { cx, cy } = state;
  const z = state.z ?? Z;
  return [
    w.index(cx + 5, cy + 5, z), w.index(cx + 7, cy + 5, z),
    w.index(cx + 5, cy + 6, z), w.index(cx + 7, cy + 6, z),
    w.index(cx + 5, cy + 7, z), w.index(cx + 7, cy + 7, z),
  ];
}

/**
 * T-426: how long a burnt gate wall may stand missing before the T-156 witness counts it (five days).
 * T-874: counted again from each alert while a wall is down, as a broken door's is (T-846): a wall a
 * Gloam charge blew early in a siege late in Year 3 waits for the calm days to put it back.
 */
export const GATE_WALL_REBUILD_TICKS = 5 * TICKS_PER_DAY;

/**
 * Place the gate walls, and place again any that is gone (T-426: a wooden wall burns in a
 * wildfire, 05 § Fire, and a player puts it back). A wall goes where 14's ghost accepts one now
 * (a dwarf or a fallen log on the tile waits for the next look; a sapling or shrub the builder clears), as a player places
 * it; the command is sent only for a tile with no building, so standing walls change nothing.
 */
export function keepGateWalls(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'economy' | 'gateWallLostTick'> & { z?: number }): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const walls = gateWallTiles(w, state);
  const isWall = (t: TileIndex): boolean => buildings.get(buildings.at(t))?.typeId === 'wall';
  if (state.economy.phases.has('gate walls')) {
    if (walls.every((t) => isWall(t) && buildings.get(buildings.at(t))?.state === 'built')) state.gateWallLostTick = 0;
    else if (state.gateWallLostTick === 0 && walls.some((t) => buildings.at(t) === 0)) state.gateWallLostTick = w.tick;
    else if (state.gateWallLostTick !== 0 && w.game.world.fortress.alert !== 'calm') state.gateWallLostTick = w.tick;
  }
  // T-567: a wall placed again goes up ahead of routine work, as the second line's doors do. At
  // routine priority it waited behind the food work a step ahead of it, which never runs out: on
  // seed p2-1 at shift 50 three walls burnt on day 155 stood planned to the end of year 3.
  const priority = state.economy.phases.has('gate walls') ? KIT_FIRST : BUILD;
  for (const origin of walls) {
    if (!buildings.at(origin) && buildings.ghost('wall', origin, 0).reason === null) {
      command(w, { type: 'PlaceBuilding', buildingType: 'wall', origin, orientation: 0, materialChoice: 0, priority });
    }
  }
  if (walls.every(isWall)) state.economy.phases.add('gate walls');
}

/**
 * T-872: the gate's ground, put back where a breaker took it, as a player puts it back before
 * hanging the doors again. A Gloam charge in a sapper's tunnel beside the gatehouse stair (a cube
 * standing on the level under the surface) opens the door tiles and the stair's top, and leaves
 * the stair under them a stair down (03 § Blasting): in the six-year probe of `playtest-1126-p2`
 * the script found the stair open and could not place the south door again. Once the gate has
 * stood, each door tile left open gets a floor; each open level of the stair over a stair gets its
 * stair again (a down stair on top, up/down ones below it, 14 § Constructions); and a level under a
 * stair that leads down to it, which has lost its way up (a stair down, or a floor), is carved to
 * lead up again. Ahead of routine work, as a door put up again is (T-844).
 */
function keepGateGround(w: TestWorld, state: FortressState): void {
  if (!state.economy.phases.has('gate stood')) return;
  const buildings = w.readers.of<BuildingsReader>('14');
  const map = w.map;
  const { cx, cy } = state;
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const place = (type: string, t: number): void => {
    if (map.kindAt(t) !== TileKind.Open || buildings.at(t) !== 0 || buildings.ghost(type, t, 0).reason !== null) return;
    if (command(w, { type: 'PlaceBuilding', buildingType: type, origin: t, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, ['bad_placement']).ok) {
      note('three_years_gate_ground', { day, placed: type, tile: [map.xOf(t), map.yOf(t), map.zOf(t)] });
    }
  };
  for (const y of [cy + 5, cy + 7]) place('floor', w.index(cx + 6, y, state.z));
  const column = (z: number): number => w.index(cx + 6, cy + 6, z);
  const leadsDown = (k: TileKind): boolean => k === TileKind.StairsDown || k === TileKind.StairsUpDown;
  for (let z = state.z; z > state.hallZ; z -= 1) place(z === state.z ? 'stairs_down' : 'stairs_updown', column(z));
  for (let z = state.z - 1; z >= state.hallZ; z -= 1) {
    const t = column(z);
    if (!leadsDown(map.kindAt(column(z + 1))) || map.designationAt(t) !== 0 || map.hasFlag(t, TileFlag.Constructed)) continue;
    const k = map.kindAt(t);
    const kind = k === TileKind.StairsDown ? 'stairs_updown' : k === TileKind.Floor && buildings.at(t) === 0 ? (z === state.hallZ ? 'stairs_up' : 'stairs_updown') : null;
    if (kind !== null && command(w, { type: 'Designate', kind, priority: KIT_FIRST, tiles: [t] }, ['precondition_failed']).ok) {
      note('three_years_gate_ground', { day, carved: kind, tile: [map.xOf(t), map.yOf(t), z] });
    }
  }
}

/**
 * T-885: a player who finds the halls cut off from the gate, with the alert calm, builds a way back
 * up and says so. On `three-years-p4-4` (the six-year probe, day 621) a great charge a level over
 * the hall opened the gate's stair across two levels, and every tile beside them, and the fortress
 * starved below its drink. The way back is the shaft itself: `keepGateGround` puts a stair on each
 * open level over a stair, built from the stair under it (14 § Constructions), and re-carves the
 * stair below to lead both ways. This looks at the walker regions of the stair's foot and its top:
 * when they part under a calm alert it notes the cut and what the shaft holds (`three_years_way_cut`),
 * and when they join again how long it took (`three_years_way_restored`). A cut that the shaft's
 * upkeep has nothing to put back for (its every level a stair that leads on) is noted once
 * (`three_years_way_cut_unanswered`), for a trace to find.
 */
function answerCutWay(w: TestWorld, state: FortressState): void {
  if (!state.economy.phases.has('gate stood')) return;
  const map = w.map;
  const column = (z: number): number => w.index(state.cx + 6, state.cy + 6, z);
  const hall = w.readers.pathing.labelOf(column(state.hallZ), 'walker');
  const gate = w.readers.pathing.labelOf(column(state.z), 'walker');
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const shaft = (): string => {
    let out = '';
    for (let z = state.z; z >= state.hallZ; z -= 1) out += ' #.^<>XFtsrb'[map.kindAt(column(z))] ?? '?';
    return out;
  };
  if (hall !== 0 && hall === gate) {
    if ((state.wayCutTick ?? 0) !== 0) {
      note('three_years_way_restored', { day, days: Math.floor((w.tick - (state.wayCutTick ?? 0)) / TICKS_PER_DAY), shaft: shaft() });
      state.wayCutTick = 0;
    }
    return;
  }
  if (w.game.world.fortress.alert !== 'calm' || (state.wayCutTick ?? 0) !== 0) return;
  state.wayCutTick = w.tick;
  note('three_years_way_cut', { day, shaft: shaft() });
  // What the shaft's upkeep answers: a level open, a floor, or a stair down below the top.
  let answered = false;
  for (let z = state.z; z >= state.hallZ; z -= 1) {
    const k = map.kindAt(column(z));
    if (k === TileKind.Open || k === TileKind.Floor || (k === TileKind.StairsDown && z < state.z)) answered = true;
  }
  if (!answered) note('three_years_way_cut_unanswered', { day, shaft: shaft() });
}

/**
 * T-451, T-458: a tree grown on a gate door's tile since the site was cleared is felled first (a
 * sapling or shrub the door's builder clears itself); whether the door can go on row `y` now.
 */
function gateDoorSite(w: TestWorld, state: FortressState, y: number): number {
  const { cx } = state;
  const here = w.index(cx + 6, y, state.z);
  if (w.map.kindAt(here) !== TileKind.Tree) return y;
  command(w, { type: 'Designate', kind: 'chop', priority: ROUTINE, tiles: [here] });
  return -1;
}

/**
 * T-518: the four ways out of the stair's foot on the hall level, west (the dining hall), east (the
 * hearth hall), north and south (the corridors). A door on each makes the foot a vestibule: the
 * second line behind the gate.
 */
export function innerDoorTiles(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'hallZ'>): TileIndex[] {
  const sx = state.cx + 6, sy = state.cy + 6, z = state.hallZ;
  return [w.index(sx - 1, sy, z), w.index(sx + 1, sy, z), w.index(sx, sy - 1, z), w.index(sx, sy + 1, z)];
}

/**
 * T-518: the short way round the vestibule, two tiles north and two south of the stair's foot, from
 * the dining hall's corner through the corridor to the hearth hall's: with the vestibule's doors
 * locked the halls behind them are still one place, with their food, drink and beds.
 */
export function innerRingTiles(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'hallZ'>): TileIndex[] {
  const sx = state.cx + 6, sy = state.cy + 6, z = state.hallZ;
  return [w.index(sx - 1, sy - 2, z), w.index(sx + 1, sy - 2, z), w.index(sx - 1, sy + 2, z), w.index(sx + 1, sy + 2, z)];
}

/** T-518: a tile of the halls behind the second line, where the squad waits below: the south corridor beyond the vestibule. */
function behindTheLine(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'hallZ'>): TileIndex {
  return w.index(state.cx + 6, state.cy + 8, state.hallZ);
}

/**
 * T-835: under a threat's warning, before its party comes, fortress dwarves stand between the gate and
 * the second line (the stair's shaft, the cave farm and the coal drifts off it, or the stair's foot)
 * while both gate doors stand. Then the second line is opened to let them in, and locks on the alert
 * again once they are through or the party comes. On `playtest-1126-p2` at
 * peril 2 the line locked on its grace with a third of the fortress at work in the cave farm and the
 * shaft, and the siege of Year 5 killed 24 of them there, and two at the stair's foot, when the gate fell.
 */
function shutBetween(w: TestWorld, state: FortressState): boolean {
  if (w.game.world.fortress.alert !== 'hearth' || !innerLineBuilt(w, state)) return false;
  const buildings = w.readers.of<BuildingsReader>('14');
  if (![state.gateDoorId, state.gateDoorId2].every((id) => id !== 0 && buildings.get(id)?.state === 'built')) return false;
  const ent = w.game.world.entities;
  const foot = w.index(state.cx + 6, state.cy + 6, state.hallZ);
  let between = (q: { x: number; y: number; z: number }): boolean => (q.z > state.hallZ && q.z < state.z) || w.index(q.x, q.y, q.z) === foot;
  // Only before the party comes, under its warning: with a raid or a siege at the gate an open line
  // let a broken gate's siege into the halls (the first paired sweep: `three-years-p4-4` at shift 100
  // lost 23 to the siege of day 184, where the base, its line locked on the dwarves in the shaft, lost 1).
  // T-884: or once a tunnel is heard coming in in front of the line, while none of the Gloam is in
  // front of it yet: the squad at the gatehouse stair, and anybody else there, is let in behind it
  // before the tunnel breaks through (see `tunnelInFront`).
  // T-1175: or once the squads are brought below for a raid that has stood a day outside (`RAID_POST_TICKS`).
  // T-1306: or for a dwarf in front of the line at a critical thirst or hunger, whatever stands there with it,
  // T-1471: but for a hostile at the line itself (`hostileAtLine`).
  if (threatOnMap(w)) {
    between = (q) => inFrontOfLine(w, state, w.index(q.x, q.y, q.z));
    if (starvingInFront(w, state) && !hostileAtLine(w, state)) return true;
    // The features check of 2026-12-22: a scaling ladder up with its landing in front of the line, as a tunnel.
    if (!(tunnelInFront(w, state) || ladderInFront(w, state) || state.belowAlert === state.alertSince) || hostileInFront(w, state)) return false;
  }
  return ent.with(C.Labors).some((id) => {
    if (!ent.alive(id) || ent.get(id, C.Creature)?.faction !== 'fortress') return false;
    const q = ent.get(id, C.Position);
    return q !== undefined && between(q);
  });
}

/**
 * T-1306: a fortress dwarf between the gate and the second line at a critical thirst or hunger, while the alert
 * locks the line. Its drink and food are behind the line, and a locked door blocks everyone (10 § Eating and
 * drinking), so a player who sees it lets it in, even with a hostile in front of the line. On `three-years-p4-5`
 * at shift 0 (day 237) a sprung ambush's archer came into the shaft, where the squad, its swords training
 * swords, could not hurt it; one soldier fought it there for five days, her thirst at 100 for twenty hours.
 */
function starvingInFront(w: TestWorld, state: FortressState): boolean {
  const ent = w.game.world.entities;
  const dwarves = w.readers.of<DwarvesReader>('10');
  return ent.with(C.Labors).some((id) => {
    if (!ent.alive(id) || ent.get(id, C.Creature)?.faction !== 'fortress') return false;
    const q = ent.get(id, C.Position);
    if (q === undefined || !inFrontOfLine(w, state, w.index(q.x, q.y, q.z))) return false;
    return dwarves.need(id, 'thirst') >= (CRITICAL.thirst ?? NEED_MAX) || dwarves.need(id, 'hunger') >= (CRITICAL.hunger ?? NEED_MAX);
  });
}

/**
 * T-884: a tile between the gate and the second line: the gatehouse's stair, the levels of the
 * stair's shaft above the halls with all that is dug off them (the cave farm, its strips, the coal
 * drifts, under a roof: the hillside below the gate is outdoors), and the stair's foot.
 */
function inFrontOfLine(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'z' | 'hallZ'>, t: number): boolean {
  const z = w.map.zOf(t);
  const sx = state.cx + 6, sy = state.cy + 6;
  return (z > state.hallZ && z < state.z && !w.map.hasFlag(t, TileFlag.Outdoor)) || t === w.index(sx, sy, state.hallZ) || t === w.index(sx, sy, state.z);
}

/**
 * T-884: a tunnel the fortress has heard (18 § Siege breakers, diggers: the map draws it to the tile
 * it will break into) that is still being dug and comes out in front of the second line. The
 * player who sees its dotted line end in the cave farm or the shaft has the time it takes to dig
 * to bring the squad in behind the line; on `three-years-p4-4` (master `9dddc3b5`, day 381) the
 * squad, stationed at the mouth in the coal drift while the line still stood unlocked, was locked
 * out in front of it with the raid coming out of the tunnel, and those who fled went out through
 * the tunnel to the raid on the surface. With `broken`, one that has broken through counts too,
 * while its party is on the map.
 */
function tunnelInFront(w: TestWorld, state: FortressState, broken = false): boolean {
  const ent = w.game.world.entities;
  return ent.with(C.Party).some((pId) => {
    const p = ent.get(pId, C.Party);
    if (p === undefined || p.purpose === 'caravan' || p.state === 'gone' || (!broken && p.state === 'retreat')) return false;
    return ['sapper', 'rockgnaw'].some((role) => {
      const dig = p.breach?.[role];
      const end = dig?.route?.[dig.route.length - 1];
      return dig?.heard === true && (broken || (dig.broke !== true && dig.loose !== true)) && end !== undefined && inFrontOfLine(w, state, end);
    });
  });
}

/**
 * The features check of 2026-12-22: a Gloam scaling ladder raised (18 § Siege breakers, ladders) whose
 * landing is in front of the second line, its party on the map. The gate's gatehouse is open to the sky,
 * so a ladder against its wall lands on the gatehouse stair, between the gate's locked doors. The player
 * who reads "The Gloam are coming over the north wall (granite) by a ladder!" locks the inner doors, as
 * for a tunnel heard coming in (`tunnelInFront`). Set to lock on the alert, a door waits its grace for
 * a dwarf outside it: on `three-years-p4-3` at shift 50 (day 225) the raid's captain came down the stair
 * 160 ticks after the first climber, walked through the line on its grace, and killed 38 in the halls.
 */
function ladderInFront(w: TestWorld, state: FortressState): boolean {
  const ent = w.game.world.entities;
  return ent.with(C.Party).some((pId) => {
    const p = ent.get(pId, C.Party);
    if (p === undefined || p.purpose === 'caravan' || p.state === 'gone') return false;
    return Object.entries(p.breach ?? {}).some(([role, plan]) =>
      role.startsWith('ladder') && plan.ladder === 'up' && (plan.landing ?? -1) >= 0 && inFrontOfLine(w, state, plan.landing!));
  });
}

/**
 * T-1471: a hostile the fortress can see at the second line itself: on the stair's foot, on the stair up to
 * LINE_HOSTILE_LEVELS over it, or in one of the line's doorways. A player does not open a door with a captain at it,
 * for a dwarf at a critical thirst further up (`starvingInFront`) or anyone: on `three-years-p4-3` at shift 150
 * (`a0143060`, day 291) a raid's captain stood at the stair's foot with the raid two levels up the stair behind it,
 * and the line opened for a dwarf at thirst 86 at the gatehouse stair's top; the raid came in behind her, and 48
 * died on days 291 and 292 (T-1471's trace, run 51255455855).
 */
/** T-1471: the levels of the gatehouse stair over its foot from which a hostile is at the line (*unmeasured*: a few ticks' walk). */
export const LINE_HOSTILE_LEVELS = 2;

function hostileAtLine(w: TestWorld, state: FortressState): boolean {
  const sx = state.cx + 6, sy = state.cy + 6;
  const at = new Set([...innerDoorTiles(w, state)]);
  for (let dz = 0; dz <= LINE_HOSTILE_LEVELS && state.hallZ + dz < state.z; dz += 1) at.add(w.index(sx, sy, state.hallZ + dz));
  const ent = w.game.world.entities;
  return ent.with(C.Creature).some((id) => {
    if (!ent.alive(id) || ent.get(id, C.Creature)?.faction.startsWith('hostile') !== true || ent.get(id, C.Hostile)?.stealthed === true) return false;
    const q = ent.get(id, C.Position);
    return q !== undefined && at.has(w.index(q.x, q.y, q.z));
  });
}

/** T-884: a hostile creature the fortress can see stands between the gate and the second line. */
function hostileInFront(w: TestWorld, state: FortressState): boolean {
  const ent = w.game.world.entities;
  return ent.with(C.Creature).some((id) => {
    if (!ent.alive(id) || ent.get(id, C.Creature)?.faction.startsWith('hostile') !== true || ent.get(id, C.Hostile)?.stealthed === true) return false;
    const q = ent.get(id, C.Position);
    return q !== undefined && inFrontOfLine(w, state, w.index(q.x, q.y, q.z));
  });
}

/**
 * T-896: the look before the all-clear (`lookBeforeAllClear`) still waits on a watchman behind the
 * second line: a post that a dwarf holds (no war dog there), its watchman not yet chosen in the look's
 * first LOOK_TICKS, or standing on the hall level or below, behind the line. While it does, the line
 * stands open and the gate's doors stay locked; once every watchman has passed the line, it is locked
 * again for the rest of the look and the gate's doors open. An ambush waiting hidden at the gate then
 * finds the watchmen at the gate and a locked line, not an open way down: on `three-years-p4-3` (the
 * six-year probe, day 192) one walked in through the look's open doors twenty ticks after they opened
 * and killed nine in the shaft and the halls.
 */
function lookersBehind(w: TestWorld, state: FortressState): boolean {
  if (state.looking === undefined) return false;
  const ent = w.game.world.entities;
  const combat = w.readers.of<CombatReader>('16');
  const animals = w.readers.of<AnimalsReader>('08');
  const foot = w.index(state.cx + 6, state.cy + 6, state.hallZ);
  return (state.watch ?? []).some((post) => {
    const squad = combat.squad(post.squadId);
    const station = squad?.station ?? null;
    if (station === null || !w.readers.pathing.passable(station, 'walker')) return false;
    if (animals.tameList().some((id) => ent.alive(id) && animals.assignedTo(id) === post.squadId)) return false;
    const members = (squad?.members ?? []).filter((id) => ent.alive(id));
    if (members.length === 0) return w.tick - state.looking!.since < LOOK_TICKS;
    return members.some((id) => {
      const q = ent.get(id, C.Position);
      return q !== undefined && q.z <= state.hallZ && w.index(q.x, q.y, q.z) !== foot;
    });
  });
}

/** T-518: every door of the second line stands built. */
export function innerLineBuilt(w: TestWorld, state: FortressState): boolean {
  const buildings = w.readers.of<BuildingsReader>('14');
  const ids = state.innerDoorIds ?? [];
  return ids.length === 4 && ids.every((id) => id !== 0 && buildings.get(id)?.state === 'built');
}

/**
 * T-518: a player who has seen a siege's trollkin break a door builds a second line: once the gate
 * stands and the four ways out of the stair's foot are dug, the short way round it is dug, and then
 * a door goes on each way out, locked on the alert like the gate's. A broken gate door then leaves a
 * siege in the gatehouse; a door that is broken or gone is placed again, as the gate's are. The line
 * is built ahead of routine work, and the doors it lacks are made first at the mason's: the mason
 * takes its orders in list order, and the routine blocks ahead of the stock doors would leave the
 * line half built for months.
 */
function keepInnerLine(w: TestWorld, state: FortressState): void {
  // T-1247: built once the gate has stood, and kept while a gate door is down. Kept only while both
  // were placed, the line stayed as the last look left it while a blown door waited: on
  // `three-years-p4-5` at shift 100 (studies on, day 283) a Gloam charge took the north door and the
  // walls beside it, the look at the all-clear found wolves and locked the line outright (`endLook`),
  // nobody could then reach the gate to build its walls, so the door was never placed again and the
  // line never unlocked: the fortress starved behind it for fifty days.
  if ((!state.gateDoorPlaced || !state.gateDoorPlaced2) && !state.economy.phases.has('gate stood')) return;
  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;
  const map = w.map;
  const sx = state.cx + 6, sy = state.cy + 6, z = state.hallZ;
  const dug = (t: TileIndex): boolean => map.kindAt(t) === TileKind.Floor;
  const doors = innerDoorTiles(w, state);
  const joins = [[sx - 2, sy - 2], [sx, sy - 2], [sx + 2, sy - 2], [sx - 2, sy + 2], [sx, sy + 2], [sx + 2, sy + 2]].map(([x, y]) => w.index(x!, y!, z));
  const ids = state.innerDoorIds ?? (state.innerDoorIds = [0, 0, 0, 0]);
  if (ids.every((id) => id === 0) && ![...doors, ...joins].every(dug)) return;
  const ring = innerRingTiles(w, state);
  if (!ring.every(dug)) {
    // Asked for again after a day, should a designation have been lost.
    if (w.tick - (state.innerRingAsked ?? -1) < TICKS_PER_DAY && (state.innerRingAsked ?? -1) >= 0) return;
    state.innerRingAsked = w.tick;
    designateDig(w, ring, ROUTINE);
    return;
  }
  // T-835: the four corners of the stair's foot stay solid. Before T-854 a walker stepped diagonally
  // between two locked doors, so a dug corner let a siege past the locked line: on `playtest-1126-p2` at
  // peril 3 one was floor, and the siege of Year 5 walked from the stair's foot into the halls past four
  // locked doors. A locked door now stops the diagonal (22 § Edges); a dug corner is still walled, as a
  // player who had seen it would.
  for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const corner = w.index(sx + dx, sy + dy, z);
    if (map.kindAt(corner) === TileKind.Floor && buildings.at(corner) === 0 && buildings.ghost('wall', corner, 0).reason === null) {
      command(w, { type: 'PlaceBuilding', buildingType: 'wall', origin: corner, orientation: 0, materialChoice: 0, priority: KIT_FIRST });
      note('three_years_line_corner', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, corner: [dx, dy] });
    }
  }
  // T-896: not during the look before the all-clear, whose watchmen stand in front of the line on purpose.
  const letIn = state.looking === undefined && shutBetween(w, state);
  if (letIn !== (state.lettingIn === true)) {
    state.lettingIn = letIn;
    // The journal notes it once an alert (it opens and shuts as the dwarves come down the shaft).
    if (letIn && state.letInAlert !== state.alertSince) {
      state.letInAlert = state.alertSince;
      note('three_years_let_in', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1 });
    }
  }
  // T-884: with a tunnel heard coming out in front of the line (or through, its party still on the
  // map) and nobody left to let in, the line is locked outright, as a player who reads "The Gloam
  // will break through soon!" locks the inner doors. Set back to lock on the alert, a door waits its
  // grace again for a civilian outside it (14 § Doors and hatches): in the first six-year probe of
  // this change (`three-years-p4-4`, day 273) the line, opened for the squad and set back to lock
  // on the alert, stood unlocked when the tunnel broke into the coal drift, and the raid's captain
  // walked through it into the halls and killed seven.
  // A tunnel of an earlier raid that could not be walled up counts too, while a threat is on the map.
  // T-892: set back to lock on the alert from `locked` while the alert stands, the line keeps its lock
  // to the all-clear (19 § Hearth alert retreat), so the raid at its doors when the tunnel's party
  // goes finds them shut: before, it waited its grace again, and on `three-years-p4-5` (day 351) a
  // raid and an ambush at the stair's foot stood in the west door's way until it was too late.
  // T-896: while the watch looks before the all-clear the line stands open only until the watchmen have
  // passed it (`lookersBehind`), and is locked behind them: open for the whole look with the gate, it
  // let out the shut-in dwarves with critical hunger and thirst, who went up together to the surface,
  // where an ambush that the look found sprang on the crowd (`three-years-p4-1` at shift 50, day 263:
  // 21 dead). A hostile in front of the line does not lock it outright: the first probe of that rule
  // (`three-years-p4-3`, day 193) shut eighteen civilians in the shaft with an ambush that had hidden
  // there, where on its grace they had come in and the squad hunted the ambush in the halls (nine dead).
  // T-1471: and one walled beside its mouth that is still a way in (`tunnelStillOpen`).
  // The week's sweep of 2026-12-27: but not while one of the hall is still in front of the line. On `three-years-p3-1` (day 398)
  // a tunnel of a year before, which no wall could shut, locked the line 35 ticks after an ambush sprang outside: seven soldiers
  // in steel stood behind it while the ambush, in by the gate, killed seventeen on the stair. Set to lock on the alert, the
  // doors wait their grace for whoever is out there, and the soldiers can go to him.
  const oldTunnel = !folkInFront(w, state) && (state.tunnels ?? []).some((t) => t.walled && (t.sealed !== true || tunnelStillOpen(w, t)) && t.into >= 0 && inFrontOfLine(w, state, t.into)) && threatOnMap(w);
  const hearth = w.game.world.fortress.alert === 'hearth';
  const lookOut = state.looking !== undefined && lookersBehind(w, state);
  // T-897: once the look has found something, the line stands open only for those who stood in front of
  // it then (`endLook`), and is locked outright once they are through, dead, or FOUND_LET_IN_TICKS have
  // passed; set back to lock on the alert afterwards, it keeps that lock to the all-clear (T-892).
  let foundOpen = false;
  let foundShut = false;
  const found = state.foundLetIn;
  if (found !== undefined) {
    const ent = w.game.world.entities;
    if (!hearth || state.looking !== undefined) state.foundLetIn = undefined;
    else if (w.tick < found.until && found.ids.some((id) => ent.alive(id) && inFrontOfLineNow(w, state, id))) foundOpen = true;
    else {
      state.foundLetIn = undefined;
      foundShut = true;
    }
  }
  // The features check of 2026-12-22: and with a scaling ladder up that lands in front of it (`ladderInFront`).
  const shut = foundShut || (!letIn && hearth && (state.looking !== undefined ? !lookOut : tunnelInFront(w, state, true) || oldTunnel || ladderInFront(w, state)));
  const mode = lookOut || letIn || foundOpen ? 'open' : shut ? 'locked' : state.looking !== undefined ? 'open' : 'lock_on_alert';
  for (const [k, origin] of doors.entries()) {
    const id = ids[k] ?? 0;
    const b = id === 0 ? undefined : buildings.get(id);
    if (b === undefined) {
      ids[k] = 0;
      if (buildings.at(origin) === 0 && buildings.ghost('door', origin, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: 'door', origin, orientation: 0, materialChoice: 0, priority: KIT_FIRST }).ok) {
        ids[k] = bSystem.lastPlacedBuilding;
      }
    } else if (b.state === 'built' && b.mode !== mode) {
      command(w, { type: 'SetDoorMode', buildingId: id, mode });
    }
  }
  orderDoors(w, state, [...ids, state.gateDoorId, state.gateDoorId2]);
}

/**
 * The doors that planned doors wait for, made at the mason's before anything else. T-1857: ordered once, for a standing
 * order at the head of the list lets every single order go before it (12 § Work orders, Turns): in `three-years-p4-1`
 * (`84d66b0b7`) two studies, a slab and three coffins did, the gate stood without doors to day 62, and the raid of that
 * day walked in and killed all eleven.
 */
export function orderDoors(w: TestWorld, state: Pick<FortressState, 'placedIds'>, ids: readonly number[]): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const waiting = ids.filter((id) => id !== 0 && buildings.get(id)?.state === 'planned').length;
  const short = waiting - w.readers.of<ItemsReader>('13').available('door');
  const mason = state.placedIds['mason'] ?? 0;
  if (short <= 0 || mason === 0 || buildings.get(mason)?.state !== 'built') return;
  const orders = (): readonly { recipe: number; mode: string }[] => w.game.world.entities.get(mason, C.Workshop)?.orders ?? [];
  const doorRecipe = w.game.registry.table('recipes').index('make_door_stone');
  // T-1441: a door order a study has gone ahead of (12 § Studies, Ordering) is moved back to the head, not
  // ordered again: adding one at every check piled up hundreds of door orders on `defence-year`, and its
  // standing block order behind them never came round, so the drawbridge was never built.
  const doorAt = orders().findIndex((o) => o.recipe === doorRecipe && o.mode === 'once');
  if (doorAt > 0) command(w, { type: 'ReorderWorkOrder', workshopId: mason, from: doorAt, to: 0 });
  else if (doorAt < 0 &&
    command(w, { type: 'AddWorkOrder', workshopId: mason, order: { recipeId: 'make_door_stone', mode: 'once', remaining: short, priority: KIT_FIRST } }).ok) {
    command(w, { type: 'ReorderWorkOrder', workshopId: mason, from: orders().length - 1, to: 0 });
  }
}

/**
 * T-575: one sprung ambush, as the journal's census counts it: its size and who was outdoors when
 * it sprang, the squad's armed members then, and the deaths on both sides until the party is gone.
 */
export interface AmbushCount {
  party: number;
  day: number;
  size: number;
  /** Fortress dwarves on the surface when the script saw it spring (it looks every few hundred ticks). */
  outdoors: number;
  /** Squad members holding a weapon when it sprang, those stood down for it included. */
  armed: number;
  /** Fortress dwarves dead since it sprang, and how many of them were in the squad. */
  deaths: number;
  soldiers: number;
  /** Its members dead. */
  fell: number;
  /** Fortress dwarves on the surface when the gate's first door locked, or -1 before it did. */
  outsideAtLock: number;
  /** Every dwarf seen in the squad since it sprang. */
  squad: number[];
  /** T-601: the squad as the ambush found it, and the script's first answer to it. */
  strength?: AmbushSquad;
  answer?: string;
  /** T-653: the tick it was seen to spring, whether an alert was up then, and the ticks since the script last lowered one. */
  tick?: number;
  alertUp?: boolean;
  sinceCalm?: number;
}

/**
 * T-656: the journal of thirst under the alert. What the script last saw of each dwarf (its thirst,
 * whether it stood outdoors), the most dwarves it saw outdoors while the alert was up, and the
 * drinks of water taken outdoors since the alert went up. Kept
 * beside the state, not in it: it is read only for the notes and changes nothing in the game.
 */
const thirstSeen = new WeakMap<FortressState, { thirst: Map<number, number>; outdoors: Set<number>; maxOut: number; waterOut: number; waterIn: number; waterInWeek: number; week: number; brews: number; stolen: number }>();

function thirstWatch(state: FortressState): { thirst: Map<number, number>; outdoors: Set<number>; maxOut: number; waterOut: number; waterIn: number; waterInWeek: number; week: number; brews: number; stolen: number } {
  let seen = thirstSeen.get(state);
  if (seen === undefined) thirstSeen.set(state, (seen = { thirst: new Map(), outdoors: new Set(), maxOut: 0, waterOut: 0, waterIn: 0, waterInWeek: 0, week: -1, brews: 0, stolen: 0 }));
  return seen;
}

/** T-656: samples every living dwarf's thirst and place, and notes the fortress's dead as they fall (`three_years_thirst_death`). */
function watchThirst(w: TestWorld, state: FortressState, events: readonly { type: string; [k: string]: unknown }[]): void {
  const ent = w.game.world.entities;
  const seen = thirstWatch(state);
  const dwarf = w.game.registry.table('creatures').index('dwarf');
  for (const e of events) {
    if (e.type === 'DrankWater') {
      const q = ent.get(Number(e['id']), C.Position);
      if (q !== undefined && w.map.hasFlag(w.index(q.x, q.y, q.z), TileFlag.Outdoor)) seen.waterOut += 1;
      else { seen.waterIn += 1; seen.waterInWeek += 1; }
    }
    if (e.type === 'ItemCrafted' && e['recipeId'] === 'brew') seen.brews += 1;
    if (e.type === 'ItemDestroyed' && e['itemType'] === 'barrel' && e['reason'] === 'stolen') seen.stolen += 1;
    if (e.type !== 'CreatureDied' || e['faction'] !== 'fortress' || e['species'] !== dwarf) continue;
    const id = Number(e['id']);
    // T-663: whether it fell by the cistern's feed, the brook-side works.
    const at = Number(e['tile'] ?? -1);
    const feed = state.cistern?.plan.s;
    const nearFeed = feed !== undefined && at >= 0 && Math.max(Math.abs(w.map.xOf(at) - feed.x), Math.abs(w.map.yOf(at) - feed.y)) <= 8;
    note('three_years_thirst_death', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, cause: String(e['cause'] ?? ''), thirst: seen.thirst.get(id) ?? -1, nearFeed,
      ...(at >= 0 ? { at: [w.map.xOf(at), w.map.yOf(at), w.map.zOf(at)], kind: w.map.kindAt(at) } : {}),
      outdoors: seen.outdoors.has(id), alert: w.game.world.fortress.alert, ...(state.calmTick !== undefined ? { sinceCalm: w.tick - state.calmTick } : {}),
      drink: w.readers.of<ItemsReader>('13').available('drink') });
  }
  const dwarves = w.readers.of<DwarvesReader>('10');
  seen.thirst.clear();
  seen.outdoors.clear();
  for (const id of ent.with(C.Labors)) {
    if (!ent.alive(id) || ent.get(id, C.Creature)?.faction !== 'fortress') continue;
    seen.thirst.set(id, dwarves.need(id, 'thirst'));
    const q = ent.get(id, C.Position);
    if (q !== undefined && w.map.hasFlag(w.index(q.x, q.y, q.z), TileFlag.Outdoor)) seen.outdoors.add(id);
  }
  if (w.game.world.fortress.alert === 'hearth') seen.maxOut = Math.max(seen.maxOut, seen.outdoors.size);
  // Once a week, the drink against the dwarves (`three_years_drink`): the drink and the brewable
  // plants in stock, the fortress's barrels and the empty ones, the logs, the brews and the barrels
  // stolen that week, and what the brewer is doing.
  const week = Math.floor(w.tick / (7 * TICKS_PER_DAY));
  if (week === seen.week) return;
  seen.week = week;
  const types = w.game.registry.table('items');
  const plantFood = types.index('plant_food'), barrel = types.index('barrel');
  const plantRows = w.game.registry.table<{ id: string; brew?: string }>('plants');
  const materials = w.game.registry.table('materials');
  const brewable = new Set(plantRows.ids().filter((id) => plantRows.byId(id)?.brew !== undefined && materials.has(id)).map((id) => materials.index(id)));
  const items = w.readers.of<ItemsReader>('13');
  let plants = 0, brew = 0, empty = 0, barrels = 0;
  for (const id of ent.with(C.Item)) {
    const it = ent.get(id, C.Item)!;
    if (it.type === plantFood) { plants += it.count; if (brewable.has(it.material)) brew += it.count; }
    else if (it.type === barrel && (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign)) === 0) {
      barrels += 1;
      if (items.inContainer(id).length === 0) empty += 1;
    }
  }
  const brewer = state.economy.brewer;
  note('three_years_drink', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, pop: seen.thirst.size, drink: items.count('drink'), available: items.available('drink'),
    brewable: brew, plants, barrels, emptyBarrels: empty, logs: items.available('log'), brews: seen.brews, stolen: seen.stolen, brewer: brewer !== undefined && ent.alive(brewer) ? dwarves.activityText(brewer) : '-',
    waterIn: seen.waterInWeek, stills: ['still', 'still2'].filter((k) => (state.placedIds[k] ?? 0) !== 0).length });
  seen.waterInWeek = 0;
  seen.brews = 0;
  seen.stolen = 0;
}

/**
 * T-656: one line of the thirst journal (`three_years_thirst`) as the alert goes up (`raised`), as
 * the watch goes out to look (`look`) and as it comes down (`clear`, `shutOut`, `wildQuiet`): the
 * dwarves, the drink in stock (available), how many are at want and at critical thirst, how many
 * stand outdoors, and at the end the most seen outdoors while it was up and the drinks of water
 * taken outdoors since it went up.
 */
function noteThirst(w: TestWorld, state: FortressState, phase: string): void {
  const ent = w.game.world.entities;
  const dwarves = w.readers.of<DwarvesReader>('10');
  const seen = thirstWatch(state);
  const living = ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
  const thirst = living.map((id) => dwarves.need(id, 'thirst'));
  const outdoors = living.filter((id) => { const q = ent.get(id, C.Position); return q !== undefined && w.map.hasFlag(w.index(q.x, q.y, q.z), TileFlag.Outdoor); }).length;
  const raised = phase === 'raised';
  note('three_years_thirst', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, phase, raid: state.raidAlert === true, pop: living.length,
    drink: w.readers.of<ItemsReader>('13').available('drink'), want: thirst.filter((t) => t >= WANT.thirst).length,
    critical: thirst.filter((t) => t >= (CRITICAL.thirst ?? NEED_MAX)).length, outdoors,
    ...(raised ? {} : { maxOut: seen.maxOut, waterOut: seen.waterOut, waterIn: seen.waterIn, since: w.tick - state.alertSince }) });
  if (phase !== 'look') { seen.maxOut = 0; seen.waterOut = 0; seen.waterIn = 0; }
}

/** T-855: by ambush party, each dwarf on the surface when it sprang: where it stood and what it was doing (journal only). */
const ambushTrace = new WeakMap<FortressState, Map<number, Map<number, string>>>();

/**
 * T-575: the census of sprung ambushes, read from the events the script has not read yet. Each is
 * noted (`three_years_ambush`) when its party is gone; it changes nothing in the game.
 */
function countAmbushes(w: TestWorld, state: FortressState, events: readonly { type: string; [k: string]: unknown }[]): void {
  const ent = w.game.world.entities;
  const combat = w.readers.of<CombatReader>('16');
  const counts = state.ambushes ?? (state.ambushes = []);
  const fortress = (): number[] => ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress');
  const onSurface = (): number => fortress().filter((id) => (ent.get(id, C.Position)?.z ?? -1) >= state.z).length;
  const squad = fielded(w, state);
  const dwarf = w.game.registry.table('creatures').index('dwarf');
  // T-855: what each dwarf on the surface was doing when an ambush sprang, and where each fell (journal only).
  const jobs = w.readers.of<JobsReader>('11');
  const buildingsR = w.readers.of<BuildingsReader>('14');
  const gx = state.cx + 6, gy = state.cy + 6;
  const rel = (t: number): string => (t >= 0 && w.map.validIndex(t) ? `${w.map.xOf(t) - gx},${w.map.yOf(t) - gy},${w.map.zOf(t) - state.z}` : '-');
  const doing = (id: number): string => {
    const j = jobs.forWorker(id);
    if (j === undefined) { const b = ent.get(id, C.Brain); return b === undefined ? '-' : `${b.behavior}/${b.activity}`; }
    const what = j.target.kind === 'building' ? buildingsR.get(j.target.ref) : undefined;
    const anchor = typeof j.data['anchorTile'] === 'number' ? j.data['anchorTile'] as number : what !== undefined ? what.origin
      : j.target.kind === 'tile' ? j.target.ref : -1;
    return `${jobs.typeOf(j.id) ?? '?'}${what !== undefined ? `:${what.typeId}` : ''}@${rel(anchor)}`;
  };
  const traceAt = (id: number): string => { const q = ent.get(id, C.Position); return q === undefined ? '-' : rel(w.index(q.x, q.y, q.z)); };
  for (const e of events) {
    if (e.type === 'AmbushSprung') {
      const party = Number(e['partyId']);
      const p = ent.get(party, C.Party);
      if (!p || counts.some((c) => c.party === party)) continue;
      const out = fortress().filter((id) => (ent.get(id, C.Position)?.z ?? -1) >= state.z);
      const seenAt = new Map(out.map((id) => [id, `${traceAt(id)} ${doing(id)}`]));
      (ambushTrace.get(state) ?? ambushTrace.set(state, new Map()).get(state)!).set(party, seenAt);
      note('three_years_ambush_out', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, party, tick: w.tick, at: rel(Number(e['tile'] ?? -1)),
        gallery: state.gallery === undefined ? 'none' : state.gallery === null ? 'no site' : state.gallery.phase,
        out: out.map((id) => `${squad.includes(id) ? 'S ' : ''}${seenAt.get(id)!}`) });
      counts.push({ party, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, size: p.size, outdoors: onSurface(),
        armed: squad.filter((id) => combat.weaponOf(id) !== 0).length, deaths: 0, soldiers: 0, fell: 0, outsideAtLock: -1, squad: [...squad],
        strength: ambushSquad(w, state), tick: w.tick, alertUp: w.game.world.fortress.alert !== 'calm',
        ...(state.calmTick !== undefined ? { sinceCalm: w.tick - state.calmTick } : {}) });
    } else if (e.type === 'CreatureDied') {
      const id = Number(e['id']);
      for (const c of counts) {
        if (e['faction'] === 'fortress' && e['species'] === dwarf) {
          c.deaths += 1;
          if (c.squad.includes(id)) c.soldiers += 1;
          note('three_years_ambush_death', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, party: c.party, after: w.tick - (c.tick ?? w.tick),
            at: rel(Number(e['tile'] ?? -1)), soldier: c.squad.includes(id), cause: e['cause'], sprung: ambushTrace.get(state)?.get(c.party)?.get(id) ?? 'below' });
        } else if (ent.get(c.party, C.Party)?.members.includes(id) === true) c.fell += 1;
      }
    } else if (e.type === 'BuildingStateChanged' && e['state'] === 'locked' && [state.gateDoorId, state.gateDoorId2].includes(Number(e['id']))) {
      for (const c of counts) if (c.outsideAtLock < 0) c.outsideAtLock = onSurface();
    }
  }
  for (const c of [...counts]) {
    for (const id of squad) if (!c.squad.includes(id)) c.squad.push(id);
    const p = ent.get(c.party, C.Party);
    if (p !== undefined && p.state !== 'gone') continue;
    const { squad: _seen, ...row } = c;
    ambushTrace.get(state)?.delete(c.party);
    note('three_years_ambush', { ...row, ended: Math.floor(w.tick / TICKS_PER_DAY) + 1 });
    const toll = (state.ambushToll ??= {})[c.answer ?? 'unanswered'] ??= { ambushes: 0, deaths: 0, soldiers: 0, fell: 0 };
    toll.ambushes += 1;
    toll.deaths += c.deaths;
    toll.soldiers += c.soldiers;
    toll.fell += c.fell;
    counts.splice(counts.indexOf(c), 1);
  }
}

/** T-822: the metal a gate door is forged of, against a siege's ram (two bars a door). */
const GATE_METAL = 'iron';
/** T-822: the days before sieges can first come that the forge makes the metal gate doors. */
const METAL_GATE_LEAD_DAYS = 28;

/** The phase of a gate whose two iron doors are owed by a forge not yet taking orders (`keepMetalGate`). */
const GATE_DOORS_OWED = 'gate doors owed';

/** The forge that takes work orders now, else 0: `placedIds['forge']` once built (a workshop has its orders only then). */
export function workingForge(w: TestWorld, state: FortressState): number {
  const forge = state.placedIds['forge'] ?? 0;
  return forge !== 0 && w.game.world.entities.get(forge, C.Workshop) !== undefined ? forge : 0;
}

/** T-822: an iron door to hand for the gate, else 0 (any door). */
function gateDoorMaterial(w: TestWorld, state: FortressState): string | 0 {
  if (state.economy.phases.has('metal gate') !== true) return 0;
  const items = w.readers.of<ItemsReader>('13');
  const registry = w.game.registry;
  const metal = items.countAvailable({ type: registry.table('items').index('door'), materialId: registry.table('materials').index(GATE_METAL) });
  return metal > 0 ? GATE_METAL : 0;
}

/**
 * T-822: a player who sees sieges on the schedule (the Threats panel's Sieges row) and has read that
 * the Gloam bring a ram forges the gate's two doors of metal, which the ram takes two days to break
 * where a stone door takes one, a season ahead of the first siege; and while no threat is on the map
 * and the alert is Calm, takes down a gate door that is not metal once an iron door is to hand, so
 * that the gate is put up again of iron (`checkFortressDefense` places it again). The second line
 * below (`keepInnerLine`) stays of stone: the ram's trollkin cannot come down the stair to it.
 * T-823: against a picklock the script needs nothing new. Its squad stands at the gatehouse stair
 * for a raid, a tile from both gate doors, and behind the second line for a siege, so a soldier
 * hears a lock being picked and the picklock runs; the war dogs at the watch's posts bark at one;
 * and a door picked all the same is locked again by the mode upkeep below (step 2 and
 * `keepInnerLine`), as a player who reads "The north door has been picked!" locks it again.
 */
function keepMetalGate(w: TestWorld, state: FortressState): void {
  const { phases } = state.economy;
  const buildings = w.readers.of<BuildingsReader>('14');
  const forge = state.placedIds['forge'] ?? 0;
  if (!phases.has('metal gate')) {
    if (forge === 0 || buildings.get(forge)?.state !== 'built') return;
    // T-835: or once the army forms where raids come: every raid brings a picklock (T-823), and a
    // metal lock is barred. On `playtest-1126-p2` at peril 2 the swap began with the renown step on
    // day 448 and a picklock opened the north door, still of slate, for the siege of day 469.
    if (state.strong?.since === undefined) {
      const preview = w.readers.of<ThreatsReader>('18').schedulePreview()['siege'];
      if (preview === null || preview === undefined) return;
      const season = ['spring', 'summer', 'autumn', 'winter'].indexOf(preview.season);
      const firstDay = (preview.year - 1) * DAYS_PER_YEAR + Math.max(0, season) * 28;
      if (Math.floor(w.tick / TICKS_PER_DAY) < firstDay - METAL_GATE_LEAD_DAYS) return;
    }
    phases.add('metal gate');
    // T-823: the journal says when the metal gate was ordered.
    note('three_years_metal_gate', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1 });
    if (command(w, { type: 'AddWorkOrder', workshopId: forge, order: { recipeId: 'forge_door', mode: 'once', remaining: 2, materialFilter: GATE_METAL, priority: KIT_FIRST } }).ok) {
      const at = (w.game.world.entities.get(forge, C.Workshop)?.orders.length ?? 1) - 1;
      if (at > 0) command(w, { type: 'ReorderWorkOrder', workshopId: forge, index: at, to: 0 });
    }
    return;
  }
  const metalDoors = gateDoorMaterial(w, state) !== 0;
  // T-835 (T-844's second fault): an iron door claimed by a planned gate door is no longer to hand,
  // so the check counts every iron door the fortress has that no door stands built of.
  const ironIdx = w.game.registry.table('materials').index(GATE_METAL);
  const ironDoors = w.readers.of<ItemsReader>('13').countMatching({ type: w.game.registry.table('items').index('door'), materialId: ironIdx });
  const builtIron = buildings.byType('door').filter((id) => { const d = buildings.get(id); return d?.state === 'built' && d.material === ironIdx; }).length;
  const claimed = ironDoors > builtIron;
  // A gate door waiting for an iron door that is not to be had (a broken one the Gloam carried off
  // as loot) is put up of whatever door there is instead, and the forge makes two more.
  // T-844: a door whose iron door was delivered and then lost (`constructing`, its job blocked
  // `missing_input`) too: on `three-years-p4-4` at shift 50 (a703e13a) the north door's iron door
  // went with the siege of day 184 and the gate stood open on that side to the end.
  for (const id of [state.gateDoorId, state.gateDoorId2]) {
    const b = id === 0 ? undefined : buildings.get(id);
    if (b !== undefined && b.state !== 'built' && b.state !== 'ruined' && b.settings['materialChoice'] === w.game.registry.table('materials').index(GATE_METAL) && !metalDoors && !claimed) {
      command(w, { type: 'CancelBuilding', buildingId: id });
      phases.add(GATE_DOORS_OWED);
    }
  }
  // The forge's two doors are ordered once a forge takes orders. `placedIds['forge']` is not always
  // one: from the day `keepWorkBelow` takes the surface forge down (no spare anvil) to the day its
  // twin below is built, it names the forge being taken down, then nothing (the old one gone), then the
  // twin still going up, and a workshop takes orders only once built. On `three-years-p4-2` at shift 0
  // (d787274e) the order went to the twin still going up on day 181 and was rejected `not_found`.
  if (phases.has(GATE_DOORS_OWED)) {
    const working = workingForge(w, state);
    if (working !== 0) {
      const doorRecipe = w.game.registry.table('recipes').index('forge_door');
      if (!(w.game.world.entities.get(working, C.Workshop)?.orders ?? []).some((o) => o.recipe === doorRecipe)) {
        command(w, { type: 'AddWorkOrder', workshopId: working, order: { recipeId: 'forge_door', mode: 'once', remaining: 2, materialFilter: GATE_METAL, priority: KIT_FIRST } });
      }
      phases.delete(GATE_DOORS_OWED);
    } else if (!phases.has(`${GATE_DOORS_OWED} noted`)) {
      phases.add(`${GATE_DOORS_OWED} noted`);
      const move = state.economy.moving?.['forge'];
      note('three_years_metal_gate', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, owed: forge, forge: buildings.get(forge)?.state ?? 'gone',
        ...(move === undefined ? {} : { moving: move.twin === 0 ? 'down' : `twin ${buildings.get(move.twin)?.state ?? 'gone'}` }) });
    }
  }
  // T-844: a gate door taken down is the first work of its masons or smiths, as a player who has
  // opened the gate raises its job: a building's job takes the building's priority (`BUILD`, routine
  // work), and a job does not age (11 § Assignment). On `three-years-p4-6` at shift 0 (ecf0c4b7) the
  // south door's job, ordered on day 141, stood open beside idle masons until the siege's alert of
  // day 186, when a dwarf took it and opened the gate for the siege: 16 dead in three days.
  const jobs = w.readers.of<JobsReader>('11');
  for (const id of [state.gateDoorId, state.gateDoorId2]) {
    const job = phases.has(`gate down ${id}`) ? jobs.byKey(`deconstruct:${id}`) : undefined;
    if (job !== undefined && job.state === 'open' && job.priority > KIT_FIRST) command(w, { type: 'SetJobPriority', jobId: job.id, priority: KIT_FIRST });
  }
  if (w.game.world.fortress.alert !== 'calm' || threatOnMap(w)) return;
  const metal = w.game.registry.table('materials').index(GATE_METAL);
  const doors = [state.gateDoorId, state.gateDoorId2];
  // One door at a time, while the other stands, so the gate is never open on both sides.
  if (!doors.every((id) => id !== 0 && buildings.get(id)?.state === 'built') || doors.some((id) => phases.has(`gate down ${id}`))) return;
  for (const id of doors) {
    // T-835: a door a breaker has worked at is put up again: the work is kept by the door (14 § Doors
    // and hatches), and on `playtest-1126-p2` at peril 3 the iron gate door a raid's trollkin had
    // struck broke an hour after the next siege came. Its own door comes back to put up again.
    const worn = (buildings.breakProgress(id)?.done ?? 0) > 0;
    if (!worn && (buildings.get(id)?.material === metal || !metalDoors)) continue;
    if (command(w, { type: 'DeconstructBuilding', buildingId: id }).ok) {
      phases.add(`gate down ${id}`);
      state.gateDoorSwapTick = w.tick;
      note('three_years_metal_gate', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, down: id, ...(worn ? { worn: true } : {}) });
    }
    return;
  }
}

/**
 * T-1471: a tunnel walled up that is still a way in: every tile of its route and its mouth passable to a Gloam
 * walker, and a side of its mouth on its level passable too. Walled beside its mouth (`besideWalls`), a tunnel
 * keeps the sides whose walls would part the fortress, and its stair is cut off from the outside only once its top
 * is filled (`keepShaftsFilled`). On `three-years-p4-3` at shift 150 (`a0143060`) the sapper of day 243 dug from
 * the hillside's ramp at (34, 16, 32) a step in and down into the gatehouse shaft at (34, 17, 31); three of the
 * mouth's sides were walled, the fourth kept, and its top was not filled (`shaftTops` stopped a step short), so
 * the raid of day 290 walked in by it to the stair's foot, with nothing keeping the line locked for it.
 */
export function tunnelStillOpen(w: TestWorld, t: { into: number; route: readonly number[] }): boolean {
  const pathing = w.readers.pathing;
  const gloam = { faction: 'hostile:gloam' } as const;
  const path = t.route[t.route.length - 1] === t.into ? t.route : [...t.route, t.into];
  if (t.into < 0 || t.route.length < 2 || !path.every((r) => r >= 0 && pathing.passable(r, 'walker', gloam))) return false;
  // A step down or up the route is still a stair at both ends (a floor laid over a filled top is not).
  const down = (k: number): boolean => k === TileKind.StairsDown || k === TileKind.StairsUpDown;
  const up = (k: number): boolean => k === TileKind.StairsUp || k === TileKind.StairsUpDown;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1]!, b = path[i]!;
    const dz = w.map.zOf(b) - w.map.zOf(a);
    if (dz === 0) continue;
    const [hi, lo] = dz < 0 ? [a, b] : [b, a];
    if (!down(w.map.kindAt(hi)) || !up(w.map.kindAt(lo))) return false;
  }
  const route = new Set(path);
  return [[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => {
    const n = w.map.offset(t.into, dx!, dy!, 0);
    return n >= 0 && !route.has(n) && pathing.passable(n, 'walker', gloam);
  });
}

/** T-982: how far round a tunnel's mouth, on its level, `besideWalls` looks for the fortress's tiles joined (*unmeasured*). */
export const BESIDE_LOOK = 8;

/**
 * T-982: the most of the floors beside a tunnel's mouth (`sides`) that can be walled while every
 * tile a dwarf may stand on beside the mouth and the walls stays joined to the others on the
 * mouth's level within BESIDE_LOOK tiles, the mouth itself left out (it is forbidden with the
 * tunnel's inside): none when no choice keeps them joined. A drift's dead end beside the mouth is
 * walled with the mouth, and nothing is left beyond it. On `three-years-p4-3` at
 * shift 0 (T-910's change sweep, `33418bb1`, run 47991490325) a tunnel came up by a stair into the
 * cave farm beside the tile the gate's stair opens onto, and the wall on that tile (day 302) shut
 * the farm and its 300 plants off from the halls: no brew or meal again, the drink gone by day 315,
 * and 30 dead of thirst and hunger by day 335 (T-982's probe, run 48532427081). A wall that would
 * part the fortress is left out, as a player walls a stair's sides that lead nowhere; the tunnel's
 * top is still sealed (`shaftTops`).
 */
export function besideWalls(w: TestWorld, mouth: number, sides: readonly number[]): number[] {
  const map = w.map;
  const pathing = w.readers.pathing;
  const mx = map.xOf(mouth), my = map.yOf(mouth);
  const four = (t: number): number[] => [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => map.offset(t, dx!, dy!, 0)).filter((n) => n >= 0);
  const open = (t: number, cut: ReadonlySet<number>): boolean => !cut.has(t) &&
    Math.max(Math.abs(map.xOf(t) - mx), Math.abs(map.yOf(t) - my)) <= BESIDE_LOOK && pathing.passable(t, 'walker', { faction: 'fortress' });
  const joined = (cut: ReadonlySet<number>): boolean => {
    const edge = [...cut].flatMap(four).filter((n) => open(n, cut));
    if (edge.length === 0) return true;
    const seen = new Set([edge[0]!]);
    const todo = [edge[0]!];
    while (todo.length > 0) for (const n of four(todo.pop()!)) if (!seen.has(n) && open(n, cut)) { seen.add(n); todo.push(n); }
    return edge.every((e) => seen.has(e));
  };
  // The most sides (at most four, so every choice is tried), the first in `sides`' order on a tie.
  let best: number[] | null = null;
  for (let mask = (1 << sides.length) - 1; mask >= 0; mask -= 1) {
    const walls = sides.filter((_, k) => (mask & (1 << k)) !== 0);
    if (best !== null && walls.length <= best.length) continue;
    if (joined(new Set([mouth, ...walls]))) best = walls;
  }
  return best ?? [];
}

/**
 * T-824: a tunnel the Gloam's sappers dug into the fortress stays open to the next raid, so once
 * the alert is Calm and no threat party is on the map, a built wall goes up in it, as a player walls
 * it up: on the tunnel's floor tile nearest the fortress, or, where the tunnel is all stairs, on the
 * tile of the fortress it broke into. Built walls also stop the next sapper there (18 § Siege breakers).
 */
function keepTunnelsWalled(w: TestWorld, state: FortressState): void {
  const tunnels = state.tunnels ?? [];
  if (tunnels.every((t) => t.walled) || w.game.world.fortress.alert !== 'calm') return;
  const ent = w.game.world.entities;
  if (ent.with(C.Party).some((id) => { const p = ent.get(id, C.Party); return p !== undefined && p.purpose !== 'caravan' && p.state !== 'gone'; })) return;
  const buildings = w.readers.of<BuildingsReader>('14');
  const wallable = (t: number): boolean => t >= 0 && w.map.kindAt(t) === TileKind.Floor && buildings.at(t) === 0 && buildings.ghost('wall', t, 0).reason === null;
  for (const t of tunnels) {
    if (t.walled) continue;
    const dug = t.route.slice(1, -1).reverse();
    const at = dug.find(wallable) ?? (wallable(t.into) ? t.into : -1);
    // T-884: a tunnel that is all stairs into a stair it cut up from the fortress's floor (a coal
    // drift two levels down, cut down into from the ground) has no tile a wall goes on (a wall goes
    // on a floor or open ground, not a stair), so the floors beside its mouth on the mouth's level
    // are walled instead, shutting it off from the fortress. In the change's six-year probe of
    // `three-years-p4-4` such a tunnel of day 273 stood open, and the raid of day 332 came in by it.
    // T-982: only those whose walling leaves the fortress round the mouth joined (`besideWalls`).
    const beside = at >= 0 ? [] : besideWalls(w, t.into, [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dy]) => w.map.offset(t.into, dx!, dy!, 0)).filter(wallable));
    // T-922: the tunnel's inside, in front of its wall (with its mouth when it is walled beside it),
    // is forbidden to the fortress before the wall goes up, and only with none of its creatures in
    // it, so that no builder stands in it to build and nobody is shut in (`forbidInside`).
    const k = at < 0 ? -1 : t.route.lastIndexOf(at);
    const end = k > 0 && k < t.route.length - 1 ? k : beside.length > 0 ? t.route.length : t.route.length - 1;
    if (!forbidInside(w, state, insideOf(w, state, t.route, end))) continue;
    t.walled = true;
    t.walledAt = w.tick;
    t.insideEnd = end;
    const placed = (at >= 0 ? [at] : beside).filter((tile) =>
      command(w, { type: 'PlaceBuilding', buildingType: 'wall', origin: tile, orientation: 0, materialChoice: 0, priority: KIT_FIRST }).ok);
    t.sealed = placed.length > 0;
    if (placed.length > 0) {
      note('three_years_tunnel_walled', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, tiles: placed.map((p) => [w.map.xOf(p), w.map.yOf(p), w.map.zOf(p)]) });
    } else {
      note('three_years_tunnel_walled', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, failed: true });
    }
  }
}

/**
 * T-893: the tops of the stairs a tunnel cut down from the open ground. From each stair on its route
 * (not its end, the fortress's tile it broke into), up the stairs to the topmost, kept when that is
 * a natural down stair open to the sky. And, for a route that starts on open ground (its party's,
 * under the sky), its first stair cut down on that level, open to the sky or not: a tunnel dug level
 * from a hollow into the soil before it went down (on `three-years-p4-1`, from the ground a level
 * lower north of the gate) has its top under the ground's soil, beside the open ground. Kept with
 * no building on it, as a stair, or as the open tile over the stair below once channelled. The
 * gate's own stair is never one.
 */
export function shaftTops(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'tunnels' | 'heardTunnels'>): number[] {
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const gx = state.cx + 6, gy = state.cy + 6;
  const upward = (k: number): boolean => k === TileKind.StairsUp || k === TileKind.StairsUpDown;
  const downward = (k: number): boolean => k === TileKind.StairsDown || k === TileKind.StairsUpDown;
  const gate = (t: number): boolean => map.xOf(t) === gx && map.yOf(t) === gy;
  const tops = new Set<number>();
  // A stair cut down from `t`, or the open tile over the stair below once `t` was channelled.
  const keep = (t: number): void => {
    if (t < 0 || gate(t) || map.hasFlag(t, TileFlag.Constructed) || buildings.at(t) !== 0) return;
    const below = map.below(t);
    if (map.kindAt(t) === TileKind.StairsDown || (map.kindAt(t) === TileKind.Open && below >= 0 && upward(map.kindAt(below)))) tops.add(t);
  };
  const routes = [...(state.tunnels ?? []).map((t) => t.route), ...(state.heardTunnels ?? [])];
  for (const route of routes) {
    for (const r of route.slice(0, -1)) {
      if (r < 0 || gate(r)) continue;
      let t = r;
      for (let up = map.above(t); upward(map.kindAt(t)) && up >= 0 && downward(map.kindAt(up)); up = map.above(t)) t = up;
      const up = map.above(t);
      if (map.kindAt(t) === TileKind.StairsDown && map.hasFlag(t, TileFlag.Outdoor)) keep(t);
      else if (upward(map.kindAt(t)) && up >= 0 && map.kindAt(up) === TileKind.Open && map.hasFlag(up, TileFlag.Outdoor)) keep(up);
    }
    const start = route[0] ?? -1;
    if (start < 0 || !map.hasFlag(start, TileFlag.Outdoor)) continue;
    // T-1471: down to the route's end too: a tunnel of three tiles, from a hillside ramp a step in and down into the
    // fortress, cuts its stair down onto the tile it breaks into.
    for (let k = 0; k + 1 < route.length && map.zOf(route[k]!) === map.zOf(start); k += 1) {
      if (map.zOf(route[k + 1]!) < map.zOf(route[k]!)) {
        keep(route[k]!);
        break;
      }
    }
  }
  return [...tops].sort((a, b) => a - b);
}

/**
 * T-907: the floors a tunnel dug under a roof (not open to the sky), which a walled tunnel leaves in
 * front of its wall and a tunnel heard and not through leaves whole: the tiles its digger dug on
 * its route (not its start, the party's ground, nor its end, the fortress's tile), each still a
 * natural floor with no building or zone on it. A heard tunnel's route is its plan, dug in order, so
 * its tiles stop at the first not yet dug. On `three-years-p4-1` at peril 4 (T-893's final probe,
 * run 47592130724) day 485's tunnel dug west from the hollow north of the gate, a level down, through
 * (2, −6, −1) and (2, −5, −1), and was walled at the second; the first stayed the outside's, under the
 * ground, a party's loiter tile nearer the hearth than any on the ground. Day 569's sapper started
 * there and cut its stair down into an ore drift (18 dead); day 653's started from that stair's top,
 * never filled since its route did not start under the sky, and dug into old stairs (15 dead).
 */
export function leftoverFloors(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'tunnels' | 'heardTunnels'>): number[] {
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const gx = state.cx + 6, gy = state.cy + 6;
  const floors = new Set<number>();
  const routes = [...(state.tunnels ?? []).map((t) => t.route), ...(state.heardTunnels ?? [])];
  for (const route of routes) {
    for (const t of route.slice(1, -1)) {
      if (t < 0) continue;
      if (map.kindAt(t) === TileKind.Wall && !map.hasFlag(t, TileFlag.Constructed)) break;
      if (map.kindAt(t) !== TileKind.Floor || map.hasFlag(t, TileFlag.Constructed) || map.hasFlag(t, TileFlag.Outdoor)) continue;
      if ((map.xOf(t) === gx && map.yOf(t) === gy) || buildings.at(t) !== 0 || buildings.zoneAt(t) !== 0) continue;
      floors.add(t);
    }
  }
  return [...floors].sort((a, b) => a - b);
}

const STAIR_KINDS: readonly number[] = [TileKind.StairsUp, TileKind.StairsDown, TileKind.StairsUpDown];
const WALK_KINDS: readonly number[] = [TileKind.Floor, TileKind.Ramp, TileKind.Sapling, TileKind.Shrub, ...STAIR_KINDS];
/** T-922: a fortress walker's mover, for which a forbidden tile is impassable (22 § Passability). */
const FORTRESS_MOVER = { faction: 'fortress' } as const;

/**
 * T-922: the inside of a tunnel's route, the part its seals shut off: the tiles its digger dug past its
 * start and before `end` (the wall's tile on its route, the route's length for one walled beside its
 * mouth, which takes its mouth in), each still walkable, and not built on. A heard tunnel's stop at its
 * first tile not dug (`leftoverFloors`). Its stairs' tops are left out, the miner stands on one to
 * channel it, and so are its floors open to the sky (ground like the rest) and the gate's stair.
 */
export function insideOf(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy'>, route: number[], end: number, tops: ReadonlySet<number> = new Set()): number[] {
  const map = w.map;
  const gx = state.cx + 6, gy = state.cy + 6;
  const out: number[] = [];
  for (let i = 1; i < Math.min(end, route.length); i += 1) {
    const t = route[i]!;
    if (t < 0) continue;
    const kind = map.kindAt(t);
    if (kind === TileKind.Wall && !map.hasFlag(t, TileFlag.Constructed)) break;
    if (!WALK_KINDS.includes(kind) || map.hasFlag(t, TileFlag.Constructed) || tops.has(t)) continue;
    if ((map.xOf(t) === gx && map.yOf(t) === gy) || (!STAIR_KINDS.includes(kind) && map.hasFlag(t, TileFlag.Outdoor))) continue;
    out.push(t);
  }
  return out;
}

/**
 * T-922: the insides of every tunnel walled or heard (`insideOf`). A tunnel that broke through was
 * heard too (its `TunnelClose`), and its heard route runs on past its wall to the fortress's tile:
 * nothing from its wall on is inside, for the wall's builder stands there. On `three-years-p4-1`
 * (the change on `15636ac4`, run 47981534280) the heard route of day 231's tunnel forbade the stair
 * beyond its wall, the wall's only stand tile; it was never built, the tunnel stayed joined to the
 * cave farm, and the later tunnels broke into its stairs.
 */
export function tunnelInside(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'tunnels' | 'heardTunnels'>): Set<number> {
  const tops = new Set(shaftTops(w, state));
  const inside = new Set<number>();
  const beyond = new Set<number>();
  for (const t of state.tunnels ?? []) {
    const end = t.insideEnd ?? t.route.length - 1;
    for (const i of insideOf(w, state, t.route, end, tops)) inside.add(i);
    // (One walled beside its mouth has its mouth inside.)
    if (end < t.route.length) for (const i of [...t.route.slice(end), t.into]) beyond.add(i);
  }
  for (const route of state.heardTunnels ?? []) for (const i of insideOf(w, state, route, route.length - 1, tops)) if (!beyond.has(i)) inside.add(i);
  return inside;
}

/**
 * T-922: a player who seals a tunnel first sees nobody is in it and forbids it (03 § Restricted
 * traffic), so that no dwarf goes in after: no builder stands in it to build a wall, and no hauler or
 * soldier is shut in as its top is channelled. On `three-years-p4-1` (master `15636ac4`, run
 * 47852971325) two dwarves starved in tunnels' stairs a level under the gate's ground after the
 * builders of the walls in front of a tunnel's wall (T-907) came in from the hollow (T-913) and stood
 * on the far side of the wall they built, in the stairs of an older tunnel beside it whose top was
 * filled: a builder stands on the walkable tile beside the wall nearest it as the crow flies, and the
 * fortress lay that way. Returns false, and forbids nothing, while one of the fortress's creatures
 * stands on `tiles` and can still walk out (its tile is joined to the halls or to the ground outside
 * the gate); the sealing waits for it. One already shut in waits for nothing.
 */
function forbidInside(w: TestWorld, state: FortressState, tiles: readonly number[]): boolean {
  // Tiles forbidden before were empty then, and nobody of the fortress has walked in since.
  const terrain = w.readers.of<TerrainReader>('03');
  const fresh = tiles.filter((t) => !terrain.isForbidden(t));
  if (fresh.length === 0) return true;
  const set = new Set(fresh);
  const ent = w.game.world.entities;
  const pathing = w.readers.pathing;
  const gx = state.cx + 6, gy = state.cy + 6;
  const free = new Set([w.index(gx, gy, state.hallZ), w.index(gx, gy - 2, state.z), w.index(gx, gy + 2, state.z)]
    .filter((t) => t >= 0).map((t) => pathing.labelOf(t, 'walker')).filter((l) => l !== 0));
  for (const id of ent.with(C.Position)) {
    if (!ent.alive(id) || ent.get(id, C.Creature)?.faction !== 'fortress') continue;
    const q = ent.get(id, C.Position)!;
    const t = w.index(q.x, q.y, q.z);
    if (set.has(t) && free.has(pathing.labelOf(t, 'walker'))) return false;
  }
  command(w, { type: 'SetTraffic', tiles: fresh, mode: 'forbidden' });
  return true;
}

/**
 * T-913: the open ground beside a tunnel's stair on a level under its start's, from which a walker
 * steps onto the stair. A wall cannot go on a stair and an up/down stair cannot be channelled (03 §
 * Tile transitions), so a stair cut down through the level of a hollow beside it stays the outside's
 * once its top is filled, and so does its foot: on `three-years-p4-1` (T-907's probe, run 47692079500)
 * day 324's stair from the ground at (3, −5, 0) went down through (3, −5, −1), beside the hollow's
 * ramp at (4, −5, −1), and the sappers of days 372, 427 and 478 started at its foot (3, −5, −2).
 * The ground beside such a stair is filled instead (`keepShaftsFilled`).
 */
export function hollowSides(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'tunnels' | 'heardTunnels'>, inside: ReadonlySet<number>): number[] {
  const map = w.map;
  const pathing = w.readers.pathing;
  const buildings = w.readers.of<BuildingsReader>('14');
  const gx = state.cx + 6, gy = state.cy + 6;
  const routes = [...(state.tunnels ?? []).map((t) => t.route), ...(state.heardTunnels ?? [])];
  const onRoute = new Set(routes.flat());
  const out = new Set<number>();
  for (const route of routes) {
    const start = route[0] ?? -1;
    if (start < 0) continue;
    for (const s of route.slice(1, -1)) {
      if (s < 0) continue;
      if (map.kindAt(s) === TileKind.Wall && !map.hasFlag(s, TileFlag.Constructed)) break;
      if (!STAIR_KINDS.includes(map.kindAt(s)) || map.zOf(s) >= map.zOf(start)) continue;
      for (const n of map.neighbors8(s)) {
        if (onRoute.has(n) || inside.has(n) || (map.xOf(n) === gx && map.yOf(n) === gy) || !map.hasFlag(n, TileFlag.Outdoor) || buildings.at(n) !== 0) continue;
        if (![TileKind.Floor, TileKind.Ramp, TileKind.Sapling, TileKind.Shrub].includes(map.kindAt(n) as TileKind)) continue;
        if (pathing.edges(n, 'walker').some(([to]) => to === s)) out.add(n);
      }
    }
  }
  return [...out].sort((a, b) => a - b);
}

/**
 * T-913: the hollow keeps a way out with `sides` filled: from the walkable tiles beside them on their
 * level (not themselves, nor a tunnel's inside), a walk reaches the ground outside the gate's doors. Otherwise
 * the fill would shut the hollow, and whoever is in it, off.
 */
function hollowKeepsAWay(w: TestWorld, state: FortressState, sides: readonly number[], inside: ReadonlySet<number>): boolean {
  const pathing = w.readers.pathing;
  const gx = state.cx + 6, gy = state.cy + 6;
  const goal = new Set([w.index(gx, gy - 2, state.z), w.index(gx, gy + 2, state.z)].filter((t) => t >= 0));
  const blocked = new Set([...sides, ...inside]);
  const seen = new Set<number>();
  const todo: number[] = [];
  // From the hollow's tiles beside them on their level (a ramp's own way up goes with it).
  for (const s of sides) for (const [n] of pathing.edges(s, 'walker')) if (w.map.zOf(n) === w.map.zOf(s) && !blocked.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); }
  if (todo.length === 0) return true;
  while (todo.length > 0 && seen.size < 6000) {
    const t = todo.shift()!;
    if (goal.has(t)) return true;
    for (const [n] of pathing.edges(t, 'walker')) if (!blocked.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); }
  }
  return false;
}

/**
 * T-913: a ramp beside a tunnel's stair is channelled before it is walled (a wall goes on a floor or
 * open ground), and a channel turns the natural wall under it into a ramp: only where that ramp would
 * join nothing walkable but the tunnel's inside.
 */
function channelKeepsShut(w: TestWorld, n: number, inside: ReadonlySet<number>): boolean {
  const map = w.map;
  const below = map.below(n);
  if (below < 0) return false;
  if (map.kindAt(below) !== TileKind.Wall || map.hasFlag(below, TileFlag.Constructed)) return true;
  return map.neighbors8(below).every((m) => inside.has(m) || !w.readers.pathing.passable(m, 'walker'));
}

/**
 * T-893: a walled tunnel's stairs from the ground stay open, in the outside's walker region, and a
 * party's loiter tile, the nearest it can reach to the hearth, is then their foot two levels down:
 * the next sapper plans from there, and its tunnel reaches four levels under the surface, below
 * the soil lining's two. On `three-years-p4-1` at peril 4 the sapper of day 324 started from the foot
 * of day 273's tunnel (all stairs), dug one tile of soil and cut down into an ore drift off the gate's
 * shaft three levels down: five dead in the shaft. So once the alert is Calm and no threat party is
 * on the map, the script fills such a stair in as a player would: the down stair on the ground is
 * channelled out, and a built floor is laid over the hole (a floor goes on open ground over a stair).
 * The stairs below are left, cut off. A built floor also stops a stair being cut there again (18 §
 * Siege breakers, diggers). A tunnel heard and not through is filled in so too. A top under the
 * ground's soil (cut down beside a hollow's open ground) is walled up instead of floored: a floor
 * there would be walkable from the hollow beside it, and on `three-years-p4-1` (run 47500576923) it
 * joined the hollow to an older tunnel's stairs beside it, filled at the top, and day 417's sapper
 * started from their foot two levels down.
 * T-907: a tunnel's floors dug under a roof (`leftoverFloors`) get a built wall each, as the soil
 * they were dug from: walled at its tile nearest the fortress, a tunnel dug level from a hollow
 * left its other floors the outside's, inside the soil, and the next sappers started there.
 * T-922: the tunnels' insides are forbidden first, with nobody in them (`forbidInside`), and so a
 * floor is walled only from a tile beside it a dwarf may stand on: one the outside or the fortress
 * reaches. A floor deep in a tunnel, with only its inside beside it, is left: it is shut off with
 * the inside once the tops and the hollow's sides (T-913) are filled.
 * T-913: the open ground beside a tunnel's stair under the start's level (`hollowSides`) is walled,
 * a ramp channelled first, while the hollow keeps another way out.
 */
function keepShaftsFilled(w: TestWorld, state: FortressState): void {
  if ((state.tunnels ?? []).length + (state.heardTunnels ?? []).length === 0 || w.game.world.fortress.alert !== 'calm') return;
  const ent = w.game.world.entities;
  if (ent.with(C.Party).some((id) => { const p = ent.get(id, C.Party); return p !== undefined && p.purpose !== 'caravan' && p.state !== 'gone'; })) return;
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const inside = tunnelInside(w, state);
  if (!forbidInside(w, state, [...inside])) return;
  const channel: number[] = [];
  const floors: number[] = [];
  const walls: number[] = [];
  // T-922 (and T-915's probe of `defence-year-6` at cadence 30, run 47956896933: on day 59 a floor went
  // over a channelled top with a dwarf on the stair a level under it, who died of thirst there on day
  // 77): no top is channelled, floored or walled while one of the fortress's creatures stands on the
  // stairs under it, whatever its walker region; the next look tries again.
  const tops = shaftTops(w, state);
  const standing = new Set<number>();
  if (tops.length > 0) for (const id of ent.with(C.Position)) {
    if (!ent.alive(id) || ent.get(id, C.Creature)?.faction !== 'fortress') continue;
    const q = ent.get(id, C.Position)!;
    standing.add(w.index(q.x, q.y, q.z));
  }
  const occupiedBelow = (t: number): boolean => {
    for (let b = map.below(t); b >= 0 && STAIR_KINDS.includes(map.kindAt(b)); b = map.below(b)) if (standing.has(b)) return true;
    return false;
  };
  // T-1876: nor one whose stair is the only way out of a room of the hall, or of a pocket with somebody in it; what else
  // of a pocket lies under it is forbidden with the tunnel's inside, so that nobody goes in before it is filled:
  // on `three-years-p4-1` (`708284a69`) day 920's channel took the stair from under which a room of the hall was reached,
  // with a builder and a planter in it, and both starved.
  const shutsIn = (t: number): boolean => {
    const from = map.below(t);
    if (from < 0 || !STAIR_KINDS.includes(map.kindAt(from))) return false;
    const pocket = new Set([from]);
    const out = new Set([w.index(state.cx + 6, state.cy + 6, state.z), w.index(state.cx + 6, state.cy + 6, state.hallZ)]);
    for (const p of pocket) {
      if (out.has(p) || pocket.size > POCKET) return false;
      for (const [n] of w.readers.pathing.edges(p, 'walker')) if (n !== t) pocket.add(n);
    }
    if ([...pocket].some((p) => standing.has(p) || (map.kindAt(t) === TileKind.StairsDown && buildings.zoneAt(p) !== 0))) return true;
    const more = [...pocket].filter((p) => !tops.includes(p) && !terrain.isForbidden(p));
    if (more.length > 0) command(w, { type: 'SetTraffic', tiles: more, mode: 'forbidden' });
    return false;
  };
  // T-1471: a top the tunnel's inside was forbidden with (`forbidInside`, before it was a top) is let again: a
  // channel is dug standing on its tile (`jobTypes` workTile `at`), and a forbidden tile is no stand tile. On
  // `three-years-p4-3` at shift 150 the short tunnel's stair, forbidden on day 245, stood designated and undug.
  const terrain = w.readers.of<TerrainReader>('03');
  const unforbid: number[] = [];
  const round: number[] = [];
  for (const t of tops) {
    if (occupiedBelow(t) || shutsIn(t)) continue;
    if (map.kindAt(t) === TileKind.StairsDown) {
      if (terrain.isForbidden(t)) unforbid.push(t);
      // T-1876: whoever crosses it as it opens falls in: they go round it where they can.
      else if (map.designationAt(t) !== Designation.Channel) round.push(t);
      if (map.designationAt(t) !== Designation.Channel) channel.push(t);
      continue;
    }
    const fill = map.hasFlag(t, TileFlag.Outdoor) ? 'floor' : 'wall';
    if (buildings.ghost(fill, t, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: fill, origin: t, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, ['bad_placement', 'occupied']).ok) {
      (fill === 'floor' ? floors : walls).push(t);
    }
  }
  // T-907: and a tunnel's floors dug under a roof, in front of its wall or of a tunnel heard and not
  // through, are walled up as the soil they were dug from, so no party stands inside the soil.
  const leftover: number[] = [];
  const standable = (t: number): boolean => map.neighbors8(t).some((n) => buildings.at(n) === 0 && w.readers.pathing.passable(n, 'walker', FORTRESS_MOVER));
  for (const t of leftoverFloors(w, state)) {
    if (standable(t) && buildings.ghost('wall', t, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: 'wall', origin: t, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, ['bad_placement', 'occupied']).ok) leftover.push(t);
  }
  // T-913: the open ground beside a tunnel's stair under the ground, chosen once while the hollow
  // keeps a way out, is walled; a ramp is channelled first, where that opens nothing.
  // Ground left as the hollow's only way out is looked at again once a day.
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  const sides = new Set(state.hollowSides ?? []);
  const fresh = hollowSides(w, state, inside).filter((n) => !sides.has(n));
  const key = `${day}:${fresh.join()}`;
  if (fresh.length > 0 && state.hollowKept !== key) {
    if (hollowKeepsAWay(w, state, [...sides, ...fresh], inside)) for (const n of fresh) sides.add(n);
    else {
      if (state.hollowKept?.endsWith(`:${fresh.join()}`) !== true) note('three_years_hollow_side', { day, kept: fresh.map((p) => [map.xOf(p), map.yOf(p), map.zOf(p)]) });
      state.hollowKept = key;
    }
  }
  state.hollowSides = [...sides].sort((a, b) => a - b);
  const side: number[] = [];
  for (const n of state.hollowSides) {
    if (buildings.at(n) !== 0 || map.hasFlag(n, TileFlag.Constructed)) continue;
    if (map.kindAt(n) === TileKind.Ramp) {
      if (map.designationAt(n) === Designation.None && channelKeepsShut(w, n, inside)) {
        channel.push(n);
        // The ramp the channel leaves under it lies beside the stair's foot: forbidden too, so no
        // builder of the wall over it stands there (T-922).
        const below = map.below(n);
        if (below >= 0 && map.kindAt(below) === TileKind.Wall && !map.hasFlag(below, TileFlag.Constructed)) command(w, { type: 'SetTraffic', tiles: [below], mode: 'forbidden' });
      }
    } else if (buildings.ghost('wall', n, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: 'wall', origin: n, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, ['bad_placement', 'occupied']).ok) side.push(n);
  }
  if (unforbid.length + round.length > 0) command(w, { type: 'SetTraffic', tiles: [...unforbid, ...round], mode: 'restricted' });
  if (channel.length > 0) command(w, { type: 'Designate', kind: 'channel', priority: KIT_FIRST, tiles: channel }, ['precondition_failed']);
  if (channel.length + floors.length + walls.length + leftover.length + side.length > 0) {
    const at = (ts: number[]): number[][] => ts.map((p) => [map.xOf(p), map.yOf(p), map.zOf(p)]);
    note('three_years_shaft_filled', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, channel: at(channel), floor: at(floors), wall: at(walls),
      ...(leftover.length > 0 ? { leftover: at(leftover) } : {}), ...(side.length > 0 ? { side: at(side) } : {}) });
  }
}

/**
 * T-826: a Gloam powder crew's charge, its fuse lit and not yet gone off, whose blast or knock-down
 * reaches `tile` (Chebyshev, with a tile to spare, on the charge's levels).
 */
function fuseNear(w: TestWorld, tile: number): boolean {
  const ent = w.game.world.entities;
  const x = w.map.xOf(tile), y = w.map.yOf(tile), z = w.map.zOf(tile);
  for (const pId of ent.with(C.Party)) {
    const plan = ent.get(pId, C.Party)?.breach?.['powder'];
    if (plan?.litAt === undefined || plan.outcome !== undefined || plan.tile < 0) continue;
    const reach = ((plan.kegs ?? 1) >= 2 ? 2 : 1) + 3;
    const dz = z - w.map.zOf(plan.tile);
    if (dz >= -2 && dz <= 4 && Math.max(Math.abs(x - w.map.xOf(plan.tile)), Math.abs(y - w.map.yOf(plan.tile))) <= reach) return true;
  }
  return false;
}

/**
 * T-827: a squad is stationed at its post under the alert; a post no walker can stand on (in the
 * six-year probe of `playtest-1126-p2`, Year 6, the gatehouse stair) is noted, and the squad keeps
 * where it stands, as a player's order to an open shaft would be refused.
 */
function stationAt(w: TestWorld, squadId: number, tile: number): void {
  if (command(w, { type: 'SquadOrder', squadId, order: { kind: 'station', tile } }, ['bad_placement']).ok) return;
  const below = w.map.validIndex(tile - w.map.w * w.map.h) ? w.map.kindAt(tile - w.map.w * w.map.h) : -1;
  note('three_years_post_unstandable', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, tile, kind: w.map.kindAt(tile), below,
    building: w.readers.of<BuildingsReader>('14').at(tile) });
}

/** T-835: the days before sappers can first come that the script lines the soil at the gate's foot. */
const SAPPER_LEAD_DAYS = 28;

/** T-908: the cost of digging through a tile under the cave farm that is not to be walled, against 1 for one that is (`keepFarmUnderside`). */
const UNDER_FARM_DETOUR = 100;

/** T-884: the most dug tiles in front of the second line that the soil lining looks round (a bound on its search). */
const SOIL_LINING_TILES = 2000;

/**
 * T-893: the levels the soil lining lines: from the one under the gate down to `SAPPER_DEPTH`
 * levels below the lowest open ground a party can stand on outside within `SAPPER_START_RADIUS` of
 * the gate's stair (a tile under the sky in the region of the tiles outside the gate's doors), and
 * above the halls. A tunnel keeps within `SAPPER_DEPTH` levels of the level it starts on, which is its
 * party's loiter tile's. On flat ground that is the two levels under the gate; on `three-years-p4-1`
 * the ground north of the gate lies a level lower (relief), and the tunnels of its Years 4 and 5
 * started there and came in three levels down, into the drifts off the shaft.
 */
export function liningLevels(w: TestWorld, state: Pick<FortressState, 'cx' | 'cy' | 'z' | 'hallZ'>): number[] {
  const map = w.map;
  const pathing = w.readers.pathing;
  const gx = state.cx + 6, gy = state.cy + 6;
  const outside = new Set([-2, 2].map((dy) => w.index(gx, gy + dy, state.z)).filter((t) => t >= 0).map((t) => pathing.labelOf(t, 'walker')).filter((l) => l !== 0));
  let lowest = state.z;
  for (let dy = -SAPPER_START_RADIUS; dy <= SAPPER_START_RADIUS; dy += 1) for (let dx = -SAPPER_START_RADIUS; dx <= SAPPER_START_RADIUS; dx += 1) {
    if (!map.inBounds(gx + dx, gy + dy, state.z)) continue;
    for (let z = lowest - 1; z > state.hallZ; z -= 1) {
      const t = w.index(gx + dx, gy + dy, z);
      if (map.hasFlag(t, TileFlag.Outdoor) && outside.has(pathing.labelOf(t, 'walker'))) lowest = z;
    }
  }
  const levels: number[] = [];
  for (let z = state.z - 1; z >= lowest - SAPPER_DEPTH && z > state.hallZ; z -= 1) levels.push(z);
  return levels;
}

/**
 * T-835: the first day sappers can come with a raid, or null below their renown floor. T-827: read
 * from the Threats panel's Breakers row (18 § Siege breakers, the schedule preview), as a player who
 * has read "sappers from Spring, Y3" would, rather than from the content row.
 */
function sapperFirstDay(w: TestWorld): number | null {
  const threats = w.readers.of<ThreatsReader>('18');
  const sapper = threats.breakerPreview().find((b) => b.role === 'sapper');
  if (sapper === undefined || threats.renown() < sapper.renown) return null;
  const season = ['spring', 'summer', 'autumn', 'winter'].indexOf(sapper.season);
  return (sapper.year - 1) * DAYS_PER_YEAR + Math.max(0, season) * (DAYS_PER_YEAR / 4);
}

/** T-927: the raw stones looked at to choose the soil lining's stone, nearest first (*unmeasured*). */
export const LINING_STONE_LOOK = 40;

/**
 * T-927: the material the soil lining's walls are built of: the stone most found among the
 * LINING_STONE_LOOK raw stones nearest the wall's tile within a walker's reach (flux stones, which
 * the smelter wants, aside; the lowest index on a tie), as a player who knows that powder crews come
 * builds the lining of stone. A wall of any material (`materialChoice: 0`) may be of logs, and a
 * blast lights every burnable tile in its shape and the ring of 1 around it (03 § Blasting): on
 * `three-years-p4-1` the charges at the gate's doors on days 349 and 323 burnt the lining's log walls
 * a level down to floors, gaps a sapper digs through. 0, any material, when no stone is in reach,
 * since a wall of logs is better than none.
 */
export function liningStone(w: TestWorld, tile: number): number {
  const items = w.readers.of<ItemsReader>('13');
  const materials = w.game.registry.table<{ id: string; class: string; tags?: readonly string[] }>('materials');
  const units = new Map<number, number>();
  for (const id of items.findItems({ type: w.game.registry.table('items').index('raw_stone') }, LINING_STONE_LOOK, tile, 'walker')) {
    const it = w.game.world.entities.get(id, C.Item);
    const material = materials.byIndex(it?.material ?? -1);
    if (it === undefined || material === undefined || material.class !== 'stone' || material.tags?.includes('flux') === true) continue;
    units.set(it.material, (units.get(it.material) ?? 0) + it.count);
  }
  let best = 0, most = 0;
  for (const [m, n] of [...units].sort((a, b) => a[0] - b[0])) if (n > most) { best = m; most = n; }
  return best;
}

/**
 * T-835 (T-824's cost, the orchestrator's 2026-11-30 note): a sapper digs soil only and never
 * anything built (18 § Siege breakers, diggers), and every tunnel of T-824's sweep was one stair from
 * the open ground beside the gate and one tile of soil into the cave farm, which the script digs in
 * the soil one level under the surface beside the stair. So where raids come, a season before sappers
 * can (or once a tunnel has been dug), the script lines the soil at the gate's foot, as a player
 * who has read "with sappers" would: every natural soil wall beside the cave farm or the stair
 * shaft, on the two levels below the surface (a tunnel keeps within two levels of where it starts),
 * is dug and walled (a built wall), and the open ground over the cave farm is paved, so that no
 * stair is cut down into it (a stair is cut only from a natural floor). Soil under the farm is left:
 * a tunnel that comes up from below takes three stairs and more digging, heard long before.
 * (T-908: no longer; once T-903 paved the drifts, the cheapest way in on `three-years-p4-1` was a
 * level under the farm's lining wall and a stair up into a plot, so the soil under the farm is dug
 * and walled too, `keepFarmUnderside`.)
 * Looked at once a day while the alert is Calm.
 * T-884: on `three-years-p4-4` at peril 4 every sapper's tunnel started on the open ground just
 * outside the gate and came in beside what the lining did not line: the cave strips dug off the
 * farm (a stair cut down from the ground north of the north door into the soil beside a strip,
 * one tile of digging, on days 273, 332 and 393 at `9eb165b9`) and a coal drift two levels down
 * beside the shaft (day 381 on master `9dddc3b5`). So the lining takes every dug tile in front of the second
 * line on its two levels, found from the shaft, and paves the gate's own ground over soil (but for
 * its walls, doors and stair and the tiles outside its doors, which are put back after a breach)
 * and the ground over a dug tile two levels down with soil between.
 * T-891: on `three-years-p4-2` (day 370) a siege's sapper dug from the open ground behind the
 * gallery, one stair down and two tiles of soil, into the gallery's stairwell one level down: behind
 * the second line, which was locked with the fortress behind it, and 49 died in the halls. The
 * stairwell had been dug through soil (`stairFits` takes any natural wall). So once the gallery is
 * closed, the lining takes its stairwell too, on every level down to its foot (the soil beside it
 * dug and walled), and paves the room's floor over soil, the fortress's side of the hatch, so that
 * no stair is cut up into it.
 */
function keepSoilLined(w: TestWorld, state: FortressState): void {
  if (state.strongSquad !== true || w.game.world.fortress.alert !== 'calm') return;
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  if (state.soilLinedDay === day) return;
  state.soilLinedDay = day;
  if (state.soilLining !== true) {
    const first = sapperFirstDay(w);
    if ((state.tunnels ?? []).length === 0 && (first === null || day < first - SAPPER_LEAD_DAYS)) return;
    state.soilLining = true;
    note('three_years_soil_lining', { day });
  }
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const materials = w.game.registry.table<{ id: string; class: string }>('materials');
  const soil = (t: number): boolean => map.kindAt(t) === TileKind.Wall && !map.hasFlag(t, TileFlag.Constructed) && materials.byIndex(map.materialAt(t))?.class === 'soil';
  const gx = state.cx + 6, gy = state.cy + 6;
  const levels = liningLevels(w, state);
  // T-884: every dug tile in front of the second line on those levels, not only the cave farm's: the
  // stair's shaft and all that is dug off it on its level (the farm, its strips, the coal drifts),
  // found from the shaft by the four sides; the lining's own tiles and the sappers' tunnels are its edge.
  // T-903: but for each tunnel's last tile, the fortress's tile it broke into: a lining tile whose only
  // dug neighbour is that tile was never walled again once its wall came down. On `three-years-p4-1`
  // (run 47615296438) the wall at (2, −3, −1) beside the cave farm's tile day 247's tunnel broke into
  // came down, joined the old tunnels' stairs beside it to the farm, and the sappers of days 394, 560
  // and 571 broke into those stairs.
  // T-908: the soil under the cave farm, dug and walled from below (`keepFarmUnderside`), is the
  // lining's edge too, and no lining tile of its own.
  const under = farmUnderside(w, state, levels, soil);
  const edge = new Set([...(state.soilDug ?? []), ...(state.tunnels ?? []).flatMap((t) => t.route.slice(0, -1)), ...under]);
  // T-904: the search stops at a tile open to the sky (the hollow, a cave strip opened to the
  // hillside), but not at one it found before: on `three-years-p4-1` (T-893's watch, run 47572154803)
  // a raid's charge at the north gate door opened the paved ground over the coal drifts off the shaft
  // (a construction with no wall under it opens, 03 § Blasting), the drifts lay under the sky, and
  // the lining's walls beside them that came down in that raid were never walled again.
  const before = new Set(state.soilInside ?? []);
  const inside: number[] = [];
  const own = new Set<number>();
  for (const z of levels) {
    const todo = [w.index(gx, gy, z)];
    while (todo.length > 0 && own.size < SOIL_LINING_TILES) {
      const t = todo.pop()!;
      if (own.has(t) || edge.has(t) || map.kindAt(t) === TileKind.Wall || map.kindAt(t) === TileKind.Open ||
        (map.hasFlag(t, TileFlag.Outdoor) && !before.has(t))) continue;
      own.add(t);
      inside.push(t);
      for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const n = map.offset(t, dx, dy, 0);
        if (n >= 0 && !own.has(n)) todo.push(n);
      }
    }
  }
  if (inside.some((t) => !before.has(t))) state.soilInside = [...new Set([...before, ...inside])].sort((a, b) => a - b);
  // T-884: the gate's own tiles (its walls, doors and stair, put back after a breach) and the tiles
  // outside its doors are never paved; the rest of its ground over soil is.
  const gateKept = (t: number): boolean => {
    const dx = map.xOf(t) - gx, dy = map.yOf(t) - gy;
    return map.zOf(t) === state.z && ((Math.abs(dx) <= 1 && Math.abs(dy) <= 1) || (dx === 0 && Math.abs(dy) === 2));
  };
  const ground = (t: number): boolean => map.zOf(t) === state.z || map.hasFlag(t, TileFlag.Outdoor);
  const pave = new Set<number>();
  for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) {
    const t = w.index(gx + dx, gy + dy, state.z);
    const below = map.offset(t, 0, 0, -1);
    if (below >= 0 && soil(below)) pave.add(t);
  }
  // T-891: the gallery's stairwell, below the room to its foot, and the room's floor over soil.
  const column = galleryColumn(w, state);
  const roomFloor = new Set(galleryFloor(state));
  for (const t of roomFloor) {
    const below = map.offset(t, 0, 0, -1);
    if (below >= 0 && soil(below)) pave.add(t);
  }
  // T-903: the dug tiles whose tile above is soil, whose floor is paved (below).
  const underSoil = new Set<number>();
  const dig: number[] = [];
  let walls = 0, paved = 0, floored = 0;
  for (const t of [...inside, ...column]) {
    for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
      const n = map.offset(t, dx, dy, 0);
      if (n < 0 || own.has(n) || under.has(n)) continue;
      if (soil(n)) {
        if (map.designationAt(n) === 0) dig.push(n);
      } else if ((map.kindAt(n) === TileKind.Floor || map.kindAt(n) === TileKind.Open) && buildings.at(n) === 0 &&
          state.soilDug?.includes(n) === true && buildings.ghost('wall', n, 0).reason === null) {
        // The lining's own dug tiles are walled, and walled again when a wall of the lining has come
        // down (T-893: on `three-years-p4-1` three of them came down during the raid of day 349, to
        // floors of what lay under them, soil or a built wall's stone, and to open air over a floor;
        // the soil test of the dug tile no longer passed, old tunnel stairs beside them joined the
        // fortress, and the sappers of days 396 and 485 broke into those stairs from the hollow).
        if (command(w, { type: 'PlaceBuilding', buildingType: 'wall', origin: n, orientation: 0, materialChoice: liningStone(w, n), priority: KIT_FIRST }, ['bad_placement', 'occupied']).ok) walls += 1;
      }
    }
    // The open ground over the dug tiles is paved: over a tile one level down, and (T-884) over one
    // two levels down with soil between, where a tunnel's stair cut from the ground would go down
    // through the soil into it. T-893: the ground is the gate's level, or open ground lower down.
    const above = map.offset(t, 0, 0, 1);
    if (above < 0 || !own.has(t)) continue;
    if (ground(above)) pave.add(above);
    else if (soil(above) && map.offset(above, 0, 0, 1) >= 0 && ground(map.offset(above, 0, 0, 1))) pave.add(map.offset(above, 0, 0, 1));
    // T-903: and a dug tile whose tile above is soil has its own floor paved, since a sapper digs
    // level into the soil from wherever its party stands and cuts its stair down from the tile it
    // dug (a stair goes down from a dug tile whatever lies under it, and into a natural floor only).
    // On `three-years-p4-1` (run 47592130724) day 485's tunnel had dug a floor through the soil a
    // level down beside the hollow north of the gate; walled at its other end, that floor stayed the
    // outside's, under the ground's soil and so no ground the paving looked at, and day 569's sapper
    // cut down from it through the soil into an ore drift's floor three levels under the gate.
    if (soil(above)) underSoil.add(t);
  }
  for (const t of underSoil) {
    if (map.kindAt(t) !== TileKind.Floor || map.hasFlag(t, TileFlag.Constructed) || buildings.at(t) !== 0 || buildings.zoneAt(t) !== 0 || galleryReserved(w, state, t)) continue;
    if (buildings.ghost('paved_floor', t, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: 'paved_floor', origin: t, orientation: 0, materialChoice: 0, priority: BUILD }, ['bad_placement', 'occupied']).ok) floored += 1;
  }
  for (const t of pave) {
    if (gateKept(t) || !ground(t) || map.kindAt(t) !== TileKind.Floor || map.hasFlag(t, TileFlag.Constructed)) continue;
    if (buildings.at(t) === 0 && buildings.zoneAt(t) === 0 && (roomFloor.has(t) || !galleryReserved(w, state, t)) && buildings.ghost('paved_floor', t, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: 'paved_floor', origin: t, orientation: 0, materialChoice: 0, priority: BUILD }, ['bad_placement', 'occupied']).ok) paved += 1;
  }
  // T-904: the ground a blast opened over those tiles is laid again, a built floor on the open tile
  // over each one under the sky, at the gate's level or lower, ahead of routine work as the gate's
  // ground is (`keepGateGround`); but for the gate's walls, doors and stair, which are put back by
  // their own upkeep. Built over, the tiles under it are no longer under the sky.
  let roofed = 0;
  for (const t of inside) {
    const above = map.offset(t, 0, 0, 1);
    if (!map.hasFlag(t, TileFlag.Outdoor) || above < 0 || map.zOf(above) > state.z || map.kindAt(above) !== TileKind.Open || buildings.at(above) !== 0) continue;
    if (map.zOf(above) === state.z && Math.abs(map.xOf(above) - gx) <= 1 && Math.abs(map.yOf(above) - gy) <= 1) continue;
    if (buildings.ghost('floor', above, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: 'floor', origin: above, orientation: 0, materialChoice: 0, priority: KIT_FIRST }, ['bad_placement', 'occupied']).ok) roofed += 1;
  }
  const fresh = [...new Set(dig)].filter((t) => !opensToHillside(w, t));
  if (fresh.length > 0) {
    command(w, { type: 'Designate', kind: 'dig', priority: KIT_FIRST, tiles: fresh }, ['precondition_failed']);
    state.soilDug = [...new Set([...(state.soilDug ?? []), ...fresh])];
  }
  const farm = keepFarmUnderside(w, state, levels, under, own, soil);
  if (fresh.length + walls + paved + floored + roofed + farm.dig + farm.walls > 0 || farm.cutOff > 0) {
    note('three_years_soil_lining', { day, dig: fresh.length, walls, paved, ...(floored > 0 ? { floored } : {}), ...(roofed > 0 ? { roofed } : {}),
      ...(farm.dig + farm.walls + farm.cutOff > 0 ? { underFarm: farm } : {}) });
  }
}

/**
 * T-908: the soil tiles under the cave farm's tiles in front of the second line, on the lining's
 * levels (with those the lining has already taken, `state.underFarm`, which are dug or walled by
 * now). The paving of T-903 leaves a farm plot's floor natural, since a plot needs soil (07 § Farm
 * plots), and on `three-years-p4-1` at peril 4 (T-903's probe, run 47652568306) the sappers of days
 * 394 and 560 went from the hollow north of the gate down a level, under the lining's wall, and cut
 * a stair up into the farm's north row (a stair is cut into a natural floor; 18 § Siege breakers,
 * diggers).
 */
export function farmUnderside(w: TestWorld, state: Pick<FortressState, 'underFarm'>, levels: readonly number[],
  soil: (t: number) => boolean): Set<number> {
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const taken = new Set(state.underFarm ?? []);
  const under = new Set<number>();
  for (const zoneId of buildings.zonesOfType('farm_plot')) {
    for (const t of buildings.zone(zoneId)?.tiles ?? []) {
      if (!levels.includes(map.zOf(t)) || map.hasFlag(t, TileFlag.Outdoor)) continue;
      const below = map.offset(t, 0, 0, -1);
      if (below >= 0 && levels.includes(map.zOf(below)) && (taken.has(below) || soil(below))) under.add(below);
    }
  }
  return under;
}

/**
 * T-908: the soil under the cave farm is dug and walled, as a player who has seen a tunnel come up
 * into the farm would, so that no stair can be cut up into a plot's floor: a sapper digs soil only,
 * never a built wall (18 § Siege breakers, diggers). Not all of it: the tiles at its edge (a side
 * open to soil, a dug tile or a stair, rather than to a built wall, rock or more of the farm's
 * underside), and the tiles whose own tile below is soil or ground a party could cut a stair up
 * from, within the lining's levels. A tile inside the edge over rock is out of a sapper's reach once
 * the edge is walled, and stays soil. The miners reach the underside from beside a dug tile of the
 * lining's on its level (the shaft), dig along the shortest way to each tile to wall, and every tile
 * dug is walled, from the far end back: a tile once each farther one beside it is built, so that
 * no builder is shut out of the rest.
 */
function keepFarmUnderside(w: TestWorld, state: FortressState, levels: readonly number[], under: ReadonlySet<number>, own: ReadonlySet<number>,
  soil: (t: number) => boolean): { dig: number; walls: number; cutOff: number; held?: number } {
  const map = w.map;
  const done: { dig: number; walls: number; cutOff: number; held?: number } = { dig: 0, walls: 0, cutOff: 0 };
  if (under.size === 0) return done;
  state.underFarm = [...new Set([...(state.underFarm ?? []), ...under])].sort((a, b) => a - b);
  const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]] as const;
  const built = (t: number): boolean => map.kindAt(t) === TileKind.Wall && map.hasFlag(t, TileFlag.Constructed);
  // Shut to a sapper: a built wall, or rock (a sapper digs soil only).
  const shut = (t: number): boolean => built(t) || (map.kindAt(t) === TileKind.Wall && !soil(t));
  const toWall = (t: number): boolean => {
    for (const [dx, dy] of sides) {
      const n = map.offset(t, dx, dy, 0);
      if (n >= 0 && !under.has(n) && !shut(n)) return true;
    }
    const below = map.offset(t, 0, 0, -1);
    return below >= 0 && levels.includes(map.zOf(below)) && !own.has(below) && !shut(below) &&
      !(map.kindAt(below) === TileKind.Floor && map.hasFlag(below, TileFlag.Constructed));
  };
  // The cheapest way to each tile through the underside (soil to dig, or dug and not yet walled),
  // from beside a dug tile of the lining's on its level: along the tiles to wall where it can, since
  // a tile not to wall that the way digs through is walled too.
  const open = (t: number): boolean => soil(t) || (map.kindAt(t) === TileKind.Floor && !map.hasFlag(t, TileFlag.Constructed));
  const wanted = new Set([...under].filter((t) => !built(t) && toWall(t)));
  const dist = new Map<number, number>();
  const parent = new Map<number, number>();
  const todo = new Set<number>();
  for (const t of under) {
    if (!open(t) || !sides.some(([dx, dy]) => own.has(map.offset(t, dx, dy, 0)))) continue;
    dist.set(t, wanted.has(t) ? 1 : UNDER_FARM_DETOUR);
    todo.add(t);
  }
  while (todo.size > 0) {
    let t = -1;
    for (const c of todo) if (t < 0 || (dist.get(c) as number) < (dist.get(t) as number) || ((dist.get(c) as number) === (dist.get(t) as number) && c < t)) t = c;
    todo.delete(t);
    for (const [dx, dy] of sides) {
      const n = map.offset(t, dx, dy, 0);
      if (n < 0 || !under.has(n) || !open(n)) continue;
      const d = (dist.get(t) as number) + (wanted.has(n) ? 1 : UNDER_FARM_DETOUR);
      if (dist.has(n) && (dist.get(n) as number) <= d) continue;
      dist.set(n, d);
      parent.set(n, t);
      todo.add(n);
    }
  }
  const plan = new Set<number>();
  for (const t of [...wanted].sort((a, b) => a - b)) {
    if (!dist.has(t)) {
      done.cutOff += 1;
      continue;
    }
    for (let p: number | undefined = t; p !== undefined && !plan.has(p); p = parent.get(p)) plan.add(p);
  }
  // Every tile dug and not yet walled is walled too, whether or not it is to wall: one left open
  // once the way past it is walled would be a hole shut off from the fortress (on the first
  // measurement two dwarves starved in such holes, under the farm's west row).
  for (const t of under) if (dist.has(t) && map.kindAt(t) === TileKind.Floor && !map.hasFlag(t, TileFlag.Constructed)) plan.add(t);
  // Only once the lining's own walls stand: on the second measurement (run 47752960508) the
  // underside's digging and walls held back the lining's walls beside the farm, and day 231's sapper
  // came in through one still unbuilt, a level under the gate's ground.
  const buildings = w.readers.of<BuildingsReader>('14');
  const lining = (state.soilDug ?? []).some((t) => map.designationAt(t) !== 0 || (map.kindAt(t) !== TileKind.Wall &&
    (buildings.at(t) !== 0 || ((map.kindAt(t) === TileKind.Floor || map.kindAt(t) === TileKind.Open) && buildings.ghost('wall', t, 0).reason === null))));
  if (lining) done.held = 1;
  const dig = lining ? [] : [...plan].filter((t) => soil(t) && map.designationAt(t) === 0).sort((a, b) => a - b);
  if (dig.length > 0 && command(w, { type: 'Designate', kind: 'dig', priority: KIT_FIRST, tiles: dig }, ['precondition_failed']).ok) done.dig = dig.length;
  state.underFarmPlan = [...plan].sort((a, b) => a - b).map((t) => [t, dist.get(t) as number]);
  done.walls = wallFarmUnderside(w, state);
  return done;
}

/**
 * T-908: the walls of the farm's underside (`keepFarmUnderside`'s plan, made once a day), placed at
 * every look of the script while the alert is calm, so that a builder walls the next as soon as the
 * last is built rather than the next day: each tile dug once every tile of the plan beside it that
 * lies farther along the way from the shaft is built. The count placed.
 */
function wallFarmUnderside(w: TestWorld, state: FortressState): number {
  const plan = state.underFarmPlan ?? [];
  if (plan.length === 0 || w.game.world.fortress.alert !== 'calm') return 0;
  const map = w.map;
  const buildings = w.readers.of<BuildingsReader>('14');
  const dist = new Map(plan);
  const built = (t: number): boolean => map.kindAt(t) === TileKind.Wall && map.hasFlag(t, TileFlag.Constructed);
  let walls = 0;
  for (const [t, d] of plan) {
    if (map.kindAt(t) !== TileKind.Floor || map.hasFlag(t, TileFlag.Constructed) || buildings.at(t) !== 0) continue;
    if ([[0, -1], [0, 1], [-1, 0], [1, 0]].some(([dx, dy]) => {
      const n = map.offset(t, dx as number, dy as number, 0);
      return dist.has(n) && (dist.get(n) as number) > d && !built(n);
    })) continue;
    if (buildings.ghost('wall', t, 0).reason === null &&
        command(w, { type: 'PlaceBuilding', buildingType: 'wall', origin: t, orientation: 0, materialChoice: liningStone(w, t), priority: KIT_FIRST }, ['bad_placement', 'occupied']).ok) walls += 1;
  }
  if (plan.every(([t]) => built(t))) state.underFarmPlan = [];
  return walls;
}

export function checkFortressDefense(w: TestWorld, state: FortressState): void {
  const { cx, cy } = state;
  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;
  if (GATE_JOURNAL) journalGate(w, state);
  keepMetalGate(w, state);
  const calm = w.game.world.fortress.alert === 'calm' && !threatOnMap(w);
  if (!calm || !letOutOfTunnels(w, state)) {
    keepTunnelsWalled(w, state);
    keepShaftsFilled(w, state);
    if (calm) closeTunnelWay(w, state);
  }
  // (Nor does the lining put back the wall that came down for somebody, before he is out: T-1876.)
  if (state.lettingOut === undefined) {
    keepSoilLined(w, state);
    if (state.strongSquad === true) wallFarmUnderside(w, state);
  }
  closeOpenWay(w, state, calm);

  // T-518: a gate door a siege's trollkin broke is placed again, as a player rebuilds it.
  // T-846: a gate door broken by breakers, and how long since (counted again from each alert while it
  // is down); the witness reads it.
  // T-826: and one a Gloam charge blew away (a hostile blast whose tiles held the gate door's).
  // T-1211: and one lost any other way: a blast of any cause whose tiles held it, or a door that
  // stood and is gone without the script taking it down (`gate down <id>`). On `three-years-p4-6` at
  // shift 150 (9bd2ffe4) a Gloam porter's keg went off by a fire as its blaster packed the north
  // door, a blast of cause `fire`, on day 334 under the raid's alert, and took the door and two gate
  // walls with it; the walls were excused while they went up again and the door, waiting for them, was not.
  const stood = (state.gateDoorsStood ??= []);
  for (const [id, placed, row] of [[state.gateDoorId, state.gateDoorPlaced, state.cy + 7], [state.gateDoorId2, state.gateDoorPlaced2, state.cy + 5]] as const) {
    if (!placed || id === 0) continue;
    const door = buildings.get(id);
    if (door !== undefined) {
      if (door.state === 'built' && !stood.includes(id)) stood.push(id);
      continue;
    }
    const doorTile = w.index(state.cx + 6, row, state.z);
    if (w.events('DoorBroken').some((e) => e['id'] === id) ||
      w.events('Blasted').some((e) => Array.isArray(e['tiles']) && (e['tiles'] as number[]).includes(doorTile)) ||
      (stood.includes(id) && !state.economy.phases.has(`gate down ${id}`))) state.gateDoorBrokenTick = w.tick;
  }
  if (state.gateDoorPlaced && state.gateDoorId !== 0 && buildings.get(state.gateDoorId) === undefined) state.gateDoorPlaced = false;
  if (state.gateDoorPlaced2 && state.gateDoorId2 !== 0 && buildings.get(state.gateDoorId2) === undefined) state.gateDoorPlaced2 = false;
  const doorsStand = [state.gateDoorId, state.gateDoorId2].every((id) => id !== 0 && buildings.get(id)?.state === 'built');
  if (doorsStand) {
    state.gateDoorBrokenTick = 0;
    state.economy.phases.add('gate stood');
  } else if ((state.gateDoorBrokenTick ?? 0) !== 0 && w.game.world.fortress.alert !== 'calm') state.gateDoorBrokenTick = w.tick;
  // T-844: a gate door put up again (swapped for iron, or broken) is the builders' first work, as
  // the door taken down is: until it hangs the gate is open on that side.
  const gateDoorPriority = state.economy.phases.has('gate stood') ? KIT_FIRST : BUILD;

  // Open the underground route before enclosing its only surface entrance. Otherwise a
  // civilian can occupy the still-undug stair tile and prevent the miners reaching it.
  if (state.economy.phases.has('gate walls') || (
      w.map.kindAt(w.index(cx + 6, cy + 6, state.z)) === TileKind.StairsDown &&
      w.map.kindAt(w.index(cx + 6, cy + 6, state.hallZ)) === TileKind.StairsUp)) keepGateWalls(w, state);

  keepGateGround(w, state);
  answerCutWay(w, state);

  // 1. Place South door once supporting walls are built
  if (!state.gateDoorPlaced) {
    const w1 = buildings.at(w.index(cx + 5, cy + 7, state.z));
    const w2 = buildings.at(w.index(cx + 7, cy + 7, state.z));
    if (buildings.get(w1)?.state === 'built' && buildings.get(w2)?.state === 'built') {
      const doorRow = gateDoorSite(w, state, cy + 7);
      const doorTile = w.index(cx + 6, doorRow, state.z);
      // T-872: a door tile a blast opened waits for its floor (keepGateGround).
      const rDoor = doorRow < 0 || buildings.ghost('door', doorTile, 0).reason !== null ? { ok: false } : command(w, {
        type: 'PlaceBuilding',
        buildingType: 'door',
        origin: doorTile,
        orientation: 0,
        materialChoice: gateDoorMaterial(w, state),
        priority: gateDoorPriority,
      });
      if (rDoor.ok) {
        state.gateDoorPlaced = true;
        state.gateDoorId = bSystem.lastPlacedBuilding;
      }
    }
  }

  // 1b. Place North door once supporting walls are built
  if (!state.gateDoorPlaced2) {
    const w1 = buildings.at(w.index(cx + 5, cy + 5, state.z));
    const w2 = buildings.at(w.index(cx + 7, cy + 5, state.z));
    if (buildings.get(w1)?.state === 'built' && buildings.get(w2)?.state === 'built') {
      const doorRow2 = gateDoorSite(w, state, cy + 5);
      const doorTile2 = w.index(cx + 6, doorRow2, state.z);
      const rDoor2 = doorRow2 < 0 || buildings.ghost('door', doorTile2, 0).reason !== null ? { ok: false } : command(w, {
        type: 'PlaceBuilding',
        buildingType: 'door',
        origin: doorTile2,
        orientation: 0,
        materialChoice: gateDoorMaterial(w, state),
        priority: gateDoorPriority,
      });
      if (rDoor2.ok) {
        state.gateDoorPlaced2 = true;
        state.gateDoorId2 = bSystem.lastPlacedBuilding;
      }
    }
  }

  // 2. Set door modes: lock_on_alert (19 § The airlock, ordinary player setting); open while the
  // watch looks at the gate before an alert comes down (T-653, `lookBeforeAllClear`), once the
  // watchmen have passed the second line and it is locked behind them (T-896, `lookersBehind`).
  const wantDoorMode = state.looking !== undefined && !lookersBehind(w, state) ? 'open' : 'lock_on_alert';
  if (state.gateDoorPlaced && state.gateDoorId !== 0) {
    const b = buildings.get(state.gateDoorId);
    if (b?.state === 'built' && b.mode !== wantDoorMode) {
      command(w, { type: 'SetDoorMode', buildingId: state.gateDoorId, mode: wantDoorMode });
    }
  }
  if (state.gateDoorPlaced2 && state.gateDoorId2 !== 0) {
    const b2 = buildings.get(state.gateDoorId2);
    if (b2?.state === 'built' && b2.mode !== wantDoorMode) {
      command(w, { type: 'SetDoorMode', buildingId: state.gateDoorId2, mode: wantDoorMode });
    }
  }
  orderDoors(w, state, [state.gateDoorId, state.gateDoorId2]);
  keepInnerLine(w, state);
  // T-835: the gallery, once the marksdwarves have a squad and the gate and the second line stand.
  if (state.economy.phases.has('gate walls') && innerLineBuilt(w, state)) {
    keepGallery(w, state, (state.strong?.marksSquadId ?? 0) !== 0, w.game.world.fortress.alert === 'calm' && !threatOnMap(w));
    // T-835: the gallery's hatch, made at the mason's, locks once the marksdwarves hold the gallery and opens when they leave it.
    // T-898: asked for again while it is owed.
    const shops = { forge: state.placedIds['forge'] ?? 0, mason: state.placedIds['mason'] ?? 0, carpenter: state.placedIds['carpenter'] ?? 0 };
    if (askGalleryHatch(w, state, shops)) state.economy.phases.add('gallery hatch');
    const marksIds = (state.strong?.marksSquadId ?? 0) === 0 ? [] : w.readers.of<CombatReader>('16').squads().find((sq) => sq.id === state.strong!.marksSquadId)?.members ?? [];
    const hearth = w.game.world.fortress.alert === 'hearth';
    keepGalleryHatch(w, state, hearth, hearth && state.galleryManned === true, marksIds, state.alertSince);
  }

  // 3. The squad stands from the first day, with the spears from the wagon and the woodcutter's axe.
  const ent = w.game.world.entities;
  const combat = w.readers.of<CombatReader>('16');
  const adults = w.readers.of<DwarvesReader>('10').adults().filter((id) => ent.get(id, C.Creature)?.faction === 'fortress');
  const founders = w.game.arrival?.dwarves ?? [];
  if (state.squadId === 0 && adults.length >= SQUAD_SIZE) {
    const rSquad = command(w, { type: 'CreateSquad', name: 'Gate Guard' });
    if (rSquad.ok) {
      state.squadId = combat.squads()[0]!.id;
      command(w, { type: 'SetSquadMode', squadId: state.squadId, mode: 'off' });
      command(w, { type: 'SetSquadEquipment', squadId: state.squadId, equipment: { weaponClass: 'any', armor: 'any' } });
      assignBroker(w, state);
    }
  }
  // T-575: soldiers stood down for an ambush are put back in the squad once the alert is down.
  if (w.game.world.fortress.alert === 'calm') standUp(w, state, adults);
  const squad = combat.squads().find((sq) => sq.id === state.squadId);
  const arming0 = armingSquad(state);
  // T-603: where ambushes come, the squad of five that trains is kept by its own rules once it has formed.
  if (squad && !keepStrongSquad(w, state, adults)) {
    // Everybody with a weapon stands: the mason, the seventh founder and the woodcutter take the
    // spears, and the miners fight with their picks. The farmer and the cook stay civilians and
    // tend the wounded; immigrants replace the fallen. Where the anvil came in the wagon the
    // mason and the smith are at the forge, and the last three adults stand.
    const size = arming0 ? SQUAD_SIZE : MILITIA.length;
    const living = squad.members.filter((id) => adults.includes(id));
    // T-387: the fallen are replaced once the alert is down. A civilian put into the squad in the
    // middle of a fight walks out to it, unarmed and unarmoured, and is one more death.
    if (living.length < size && w.game.world.fortress.alert === 'calm') {
      const arming = armingSquad(state);
      const kept = new Set<number>([founders[4]!, founders[5]!, ...Object.values(state.economy.specialists), state.economy.brewer ?? 0]);
      const order = arming ? [...adults].reverse() : [...MILITIA.map((i) => founders[i]!), ...adults.filter((id) => !founders.includes(id))];
      const watchmen = new Set((state.watch ?? []).map((wt) => wt.dwarfId));
      const recruits = order.filter((id, i) => adults.includes(id) && !living.includes(id) && order.indexOf(id) === i && (arming || !kept.has(id)) && !watchmen.has(id));
      const members = [...living, ...recruits].slice(0, size);
      if (members.length !== squad.members.length || members.some((id) => !squad.members.includes(id))) {
        command(w, { type: 'SetSquadMembers', squadId: state.squadId, members });
      }
    }
  }

  keepGateWatch(w, state, adults);
  trackSquad(w, state);

  // 4. Danger: a raid, a spotted thief, or a dangerous wild animal near the gate or a dwarf.
  // Each raises the hearth alert (civilians go in, the gate locks) and sends the squad.
  const gatehouseStairsTile = w.index(cx + 6, cy + 6, state.z);
  const hostilePurposes = new Set(['thief', 'bandits', 'ambush', 'raid', 'siege', 'restless']);
  const intruders: number[] = [];
  let raid = false;
  let siege = false;
  // T-575: an ambush, and how many it is: those of its members alive and those still to arrive.
  let atGate = false;
  // T-1175: the earliest arrival of a party on the map that makes the alert a raid's.
  let raidSince = Infinity;
  let ambushSize = 0;
  let mouth = -1;
  // T-825: the driver of a heard rockgnaw's tunnel, for the marksdwarves.
  let gnawDriver = 0;
  for (const pId of ent.with(C.Party)) {
    const p = ent.get(pId, C.Party);
    if (!p || !hostilePurposes.has(p.purpose) || p.state === 'gone' || p.state === 'retreat') continue;
    // T-576: an ambush is a threat from the moment it springs (18 § Stealth: `AmbushSprung`, a danger
    // announcement); until then its members are hidden, no announcement names it and the threats
    // panel does not list it, so the player does not know it is there.
    if (p.purpose === 'ambush' && p.ambushSprung !== true) continue;
    // A thief is a threat from the moment it is spotted; until then the player does not see it.
    if (p.purpose === 'thief') intruders.push(...p.members.filter((m) => ent.alive(m) && ent.get(m, C.Hostile)?.stealthed !== true));
    else {
      raid = true;
      raidSince = Math.min(raidSince, p.arrivedTick);
    }
    if (p.purpose === 'siege') siege = true;
    // T-824: a heard tunnel's mouth, the fortress tile it breaks into, as the map's dotted line shows it.
    // T-825: a rockgnaw's too, while it is chained.
    for (const role of ['sapper', 'rockgnaw']) {
      const dig = p.breach?.[role];
      if (mouth >= 0 || dig?.heard !== true || dig.loose === true || dig.route === undefined || dig.route.length < 2) continue;
      mouth = dig.route[dig.route.length - 1]!;
      if (role === 'rockgnaw') gnawDriver = p.members.find((m) => ent.alive(m) && ent.get(m, C.Hostile)?.role === 'driver') ?? 0;
    }
    if (p.purpose === 'ambush') ambushSize += p.members.filter((m) => ent.alive(m)).length + Math.max(0, p.size - p.members.length);
    else if (p.purpose !== 'thief') atGate = true;
  }
  // T-387: a threat warning (18) is answered as a player answers its announcement, which pauses
  // the game: the fortress shelters and the squad takes its post until the party comes, instead
  // of the raiders finding the dwarves at work on the surface.
  const seen = w.allEvents();
  countAmbushes(w, state, seen.slice(state.eventsRead ?? seen.length));
  watchThirst(w, state, seen.slice(state.eventsRead ?? seen.length));
  for (let i = state.eventsRead ?? seen.length; i < seen.length; i += 1) {
    // T-824: a tunnel that broke through is walled up once the Gloam are gone (`keepTunnelsWalled`).
    if (seen[i]!.type === 'TunnelBroke') {
      const route = ent.get(Number(seen[i]!['partyId']), C.Party)?.breach?.[String(seen[i]!['digger'] ?? 'sapper')]?.route ?? [];
      (state.tunnels ??= []).push({ tile: Number(seen[i]!['tile']), into: Number(seen[i]!['into']), route: [...route], walled: false });
    }
    // T-893: a tunnel heard and not through leaves its stair from the ground too, filled in as one through.
    if (seen[i]!.type === 'TunnelHeard' || seen[i]!.type === 'TunnelClose') {
      const route = ent.get(Number(seen[i]!['partyId']), C.Party)?.breach?.[String(seen[i]!['digger'] ?? 'sapper')]?.route ?? [];
      const heard = (state.heardTunnels ??= []);
      if (route.length > 1 && !heard.some((r) => r.length === route.length && r.every((t, k) => t === route[k]))) heard.push([...route]);
    }
    if (seen[i]!.type === 'ThreatWarning') {
      state.warnedUntil = w.tick + WARNED_TICKS;
      state.siegeWarned = seen[i]!['kind'] === 'siege';
    }
  }
  state.eventsRead = seen.length;
  // T-835: a siege's warning read while a raid is on the map is kept until the siege comes: on
  // `playtest-1126-p2` at peril 3 the raid's party cleared it, the alert came down after the look, and
  // the siege arrived 180 ticks later on the open gate and second line.
  if (raid && (siege || state.siegeWarned !== true || w.tick >= (state.warnedUntil ?? -1))) state.warnedUntil = -1;
  else if (w.tick < (state.warnedUntil ?? -1)) {
    raid = true;
    atGate = true;
    siege = state.siegeWarned === true;
  }
  // T-387: once the alert for wild animals alone has been lifted (below), the fortress works for
  // a while before it shelters from them again.
  // T-539: an animal that attacks a dwarf is answered even then: on seed p2-6 at shift 150 a hungry
  // wolf killed two dwarves at the gate in such a quiet day, unanswered.
  const nearWild = dangerousWildlife(w, state, adults);
  const wild = !raid && intruders.length === 0 && w.tick < (state.wildQuietUntil ?? -1) ? nearWild.filter((id) => attackingDwarf(w, id)) : nearWild;
  // T-461: a cavern monster or a Hollow-born that can walk to a dwarf: the breach, the attack and the
  // death are all announced, and the alert and the squad are how a player answers them.
  const indoors = hostilesIndoors(w, adults);
  // T-596: the members of an ambush in the halls, which the squad is sent against (below).
  const ambushIn = raid && !atGate ? hostilesIndoors(w, adults, true) : [];
  const targets = [...indoors, ...intruders, ...wild];
  const danger = raid || targets.length > 0;
  if (danger) state.lastDangerTick = w.tick;
  // T-653: whatever the look finds, or anything else that comes, ends it: the doors lock on the alert again.
  if (danger && state.looking !== undefined) endLook(w, state, true);
  const curAlert = w.game.world.fortress.alert;
  // A gate locked on everybody shelters nobody (T-363): with every dwarf shut outside it, the
  // alert only keeps the fortress from its halls, stores and beds. The player lifts it, and
  // raises it again for a danger only once a dwarf has gone below ground.
  const positions = ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress')
    .map((id) => ent.get(id, C.Position)).filter((p) => p !== undefined);
  const hallLabel = w.readers.pathing.labelOf(w.index(cx + 6, cy + 6, state.hallZ), 'walker');
  // T-518: once the second line stands, the stair's foot is its vestibule: a dwarf there, in the
  // shaft or in the cave farm is shut out of the halls as surely as one outside the gate.
  const line = innerLineBuilt(w, state);
  const insideLabel = line ? w.readers.pathing.labelOf(behindTheLine(w, state), 'walker') : hallLabel;
  // T-896: not while the watch looks, whose locked line stands between its watchmen and the halls.
  if (curAlert === 'hearth' && state.looking === undefined && state.gateDoorPlaced && insideLabel !== 0 && positions.length > 0 &&
      !positions.some((p) => w.readers.pathing.labelOf(w.index(p.x, p.y, p.z), 'walker') === insideLabel)) {
    state.shutOut = true;
    state.mustered = false;
    state.calmTick = w.tick;
    state.raidAlert = false;
    command(w, { type: 'SetAlert', level: 'calm' });
    note('three_years_alert', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, calm: true, shutOut: true });
    noteThirst(w, state, 'shutOut');
    state.answered = '';
    cancelSquadOrders(w, state);
    return;
  }
  // T-899: behind the line by place, not by depth: a dwarf at the stair's foot is in front of it,
  // and clearing `shutOut` for one there raised the alert, locked the line on it and lifted the
  // alert again every watch (`three-years-p4-2` at shift 0).
  if (state.shutOut && positions.some((p) => p.z < state.z && (!line || (p.z <= state.hallZ && !inFrontOfLine(w, state, w.index(p.x, p.y, p.z)))))) state.shutOut = false;
  // T-387: an alert kept up by wild animals alone, which a squad without its weapons does not
  // hunt, only keeps the fortress from the brook and its surface work. On seed p2-3 one boar by
  // the gate held it for 27 days and all fourteen dwarves died of thirst inside. The player lifts
  // it after half a day and does not shelter from the animals again for a day.
  // T-539: the half day counts from the first alert of an episode, the alerts a pack raises one
  // after another as it wanders in and out of sight. On seed p2-6 at shift 150 two hungry wolves
  // that an unarmed squad did not hunt raised 46 alerts in 40 days, each lowered before half a day,
  // and the dining hall was never dug. An armed squad that has not mustered (below) in half a day
  // of its own alert hunts nothing either.
  const wildOnly = !raid && intruders.length === 0 && indoors.length === 0 && targets.length > 0;
  const armed = squadArmed(w, state);
  // T-539: an aggressive animal (a wolf, a bear) is not hunted: since T-538 one that is struck fights
  // to its flee percent instead of running off the map, and a pack meets the soldiers as they come,
  // one at a time. The fortress shelters from it behind its doors, which no wild animal passes, and
  // the squad waits below with everybody, as an unarmed squad does. A territorial one is hunted,
  // and so is any animal attacking a dwarf.
  // T-544: a squad armed in metal (SQUAD_SIZE members with a metal weapon, helm, body armour and
  // greaves) hunts it too, mustered. In mail alone three Novices lose two or three of themselves to
  // a pack of six; in helm, mail and greaves they beat it (the wild-squad arena).
  const inMetal = squadInMetal(w, state);
  const huntable = wildOnly ? targets.filter((id) => !aggressiveAnimal(w, id) || attackingDwarf(w, id) || inMetal) : targets;
  const metalHunt = huntable.some((id) => aggressiveAnimal(w, id) && !attackingDwarf(w, id));
  const rescue = huntable.some((id) => attackingDwarf(w, id));
  const hunts = armed && huntable.length > 0;
  const quiet = (): void => {
    state.wildQuietUntil = w.tick + WILD_QUIET_TICKS;
    state.wildEpisodeSince = undefined;
    state.mustered = false;
    state.calmTick = w.tick;
    state.raidAlert = false;
    command(w, { type: 'SetAlert', level: 'calm' });
    note('three_years_alert', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, calm: true, wildQuiet: true });
    noteThirst(w, state, 'wildQuiet');
    state.answered = '';
    cancelSquadOrders(w, state);
  };
  const wildSince = hunts ? state.alertSince : (state.wildEpisodeSince ?? state.alertSince);
  // T-567: a hunt is called off after WILD_HUNT_TICKS of its alert, as a wait after WILD_ALERT_TICKS.
  const hunting = hunts && state.mustered === true;
  if (curAlert === 'hearth' && wildOnly &&
      w.tick - (wildSince ?? w.tick) >= (hunting ? WILD_HUNT_TICKS : WILD_ALERT_TICKS)) {
    quiet();
    return;
  }
  if (danger && !state.shutOut) {
    if (curAlert !== 'hearth') {
      // T-539: a wild-only alert raised again soon after the last one was lowered continues its episode.
      const since = state.wildEpisodeSince;
      const episode = wildOnly && since !== undefined && state.wildCalmTick !== undefined &&
        w.tick - state.wildCalmTick <= WILD_EPISODE_GAP_TICKS;
      if (episode && !hunts && w.tick - since >= WILD_ALERT_TICKS) {
        quiet();
        return;
      }
      state.wildEpisodeSince = !wildOnly ? undefined : episode ? since : w.tick;
      state.alertSince = w.tick;
      state.mustered = false;
      state.raidAlert = false;
      command(w, { type: 'SetAlert', level: 'hearth' });
      note('three_years_alert', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, raid, targets: targets.map((id) => speciesName(w, id)) });
      noteThirst(w, state, 'raised');
    }
    // T-575: an ambush does not come to the gate: it springs on the dwarves at work outdoors and
    // hunts them, and loiters by the gate once they are in (18 § Party AI). Answered as a raid, the
    // squad went for the gate stair; its soldiers, on duty under the alert, do not flee as the
    // civilians do, and those caught outdoors fought the ambush on their way in, a few at a time.
    // On day 297 of `three-years-p4-1` three of them were shut between the gate's doors and struck
    // no blow; the probe of 36 peril-4 ambushes (T-575's report) found the squad, at the stair or
    // sent out against the ambush, dying faster than the civilians: an ambush there is six to ten
    // Gloam in steel, the squad three to five. So an ambush larger than the squad's armed soldiers
    // (the only kind at peril 4) is sheltered from: the soldiers are stood down for the alert, leave
    // the squad and go in with the civilians, and are put back once the alert is down, or at once
    // should a raid, a siege, a thief or a hostile indoors need the squad. The gate locks as it does
    // for any alert, once nobody is outside it or after its grace. An ambush no larger than the
    // squad's armed soldiers (a few, at peril 2) is met as a raid is, at the gate stair.
    // T-596: an ambush that walked in at the gate unseen and sprang in the halls is not sheltered
    // from: the halls are the shelter. On day 321 of `three-years-p2-3` at shift 50 an ambush's
    // leader, hidden, came down the stair alone to the hearth and sprang there, and the alert locked
    // its five others out at the gate; the squad stood down for an ambush of six, and the civilians,
    // sheltering in the hearth hall, came to it one at a time and fought it bare-handed. It killed
    // 28 in ten days, its morale at the top of the scale, and no soldier struck it. So the
    // squad stays up and hunts the ambush's members indoors, the nearest first, from its post below,
    // however large the ambush outside.
    // T-601: a squad that clears one of the ambush bars (AMBUSH_SOLDIERS soldiers in steel at
    // Proficient, AMBUSH_MARKS marksdwarves, cloth for the medics) fights a sprung ambush outside of
    // up to its bar's size instead: it musters at the gatehouse stair and is sent after every member,
    // the nearest first, as a hunt after wolves is. In the ambush arena that squad won every fight
    // against six to ten at a fraction of what the ambush kills while the fortress hides.
    const ambushOnly = raid && !atGate && indoors.length === 0 && intruders.length === 0;
    const ambushOutside = ambushOnly && ambushIn.length === 0;
    const strength = ambushOutside ? ambushSquad(w, state) : undefined;
    const fights = strength !== undefined && fightsAmbush(strength, ambushSize);
    const standingDown = ambushOutside && !fights && ambushSize > armedSoldiers(w, state, adults);
    if (raid) state.raidAlert = true;
    if (standingDown) standDown(w, state);
    else standUp(w, state, adults);
    const answered = !ambushOnly ? 'with another threat' : ambushIn.length > 0 ? 'in the halls' : fights ? `fought (${ambushBar(strength!).bar})`
      : standingDown ? 'stood down' : 'met at the gate';
    for (const c of state.ambushes ?? []) {
      if (c.answer !== undefined) continue;
      c.answer = answered;
      const tally = state.ambushAnswers ?? (state.ambushAnswers = {});
      tally[answered] = (tally[answered] ?? 0) + 1;
    }
    // T-539: wild animals alone are hunted by the squad together. It first musters at the gatehouse
    // stair, and sets out once SQUAD_SIZE of its armed members stand there. Sent out at once, each
    // soldier walked to the pack from wherever the alert found it, and since a struck wolf fights
    // back (T-538) the first to arrive fought the pack alone: on seed p2-6 at shift 150 three
    // soldiers died so in nine days, one of them unarmed, and the squad was left without its weapons.
    // A member with no weapon does not go: it leaves the squad and shelters with the civilians, and
    // is put back in it once the alert is down (above).
    // An animal attacking a dwarf is not waited for: the squad goes at once.
    const muster = hunts && wildOnly && !rescue && state.mustered !== true;
    if (muster && musteredAt(w, state, gatehouseStairsTile, metalHunt)) {
      state.mustered = true;
      const members = squad?.members ?? [];
      // T-544: after a wolf or a bear only the members armed in metal set out.
      const withWeapons = members.filter((id) => (metalHunt ? armedInMetal(w, id) : combat.weaponOf(id) !== 0));
      if (metalHunt) {
        note('three_years_hunt', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, soldiers: withWeapons.length,
          targets: huntable.map((id) => speciesName(w, id)) });
      }
      if (withWeapons.length < members.length) command(w, { type: 'SetSquadMembers', squadId: state.squadId, members: withWeapons });
      // T-835: the second squad's members who are not so armed shelter too, and are put back once the alert is down.
      keepSecondFit(w, state, (id) => (metalHunt ? armedInMetal(w, id) : combat.weaponOf(id) !== 0));
    }
    // T-601: the squad that fights an ambush musters as a hunt in metal does, until AMBUSH_SOLDIERS
    // of its soldiers in steel stand at the post, and only its soldiers in steel and its
    // marksdwarves set out; the rest shelter with the civilians and are put back once the alert is down.
    const ambushMuster = fights && state.mustered !== true;
    if (ambushMuster && musteredAt(w, state, gatehouseStairsTile, (id) => ambushKit(w, id) === 'steel', AMBUSH_SOLDIERS)) {
      state.mustered = true;
      state.ambushFought = true;
      const members = squad?.members ?? [];
      const fit = members.filter((id) => ambushKit(w, id) !== '');
      note('three_years_ambush_fight', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, size: ambushSize, bar: ambushBar(strength!).bar, ...strength });
      if (fit.length < members.length) command(w, { type: 'SetSquadMembers', squadId: state.squadId, members: fit });
      keepSecondFit(w, state, (id) => ambushKit(w, id) !== '');
    }
    const mustering = (muster || ambushMuster) && state.mustered !== true;
    const fought = fights && state.mustered === true ? sprungAmbushersOutside(w, gatehouseStairsTile) : [];
    // T-835: a raid at the gate that the army in steel outnumbers by half or more is met in the field.
    // Once out, it stays out for the alert: the gate is locked behind it.
    const sallying = raid && atGate && !siege && !ambushOnly && intruders.length === 0 && indoors.length === 0 &&
      (state.sallyAlert === state.alertSince || armySallies(w, state));
    if (sallying && state.sallyAlert !== state.alertSince) {
      state.sallyAlert = state.alertSince;
      note('three_years_sally', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, steel: armySteel(w, state) });
    }
    const sallied = sallying ? raidersOutside(w, gatehouseStairsTile) : [];
    // T-855: the gallery is manned against a party that comes to the gate (a raid, a siege, a warning),
    // not an ambush sheltered from, which springs on the dwarves outdoors and loiters by the gate: the
    // marksdwarves wait below as the civilians do. Manned against those, on the peril-2 sweep maps with a
    // gallery, an ambush met at the gate killed 3.3 dwarves where it had killed 2.5 on the same maps
    // before the gallery, three of them marksdwarves at the post.
    // T-826: a Gloam charge's fuse lit near the gallery: the marksdwarves leave it (its hatch opens) and
    // wait below until the blast, as a player who reads "The fuse is lit at the north door!" would.
    // T-898: a gallery with a wall or a slit gone (burnt, broken) is not manned: the raiders walk in.
    const galleryAt = raid && !ambushOnly && !fights && galleryShut(w, state) ? galleryPost(state) : 0;
    const gallery = galleryAt !== 0 && fuseNear(w, galleryAt) ? 0 : galleryAt;
    state.galleryManned = gallery !== 0;
    // T-1175: a raid (or an ambush met at the gate) whose party has stood on the map a day is waited for
    // below the second line, as a siege is: the squads on the gatehouse stair go down to the halls, with
    // their drink, food and beds, and the line opens for them while no hostile stands in front of it
    // (`shutBetween`). Not a sally, a muster or a fight in the field, nor at a heard tunnel's mouth.
    const tunnelAhead = mouth >= 0 && line && !(!inFrontOfLine(w, state, mouth) && w.readers.pathing.labelOf(mouth, 'walker') === insideLabel);
    if (line && raid && !siege && !sallying && !mustering && !tunnelAhead && fought.length === 0 && sallied.length === 0 &&
        w.tick - raidSince >= RAID_POST_TICKS && state.belowAlert !== state.alertSince && !hostileInFront(w, state)) {
      state.belowAlert = state.alertSince;
      note('three_years_squad_below', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, since: raidSince });
    }
    const waitBelow = line && state.belowAlert === state.alertSince;
    const answer = `${raid ? 'raid' : ''}${siege ? ' siege' : ''}${waitBelow ? ' below' : ''}${standingDown ? ' stood down' : ''}${mouth >= 0 ? ` tunnel ${mouth}` : ''}${gnawDriver !== 0 ? ` driver ${gnawDriver}` : ''}:${armed}:${mustering ? 'muster' : ''}:${targets.join(',')}:${ambushIn.join(',')}:${fought.join(',')}:${sallied.join(',')}:${gallery}`;
    if (state.squadId !== 0 && state.answered !== answer) {
      state.answered = answer;
      for (const id of meleeSquads(state)) command(w, { type: 'SquadOrder', squadId: id, order: { kind: 'cancel' } });
      // A raid is met at the gate. A thief or a beast is hunted down, the nearest first, by a
      // squad whose every member holds a weapon; an unarmed squad waits below with everybody else.
      // A hostile indoors is hunted first and by any squad: below is where it is.
      // T-518: below is behind the second line once it stands, and a siege, whose trollkin break
      // doors, is waited for there: a squad in the gatehouse, locked between the gate and the
      // vestibule, has no drink and no way back, and a siege outnumbers it at a broken gate.
      const hunted = raid || mustering ? [...indoors, ...ambushIn, ...fought, ...sallied] : armed ? huntable : indoors;
      for (const squadId of meleeSquads(state)) for (const targetId of hunted) command(w, { type: 'SquadOrder', squadId, order: { kind: 'kill', targetId } });
      const below = line ? behindTheLine(w, state) : w.index(cx + 6, cy + 6, state.hallZ);
      // T-824: a heard tunnel is met at its mouth, where the Gloam come out of a tunnel one tile
      // wide, if the mouth is behind the second line (or there is none) and the squad can walk
      // there. A tunnel that comes out in front of the second line (the cave farm, the stair
      // shaft) is waited for behind the line, as a siege is: on the first sweep (run 46351031525)
      // the three-year tunnels were all one tile from the open ground into the cave farm, a hole
      // beside the gate, and a squad posted at it went out through it to a raid of twenty in the
      // open (6 to 7 dead at each breakthrough, the sapper arena's soil+squad).
      // T-884: in front of the line is where the mouth lies, not its walker region: while the line
      // stands open (letting dwarves in, or not yet locked on the alert's grace) the shaft and the
      // halls are one region. On `three-years-p4-4` (master `9dddc3b5`, day 381) the squad was
      // stationed at a mouth in the coal drift so, and the line locked with it in front.
      const mouthBehind = line && mouth >= 0 && !inFrontOfLine(w, state, mouth) && w.readers.pathing.labelOf(mouth, 'walker') === insideLabel;
      const tunnelFront = mouth >= 0 && line && !mouthBehind;
      const outdoors = (raid && !(siege && line) && !waitBelow && !standingDown && !tunnelFront && !(ambushOnly && ambushIn.length > 0)) || hunted.length > indoors.length + ambushIn.length || mustering;
      const atMouth = raid && mouth >= 0 && !tunnelFront && w.readers.pathing.passable(mouth, 'walker') && (squad?.members ?? []).some((id) => {
        const q = ent.get(id, C.Position);
        return q !== undefined && w.readers.pathing.reachable(w.index(q.x, q.y, q.z), mouth, 'walker');
      });
      // T-835: a sally stands outside the north door, where the raid comes to the gate.
      const post = sallying && !tunnelFront ? w.index(cx + 6, cy + 4, state.z) : outdoors || !w.readers.pathing.passable(below, 'walker') ? gatehouseStairsTile : below;
      for (const squadId of meleeSquads(state)) {
        // A mouth on a tile a station cannot stand on is met from the usual post.
        if (!atMouth || !command(w, { type: 'SquadOrder', squadId, order: { kind: 'station', tile: mouth } }, ['bad_placement', 'out_of_bounds']).ok) {
          stationAt(w, squadId, post);
        }
      }
      // T-603: the marksdwarves go with a squad that fights an ambush, and are sent after the same
      // members; under any other alert they wait in their barracks, below.
      const marks = state.strong?.marksSquadId ?? 0;
      if (marks !== 0) {
        command(w, { type: 'SquadOrder', squadId: marks, order: { kind: 'cancel' } });
        if (fights) {
          for (const targetId of fought) command(w, { type: 'SquadOrder', squadId: marks, order: { kind: 'kill', targetId } });
          stationAt(w, marks, gatehouseStairsTile);
        } else if (gallery !== 0) {
          // T-835: under a raid's, a siege's or a warning's alert they stand at the gallery's slits.
          // T-825: from there they see a rockgnaw's driver at work outside the gate, and shoot it
          // first (16 § Targeting: of a rockgnaw's crew the breaker is its driver).
          command(w, { type: 'SquadOrder', squadId: marks, order: { kind: 'station', tile: gallery } }, ['bad_placement']);
        } else if (gnawDriver !== 0 && !tunnelFront) {
          // T-825: with no gallery, an archer for the rockgnaw's driver stands with the squad at the
          // heard tunnel's mouth, so the beast slips its chain and turns on the Gloam.
          if (!atMouth || !command(w, { type: 'SquadOrder', squadId: marks, order: { kind: 'station', tile: mouth } }, ['bad_placement', 'out_of_bounds']).ok) {
            stationAt(w, marks, post);
          }
        }
      }
    }
  // T-603: once an ambush the squad went out to fight has broken and nothing else threatens, the
  // alert comes down at once: the gate's doors lock on the alert (`lock_on_alert`), and the medics
  // reach the wounded outside only through them (in T-600's arena most of the dead bled out after
  // the fight). Otherwise it waits ALL_CLEAR_TICKS with no danger near.
  } else if (curAlert === 'hearth' && (w.tick - state.lastDangerTick >= ALL_CLEAR_TICKS || state.ambushFought === true)) {
    // T-653: after a raid, a siege or an ambush, where ambushes come, the watch looks before the
    // alert comes down (`lookBeforeAllClear`).
    if (state.ambushFought !== true && state.raidAlert === true && lookBeforeAllClear(w, state)) return;
    if (state.wildEpisodeSince !== undefined) state.wildCalmTick = w.tick;
    state.mustered = false;
    state.calmTick = w.tick;
    state.raidAlert = false;
    command(w, { type: 'SetAlert', level: 'calm' });
    note('three_years_alert', { tick: w.tick, day: Math.floor(w.tick / TICKS_PER_DAY) + 1, calm: true });
    noteThirst(w, state, 'clear');
    state.answered = '';
    cancelSquadOrders(w, state);
  }
}

/**
 * T-580: where ambushes are possible, the gate is watched from the first day they are. An ambush
 * makes for the nearest dwarf outdoors and, with nobody outdoors, for the hearth (18 § Party AI):
 * hidden, through the gate's open doors, down the stair and into the halls, where it springs among
 * the dwarves at work below ground. With the workshops below, nobody was outdoors for most of the
 * day, and in `three-years-p4-1` at shift 150 and `three-years-p4-3` at shift 0 four ambushes of
 * five sprang on the stair or in the halls and both fortresses died out. So a player keeps a lookout
 * at the gate, as the military panel's hint says: a squad of one outside each of the gate's two
 * doors, on duty there, which spots an ambush at `SPOT_RADIUS` as it comes to the gate or to the
 * dwarves nearest it, a step from the stair. The watchmen are the latest adults who are not in the
 * squad, a specialist, the broker or the brewer; they go in with the civilians under any alert (they
 * leave their squads, which keep their posts) and come back once it is down, and a fallen watchman
 * is replaced then. A watchman is at his post about a quarter of the day (he eats, drinks and
 * sleeps below), so the fortress trains its dogs for war from `WATCH_LEAD_DAYS` before: a kennel by the gate, a chain
 * forged ahead of the squad's kit, a trainer who does nothing else until each post has a dog, and
 * every dog trained; a war dog is posted with the watch that has fewest, stays there whatever the
 * alert, and spots at `SPOT_RADIUS_DOG`. A post with a dog has no watchman; one whose dogs have
 * died has one again, and the training goes on.
 */
/** T-580: the kennel, the dogs' training and the watch's posts begin this many days before ambushes are possible. */
const WATCH_LEAD_DAYS = 42;

/**
 * T-580: the kennel goes up by the gate, where it stays (WORK_NEAR_GATE), so the dogs are trained
 * before the first ambush may come. T-855: it is looked at every time, as the other workshops are,
 * so the corners forbidden while it is built (`placeEconomyBuilding`) are opened once it stands.
 * Placed only once, it kept them forbidden for good: on `three-years-p2-3` at shift 150 one of them
 * was the only way out of the gate gallery's room once its walls stood, and two dwarves shut in
 * there stood 16 days and starved.
 */
export function keepKennel(w: TestWorld, state: FortressState, dogs: boolean): void {
  if (dogs || state.placedIds['kennel'] !== undefined) placeEconomyBuilding(w, state, 'kennel', 2, 10);
}

/** T-603: the squads' orders are cancelled as the alert comes down, the marksdwarves' too. */
function cancelSquadOrders(w: TestWorld, state: FortressState): void {
  state.ambushFought = false;
  state.galleryManned = false;
  for (const squadId of [...meleeSquads(state), state.strong?.marksSquadId ?? 0]) {
    if (squadId !== 0) command(w, { type: 'SquadOrder', squadId, order: { kind: 'cancel' } });
  }
}

/**
 * T-653: the ticks each watch post must be held, its watchman or its war dog standing at it, before
 * the gate counts as looked at: more than a threats tick (50), in which a hidden creature that a
 * watcher stands near is spotted.
 */
export const LOOK_TICKS = 60;
/** T-653: the longest the look holds the alert up, should a post find nobody to hold it. */
export const LOOK_MAX_TICKS = 600;

/** T-653: the gate's doors and the second line's, as they stand built. */
function gateDoors(w: TestWorld, state: FortressState): number[] {
  const buildings = w.readers.of<BuildingsReader>('14');
  return [state.gateDoorId, state.gateDoorId2, ...(state.innerDoorIds ?? [])]
    .filter((id) => id !== 0 && buildings.get(id)?.state === 'built');
}

function setGateDoors(w: TestWorld, state: FortressState, mode: 'open' | 'lock_on_alert', line = true): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  for (const id of gateDoors(w, state)) {
    if (!line && (state.innerDoorIds ?? []).includes(id)) continue;
    if (buildings.get(id)?.mode !== mode) command(w, { type: 'SetDoorMode', buildingId: id, mode });
  }
}

/**
 * T-653: an ambush that arrives while the fortress shelters from a raid finds nobody outdoors and
 * makes for the hearth (18 § Party AI): it comes to the gate, finds it locked and waits there,
 * hidden, beside the watch's posts that the watchmen left for the alert. Nobody can see it: its
 * members are not drawn and nothing announces them until a dwarf or a war dog spots one. On day 295
 * of `three-years-p4-1` at shift 100 an ambush of nine waited so through the last day of a raid's
 * alert, two tiles from the squad on the gatehouse stair with a locked door between; the alert came
 * down, the fortress, short of drink after four days inside, came up the stair for the brook, and
 * the ambush sprang 28 ticks later on the first of them. Thirty-one died. So where ambushes come, a
 * player who lowers an alert raised for a raid, a siege, an ambush or a threat warning first sends
 * the watch out to look: the gate's doors (and the second line's) are set open with the alert still
 * up, so that the civilians stay below, the watchmen take their posts, and once each post has been
 * held LOOK_TICKS (a war dog holds its post through any alert), or LOOK_MAX_TICKS have passed, the
 * doors lock on the alert again and the alert comes down. Anything the watch spots springs on it,
 * not on the fortress, and keeps the alert up. Returns whether the look still holds the alert.
 */
export function lookBeforeAllClear(w: TestWorld, state: FortressState): boolean {
  const from = ambushFromDay(w);
  const watch = state.watch ?? [];
  if (from === null || w.tick < from * TICKS_PER_DAY || watch.length === 0) return false;
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  if (state.looking === undefined) {
    state.looking = { since: w.tick, held: {} };
    // T-896: the second line opens for the watchmen (`keepInnerLine`), and the gate's doors once they
    // have passed it and it is locked behind them (`checkFortressDefense`).
    note('three_years_look', { tick: w.tick, day, look: true });
    noteThirst(w, state, 'look');
    return true;
  }
  const ent = w.game.world.entities;
  const combat = w.readers.of<CombatReader>('16');
  const animals = w.readers.of<AnimalsReader>('08');
  const dogSpecies = w.game.registry.table('creatures').index('dog');
  const { since, held } = state.looking;
  let done = true;
  // T-1259: the south door's post is made before the north door's when the north door is built later,
  // and the list then has a hole where the north post goes (`keepGateWatch`): a hole holds no post.
  for (const post of Object.values(watch)) {
    const squad = combat.squad(post.squadId);
    // A post whose tile nobody can stand on (a sapling grown into a tree there) is held by no one:
    // 16 refuses a station order on it (`bad_placement`).
    const post0 = squad?.station ?? null;
    const station = post0 !== null && w.readers.pathing.passable(post0, 'walker') ? post0 : null;
    const dogs = animals.tameList().filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.species === dogSpecies && animals.assignedTo(id) === post.squadId);
    const lookers = [...(squad?.members ?? []), ...dogs];
    const key = String(post.squadId);
    // The watchman is ordered to his post: under the alert a standing station alone does not keep a
    // soldier from his meals and his bed (16 § Squads), and after days behind the gate he wants both.
    if (station !== null && (squad?.members.length ?? 0) > 0 && !squad!.orders.some((o) => o.kind === 'station')) {
      command(w, { type: 'SquadOrder', squadId: post.squadId, order: { kind: 'station', tile: station } });
    }
    // A post nobody can hold (no dog, no adult free to stand there, no ground to stand on) is not waited for.
    if (station === null || lookers.length === 0) {
      if (w.tick - since < LOOK_TICKS) done = false;
      continue;
    }
    const at = lookers.some((id) => {
      const q = ent.get(id, C.Position);
      return q !== undefined && q.z === w.map.zOf(station) && Math.max(Math.abs(q.x - w.map.xOf(station)), Math.abs(q.y - w.map.yOf(station))) <= 1;
    });
    if (!at) {
      delete held[key];
      done = false;
      continue;
    }
    held[key] ??= w.tick;
    if (w.tick - held[key]! < LOOK_TICKS) done = false;
  }
  if (!done && w.tick - since < LOOK_MAX_TICKS) return true;
  endLook(w, state);
  note('three_years_look', { tick: w.tick, day, looked: w.tick - since });
  return false;
}

/**
 * T-897: how long the second line stands open, once the look has found something, for the dwarves who
 * stood in front of it then: two posts' holds, time for a watchman at his post to come down the shaft.
 */
export const FOUND_LET_IN_TICKS = 2 * LOOK_TICKS;

/** T-897: a fortress dwarf standing in front of the second line: above the hall level (the shaft, the gatehouse, the surface) or at the stair's foot. */
function inFrontOfLineNow(w: TestWorld, state: FortressState, id: number): boolean {
  const q = w.game.world.entities.get(id, C.Position);
  return q !== undefined && (q.z > state.hallZ || w.index(q.x, q.y, q.z) === w.index(state.cx + 6, state.cy + 6, state.hallZ));
}

/**
 * T-653: the look is over (it found something, or the alert comes down): the doors lock on the alert again.
 * T-896: when it found something, the second line, locked behind the watchmen, opens again for whoever
 * stands in front of it (the watchmen, the squad at the gatehouse stair): kept locked, it would shut them
 * out with the ambush.
 * T-897: it opens only for those who stood in front of it when the look found something, and is locked
 * outright once they are through, dead, or FOUND_LET_IN_TICKS have passed (`keepInnerLine`). Set back
 * to lock on the alert, it waited its grace again, and the shut-in dwarves with critical thirst went
 * out through it as long as one of them stood in front: on `three-years-p4-1` at peril 4 (the six-year
 * probe, day 410) an ambush hidden at the stair's foot behind a gate door a siege's ram had broken
 * sprang on the watchmen coming up, the line stood open 500 ticks, twenty dwarves went up past the
 * ambush to the drink outdoors, and 28 died there and outside in two days.
 */
function endLook(w: TestWorld, state: FortressState, found = false): void {
  state.looking = undefined;
  if (found) {
    const buildings = w.readers.of<BuildingsReader>('14');
    const ent = w.game.world.entities;
    const ids = ent.with(C.Labors).filter((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress' && inFrontOfLineNow(w, state, id));
    state.foundLetIn = { ids, until: w.tick + FOUND_LET_IN_TICKS };
    const mode = ids.length > 0 ? 'open' : 'locked';
    for (const id of state.innerDoorIds ?? []) {
      if (id !== 0 && buildings.get(id)?.state === 'built' && buildings.get(id)?.mode !== mode) command(w, { type: 'SetDoorMode', buildingId: id, mode });
    }
  }
  setGateDoors(w, state, 'lock_on_alert', !found);
  for (const post of Object.values(state.watch ?? [])) command(w, { type: 'SquadOrder', squadId: post.squadId, order: { kind: 'cancel' } });
}

function keepGateWatch(w: TestWorld, state: FortressState, adults: readonly number[]): void {
  const from = ambushFromDay(w);
  if (from === null || w.tick < (from - WATCH_LEAD_DAYS) * TICKS_PER_DAY) return;
  const staffed = w.tick >= from * TICKS_PER_DAY;
  const buildings = w.readers.of<BuildingsReader>('14');
  const combat = w.readers.of<CombatReader>('16');
  const calm = w.game.world.fortress.alert === 'calm';
  const watch = (state.watch ??= []);
  const squadMembers = combat.squads().find((sq) => sq.id === state.squadId)?.members ?? [];
  const founders = w.game.arrival?.dwarves ?? [];
  const busy = new Set<number>([...squadMembers, ...(state.stoodDown ?? []), ...(state.strong?.trained ?? []), ...founders, ...Object.values(state.economy.specialists),
    state.economy.brewer ?? 0, state.economy.broker?.id ?? 0]);
  // The north door and the south one (the south alone where the north opens on a kill corridor).
  const doors: [number, number][] = state.northWatch === false ? [[state.gateDoorId, 1]] : [[state.gateDoorId2, -1], [state.gateDoorId, 1]];
  // War dogs: a kennel in the workshop hall with a chain from the forge, every dog trained for war,
  // and each war dog posted with the watch that has fewest.
  const animals = w.readers.of<AnimalsReader>('08');
  const dogSpecies = w.game.registry.table('creatures').index('dog');
  const ent = w.game.world.entities;
  // The defence fortress's carpenter and forge work for its own works at the north door: it keeps no war dogs.
  const dogs = state.northWatch === false ? [] : animals.tameList().filter((id) => ent.get(id, C.Creature)?.species === dogSpecies);
  const { phases } = state.economy;
  keepKennel(w, state, dogs.length > 0);
  const forge = state.placedIds['forge'];
  if (state.placedIds['kennel'] !== undefined && !phases.has('kennel chain') && forge !== undefined && buildings.get(forge)?.state === 'built') {
    phases.add('kennel chain');
    // One bar, ahead of the squad's kit: the dogs watch for everybody.
    if (owned(w, 'chain') + owned(w, 'rope') === 0 && command(w, { type: 'AddWorkOrder', workshopId: forge, order: { recipeId: 'forge_chain', mode: 'once', remaining: 1, priority: KIT_FIRST } }).ok) {
      const at = (ent.get(forge, C.Workshop)?.orders.length ?? 1) - 1;
      if (at > 0) command(w, { type: 'ReorderWorkOrder', workshopId: forge, index: at, to: 0 });
    }
  }
  if (buildings.get(state.placedIds['kennel'] ?? 0)?.state === 'built') {
    // Until each post has its dog the training goes ahead of all routine work: an immigrant does
    // nothing else, or, with none yet, the farmer and the cook (civilians who tend the wounded) take
    // it up beside their work. Then the trainer goes back to the general labors.
    const untrained = dogs.filter((id) => ent.get(id, C.Tame)?.trained === 'none').length;
    const done = watch.length === doors.length && watch.every((wt) => dogs.some((id) => animals.assignedTo(id) === wt.squadId));
    const training = !done && untrained > 0;
    if (training !== phases.has('training dogs')) {
      if (training) phases.add('training dogs'); else phases.delete('training dogs');
      command(w, { type: 'SetLaborPriority', labor: 'animal_training', priority: training ? KIT_FIRST : ROUTINE });
    }
    const trainer = state.economy.specialists['trainer'];
    const labors = w.readers.of<JobsReader>('11');
    if (training && (trainer === undefined || !adults.includes(trainer))) {
      const pick = specialistCandidates(w, state)[0];
      if (pick !== undefined) {
        state.economy.specialists['trainer'] = pick;
        dedicate(w, state, pick, ['animal_training'], false);
      } else {
        for (const id of [founders[4], founders[5]]) {
          if (id !== undefined && adults.includes(id) && !labors.laborEnabled(id, 'animal_training')) command(w, { type: 'SetLabor', dwarfId: id, labor: 'animal_training', on: true });
        }
      }
    } else if (!training && trainer !== undefined) {
      delete state.economy.specialists['trainer'];
      const general = w.game.registry.table<{ id: string; defaultOn: boolean }>('labors').rows.slice(1)
        .filter((r) => r.defaultOn && !['mining', 'woodcutting'].includes(r.id)).map((r) => r.id);
      dedicate(w, state, trainer, general);
    }
    for (const id of dogs) {
      const t = ent.get(id, C.Tame);
      // T-1156: a dog still in the cage it was bought in is trained once it is let out.
      if (t?.trained === 'none' && !phases.has(`train:${id}`) && !ent.get(id, C.Creature)?.cagedIn) {
        phases.add(`train:${id}`);
        command(w, { type: 'TrainAnimal', animalId: id, kind: 'war' }, ['not_trainable']);
      }
    }
  }
  const posted = (squadId: number): number => dogs.filter((id) => animals.assignedTo(id) === squadId).length;
  for (const id of dogs) {
    if (ent.get(id, C.Tame)?.trained !== 'war' || animals.assignedTo(id) !== 0 || watch.length === 0) continue;
    // T-835 (T-823's answer to the picklock): once each watch post has its dog, the next war dog is
    // posted behind the second line, where it hears a picklock at the inner doors and barks.
    const line = watch.every((wt) => posted(wt.squadId) > 0) ? lineDogSquad(w, state) : 0;
    const to = line !== 0 && posted(line) === 0 ? line : [...watch].sort((a, b) => posted(a.squadId) - posted(b.squadId))[0]!.squadId;
    command(w, { type: 'AssignAnimal', animalId: id, squadId: to });
    if (to === line) note('three_years_line_dog', { day: Math.floor(w.tick / TICKS_PER_DAY) + 1, dog: id });
  }
  // The north door and the south one; each post is the tile outside its door.
  for (const [i, [doorId, dy]] of doors.entries()) {
    const door = buildings.get(doorId);
    if (door === undefined || door.state !== 'built') continue;
    let post = watch[i];
    if (post === undefined) {
      const name = doors[i]![1] < 0 ? 'North Watch' : 'South Watch';
      if (!command(w, { type: 'CreateSquad', name }).ok) continue;
      const squadId = combat.squads().find((sq) => sq.name === name)!.id;
      // The tile outside the door, or the door's own where that one is no standing ground.
      if (!command(w, { type: 'SetSquadStation', squadId, tile: w.map.offset(door.footprint[0]!, 0, dy, 0) }, ['bad_placement', 'out_of_bounds']).ok) {
        command(w, { type: 'SetSquadStation', squadId, tile: door.footprint[0]! });
      }
      command(w, { type: 'SetSquadMode', squadId, mode: 'active' });
      post = watch[i] = { squadId, dwarfId: 0 };
    }
    const members = combat.squads().find((sq) => sq.id === post!.squadId)?.members ?? [];
    // T-655: a sapling by the door grows into a tree on the post, where nobody can stand: it is felled.
    const at = combat.squad(post.squadId)?.station ?? null;
    if (at !== null && w.map.kindAt(at) === TileKind.Tree && w.map.designationAt(at) === 0) {
      command(w, { type: 'Designate', kind: 'chop', priority: ROUTINE, tiles: [at] }, ['precondition_failed']);
    }
    // A war dog holds the post once one is trained: it stays there, and a squad's dwarf would lead it away.
    if (dogs.some((id) => animals.assignedTo(id) === post!.squadId)) {
      post.dwarfId = 0;
      if (members.length > 0) command(w, { type: 'SetSquadMembers', squadId: post.squadId, members: [] });
      continue;
    }
    if ((!calm && state.looking === undefined) || !staffed) {
      if (members.length > 0) command(w, { type: 'SetSquadMembers', squadId: post.squadId, members: [] });
      continue;
    }
    // T-653: for the look before an alert comes down, a watchman gone to eat, drink or sleep (after
    // days behind the gate a need is often critical, and a critical need outranks any order) is
    // replaced by one who is not.
    const away = (id: number): boolean => state.looking !== undefined && ent.get(id, C.Brain)?.behavior === 'need';
    if (!adults.includes(post.dwarfId) || busy.has(post.dwarfId) || away(post.dwarfId)) {
      const others = new Set(watch.map((wt) => wt.dwarfId));
      post.dwarfId = [...adults].reverse().find((id) => !busy.has(id) && !others.has(id) && !away(id)) ??
        (adults.includes(post.dwarfId) && !busy.has(post.dwarfId) ? post.dwarfId : 0);
    }
    const want = post.dwarfId === 0 ? [] : [post.dwarfId];
    if (members.length !== want.length || members.some((id) => !want.includes(id))) command(w, { type: 'SetSquadMembers', squadId: post.squadId, members: want });
  }
}

/**
 * T-835: the squad of the war dog behind the second line, made the first time a spare war dog is
 * to hand once the line stands, where raids come: a squad with no dwarf, stationed in the south
 * corridor two tiles from the stair's foot, within a picklock's hearing of every inner door (18 §
 * Siege breakers: a dog hears it within 8 tiles). T-823's probe of `p4-4` turned the 32-death siege
 * after a broken gate into 5 with one. 0 where none is wanted.
 */
function lineDogSquad(w: TestWorld, state: FortressState): number {
  const strong = state.strong;
  if (state.strongSquad !== true || strong === undefined || !innerLineBuilt(w, state)) return 0;
  if ((strong.lineDogSquadId ?? 0) !== 0) return strong.lineDogSquadId!;
  const combat = w.readers.of<CombatReader>('16');
  if (!command(w, { type: 'CreateSquad', name: 'Line Dog' }, ['squad_limit']).ok) return 0;
  const squadId = combat.squads().find((sq) => sq.name === 'Line Dog')?.id ?? 0;
  if (squadId === 0) return 0;
  strong.lineDogSquadId = squadId;
  command(w, { type: 'SetSquadStation', squadId, tile: behindTheLine(w, state) }, ['bad_placement', 'out_of_bounds']);
  command(w, { type: 'SetSquadMode', squadId, mode: 'active' });
  return squadId;
}

/** T-835: the squads of soldiers (not the marksdwarves): the first squad and, once the army passes six, the second. */
function meleeSquads(state: FortressState): number[] {
  return [state.squadId, state.strong?.secondSquadId ?? 0].filter((id) => id !== 0);
}

/**
 * T-575: the first squad's members and the soldiers stood down from it who are alive and hold a weapon.
 * T-835: the second squad does not count: counted, it sent the peril-2 squads to meet ambushes at the
 * gate that T-575's rule shelters from, and the sweep's ambush deaths there rose from 32 to 44 a sweep
 * (runs 46422900343 and 46463478322). It stands down with the first.
 */
function armedSoldiers(w: TestWorld, state: FortressState, adults: readonly number[]): number {
  const combat = w.readers.of<CombatReader>('16');
  const members = combat.squads().find((sq) => sq.id === state.squadId)?.members ?? [];
  const from = state.stoodDownFrom ?? {};
  const down = (state.stoodDown ?? []).filter((id) => (from[id] ?? state.squadId) === state.squadId);
  return [...new Set([...members, ...down])].filter((id) => adults.includes(id) && combat.weaponOf(id) !== 0).length;
}

/**
 * T-575: the squads' members who are outdoors leave them for the alert, as civilians, and are kept to be put back: on duty they
 * would fight the ambush where it finds them, one at a time. Those below stay in the squad and on duty, at a post behind the
 * second line. Until the week's sweep of 2026-12-27 all of them were stood down, and called up again only once an ambusher was
 * seen in the halls, some 150 ticks after the alarm: the goblins held the stair by then. No player sends his guards to bed
 * at an alarm.
 */
function standDown(w: TestWorld, state: FortressState): void {
  const ent = w.game.world.entities;
  for (const sid of meleeSquads(state)) {
    const members = w.readers.of<CombatReader>('16').squads().find((sq) => sq.id === sid)?.members ?? [];
    const out = members.filter((id) => (ent.get(id, C.Position)?.z ?? state.hallZ) >= state.z);
    if (out.length === 0) continue;
    state.stoodDown = [...new Set([...(state.stoodDown ?? []), ...out])];
    const from = (state.stoodDownFrom ??= {});
    for (const id of out) from[id] = sid;
    command(w, { type: 'SetSquadMembers', squadId: sid, members: members.filter((id) => !out.includes(id)) });
  }
}

/** T-575: the soldiers stood down who are still alive are put back in their squads (T-835: each in the one it left), with their members. */
function standUp(w: TestWorld, state: FortressState, adults: readonly number[]): void {
  const down = state.stoodDown ?? [];
  if (down.length === 0) return;
  state.stoodDown = [];
  const from = state.stoodDownFrom ?? {};
  state.stoodDownFrom = {};
  const squads = meleeSquads(state);
  for (const sid of squads) {
    const members = w.readers.of<CombatReader>('16').squads().find((sq) => sq.id === sid)?.members ?? [];
    const home = (id: number): number => (squads.includes(from[id] ?? 0) ? from[id]! : state.squadId);
    const back = [...new Set([...members, ...down.filter((id) => home(id) === sid)])].filter((id) => adults.includes(id));
    if (back.length !== members.length) command(w, { type: 'SetSquadMembers', squadId: sid, members: back });
  }
}

/** T-835: the second squad's members who fail `fit` leave it for the alert, as a hunt's or an ambush fight's unfit do from the first. */
function keepSecondFit(w: TestWorld, state: FortressState, fit: (id: number) => boolean): void {
  const sid = state.strong?.secondSquadId ?? 0;
  if (sid === 0) return;
  const members = w.readers.of<CombatReader>('16').squads().find((sq) => sq.id === sid)?.members ?? [];
  const kept = members.filter(fit);
  if (kept.length === members.length) return;
  const out = members.filter((id) => !kept.includes(id));
  state.stoodDown = [...new Set([...(state.stoodDown ?? []), ...out])];
  const from = (state.stoodDownFrom ??= {});
  for (const id of out) from[id] = sid;
  command(w, { type: 'SetSquadMembers', squadId: sid, members: kept });
}

/** One of the hall, awake and on this map, is in front of the second line: on the stair, in the gatehouse or outdoors. */
function folkInFront(w: TestWorld, state: FortressState): boolean {
  const ent = w.game.world.entities;
  return ent.with(C.Labors).some((id) => ent.alive(id) && ent.get(id, C.Creature)?.faction === 'fortress' &&
    ent.get(id, C.Body)?.conscious !== false && inFrontOfLineNow(w, state, id));
}

/** T-835: a hostile party (anything but a caravan) is on the map. */
function threatOnMap(w: TestWorld): boolean {
  const ent = w.game.world.entities;
  return ent.with(C.Party).some((id) => { const p = ent.get(id, C.Party); return p !== undefined && p.purpose !== 'caravan' && p.state !== 'gone'; });
}

/** T-835: the army's soldiers in steel at Proficient (T-601's `ambushKit`). */
function armySteel(w: TestWorld, state: FortressState): number {
  const combat = w.readers.of<CombatReader>('16');
  const ent = w.game.world.entities;
  const members = meleeSquads(state).flatMap((sid) => combat.squads().find((sq) => sq.id === sid)?.members ?? []);
  return members.filter((id) => ent.alive(id) && ambushKit(w, id) === 'steel').length;
}

/**
 * T-835: the army meets a raid in the field when its soldiers in steel at Proficient are at least
 * SALLY_STEEL and at least half the raid's members alive and still to come. T-842's arena: twelve such
 * soldiers against a raid of 22 (0.55) broke every one for 0.7 dead; against 26 iron-armed (0.46),
 * every one for 4 dead; the sweep's three Novice spears lost all three every time.
 */
export const SALLY_STEEL = 6;
function armySallies(w: TestWorld, state: FortressState): boolean {
  const ent = w.game.world.entities;
  let raiders = 0;
  for (const pId of ent.with(C.Party)) {
    const p = ent.get(pId, C.Party);
    if (!p || p.purpose !== 'raid' || p.state === 'gone' || p.state === 'retreat') continue;
    raiders += p.members.filter((m) => ent.alive(m)).length + Math.max(0, p.size - p.members.length);
  }
  const steel = armySteel(w, state);
  return raiders > 0 && steel >= SALLY_STEEL && 2 * steel >= raiders;
}

/** T-835: the living members of every raid on the map that stand outdoors, the nearest to `from` first. */
function raidersOutside(w: TestWorld, from: number): number[] {
  const ent = w.game.world.entities;
  const fx = w.map.xOf(from), fy = w.map.yOf(from);
  const found: { id: number; d: number }[] = [];
  for (const pId of ent.with(C.Party)) {
    const p = ent.get(pId, C.Party);
    if (!p || p.purpose !== 'raid' || p.state === 'gone' || p.state === 'retreat') continue;
    for (const id of p.members) {
      const q = ent.get(id, C.Position);
      if (!ent.alive(id) || q === undefined || ent.get(id, C.Hostile)?.stealthed === true || !w.map.hasFlag(w.index(q.x, q.y, q.z), TileFlag.Outdoor)) continue;
      found.push({ id, d: Math.max(Math.abs(q.x - fx), Math.abs(q.y - fy)) });
    }
  }
  return found.sort((a, b) => a.d - b.d || a.id - b.id).map((f) => f.id);
}

/**
 * T-539: at least SQUAD_SIZE of the squad's armed members stand within MUSTER_RADIUS of its post
 * (and a level of it), so it sets out after wild animals together. T-544: after a wolf or a bear
 * (`inMetal`), members armed in metal. T-601: against an ambush, `need` members that pass `inMetal`
 * (the soldiers in steel).
 */
export function musteredAt(w: TestWorld, state: FortressState, post: number, inMetal: boolean | ((id: number) => boolean) = false, need = SQUAD_SIZE): boolean {
  const combat = w.readers.of<CombatReader>('16');
  const ent = w.game.world.entities;
  const members = combat.squads().find((sq) => sq.id === state.squadId)?.members ?? [];
  const px = w.map.xOf(post);
  const py = w.map.yOf(post);
  const pz = w.map.zOf(post);
  const there = members.filter((id) => {
    const p = ent.get(id, C.Position);
    const fit = typeof inMetal === 'function' ? inMetal(id) : inMetal ? armedInMetal(w, id) : combat.weaponOf(id) !== 0;
    return p !== undefined && fit && Math.abs(p.z - pz) <= 1 && Math.max(Math.abs(p.x - px), Math.abs(p.y - py)) <= MUSTER_RADIUS;
  });
  return there.length >= need;
}

/** T-539: a wild animal in `attack` whose target is a creature of the fortress. */
function attackingDwarf(w: TestWorld, id: number): boolean {
  const ent = w.game.world.entities;
  if (ent.get(id, C.Wild)?.state !== 'attack') return false;
  const target = w.readers.of<CombatReader>('16').targetOf(id);
  return target !== 0 && ent.get(target, C.Creature)?.faction === 'fortress';
}

/** T-539: a wild animal of an `aggressive` species (a wolf, a bear). */
function aggressiveAnimal(w: TestWorld, id: number): boolean {
  const species = w.game.world.entities.get(id, C.Creature)?.species ?? -1;
  return w.readers.of<AnimalsReader>('08').def(species)?.temper === 'aggressive';
}

/** At least three of the squad hold a weapon (a spear, a sword, an axe or a pick). */
function squadArmed(w: TestWorld, state: FortressState): boolean {
  const combat = w.readers.of<CombatReader>('16');
  const members = combat.squads().find((sq) => sq.id === state.squadId)?.members ?? [];
  return members.length >= SQUAD_SIZE && members.filter((id) => combat.weaponOf(id) !== 0).length >= SQUAD_SIZE;
}

/**
 * T-544: a dwarf armed in metal: a weapon of metal in hand and a helm, body armour and greaves of
 * metal on. The forge makes the squad its helms and greaves after its kit (three_years_economy.ts,
 * the 'iron goods' orders), so a squad is armed in metal some weeks after its kit is forged.
 */
export function armedInMetal(w: TestWorld, id: number): boolean {
  const combat = w.readers.of<CombatReader>('16');
  const ent = w.game.world.entities;
  const materials = w.game.registry.table<{ id: string; class: string }>('materials');
  const metal = (item: number): boolean => item !== 0 && materials.byIndex(ent.get(item, C.Item)?.material ?? -1)?.class === 'metal';
  const armor = combat.armorOf(id);
  return metal(combat.weaponOf(id)) && metal(armor.head) && metal(armor.body) && metal(armor.legs);
}

/** T-544: at least SQUAD_SIZE of the squad are armed in metal. */
function squadInMetal(w: TestWorld, state: FortressState): boolean {
  const members = w.readers.of<CombatReader>('16').squads().find((sq) => sq.id === state.squadId)?.members ?? [];
  return members.filter((id) => armedInMetal(w, id)).length >= SQUAD_SIZE;
}

/**
 * T-603: where ambushes come (perils 2 and 4) a player builds toward the squad the ambush bars ask
 * for (T-601). Once the fortress is big enough (`StrongPlan`), the squad is STRONG_SOLDIERS soldiers
 * taken from the immigrants nobody else needs, short swords their weapon (wooden ones from the
 * carpenter until a metal one is free), who train full time in a barracks dug off the hall level's
 * corridors with a Warden among them (16 § Training) until each is Proficient (AMBUSH_SKILL), and
 * then go back to civilian work: there is no skill rust (10). With more adults, AMBUSH_MARKS
 * marksdwarves join them in a ranged squad of their own, with crossbows and bolts from the forge,
 * and shoot at an archery target in the same barracks. Below a floor of adults nobody trains. The
 * forge makes each soldier a steel sword, shield, helm, mail shirt and greaves ahead of its other
 * orders once there is steel, which such a fortress smelts from the squad's first day and asks the
 * Mountainhome for (three_years_economy.ts).
 */
export interface StrongPlan {
  /** The first day the squad of soldiers trains, and the adults it needs. */
  readonly day: number;
  readonly adults: number;
  /** The adults with which the marksdwarves join it. */
  readonly marksAdults: number;
  /** Below this many adults nobody trains. */
  readonly floor: number;
}

/**
 * T-603: from the second year with 24 adults, the marksdwarves at 30, nobody below 20, at both perils.
 * Earlier and smaller cost more than it gave: with 16 adults from day 84 (the marksdwarves at 22,
 * nobody below 12) the peril-4 fortresses lost 25 living dwarves a timeline and gained 6 deaths in a
 * partial sweep, and with that plan at peril 2 alone the sweep's living fell from 1046.25 to 980,
 * neither reaching a bar (reports/data/2026-11-18-t603-strong-squad.md).
 */
export const STRONG_PLAN: StrongPlan = { day: DAYS_PER_YEAR, adults: 24, marksAdults: 30, floor: 20 };

/**
 * T-603: the squad is one soldier more than the bar's five, so that every soldier has a sparring
 * partner (16 § Training: the odd one drills alone at half the experience; in `three-years-p2-3`
 * the fifth of five stood at Novice when the others were Skilled) and a fallen one does not drop the squad under the bar.
 */
export const STRONG_SOLDIERS = AMBUSH_SOLDIERS + 1;

/**
 * T-835, the owner's decision of 2026-11-29 ("The scripted player should grow army with wealth"): the
 * army a fortress keeps grows with its adults, toward what T-842's arena found enough against the
 * raid and the siege a renown-60 fortress draws: 15% soldiers (twelve of 80, in two squads of six)
 * and four marksdwarves (20% with the twelve). Soldiers come in pairs, so that each has a sparring
 * partner (STRONG_SOLDIERS), from the first squad's six to ARMY_MAX_SOLDIERS; a marksdwarf for each
 * ARMY_ADULTS_PER_MARK adults, from AMBUSH_MARKS to ARMY_MAX_MARKS. Adults stand for wealth: renown is
 * wealth and population together (18 § Renown), and the dwarves are what an army is drawn from.
 */
export const ARMY_SOLDIER_PERCENT = 15;
export const ARMY_MAX_SOLDIERS = 12;
export const ARMY_ADULTS_PER_MARK = 20;
export const ARMY_MAX_MARKS = 4;

/** T-835: the soldiers and marksdwarves a fortress of `adults` keeps (`ARMY_SOLDIER_PERCENT`). */
export function armyPlan(adults: number): { soldiers: number; marks: number } {
  const soldiers = Math.min(ARMY_MAX_SOLDIERS, Math.max(STRONG_SOLDIERS, 2 * Math.round((adults * ARMY_SOLDIER_PERCENT) / 200)));
  const marks = Math.min(ARMY_MAX_MARKS, Math.max(AMBUSH_MARKS, Math.round(adults / ARMY_ADULTS_PER_MARK)));
  return { soldiers, marks };
}

/** T-835: the marksdwarves' squad forms this many days before the first siege the schedule shows, to man the gallery. */
export const MARKS_SIEGE_LEAD_DAYS = 56;

/** T-822, T-835: the first day sieges can come, as the Threats panel's schedule preview gives it, or null where none come. */
function siegeFirstDay(w: TestWorld): number | null {
  const preview = w.readers.of<ThreatsReader>('18').schedulePreview()['siege'];
  if (preview === null || preview === undefined) return null;
  const season = ['spring', 'summer', 'autumn', 'winter'].indexOf(preview.season);
  return (preview.year - 1) * DAYS_PER_YEAR + Math.max(0, season) * (DAYS_PER_YEAR / 4);
}

/** T-603: the barracks is a block of rock this size, dug this many days before the squad trains. */
export const BARRACKS_W = 4;
export const BARRACKS_H = 5;
const BARRACKS_LEAD_DAYS = 14;
/**
 * T-619: the squad's quarters, a block of rock nearest the barracks, entered from it or a corridor,
 * dug once the barracks is: one single-bed bedroom on each tile (beds do not block a walk), one for each soldier
 * and marksdwarf, as a player gives the soldiers their beds by the barracks. In `three-years-p4-4` the
 * bedrooms lay 40 to 70 steps from the barracks, and a slow soldier spent the night walking to its
 * bed and stood at drill 1 to 4% of the day (reports/audits/2026-11-18-t615-soldiers-needs.md).
 */
export const QUARTERS_W = 2;
export const QUARTERS_H = 4;
/** T-603: the wooden bolts the carpenter keeps for the range (a practice shot breaks one bolt in five, 16 § Training). */
const TRAINING_BOLTS = 40;
/** T-603: each soldier's steel kit: the forge's recipe, the item and the slot it fills. */
const STEEL_KIT: readonly (readonly [string, string, 'weapon' | 'shield' | 'head' | 'body' | 'legs'])[] = [
  ['forge_short_sword', 'short_sword', 'weapon'], ['forge_shield', 'shield', 'shield'], ['forge_helm', 'helm', 'head'],
  ['forge_mail_shirt', 'mail_shirt', 'body'], ['forge_greaves', 'greaves', 'legs'],
];

/** T-603, T-616: a standing order the forge has had taken off while the steel kits are owed, to put back after. */
interface PausedOrder { readonly recipeId: string; readonly threshold: number; readonly materialFilter: string | null; readonly priority: number }

/** T-603: the strong squad's state. */
export interface StrongSquad {
  /** T-616: the forge's standing orders of iron and steel goods, taken off while the kits are owed. */
  pausedOrders?: PausedOrder[];
  /** T-616: true while a soldier of the squad still lacks a piece of its steel kit (the flux is kept for the smelter then). */
  steelOwed?: boolean;
  /** The barracks: its rock, its zone once dug (0 before) and its archery target (0 before). */
  barracks?: { tiles: number[]; zoneId: number; targetId: number };
  /** T-619: the squad's quarters beside the barracks: its rock, one single-bed room on each tile. */
  quarters?: { tiles: number[] };
  /** The day the squad of five first formed (undefined before). */
  since?: number;
  /** The marksdwarves' squad (0 before). */
  marksSquadId: number;
  /** T-835: the second squad of soldiers, once the army passes six (0 or undefined before). */
  secondSquadId?: number;
  /** T-835: the squad of the war dog posted behind the second line (0 or undefined before). */
  lineDogSquadId?: number;
  /** T-835: the batches of iron bolts ordered for the marksdwarves. */
  boltsOrdered?: number;
  /** The soldiers and marksdwarves taken from civilian work. */
  trained: number[];
  /** The last day the roster and the forge were looked at. */
  day: number;
}

/** T-601, T-603: the squad's members, the soldiers stood down from it, and the marksdwarves. */
function fielded(w: TestWorld, state: FortressState): number[] {
  const squads = w.readers.of<CombatReader>('16').squads();
  const members = (id: number): number[] => (id === 0 ? [] : squads.find((sq) => sq.id === id)?.members ?? []);
  return [...new Set([...members(state.squadId), ...members(state.strong?.secondSquadId ?? 0), ...(state.stoodDown ?? []), ...members(state.strong?.marksSquadId ?? 0)])];
}

/** T-603: the skill a dwarf has in the weapon it holds (0 with none). */
function heldSkill(w: TestWorld, id: number): number {
  const weapon = wieldedWeapon(w.game.world.entities, w.game.registry, id);
  return weapon === null ? 0 : getSkill(w.game.world.entities, w.game.registry, id, weapon.weaponDef.skill);
}

/**
 * T-603: the barracks, dug BARRACKS_LEAD_DAYS before the squad's first day as a block of rock off a
 * corridor of the hall level (`hallBlockSite`), zoned for the squad once dug, and the archery target
 * set up in a corner with no way in beside it, the farthest from the stair, once the marksdwarves
 * have a squad.
 */
function keepBarracks(w: TestWorld, state: FortressState, strong: StrongSquad, day: number): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;
  if (strong.barracks === undefined) {
    if (day < STRONG_PLAN.day - BARRACKS_LEAD_DAYS) return;
    const tiles = hallBlockSite(w, state, BARRACKS_W, BARRACKS_H);
    if (tiles === null) return;
    strong.barracks = { tiles, zoneId: 0, targetId: 0 };
    designateDig(w, tiles, METAL_BUILD);
    return;
  }
  const b = strong.barracks;
  if (b.zoneId !== 0 && buildings.zone(b.zoneId) === undefined) b.zoneId = 0;
  if (b.zoneId === 0) {
    if (!b.tiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
      const rock = b.tiles.filter((t) => w.map.kindAt(t) === TileKind.Wall && w.map.designationAt(t) === 0);
      if (rock.length > 0) designateDig(w, rock, METAL_BUILD);
      return;
    }
    const tiles = b.tiles.filter((t) => buildings.zoneAt(t) === 0 && buildings.zoneTileQualifies('barracks', t));
    if (tiles.length < b.tiles.length / 2 || !command(w, { type: 'CreateZone', zoneType: 'barracks', tiles }, ['bad_zone_tiles']).ok) return;
    b.zoneId = bSystem.lastCreatedZone;
  }
  if (buildings.zone(b.zoneId)?.settings['squad'] !== state.squadId) command(w, { type: 'SetZoneSetting', zoneId: b.zoneId, key: 'squad', value: state.squadId });
  if (b.targetId !== 0 && buildings.get(b.targetId) === undefined) b.targetId = 0;
  if (b.targetId !== 0 || strong.marksSquadId === 0 || w.readers.of<ItemsReader>('13').available('archery_target') === 0) return;
  // The target blocks its tile: a corner of the room with no way in beside it, the farthest from the
  // stair (16 § Squads posts the members on the zone's other tiles).
  const inside = new Set(b.tiles);
  const xs = b.tiles.map((u) => w.map.xOf(u));
  const ys = b.tiles.map((u) => w.map.yOf(u));
  const far = (t: number): number => Math.abs(w.map.xOf(t) - state.cx - 6) + Math.abs(w.map.yOf(t) - state.cy - 6);
  const corners = b.tiles.filter((t) => [Math.min(...xs), Math.max(...xs)].includes(w.map.xOf(t)) && [Math.min(...ys), Math.max(...ys)].includes(w.map.yOf(t)))
    .filter((t) => [-1, 0, 1].every((dy) => [-1, 0, 1].every((dx) => {
      const n = w.map.offset(t, dx, dy, 0);
      return n < 0 || inside.has(n) || w.map.kindAt(n) === TileKind.Wall;
    }))).sort((a, c) => far(c) - far(a) || a - c);
  for (const t of corners) {
    if (buildings.at(t) !== 0 || buildings.ghost('archery_target', t, 0).reason !== null) continue;
    if (command(w, { type: 'PlaceBuilding', buildingType: 'archery_target', origin: t, orientation: 0, materialChoice: 0, priority: METAL_BUILD }, ['bad_placement']).ok) {
      b.targetId = bSystem.lastPlacedBuilding;
      return;
    }
  }
}

/** T-619: the middle tile of the barracks, which the quarters are dug nearest. */
function barracksMiddle(w: TestWorld, strong: StrongSquad): { x: number; y: number } | null {
  const tiles = strong.barracks?.tiles ?? [];
  if (tiles.length === 0) return null;
  const xs = tiles.map((t) => w.map.xOf(t)), ys = tiles.map((t) => w.map.yOf(t));
  return { x: (Math.min(...xs) + Math.max(...xs) + 1) / 2, y: (Math.min(...ys) + Math.max(...ys) + 1) / 2 };
}

/**
 * T-619: the squad's quarters (QUARTERS_W by QUARTERS_H), dug once the barracks is zoned: a bed and
 * a bedroom on each tile, and each soldier and marksdwarf given one of them (14 § Rooms: the room it
 * owned goes back to the daily assignment). A room whose owner has left the squads is given to the
 * next who has none here.
 */
export function keepQuarters(w: TestWorld, state: FortressState, strong: StrongSquad): void {
  const buildings = w.readers.of<BuildingsReader>('14');
  const bSystem = w.game.world.scheduler.byId('14') as BuildingsSystem;
  if ((strong.barracks?.zoneId ?? 0) === 0) return;
  if (strong.quarters === undefined) {
    const middle = barracksMiddle(w, strong);
    const tiles = middle === null ? null : hallBlockSite(w, state, QUARTERS_W, QUARTERS_H, middle, strong.barracks!.zoneId);
    if (tiles === null) return;
    strong.quarters = { tiles };
    designateDig(w, tiles, METAL_BUILD);
    return;
  }
  const q = strong.quarters;
  if (!q.tiles.every((t) => w.map.kindAt(t) === TileKind.Floor)) {
    const rock = q.tiles.filter((t) => w.map.kindAt(t) === TileKind.Wall && w.map.designationAt(t) === 0);
    if (rock.length > 0) designateDig(w, rock, METAL_BUILD);
    return;
  }
  const rooms: number[] = [];
  for (const t of q.tiles) {
    const zone = buildings.zoneAt(t);
    if (zone === 0) {
      if (buildings.at(t) === 0) command(w, { type: 'PlaceBuilding', buildingType: 'bed', origin: t, orientation: 0, materialChoice: 0, priority: METAL_BUILD }, ['bad_placement', 'not_discovered']);
      if (buildings.zoneTileQualifies('bedroom', t) && command(w, { type: 'CreateZone', zoneType: 'bedroom', tiles: [t] }, ['bad_zone_tiles']).ok) rooms.push(bSystem.lastCreatedZone);
    } else if (buildings.zone(zone)?.type === 'bedroom') rooms.push(zone);
  }
  const ent = w.game.world.entities;
  const squad = strong.trained.filter((id) => ent.alive(id));
  const furnished = (zone: number): boolean => buildings.zone(zone)?.tiles.some((t) => { const b = buildings.get(buildings.at(t)); return b?.state === 'built' && b.typeId === 'bed'; }) === true;
  for (const id of squad) {
    if (rooms.includes(buildings.bedroomOf(id))) continue;
    const free = rooms.find((zone) => furnished(zone) && !squad.includes(buildings.ownerOf(zone)));
    if (free === undefined) break;
    command(w, { type: 'AssignRoom', zoneId: free, dwarfId: id });
  }
}

/**
 * T-603: who stands in a squad of `size`: its living members still in `pool` (the adults no role
 * holds), then the others of the pool with the highest `score`, the lowest id first; none in `taken`.
 */
export function pickSquad(current: readonly number[], pool: readonly number[], size: number, score: (id: number) => number, taken: ReadonlySet<number>): number[] {
  const kept = current.filter((id) => pool.includes(id) && !taken.has(id)).slice(0, size);
  const others = pool.filter((id) => !kept.includes(id) && !taken.has(id)).sort((a, b) => score(b) - score(a) || a - b);
  return [...kept, ...others].slice(0, size);
}

/** T-603: a squad trains while one of it is short of Proficient in its weapon, the barracks is dug and the fortress has its plan's floor of adults. */
export function squadTrains(skills: readonly number[], adults: number, barracks: boolean, plan: StrongPlan): boolean {
  return barracks && adults >= plan.floor && skills.some((k) => k < AMBUSH_SKILL);
}

/**
 * T-603: the strong squad's roster, training and kit, looked at once a day while the alert is down.
 * Returns true once the squad of five has formed: from then on its roster is kept here, not by the
 * militia's refill.
 */
function keepStrongSquad(w: TestWorld, state: FortressState, adults: readonly number[]): boolean {
  if (state.strongSquad !== true || state.squadId === 0) return false;
  // Off with a raid of the hall's own (27), or called to one: its roster waits until it is home.
  if (state.strong?.since !== undefined && w.readers.has('27') && w.readers.of<SortiesReader>('27').current()?.order.squads.includes(state.squadId) === true) return true;
  const day = Math.floor(w.tick / TICKS_PER_DAY);
  const strong = (state.strong ??= { marksSquadId: 0, trained: [], day: -1 });
  if (strong.day === day || w.game.world.fortress.alert !== 'calm') return strong.since !== undefined;
  strong.day = day;
  const plan = STRONG_PLAN;
  keepBarracks(w, state, strong, day);
  keepQuarters(w, state, strong);
  if (strong.since === undefined) {
    if (day < plan.day || armingSquad(state) || adults.length < plan.adults || (strong.barracks?.zoneId ?? 0) === 0) return false;
    strong.since = day;
    command(w, { type: 'SetSquadEquipment', squadId: state.squadId, equipment: { weaponClass: 'sword' } });
    // The Mountainhome's next caravans bring steel and its body armour and shield, iron bars and
    // flux for the fortress's own, and coal to burn it with (20 § Requests). T-620: the helm, greaves
    // and sword asked for in their place came 0.5 pieces a fortress-timeline in T-616's sweep. T-642:
    // iron bars in place of the charcoal, as the fortress digs its own coal and iron binds the steel.
    command(w, { type: 'SetRequests', civ: 'mountainhome', entries: [
      { itemType: 'bar', material: 'steel', priority: 3 }, { itemType: 'mail_shirt', material: 'steel', priority: 2 }, { itemType: 'shield', material: 'steel', priority: 2 },
      { itemType: 'bar', material: 'iron', priority: 2 }, { itemType: 'coal_bar', priority: 1 },
      { itemType: 'raw_stone', material: 'limestone', priority: 1 }, { itemType: 'seed', material: 'dimcap', priority: 2 }] });
    note('three_years_strong_squad', { day: day + 1, adults: adults.length });
  }
  const combat = w.readers.of<CombatReader>('16');
  const jobs = w.readers.of<JobsReader>('11');
  const dwarves = w.readers.of<DwarvesReader>('10');
  const founders = new Set(w.game.arrival?.dwarves ?? []);
  const { economy } = state;
  const watchmen = new Set((state.watch ?? []).map((wt) => wt.dwarfId));
  const eligible = (id: number): boolean => adults.includes(id) && !founders.has(id) && !Object.values(economy.specialists).includes(id) &&
    id !== economy.broker?.id && id !== economy.brewer && !watchmen.has(id);
  const squadOf = (id: number): SquadWithId | undefined => combat.squads().find((sq) => sq.id === id);
  // The marksdwarves' squad, once the fortress can spare two more, or (T-835) a season or two before
  // the first siege the Threats panel's schedule shows: the gallery is where a siege is met.
  const siegeDay = siegeFirstDay(w);
  const marksWanted = adults.length >= plan.marksAdults || (siegeDay !== null && day >= siegeDay - MARKS_SIEGE_LEAD_DAYS);
  if (strong.marksSquadId === 0 && marksWanted && command(w, { type: 'CreateSquad', name: 'Bolts' }).ok) {
    strong.marksSquadId = combat.squads().find((sq) => sq.name === 'Bolts')?.id ?? 0;
    command(w, { type: 'SetSquadEquipment', squadId: strong.marksSquadId, equipment: { weaponClass: 'crossbow', armor: 'any', ranged: true } });
    command(w, { type: 'SetSquadMode', squadId: strong.marksSquadId, mode: 'off' });
  }
  const main = squadOf(state.squadId);
  const marksSquad = strong.marksSquadId === 0 ? undefined : squadOf(strong.marksSquadId);
  const pool = adults.filter(eligible);
  // T-615: the skills first, then the quickest and most enduring: Agility sets a dwarf's pace and
  // Endurance slows its hunger and tiredness (10 § Attributes). Picked by skill alone (by id among
  // immigrants with none), one to three soldiers a squad walked so slowly between bed, food and
  // barracks that they stood at drill 1 to 6% of the day (Agility 44 to 60 against 82 to 100).
  const score = (skills: readonly string[]) => (id: number): number =>
    skills.reduce((n, sk) => n + dwarves.skill(id, sk), 0) * 1000 + dwarves.attribute(id, 'agi') + dwarves.attribute(id, 'end');
  const marksNow = marksSquad?.members ?? [];
  // T-835: the army grows with the fortress (`armyPlan`): a second squad of soldiers past the first six.
  const army = armyPlan(adults.length);
  const secondSize = army.soldiers - STRONG_SOLDIERS;
  if ((strong.secondSquadId ?? 0) === 0 && secondSize > 0 && command(w, { type: 'CreateSquad', name: 'Shields' }, ['squad_limit']).ok) {
    strong.secondSquadId = combat.squads().find((sq) => sq.name === 'Shields')?.id ?? 0;
    command(w, { type: 'SetSquadEquipment', squadId: strong.secondSquadId, equipment: { weaponClass: 'sword', armor: 'any' } });
    command(w, { type: 'SetSquadMode', squadId: strong.secondSquadId, mode: 'off' });
    note('three_years_army', { day: day + 1, adults: adults.length, ...army });
  }
  const second = (strong.secondSquadId ?? 0) === 0 ? undefined : squadOf(strong.secondSquadId!);
  const secondNow = second?.members ?? [];
  const meleeScore = score(['sword', 'shield', 'dodge', 'armor_use']);
  const soldiers = pickSquad(main?.members ?? [], pool, STRONG_SOLDIERS, meleeScore, new Set([...marksNow, ...secondNow]));
  const marks = marksSquad ? pickSquad(marksNow, pool, army.marks, score(['crossbow', 'dodge']), new Set([...soldiers, ...secondNow])) : [];
  const seconds = second ? pickSquad(secondNow, pool, Math.max(0, secondSize), meleeScore, new Set([...soldiers, ...marks])) : [];
  if (main && (soldiers.length !== main.members.length || soldiers.some((id) => !main.members.includes(id)))) {
    command(w, { type: 'SetSquadMembers', squadId: state.squadId, members: soldiers });
  }
  if (marksSquad && (marks.length !== marksSquad.members.length || marks.some((id) => !marksSquad.members.includes(id)))) {
    command(w, { type: 'SetSquadMembers', squadId: strong.marksSquadId, members: marks });
  }
  if (second && (seconds.length !== second.members.length || seconds.some((id) => !second.members.includes(id)))) {
    command(w, { type: 'SetSquadMembers', squadId: strong.secondSquadId!, members: seconds });
  }
  strong.trained = [...soldiers, ...seconds, ...marks];
  // A soldier keeps no pick or axe (11 § Assignment): it leaves them to the miners and woodcutters.
  for (const id of strong.trained) for (const labor of ['mining', 'woodcutting']) {
    if (jobs.laborEnabled(id, labor)) command(w, { type: 'SetLabor', dwarfId: id, labor, on: false });
  }
  // A soldier is the Warden, and the squads' training goes a quarter faster (10 § Titles). The squad
  // keeps no leader: one stood down for an ambush would stay its leader outside it.
  const warden = dwarves.holder('warden');
  if (soldiers.length > 0 && !soldiers.includes(warden)) command(w, { type: 'AssignTitle', title: 'warden', dwarfId: soldiers[0]! });
  const barracks = (strong.barracks?.zoneId ?? 0) !== 0;
  const mode = (ids: readonly number[]): 'train' | 'off' => (squadTrains(ids.map((id) => heldSkill(w, id)), adults.length, barracks, plan) ? 'train' : 'off');
  const mainNow = squadOf(state.squadId);
  if (mainNow && mainNow.mode !== mode(soldiers)) command(w, { type: 'SetSquadMode', squadId: state.squadId, mode: mode(soldiers) });
  const marksNowSquad = strong.marksSquadId === 0 ? undefined : squadOf(strong.marksSquadId);
  if (marksNowSquad && marksNowSquad.mode !== mode(marks)) command(w, { type: 'SetSquadMode', squadId: strong.marksSquadId, mode: mode(marks) });
  const secondSquadNow = (strong.secondSquadId ?? 0) === 0 ? undefined : squadOf(strong.secondSquadId!);
  if (secondSquadNow && secondSquadNow.mode !== mode(seconds)) command(w, { type: 'SetSquadMode', squadId: strong.secondSquadId!, mode: mode(seconds) });
  keepStrongKit(w, state, [...soldiers, ...seconds], marks);
  return true;
}

/**
 * T-603: the strong squad's kit. The forge makes each soldier who lacks one a steel sword, shield,
 * helm, mail shirt and greaves, put first among its orders (a workshop works its first runnable
 * order, 12 § Operation, and these wait for steel); a crossbow for each marksdwarf without one, and
 * fifty iron bolts once; the carpenter the archery target and the wooden bolts the range uses up.
 */
function keepStrongKit(w: TestWorld, state: FortressState, soldiers: readonly number[], marks: readonly number[]): void {
  const ent = w.game.world.entities;
  const reg = w.game.registry;
  const recipes = reg.table('recipes');
  const steel = reg.table('materials').index('steel');
  const buildings = w.readers.of<BuildingsReader>('14');
  const forge = state.placedIds['forge'] ?? 0;
  const carpenter = state.placedIds['carpenter'] ?? 0;
  const ready = (id: number, type: string): boolean => id !== 0 && state.orderedWorkshops.has(type) && buildings.get(id)?.state === 'built';
  const orders = (id: number): readonly { recipe: number; mode: string; materialFilter: number | string | null }[] => ent.get(id, C.Workshop)?.orders ?? [];
  // The script's own once orders: a standing order of the same recipe keeps stock, not this squad.
  const hasOrder = (id: number, recipeId: string, material?: number): boolean =>
    orders(id).some((o) => o.recipe === recipes.index(recipeId) && o.mode === 'once' && (material === undefined || o.materialFilter === material));
  const first = (id: number): void => {
    const last = orders(id).length - 1;
    if (last > 0) command(w, { type: 'ReorderWorkOrder', workshopId: id, from: last, to: 0 });
  };
  const add = (id: number, order: Record<string, unknown>): boolean => command(w, { type: 'AddWorkOrder', workshopId: id, order: { priority: ROUTINE, ...order } }).ok;
  const { phases } = state.economy;
  const strong = state.strong!;
  const materials = reg.table<{ id: string }>('materials');
  if (ready(forge, 'forge')) {
    const slotOf = (id: number, slot: 'weapon' | 'shield' | 'head' | 'body' | 'legs'): number => {
      const eq = ent.get(id, C.Equipment);
      return eq === undefined ? 0 : slot === 'weapon' ? eq.weapon : slot === 'shield' ? eq.shield : eq.armor[slot];
    };
    const inSteel = (item: number): boolean => item !== 0 && ent.alive(item) && ent.get(item, C.Item)?.material === steel;
    const all = [...new Set([...soldiers, ...(state.stoodDown ?? [])])];
    const standing = all.slice(0, AMBUSH_SOLDIERS);
    let owed = standing.length < AMBUSH_SOLDIERS || STEEL_KIT.some(([, , slot]) => standing.some((id) => !inSteel(slotOf(id, slot))));
    // T-835: once the first five are in steel, the rest of the army is put in steel as it comes.
    const steelFor = owed ? standing : all;
    for (const [recipeId, type, slot] of STEEL_KIT) {
      const lacking = steelFor.filter((id) => !inSteel(slotOf(id, slot))).length;
      if (lacking > 0 && steelFor === standing) owed = true;
      const want = lacking - steelStock(w, type);
      if (want > 0 && !hasOrder(forge, recipeId, steel) && add(forge, { recipeId, mode: 'once', remaining: want, materialFilter: 'steel' })) first(forge);
    }
    // T-835: meanwhile the soldiers past the first five, and the marksdwarves, wear iron: a piece of
    // metal in every slot (T-842: iron marksdwarves at the gallery do nearly as well as steel ones).
    // While the steel is owed, only from iron to spare, as the steel is smelted from it.
    const metal = (item: number): boolean => item !== 0 && ent.alive(item) && reg.table<{ id: string; class: string }>('materials').byIndex(ent.get(item, C.Item)?.material ?? -1)?.class === 'metal';
    const ironIdx = materials.index('iron');
    const spareIron = !owed || w.readers.of<ItemsReader>('13').countAvailable({ type: reg.table('items').index('bar'), materialId: ironIdx }) >= IRON_KIT_SPARE;
    if (spareIron) {
      for (const [recipeId, type, slot] of STEEL_KIT) {
        const wearers = [...all.slice(AMBUSH_SOLDIERS), ...(slot === 'weapon' || slot === 'shield' ? [] : marks)];
        const lacking = wearers.filter((id) => !metal(slotOf(id, slot))).length;
        const want = lacking - metalStock(w, type);
        if (want > 0 && !hasOrder(forge, recipeId, ironIdx) && add(forge, { recipeId, mode: 'once', remaining: want, materialFilter: 'iron' })) first(forge);
      }
    }
    // T-603, T-616: while the kits are owed the forge makes no other goods of iron or steel, crafts
    // for the caravans nor the standing armour and weapons: the iron goes to the smelter's steel, and
    // the steel to the kits. The picks stay, for the miners. Iron armour forged meanwhile went to the
    // soldiers who would wear steel and to the militia; in T-606's sweep the forge made 60 to 90 iron
    // pieces in three years and the smelter 0 to 10 steel bars. The orders are taken off and put back
    // as they were (an order keeps at least one in stock, 12).
    strong.steelOwed = owed;
    const pausable = (): number => (ent.get(forge, C.Workshop)?.orders ?? []).findIndex((o) => o.mode === 'maintain' && o.recipe !== recipes.index('forge_pick'));
    if (owed) {
      for (let at = pausable(); at >= 0; at = pausable()) {
        const o = ent.get(forge, C.Workshop)!.orders[at]!;
        const materialFilter = typeof o.materialFilter === 'number' ? materials.byIndex(o.materialFilter)?.id ?? null : o.materialFilter;
        (strong.pausedOrders ??= []).push({ recipeId: recipes.byIndex(o.recipe)?.id ?? '', threshold: o.threshold, materialFilter, priority: o.priority });
        command(w, { type: 'RemoveWorkOrder', workshopId: forge, index: at });
      }
    } else if ((strong.pausedOrders ?? []).length > 0) {
      for (const o of strong.pausedOrders!) add(forge, { recipeId: o.recipeId, mode: 'maintain', threshold: o.threshold, priority: o.priority, ...(o.materialFilter === null ? {} : { materialFilter: o.materialFilter }) });
      strong.pausedOrders = [];
    }
    const crossbows = marks.filter((id) => wieldedWeapon(ent, reg, id)?.weaponDef.id !== 'crossbow').length - w.readers.of<ItemsReader>('13').available('crossbow');
    if (crossbows > 0 && !hasOrder(forge, 'forge_crossbow') && add(forge, { recipeId: 'forge_crossbow', mode: 'once', remaining: crossbows, materialFilter: 'iron' })) first(forge);
    // A batch of iron bolts (25) for each marksdwarf (T-835: as the marksdwarves grow).
    const batches = strong.boltsOrdered ?? (phases.has('marks bolts') ? AMBUSH_MARKS : 0);
    if (marks.length > batches && add(forge, { recipeId: 'forge_bolts', mode: 'once', remaining: marks.length - batches, materialFilter: 'iron' })) {
      phases.add('marks bolts');
      strong.boltsOrdered = marks.length;
      first(forge);
    }
  }
  // A soldier with no sword trains with a wooden one, as the skill it learns is its weapon's and
  // carries over to the steel sword (16 § Training): the fortress's iron goes to its steel. The
  // militia it replaces hands in its swords and spears (16 § Equipment, T-1515), and the soldiers take those first.
  const swords = soldiers.filter((id) => wieldedWeapon(ent, reg, id)?.weaponDef.weaponClass !== 'sword').length -
    w.readers.of<ItemsReader>('13').available('short_sword') - w.readers.of<ItemsReader>('13').available('training_sword');
  if (ready(carpenter, 'carpenter') && swords > 0 && !hasOrder(carpenter, 'make_training_sword') &&
    add(carpenter, { recipeId: 'make_training_sword', mode: 'once', remaining: swords })) first(carpenter);
  if (ready(carpenter, 'carpenter') && marks.length > 0) {
    if (!phases.has('archery target') && owned(w, 'archery_target') === 0 && add(carpenter, { recipeId: 'make_archery_target', mode: 'once', remaining: 1 })) {
      phases.add('archery target');
      first(carpenter);
    }
    if (!phases.has('training bolts') && add(carpenter, { recipeId: 'make_bolts_wood', mode: 'maintain', threshold: TRAINING_BOLTS })) phases.add('training bolts');
  }
}

/** T-601: the squad as a sprung ambush finds it. */
export interface AmbushSquad {
  /** Soldiers in a steel helm, body armour and greaves with a steel weapon and shield, at AMBUSH_SKILL in the weapon's skill. */
  steel: number;
  /** Marksdwarves at AMBUSH_SKILL in the crossbow with a crossbow and bolts. */
  marks: number;
  /** Units of cloth in stock for the medics' bandages. */
  cloth: number;
}

/** T-601: the bar the squad clears and the largest sprung ambush it fights (none and 0: it fights none). */
export function ambushBar(s: AmbushSquad): { bar: 'full squad' | 'soldiers alone' | 'none'; size: number } {
  if (s.steel < AMBUSH_SOLDIERS || s.cloth < AMBUSH_CLOTH) return { bar: 'none', size: 0 };
  return s.marks >= AMBUSH_MARKS ? { bar: 'full squad', size: AMBUSH_FULL_SIZE } : { bar: 'soldiers alone', size: AMBUSH_SOLDIERS_SIZE };
}

/** T-601: the squad fights a sprung ambush of `size` (its members alive and still to come) outside. */
export function fightsAmbush(s: AmbushSquad, size: number): boolean {
  return size > 0 && size <= ambushBar(s).size;
}

/** T-601: what a dwarf brings to the ambush bars: a soldier in steel, a marksdwarf, or nothing (''). */
export function ambushKit(w: TestWorld, id: number): 'steel' | 'marks' | '' {
  const ent = w.game.world.entities;
  const reg = w.game.registry;
  const eq = ent.get(id, C.Equipment);
  const weapon = wieldedWeapon(ent, reg, id);
  if (eq === undefined || weapon === null || eq.weapon !== weapon.item) return '';
  const skilled = getSkill(ent, reg, id, weapon.weaponDef.skill) >= AMBUSH_SKILL;
  if (weapon.weaponDef.id === 'crossbow') {
    // T-603: the bolts a marksdwarf shoots, carried beside its quiver (16 § Equipment) or, as the arena gives them, in it.
    return skilled && findAmmoForShooter(ent, reg, id, weapon.weaponDef.launcher?.ammo ?? 'bolt') !== 0 ? 'marks' : '';
  }
  const steel = reg.table('materials').index('steel');
  const inSteel = (item: number): boolean => item !== 0 && ent.alive(item) && ent.get(item, C.Item)?.material === steel;
  return skilled && weapon.weaponDef.launcher === undefined && [eq.weapon, eq.shield, eq.armor.head, eq.armor.body, eq.armor.legs].every(inSteel) ? 'steel' : '';
}

/** T-601: the squad's members and the soldiers stood down from it, counted against the ambush bars, and the cloth in stock. */
export function ambushSquad(w: TestWorld, state: FortressState): AmbushSquad {
  const ent = w.game.world.entities;
  const kits = fielded(w, state).filter((id) => ent.alive(id)).map((id) => ambushKit(w, id));
  return { steel: kits.filter((k) => k === 'steel').length, marks: kits.filter((k) => k === 'marks').length,
    cloth: w.readers.of<ItemsReader>('13').countAvailable({ category: 'textile/cloth' }) };
}

/** T-601: the living members of every sprung ambush on the map that stand outdoors, the nearest to `from` first. */
function sprungAmbushersOutside(w: TestWorld, from: number): number[] {
  const ent = w.game.world.entities;
  const fx = w.map.xOf(from);
  const fy = w.map.yOf(from);
  const found: { id: number; d: number }[] = [];
  for (const id of ent.with(C.Hostile)) {
    const h = ent.get(id, C.Hostile);
    const p = ent.get(id, C.Position);
    if (!h || !p || !ent.alive(id) || h.stealthed === true || !sprungAmbusher(w, h.partyId)) continue;
    if (!w.map.hasFlag(w.index(p.x, p.y, p.z), TileFlag.Outdoor)) continue;
    found.push({ id, d: Math.max(Math.abs(p.x - fx), Math.abs(p.y - fy)) });
  }
  return found.sort((a, b) => a.d - b.d || a.id - b.id).map((f) => f.id);
}

/**
 * T-601: the strongest squad a fortress fields, for the sweep's report: its members armed in metal
 * (a metal weapon, helm, body armour and greaves), the metal of their body armour, their skill in
 * their weapon, and its count against the ambush bars.
 */
export interface SquadReach {
  day: number;
  inMetal: number;
  /** The body armour's metal of each member armed in metal, and its weapon skill, best first. */
  metals: string[];
  skills: number[];
  steel: number;
  marks: number;
  bar: 'full squad' | 'soldiers alone' | 'none';
}

/** T-601: once a day, the squad is weighed and kept when it is the strongest yet (the bar, then steel, metal and skill). */
function trackSquad(w: TestWorld, state: FortressState): void {
  const day = Math.floor(w.tick / TICKS_PER_DAY) + 1;
  if (state.squadSeenDay === day) return;
  state.squadSeenDay = day;
  const ent = w.game.world.entities;
  const combat = w.readers.of<CombatReader>('16');
  const members = fielded(w, state).filter((id) => ent.alive(id));
  const materials = w.game.registry.table<{ id: string }>('materials');
  const metal = members.filter((id) => armedInMetal(w, id)).map((id) => {
    const weapon = wieldedWeapon(ent, w.game.registry, id);
    return { metal: materials.byIndex(ent.get(combat.armorOf(id).body, C.Item)?.material ?? -1)?.id ?? '?',
      skill: weapon === null ? 0 : getSkill(ent, w.game.registry, id, weapon.weaponDef.skill) };
  }).sort((a, b) => b.skill - a.skill);
  const strength = ambushSquad(w, state);
  const now: SquadReach = { day, inMetal: metal.length, metals: metal.map((m) => m.metal), skills: metal.map((m) => m.skill),
    steel: strength.steel, marks: strength.marks, bar: ambushBar(strength).bar };
  const rank = (s: SquadReach): number[] => [{ none: 0, 'soldiers alone': 1, 'full squad': 2 }[s.bar], s.steel, s.inMetal, s.skills.reduce((a, b) => a + b, 0)];
  const best = state.bestSquad;
  const better = best === undefined || (() => {
    const [a, b] = [rank(now), rank(best)];
    const i = a.findIndex((v, k) => v !== b[k]);
    return i >= 0 && a[i]! > b[i]!;
  })();
  if (better) state.bestSquad = now;
  // T-603: the first day the squad cleared each bar, and once a week what it is on its way there.
  if (now.bar !== 'none') (state.barDays ??= {})[now.bar] ??= day;
  if (now.bar === 'full squad') state.barDays!['soldiers alone'] ??= day;
  if (state.strongSquad === true && day % 7 === 0) {
    const reg = w.game.registry;
    const skillOf = (id: number): string => {
      const weapon = wieldedWeapon(ent, reg, id);
      return weapon === null ? 'unarmed' : `${weapon.weaponDef.id}:${getSkill(ent, reg, id, weapon.weaponDef.skill)}`;
    };
    const squadOf = (id: number): { mode: string; members: number[] } | undefined => combat.squads().find((sq) => sq.id === id);
    const main = squadOf(state.squadId);
    const marks = state.strong?.marksSquadId ? squadOf(state.strong.marksSquadId) : undefined;
    note('three_years_squad', { day, adults: w.readers.of<DwarvesReader>('10').adults().filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length,
      mode: main?.mode ?? null, soldiers: (main?.members ?? []).map((id) => `${skillOf(id)}${ambushKit(w, id) === 'steel' ? 'S' : armedInMetal(w, id) ? 'M' : ''}`),
      marks: (marks?.members ?? []).map((id) => `${skillOf(id)}${ambushKit(w, id) === 'marks' ? 'B' : ''}`), steelBars: steelStock(w, 'bar'),
      cloth: strength.cloth, bar: now.bar });
  }
}

/** T-835: the iron bars that stay in stock for the steel while the first five's steel is owed, before the army's iron kits are forged. */
const IRON_KIT_SPARE = 20;

/** T-835: available units of `type` of any metal (fortress stock, not owned or claimed). */
function metalStock(w: TestWorld, type: string): number {
  const ent = w.game.world.entities;
  const t = w.game.registry.table('items').index(type);
  const materials = w.game.registry.table<{ id: string; class: string }>('materials');
  let n = 0;
  for (const id of ent.with(C.Item)) {
    const it = ent.get(id, C.Item)!;
    if (it.type !== t || materials.byIndex(it.material)?.class !== 'metal' || it.carriedBy || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Owned | ItemFlag.Forbidden | ItemFlag.Reserved)) !== 0) continue;
    n += it.count;
  }
  return n;
}

/** T-603: available units of `type` in steel (fortress stock, not owned or claimed). */
function steelStock(w: TestWorld, type: string): number {
  const ent = w.game.world.entities;
  const t = w.game.registry.table('items').index(type);
  const steel = w.game.registry.table('materials').index('steel');
  let n = 0;
  for (const id of ent.with(C.Item)) {
    const it = ent.get(id, C.Item)!;
    if (it.type !== t || it.material !== steel || it.carriedBy || (it.flags & (ItemFlag.Merchant | ItemFlag.Foreign | ItemFlag.Owned | ItemFlag.Forbidden | ItemFlag.Reserved)) !== 0) continue;
    n += it.count;
  }
  return n;
}

/** T-601: the journal's record of the squad against ambushes: the strongest squad fielded and how each sprung ambush was answered. */
export function squadRecord(state: FortressState): SquadRecord {
  return { best: state.bestSquad ?? null, answers: { ...(state.ambushAnswers ?? {}) }, barDays: { ...(state.barDays ?? {}) },
    toll: Object.fromEntries(Object.entries(state.ambushToll ?? {}).map(([k, v]) => [k, { ...v }])) };
}

/**
 * T-601, T-603: the strongest squad fielded, each sprung ambush by its first answer, the first day
 * each ambush bar was cleared, and the toll of the ambushes by answer (deaths of the fortress and of
 * its squad, members of the ambush felled).
 */
export interface SquadRecord {
  best: SquadReach | null;
  answers: Record<string, number>;
  barDays: Partial<Record<'full squad' | 'soldiers alone', number>>;
  toll: Record<string, { ambushes: number; deaths: number; soldiers: number; fell: number }>;
}

function speciesName(w: TestWorld, id: number): string {
  return w.game.registry.table<{ id: string }>('creatures').byIndex(w.game.world.entities.get(id, C.Creature)?.species ?? -1)?.id ?? 'unknown';
}

/**
 * The wild animals a player answers: every living aggressive or territorial one that can walk to
 * the gate and is within WILD_NEAR of it, and every aggressive carnivore within WILD_NEAR of a dwarf
 * on the surface, the nearest to the gate first.
 * T-529: a territorial animal (a boar, a badger) is answered only at the gate. It attacks only a
 * dwarf who walks into its ground, lets a fleeing one go, and keeps that ground away from the
 * fortress (08 § Wild behavior), so a dwarf near it is not hunted. Sent after every one near a
 * dwarf on the surface, the squad went 15 to 40 tiles out behind a gate the hearth alert had
 * locked, met the boars one soldier at a time, unarmoured, and no medic could reach the wounded:
 * on seed `three-years` at relief 1 it lost 6 to 14 dwarves in 400 days at each of six shifts.
 * T-538: so is an aggressive animal that is no carnivore (a bear): it hunts no dwarf, attacks only
 * one within `APPROACH_RADIUS` and lets a fleeing one go (08 § Wild behavior). Once a struck bear
 * fought back instead of fleeing, the squad sent after every bear near a surface dwarf lost about
 * ten more dwarves a sweep to bears (reports/data/2026-11-09-t538-wild-deaths.txt).
 */
export function dangerousWildlife(w: TestWorld, state: FortressState, dwarves: readonly number[]): number[] {
  const ent = w.game.world.entities;
  const animals = w.readers.of<AnimalsReader>('08');
  const wild = animals.wildList();
  if (wild.length === 0) return [];
  const gate = { x: state.cx + 6, y: state.cy + 6, z: state.z };
  // Dwarves below ground are behind the gate already: only those on the surface count.
  const places = [gate, ...dwarves.map((id) => ent.get(id, C.Position)).filter((p) => p !== undefined && p.z >= state.z)];
  const gateLabel = w.readers.pathing.labelOf(w.index(gate.x, gate.y + 2, state.z), 'walker');
  const found: { id: number; d: number }[] = [];
  for (const id of wild) {
    const row = animals.def(ent.get(id, C.Creature)?.species ?? -1);
    const temper = row?.temper;
    const p = ent.get(id, C.Position);
    if (!p || (temper !== 'aggressive' && temper !== 'territorial')) continue;
    if (w.readers.pathing.labelOf(w.index(p.x, p.y, p.z), 'walker') !== gateLabel) continue;
    // T-538: only an aggressive carnivore (a wolf) hunts dwarves; a bear is answered at the gate.
    const near = temper === 'aggressive' && row?.diet === 'carnivore' ? places : [gate];
    if (!near.some((q) => q !== undefined && Math.abs(q.z - p.z) <= 2 && Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)) <= WILD_NEAR)) continue;
    found.push({ id, d: Math.max(Math.abs(gate.x - p.x), Math.abs(gate.y - p.y)) });
  }
  return found.sort((a, b) => a.d - b.d || a.id - b.id).map((f) => f.id);
}

/** T-596: the party is an ambush that has sprung and is not on its way out. */
function sprungAmbusher(w: TestWorld, partyId: number): boolean {
  const p = partyId === 0 ? undefined : w.game.world.entities.get(partyId, C.Party);
  return p !== undefined && p.purpose === 'ambush' && p.ambushSprung === true && p.state !== 'retreat' && p.state !== 'gone';
}

/**
 * T-461: the hostiles of no party a player answers: each one awake and in sight that can walk to a
 * dwarf within WILD_NEAR of it, the nearest first. Monsters in a cavern the fortress has no way into
 * do not count. T-596: with `ambush`, instead the members of a sprung ambush that stand indoors (in
 * the halls or on the stair) and can walk to a dwarf within WILD_NEAR of them.
 */
function hostilesIndoors(w: TestWorld, dwarves: readonly number[], ambush = false): number[] {
  const ent = w.game.world.entities;
  const label = (p: { x: number; y: number; z: number }): number => w.readers.pathing.labelOf(w.index(p.x, p.y, p.z), 'walker');
  const places = dwarves.map((id) => ent.get(id, C.Position)).filter((p) => p !== undefined);
  const found: { id: number; d: number }[] = [];
  for (const id of ent.with(C.Hostile)) {
    const h = ent.get(id, C.Hostile);
    const p = ent.get(id, C.Position);
    if (!h || !p || h.behaviorState === 'asleep' || h.stealthed === true) continue;
    if (ambush ? !sprungAmbusher(w, h.partyId) || w.map.hasFlag(w.index(p.x, p.y, p.z), TileFlag.Outdoor) : h.partyId !== 0) continue;
    const own = label(p);
    let d = Infinity;
    for (const q of places) {
      if (Math.abs(q.z - p.z) > 2 || label(q) !== own) continue;
      d = Math.min(d, Math.max(Math.abs(q.x - p.x), Math.abs(q.y - p.y)));
    }
    if (d <= WILD_NEAR) found.push({ id, d });
  }
  return found.sort((a, b) => a.d - b.d || a.id - b.id).map((f) => f.id);
}

/**
 * Advance the fortress while watching for danger: the defence is looked at every WATCH_EVERY
 * ticks, the rest of the management at the caller's own pace.
 */
export function playThreeYears(w: TestWorld, state: FortressState, ticks: number, watch?: () => void): void {
  const end = w.tick + ticks;
  while (w.tick < end) {
    stepTrading(w, state, Math.min(WATCH_EVERY, end - w.tick));
    watch?.();
    checkFortressDefense(w, state);
    watchCistern(w, state);
  }
}

/**
 * T-488: the fewest dwarves, at the end of a run, of a fortress asked for its halls and bedrooms:
 * the embark party's size. Raids that cut a fortress below it can leave the rooms half dug (in
 * `three-years-p2-4` at shift 50 the halls were still being dug when the miners died) or their
 * furniture broken by miserable survivors; a handful of dwarves is not asked to finish or keep them.
 */
export const ROOMS_WITNESS_POPULATION = 7;

/**
 * T-629: the days a fortress must have held ROOMS_WITNESS_POPULATION adults before the end to be
 * asked for its halls and bedrooms. The script digs and furnishes rooms for the dwarves it has
 * (`checkFortressRooms`: bedrooms two ahead of the population, beds for the population and one),
 * so a remnant that grows again late has not had the time to make them: `three-years-p2-4` at
 * shift 50 (T-629) was four dwarves from day 173, six immigrants came on day 309, and it ended on
 * day 336 with ten adults, twelve bedrooms dug and two furnished, the carpenter still at the beds.
 * Two seasons are time to dig and furnish rooms for a wave.
 */
export const ROOMS_WITNESS_DAYS = 56;

/**
 * T-918: the fewest adults, at the end of a run, of a fortress asked for its gate (the six walls and
 * both doors): the embark party's size, as for the rooms. A fortress cut below it by raids is a
 * remnant whose few hands go to food, drink and its wounded first, with its builders maybe among the
 * dead (three of the seven founders build); on T-909's change, `three-years-p4-3` at shift 0 lost
 * nineteen dwarves to a raid and an ambush and ended Year 3 with one, a gate wall still down, and its
 * sweep job failed on a collapse the sweep's figures already count. A fortress seen short within
 * GATE_WALL_REBUILD_TICKS of the end has that long, as a wall lost has, to put its gate back.
 */
export const GATE_WITNESS_POPULATION = ROOMS_WITNESS_POPULATION;

/** The fortress's living adults, as the rooms and gate witnesses count them. */
function fortressAdults(w: TestWorld): number {
  const ent = w.game.world.entities;
  return w.readers.of<DwarvesReader>('10').adults().filter((id) => ent.get(id, C.Creature)?.faction === 'fortress').length;
}

/** T-629: notes a tick at which the fortress has fewer than ROOMS_WITNESS_POPULATION adults (called by `checkFortressRooms`). */
export function noteRoomsPopulation(w: TestWorld, state: FortressState): void {
  if (fortressAdults(w) < ROOMS_WITNESS_POPULATION) state.roomsShortTick = w.tick;
}

/**
 * T-156: what the script exists to exercise, each of which must have happened by the end of a
 * run. Returns the witnesses that are missing. The squad holds at every peril, and the gate in a
 * fortress of at least GATE_WITNESS_POPULATION adults not seen short within GATE_WALL_REBUILD_TICKS
 * of the end (T-918); the halls and bedrooms in a fortress of at least ROOMS_WITNESS_POPULATION dwarves (T-488) that has
 * held that many for the last ROOMS_WITNESS_DAYS (T-629); at perils
 * 2 and 4 a living fortress has also raised the hearth alert and lowered it, and traded.
 */
export function fortressWitnesses(w: TestWorld, state: FortressState, peril: number): string[] {
  const buildings = w.readers.of<BuildingsReader>('14');
  const { cx, cy } = state;
  const missing: string[] = [];
  const built = (id: number): boolean => buildings.get(id)?.state === 'built';
  const walls = [[cx + 5, cy + 5], [cx + 7, cy + 5], [cx + 5, cy + 6], [cx + 7, cy + 6], [cx + 5, cy + 7], [cx + 7, cy + 7]]
    .map(([x, y]) => buildings.at(w.index(x!, y!, state.z)));
  // T-918: a fortress below GATE_WITNESS_POPULATION adults, or seen below it within
  // GATE_WALL_REBUILD_TICKS of the end, is not asked for its gate.
  const gateHands = fortressAdults(w) >= GATE_WITNESS_POPULATION
    && !(state.roomsShortTick !== undefined && w.tick - state.roomsShortTick < GATE_WALL_REBUILD_TICKS);
  // T-426: a wall that burnt within GATE_WALL_REBUILD_TICKS of the end may still be going up.
  const rebuilding = state.gateWallLostTick !== 0 && w.tick - state.gateWallLostTick < GATE_WALL_REBUILD_TICKS;
  if (gateHands && !rebuilding && !walls.every((id) => id !== 0 && buildings.get(id)?.typeId === 'wall' && built(id))) missing.push('gate walls built');
  // T-846: a gate door that breakers broke (T-826: or a Gloam charge blew), down for under GATE_WALL_REBUILD_TICKS since it broke or
  // since the last alert (a siege late in Year 3, and the fortress has not yet had the calm days to
  // hang it again), may still be going up. T-902: so may a door the script itself took down to hang
  // again (the iron swap) within GATE_WALL_REBUILD_TICKS: on `three-years-p4-3` at shift 50 the swap
  // began on Year 3's last day, calm, and the run ended before the door hung. A swap that stalls
  // longer is not excused. T-1211: a door lost any other way (any blast, fire, a door that stood and
  // went) is excused as a broken one.
  const brokenTick = state.gateDoorBrokenTick ?? 0;
  const swapTick = state.gateDoorSwapTick ?? 0;
  const doorGoingUp = (brokenTick !== 0 && w.tick - brokenTick < GATE_WALL_REBUILD_TICKS) || (swapTick !== 0 && w.tick - swapTick < GATE_WALL_REBUILD_TICKS);
  if (gateHands && !doorGoingUp && (!built(state.gateDoorId) || !built(state.gateDoorId2))) missing.push('gate doors built');
  const rooms = (type: string): number => buildings.zonesOfType(type).filter((id) => buildings.roomScore(id)?.requirementsMet === true).length;
  const regrown = state.roomsShortTick !== undefined && w.tick - state.roomsShortTick < ROOMS_WITNESS_DAYS * TICKS_PER_DAY;
  if (fortressAdults(w) >= ROOMS_WITNESS_POPULATION && !regrown) {
    if (rooms('hearth_hall') < 1) missing.push('a hearth hall');
    if (rooms('dining_hall') < 1) missing.push('a dining hall');
    if (rooms('bedroom') < 7) missing.push(`seven bedrooms (${rooms('bedroom')})`);
  }
  if (!w.readers.of<CombatReader>('16').squads().some((sq) => sq.id === state.squadId)) missing.push('the squad');
  if (peril >= 2) {
    const alerts = w.events('AlertChanged');
    if (!alerts.some((e) => e['to'] === 'hearth') || !alerts.some((e) => e['from'] === 'hearth' && e['to'] === 'calm')) missing.push('the hearth alert raised and lowered');
    if (w.events('TradeCompleted').length === 0) missing.push('a completed trade');
  }
  return missing;
}
