/**
 * Component definitions.
 *
 * Every component interface of `04-implementation/schemas/components.md`, and a `ComponentType`
 * registry carrying the owner metadata of that document's § Component ownership table.
 * `test/unit/components.test.ts` parses the table and fails on any drift.
 *
 * `Idx<...>` is a dense registry index; the content definition types arrive with T-M0-06, so the
 * type argument is a name tag until then. It is erased either way: `Idx<T>` is `number`.
 */

import {
  DenseComponentStore,
  EntityStore,
  MapComponentStore,
  SoaComponentStore,
  growInt16,
  growInt32,
  growInt8,
  growUint16,
  growUint8,
  type ComponentStore,
  type ComponentType,
} from './entities';
import type {
  Alert,
  Civ,
  DamageType,
  EntityId,
  Fixed,
  Idx,
  MoodTier,
  MovementClass,
  Priority,
  Quality,
  RoomTier,
  Severity,
  Tick,
  TileIndex,
  WoundType,
} from './types';

export type { ComponentStore, ComponentType } from './entities';

// ---------- component interfaces ----------

export interface Position {
  x: number;
  y: number;
  z: number;
}

export interface Motion {
  pathId: number;
  stepIndex: number;
  progress: Fixed;
  speed: Fixed;
  movementClass: MovementClass;
  repathCount: number;
  waitUntil: Tick;
}

export interface Creature {
  species: Idx<'SpeciesDef'>;
  name: string;
  sex: 0 | 1;
  ageTicks: number;
  faction: string;
  /** `species.size` */
  sizeClass: number;
  bodyPlan: Idx<'BodyPlanDef'>;
  /** Installed cage item holding this dormant creature (19). */
  cagedIn?: EntityId;
  /** Its species' `bodiless` word (`creatures.md` § Column key): it has no `Body`. Absent: it has one. */
  bodiless?: true;
  /** One of a caravan whose people froze in this land before: it wears furs, and the cold does not wound it (20 § Movement step 4). Absent: no. */
  furs?: true;
}

export interface Wound {
  type: WoundType;
  severity: Severity;
  bleed: Fixed;
  pain: number;
  healRemaining: number;
  damage: number;
  bandaged: boolean;
  sutured: boolean;
  splinted: boolean;
  cleaned: boolean;
  dressed: boolean;
  infected: boolean;
  infectedSince: Tick;
  createdTick: Tick;
  curedAt?: Tick;
  /** `17` § Infection: dressed with brimstone salve, rolled for infection at half the chance; absent: no. */
  salved?: true;
}

export interface BodyPart {
  hp: number;
  maxHp: number;
  wounds: Wound[];
  destroyed: boolean;
}

export interface Body {
  /** Length 6, in {@link BodySlot} order. */
  parts: BodyPart[];
  blood: number;
  maxBlood: number;
  pain: number;
  conscious: boolean;
  permanent: string[];
  diagnosed: boolean;
}

export interface Attributes {
  str: number;
  agi: number;
  tou: number;
  end: number;
  wil: number;
  wit: number;
  cha: number;
}

export interface Skills {
  level: Uint8Array;
  xp: Uint16Array;
  lastRaised: Idx<'SkillDef'>;
}

export interface Needs {
  hunger: number;
  thirst: number;
  rest: number;
  social: number;
  comfort: number;
  purpose: number;
  joy: number;
}

export interface Personality {
  traits: [Idx<'TraitDef'>, Idx<'TraitDef'>, Idx<'TraitDef'>];
  /** One or two rows of `likes`, drawn at arrival (`15` § Likes); absent: none. */
  likes?: Idx<'LikeDef'>[];
}

export interface Schedule {
  sleepStartHour: number;
  sleepHours: number;
}

export interface Relationships {
  friends: EntityId[];
  grudges: { id: EntityId; untilTick: Tick }[];
  talkCount: [EntityId, number][];
  spouse: EntityId;
  pets: EntityId[];
}

export interface Title {
  title: 'none' | 'thane' | 'warden' | 'broker' | 'chief_medic';
}

export interface Brain {
  behavior: 'flee' | 'retreat' | 'patient' | 'need' | 'duty' | 'work' | 'social' | 'idle' | 'march';
  behaviorUntil: Tick;
  targetTile: TileIndex;
  activity: string;
  lastMistTick: Tick;
  lastOutdoorThoughtHour: number;
  daysUnderground: number;
  /** The last tick this dwarf was in danger from fire or running from it (10 § Behavior selection); absent before its first flight and in older saves. */
  fireFlight?: Tick;
  /** When this dwarf last went for food or drink past a beast that the hall keeps out of a cavern for (10 § Behavior selection, step 4); absent before the first and in older saves. */
  wentPast?: Tick;
  /** The wounded dwarf whose wound this one goes to hold, or holds, below in a cavern that is kept out of (18 § Cavern monsters, Keep out, *The wounded*); absent: none. */
  holds?: EntityId;
  /** The last tick a view over a cavern moved this dwarf (10 § Needs); absent before the first and in older saves. */
  viewSeen?: Tick;
  /** The hostile this civilian last ran or hid from, and when (10 § Behavior selection, step 1); absent before its first flight and in older saves. */
  fledFrom?: EntityId;
  fledTick?: Tick;
  /**
   * The tick this soldier's watch at its post began: an alert's order holds it (10 § Behavior selection step 5,
   * `WATCH_HOURS`); absent off such a watch and in older saves.
   */
  watchSince?: Tick;
  /** Whether the soldier has left its post for a need since `watchSince`: on its return a new watch begins. Absent: no. */
  watchLeft?: boolean;
  /**
   * What a raid in view asks of this soldier of an active squad, as it last heard (16 § Squads, *Up for a raid*): to be up, or to
   * rest by turns. Absent: no raid, not such a soldier, and older saves.
   */
  raid?: 'up' | 'turns';
  /** What a foe inside the doors asks of this soldier on duty, as it last heard (16 § Squads, *A foe inside the doors*). Absent: none is, and older saves. */
  inside?: 'up' | 'near' | 'turns';
  /**
   * The tick this civilian's stretch in shelter under a `hearth` alert began (10 § Behavior selection step 2,
   * `WATCH_HOURS`, T-1178); absent out of shelter and in older saves.
   */
  shelterSince?: Tick;
  /** Whether the civilian has left its shelter for a need or a job since `shelterSince`: its return begins a new stretch. Absent: no. */
  shelterLeft?: boolean;
  /**
   * The hours in a row, this one counted, that have found the dwarf outdoors in a cold that bites (17's
   * `COLD_INJURY_C`; 10 § Behavior selection, step 7, *Warming up*); absent under a roof, in milder air and in older saves.
   */
  coldHours?: number;
}

export interface Labors {
  /** Bitset over labor indices. */
  enabled: Uint8Array;
  /** The labors left off for a newcomer because the hall has better hands for them, ascending; the player's `SetLabor` takes one out (11 § Labors). Absent: none. */
  left?: number[];
}

export interface Worker {
  jobId: number;
  phase: number;
  carrying: EntityId;
  toolId: EntityId;
}

export interface ActiveThought {
  thought: Idx<'ThoughtDef'>;
  startTick: Tick;
  baseValue: number;
  /** The word the thought's text names (`smelled_smokehouse`'s `{meat}`: "boar"); absent: none. */
  detail?: string;
  /** Whom the thought is about: `friend_died`'s dead dwarf (15 § Grief and burial); absent: nobody named. */
  subject?: EntityId;
}

export interface Mood {
  value: number;
  tier: MoodTier;
  thoughts: ActiveThought[];
  sulkCounterDays: number;
  /** 15 § Sulks: the hours Miserable since the last `DayPassed`; absent: 0. */
  miserableHours?: number;
}

export interface Equipment {
  weapon: EntityId;
  shield: EntityId;
  armor: Record<'head' | 'body' | 'arms' | 'legs' | 'feet', EntityId>;
  clothing: Record<'body' | 'legs' | 'feet' | 'over', EntityId>;
  quiver: EntityId;
}

export interface Soldier {
  squadId: EntityId;
  onDuty: boolean;
  stance: 'hold' | 'pursue';
  targetId: EntityId;
  cooldownUntil: Tick;
  lastShiftTick: Tick;
  /** `16` § Squads, a duel: the foe he is sent out to alone, whatever his squad does; absent: none. */
  duel?: EntityId;
}

export interface Patient {
  hospitalZoneId: EntityId;
  bedId: EntityId;
  /** Job kinds. */
  needs: string[];
  admittedTick: Tick;
  /** Washed with soap this admission (`17` § Patients and hospitals): no wound is rolled for infection; absent: not. */
  washed?: true;
  /**
   * The tick of the alert that this dwarf bleeds with no bandage or cloth to be had (`17` § Player-facing
   * behavior); a wound that bleeds until bandaged, made after it, raises it again. Absent: none raised.
   */
  noDressingAlerted?: Tick;
  /**
   * The tick of the alert that this dwarf bleeds with no other dwarf having the medicine labor (`17`
   * § Player-facing behavior, T-1364); a wound that bleeds until bandaged, made after it, raises it again.
   * Absent: none raised.
   */
  noMedicAlerted?: Tick;
  /** The tick of the last alert that this dwarf lies in a cavern that is kept out of, with every way to it past a beast (18 § Cavern monsters, Keep out). Absent: none. */
  cutOffTold?: Tick;
}

/** `components.md` § ItemFlag. */
export enum ItemFlag {
  Forbidden = 1,
  Dump = 2,
  Melt = 4,
  Reserved = 8,
  Owned = 16,
  AtDepot = 32,
  Merchant = 64,
  /** Superset (D-074): linked to a built piece of furniture (`Building.itemId`); out of every search and count of available stock. */
  Installed = 128,
  /** D-219: created outside fortress possession; retained until actual loot recovery. */
  Foreign = 256,
}

export interface Item {
  type: Idx<'ItemTypeDef'>;
  material: Idx<'MaterialDef'>;
  quality: Quality;
  wear: number;
  count: number;
  containerId: EntityId;
  ownerId: EntityId;
  flags: number;
  crafterId: EntityId;
  rotStart: Tick;
  rotStage: 0 | 1 | 2 | 3;
  /** jobId */
  reservedBy: number;
  carriedBy: EntityId;
  /** Creature held by a cage item (19); 0 or absent for an empty cage. */
  occupantId?: EntityId;
  /** The named dead dwarf engraved on a memorial slab. */
  memorialDwarfId?: EntityId;
  /** The gem set in a channel (`25` § Channels); absent: none. */
  stone?: Idx<'MaterialDef'>;
  /** A channel whose stone split at its holder's death (`13` § Corpses): it casts nothing; absent: no. */
  stoneSplit?: true;
  /** The stone set in a weapon, armor piece or ammunition (`25` § Setting stones); absent: none. */
  enchant?: ItemEnchant;
  /** Days aged in a working cellar toward the next stage (`13` § Aging in a cellar); absent: 0. */
  cellarDays?: number;
  /** The aging stage: 1 aged, 2 vintage; absent: young. */
  age?: 1 | 2;
  /** A meal's seasonings: the materials of its ingredients tagged `seasoning`, ascending (`12` § Operation); absent: none. */
  seasoned?: Idx<'MaterialDef'>[];
  /** Rotten food that was a dish: the meal's type before it rotted (`13` § Rot); absent: no dish. */
  dish?: Idx<'ItemTypeDef'>;
  /** A `stuffed` item's stuffing: the material of its last input (`12` § Operation); absent: none. */
  stuffing?: Idx<'MaterialDef'>;
  /** The tick it turns to compost on a compost heap (`13` § The compost heap); absent: no count. */
  compostAt?: Tick;
  /** Its own name: a king's tomb's relic (`03` § Sealed vaults), an artifact's (`13` § Artifacts); absent: none. */
  name?: string;
  /** What makes it an artifact (`13` § Artifacts); absent: an ordinary item. */
  art?: ItemArt;
  /** The barrow it was laid in, by its place in 03's `barrows` (`03` § Barrows); absent: no grave good. */
  graveOf?: number;
  /** Ordered put back in its barrow (`13` § Putting a grave good back); absent: no. */
  returning?: true;
}

/** An item's enchantment: the `enchants` row and the runesmith's quality roll, which scales its numbers. */
export interface ItemEnchant {
  id: Idx<'EnchantDef'>;
  tier: Quality;
}

/** An artifact's traits, its quirk and its history (`13` § Artifacts). */
export interface ItemArt {
  traits: Idx<'ItemTraitDef'>[];
  /** The killer trait's kind. */
  kind?: Idx<'KillerKindDef'>;
  quirk?: Idx<'ItemQuirkDef'>;
  road: 'vault' | 'trader' | 'captain' | 'inspired';
  fromTick: Tick;
  /** The maker's name, or "a goblin captain". */
  from?: string;
  /** An inspired work's least worth. */
  floor?: number;
  /** Whose likeness a statue is, by name. */
  of?: string;
  /** The dwarf it was given to (`16` § Equipment). */
  bearerId?: EntityId;
  /** The dwarf who bore it last, once it is nobody's again (15: `artifact_lost`); absent: none yet, or one bears it now. */
  lastBearerId?: EntityId;
  /** The last 8 who bore it, by name. */
  bearers?: string[];
  kills?: number;
  /** Bites: the dwarves it has cut. */
  bitten?: EntityId[];
  /** Last stand: the day it last held its wearer up. */
  stoodDay?: number;
  /** Singing: the day it last hummed. */
  humDay?: number;
}

export interface Container {
  contents: EntityId[];
  capacity: number;
  /** `wagon` is the embark wagon's own container (a building; D-074). */
  classId: 'barrel' | 'bag' | 'bin' | 'chest' | 'bucket' | 'cage' | 'wagon';
}

export interface Corpse {
  species: Idx<'SpeciesDef'>;
  diedTick: Tick;
  wornItems: EntityId[];
  dwarfName: string | null;
  /** 13 § Corpses: creature size in weight units. */
  weight?: number;
  /** Whether a slaughtered animal had not reached adulthood (08 § Breeding). */
  juvenile?: boolean;
  /** A slab has resolved grief for these remains. */
  memorialized?: boolean;
}

export interface Building {
  type: Idx<'BuildingDef'>;
  material: Idx<'MaterialDef'>;
  /**
   * `ruined`: a ruin's wreck (`14` § Wrecks): it stands on its tiles and does nothing until it is
   * taken apart.
   */
  state: 'planned' | 'constructing' | 'built' | 'ruined';
  origin: TileIndex;
  footprint: TileIndex[];
  orientation: 0 | 1 | 2 | 3;
  itemId: EntityId;
  /** Door mode, hatch mode, trap mode. */
  mode: string;
  linkedIds: EntityId[];
  ownerId: EntityId;
  settings: Record<string, unknown>;
  /** Bridge raised, floodgate open, lever on. */
  toggled: boolean;
  /** The items a building with wants holds (`14` § Building wants), each flagged `Installed`; absent: none. */
  held?: EntityId[];
  /** A drying rack's held items with the drying days each has gained (`14` § The drying rack); absent: none. */
  dryDays?: [EntityId, number][];
  /** A candle stand's days burned of its burning candle (`14` § Candle stands and lanterns); absent: none. */
  burnDays?: number;
  /**
   * A pyre that burns or has burned (`14` § The pyre): on fire until `until`, the bodies of that fire, the
   * tick a great one was last lit, the dwarves who have come to watch since `seenSince`, and the dwarf who has set the
   * match for the next one; absent: never lit, and no match set.
   */
  pyre?: { burning?: true; until: Tick; bodies: number; great?: Tick; seenSince?: Tick; seen?: EntityId[]; match?: EntityId };
  /**
   * Its number among the buildings of its type ("Kitchen #2", `14` § Names and numbers), given when
   * it is placed and never changed; absent only in an older save, which 14 numbers at load.
   */
  number?: number;
}

export interface WorkOrder {
  /** Stable identity for global orders; assigned on first use for older saves. */
  serial?: number;
  recipe: Idx<'RecipeDef'>;
  remaining: number;
  mode: 'once' | 'maintain';
  threshold: number;
  priority: Priority;
  materialFilter: Idx<'MaterialDef'> | string | null;
  /** Named dead dwarf for `make_memorial_slab`. */
  memorialDwarfId?: EntityId;
  /** A transform recipe's target: one of input 0's item types (`12` § Work orders); absent: any of them. */
  targetType?: Idx<'ItemTypeDef'>;
  /** The tomb a standing coffin order makes coffins for, or the hospital that one for its supplies is for (`12` § Work orders, Coffins for a tomb, For the hospital); absent: none. */
  forZoneId?: EntityId;
  /** Made for the Thane's wish (`12` § Work orders, For the Thane's wish): by this dwarf alone, and only a piece of this quality or better counts; absent: an ordinary order. */
  forWish?: { by: EntityId; quality: number };
  /** The tick from which a workshop has started other orders before this one (`12` § Work orders, Turns); absent: it waits for nobody. */
  waitingSince?: number;
  /** It had its turn, or was set aside for a beast, while a less urgent order could run: it lets one other order through (`12` § Work orders, Turns); absent: it has not. */
  hadTurn?: true;
  /** It takes the cloth kept for wounds too (`12` § Cloth kept for dressings, Let go); absent: it leaves it. */
  takesKept?: true;
}

export interface Workshop {
  orders: WorkOrder[];
  currentJobId: number;
  suspended: boolean;
  assignedWorker: EntityId;
  magmaPowered: boolean;
  lastBlockedReason: string | null;
  /** `12` § Operation 2: the orders whose inputs exist but lie out of reach of the work tile; absent: none. */
  outOfReach?: OutOfReach[];
}

/**
 * `12` § Operation 2: an order remembered as out of reach, by its recipe id with its material filter
 * and target type (absent: none), the item ids named ('|'-joined) and the tick until which the
 * workshop skips orders of its kind. An entry whose time is over stays until an order of its kind
 * starts or none is left, so the skip is told once.
 */
export interface OutOfReach {
  recipe: string;
  material?: Idx<'MaterialDef'> | string;
  target?: Idx<'ItemTypeDef'>;
  input: string;
  until: number;
}

export interface Zone {
  type: Idx<'ZoneTypeDef'>;
  /** Sorted. */
  tiles: TileIndex[];
  settings: Record<string, unknown>;
  /**
   * Its number among the zones of its type ("Tomb #2", `14` § Names and numbers), given when it is
   * made and never changed; absent only in an older save, which 14 numbers at load.
   */
  number?: number;
}

export interface StockpileFilter {
  categories: string[];
  materialClasses: string[] | 'any';
  /** 13 § Stockpiles (T-665): material tags whose materials are taken whatever the classes allow (`flux`); absent: none. Sorted. */
  materialTags?: string[];
  minQuality: Quality;
  maxQuality: Quality;
  allowRot: boolean;
}

export interface Stockpile {
  filter: StockpileFilter;
  containersWanted: { barrel: number; bag: number; bin: number };
  priority: Priority;
  linkedSources: EntityId[];
  /** 13 § Stockpiles: `only` artifacts (a strongroom) or `none`; absent: any. */
  artifacts?: 'only' | 'none';
  /** The cellar setting (`13` § Aging in a cellar); absent: off. */
  cellar?: true;
  /** A cellar's last judgement: a working cellar; absent: not (or not a cellar). */
  cellarOk?: true;
  /** Why a cellar does not work, at its last judgement; absent when it works or is no cellar. */
  cellarReason?: 'lit' | 'too_warm' | 'too_cold';
  /** The temperature that broke it (the warmest or the coldest tile), with `too_warm` or `too_cold`. */
  cellarC?: number;
}

export interface Room {
  zoneId: EntityId;
  score: number;
  tier: RoomTier;
  ownerId: EntityId;
  enclosed: boolean;
  requirementsMet: boolean;
}

export type SquadOrder =
  /** `unasked`: nobody gave it: the squad goes for a beast that attacks one of ours near its post (`16` § Squads, A beast at one of ours). */
  | { kind: 'kill'; targetId: EntityId; unasked?: true }
  | { kind: 'station'; tile: TileIndex }
  | { kind: 'patrol'; tiles: TileIndex[] }
  | { kind: 'follow'; dwarfId: EntityId };

export interface Squad {
  name: string;
  leaderId: EntityId;
  members: EntityId[];
  mode: 'off' | 'train' | 'active';
  /** `16` § Squads, standing down: its mode when the alert was raised, kept until it has gone back to it; absent under a calm alert with nobody about, and for a squad made since. */
  modeBefore?: 'off' | 'train' | 'active';
  station: TileIndex | null;
  patrol: TileIndex[] | null;
  equipment: {
    weaponClass: string | 'any'; armor: 'metal' | 'leather' | 'any'; ranged: boolean;
    /** The draughts each member carries, by item id, in the order they are drunk (`25` § Draughts); absent is none. */
    draughts?: string[];
    /** Every member takes a weapon of the squad's class, a master of another too (`16` § Equipment, *His own weapon*); absent: no. */
    oneKind?: true;
  };
  /** `16` § Training: since when the squad is set to train and has no barracks; -1 once the log has told of it. Absent: it trains, or is not to. */
  idleSince?: Tick;
  orders: SquadOrder[];
  barracksZoneId: EntityId;
  /** The stance every member takes (`16` § Squads, `SetSquadStance`); absent: `pursue`, which is never stored. */
  stance?: 'hold' | 'pursue';
  /**
   * `16` § Squads, giving ground: the foe the squad on hold gave ground to, the last tick it had a line of fire to
   * a post, and each member's post and the tile it stands on instead. Absent: it keeps its posts.
   */
  cover?: { foe: EntityId; seen: Tick; tiles: [member: EntityId, post: TileIndex, tile: TileIndex][] };
  /** The party, or the lone foe, the squad last gave ground to: the log tells of each once, whichever squad it is; absent: none yet. */
  coverTold?: EntityId;
  /**
   * `16` § Squads, going together: the creature of the kill order the squad gathers for, the tick the first of it came
   * within sight, and whether it has gone in (`closed`), after which it waits no more. Absent: nobody is there yet.
   */
  muster?: { targetId: EntityId; since: Tick; closed?: true };
  /**
   * `16` § Squads, gathering first: the cavern's monster the squad gathers against before it sets out, since when, the tile it
   * gathers round (-1: it never did), and whether it has gone in (`closed`), with those who set out together and when
   * (`party`, `set`, for `GATHER_WALK_TICKS`), and whether they walk as one no longer (`in`). Kept while a kill order stands first. Absent: none.
   */
  gather?: { targetId: EntityId; since: Tick; tile: TileIndex; closed?: true; party?: EntityId[]; set?: Tick; in?: true };
  /**
   * `16` § Squads, standing by the wounded: the member who lies out in the open, the tick the squad began to stand by,
   * who of it carries him home, and whether it stands by no more (`over`: the watch is out, or a new order came).
   * Absent: nobody of the squad lies out.
   */
  standBy?: { memberId: EntityId; since: Tick; bearerId?: EntityId; over?: true };
  /**
   * `16` § Squads, brought in: the member who is brought in through the alert's locked doors, since when, the doors that stand open for
   * it (outermost first), who carries him (of any squad; none: he walks), `over` once it was given up, and `ticks` the time it has when the way is a long one. Absent: nobody is.
   */
  carryIn?: { memberId: EntityId; since: Tick; doors: EntityId[]; bearerId?: EntityId; over?: true; ticks?: Tick };
  /**
   * `16` § Squads, called back: the player called the squad out of a fight, by `off` or by a post on hold, since when, and the
   * members who have left it to be bandaged; `over`: another order came since, and nobody else leaves. Absent: it was not called, or the fight is over.
   */
  calledBack?: { by: 'off' | 'post' | 'over'; since: Tick; who: EntityId[] };
  /**
   * `16` § Squads, the end of a stair: the stair's tile on the squad's side, whether the foes are above it, since when nobody has come
   * off it, the last tick foes were on it, whether the squad waits no longer (`closed`), and the party the log told of. Absent: none.
   */
  stairEnd?: { tile: TileIndex; up: boolean; since: Tick; seen: Tick; closed?: true; few?: true; told?: EntityId };
  /**
   * `16` § Squads, a beast at one of ours: the beasts the squad went for by itself, since when, since when none of it can come at any of them (`out`),
   * and, once it has given up or was called off, the tick until which it does not go for them again. `pack`: there were more than one as it set
   * out, and only who is armored for a pack goes, however many are left. Absent: none.
   */
  beastAid?: { beasts: EntityId[]; since: Tick; out?: Tick; until?: Tick; pack?: true };
}

/** One of the hall that hurt a party: a dwarf, a beast by its species or a trap by its kind. */
export interface HallDeed { readonly id: EntityId; readonly kind: 'dwarf' | 'beast' | 'trap'; readonly what: string; readonly name: string; readonly sex?: 0 | 1 }

/**
 * 18 § What an old hall is worth: what a goblin raid comes for in place of the hearth. `road`: it lies on a people's road
 * (`tile` its camp). `call`: its captain stands at `tile` and calls out one dwarf, and nobody strikes till that is settled.
 */
export type PartyAim =
  | { kind: 'road'; tile: TileIndex; people: Civ }
  | {
    kind: 'call'; tile: TileIndex; dwarfId: EntityId; name: string; captain: string;
    /** The dwarf killed his brother; absent: many of his kin. */
    brother?: true;
    /** The tick his patience ends; absent: he has not begun to call. */
    until?: Tick;
    /** They have crossed arms. */
    met?: true;
    /** How it was settled; absent: it is not, and the truce holds. */
    end?: 'won' | 'lost' | 'spared' | 'refused' | 'broken';
  };

export interface Party {
  /** 18 § What an old hall is worth; absent: the raid comes for the hearth. */
  aim?: PartyAim;
  civ: string;
  purpose: 'thief' | 'bandits' | 'ambush' | 'raid' | 'siege' | 'restless' | 'caravan' | 'beast';
  members: EntityId[];
  leaderId: EntityId;
  state: string;
  goalTile: TileIndex;
  goalEntity: EntityId;
  arrivedTick: Tick;
  stateSince: Tick;
  loot: EntityId[];
  edge: 'n' | 'e' | 's' | 'w';
  size: number;
  outcome?: string;
  despawnedCount?: number;
  /** Number of loot escapes actually emitted; missing in older saves means zero. */
  escapedLootCount?: number;
  /** The captains the party arrived with (18 § Party AI, Retreat); absent: none, as in older saves. */
  captainIds?: EntityId[];
  /** 18 § Morale, 0 to 100; absent in older saves means the purpose's starting morale. */
  morale?: number;
  /** 18 § Party AI, Heard of the gateway (T-1562): somebody else goes ahead of its captains; absent: no. */
  wary?: true;
  /** 18 § Morale: the hall's traps that have shaken a wary party, once each; absent: none. */
  trapsMet?: EntityId[];
  /** 18 § Party AI, Who drove them off: who of the hall has hurt it, once each, in the order of their first blow; absent: nobody. */
  deeds?: HallDeed[];
  /** The loss of the last captain has been taken from morale (once); absent: not yet. */
  captainLost?: boolean;
  /** Animal loot has no Position while held; this records its individual carrier. */
  animalCarriers?: Record<EntityId, EntityId>;
  goalUnreachable?: boolean;
  walkUnreachable?: boolean;
  /** Consecutive idle time at an arrived goal; absent while still approaching. */
  goalIdleSince?: Tick;
  /** An ambush has been revealed and its single announcement has been emitted. */
  ambushSprung?: boolean;
  /** 18 § Engage: the tick from which an engaged party's stall is counted (its last blow); absent out of engage. */
  blowSince?: Tick;
  /** 18 § Engage: the tick from which a stalemate is counted (its first think in engage, moved on by each casualty on either side); absent before it first engages. */
  foughtSince?: Tick;
  /** 18 § Engage: the party stalled in engage; sight no longer brings it back to the fight. Absent: no. */
  stalled?: boolean;
  /** 18 § Siege breakers: the breaker roles the party came with (`siegeBreakers` rows), as its warning named them; absent: none. */
  breakers?: string[];
  /** 18 § Siege breakers: each breaker role's plan (the face it works and where it stands); absent: none made yet. */
  breach?: Record<string, BreachPlan>;
  /** 18 § Siege breakers: breaker work held the loiter that began at `since` for `ticks`; absent: none. */
  loiterHold?: { since: Tick; ticks: number };
  /**
   * 18 § Siege breakers, the picklock (T-823): a lock was picked during the loiter that began at
   * `since`, with `hold` ticks held; the party's next loiter goes on with that clock. Absent: none.
   */
  loiterResume?: { since: Tick; hold: number };
  /** 18 § Party AI, Loiter: the hall has opened a door since this loiter at a goal out of reach began, so the way in that it finds buys no new stay; absent: no. */
  lineOpened?: true;
  /**
   * 18 § Party AI, Loiter (T-861): the party's first loiter, its start and the ticks breaker work
   * held it; a later loiter at a goal the party can reach goes on with it. Absent: no loiter yet.
   */
  firstLoiter?: { since: Tick; hold: number };
  /**
   * 18 § Party AI, Loiter (T-879): the party's last loiter at a goal it could not reach, its start,
   * the ticks breaker work held it and its loiter tile; a later loiter on the same tile, the goal
   * still out of reach, goes on with it. Absent: no such loiter yet.
   */
  lineLoiter?: { since: Tick; hold: number; goal: TileIndex };
  /** 18 § Great beasts: the visit of a party of purpose `beast`; absent for every other. */
  beast?: BeastVisit;
  /** 18 § Siege breakers, Wrecking: a door, a wall or a lock of the hall gave while the party was here; absent: no. */
  breached?: true;
  /** 18 § Siege breakers, Wrecking (T-1563): what a raid or siege with no way in does to what stands outside. Absent: it has not looked in vain. */
  wreck?: WreckState;
  /** 18 § Party AI, Freezing (T-1632): the ticks the party has stood in a cold that wounds. Absent: none. */
  frost?: { ticks: number; /** It stood in it at its last think. */ now?: true; /** It has been told of. */ told?: true };
  /** 18 § Party AI, Shut in (T-1751): it has turned home and the hall's own works keep it. Absent: it never was. */
  shutIn?: ShutInState;
}

/** 18 § Party AI, Shut in: a door, hatch, raised bridge, floodgate or wall of the hall's between a party and the way home. */
export interface ShutInFace {
  id: EntityId;
  kind: 'door' | 'hatch' | 'bridge' | 'gate' | 'wall';
  tile: TileIndex;
  /** Where they stand at it, square to it first. */
  stands: TileIndex[];
}

/** 18 § Party AI, Shut in. */
export interface ShutInState {
  /** The tick it was first shut in, put on by the days it was fed: the days without food count from here. */
  since: Tick;
  /** The members shut in now, in the party's order; empty: none is. */
  who: EntityId[];
  /** The tick the way out was last looked for. */
  lookedTick: Tick;
  /** What they stand at; absent: nothing of the hall's shuts them in. */
  face?: ShutInFace;
  /** Where the chief of them stands. */
  at?: TileIndex;
  /** Who of them works at it, and since when; `done`: a picklock's ticks. Absent: nobody can open it. */
  work?: { id: EntityId; role: 'breaker' | 'picklock' | 'ram'; done: number; since: Tick };
  /** Works they have given up on; absent: none. */
  given?: EntityId[];
  /** The work whose breaking has been told; absent: none. */
  told?: EntityId;
  /** They are at bay, and it has been told. */
  cornered?: true;
  /** The days gone by; absent: none. */
  day?: number;
  /** Days they ate of the hall's food (each puts `since` on by a day); absent: none. */
  fed?: number;
  /** Their offer: made and `open`, or the hall's answer. Absent: not made. */
  offer?: 'open' | 'yes' | 'no';
  /** The tick of the hall's first yes, and, while its word holds, the same tick; absent: never, or not now. */
  word?: Tick;
  truce?: Tick;
  /** They have laid down what they took and their arms. */
  paid?: true;
  /** How many went off the map by the hall's word; absent: none. */
  home?: number;
  /** The tick of their last rush at the door; absent: none yet. */
  rush?: Tick;
}

/** 18 § Great beasts: one kind of thing a beast has taken, and how many. */
export interface BeastTook {
  /** `food`, `drink`, `hoard`, `crops` or `animal`. */
  what: string;
  /** The content id of the item's type, the crop's plant or the animal's species. */
  id: string;
  /** An item's material; absent for a crop and an animal. */
  material?: string;
  count: number;
  /** What the lot is worth, in marks: a thing its row counts by worth (`hoard`); absent: counted in units. */
  worth?: number;
}

/** 18 § Great beasts, A beast that flies: a thing of the hall's it means to set alight, and the tile it breathes from. */
export interface BeastBurn {
  what: 'building' | 'crops';
  /** The building, or the field's plot. */
  id: EntityId;
  typeId: string;
  number: number;
  tiles: TileIndex[];
  stand: TileIndex;
  /** The tick it came to its stand; absent: not there yet. */
  since?: Tick;
}

/** 18 § Great beasts: a great beast's visit, from its arrival. */
export interface BeastVisit {
  /** Its row of `greatBeasts`. */
  species: string;
  /** The tick it goes: the dusk of its last day, whatever has happened meanwhile. */
  stayUntil: Tick;
  /** The fortress struck it: the tick; absent while it is let be. */
  engaged?: Tick;
  /** Let be, it went for someone on its ground: the tile it stood on as it began, and the last tick it held to it; absent: it never has. */
  quarrel?: { ground: TileIndex; last: Tick };
  /** Let be, a blow of its own went home: the tick until which it minds nobody; absent: none has. */
  calmUntil?: Tick;
  /** All it has taken, one entry a thing. */
  took: BeastTook[];
  /** What it took since its last note, one entry a thing; absent: nothing. */
  day?: BeastTook[];
  /** How much of each thing of its row's `sated` it has taken today, by name; absent: nothing. */
  eaten?: Record<string, number>;
  /** Pastured animals it took today; absent: none. */
  livestock?: number;
  /** The animal it goes for, since when; absent: none. */
  prey?: { id: EntityId; since: Tick };
  /** A flier's leg of a long flight, and the goal it serves; absent: it flies straight there. */
  leg?: { goal: TileIndex; tile: TileIndex };
  /** Where a flier comes down to fight; absent: it is down. */
  landing?: TileIndex;
  /** The tick from which a foe has stood beside a flier on the ground; absent: none does. */
  closeSince?: Tick;
  /** One that dives has struck and lifted: where it hangs, and until when; absent: it is down, or on its way. */
  up?: { tile: TileIndex; until: Tick };
  /** The building it is about to break, and since when it strikes it; absent: none. */
  work?: { id: EntityId; stand: TileIndex; since?: Tick };
  /** Buildings it broke today; absent: none. */
  broke?: number;
  /** One that sows: the tile it stood on last, and the tiles walked since its last sapling. */
  trod?: { tile: TileIndex; steps: number };
  /** One that catches fire: when it last caught; absent: never. */
  alight?: Tick;
  /** One that chills: the tile 05 has its cold at; absent: none yet. */
  cold?: TileIndex;
  /** One that lies by the water: where, -1 for the gate; absent: not chosen yet. */
  lair?: TileIndex;
  /** One that comes for a dwarf: whom, and that the player has been told they are where it can come at them. */
  marked?: EntityId;
  markOut?: true;
  /** One that comes by night and digs itself in: the ground it is on its way to; absent: none. */
  bed?: TileIndex;
  /** One that comes by night: where it was when it was gone for the day; absent: it is on the map. */
  under?: TileIndex;
  /** What it is about to burn; absent: nothing. */
  burn?: BeastBurn;
  /** Things it set alight today; absent: none. */
  burnt?: number;
  /** The buildings it set alight, until the fires are out; absent: none. */
  fires?: WreckFire[];
  /** The fortress dwarves it has killed; absent: none. */
  killed?: number;
  /** The next tick it takes a bite, or looks round again; absent: at once. */
  nextAt?: Tick;
  /** The dwarves whose own thing or pet it took, ascending; absent: none. */
  owners?: EntityId[];
  /** The dwarves who have seen it, ascending (15's `saw_great_beast` is once a visit); absent: none. */
  seenBy?: EntityId[];
  /** Why it leaves, once it does: `left`, `sated`, `driven_off` or `dawn`. */
  leaving?: string;
}

/** 18 § Wrecking: a building, a pile of goods, a piece of a field, an animal, a piece of wooden fence. */
export type WreckKind = 'building' | 'goods' | 'crops' | 'animal' | 'fence';

/** 18 § Wrecking: a band and the thing it is at. */
export interface WreckBand {
  crew: EntityId[];
  kind: WreckKind;
  /** The building or the animal; the zone of goods and crops; 0 for a fence. */
  id: EntityId;
  tiles: TileIndex[];
  stands: TileIndex[];
  /** It puts a torch to the thing, and does not break it by hand. */
  torch: boolean;
  /** Raiders' ticks of work done. */
  done: number;
  /** The tick of its last work, else when it set out. */
  since: Tick;
}

/** 18 § Wrecking: a fire a band set, until it is out. */
export interface WreckFire {
  since: Tick;
  tiles: TileIndex[];
  /** The building on fire, 0 for goods alone. */
  id: EntityId;
  typeId: string;
  number: number;
  /** The goods on its tiles when it was lit, and their counts. */
  goods: [EntityId, number][];
}

/** 18 § Wrecking: why a breaker is of no use here (`role`, `reason`), and the door it is about. */
export interface UselessBreaker { role: string; reason: string; tile?: TileIndex; material?: string }

export interface WreckState {
  /** The tick from which the party has had no way in the making; absent while it has one. */
  idleSince?: Tick;
  /** The tick it gave up looking (`RaidShutOut`); absent: it still looks. */
  shutOut?: Tick;
  /** There was nothing outside to wreck. */
  nothing?: true;
  /** 18 § Party AI, Freezing: the party has turned home, and the bands still out follow when what they are at is wrecked. */
  last?: true;
  why: UselessBreaker[];
  /** How many more things of each kind it will wreck, and in all. */
  left: Record<WreckKind, number>;
  total: number;
  /** Bands sent so far: each new one takes the next kind. */
  sent: number;
  bands: WreckBand[];
  fires: WreckFire[];
  /** The first tile of each thing no band could come at. */
  skipped: TileIndex[];
  lost: { buildings: [string, number][]; crops: number; goods: number; animals: number; fences: number };
  /** 18 § Wrecking, Said through the door (T-1749): the turns a siege and the hall have had to speak; absent: none. */
  talk?: number;
  /** What was lost has been told (`YardLost`). */
  told?: true;
}

/**
 * 18 § Siege breakers: what a breaker role means to break. `targetId` 0 is no face found (tried
 * again after `BREACH_REPLAN_TICKS`); `dropped` is a ram whose crew lost a member, which no one works again.
 */
export interface BreachPlan {
  targetId: EntityId;
  /** The face's tile, or -1. */
  tile: TileIndex;
  /** The tiles beside the face its crew stands on, first the lead's (a hatch's own tile among them). */
  stands: TileIndex[];
  /**
   * `hatch`: a locked hatch, which only the picklock works (T-823). `tunnel`: a digger's route (T-824).
   * `rock`: thin natural rock a powder charge is packed against (T-826). `bridge`: a raised
   * drawbridge's span, a powder crew's face (T-870).
   */
  kind: 'door' | 'wall' | 'hatch' | 'tunnel' | 'rock' | 'bridge';
  plannedTick: Tick;
  /** The breaker worked the face on its last think. */
  working: boolean;
  dropped?: boolean;
  /** The ram: the face its line last named (`RamAtFace`), kept through a new plan; absent: none. */
  told?: EntityId;
  /** The picklock (T-823): ticks of picking done at this face's lock; absent: none. */
  done?: number;
  /** The picklock: a fortress dwarf has heard it at this lock (said once a lock); absent: no. */
  heard?: boolean;
  /** The picklock: a door it came by on its way, not the one between its party and the goal; absent: no. */
  wrong?: boolean;
  /**
   * A digger (T-824): its tunnel, planned once. `route[0]` is the tile of its party's ground it
   * starts from, the last the tile of the fortress it breaks into; each tile between is dug (or a
   * stair cut) from the one before. Absent: not a digger.
   */
  route?: TileIndex[];
  /** A digger: the index in `route` of the tile it works next (1 at the start); `route.length - 1` once dug through. */
  step?: number;
  /** A digger: its tunnel has been heard close (`TunnelClose`, said once); absent: no. */
  close?: boolean;
  /** A digger: its tunnel broke through (`TunnelBroke`, said once); absent: no. */
  broke?: boolean;
  /** The rockgnaw (T-825): the day (`tick / TICKS_PER_DAY`) of its last stroke, on whose first stroke the chain was tried; absent: none yet. */
  slipDay?: number;
  /** The rockgnaw: ticks its driver has spent defacing the engraved wall before it; absent: none. */
  defacing?: number;
  /** The rockgnaw: it slipped its chain (`RockgnawLoose`) and is no longer its party's; absent: no. */
  loose?: boolean;
  /** The powder crew (T-826): the kegs of its charge (one, or a great charge's two); absent: not a powder plan. */
  kegs?: number;
  /** The powder crew: the face's material (a door's, a wall's, the rock's), for its lines once the face is gone. */
  material?: number;
  /** The powder crew: the ticks of packing at which the charge goes off early, rolled when packing starts; 0: it holds; absent: not yet rolled. */
  misfireAt?: number;
  /** The powder crew: the tick its fuse was lit (the charge laid with 03); absent: not yet. */
  litAt?: Tick;
  /** The powder crew: the tile its party steps back to while the fuse burns. */
  safe?: TileIndex;
  /** The powder crew: how its charge ended (blown, gone off early, drowned); absent: not yet. */
  outcome?: 'blown' | 'misfired' | 'drowned';
  /** The powder crew: the member packing it (the blaster, or the porter once the blaster has fallen); absent: none yet. */
  packerId?: EntityId;
  /** The powder crew: the last tick a blow on its packer was rolled for (one roll a tick). */
  hitTick?: Tick;
  /** A ladder or the catapult: the members who carry or work it, fixed when its plan is first made; absent: not such a plan. */
  crew?: EntityId[];
  /**
   * A scaling ladder (18 § Siege breakers, ladders): `carried` to its wall, `up` against it (its
   * party climbs), `down` (pushed down; its crew raises it again), `broken`, or `dropped` (its crew
   * fell while carrying it). Absent: not a ladder.
   */
  ladder?: 'carried' | 'up' | 'down' | 'broken' | 'dropped';
  /** A ladder: the tile its climbers come down on, over the wall (beyond it, or on a walk along its top); -1 while it has no wall. */
  landing?: TileIndex;
  /** A ladder: the member on it now and the tick it set foot on it; absent: none. */
  climber?: EntityId;
  climbSince?: Tick;
  /** A ladder: ticks a fortress dwarf has stood at its head without a break; absent: none. */
  push?: number;
  /** A ladder: the times it has been pushed down. */
  pushes?: number;
  /** A ladder: its first climber over since it went up was announced (`LadderClimbed`); absent: no. */
  over?: boolean;
  /** The catapult: the tile it throws from; absent: none chosen. */
  fireAt?: TileIndex;
  /** The catapult: stones thrown at this face. */
  shots?: number;
  /** The catapult: `EngineSet` was said for this face; absent: no. */
  set?: boolean;
}

export interface Hostile {
  partyId: EntityId;
  role: string;
  behaviorState: string;
  stealthed: boolean;
  spotted: boolean;
  breakingDoorId: EntityId;
  breakingSince: Tick;
  /** 18 § Morale: the casualty weight of this member already taken from its party's morale; absent: none. */
  moraleLoss?: number;
  /** 18 § Morale, Nerve: this raider has lost its nerve and runs for its edge; absent: no. */
  nerveLost?: boolean;
  /**
   * 18 § Party AI, Left behind: its party went home while it lay senseless. The last tick it lay so, from which its
   * own time to leave the map runs. Absent: no.
   */
  leftBehind?: Tick;
  /** 18 § Party AI, Left behind: the hours it has lain senseless in a cold that wounds since its party left it; absent: none. */
  frostHours?: number;
  /** 18 § Stealth, the hum: an artifact has hummed of this one, and so of all its party; absent: no. */
  hummed?: true;
  /** Stable exit and progress clock for the current retreat; absent in older saves. */
  retreat?: { stateSince: Tick; goalTile: TileIndex; bestDistance: number; progressSince: Tick };
  /** 18 § Siege breakers, the rockgnaw (T-825): the tick it slipped its chain; it is nobody's now (`partyId` 0). Absent: chained, or not a rockgnaw. */
  loose?: Tick;
  /** 18 § Cavern monsters: a king's tomb's guardian's tomb, the tile it keeps to; absent for every other hostile. */
  home?: TileIndex;
  /**
   * 18 § Cavern monsters: a creature of the local map's spawn list (the roost's wyrm, the halls' stalker),
   * which wakes when a dwarf comes within `MONSTER_WAKE_RADIUS`. Absent: no (a cavern's own sleepers, and
   * an older save's, where a sleeping guardian counts as yes).
   */
  wakesNear?: boolean;
  /**
   * 18 § Cavern monsters, the hall's own piece (T-1782): the tick at which one that sleeps in the piece of its cavern the
   * hall came down to wakes by itself; 0 until the way there is open. Absent: it is none of those.
   */
  wakesAt?: Tick;
  /** A great beast in its own lair: it has nowhere to flee to, whatever it has lost (27 § The fight, *The lair*). Absent: no. */
  cornered?: true;
  /**
   * 18 § Cavern monsters: a cavern monster not yet heard: it woke before its cavern was breached, or its
   * line was dropped because it could not walk to the fortress. It is announced when it first can, at
   * the breach or on a tile change. Absent: no.
   */
  unheralded?: boolean;
  /**
   * 18 § Siege breakers, the ram (T-852): the face (a door's building) this member of a ram crew was
   * working or making for when the ram was dropped; it leaves it and does not strike it again. Absent:
   * none (every other hostile, and older saves).
   */
  leftFaceId?: EntityId;
  /** 18 § Cavern monsters, it has its fill (T-1782): when one of a cavern last had enough; it lets the hall be for a while. Absent: no such time. */
  hadEnough?: Tick;
  /** 18 § Cavern monsters, Keep out: the other cavern that one of a cavern which is kept out of was last told to be about in. Absent: none. */
  strayed?: number;
  /** 18 § Cavern monsters, it has its fill: the dwarves, not soldiers on duty, that one of a cavern has wounded since it last had enough. Absent: none. */
  bloodied?: EntityId[];
  /** 18 § Cavern monsters, the keeper of a barrow; absent for every other hostile. */
  keeper?: Keeper;
  /**
   * 18 § Great beasts: a great beast nobody has struck and that holds no quarry: it minds nobody, and nobody goes for
   * it unasked. Absent: no.
   */
  quiet?: true;
  /** 18 § Great beasts: a great beast nobody has struck, and one that flies whatever has struck it, goes only on tiles under the open sky. Absent: anywhere. */
  outdoors?: true;
  /** It opens a door that is not locked, whatever its species does (18 § What a grave wants back). Absent: as its species does. */
  opens?: true;
  /** 18 § Party composition, The dead who rise: the tile a restless dead stood up on; absent for every other hostile, and in older saves. */
  rose?: TileIndex;
  /**
   * 18 § The Deep, Behind a shut door: one of the Hollow-born with no way open to anybody: the tile it goes to, and the
   * shut door it stands at there (0: rock, a wall or a hatch is between). Absent: a way is open.
   */
  way?: { stand: TileIndex; door: EntityId };
  /** 27 § The fight: the post of one of a people who hold a place, and how far from it he goes after a foe; absent for every other hostile. */
  post?: { tile: TileIndex; reach: number };
}

/** 18 § Cavern monsters: a barrow's keeper, whose `home` is the barrow's middle. */
export interface Keeper {
  /** The barrow it keeps, by its place in 03's `barrows`. */
  barrow: number;
  /** Tiles from its home (Chebyshev, levels counted) that it minds and never leaves now: set by the clock. */
  reach: number;
  /** Its barrow is quiet: it sleeps at home, and lies down again there when woken with nothing to mind. Absent: no. */
  quiet?: boolean;
  /** Who it lets be: they came into its reach by day with a good of its barrow. Ascending; absent: nobody. */
  spares?: EntityId[];
}

export interface Tame {
  pastureId: EntityId;
  condition: number;
  trained: 'none' | 'war' | 'hunting';
  assignedTo: EntityId;
  pregnantUntil: Tick;
  lastProductTick: Record<string, Tick>;
  juvenileUntil: Tick;
  slaughter: boolean;
  petOf: EntityId;
  noBreed: boolean;
  /** 08 § Tame behavior (T-482): lying curled in the pets' heap beside the hearth; absent otherwise and in older saves. */
  curled?: boolean;
  /**
   * 08 § Cages, *Sold*: `true` while it is to be sold to the merchants, `false` from the player's taking it back until it
   * is out of its cage; absent otherwise and in older saves.
   */
  forSale?: boolean;
  /**
   * The tick of the alert that this animal bleeds with no bandage or cloth to be had (`17` § Player-facing
   * behavior, T-723); a wound that bleeds until bandaged, made after it, raises it again. Absent: none raised.
   */
  noDressingAlerted?: Tick;
}

export interface Wild {
  state: string;
  homeChunk: number;
  stateUntil: Tick;
  hungry: boolean;
  lastThinkTick: Tick;
  arrivedTick: Tick;
  /** While a defending `attack` lasts: the tile where it began (08 § Wild behavior). */
  defendFrom?: TileIndex;
  /** First observed loss of the held attack target's perception. */
  unseenSince?: Tick;
  /** Waiting for CorpseCreated after this creature's kill. */
  pendingMeal?: EntityId;
  /** The corpse this predator is walking to or eating; stateUntil is its meal deadline. */
  mealId?: EntityId;
  /** A heavy sleeper, decided once at its arrival (08 § Wild behavior, `sleep`, T-540); absent: not. */
  heavySleeper?: true;
  /** 08 § Wild behavior, *Loses its nerve* (T-1623): the tick it did, in a region of peril 0; it goes for no dwarf since, unless one strikes it. Absent: it has not. */
  nerveLost?: Tick;
  /** 08 § Fliers: a roost flier's roost (the drop tile it hangs over); absent: none. */
  roost?: TileIndex;
  /** 08 § Fliers: a predator flier's dive at its target lasts until this tick; absent: not diving. */
  swoopUntil?: Tick;
  /** 08 § Fliers: no swoop before this tick; absent: none waits. */
  restUntil?: Tick;
  /** 08 § Fliers: swoops made since it was last fed; absent: none. */
  swoops?: number;
  /** 08 § Fliers: its first swoop at a fortress creature has been announced; absent: not yet. */
  swooped?: true;
  /** 08 § Habits, `forage`: what it has set out for: the target's class, the item (or door), the tile it goes to, the end of its work there, and whether it carries the thing. */
  forage?: { target: string; id: EntityId; to: TileIndex; doneAt?: Tick; carrying?: true };
  /** 08 § Habits, `forage`: it looks for nothing before this tick; absent: it may look. */
  forageAt?: Tick;
  /** 08 § Habits, `nest`: its nest tree; absent: none yet. */
  nest?: TileIndex;
  /** 08 § Habits, `works_terrain`: the tree it fells, the dam tile it lays, where it stands for the one or the other, the tree's wood once it is felled, and the end of its work there. */
  work?: { tree: TileIndex; dam: TileIndex; to: TileIndex; wood?: number; doneAt?: Tick };
  /** 08 § Habits, `passage`: the edge tiles it crosses the map between; absent: it is on no passage. */
  cross?: { from: TileIndex; to: TileIndex; days: number };
  /** 08 § Habits, `keeps`: units eaten; absent: none. */
  eaten?: number;
  /** 08 § Habits, *What is said of a beast*: the last tick the log spoke of it, that season, the alerts it has had in it, the tick of the last that named a dwarf in danger, and whether one of them stopped the clock (1) and one after it had drawn blood (2; 1 again when it kills a dwarf); absent: none yet. */
  warned?: { at: Tick; season: number; alerts: number; danger?: Tick; stops?: 1 | 2 };
  /** 08 § Habits, *A dwarf in danger*: the tick it, or one of its pack, first wounded a dwarf; absent: it has not. */
  blood?: Tick;
}

export interface Projectile {
  itemId: EntityId;
  from: TileIndex;
  to: TileIndex;
  progress: Fixed;
  shooterId: EntityId;
  targetId: EntityId;
  hitRoll: number;
  damage: number;
  damageType: DamageType;
  line: TileIndex[];
  skipXp?: boolean | undefined;
  /** A bolt's spell (`25` § Casting); absent: a missile. */
  spell?: Idx<'SpellDef'>;
  /** The casting channel's power in thousandths, for what the bolt's hit leaves. */
  spellPower?: number;
  /** The launcher it left, when that is an artifact with a killer's trait (`25` § Enchantments in combat); absent: any other. */
  launcherId?: EntityId;
  /** A breath that lights the ground where it ends (16 § Ranged resolution); absent: it does not. */
  ignites?: true;
  /** Through-shot: how many more creatures it may hit after its next; absent: it stops in the first. */
  pierce?: number;
  /** Those it has gone through, whom it does not hit again; absent: none. */
  struck?: EntityId[];
}

export interface Crop {
  plotZoneId: EntityId;
  plant: Idx<'PlantDef'>;
  stage: 0 | 1 | 2 | 3;
  growth: number;
  tile: TileIndex;
  /** Planted with fertilizer (`07` § Fertilizer): its harvest yields `FERTILIZER_YIELD_BONUS` more; absent: not. */
  fertilized?: true;
  /** `07` § Fertilizer: planted with a strong fertilizer (nitre), which counts twice; absent: no. */
  fertilizedTwice?: true;
}

export interface Merchant {
  partyId: EntityId;
  goods: EntityId[];
}

/** A runecaster's own rune (`25` § Rune of one's own): milli-rune; max and regen are derived. */
export interface Rune {
  current: number;
  /** Rune vials drunk today (`25` § Vials); absent is none. Cleared on `DayPassed`. */
  vialsToday?: number;
  /** The tick from which the caster may cast Dread again; absent is now. */
  nextDreadTick?: Tick;
  /** `RuneSpent` has been announced since regen last lifted the rune over its spell's cost. */
  outAnnounced?: boolean;
}

/** One timed effect on a creature (`25` § Effects): the largest unexpired value of a kind counts. */
export interface ActiveEffect {
  kind: string;
  value: number;
  until: Tick;
  sourceId: EntityId;
}

/** The timed effects on a creature (`25` § Effects). Expired entries are dropped hourly by 25. */
export interface Spellbound {
  effects: ActiveEffect[];
  /** The tick of the last draught, kept while its rest lasts (`25` § Draughts); absent is none. */
  lastDraughtTick?: Tick;
  /** The tick of the last calming draught, kept while its longer rest lasts; absent is none. */
  lastCalmTick?: Tick;
}

/** A summon (`25` § Summons): it fades on the first `HourPassed` at or after `fadesAt`. */
export interface Summoned {
  /** The caster it answered; 0 for a wisp loose from a mishap or a shade that came through turned. */
  summonerId: EntityId;
  fadesAt: Tick;
  /** A turned shade's caster, who never spots it (`18` § Stealth); absent for every other summon. */
  turnedFrom?: EntityId;
}

/** A body a bone-caller raised (`25` § Summons, The risen): whose it was, kept for what it leaves when it falls. */
export interface Risen {
  fromSpecies: Idx<'SpeciesDef'>;
  /** The tick the body died, before it was raised. */
  diedTick: Tick;
  /** The dwarf it was, whose bones 14 buries; absent for a stranger. */
  dwarfId?: EntityId;
  /** The dwarf's name. */
  name?: string;
}

/** `10` § The lingering: a place a lingerer may stand, of its own life: its trade's workshop, its bed, where it died. */
export interface LingerPlace {
  kind: 'work' | 'bed' | 'death';
  tile: TileIndex;
  /** The workshop of a `work` place; absent on the others. */
  buildingId?: EntityId;
}

/** `10` § The lingering, After its habit: what a lingerer stands by, the tile beside it, and whom or which workshop. */
export interface LingerSeek {
  kind: 'bed' | 'dwarf' | 'work' | 'weapons' | 'barracks' | 'body' | 'tomb' | 'names';
  tile: TileIndex;
  who?: EntityId;
  buildingId?: EntityId;
}

/** 10 § The lingering: what a dead dwarf's body was lost to. */
export type BodyLost = 'blast' | 'fire' | 'eaten' | 'taken' | 'magma';
/** `10` § The lingering: a dead dwarf that has not left. It has a `Position` only from sunset to sunrise. */
export interface Lingering {
  dwarfId: EntityId;
  /** Its corpse; 0 when it never had one. */
  corpseId: EntityId;
  /** What took the corpse, where that is known. Absent: nothing has, or nobody knows. */
  bodyLost?: BodyLost;
  traits: Idx<'TraitDef'>[];
  profession: string;
  /** The title it held when it died. Absent: none. */
  title?: 'thane' | 'warden' | 'broker' | 'chief_medic';
  diedTick: Tick;
  /** Its death as `CreatureDied` gave it. */
  cause: string;
  killerName?: string;
  killerSpecies?: Idx<'SpeciesDef'>;
  places: LingerPlace[];
  /** The place it haunts, an index of `places`. */
  haunt: number;
  /** A row of the wishes table. */
  wish: string;
  /** Whom `my_friend` and `my_grudge` wait for, and the name it had when the lingerer began. */
  wishDwarf?: EntityId;
  wishName?: string;
  /** The craft of `my_work`. */
  wishSkill?: Idx<'SkillDef'>;
  since: Tick;
  /** A dwarf has seen it (`LingererSeen` with `first` was sent). Absent: not yet. */
  seen?: true;
  /** The dwarves who have seen it tonight. Absent: none. */
  tonight?: EntityId[];
  /** Laid to rest by its grave or its wish: it goes at the next sunrise. Absent: no. Any other word, of an older save, is as a grave's. */
  atRest?: 'grave' | 'wish';
  /** What granted the wish, for its last line: a species or an item type by id, or a dwarf's name. */
  granted?: string;
  /** Its habit has had its night's company (`keeps_company`). Absent: not tonight. */
  company?: true;
  /** When its habit was last told in the log. Absent: never. */
  toldTick?: Tick;
  /** What it stands by since the last sunset instead of its haunt, its habit's nights being over. Absent: its haunt. */
  seek?: LingerSeek;
  /** Its habit since the last line of the week: the nights it was done, the last of them, and the dwarf or door it touched. Absent: not done. */
  lately?: { habit: string; nights: number; tick: Tick; byId?: EntityId; doorId?: EntityId };
  /** When the line of the week was last about it. Absent: never. */
  weekTick?: Tick;
  /** The last dwarf of the hall the log said it sat with. Absent: none. */
  satWithLast?: EntityId;
}

/**
 * A dwarf or an animal of the hall that is off the map with one of its raids (27 § Being away). It has no
 * `Position`, and all by which a system finds one to work on is put away in `kept`, so that no loop over the
 * hall's people meets it; what it is to others (its name, its ties, its skills, its title) stays with it.
 */
export interface Away {
  sortieId: number;
  /** By component name: the save's form of the components put away, as JSON text, which a load leaves as it is. */
  kept: Record<string, string>;
}

/**
 * `Kind` is a component in the ownership table; the store keeps it in its own slot table
 * (`EntityStore.create(kind)` / `EntityStore.kind(id)`), so its component value is just the tag.
 */
export interface Kind {
  kind: string;
}

/** Fortress-level state, `components.md` § Fortress state. */
export interface FortressState {
  name: string;
  embarkTick: Tick;
  regionId: number;
  wealthCached: number;
  populationCached: number;
  hallSpiritCached: number;
  alert: Alert;
  deepPressure: number;
  deepLevel: number;
  reputation: Record<string, number>;
  populationCap: number;
  /** `name`: whom the row's text names (`m_captain_rested`); absent: no one. */
  milestones: { id: string; tick: Tick; name?: string }[];
  hintsShown: string[];
  deepsilverConfirmed: boolean;
  /** The first `ignite` designation was confirmed (`03` § Setting a fire); absent is false. */
  igniteConfirmed?: boolean;
  /** The first order that would open a barrow was confirmed (`03` § Barrows); absent is false. */
  barrowConfirmed?: boolean;
  /** Started in the embark's testing mode (`02` § Testing mode); absent is a normal fortress. */
  testing?: boolean;
}

// ---------- structure-of-arrays stores for the hot components ----------

/** `components.md`: "SoA: Int16Array x, y; Int8Array z". */
class PositionStore extends SoaComponentStore<Position> {
  private declare xs: Int16Array;
  private declare ys: Int16Array;
  private declare zs: Int8Array;

  protected override allocate(capacity: number): void {
    this.xs = growInt16(this.xs, capacity);
    this.ys = growInt16(this.ys, capacity);
    this.zs = growInt8(this.zs, capacity);
  }

  protected override readField(index: number): Position {
    return { x: this.xs[index] as number, y: this.ys[index] as number, z: this.zs[index] as number };
  }

  protected override writeField(index: number, value: Position): void {
    this.xs[index] = value.x;
    this.ys[index] = value.y;
    this.zs[index] = value.z;
  }

  protected override clearField(index: number): void {
    this.xs[index] = 0;
    this.ys[index] = 0;
    this.zs[index] = 0;
  }

  /** Field access without materialising a `Position`. */
  xAt(index: number): number {
    return this.xs[index] as number;
  }

  yAt(index: number): number {
    return this.ys[index] as number;
  }

  zAt(index: number): number {
    return this.zs[index] as number;
  }
}

/** The movement classes in code order; the SoA store keeps the code, not the string. */
export const MOVEMENT_CLASSES: readonly MovementClass[] = [
  'walker',
  'small',
  'large',
  'aquatic',
  'amphibious',
  'flier',
];

/**
 * The classes the connectivity labels are kept for (`22` § Connectivity labels): every class but
 * `flier`, whose few movers search on their own (§ Flight).
 */
export const LABELLED_MOVEMENT_CLASSES: readonly MovementClass[] = MOVEMENT_CLASSES.filter((c) => c !== 'flier');

export function movementClassCode(mc: MovementClass): number {
  const i = MOVEMENT_CLASSES.indexOf(mc);
  if (i < 0) throw new RangeError(`unknown movement class: ${mc}`);
  return i;
}

class MotionStore extends SoaComponentStore<Motion> {
  private declare pathIds: Int32Array;
  private declare stepIndexes: Int32Array;
  private declare progresses: Int32Array;
  private declare speeds: Int32Array;
  private declare classes: Uint8Array;
  private declare repaths: Uint16Array;
  private declare waits: Int32Array;

  protected override allocate(capacity: number): void {
    this.pathIds = growInt32(this.pathIds, capacity);
    this.stepIndexes = growInt32(this.stepIndexes, capacity);
    this.progresses = growInt32(this.progresses, capacity);
    this.speeds = growInt32(this.speeds, capacity);
    this.classes = growUint8(this.classes, capacity);
    this.repaths = growUint16(this.repaths, capacity);
    this.waits = growInt32(this.waits, capacity);
  }

  protected override readField(index: number): Motion {
    return {
      pathId: this.pathIds[index] as number,
      stepIndex: this.stepIndexes[index] as number,
      progress: this.progresses[index] as number,
      speed: this.speeds[index] as number,
      movementClass: MOVEMENT_CLASSES[this.classes[index] as number] as MovementClass,
      repathCount: this.repaths[index] as number,
      waitUntil: this.waits[index] as number,
    };
  }

  protected override writeField(index: number, value: Motion): void {
    this.pathIds[index] = value.pathId;
    this.stepIndexes[index] = value.stepIndex;
    this.progresses[index] = value.progress;
    this.speeds[index] = value.speed;
    this.classes[index] = movementClassCode(value.movementClass);
    this.repaths[index] = value.repathCount;
    this.waits[index] = value.waitUntil;
  }

  protected override clearField(index: number): void {
    this.pathIds[index] = 0;
    this.stepIndexes[index] = 0;
    this.progresses[index] = 0;
    this.speeds[index] = 0;
    this.classes[index] = 0;
    this.repaths[index] = 0;
    this.waits[index] = 0;
  }
}

// ---------- the registry ----------

interface Spec {
  name: string;
  owner: string;
  ownerNote?: string;
  alsoWrittenBy?: string[];
  storage?: 'soa' | 'map';
  make?: () => ComponentStore<unknown>;
}

const SPECS: Spec[] = [
  { name: 'Kind', owner: 'core', alsoWrittenBy: ['spawn API', 'movement helper'] },
  {
    name: 'Position',
    owner: 'core',
    alsoWrittenBy: ['spawn API', 'movement helper'],
    storage: 'soa',
    make: () => new PositionStore() as ComponentStore<unknown>,
  },
  {
    name: 'Motion',
    owner: '22',
    alsoWrittenBy: ['brains set `speed` through `pathing.setSpeed`'],
    storage: 'soa',
    make: () => new MotionStore() as ComponentStore<unknown>,
  },
  { name: 'Creature', owner: 'spawner', alsoWrittenBy: ['10 (name', 'age)', '21'] },
  { name: 'Body', owner: '17' },
  { name: 'Patient', owner: '17' },
  { name: 'Attributes', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Skills', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Needs', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Personality', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Schedule', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Relationships', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Title', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Brain', owner: '10', alsoWrittenBy: ['02 and 21 at creation through the spawn API'] },
  { name: 'Labors', owner: '11' },
  { name: 'Worker', owner: '11' },
  { name: 'Mood', owner: '15' },
  { name: 'Equipment', owner: '16', alsoWrittenBy: ["09 sets the hunter's quiver through 16's API", '13 empties every slot of a creature that names an item leaving it'] },
  { name: 'Soldier', owner: '16', alsoWrittenBy: ["09 sets the hunter's quiver through 16's API"] },
  { name: 'Squad', owner: '16', alsoWrittenBy: ["09 sets the hunter's quiver through 16's API"] },
  { name: 'Projectile', owner: '16', alsoWrittenBy: ["09 sets the hunter's quiver through 16's API"] },
  { name: 'Item', owner: '13', alsoWrittenBy: ['flags through the item API'], make: () => new DenseComponentStore<unknown>() },
  { name: 'Container', owner: '13', alsoWrittenBy: ['flags through the item API'], make: () => new DenseComponentStore<unknown>() },
  { name: 'Corpse', owner: '13', alsoWrittenBy: ['flags through the item API'] },
  { name: 'Stockpile', owner: '13', alsoWrittenBy: ['flags through the item API'] },
  {
    name: 'Building',
    owner: '14',
    alsoWrittenBy: ["`toggled` and `mode` through 14's commands and `MechanismTriggered`"],
  },
  {
    name: 'Zone',
    owner: '14',
    alsoWrittenBy: ["`toggled` and `mode` through 14's commands and `MechanismTriggered`"],
  },
  {
    name: 'Room',
    owner: '14',
    alsoWrittenBy: ["`toggled` and `mode` through 14's commands and `MechanismTriggered`"],
  },
  { name: 'Workshop', owner: '12' },
  { name: 'Party', owner: '18', ownerNote: 'caravan parties: 20' },
  { name: 'Hostile', owner: '18', ownerNote: 'caravan parties: 20' },
  { name: 'Tame', owner: '08', alsoWrittenBy: ["25 at a call (a summon's `Tame`)"] },
  { name: 'Wild', owner: '08' },
  { name: 'Crop', owner: '07' },
  { name: 'Merchant', owner: '20' },
  { name: 'Rune', owner: '25' },
  { name: 'Spellbound', owner: '25' },
  { name: 'Summoned', owner: '25' },
  { name: 'Risen', owner: '25' },
  { name: 'Lingering', owner: '10' },
  { name: 'Away', owner: '27' },
];

function define<T>(spec: Spec, id: number): ComponentType<T> {
  const make = spec.make ?? ((): ComponentStore<unknown> => new MapComponentStore<unknown>());
  return {
    name: spec.name,
    id,
    owner: spec.owner,
    ownerNote: spec.ownerNote ?? '',
    alsoWrittenBy: Object.freeze(spec.alsoWrittenBy ?? []),
    storage: spec.storage ?? 'map',
    makeStore: make as () => ComponentStore<T>,
  };
}

/** Every component type, in declaration order; the array index is the component id. */
export const COMPONENT_TYPES: readonly ComponentType<unknown>[] = Object.freeze(
  SPECS.map((spec, id) => define<unknown>(spec, id)),
);

function typed<T>(name: string): ComponentType<T> {
  const found = COMPONENT_TYPES.find((t) => t.name === name);
  if (found === undefined) throw new RangeError(`no component type named ${name}`);
  return found as ComponentType<T>;
}

export const C = {
  Kind: typed<Kind>('Kind'),
  Position: typed<Position>('Position'),
  Motion: typed<Motion>('Motion'),
  Creature: typed<Creature>('Creature'),
  Body: typed<Body>('Body'),
  Patient: typed<Patient>('Patient'),
  Attributes: typed<Attributes>('Attributes'),
  Skills: typed<Skills>('Skills'),
  Needs: typed<Needs>('Needs'),
  Personality: typed<Personality>('Personality'),
  Schedule: typed<Schedule>('Schedule'),
  Relationships: typed<Relationships>('Relationships'),
  Title: typed<Title>('Title'),
  Brain: typed<Brain>('Brain'),
  Labors: typed<Labors>('Labors'),
  Worker: typed<Worker>('Worker'),
  Mood: typed<Mood>('Mood'),
  Equipment: typed<Equipment>('Equipment'),
  Soldier: typed<Soldier>('Soldier'),
  Squad: typed<Squad>('Squad'),
  Projectile: typed<Projectile>('Projectile'),
  Item: typed<Item>('Item'),
  Container: typed<Container>('Container'),
  Corpse: typed<Corpse>('Corpse'),
  Stockpile: typed<Stockpile>('Stockpile'),
  Building: typed<Building>('Building'),
  Zone: typed<Zone>('Zone'),
  Room: typed<Room>('Room'),
  Workshop: typed<Workshop>('Workshop'),
  Party: typed<Party>('Party'),
  Hostile: typed<Hostile>('Hostile'),
  Tame: typed<Tame>('Tame'),
  Wild: typed<Wild>('Wild'),
  Crop: typed<Crop>('Crop'),
  Merchant: typed<Merchant>('Merchant'),
  Rune: typed<Rune>('Rune'),
  Spellbound: typed<Spellbound>('Spellbound'),
  Summoned: typed<Summoned>('Summoned'),
  Risen: typed<Risen>('Risen'),
  Lingering: typed<Lingering>('Lingering'),
  Away: typed<Away>('Away'),
} as const;

/** An entity store that knows every component type. `entities.ts` stays free of this module. */
export function createEntityStore(): EntityStore {
  return new EntityStore(COMPONENT_TYPES);
}
