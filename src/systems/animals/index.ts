/**
 * 08 Animals & domestication: the system. `02-systems/08-animals-and-domestication.md`
 * § Perception and brains, § Wild behavior, § Wild spawning, § State, § Interfaces;
 * `04-implementation/algorithms/creature-brains.md` § Animal brain; `tick-order.md`
 * ("08 animals — every tick; think intervals inside").
 *
 * Tame behaviour, pastures, condition, breeding, products and slaughter arrive with T-M4-04; the
 * saved shape already carries their fields so the format does not move.
 */

import { isBodiless } from '@core/species-flags';
import { C, ItemFlag, type Tame, type Wild } from '@core/components';
import { OK, reject, type Command, type CommandResult } from '@core/commands';
import type { CommandType } from '@core/command-types';
import { CAVERN_1_Z_MAX, CAVERN_1_Z_MIN, CAVERN_2_Z_MAX, CAVERN_2_Z_MIN, CAVERN_3_Z_MAX, CAVERN_3_Z_MIN, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { EntityStore } from '@core/entities';
import type { EventType } from '@core/event-types';
import type { GameEvent } from '@core/events';
import { TileFlag, TileKind, type Map3D } from '@core/map3d';
import type { RngStream } from '@core/rng';
import { BaseSystem, type InitContext, type TickContext, type WorldLike } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items/reader';
import type { BuildingsReader } from '@systems/buildings';
import type { JobSink, JobsReader } from '@systems/jobs';
import type { DwarvesReader } from '@systems/dwarves';
import type { PlantsReader } from '@systems/plants';
import { arrivalTame, type LocalMapSpec } from '@systems/embark';
import { landHas } from '@systems/worldgen';
import { roostCeilingOver, type TerrainReader } from '@systems/terrain';
import {
  ADOPT_PERMILLE,
  HERD_TOLD_RADIUS,
  PASSAGE_STREAM,
  ANIMALS_CADENCE,
  ANIMALS_PHASE,
  ANIMAL_NAME_MAX,
  BREEDING_CAP_DEFAULT,
  BREED_PERMILLE,
  EGG_ITEM,
  HATCH_DAYS,
  KENNEL_WORKSHOP,
  NEST_BOX_TAG,
  NOISE_FIGHT_PERMILLE,
  NOISE_MISS_PERMILLE,
  PREDATOR_HUNGER_DAYS,
  PASTURE_ZONE,
  SHRUB_GRAZE_WEIGHT,
  PET_PILE_MAX,
  PET_PILE_SIZE_MAX,
  TAME_THINK_TICKS,
  WILD_THINK_TICKS,
  WILD_LOAD_SHEDDING_THINK_TICKS,
  TERRITORY_AVOID_RADIUS,
  DUNG_DAYS,
  DUNG_ITEM,
  GUANO_ITEM,
  ROOST_DAYS,
  ROOST_NOTICE_RADIUS,
  HERDS_STREAM,
  SPIT_PERMILLE,
  SALE_STATES,
  SHUT_IN_WARN_DAYS,
  SPITTING_SPECIES,
  FAUNA_STREAM,
  NEST_TRINKET,
  NEST_TRINKET_MATERIAL,
  RATTER_GIFT_ONE_IN,
  RATTER_RADIUS,
} from './constants';
import { wentAstray } from '@systems/combat/factions';
import { removeLeavingEquipment } from '@systems/items/leaving';
import type { TradeReader } from '@systems/trade';
import { unmarkSale } from '@systems/trade/depot-goods';
import type { DueParty } from '@systems/threats/reader';
import { AnimalFacts } from './facts';
import { dropIfDown, flierLanded, flierStruck, isFlier, roostColony, tickFlier } from './fliers';
import { cavernLedges } from '@systems/terrain/cavern-way';
import { drewBlood, markBlood, markKill, ofACavern, timorous } from './nerve';
import { chunkCentre, fightNoise, hearsNoise, isDwarf, isHeavySleeperId, movementClassOf, packOf, senseless, strikeBack, tickAnimal, tileOf, wakeStruck, woundedToFlee, type BrainHost } from './brain';
import { CONDITION_MAX, STARVE_TICKS, breedRadiusOk, conditionRise, isAdult, isDoorTile, pastureSide, stepOffDoor, thinkTame, type TameHost } from './tame';
import { AnimalsProducer, cageAnimalKey, productKey, slaughterKey, trainKey, type AnimalsProducerHost } from './producer';
import { Hives } from './hives';
import type { AnimalsReader } from './reader';
import { Bestiary } from './bestiary';
import { Foraging } from './forage';
import { Herds } from './herd';
import { Infest, type InfestHost } from './infest';
import { Passages } from './passage';
import { PaleHart } from './hart';
import { Signals } from './signal';
import { initialCavernSpawn, dailySpawn, dailyHerds, dailyFauna, leavers, regionSurfaceSpecies, surfaceCap, cavernCap, type FaunaRule, type SpawnHost } from './spawn';
import { Works } from './works';
import type { AnimalsStateV1, EggRecord, SpeciesCount } from './state';
import { pastureFull, pastureGrass, pastureGround, restMark, type PastureRest, type PastureRoom } from './pastures';

export * from './constants';
export * from './brain';
export * from './tame';
export { AnimalsProducer, cageAnimalKey, honeyKey, trainKey, type AnimalsProducerHost } from './producer';
export { Hives, type HivesHost } from './hives';
export { pastureFull, pastureGrass, pastureGround, restMark, type PastureGrass, type PastureRest, type PastureRoom } from './pastures';
export { AnimalFacts, type SpeciesRow, type Diet, type Temperament } from './facts';
export { Foraging, type ForageDeps } from './forage';
export { habitOf, type Habit, type HabitHook, type HabitParams } from './habits';
export { Infest, infestCap } from './infest';
export { edgeChunk, Signals } from './signal';
export { Herds, type HerdAct } from './herd';
export { Passages, type PassageDue } from './passage';
export { Works } from './works';
export { type BestiaryPlace, type BestiaryRow } from './bestiary';
export { cavernCap, dailyFauna, dailyHerds, dailySpawn, dangerousQuiet, edgeSpawnTiles, farFromDwarves, groupSize, groupTiles, herdPermille, leavers, regionSurfaceSpecies, spawnPermille, surfaceCap, type SpawnHost } from './spawn';
export type { AnimalsReader } from './reader';

/** The id 08 registers its reader under. */
export const ANIMALS_ID = '08';

/** The z bands of the three caverns, by tier. */
const CAVERN_BAND: readonly (readonly [number, number])[] = Object.freeze([
  [CAVERN_1_Z_MIN, CAVERN_1_Z_MAX],
  [CAVERN_2_Z_MIN, CAVERN_2_Z_MAX],
  [CAVERN_3_Z_MIN, CAVERN_3_Z_MAX],
]);

interface BiomeRow {
  readonly id: string;
  readonly wildlifeDensity: number;
}

export interface AnimalsOptions {
  readonly spec: Pick<LocalMapSpec, 'biome' | 'traits'> & Partial<Pick<LocalMapSpec, 'peril' | 'river' | 'lake' | 'fauna'>>;
  /** `08` § Bat roosts: the drop tiles 03 placed at generation (`LocalMapResult.roosts`). */
  readonly roosts?: readonly TileIndex[];
}

export class AnimalsSystem extends BaseSystem<AnimalsStateV1> {
  private loadShedding = false;

  /** Pace only; the app owns the clock and the switch is absent from saved simulation state. */
  setLoadShedding(enabled: boolean): void { this.loadShedding = enabled; }
  readonly id = ANIMALS_ID;
  readonly order = 8;
  override readonly cadence = ANIMALS_CADENCE;
  override readonly phase = ANIMALS_PHASE;
  override readonly subscribes: readonly EventType[] = ['HourPassed', 'DayPassed', 'SeasonChanged', 'CreatureDied', 'CorpseCreated', 'AttackResolved', 'BuildingCompleted', 'BuildingRemoved', 'ZoneChanged', 'ThreatNearby', 'CreatureCaged', 'CaravanArrived', 'ImmigrantsArrived', 'TilesChanged', 'Blasted', 'AnimalTamed', 'ButcheryDone', 'ThreatWarning', 'ItemDestroyed'];
  override readonly ownsCommands: readonly CommandType[] = [
    'SetBreedingCap',
    'AssignPasture',
    'MarkSlaughter',
    'UnmarkSlaughter',
    'SellAnimal',
    'AssignAnimal',
    'NameAnimal',
    'TrainAnimal',
    'TameCaged',
    'ReleaseCaged',
  ];

  private readonly options: AnimalsOptions;
  private world: WorldLike | null = null;
  private factsRef: AnimalFacts | null = null;
  private rngRef: RngStream | null = null;
  private readersRef: InitContext['readers'] | null = null;
  private readerRef: AnimalsReader | null = null;
  private brainRef: BrainHost | null = null;
  private spawnRef: SpawnHost | null = null;
  /** `08` § Fauna: the brains' host for the later animals, whose draws are on `FAUNA_STREAM`. */
  private faunaBrainRef: BrainHost | null = null;
  private foragingRef: Foraging | null = null;
  /** `08` § Habits, signal, and § Vermin. */
  private readonly signals = new Signals();
  private readonly hart = new PaleHart();
  readonly infest = new Infest();
  /** `08` § Habits: the herds at a response, the dams, and the herds due to cross. */
  readonly herds = new Herds({
    calm: (ids) => { for (const id of ids) this.provoked.delete(id); },
    told: (species, at, tick) => this.firstToday(species, tick) || this.dwarfTiles().some((t) => this.map.zOf(t) === this.map.zOf(at) &&
      Math.max(Math.abs(this.map.xOf(t) - this.map.xOf(at)), Math.abs(this.map.yOf(t) - this.map.yOf(at))) <= HERD_TOLD_RADIUS),
    hunted: (species) => this.readersRef?.has('11') === true && this.readersRef.of<JobsReader>('11').list().some((job) => job.key.startsWith('hunt:') && job.workerId !== 0 &&
      this.world?.entities.get(job.target.ref as EntityId, C.Creature)?.species === species),
  });
  readonly works = new Works();
  readonly passages = new Passages();
  /** `08` § Bestiary: what the hall has learned of the beasts of the land. */
  private bestiaryRef: Bestiary | null = null;
  /** `08` § Habits, `brings`: a tame animal's errand, thought out as a wild one's is. */
  private readonly errands = new Map<EntityId, Wild>();
  /** `08` § Fauna: the region's traits' rules, by species. */
  private readonly faunaRules = new Map<number, FaunaRule>();
  /** `08` § Habits, `nest`: each nest tree and what lies in it, until the tree is felled. */
  private readonly hoards = new Map<TileIndex, EntityId[]>();
  /** `08` § Habits: the day of each species' last note, by content id. */
  private readonly actedOnDay = new Map<string, number>();
  private initialTiers: number[] = [];
  private readonly initializedCaverns = new Set<number>();
  /** T-545, T-1623: the tick the last dangerous surface group arrived, old or later species, -1 for none (`08` § Wild spawning). */
  private lastDangerousTick = -1;
  /** `08` § Products, The camel spits: the day whose first spit made the note, -1 for none. */
  private spatOnDay = -1;
  private wildlifeDensity = 1000;
  private cavernTileCache: (TileIndex[] | null)[] = [null, null, null, null];

  // State (`08` § State, `schemas/system-state.md` `AnimalsState`).
  readonly breedingCaps = new Map<number, number>();
  readonly speciesCounts = new Map<number, SpeciesCount>();
  readonly nestBoxes: EntityId[] = [];
  readonly caged: [EntityId, EntityId][] = [];
  readonly pendingTrain = new Map<EntityId, 'war' | 'hunting'>();
  readonly pendingTame = new Map<EntityId, EntityId>();
  /** Who attacked whom; a `neutral` animal fears only its attacker (16 fills this in M6). */
  readonly provoked = new Map<EntityId, EntityId>();
  /** Tiles a grazer cleared, handed to 07 on the next tick (07 owns grass; D-089). */
  readonly grazedPending: TileIndex[] = [];
  /** Tiles whose `GrassGrazed` went out and whose grass flag 07 has not yet cleared (08 § Pastures and feeding). */
  readonly grazeEmitted: TileIndex[] = [];
  /** The grass tile each grazer passes over until the tick, after its walk there came back unreachable (08 § Pastures and feeding). */
  readonly grazeSkips = new Map<EntityId, { tile: TileIndex; until: number }>();
  /** Material indices of the shrub species a tame grazer eats (`plants.md` `graze`), read on first use. */
  private grazableSpecies: Set<number> | null = null;
  private registryRef: InitContext['registry'] | null = null;
  /** Eggs waiting in a nest box: item → the box, the tick it was laid and the species. */
  readonly eggs = new Map<EntityId, EggRecord>();
  /** Products waiting for their job, `<animalId>:<kind>`. */
  readonly ready = new Map<string, EntityId>();
  readonly announcedProducts = new Set<string>();
  /** Since when an animal has been at `CONDITION_MAX`, and the season its note went out. */
  readonly starvingSince = new Map<EntityId, number>();
  readonly starvingAnnounced = new Map<EntityId, number>();
  /** T-1346: each pasture whose grazers broke out, and the season (year × 4 + season) its line went out. */
  readonly brokeOutAnnounced = new Map<EntityId, number>();
  private readonly lastTameThink = new Map<EntityId, number>();
  /** 18's answer of the tick: whether a great beast is after the herd (derived, not saved). */
  private herdBeast = { tick: -1, near: false };
  /** `08` § Bat roosts: each roost's drop tile, in generation order (its index is its place here). */
  readonly roosts: TileIndex[] = [];
  /** `08` § Fliers: the roosts (by index) whose colony has come. */
  private readonly colonized = new Set<number>();
  /** `08` § Bat roosts: `RoostFound` has gone out. */
  private roostFound = false;
  dailyDue = false;
  hourlyDue = false;
  seasonDue = false;
  private tameHostRef: TameHost | null = null;
  private producerRef: AnimalsProducer | null = null;
  private hivesRef: Hives | null = null;

  constructor(options: AnimalsOptions = { spec: { biome: '', traits: [] } }) {
    super();
    this.options = options;
    this.roosts.push(...(options.roosts ?? []));
  }

  get facts(): AnimalFacts {
    if (this.factsRef === null) throw new Error('08 animals: used before init');
    return this.factsRef;
  }

  get rng(): RngStream {
    if (this.rngRef === null) throw new Error('08 animals: used before init');
    return this.rngRef;
  }

  get readers(): InitContext['readers'] {
    if (this.readersRef === null) throw new Error('08 animals: used before init');
    return this.readersRef;
  }

  get entities(): EntityStore {
    if (this.world === null) throw new Error('08 animals: used before init');
    return this.world.entities;
  }

  get map(): Map3D {
    if (this.world === null) throw new Error('08 animals: used before init');
    return this.world.map;
  }

  /** The brain's host, so tests can drive one think at a time. */
  get brain(): BrainHost {
    if (this.brainRef === null) throw new Error('08 animals: used before init');
    return this.brainRef;
  }

  /** The host a creature thinks with: its own, for the later animals, so their draws move no older one (`08` § Fauna). */
  private brainOf(id: EntityId): BrainHost {
    return this.facts.isFauna(this.entities.get(id, C.Creature)?.species ?? 0) && this.faunaBrainRef !== null ? this.faunaBrainRef : this.brain;
  }

  /** `08` § Habits: the `forage` hook. */
  get foraging(): Foraging {
    if (this.foragingRef === null) throw new Error('08 animals: used before init');
    return this.foragingRef;
  }

  /** The tame brain's host. */
  get tameHost(): TameHost {
    if (this.tameHostRef === null) throw new Error('08 animals: used before init');
    return this.tameHostRef;
  }

  /** 08's job producer. */
  get producer(): AnimalsProducer {
    if (this.producerRef === null) throw new Error('08 animals: used before init');
    return this.producerRef;
  }

  /** `08` § Hives: the built hives and the combs in them. */
  get hives(): Hives {
    if (this.hivesRef === null) throw new Error('08 animals: used before init');
    return this.hivesRef;
  }

  /** The spawner's host. */
  get spawner(): SpawnHost {
    if (this.spawnRef === null) throw new Error('08 animals: used before init');
    return this.spawnRef;
  }

  override init(ctx: InitContext): void {
    this.world = ctx.world;
    this.rngRef = ctx.rng;
    this.readersRef = ctx.readers;
    this.factsRef = new AnimalFacts(ctx.registry);
    this.registryRef = ctx.registry;
    this.grazableSpecies = null;
    this.initialTiers = [1, 2, 3].filter((tier) => this.facts.cavernSpecies(tier)
      .some(([species]) => (this.facts.row(species)?.cavern?.initial ?? 0) > 0));
    const biome = ctx.registry.table<BiomeRow>('biomes').byId(this.options.spec.biome);
    this.wildlifeDensity = biome?.wildlifeDensity ?? 1000;
    this.faunaRules.clear();
    if (ctx.registry.hasTable('regionTraits')) {
      for (const trait of this.options.spec.traits) {
        for (const rule of ctx.registry.table<{ id: string; fauna?: readonly ({ species: string } & FaunaRule)[] }>('regionTraits').byId(trait)?.fauna ?? []) {
          const { species, ...what } = rule;
          this.faunaRules.set(this.facts.indexOf(species), { ...this.faunaRules.get(this.facts.indexOf(species)), ...what });
        }
      }
    }
    this.foragingRef = new Foraging({
      registry: ctx.registry,
      isEgg: (item) => this.eggs.has(item),
      hoarded: (tree) => this.nests().get(tree) ?? 0,
      hoard: (tree, item) => void this.hoards.set(tree, [...(this.hoards.get(tree) ?? []), item]),
      newNest: (c, tree, oneIn) => this.newNest(c, tree, oneIn),
      firstToday: (species, tick) => this.firstToday(species, tick),
      homeTile: () => this.homeTile(),
    });
    // A creature in a built cage sings, or stops, where the cage stands.
    this.signals.cageAt = (id) => {
      const cage = this.entities.get(this.entities.get(id, C.Creature)?.cagedIn ?? 0, C.Item);
      return cage !== undefined && (cage.flags & ItemFlag.Installed) !== 0 ? this.cageTile(id) ?? -1 : -1;
    };
    this.brainRef = this.makeBrainHost();
    const worldOf = ctx.world;
    this.faunaBrainRef = Object.create(this.brainRef, { rng: { get: () => worldOf.rngFor(FAUNA_STREAM) } }) as BrainHost;
    this.tameHostRef = this.makeTameHost();
    this.spawnRef = this.makeSpawnHost();
    this.bestiaryRef = new Bestiary(this.facts);
    this.hivesRef = new Hives({
      rng: this.rng,
      buildings: () => (this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null),
      plants: () => (this.readers.has('07') ? this.readers.of<PlantsReader>('07') : null),
      dwarves: () => (this.readers.has('10') ? this.readers.of<DwarvesReader>('10') : null),
    });
    this.producerRef = new AnimalsProducer(this.makeProducerHost());
    this.readerRef = this.makeReader();
    ctx.register.jobProducer(this.producer);
    ctx.register.panel({ id: 'animals', title: 'Animals', hotkey: 'n' });
    // `08` § Registrations (the job producer and the panel arrive with T-M4-04 and T-M4-17).
    ctx.register.announcement('AnimalStarving', { severity: 'alert', stringKey: 'announce.animal_starving' });
    ctx.register.announcement('PastureBrokenOut', { severity: 'note', stringKey: 'announce.pasture_broken_out' });
    ctx.register.announcement('PetAdopted', { severity: 'note', stringKey: 'announce.pet_adopted' });
    ctx.register.announcement('SpatOn', { severity: 'note', stringKey: 'announce.spat_on', oneOf: { field: 'first', values: [true] } });
    ctx.register.announcement('RoostFound', { severity: 'note', stringKey: 'announce.roost_found' });
    // `08` § Habits and § Vermin.
    ctx.register.announcement('SentryCalled', { severity: 'alert', stringKey: 'announce.sentry', keyField: 'cause', oneOf: { field: 'cause', values: ['hidden', 'dangerous'] } });
    ctx.register.announcement('SentryCalled', { severity: 'note', stringKey: 'announce.sentry.stranger' });
    // `08` § The pale hart: the hall's first sight of it, and its end.
    ctx.register.announcement('HartSeen', { severity: 'note', stringKey: 'announce.hart_seen', oneOf: { field: 'first', values: [true] } });
    ctx.register.announcement('HartDied', { severity: 'note', stringKey: 'announce.hart_died' });
    ctx.register.announcement('HeraldGathered', { severity: 'alert', stringKey: 'announce.herald_gathered' });
    ctx.register.announcement('HabitActed', { severity: 'alert', stringKey: 'announce.animal_habit.body_taken', oneOf: { field: 'told', values: ['alert'] } });
    ctx.register.announcement('HabitActed', { severity: 'alert', stringKey: 'announce.animal_habit.body_eaten', oneOf: { field: 'told', values: ['eaten'] } });
    ctx.register.announcement('HabitActed', { severity: 'alert', stringKey: 'announce.animal_habit.smell', oneOf: { field: 'told', values: ['smell'] } });
    ctx.register.announcement('HabitActed', { severity: 'alert', stringKey: 'announce.animal_habit.danger', oneOf: { field: 'told', values: ['danger'] } });
    ctx.register.announcement('HabitActed', { severity: 'danger', stringKey: 'announce.animal_habit.danger', oneOf: { field: 'told', values: ['danger_stop'] } });
    ctx.register.announcement('HabitActed', { severity: 'note', stringKey: 'announce.animal_habit', keyField: 'told', oneOf: { field: 'told', values: ['eat', 'nest', 'nest_full', 'carry_off', 'strip', 'pilfer', 'dam', 'smell_again'] } });
    ctx.register.announcement('HerdMoved', { severity: 'alert', stringKey: 'announce.herd_moved', keyField: 'told', oneOf: { field: 'told', values: ['run', 'ring'] } });
    ctx.register.announcement('HerdPassage', { severity: 'note', stringKey: 'announce.herd_passage', keyField: 'when', oneOf: { field: 'when', values: ['due', 'begun'] } });
    ctx.register.announcement('VerminSeen', { severity: 'note', stringKey: 'announce.vermin_seen' });
    ctx.register.announcement('FlierSwooped', { severity: 'alert', stringKey: 'announce.flier_swooped', category: 'combat' });
    // T-1623: "A wolf has wounded Urist and lost its nerve: it runs."
    ctx.register.announcement('AnimalLostNerve', { severity: 'note', stringKey: 'announce.animal_lost_nerve', keyField: 'how', oneOf: { field: 'how', values: ['one', 'pack', 'fill'] } });
    // `08` § Player-facing behavior: "A pack of wolves has arrived from the north" (note) (T-M7-10).
    // A dangerous surface species is an alert (08 § Player-facing behavior); the first row that matches wins.
    const dangerous: string[] = [];
    for (let s = 1; s <= this.facts.size; s += 1) if (this.facts.alarms(s)) dangerous.push(this.facts.idOf(s));
    if (dangerous.length > 0) ctx.register.announcement('AnimalSpawned', { severity: 'alert', stringKey: 'announce.dangerous_arrived', oneOf: { field: 'species', values: dangerous } });
    ctx.register.announcement('AnimalSpawned', { severity: 'note', stringKey: 'announce.animal_spawned' });
    ctx.register.inspector('creature', { id: 'animal', order: 20 });
  }

  /** The day's first note of the species' habit (§ Habits, What is said). */
  private firstToday(species: number, tick: number): boolean {
    const id = this.facts.idOf(species);
    const day = Math.floor(tick / TICKS_PER_DAY);
    if (this.actedOnDay.get(id) === day) return false;
    this.actedOnDay.set(id, day);
    return true;
  }

  /** `08` § Fauna: whether a later species comes to this region: its own set (01 § The signature set), and the water and the peril its habit asks for. */
  private hasFauna(species: number): boolean {
    const { spec } = this.options;
    if (spec.fauna !== undefined && !spec.fauna.includes(this.facts.idOf(species))) return false;
    return landHas(this.facts.habitOf(species)?.params, spec, this.faunaRules.get(species)?.anyPeril === true);
  }

  private makeBrainHost(): BrainHost {
    const world = this.world as WorldLike;
    return {
      map: world.map,
      farWildThinkTicks: () => this.loadShedding ? WILD_LOAD_SHEDDING_THINK_TICKS : WILD_THINK_TICKS,
      entities: world.entities,
      facts: this.facts,
      rng: this.rng,
      readers: this.readers,
      get movement() {
        return world.services.movement;
      },
      isDaylight: () => this.readers.calendar.isDaylight,
      // 16 arrives in M6; forward to combat system and record in targets.
      setTarget: (id, targetId) => {
        this.targets.set(id, targetId);
        world.services.combat?.setTarget(id, targetId);
      },
      targetOf: (id) => world.services.combat?.targetOf(id) ?? this.targets.get(id) ?? 0,
      harmlessFor: (id) => world.services.combat?.harmlessFor(id) ?? 0,
      foraging: this.foraging,
      works: this.works,
      provokedBy: (id) => this.provoked.get(id) ?? 0,
      grazed: (tile) => {
        this.claimGraze(tile);
      },
      despawn: (id) => this.despawnQueue.push(id),
      foul: (ctx, tile) => this.foul(ctx, tile),
      fall: (ctx, id) => {
        world.services.movement?.fall(id, ctx);
      },
      homeAwayFromFortress: (chunk) => this.homeAwayFromFortress(chunk),
      wearsMetal: (id) => this.wearsMetal(id),
      quietRegion: this.options.spec.peril === 0,
    };
  }

  /** T-540: any armour piece or shield the creature wears is of a `metal` material. */
  private wearsMetal(id: EntityId): boolean {
    const entities = (this.world as WorldLike).entities;
    const equip = entities.get(id, C.Equipment);
    if (equip === undefined) return false;
    const a = equip.armor;
    for (const piece of [a.head, a.body, a.arms, a.legs, a.feet, equip.shield]) {
      if (piece === 0) continue;
      const item = entities.get(piece, C.Item);
      if (item !== undefined && this.facts.isMetal(item.material)) return true;
    }
    return false;
  }

  /** T-446: per chunk column (`chunk % per level`), 1 when its centre lies within `TERRITORY_AVOID_RADIUS` of the fortress; rebuilt when null. */
  private fortressNear: Uint8Array | null = null;

  /** The column flags of `fortressNear`: the wagon, built buildings' footprints and zone tiles, horizontally, any level. */
  private fortressColumns(): Uint8Array {
    if (this.fortressNear !== null) return this.fortressNear;
    const world = this.world as WorldLike;
    const map = world.map;
    const per = map.chunksPerRow * map.chunksPerCol;
    const near = new Uint8Array(per);
    const xs: number[] = []; const ys: number[] = [];
    const add = (t: TileIndex): void => { xs.push(map.xOf(t)); ys.push(map.yOf(t)); };
    for (const id of world.entities.with(C.Building)) {
      const b = world.entities.get(id, C.Building);
      if (b !== undefined && b.state === 'built') for (const t of b.footprint) add(t);
    }
    for (const id of world.entities.with(C.Zone)) for (const t of world.entities.get(id, C.Zone)?.tiles ?? []) add(t);
    for (let c = 0; c < per; c += 1) {
      const centre = chunkCentre(map, c);
      const cx = map.xOf(centre); const cy = map.yOf(centre);
      for (let k = 0; k < xs.length; k += 1) {
        if (Math.max(Math.abs((xs[k] as number) - cx), Math.abs((ys[k] as number) - cy)) <= TERRITORY_AVOID_RADIUS) { near[c] = 1; break; }
      }
    }
    this.fortressNear = near;
    return near;
  }

  /** `BrainHost.homeAwayFromFortress` (T-446): nearest free chunk on the level by chunk distance, ties by index. */
  private homeAwayFromFortress(chunk: number): number {
    const map = (this.world as WorldLike).map;
    const per = map.chunksPerRow * map.chunksPerCol;
    if (chunk < 0) return chunk;
    const near = this.fortressColumns();
    const rest = chunk % per;
    if (near[rest] === 0) return chunk;
    const level = chunk - rest;
    const rx = rest % map.chunksPerRow; const ry = Math.floor(rest / map.chunksPerRow);
    let best = -1; let bestD = Number.MAX_SAFE_INTEGER;
    for (let c = 0; c < per; c += 1) {
      if (near[c] !== 0) continue;
      const d = Math.max(Math.abs((c % map.chunksPerRow) - rx), Math.abs(Math.floor(c / map.chunksPerRow) - ry));
      if (d < bestD) { bestD = d; best = c; }
    }
    return best < 0 ? -1 : level + best;
  }

  /** `combat.setTarget(id, targetId)` as 08 calls it; 16 takes it over in M6. */
  readonly targets = new Map<EntityId, EntityId>();
  private readonly despawnQueue: EntityId[] = [];

  private makeTameHost(): TameHost {
    const brain = this.brain;
    return {
      ...brain,
      get movement() {
        return brain.movement;
      },
      pastureTiles: (zoneId) => {
        if (zoneId === 0 || !this.readers.has('14')) return [];
        const zone = this.readers.of<BuildingsReader>('14').zone(zoneId);
        return zone === undefined || zone.type !== PASTURE_ZONE ? [] : zone.tiles;
      },
      homeTile: () => this.homeTile(),
      ambleAnchor: () => {
        const buildings = this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null;
        return buildings !== null && buildings.hearthHallTiles().length > 0 ? -1 : this.homeTile();
      },
      grazeGround: () => {
        const buildings = this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null;
        if (buildings === null || buildings.hearthHallTiles().length === 0 || !this.readers.has('10')) return -1;
        return this.readers.of<{ wagonTile?(): TileIndex }>('10').wagonTile?.() ?? -1;
      },
      calledIn: () => !this.readers.calendar.isDaylight || (this.world?.fortress.alert ?? 'calm') !== 'calm',
      standTile: (animalId) => this.standTile(animalId),
      petSpot: (animalId) => {
        const buildings = this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null;
        return buildings === null ? -1 : this.clubSpot(animalId, buildings);
      },
      byHall: (tile) => {
        const buildings = this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null;
        return tile >= 0 && buildings !== null && this.hallArea(buildings).has(tile);
      },
      claimGraze: (tile) => this.claimGraze(tile),
      grazeClaimed: (tile) => this.grazeClaimed(tile),
      grazeSkipped: (animalId, tile, tick) => {
        if (this.leftToRest(animalId, tile, tick)) return true;
        const skip = this.grazeSkips.get(animalId);
        if (skip === undefined) return false;
        if (skip.until <= tick) {
          this.grazeSkips.delete(animalId);
          return false;
        }
        return skip.tile === tile;
      },
      skipGraze: (animalId, tile, until) => void this.grazeSkips.set(animalId, { tile, until }),
      grazableShrub: (tile) => this.grazableShrub(tile),
      verminNear: (id, at, tick) => {
        let best = 0 as EntityId;
        let bestD = RATTER_RADIUS + 1;
        const map = this.map;
        for (const rat of this.infest.living(this.brain, tick)) {
          const to = tileOf(this.brain, rat);
          if (to < 0 || map.zOf(to) !== map.zOf(at) || !this.entities.alive(rat)) continue;
          const d = Math.max(Math.abs(map.xOf(to) - map.xOf(at)), Math.abs(map.yOf(to) - map.yOf(at)));
          if (d < bestD && this.readers.pathing.reachable(at, to, movementClassOf(this.brain, id))) { best = rat; bestD = d; }
        }
        return best;
      },
      isColdSnap: () => this.readers.has('06') && this.readers.of<{ state(): string }>('06').state() === 'cold_snap',
      stationTile: (animalId, assignedTo) => {
        if (assignedTo === 0) {
          if (this.world?.fortress.alert !== 'hearth') return this.tileOf(animalId);
          const buildings = this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null;
          const entry = buildings?.hearthHallTiles().find((tile) => this.map.neighbors(tile).some((next) => buildings.doorAt(next)));
          return entry ?? this.homeTile();
        }
        const direct = this.tileOf(assignedTo);
        if (direct >= 0) return direct;
        if (this.readers.has('14')) {
          const building = this.readers.of<BuildingsReader>('14').get(assignedTo);
          if (building?.state === 'built') return building.origin;
        }
        if (this.readers.has('16')) {
          const squad = this.readers.of<{ squad(id: EntityId): { station: TileIndex | null; leaderId: EntityId } | undefined }>('16').squad(assignedTo);
          if (squad !== undefined) return this.tileOf(squad.leaderId) >= 0 ? this.tileOf(squad.leaderId) : (squad.station ?? -1);
        }
        return -1;
      },
      beastAfterHerd: (tick) => {
        if (this.herdBeast.tick !== tick) this.herdBeast = { tick, near: this.readers.has('18') && this.readers.of<{ beastAfterHerd?(): boolean }>('18').beastAfterHerd?.() === true };
        return this.herdBeast.near;
      },
      starvedFor: (animalId, tick) => tick - (this.starvingSince.get(animalId) ?? tick),
      pastureResting: (zoneId, tick) => this.pastureRest(zoneId, tick).resting,
      brokeOut: (zoneId, animalId, ctx) => {
        const calendar = this.readers.calendar;
        const stamp = calendar.year * 4 + calendar.season;
        if (this.brokeOutAnnounced.get(zoneId) === stamp) return;
        this.brokeOutAnnounced.set(zoneId, stamp);
        ctx.emit({ type: 'PastureBrokenOut', zoneId, species: this.entities.get(animalId, C.Creature)?.species ?? 0 });
      },
    };
  }

  private makeProducerHost(): AnimalsProducerHost {
    return {
      woolOf: (id) => this.facts.row(this.entities.get(id, C.Creature)?.species ?? 0)?.products?.find((p) => p.kind === 'wool')?.material ?? 'wool',
      ready: this.ready,
      eggs: this.eggs,
      marked: () => this.entities.with(C.Tame).filter((id) => this.entities.get(id, C.Tame)?.slaughter === true),
      pendingTrain: this.pendingTrain,
      pendingTame: this.pendingTame,
      clearPendingTrain: (id) => this.pendingTrain.delete(id),
      clearPendingTame: (cageId) => this.pendingTame.delete(cageId),
      forSale: () => this.entities.with(C.Tame).filter((id) => {
        const creature = this.entities.get(id, C.Creature);
        return this.entities.get(id, C.Tame)?.forSale === true && creature?.faction === 'fortress' && !creature.cagedIn && this.tileOf(id) >= 0;
      }),
      saleDepot: () => this.saleDepot(),
      cageType: () => (this.registryRef as InitContext['registry']).table('items').index('cage'),
      shutIn: (ctx, id, cageId) => {
        const creature = ctx.world.entities.get(id, C.Creature);
        const from = this.tileOf(id);
        if (creature === undefined || from < 0) return;
        ctx.world.services.movement?.stopWalking(id);
        ctx.world.services.spatial?.remove(id, from);
        ctx.world.entities.remove(id, C.Position);
        ctx.world.entities.add(id, C.Creature, { ...creature, cagedIn: cageId });
        ctx.world.services.items?.setOccupant?.(cageId, id);
      },
      releaseCagedRecord: (cageId, creatureId) => {
        const idx = this.caged.findIndex(([c, cr]) => c === cageId || cr === creatureId);
        if (idx >= 0) this.caged.splice(idx, 1);
      },
      cageTile: (creatureId) => this.cageTile(creatureId),
      crated: () => {
        // Asked every tick: the roomiest pasture is the same for each of a lost caravan's forty cows, and is looked for once.
        let roomiest: EntityId | undefined;
        const pasture = (): EntityId => (roomiest ??= this.roomiestPasture());
        return this.entities.with(C.Tame).filter((id) => {
          const creature = this.entities.get(id, C.Creature);
          return creature?.cagedIn !== undefined && creature.cagedIn !== 0 && creature.faction === 'fortress';
        }).map((id) => ({ id, tile: this.letOutTile(id, pasture) }));
      },
      letOut: (id) => {
        const cage = this.entities.get(id, C.Creature)?.cagedIn ?? 0;
        const t = this.entities.get(id, C.Tame);
        // One given no pasture, no mark for sale and no knife goes to the pasture with the most room.
        const pastureId = t === undefined || t.pastureId !== 0 || t.slaughter || t.forSale !== undefined ? 0 : this.pastureFor(id);
        if (cage === 0 || !this.openCage(cage, id)) return false;
        const out = this.entities.get(id, C.Tame);
        if (pastureId !== 0 && out !== undefined) this.entities.add(id, C.Tame, { ...out, pastureId });
        return true;
      },
      buildings: () => (this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null),
      jobs: () => (this.readers.has('11') ? this.readers.of<JobsReader>('11') : null),
      sink: () => (this.world === null || !this.readers.has('11') ? null : this.world.services.jobs as unknown as JobSink),
      alive: (id) => this.entities.alive(id),
      hives: () => this.hives.ids,
      hiveCombs: (hive) => this.hives.combsOf(hive, (id) => this.entities.alive(id)),
      takeCombs: (hive) => {
        const combs = this.hives.combsOf(hive, (id) => this.entities.alive(id));
        for (const comb of combs) this.hives.combs.delete(comb);
        return combs;
      },
      stingCollector: (workerId, emit) => this.hives.stingCollector(workerId, emit),
      spit: (workerId, animalId, tick, emit) => this.spit(workerId, animalId, tick, emit),
      gave: (id, tick, emit) => this.bestiary.learn(this.spawner, this.eggs.get(id)?.species ?? this.entities.get(id, C.Creature)?.species ?? 0, 'given', tick, emit),
      animalNear: (id, tile) => {
        const at = this.tileOf(id);
        return at >= 0 && Math.max(Math.abs(this.map.xOf(at) - this.map.xOf(tile)), Math.abs(this.map.yOf(at) - this.map.yOf(tile))) <= 1 && this.map.zOf(at) === this.map.zOf(tile);
      },
      factionOf: (id) => this.entities.get(id, C.Creature)?.faction ?? '',
      animalOurs: (id) => {
        const creature = this.entities.get(id, C.Creature);
        return creature !== undefined && creature.faction === 'fortress' && !creature.cagedIn && this.tileOf(id) >= 0;
      },
      animalCanCome: (id, tile) => {
        const creature = this.entities.get(id, C.Creature);
        const at = this.tileOf(id);
        if (creature === undefined || creature.faction !== 'fortress' || creature.cagedIn || at < 0 || tile < 0 || senseless(this.tameHost, id)) return false;
        return this.readers.pathing.reachable(at, tile, this.entities.get(id, C.Motion)?.movementClass ?? 'walker');
      },
    };
  }

  /**
   * 08 § Tame behavior: an idle tame animal near the hall stands on a tile of the hall or beside it.
   * It stays where it is unless another idle tame animal of a lower id stands there too; when it
   * moves, it takes the hall tile with the fewest creatures on it or walking to it, ties by lowest
   * index, and only if that is fewer than it has now; a tile beside the hall only if that is fewer
   * still, since beside the hall can be the far side of its wall. A dwarf walking past does not move it.
   */
  private standTile(id: EntityId): TileIndex {
    const movement = this.world?.services.movement ?? null;
    const buildings = this.readers.has('14') ? this.readers.of<BuildingsReader>('14') : null;
    const hall = buildings?.hearthHallTiles() ?? [];
    if (movement === null || buildings === null || hall.length === 0) return this.homeTile();
    const at = movement.tileOf(id);
    const heading = movement.walkTarget(id);
    const label = this.readers.pathing.labelOf(at, 'walker');
    const near = this.hallArea(buildings);
    // A walk that has arrived is not cleared until it is asked for again: one that ends here is over.
    if (heading >= 0 && heading !== at && near.has(heading)) return heading;
    const entities = movement === null ? null : this.world?.entities;
    if (!entities) return this.homeTile();
    const creaturesOn = (tile: TileIndex): EntityId[] => this.readers.entities.at(tile).filter((other) => other !== id && entities.kind(other) === 'creature' && !isBodiless(entities, other));
    const standing = (other: EntityId): boolean => movement.walkTarget(other) < 0 || movement.walkTarget(other) === movement.tileOf(other);
    const headed = new Map<TileIndex, number>();
    for (const other of entities.with(C.Tame)) {
      const target = other === id ? -1 : movement.walkTarget(other);
      if (target >= 0 && target !== movement.tileOf(other)) headed.set(target, (headed.get(target) ?? 0) + 1);
    }
    // T-482, a fun feature: an idle pet heaps on its club's spot (T-510: the pets' spot beside the hearth, or
    // the cats' corner for a cat) while it holds fewer than `PET_PILE_MAX` of the club; one already there
    // stays unless that many of the club of lower ids lie there with it.
    const club = this.clubSpot(id, buildings);
    if (club >= 0 && this.readers.pathing.labelOf(club, 'walker') === label) {
      const piled = creaturesOn(club).filter((other) => this.clubSpot(other, buildings) === club && standing(other));
      if (at === club ? piled.filter((other) => other < id).length < PET_PILE_MAX : piled.length + (headed.get(club) ?? 0) < PET_PILE_MAX) return club;
    }
    // The spots are the clubs': a creature that is not piled there moves off one, and none spreads onto one.
    const spot = this.hearthSpot(buildings);
    const corner = this.catsCorner(buildings);
    const spots = (tile: TileIndex): boolean => tile >= 0 && (tile === spot || tile === corner);
    const here = near.has(at) && !spots(at) && !buildings.doorAt(at) ? creaturesOn(at) : null;
    if (here !== null && !here.some((other) => other < id && entities.has(other, C.Tame) && standing(other))) return at;
    let best: TileIndex = -1;
    let least = here === null ? Infinity : here.length;
    const inHall = new Set(hall);
    const byIndex = (a: TileIndex, b: TileIndex): number => a - b;
    for (const tile of [...[...inHall].sort(byIndex), ...[...near].filter((t) => !inHall.has(t)).sort(byIndex)]) {
      if (tile === at || spots(tile) || buildings.doorAt(tile) || !this.readers.pathing.passable(tile, 'walker') || this.readers.pathing.labelOf(tile, 'walker') !== label) continue;
      const count = creaturesOn(tile).length + (headed.get(tile) ?? 0);
      if (count < least) {
        least = count;
        best = tile;
      }
    }
    return best >= 0 ? best : here !== null ? at : this.homeTile();
  }

  /** 08 § Tame behavior: a pet heaps (T-482): a tame animal that is no grazer and no larger than `PET_PILE_SIZE_MAX`. */
  private isPet(id: EntityId): boolean {
    if (!this.entities.has(id, C.Tame)) return false;
    const species = this.entities.get(id, C.Creature)?.species ?? 0;
    return species !== 0 && this.facts.dietOf(species) !== 'grazer' && this.facts.sizeOf(species) <= PET_PILE_SIZE_MAX;
  }

  /** 08 § Tame behavior, T-510: a cat is a pet of a species that adopts a dwarf (§ Pets). */
  private isCat(id: EntityId): boolean {
    return this.isPet(id) && this.facts.adopts(this.entities.get(id, C.Creature)?.species ?? 0);
  }

  /** The spot where this pet heaps: the cats' corner for a cat, the pets' spot for another pet, else -1. */
  private clubSpot(id: EntityId, buildings: BuildingsReader): TileIndex {
    if (!this.isPet(id)) return -1;
    return this.isCat(id) ? this.catsCorner(buildings) : this.hearthSpot(buildings);
  }

  /** The hearth hall's tiles and the tiles beside them (08 § Tame behavior, "in or beside the hall"). */
  private hallArea(buildings: BuildingsReader): Set<TileIndex> {
    const near = new Set<TileIndex>();
    for (const tile of buildings.hearthHallTiles()) {
      near.add(tile);
      for (const beside of this.map.neighbors8(tile)) near.add(beside);
    }
    return near;
  }

  /**
   * 08 § Tame behavior, the cats' corner (T-510, a fun feature): the walkable tile of the hearth hall that
   * is not a door, beside no door, holds no building and is not the pets' spot, with the most of its eight
   * neighbours taken by a wall or furniture; ties by the farthest from the hall's ways in (a hall tile with
   * a walkable tile outside the hall beside it), then by the lowest index; or -1.
   */
  private catsCorner(buildings: BuildingsReader): TileIndex {
    const hall = buildings.hearthHallTiles();
    if (hall.length === 0) return -1;
    const inHall = new Set(hall);
    const pathing = this.readers.pathing;
    const taken = (tile: TileIndex): boolean => !pathing.passable(tile, 'walker') || buildings.at(tile) !== 0;
    const ways = hall.filter((tile) => this.map.neighbors8(tile).some((beside) => !inHall.has(beside) && pathing.passable(beside, 'walker')));
    const spot = this.hearthSpot(buildings);
    let best: TileIndex = -1;
    let most = -1;
    let farthest = -1;
    for (const tile of [...hall].sort((a, b) => a - b)) {
      if (tile === spot || taken(tile) || this.map.neighbors(tile).some((next) => buildings.doorAt(next))) continue;
      const nook = this.map.neighbors8(tile).filter(taken).length;
      const x = this.map.xOf(tile);
      const y = this.map.yOf(tile);
      let away = ways.length === 0 ? 0 : Infinity;
      for (const way of ways) away = Math.min(away, Math.max(Math.abs(this.map.xOf(way) - x), Math.abs(this.map.yOf(way) - y)));
      if (nook > most || (nook === most && away > farthest)) {
        most = nook;
        farthest = away;
        best = tile;
      }
    }
    return best;
  }

  /**
   * 08 § Tame behavior, the pets' spot (T-482): the walkable tile beside the hearth hall's hearth, not a
   * door, beside no door and with no building on it, that has the most of its eight neighbours taken by
   * a wall, the hearth or furniture (a nook off the walking lines), ties by the lowest index; or -1.
   */
  private hearthSpot(buildings: BuildingsReader): TileIndex {
    const hall = new Set(buildings.hearthHallTiles());
    let hearth: TileIndex = -1;
    const b = buildings.get(buildings.hearth());
    if (b?.state === 'built' && hall.has(b.origin)) hearth = b.origin;
    if (hearth < 0) return -1;
    const pathing = this.readers.pathing;
    const taken = (tile: TileIndex): boolean => !pathing.passable(tile, 'walker') || buildings.at(tile) !== 0;
    let best: TileIndex = -1;
    let most = -1;
    for (const tile of [...this.map.neighbors8(hearth)].sort((a, b) => a - b)) {
      if (taken(tile) || this.map.neighbors(tile).some((next) => buildings.doorAt(next))) continue;
      const nook = this.map.neighbors8(tile).filter(taken).length;
      if (nook > most) {
        most = nook;
        best = tile;
      }
    }
    return best;
  }

  /** The idle anchor of a tame animal with no pasture: the hearth hall, else the wagon tile (D-057). */
  private homeTile(): TileIndex {
    if (this.readers.has('14')) {
      const buildings = this.readers.of<BuildingsReader>('14');
      // 14 § Carry the hearth: a zone the fire has left is no hall.
      const hall = buildings.hearthHallTiles()[0];
      if (hall !== undefined) return hall;
      for (const id of buildings.zonesOfType('hearth_hall')) {
        const zone = buildings.zone(id);
        if (zone !== undefined && zone.tiles.length > 0) return zone.tiles[0] as TileIndex;
      }
    }
    if (this.readers.has('10')) {
      const wagon = this.readers.of<{ wagonTile?(): TileIndex }>('10').wagonTile?.() ?? -1;
      if (wagon >= 0) return wagon;
    }
    return -1;
  }

  private makeSpawnHost(): SpawnHost {
    const world = this.world as WorldLike;
    const readers = this.readers;
    const lastDangerous = (tick?: number): number => (tick === undefined ? this.lastDangerousTick : (this.lastDangerousTick = tick));
    return {
      map: world.map,
      facts: this.facts,
      rng: this.rng,
      get pathing() {
        return readers.pathing;
      },
      biome: this.options.spec.biome,
      wildlifeDensity: this.wildlifeDensity,
      traits: [...this.options.spec.traits],
      countWild: (species) => this.countOf(species, true),
      creatureCount: () => world.entities.with(C.Creature).length,
      dwarfTiles: () => this.dwarfTiles(),
      breachedCaverns: () => this.breachedCaverns(),
      cavernTiles: (tier) => this.cavernTiles(tier),
      spawn: (species, at) => this.spawnCreature(species, at),
      faunaRule: (species) => this.faunaRules.get(species),
      hasFauna: (species) => this.hasFauna(species),
      bodiesInTheOpen: () => (readers.has('13') ? readers.of<{ bodiesInTheOpen?(): number }>('13').bodiesInTheOpen?.() ?? 0 : 0),
      peril: () => (readers.has('18') ? readers.of<{ schedulePeril(): number }>('18').schedulePeril() : 0),
      get lastDangerousTick() {
        return lastDangerous();
      },
      set lastDangerousTick(tick: number) {
        lastDangerous(tick);
      },
    };
  }

  // ---------- the per-tick brain pass ----------

  override tick(ctx: TickContext): void {
    this.flushGrazed(ctx);
    if (this.initialTiers.some((tier) => !this.initializedCaverns.has(tier))) {
      const breached = this.spawner.breachedCaverns();
      for (const tier of this.initialTiers) {
        if (this.initializedCaverns.has(tier) || !breached.includes(tier)) continue;
        this.initializedCaverns.add(tier);
        this.cavernTileCache[tier] = null;
        for (const group of initialCavernSpawn(this.spawner, tier)) {
          for (const id of group.ids) ctx.emit({ type: 'AnimalSpawned', id, species: this.facts.idOf(group.species) });
        }
      }
    }
    // 08 § Habits, herd_response: a herd at its response is moved as one, and thinks nothing of its own.
    this.herds.tick(this.brain, ctx, (id) => ctx.world.entities.get(id, C.Tame)?.slaughter === true);
    const wild = ctx.world.entities.with(C.Wild);
    for (const id of wild) {
      if (ctx.world.entities.get(id, C.Creature)?.cagedIn || this.herds.has(id)) continue;
      // 08 § Fliers: a creature of 22's flier class thinks with the fliers' brain.
      const brain = this.brainOf(id);
      if (isFlier(brain, id)) tickFlier(brain, ctx, id);
      else tickAnimal(brain, ctx, id);
    }
    this.tickTame(ctx);
    this.signals.look(this.brain, ctx);
    this.hart.look(this.brain, ctx);
    for (const id of this.despawnQueue.splice(0)) this.despawn(ctx, id);
    if (this.hourlyDue) {
      this.hourlyDue = false;
      this.hourly(ctx);
    }
    if (this.dailyDue) {
      this.dailyDue = false;
      this.daily(ctx);
    }
    if (this.seasonDue) {
      this.seasonDue = false;
      this.seasonal(ctx);
    }
  }

  /** `08` § Tame behavior, through the same think interval as the wild brain. */
  private tickTame(ctx: TickContext): void {
    const host = this.tameHost;
    for (const id of ctx.world.entities.with(C.Tame)) {
      if (ctx.world.entities.get(id, C.Creature)?.cagedIn || this.herds.has(id)) continue;
      const t = ctx.world.entities.get(id, C.Tame);
      if (t === undefined) continue;
      // 27 § The muster: an animal that goes with a raid of the hall's is led to where the party gathers.
      const call = this.readers.has('27') ? this.readers.of<{ marchTile(id: EntityId): TileIndex }>('27').marchTile(id) : -1;
      if (call >= 0) {
        if (this.tileOf(id) !== call) ctx.world.services.movement?.walkTo(id, call, 'wander', ctx);
        ctx.world.services.movement?.moveAlongPath(id, ctx);
        continue;
      }
      if (this.readers.has('11')) {
        const jobs = this.readers.of<JobsReader>('11');
        const job = (t.slaughter ? jobs.byKey(slaughterKey(id)) : undefined) ?? (t.forSale === true ? jobs.byKey(cageAnimalKey(id)) : undefined)
          ?? jobs.byKey(productKey(id, 'milk')) ?? jobs.byKey(productKey(id, 'wool'))
          ?? jobs.byKey(trainKey(id));
        if (job !== undefined && job.workerId !== 0) {
          const worker = this.tileOf(job.workerId);
          if (worker >= 0 && !this.producerHostAnimalNear(id, worker)) ctx.world.services.movement?.walkTo(id, worker, 'wander', ctx);
          ctx.world.services.movement?.moveAlongPath(id, ctx);
          continue;
        }
      }
      const at = this.tileOf(id);
      const onDoor = at >= 0 && isDoorTile(host, at);
      const last = this.lastTameThink.get(id) ?? -TAME_THINK_TICKS;
      if (!onDoor && this.errand(ctx, id, t, last)) continue;
      if (onDoor || ctx.tick - last >= TAME_THINK_TICKS) {
        this.lastTameThink.set(id, ctx.tick);
        ctx.world.entities.add(id, C.Tame, thinkTame(host, ctx, id, t));
      }
      ctx.world.services.movement?.moveAlongPath(id, ctx);
      const posAfter = this.tileOf(id);
      if (posAfter >= 0 && isDoorTile(host, posAfter)) {
        const walkTarget = ctx.world.services.movement?.walkTarget(id) ?? -1;
        if (walkTarget < 0 || walkTarget === posAfter) {
          const headingTo = (t.petOf !== 0 || t.assignedTo !== 0) ? this.tileOf(t.petOf || t.assignedTo) : -1;
          stepOffDoor(host, id, posAfter, headingTo, ctx);
        }
      }
    }
  }

  /** `08` § Habits, `brings`: a tame one at its errand, by day and in a calm; true while it is out on it. */
  private errand(ctx: TickContext, id: EntityId, t: Tame, last: number): boolean {
    if (this.facts.habitOf(ctx.world.entities.get(id, C.Creature)?.species ?? 0)?.params.brings !== true) return false;
    const brain = this.brainOf(id);
    // 17: unconscious, it neither sets out nor picks anything up; its errand waits.
    if (senseless(brain, id)) return false;
    const was = this.errands.get(id);
    if (was?.state !== 'forage' && (t.slaughter || !isAdult(t, ctx.tick) || this.tameHost.calledIn() || ctx.world.entities.get(id, C.Creature)?.faction !== 'fortress')) return false;
    if (ctx.tick - last >= TAME_THINK_TICKS) {
      this.lastTameThink.set(id, ctx.tick);
      const w: Wild = { ...(was ?? { state: 'idle', homeChunk: -1, stateUntil: 0, hungry: false, lastThinkTick: 0, arrivedTick: 0 }) };
      if (w.state !== 'forage') this.foraging.start(brain, ctx, id, w);
      else if (!this.foraging.think(brain, ctx, id, w)) w.state = 'idle';
      if (w.state === 'forage' || (w.forageAt ?? 0) > ctx.tick) this.errands.set(id, w);
      else this.errands.delete(id);
      // Nothing to go for: its own life goes on this think.
      if (w.state !== 'forage') this.lastTameThink.set(id, last);
    }
    if (this.errands.get(id)?.state !== 'forage') return false;
    ctx.world.services.movement?.moveAlongPath(id, ctx);
    return true;
  }

  private producerHostAnimalNear(id: EntityId, tile: TileIndex): boolean {
    const at = this.tileOf(id);
    return at >= 0 && this.map.zOf(at) === this.map.zOf(tile) &&
      Math.max(Math.abs(this.map.xOf(at) - this.map.xOf(tile)), Math.abs(this.map.yOf(at) - this.map.yOf(tile))) <= 1;
  }

  /** `08` § Pastures and feeding: the hourly condition rise, the starving note and the death. */
  private hourly(ctx: TickContext): void {
    if (this.readers.has('18')) this.signals.herald(this.brain, ctx, (days) => this.readers.of<{ dueWithin?(days: number): DueParty[] }>('18').dueWithin?.(days) ?? []);
    this.noticeRoost(ctx);
    this.hart.settle(this.brain, ctx, (species, at) => this.spawnCreature(species, at));
    this.bestiary.look(this.spawner, ctx.world.entities, this.map, ctx.tick, { verminNoticed: this.infest.noticed, actedOnDay: this.actedOnDay }, (e) => ctx.emit(e));
    this.colonize(ctx);
    const entities = ctx.world.entities;
    const coldSnap = ctx.readers.has('06') && ctx.readers.of<{ state(): string }>('06').state() === 'cold_snap';
    const rise = conditionRise(coldSnap);
    const season = ctx.readers.calendar.season;
    for (const id of entities.with(C.Tame)) {
      const t = entities.get(id, C.Tame);
      const creature = entities.get(id, C.Creature);
      const species = creature?.species ?? 0;
      // "`none`-diet species … need no feeding; they forage abstractly."
      if (t === undefined || this.facts.dietOf(species) !== 'grazer') continue;
      // A caravan's animals, its pack beasts and the caged goods, eat the caravan's own supplies
      // (20 § Party, Movement step 7): they neither hunger nor starve until the fortress buys them.
      if (creature?.faction.startsWith('trader:') === true) { this.starvingSince.delete(id); continue; }
      const condition = Math.min(CONDITION_MAX, t.condition + rise);
      if (condition !== t.condition) entities.add(id, C.Tame, { ...t, condition });
      if (condition < CONDITION_MAX) {
        this.starvingSince.delete(id);
        continue;
      }
      if (!this.starvingSince.has(id)) this.starvingSince.set(id, ctx.tick);
      if (this.starvingAnnounced.get(id) !== season) {
        this.starvingAnnounced.set(id, season);
        ctx.emit({ type: 'AnimalStarving', id });
      }
      const starved = ctx.tick - (this.starvingSince.get(id) as number);
      const shut = (creature?.cagedIn ?? 0) !== 0;
      // One shut in cannot help itself: it is told again, `SHUT_IN_WARN_DAYS` before it dies.
      const again = STARVE_TICKS - SHUT_IN_WARN_DAYS * TICKS_PER_DAY;
      if (shut && starved >= again && starved < again + TICKS_PER_HOUR) ctx.emit({ type: 'AnimalStarving', id });
      if (starved >= STARVE_TICKS) {
        this.starvingSince.delete(id);
        // One in a crate or a cage stands on no tile: its body lies where the crate does.
        const at = shut ? this.shutInTile(id) : -1;
        ctx.emit({ type: 'Starvation', id, ...(at < 0 ? {} : { at }) });
        // The crate stays, empty.
        if (shut) ctx.world.services.items?.setOccupant?.(creature?.cagedIn ?? 0, 0);
      }
    }
    // `08` § Hives: passers-by in summer.
    this.hives.hourly(ctx);
  }

  /** `08` § Pets: "Each season, each `cat` not already a pet adopts a random dwarf with `ADOPT_PERMILLE`." */
  private seasonal(ctx: TickContext): void {
    const entities = ctx.world.entities;
    this.passages.seasonal(this.spawner, () => ctx.world.rngFor(PASSAGE_STREAM), ctx.readers.calendar.season, ctx.tick);
    const dwarves = entities.with(C.Brain, C.Creature);
    if (dwarves.length === 0) return;
    for (const id of entities.with(C.Tame)) {
      const t = entities.get(id, C.Tame);
      const creature = entities.get(id, C.Creature);
      if (t === undefined || t.petOf !== 0 || t.slaughter || t.forSale === true || !this.facts.adopts(creature?.species ?? 0)) continue;
      // A merchant's cat is the merchant's, and one in a crate has met nobody.
      if (creature?.faction !== 'fortress' || (creature.cagedIn ?? 0) !== 0) continue;
      if (!this.rng.chance(ADOPT_PERMILLE)) continue;
      const dwarfId = dwarves[this.rng.int(0, dwarves.length - 1)] as EntityId;
      entities.add(id, C.Tame, { ...t, petOf: dwarfId });
      const rel = entities.get(dwarfId, C.Relationships);
      if (rel !== undefined && !rel.pets.includes(id)) entities.add(dwarfId, C.Relationships, { ...rel, pets: [...rel.pets, id] });
      ctx.emit({ type: 'PetAdopted', animalId: id, dwarfId });
    }
  }

  /**
   * `08` § Grazing shrubs: a mature shrub of a species whose plant row has `graze`. The species are
   * read once from the plant rows; readiness is 07's (`plants.shrubReady`).
   */
  private grazableShrub(tile: TileIndex): boolean {
    const map = this.map;
    if (!map.validIndex(tile) || map.kindAt(tile) !== TileKind.Shrub) return false;
    if (this.grazableSpecies === null) {
      const registry = this.registryRef;
      const plants = registry?.table<{ id: string; kind: string; graze?: boolean }>('plants');
      const materials = registry?.table('materials');
      this.grazableSpecies = new Set();
      for (const id of plants?.ids() ?? []) {
        const row = plants?.byId(id);
        if (row?.kind === 'shrub' && row.graze === true && materials?.has(id) === true) this.grazableSpecies.add(materials.index(id));
      }
    }
    if (!this.grazableSpecies.has(map.materialAt(tile))) return false;
    return this.readers.has('07') && this.readers.of<{ shrubReady(i: TileIndex): boolean }>('07').shrubReady(tile);
  }

  /** True while a grazer holds the tile: its event is pending or 07 has not yet cleared the flag. */
  private grazeClaimed(tile: TileIndex): boolean {
    return this.grazedPending.includes(tile) || this.grazeEmitted.includes(tile);
  }

  /** One grass tile feeds one grazer: the first to ask holds it; `false` when it is already held. */
  private claimGraze(tile: TileIndex): boolean {
    if (this.grazeClaimed(tile)) return false;
    this.grazedPending.push(tile);
    return true;
  }

  /**
   * `GrassGrazed { tile }` goes out from 08; 07 clears the flag in its own tick, and the claim ends with it.
   * A grazed shrub is `ShrubGrazed { tile }`: 07 sets it regrowing, and the claim ends when it is no longer ready.
   * Under a shrub that is no grazing (a cavern's patches) it is the grass that is eaten, and the shrub stands as it was.
   */
  private flushGrazed(ctx: TickContext): void {
    const map = this.map;
    const held = this.grazeEmitted.filter((tile) => map.hasFlag(tile, TileFlag.Grass) || this.grazableShrub(tile));
    this.grazeEmitted.length = 0;
    this.grazeEmitted.push(...held);
    for (const tile of this.grazedPending.splice(0)) {
      if (map.hasFlag(tile, TileFlag.Grass) || map.kindAt(tile) !== TileKind.Shrub) ctx.emit({ type: 'GrassGrazed', tile });
      if (this.grazableShrub(tile)) ctx.emit({ type: 'ShrubGrazed', tile });
      if (!this.grazeEmitted.includes(tile)) this.grazeEmitted.push(tile);
    }
  }

  /**
   * `08` § Products, The camel spits: a milking or shearing of a spitting species done, the worker is
   * spat on with `SPIT_PERMILLE`, on 08's stream, drawn only for such a species. The day's first spit
   * is a note.
   */
  spit(workerId: EntityId, animalId: EntityId, tick: number, emit: TickContext['emit']): void {
    const species = this.entities.get(animalId, C.Creature)?.species ?? 0;
    if (!SPITTING_SPECIES.includes(this.facts.idOf(species))) return;
    if (!this.rng.chance(SPIT_PERMILLE)) return;
    const day = Math.floor(tick / TICKS_PER_DAY);
    const first = this.spatOnDay !== day;
    this.spatOnDay = day;
    emit({ type: 'SpatOn', id: workerId, animalId, first });
  }

  /** `creature-brains.md`: "Daily: spawning per 08 …, lifetime and cap checks (`leave`)." */
  /** § Slaughter, § Cages, *Sold*: a butcher's or a caging job whose animal is no longer marked for it, or no longer the hall's, is over. */
  private dropOrders(ctx: TickContext): void {
    if (!this.readers.has('11')) return;
    for (const job of this.readers.of<JobsReader>('11').list().filter((j) => j.producer === this.producer.id)) {
      const animal = job.data['animal'];
      if (typeof animal !== 'number') continue;
      const ours = ctx.world.entities.get(animal, C.Creature)?.faction === 'fortress';
      const t = ctx.world.entities.get(animal, C.Tame);
      if (job.key === slaughterKey(animal) ? !ours || t?.slaughter !== true : job.key === cageAnimalKey(animal) && (!ours || t?.forSale !== true)) ctx.jobs.cancel(job.id, 'target_invalid');
    }
  }

  private daily(ctx: TickContext): void {
    this.dropOrders(ctx);
    const season = ctx.readers.calendar.season;
    this.cavernTileCache = [null, null, null, null];
    for (const group of dailySpawn(this.spawner, season, ctx.tick)) {
      for (const id of group.ids) ctx.emit({ type: 'AnimalSpawned', id, species: this.facts.idOf(group.species) });
    }
    // `08` § Wild herds: after the ordinary spawning, on their own stream.
    for (const group of dailyHerds(this.spawner, () => ctx.world.rngFor(HERDS_STREAM), season)) {
      for (const id of group.ids) ctx.emit({ type: 'AnimalSpawned', id, species: this.facts.idOf(group.species) });
    }
    // `08` § Fauna: the later animals last, on their own stream, then what the larder draws.
    for (const group of dailyFauna(this.spawner, () => ctx.world.rngFor(FAUNA_STREAM), season, ctx.tick)) {
      for (const id of group.ids) ctx.emit({ type: 'AnimalSpawned', id, species: this.facts.idOf(group.species) });
    }
    this.passages.daily(this.spawner, this.brain, ctx, () => ctx.world.rngFor(PASSAGE_STREAM), season);
    this.infest.daily(this.infestHost(ctx), ctx);
    for (const id of Array.from(this.errands.keys())) if (!ctx.world.entities.has(id, C.Tame)) this.errands.delete(id);
    this.signals.prune(this.brain, ctx.tick);
    const wild = ctx.world.entities.with(C.Wild);
    // "Predators are *hungry* every `PREDATOR_HUNGER_DAYS` days" (they stop after a kill, M6).
    const period = PREDATOR_HUNGER_DAYS * TICKS_PER_DAY;
    for (const id of wild) {
      const w = ctx.world.entities.get(id, C.Wild);
      const species = ctx.world.entities.get(id, C.Creature)?.species ?? 0;
      if (w === undefined || w.hungry || this.facts.dietOf(species) !== 'carnivore') continue;
      const age = ctx.tick - w.arrivedTick;
      if (age >= period && Math.floor(age / TICKS_PER_DAY) % PREDATOR_HUNGER_DAYS === 0) {
        ctx.world.entities.add(id, C.Wild, { ...w, hungry: true });
      }
    }
    // A loose summon keeps to its own day: no cap or lifetime sends it off (25 § Summons).
    const going = leavers(this.spawner, season, ctx.tick, this.unsummoned(wild), {
      get: (id) => {
        const creature = ctx.world.entities.get(id, C.Creature);
        const w = ctx.world.entities.get(id, C.Wild);
        return creature === undefined || w === undefined ? undefined : { species: creature.species, arrivedTick: w.arrivedTick };
      },
    });
    for (const id of going) {
      const w = ctx.world.entities.get(id, C.Wild);
      if (w === undefined || w.state === 'leave') continue;
      ctx.world.entities.add(id, C.Wild, { ...w, state: 'leave', stateUntil: ctx.tick });
    }
    this.births(ctx);
    this.breeding(ctx);
    this.products(ctx);
    this.dung(ctx);
    this.guano(ctx);
    this.hives.daily(ctx);
    this.recount();
  }

  private infestHost(ctx: TickContext): InfestHost {
    return {
      brain: this.brain, foraging: this.foraging, stream: () => ctx.world.rngFor(FAUNA_STREAM),
      spawn: (species, at) => this.spawnCreature(species, at), despawn: (c, id) => this.despawn(c, id),
      creatureCount: () => ctx.world.entities.with(C.Creature).length,
    };
  }

  /** `08` § Habits, `nest`: one nest in `oneIn` holds a trinket that was never the hall's: a ring of silver. */
  private newNest(ctx: TickContext, tree: TileIndex, oneIn: number): void {
    this.hoards.set(tree, this.hoards.get(tree) ?? []);
    if (oneIn <= 0 || ctx.world.rngFor(FAUNA_STREAM).int(1, oneIn) !== 1) return;
    const items = ctx.registry.table('items');
    const materials = ctx.registry.table('materials');
    if (!items.has(NEST_TRINKET) || !materials.has(NEST_TRINKET_MATERIAL)) return;
    const ring = ctx.spawn.item(items.index(NEST_TRINKET), materials.index(NEST_TRINKET_MATERIAL), tree, 1, 3);
    if (ring === 0) return;
    ctx.world.services.items?.setFlag(ring, ItemFlag.Forbidden, true);
    this.hoards.set(tree, [...(this.hoards.get(tree) ?? []), ring]);
  }

  /** Each nest tree and how many of its things still lie there. */
  private nests(): ReadonlyMap<TileIndex, number> {
    const entities = this.readers.entities;
    return new Map(Array.from(this.hoards, ([tree, items]) => [tree, items.filter((id) => {
      const p = entities.get(id, C.Position);
      return entities.has(id, C.Item) && p !== undefined && this.map.index(p.x, p.y, p.z) === tree;
    }).length]));
  }

  /** A nest tree is a tree no more: its hoard is anyone's again. */
  private spillHoards(ctx: TickContext): void {
    for (const [tree, items] of Array.from(this.hoards.entries()).sort((a, b) => a[0] - b[0])) {
      if (this.map.kindAt(tree) === TileKind.Tree) continue;
      this.hoards.delete(tree);
      for (const id of items) if (ctx.world.entities.has(id, C.Item)) ctx.world.services.items?.setFlag(id, ItemFlag.Forbidden, false);
    }
  }

  /**
   * `08` § Dung: every tame grazer assigned to a pasture drops one `dung` on its tile on the day whose
   * number plus its id is a multiple of `DUNG_DAYS` (no draw, no state). Content with no `dung` drops none.
   */
  private dung(ctx: TickContext): void {
    const items = ctx.registry.table<{ id: string }>('items');
    const materials = ctx.registry.table<{ id: string }>('materials');
    if (!items.has(DUNG_ITEM) || !materials.has(DUNG_ITEM)) return;
    const day = Math.floor(ctx.tick / TICKS_PER_DAY);
    const entities = ctx.world.entities;
    for (const id of entities.with(C.Tame)) {
      if ((day + id) % DUNG_DAYS !== 0) continue;
      const t = entities.get(id, C.Tame);
      const species = entities.get(id, C.Creature)?.species ?? 0;
      if (t === undefined || t.pastureId === 0 || this.facts.dietOf(species) !== 'grazer') continue;
      const at = this.tileOf(id);
      if (at < 0) continue;
      ctx.spawn.item(items.index(DUNG_ITEM), materials.index(DUNG_ITEM), at, 1, 1);
    }
  }

  /**
   * `08` § Bat roosts: on the day whose number plus a roost's index is a multiple of `ROOST_DAYS`, a
   * roost whose drop tile is discovered and still under its ceiling drops one `guano` there (no
   * draw). Content with no `guano` drops none.
   */
  private guano(ctx: TickContext): void {
    if (this.roosts.length === 0) return;
    const items = ctx.registry.table<{ id: string }>('items');
    const materials = ctx.registry.table<{ id: string }>('materials');
    if (!items.has(GUANO_ITEM) || !materials.has(GUANO_ITEM)) return;
    const day = Math.floor(ctx.tick / TICKS_PER_DAY);
    for (let k = 0; k < this.roosts.length; k += 1) {
      if ((day + k) % ROOST_DAYS !== 0) continue;
      const tile = this.roosts[k] as TileIndex;
      // An undiscovered roost drops nothing: guano does not pile up unseen in a sealed cavern.
      if (!this.map.hasFlag(tile, TileFlag.Discovered) || !roostCeilingOver(this.map, tile)) continue;
      ctx.spawn.item(items.index(GUANO_ITEM), materials.index(GUANO_ITEM), tile, 1, 1);
    }
  }

  /**
   * `08` § Bat roosts: the first time a fortress dwarf stands within `ROOST_NOTICE_RADIUS` of a
   * discovered roost's drop tile (checked each hour), `RoostFound` names the dwarf, once.
   */
  private noticeRoost(ctx: TickContext): void {
    if (this.roostFound || this.roosts.length === 0 || !this.readers.has('10')) return;
    const map = this.map;
    const found = this.roosts.filter((t) => map.validIndex(t) && map.hasFlag(t, TileFlag.Discovered));
    if (found.length === 0) return;
    const dwarves = this.readers.of<DwarvesReader>('10').list().slice().sort((a, b) => a - b);
    for (const id of dwarves) {
      const at = this.tileOf(id);
      if (at < 0) continue;
      for (const tile of found) {
        if (Math.max(Math.abs(map.xOf(at) - map.xOf(tile)), Math.abs(map.yOf(at) - map.yOf(tile)), Math.abs(map.zOf(at) - map.zOf(tile))) > ROOST_NOTICE_RADIUS) continue;
        this.roostFound = true;
        ctx.emit({ type: 'RoostFound', tile, dwarfId: id });
        return;
      }
    }
  }

  /**
   * `08` § Fliers: a bat flitting over a floor fouls it with one `guano` (content with no `guano` drops none).
   */
  private foul(ctx: TickContext, tile: TileIndex): void {
    const items = ctx.registry.table<{ id: string }>('items');
    const materials = ctx.registry.table<{ id: string }>('materials');
    if (!items.has(GUANO_ITEM) || !materials.has(GUANO_ITEM) || !this.map.validIndex(tile)) return;
    ctx.spawn.item(items.index(GUANO_ITEM), materials.index(GUANO_ITEM), tile, 1, 1);
  }

  /**
   * `08` § Fliers, colonies: the first hour a roost's drop tile is discovered and still under its ceiling,
   * its colony comes: for each species with a `creatures.md` § Roost colonies row of the roost's cavern,
   * `count` of them (one draw each) plus one for each `perPeril` steps of 18's schedule peril, hanging
   * in the open tile over the drop tile, whose level says which cavern it is. A roost is colonized once a game.
   */
  private colonize(ctx: TickContext): void {
    if (this.roosts.length === 0) return;
    const map = this.map;
    const peril = this.readers.has('18') ? this.readers.of<{ schedulePeril(): number }>('18').schedulePeril() : 0;
    for (let k = 0; k < this.roosts.length; k += 1) {
      if (this.colonized.has(k)) continue;
      const drop = this.roosts[k] as TileIndex;
      if (!map.validIndex(drop) || !map.hasFlag(drop, TileFlag.Discovered) || !roostCeilingOver(map, drop)) continue;
      this.colonized.add(k);
      // The cavern is the air the colony hangs in: a cavern's lowest floors lie just under its band.
      const z = map.zOf(drop) + 1;
      const tier = CAVERN_BAND.findIndex((band) => z >= band[0] && z <= band[1]) + 1;
      if (tier <= 0) continue;
      for (const group of roostColony(this.brain, ctx, k, drop, tier, peril, (species, at) => this.spawnCreature(species, at))) {
        for (const id of group.ids) ctx.emit({ type: 'AnimalSpawned', id, species: this.facts.idOf(group.species) });
      }
    }
  }

  /** A pregnancy that has come due: `litter` young beside the mother, `Tame` and juvenile, on her pasture. */
  private births(ctx: TickContext): void {
    const entities = ctx.world.entities;
    for (const id of entities.with(C.Tame)) {
      const t = entities.get(id, C.Tame);
      if (t === undefined || t.pregnantUntil === 0 || ctx.tick < t.pregnantUntil) continue;
      const creature = entities.get(id, C.Creature);
      // `08` § Breeding: one of the hall's in a cage bears her young when she is out of it.
      if (creature?.faction === 'fortress' && (creature.cagedIn ?? 0) !== 0) continue;
      entities.add(id, C.Tame, { ...t, pregnantUntil: 0 });
      const at = this.tileOf(id);
      const row = creature === undefined ? undefined : this.facts.row(creature.species);
      const breeding = row?.breeding;
      if (creature === undefined || breeding === undefined || creature.faction !== 'fortress') continue;
      const cap = this.breedingCaps.get(creature.species) ?? BREEDING_CAP_DEFAULT;
      let n = Math.min(this.rng.int(breeding.litter[0], breeding.litter[1]), Math.max(0, cap - this.countOf(creature.species, false)));
      // `08` § Breeding: a grazer's litter is no more than the pastures feed, but the one young her pregnancy counted.
      if (row?.diet === 'grazer') {
        const room = this.pastureRoom();
        n = Math.min(n, Math.max(1, room.fed - room.grazers - room.carried));
      }
      for (const tile of this.tilesAround(at, n)) {
        const young = ctx.world.services.spawn.creature(creature.species, tile, 'fortress', { sex: this.rng.int(0, 1) as 0 | 1 });
        entities.add(young, C.Tame, {
          ...arrivalTame('none'),
          juvenileUntil: ctx.tick + breeding.growDays * TICKS_PER_DAY,
          // `08` § Breeding: the young take their mother's pasture.
          pastureId: t.pastureId,
        });
        ctx.emit({ type: 'AnimalBorn', id: young, species: row?.id ?? '' });
      }
    }
  }

  /** `08` § Breeding: one roll per eligible female per day, under the species' breeding cap. */
  private breeding(ctx: TickContext): void {
    const entities = ctx.world.entities;
    // A caravan's beasts are their own people's: they neither mate with the hall's nor count to its caps.
    const tame = entities.with(C.Tame).filter((id) => entities.get(id, C.Creature)?.faction === 'fortress');
    const bySpecies = new Map<number, EntityId[]>();
    for (const id of tame) {
      const species = entities.get(id, C.Creature)?.species ?? 0;
      if (species === 0) continue;
      const list = bySpecies.get(species) ?? [];
      list.push(id);
      bySpecies.set(species, list);
    }
    // `08` § Breeding: grazers of every species share the pastures; none is conceived once they and
    // the young they carry are as many as all the pastures feed.
    let pastureRoom: number | null = null;
    for (const species of Array.from(bySpecies.keys()).sort((a, b) => a - b)) {
      const row = this.facts.row(species);
      const breeding = row?.breeding;
      // "chickens … hatch instead of the pregnancy rule"; mules do not breed.
      if (breeding === undefined || breeding.hatch === true) continue;
      const herd = bySpecies.get(species) as EntityId[];
      const cap = this.breedingCaps.get(species) ?? BREEDING_CAP_DEFAULT;
      if (herd.length + herd.filter((id) => (entities.get(id, C.Tame)?.pregnantUntil ?? 0) > 0).length >= cap) continue;
      const grazer = row?.diet === 'grazer';
      if (grazer && pastureRoom === null) {
        const room = this.pastureRoom();
        pastureRoom = pastureFull(room) ? 0 : room.fed - room.grazers - room.carried;
      }
      if (grazer && (pastureRoom ?? 0) <= 0) continue;
      const males = herd.filter((id) => entities.get(id, C.Creature)?.sex === 1 && isAdult(entities.get(id, C.Tame) as Tame, ctx.tick));
      if (males.length === 0) continue;
      let expected = herd.length + herd.filter((id) => (entities.get(id, C.Tame)?.pregnantUntil ?? 0) > 0).length;
      for (const id of herd) {
        if (expected >= cap) break;
        const t = entities.get(id, C.Tame);
        const creature = entities.get(id, C.Creature);
        if (t === undefined || creature === undefined || creature.sex !== 0) continue;
        if (t.noBreed || t.slaughter || t.pregnantUntil !== 0 || !isAdult(t, ctx.tick)) continue;
        const mate = males.find((m) => breedRadiusOk(this.tameHost, id, m, t.pastureId !== 0 && entities.get(m, C.Tame)?.pastureId === t.pastureId));
        if (mate === undefined) continue;
        if (grazer && (pastureRoom ?? 0) <= 0) break;
        if (!this.rng.chance(BREED_PERMILLE)) continue;
        entities.add(id, C.Tame, { ...t, pregnantUntil: ctx.tick + breeding.gestationDays * TICKS_PER_DAY });
        expected += 1;
        if (grazer && pastureRoom !== null) pastureRoom -= 1;
      }
    }
  }

  /** `08` § Products: milk, wool and the eggs a nest box holds, plus hatching. */
  private products(ctx: TickContext): void {
    const entities = ctx.world.entities;
    for (const id of entities.with(C.Tame)) {
      const t = entities.get(id, C.Tame);
      const creature = entities.get(id, C.Creature);
      const row = creature === undefined ? undefined : this.facts.row(creature.species);
      if (t === undefined || creature === undefined || row?.products === undefined) continue;
      // A caravan's beasts give their own people milk, and nobody milks, shears or hears of an egg from one in a crate.
      if (!isAdult(t, ctx.tick) || t.slaughter || creature.faction !== 'fortress' || (creature.cagedIn ?? 0) !== 0) continue;
      let current = t;
      for (const product of row.products) {
        // "milk: adult females of milking species"; eggs likewise.
        if (product.kind !== 'wool' && creature.sex !== 0) continue;
        const last = current.lastProductTick[product.kind] ?? 0;
        if (ctx.tick - last < product.intervalDays * TICKS_PER_DAY) continue;
        if (product.kind !== 'eggs' && this.ready.has(productKey(id, product.kind))) continue;
        if (product.kind === 'eggs') {
          if (!this.layEgg(ctx, id)) continue;
        }
        current = { ...current, lastProductTick: { ...current.lastProductTick, [product.kind]: ctx.tick } };
        entities.add(id, C.Tame, current);
        if (product.kind !== 'eggs') this.ready.set(productKey(id, product.kind), id);
        if (!this.announcedProducts.has(product.kind)) {
          this.announcedProducts.add(product.kind);
          ctx.emit({ type: 'ProductReady', id, product: product.kind });
        }
      }
    }
    this.hatch(ctx);
  }

  /** "eggs are laid in a `nest_box` building; if no nest box exists, nothing is laid". */
  private layEgg(ctx: TickContext, id: EntityId): boolean {
    const free = this.freeNestBox(ctx);
    if (free === 0) return false;
    const creature = ctx.world.entities.get(id, C.Creature);
    const tile = this.buildingTile(ctx, free);
    if (creature === undefined || tile < 0) return false;
    const item = ctx.registry.table('items');
    const materials = ctx.registry.table('materials');
    const material = materials.index(EGG_ITEM);
    const egg = ctx.spawn.item(item.index(EGG_ITEM), material, tile, 1, 1);
    if (egg === 0) return false;
    // An uncollected egg must stay available to hatch, not join generic stockpile hauling.
    ctx.world.services.items?.reserve(egg, 0);
    this.eggs.set(egg, { box: free, laidTick: ctx.tick, species: creature.species });
    return true;
  }

  /** "a nest box with an egg left for `HATCH_DAYS` hatches a chick if a rooster exists". */
  private hatch(ctx: TickContext): void {
    if (this.eggs.size === 0) return;
    const entities = ctx.world.entities;
    for (const egg of Array.from(this.eggs.keys()).sort((a, b) => a - b)) {
      const record = this.eggs.get(egg) as EggRecord;
      if (!entities.alive(egg)) {
        this.eggs.delete(egg);
        continue;
      }
      if (ctx.tick - record.laidTick < HATCH_DAYS * TICKS_PER_DAY) continue;
      const rooster = entities
        .with(C.Tame, C.Creature)
        .some((id) => entities.get(id, C.Creature)?.species === record.species && entities.get(id, C.Creature)?.faction === 'fortress' && entities.get(id, C.Creature)?.sex === 1 && isAdult(entities.get(id, C.Tame) as Tame, ctx.tick));
      if (!rooster) continue;
      if (this.countOf(record.species, false) >= (this.breedingCaps.get(record.species) ?? BREEDING_CAP_DEFAULT)) continue;
      const tile = this.buildingTile(ctx, record.box);
      this.eggs.delete(egg);
      ctx.world.services.items?.destroy(egg, 'hatched');
      if (tile < 0) continue;
      const row = this.facts.row(record.species);
      const chick = ctx.world.services.spawn.creature(record.species, tile, 'fortress', { sex: this.rng.int(0, 1) as 0 | 1 });
      entities.add(chick, C.Tame, {
        ...arrivalTame('none'),
        juvenileUntil: ctx.tick + (row?.breeding?.growDays ?? 0) * TICKS_PER_DAY,
      });
      ctx.emit({ type: 'AnimalBorn', id: chick, species: row?.id ?? '' });
    }
  }

  private freeNestBox(ctx: TickContext): EntityId {
    if (!ctx.readers.has('14')) return 0;
    const buildings = ctx.readers.of<BuildingsReader>('14');
    const taken = new Set<EntityId>();
    for (const key of Array.from(this.eggs.keys())) taken.add((this.eggs.get(key) as EggRecord).box);
    for (const id of buildings.byTag(NEST_BOX_TAG)) {
      if (buildings.get(id)?.state !== 'built' || taken.has(id)) continue;
      return id;
    }
    return 0;
  }

  private buildingTile(ctx: TickContext, id: EntityId): TileIndex {
    return ctx.readers.has('14') ? (ctx.readers.of<BuildingsReader>('14').get(id)?.origin ?? -1) : -1;
  }

  private tileOf(id: EntityId): TileIndex {
    const p = this.entities.get(id, C.Position);
    return p === undefined ? -1 : this.map.index(p.x, p.y, p.z);
  }

  /** Up to `n` walkable tiles beside `at`, the tile itself first. */
  private tilesAround(at: TileIndex, n: number): TileIndex[] {
    if (at < 0 || n <= 0) return [];
    const out: TileIndex[] = [at];
    for (const t of this.map.neighbors8(at)) {
      if (out.length >= n) break;
      if (this.readers.pathing.passable(t, 'walker')) out.push(t);
    }
    return out.slice(0, n);
  }

  private despawn(ctx: TickContext, id: EntityId): void {
    const creature = ctx.world.entities.get(id, C.Creature);
    if (creature === undefined) return;
    ctx.emit({ type: 'AnimalLeft', id, species: this.facts.idOf(creature.species) });
    // What it still holds goes with it (13 § Containers in play).
    if (this.readers.has('13') && this.readers.of<{ carriedItems(id: EntityId): EntityId[] }>('13').carriedItems(id).length > 0) removeLeavingEquipment(ctx.world, id);
    this.targets.delete(id);
    this.provoked.delete(id);
    ctx.world.entities.destroy(id);
  }

  // ---------- counts and the world around the animals ----------

  /**
   * `08` § Breeding: what every pasture feeds at full grass (its grass and its grazed soil that
   * regrows, `GRASS_PER_GRAZER` a grazer), the fortress's tame grazers, young included, and the
   * pregnant ones among them.
   * A caravan's animals are the caravan's.
   */
  private pastureRoom(): PastureRoom {
    let fed = 0;
    if (this.readers.has('14')) {
      const buildings = this.readers.of<BuildingsReader>('14');
      const plants = this.readers.has('07') ? this.readers.of<PlantsReader>('07') : null;
      const pastures = buildings.zonesOfType('pasture');
      const bare = new Set(pastures.length > 0 && plants !== null ? plants.bareSoil() : []);
      for (const id of pastures) fed += pastureGround(buildings.zone(id)?.tiles ?? [], plants, bare);
    }
    let grazers = 0;
    let carried = 0;
    for (const id of this.entities.with(C.Tame)) {
      const creature = this.entities.get(id, C.Creature);
      if (creature === undefined || creature.faction.startsWith('trader:') || this.facts.row(creature.species)?.diet !== 'grazer') continue;
      grazers += 1;
      if ((this.entities.get(id, C.Tame)?.pregnantUntil ?? 0) > 0) carried += 1;
    }
    return { fed, grazers, carried };
  }

  /** The rest marks worked out this tick (grass and assignments do not change within 08's tick). */
  private restMemo: { tick: number; bare: ReadonlySet<TileIndex>; zones: Map<EntityId, PastureRest>; tiles: Map<EntityId, ReadonlySet<TileIndex>> } = { tick: -1, bare: new Set(), zones: new Map(), tiles: new Map() };

  /**
   * `08` § Pastures and feeding, *Resting*: a grazer out of its pasture while the pasture rests passes
   * over the pasture's grass, so it regrows.
   */
  private leftToRest(animalId: EntityId, tile: TileIndex, tick: number): boolean {
    const zoneId = this.entities.get(animalId, C.Tame)?.pastureId ?? 0;
    if (zoneId === 0) return false;
    // Before the hall a starving grazer is not held out (tame.ts, *Resting*).
    if ((this.entities.get(animalId, C.Tame)?.condition ?? 0) >= CONDITION_MAX && this.tameHost.grazeGround() < 0) return false;
    const rest = this.pastureRest(zoneId, tick);
    if (!rest.resting) return false;
    let tiles = this.restMemo.tiles.get(zoneId);
    if (tiles === undefined) {
      tiles = new Set(this.readers.has('14') ? (this.readers.of<BuildingsReader>('14').zone(zoneId)?.tiles ?? []) : []);
      this.restMemo.tiles.set(zoneId, tiles);
    }
    return tiles.has(tile) && !tiles.has(pastureSide(this.tameHost, animalId));
  }

  /**
   * `08` § Pastures and feeding, *Resting*: pasture `zoneId`'s grass (with its grazing shrubs, as in its
   * capacity), its rest mark (`restMark` for the tame grazers assigned to it), and whether its grass is
   * under the mark. Worked out once a tick for each pasture.
   */
  private pastureRest(zoneId: EntityId, tick: number): PastureRest {
    if (this.restMemo.tick !== tick) {
      const plants = this.readers.has('07') ? this.readers.of<PlantsReader>('07') : null;
      this.restMemo = { tick, bare: new Set(plants === null ? [] : plants.bareSoil()), zones: new Map(), tiles: new Map() };
    }
    const known = this.restMemo.zones.get(zoneId);
    if (known !== undefined) return known;
    const rest = this.workOutRest(zoneId, this.restMemo.bare);
    this.restMemo.zones.set(zoneId, rest);
    return rest;
  }

  private workOutRest(zoneId: EntityId, bare: ReadonlySet<TileIndex>): PastureRest {
    const zone = zoneId === 0 || !this.readers.has('14') ? undefined : this.readers.of<BuildingsReader>('14').zone(zoneId);
    let rest: PastureRest = { grass: 0, mark: 0, resting: false };
    if (zone !== undefined && zone.type === PASTURE_ZONE) {
      const plants = this.readers.has('07') ? this.readers.of<PlantsReader>('07') : null;
      const feed = pastureGrass(zone.tiles, plants);
      const ground = plants === null ? 0 : zone.tiles.filter((t) => plants.hasGrass(t) || bare.has(t)).length;
      let grazers = 0;
      for (const id of this.entities.with(C.Tame)) {
        if (this.entities.get(id, C.Tame)?.pastureId !== zoneId) continue;
        if (this.facts.row(this.entities.get(id, C.Creature)?.species ?? 0)?.diet === 'grazer') grazers += 1;
      }
      const grass = feed.grass + feed.shrubs / SHRUB_GRAZE_WEIGHT;
      const mark = restMark(grazers, ground);
      // Nothing regrows outdoors in winter (06 season 3; 07 § Grass), so an outdoor pasture does not rest then: its grazers eat what is left.
      const winterOut = this.readers.calendar.season === 3 && zone.tiles.some((t) => this.map.hasFlag(t, TileFlag.Outdoor));
      rest = { grass: Math.floor(grass), mark, resting: !winterOut && grass < mark };
    }
    return rest;
  }

  /** The living of a species: the wild ones, or the hall's own tame ones (a caravan's are not the hall's). */
  private countOf(species: number, wild: boolean): number {
    let n = 0;
    for (const id of this.entities.with(C.Creature)) {
      const creature = this.entities.get(id, C.Creature);
      if (creature?.species !== species) continue;
      if (wild ? this.entities.has(id, C.Wild) : creature.faction === 'fortress' && this.entities.has(id, C.Tame)) n += 1;
    }
    return n;
  }

  private recount(): void {
    this.speciesCounts.clear();
    for (const id of this.entities.with(C.Creature)) {
      const species = this.entities.get(id, C.Creature)?.species ?? 0;
      if (species === 0) continue;
      const row = this.speciesCounts.get(species) ?? { wild: 0, tame: 0 };
      if (this.entities.has(id, C.Wild)) row.wild += 1;
      else if (this.entities.has(id, C.Tame)) row.tame += 1;
      this.speciesCounts.set(species, row);
    }
  }

  private dwarfTiles(): TileIndex[] {
    const out: TileIndex[] = [];
    for (const id of this.entities.with(C.Brain, C.Creature)) {
      const p = this.entities.get(id, C.Position);
      if (p !== undefined) out.push(this.map.index(p.x, p.y, p.z));
    }
    return out;
  }

  private breachedCaverns(): number[] {
    if (!this.readers.has('03')) return [];
    const terrain = this.readers.of<TerrainReader>('03');
    const out: number[] = [];
    for (let tier = 1; tier <= 3; tier += 1) if (terrain.cavernBreached(tier)) out.push(tier);
    return out;
  }

  /** The ledges of a cavern, floors of its band under its own air, cached for the day: nothing is laid in what the fortress dug at that depth (T-1821). */
  private cavernTiles(tier: number): TileIndex[] {
    const cached = this.cavernTileCache[tier];
    if (cached !== null && cached !== undefined) return cached;
    const out = CAVERN_BAND[tier - 1] === undefined ? [] : cavernLedges(this.map, this.readers.pathing, tier);
    this.cavernTileCache[tier] = out;
    return out;
  }

  private spawnCreature(species: number, at: TileIndex): EntityId {
    const world = this.world as WorldLike;
    const id = world.services.spawn.creature(species, at, 'wild');
    // T-540: a heavy sleeper or not, once, from its id (no stream moves).
    const w = world.entities.get(id, C.Wild);
    if (w !== undefined && isHeavySleeperId(id)) world.entities.add(id, C.Wild, { ...w, heavySleeper: true });
    return id;
  }

  private hasKennel(): boolean {
    if (!this.readers.has('14')) return false;
    const buildings = this.readers.of<BuildingsReader>('14');
    return buildings.byType(KENNEL_WORKSHOP).some((id) => buildings.get(id)?.state === 'built');
  }

  /**
   * § Training and taming (T-1538): the tile a caged creature's cage is worked at: a built cage's own, else
   * where its item lies. -1 while a loose one is forbidden or in a hauler's arms; null for a creature in no
   * cage, or in a trader's.
   */
  private cageTile(creatureId: EntityId): TileIndex | null {
    const creature = this.entities.get(creatureId, C.Creature);
    const cageId = creature?.cagedIn ?? 0;
    const cage = this.entities.get(cageId, C.Item);
    if (creature === undefined || cage === undefined || this.merchants(creature, cage)) return null;
    if ((cage.flags & ItemFlag.Installed) !== 0) {
      for (const id of this.entities.with(C.Building)) {
        const b = this.entities.get(id, C.Building);
        if (b?.itemId === cageId) return b.origin;
      }
      return -1;
    }
    if (cage.carriedBy !== 0 || (cage.flags & ItemFlag.Forbidden) !== 0) return -1;
    return this.tileOf(cageId);
  }

  /** Whether a caged creature is a caravan's. */
  private merchants(creature: { readonly faction: string } | undefined, cage: { readonly flags: number } | undefined): boolean {
    return creature?.faction.startsWith('trader:') === true || ((cage?.flags ?? 0) & ItemFlag.Merchant) !== 0;
  }

  /** Where a caged creature's cage is, forbidden, at the depot or not; -1 when it is nowhere. */
  private shutInTile(id: EntityId): TileIndex {
    const at = this.cageTile(id) ?? -1;
    return at >= 0 || !this.readers.has('13') ? at : this.readers.of<ItemsReader>('13').tileOf((this.entities.get(id, C.Creature)?.cagedIn ?? 0) as EntityId);
  }

  /** § Cages, *Sold*: the depot a caravan is at or comes to, with the tile its goods are laid at; null with none. */
  private saleDepot(): { readonly depotId: EntityId; readonly tile: TileIndex } | null {
    if (!this.readers.has('20') || !this.readers.has('14')) return null;
    const caravan = this.readers.of<TradeReader>('20').activeCaravan();
    const depotId = caravan?.depotId ?? 0;
    if (caravan === null || !SALE_STATES.includes(caravan.state)) return null;
    const buildings = this.readers.of<BuildingsReader>('14');
    return buildings.depots().includes(depotId) ? { depotId, tile: buildings.holderTile(depotId) } : null;
  }

  /** § Cages: where a tame animal's cage is opened to let it out; null when it stays in. */
  private letOutTile(id: EntityId, pasture: () => EntityId): TileIndex | null {
    const creature = this.entities.get(id, C.Creature);
    const t = this.entities.get(id, C.Tame);
    const cage = this.entities.get(creature?.cagedIn ?? 0, C.Item);
    if (creature === undefined || t === undefined || cage === undefined || creature.faction !== 'fortress') return null;
    // A beast that eats no grass can be given no pasture: it comes out once its crate lies among the hall's own goods.
    const loose = (cage.flags & (ItemFlag.Installed | ItemFlag.AtDepot)) === 0;
    // *Sold*: it waits in its cage while there are merchants to sell it to, and no longer.
    if (t.forSale === true && this.saleDepot() !== null) return null;
    if (t.forSale === undefined && t.pastureId === 0 && !t.slaughter && (!loose || this.facts.dietOf(creature.species) === 'grazer')
      && ((cage.flags & ItemFlag.Installed) !== 0 || this.pastureFor(id, pasture) === 0)) return null;
    const at = this.cageTile(id);
    if (at === null || at >= 0 || cage.carriedBy !== 0 || (cage.flags & ItemFlag.Forbidden) !== 0) return at;
    // Bought, it still stands in the depot: it is opened there.
    return this.readers.has('13') ? this.readers.of<ItemsReader>('13').tileOf(creature.cagedIn as EntityId) : -1;
  }

  /** § Cages, *Let out*: the pasture for a grazer in a crate that was given none, the one whose grass feeds the most grazers more than are assigned to it; 0 for no grazer and when none has room. */
  private pastureFor(id: EntityId, pasture: () => EntityId = () => this.roomiestPasture()): EntityId {
    return this.facts.dietOf(this.entities.get(id, C.Creature)?.species ?? 0) === 'grazer' ? pasture() : 0;
  }

  private roomiestPasture(): EntityId {
    if (!this.readers.has('14')) return 0;
    const buildings = this.readers.of<BuildingsReader>('14');
    const plants = this.readers.has('07') ? this.readers.of<PlantsReader>('07') : null;
    let best = 0;
    let most = 0;
    for (const zoneId of buildings.zonesOfType(PASTURE_ZONE)) {
      const on = this.entities.with(C.Tame).filter((a) => this.entities.get(a, C.Tame)?.pastureId === zoneId && this.facts.dietOf(this.entities.get(a, C.Creature)?.species ?? 0) === 'grazer').length;
      const room = pastureGrass(buildings.zone(zoneId)?.tiles ?? [], plants).supported - on;
      if (room > most) { best = zoneId; most = room; }
    }
    return best;
  }

  /** Opens a cage: the creature steps out beside it, or on its tile with no floor free there, and the cage stays, empty. False when there is no floor for it. */
  private openCage(cageId: EntityId, occupantId: EntityId): boolean {
    const entities = this.entities;
    let originTile = entities.get(cageId, C.Building)?.origin ?? -1;
    if (originTile < 0) originTile = this.tileOf(cageId);
    if (originTile < 0) originTile = entities.with(C.Building).map((id) => entities.get(id, C.Building)).find((b) => b?.itemId === cageId)?.origin ?? -1;
    if (originTile < 0 && this.readers.has('13')) originTile = this.readers.of<ItemsReader>('13').tileOf(cageId);
    if (originTile < 0) return false;
    const stands = (n: TileIndex): boolean => this.readers.pathing.passable(n, 'walker') && this.map.kindAt(n) === TileKind.Floor;
    const releaseTile = this.map.neighbors(originTile).find(stands) ?? (stands(originTile) ? originTile : -1);
    if (releaseTile < 0) return false;
    const services = this.world?.services;
    services?.movement?.teleport(occupantId, releaseTile);
    services?.items?.setOccupant?.(cageId, 0);
    for (const bId of entities.with(C.Building)) {
      const bld = entities.get(bId, C.Building);
      if (bld === undefined || (bId !== cageId && bld.itemId !== cageId && bld.settings['occupantId'] !== occupantId)) continue;
      entities.add(bId, C.Building, { ...bld, settings: { ...bld.settings, occupantId: 0 } });
      if (bld.itemId && bld.itemId !== cageId) services?.items?.setOccupant?.(bld.itemId, 0);
    }
    const creature = entities.get(occupantId, C.Creature);
    if (creature !== undefined) entities.add(occupantId, C.Creature, { ...creature, cagedIn: 0 });
    const tame = entities.get(occupantId, C.Tame);
    if (tame?.forSale === false) entities.add(occupantId, C.Tame, unmarkSale(tame));
    const idx = this.caged.findIndex(([c, cr]) => c === cageId || cr === occupantId);
    if (idx >= 0) this.caged.splice(idx, 1);
    return true;
  }

  /** 14 § Special buildings: the cage of a creature that died in it holds nobody, however it died. */
  private emptyCageOf(dead: EntityId, ctx: TickContext): void {
    if (!this.readers.has('13')) return;
    const cage = (this.readers.of<ItemsReader>('13').occupiedCages()).find((id) => ctx.world.entities.get(id, C.Item)?.occupantId === dead);
    if (cage === undefined) return;
    ctx.world.services.items?.setOccupant?.(cage, 0);
    for (const id of ctx.world.entities.with(C.Building)) {
      const b = ctx.world.entities.get(id, C.Building);
      if (b?.settings['occupantId'] === dead) ctx.world.entities.add(id, C.Building, { ...b, settings: { ...b.settings, occupantId: 0 } });
    }
  }

  private findOccupant(cageId: EntityId): EntityId {
    const item = this.entities.get(cageId, C.Item);
    if (item?.occupantId) return item.occupantId;
    const pair = this.caged.find(([c]) => c === cageId);
    if (pair) return pair[1];
    if (this.readers.has('14')) {
      const b = this.readers.of<BuildingsReader>('14').get(cageId);
      if (b) {
        if (typeof b.settings['occupantId'] === 'number' && b.settings['occupantId'] > 0) {
          return b.settings['occupantId'];
        }
        if (b.itemId) {
          const linked = this.entities.get(b.itemId, C.Item);
          if (linked?.occupantId) return linked.occupantId;
        }
      }
    }
    for (const crId of this.entities.with(C.Creature)) {
      if (this.entities.get(crId, C.Creature)?.cagedIn === cageId) return crId;
    }
    return 0;
  }

  // ---------- events and commands ----------

  /** An animal that was to go with a dwarf, a squad or a chain post that is no more goes with nobody, and may be given another (or to the butcher). A summon has one master only. */
  private letGo(ctx: TickContext, master: EntityId): void {
    for (const id of ctx.world.entities.with(C.Tame)) {
      const tame = ctx.world.entities.get(id, C.Tame);
      if (tame?.assignedTo === master && !ctx.world.entities.has(id, C.Summoned)) ctx.world.entities.add(id, C.Tame, { ...tame, assignedTo: 0 });
    }
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    // T-446: the fortress's extent changes with its buildings and zones.
    if (event.type === 'BuildingCompleted' || event.type === 'BuildingRemoved' || event.type === 'ZoneChanged') this.fortressNear = null;
    if (event.type === 'TilesChanged') {
      if (this.hoards.size > 0) this.spillHoards(ctx);
      this.works.tilesChanged(this.brain, ctx, (event['tiles'] as readonly TileIndex[] | undefined) ?? []);
      // 07 has written its change to these tiles (a grazed tile cleared, or later regrown): their claims end.
      if (this.grazeEmitted.length > 0) {
        const changed = new Set((event['tiles'] as readonly TileIndex[] | undefined) ?? []);
        const kept = this.grazeEmitted.filter((tile) => !changed.has(tile));
        this.grazeEmitted.length = 0;
        this.grazeEmitted.push(...kept);
      }
      return;
    }
    if (event.type === 'Blasted') {
      this.herds.blast(this.brain, ctx, event['tile'] as TileIndex);
      return;
    }
    if (event.type === 'CreatureCaged') {
      const creatureId = event['creatureId'] as EntityId;
      const cageId = event['cageItemId'] as EntityId;
      if (typeof creatureId === 'number' && typeof cageId === 'number') {
        if (!this.caged.some(([c, cr]) => c === cageId && cr === creatureId)) {
          this.caged.push([cageId, creatureId]);
        }
        const wild = ctx.world.entities.get(creatureId, C.Wild);
        if (wild?.forage !== undefined) {
          // § Habits: caught, it drops what it was carrying off, on the cage's tile.
          const next = { ...wild };
          this.foraging.giveUp(ctx, this.brain, creatureId, next, ctx.readers.has('13') ? ctx.readers.of<ItemsReader>('13').tileOf(cageId) : -1);
          ctx.world.entities.add(creatureId, C.Wild, next);
        }
        const creature = ctx.world.entities.get(creatureId, C.Creature);
        if (creature?.faction === 'wild' && !ctx.world.entities.has(creatureId, C.Summoned)) this.bestiary.learn(this.spawner, creature.species, 'caged', ctx.tick, (e) => ctx.emit(e));
      }
      return;
    }
    // `08` § Bestiary: a taming, the first corpse of a species butchered, and a great beast's first warning.
    if (event.type === 'ThreatWarning') {
      if (typeof event['species'] === 'string') this.bestiary.learn(this.spawner, this.facts.indexOf(event['species']), 'seen', ctx.tick, (e) => ctx.emit(e));
      return;
    }
    if (event.type === 'AnimalTamed') {
      this.bestiary.learn(this.spawner, ctx.world.entities.get(event['id'] as EntityId, C.Creature)?.species ?? 0, 'tamed', ctx.tick, (e) => ctx.emit(e));
      return;
    }
    if (event.type === 'ButcheryDone') {
      this.bestiary.learn(this.spawner, this.facts.indexOf(String(event['species'])), 'given', ctx.tick, (e) => ctx.emit(e));
      return;
    }
    if (event.type === 'ZoneChanged' && event['zoneType'] === PASTURE_ZONE && event['change'] === 'removed') {
      const zoneId = event['zoneId'] as EntityId;
      for (const id of ctx.world.entities.with(C.Tame)) {
        const t = ctx.world.entities.get(id, C.Tame);
        if (t?.pastureId === zoneId) ctx.world.entities.add(id, C.Tame, { ...t, pastureId: 0 });
      }
      this.brokeOutAnnounced.delete(zoneId);
      return;
    }
    if (event.type === 'BuildingCompleted') {
      const id = event['id'] as EntityId;
      if (this.readers.has('14') && this.readers.of<BuildingsReader>('14').byTag(NEST_BOX_TAG).includes(id) && !this.nestBoxes.includes(id)) {
        this.nestBoxes.push(id);
        this.nestBoxes.sort((a, b) => a - b);
      }
      this.hives.built(id);
      return;
    }
    if (event.type === 'CaravanArrived' || event.type === 'ImmigrantsArrived') {
      this.signals.strangers(this.brain, ctx, { who: event.type === 'CaravanArrived' ? 'caravan' : 'migrants', ...(typeof event['civ'] === 'string' ? { civ: event['civ'] } : {}) });
      return;
    }
    if (event.type === 'HourPassed') {
      this.hourlyDue = true;
      return;
    }
    if (event.type === 'ThreatNearby') {
      const animalId = event['id'] as EntityId;
      const hostileId = event['hostileId'] as EntityId;
      const tame = ctx.world.entities.get(animalId, C.Tame);
      if (tame?.trained === 'war') {
        this.targets.set(animalId, hostileId);
        (this.world as WorldLike).services.combat?.setTarget(animalId, hostileId);
      }
      return;
    }
    if (event.type === 'DayPassed') {
      this.dailyDue = true;
      // A squad that was disbanded has no event of its own.
      for (const id of new Set(ctx.world.entities.with(C.Tame).map((a) => ctx.world.entities.get(a, C.Tame)?.assignedTo ?? 0))) if (id !== 0 && !ctx.world.entities.alive(id)) this.letGo(ctx, id);
      return;
    }
    if (event.type === 'SeasonChanged') {
      this.seasonDue = true;
      return;
    }
    if (event.type === 'BuildingRemoved') {
      // A nest box that goes takes its egg's hatching with it, and leaves the egg to ordinary hauling.
      const removed = event['id'] as EntityId;
      this.letGo(ctx, removed);
      for (const egg of Array.from(this.eggs.keys())) {
        if (this.eggs.get(egg)?.box !== removed) continue;
        this.eggs.delete(egg);
        if (ctx.world.entities.alive(egg)) ctx.world.services.items?.release(egg);
      }
      const at = this.nestBoxes.indexOf(removed);
      if (at >= 0) this.nestBoxes.splice(at, 1);
      this.hives.removed(removed, ctx);
      return;
    }
    if (event.type === 'ItemDestroyed') {
      // A cage that burnt (13 let its creature out): nobody is tamed at it, and it holds nobody.
      const gone = event['id'] as EntityId;
      this.pendingTame.delete(gone);
      const at = this.caged.findIndex(([cage]) => cage === gone);
      if (at >= 0) this.caged.splice(at, 1);
      return;
    }
    if (event.type === 'CorpseCreated') {
      const creatureId = event['creatureId'] as EntityId, itemId = event['itemId'] as EntityId;
      for (const animalId of ctx.world.entities.with(C.Wild)) {
        const wild = ctx.world.entities.get(animalId, C.Wild);
        if (wild === undefined || wild.pendingMeal !== creatureId) continue;
        const next = { ...wild };
        delete next.pendingMeal;
        if (ctx.world.entities.has(itemId, C.Corpse)) {
          next.mealId = itemId;
          const target = this.brain.targetOf?.(animalId) ?? 0;
          const defending = wild.state === 'attack' && wild.defendFrom !== undefined && ctx.world.entities.alive(target);
          if (!defending && wild.state !== 'flee' && wild.state !== 'leave') {
            next.state = 'eat'; next.stateUntil = 0;
            delete next.defendFrom; delete next.unseenSince;
            this.brain.setTarget(animalId, 0); ctx.world.services.movement?.stopWalking(animalId);
          }
        }
        ctx.world.entities.add(animalId, C.Wild, next);
      }
      return;
    }
    if (event.type === 'CreatureDied') {
      const id = event['id'] as EntityId;
      this.verminDied(event, id, ctx);
      this.hart.died(id, (event['tile'] as TileIndex | undefined) ?? -1, ctx);
      if (event['faction'] === 'wild' && !ctx.world.entities.has(id, C.Summoned) && this.byTheHall(Number(event['killerId'] ?? 0) as EntityId)) {
        this.bestiary.learn(this.spawner, Number(event['species'] ?? 0), 'killed', ctx.tick, (e) => ctx.emit(e));
      }
      for (const animalId of ctx.world.entities.with(C.Tame)) {
        const tame = ctx.world.entities.get(animalId, C.Tame);
        if (tame !== undefined && tame.petOf === id) ctx.world.entities.add(animalId, C.Tame, { ...tame, petOf: 0 });
      }
      this.letGo(ctx, id);
      // "Predators … stop hunting after a kill" (08 § Wild behavior): the pack shares the kill.
      const killer = (event['killerId'] ?? 0) as EntityId;
      if (killer !== 0) markKill(this.brainOf(killer), killer, id);
      const killerWild = killer === 0 ? undefined : ctx.world.entities.get(killer, C.Wild);
      if (killerWild?.hungry === true) {
        for (const member of [killer, ...packOf(this.brain, killer)]) {
          const w = ctx.world.entities.get(member, C.Wild);
          if (w?.hungry !== true) continue;
          // A crag eagle's dives are counted unfed (08 § Fliers): a kill starts the count again (T-1475).
          const full = { ...w, hungry: false };
          delete full.swoops;
          ctx.world.entities.add(member, C.Wild, full);
          // A fed hunting attack must not become a territorial defence on its next think.
          // Keep genuine defending attacks; only the hunt's quarry and path end here.
          if (w.state === 'hunt' || (w.state === 'attack' && w.defendFrom === undefined)) {
            this.brain.setTarget(member, 0);
            ctx.world.services.movement?.stopWalking(member);
          }
        }
        const fed = ctx.world.entities.get(killer, C.Wild);
        // T-1623: one that has lost its nerve does not come back for a dwarf's body.
        const shy = fed?.nerveLost !== undefined && event['faction'] === 'fortress' && event['species'] === this.facts.indexOf('dwarf');
        if (fed !== undefined && !shy && ctx.world.services.items !== null) {
          ctx.world.entities.add(killer, C.Wild, { ...fed, pendingMeal: id });
        }
      }
      this.targets.delete(id);
      this.provoked.delete(id);
      this.starvingSince.delete(id);
      this.starvingAnnounced.delete(id);
      this.lastTameThink.delete(id);
      for (const key of Array.from(this.ready.keys())) if (this.ready.get(key) === id) this.ready.delete(key);
      for (let i = this.caged.length - 1; i >= 0; i--) {
        const entry = this.caged[i];
        if (entry !== undefined && (entry[0] === id || entry[1] === id)) {
          this.caged.splice(i, 1);
        }
      }
      this.pendingTrain.delete(id);
      for (const [cageId, creatureId] of Array.from(this.pendingTame.entries())) {
        if (cageId === id || creatureId === id) this.pendingTame.delete(cageId);
      }
      this.emptyCageOf(id, ctx);
      if (ctx.world.entities.alive(id) && (ctx.world.entities.has(id, C.Tame) || ctx.world.entities.has(id, C.Wild))) {
        ctx.world.entities.destroy(id);
      }
      return;
    }
    if (event.type === 'AttackResolved') {
      // "for `neutral`, anything that attacked it" (16 emits this from M6 on).
      const target = event['targetId'];
      const attacker = event['attackerId'];
      if (typeof target === 'number' && typeof attacker === 'number' && ctx.world.entities.alive(target)) {
        this.provoked.set(target, attacker);
        // 16 § Ranged resolution: a missile gone astray startles a tame herd, and gives it no foe.
        this.herds.struck(this.brain, ctx, target, attacker, wentAstray(ctx.world.entities, event) ? 0 : attacker);
        const brain = this.brainOf(target);
        const wild = ctx.world.entities.get(target, C.Wild);
        if (wild !== undefined && !this.herds.has(target)) {
          // T-535: an animal struck (hit) in its sleep wakes; T-540: a miss, parry or block on
          // it is the loudest noise short of a hit and wakes it the same way on a roll; T-538: an
          // aggressive animal struck awake strikes back (08 § Wild behavior, `sleep` and *Struck*).
          const woke = wild.state !== 'sleep' || event['outcome'] === 'hit' || hearsNoise(brain, wild, NOISE_MISS_PERMILLE, 0);
          // 08 § Fliers: a flier struck flees or dives at the striker in place of the walkers' rules.
          const flier = isFlier(brain, target);
          const next = !woke ? wild
            : flier ? flierStruck(brain, ctx, target, wild, attacker)
              : wild.state === 'sleep' ? wakeStruck(brain, ctx, target, wild, attacker) : strikeBack(brain, ctx, target, wild, attacker);
          if (next !== wild) ctx.world.entities.add(target, C.Wild, next);
          if (flier) dropIfDown(brain, ctx, target);
        }
        // 08 § Wild behavior, *Loses its nerve* (T-1623), before a flier's dive ends with the blow.
        if (event['outcome'] === 'hit' && (Number(event['amount']) || 0) > 0) {
          markBlood(this.brainOf(attacker), ctx, attacker, target);
          drewBlood(this.brainOf(attacker), ctx, attacker, target);
        }
        // 08 § Fliers: a dive ends at its first blow that lands.
        const diver = ctx.world.entities.get(attacker, C.Wild);
        if (diver !== undefined && event['outcome'] === 'hit' && isFlier(this.brain, attacker)) {
          const landed = flierLanded(this.brainOf(attacker), ctx, attacker, diver, (Number(event['amount']) || 0) > 0);
          if (landed !== diver) ctx.world.entities.add(attacker, C.Wild, landed);
        }
      }
      // T-540: a fight wakes the sleepers near it on a roll, falling with distance.
      if (typeof target === 'number' && typeof attacker === 'number') {
        const at = tileOf(this.brain, target);
        const where = at >= 0 ? at : tileOf(this.brain, attacker);
        for (const [sleeper, next] of fightNoise(this.brain, ctx, where, NOISE_FIGHT_PERMILLE, [target, attacker], attacker)) {
          ctx.world.entities.add(sleeper, C.Wild, next);
        }
      }
    }
  }

  override applyCommand(cmd: Command, ctx: TickContext): CommandResult {
    // 25 § Summons: a summon is never slaughtered, named, assigned, pastured or trained.
    const subject = cmd['animalId'];
    if (typeof subject === 'number' && ctx.world.entities.has(subject, C.Summoned)) return reject('not_found');
    if (cmd.type === 'SetBreedingCap') {
      const raw = cmd['species'];
      const species = typeof raw === 'string' ? this.facts.indexOf(raw) : typeof raw === 'number' ? raw : 0;
      if (species === 0 || this.facts.row(species) === undefined) return reject('not_found');
      const cap = cmd['cap'];
      if (typeof cap !== 'number' || !Number.isInteger(cap) || cap < 0 || cap > 100) return reject('out_of_range');
      this.breedingCaps.set(species, cap);
      return OK;
    }
    if (cmd.type === 'TrainAnimal') {
      const animalId = cmd['animalId'];
      const t = typeof animalId === 'number' ? ctx.world.entities.get(animalId, C.Tame) : undefined;
      if (t === undefined || typeof animalId !== 'number') return reject('not_tame');
      // T-1156: only the fortress's own animal, out of a cage, comes to the kennel: a caravan's caged
      // dog held a trainer at the kennel for days.
      const owner = ctx.world.entities.get(animalId, C.Creature);
      if (owner === undefined || owner.faction !== 'fortress' || owner.cagedIn) return reject('not_tame');
      const kind = cmd['kind'];
      if (kind !== 'war' && kind !== 'hunting') return reject('precondition_failed');
      const species = ctx.world.entities.get(animalId, C.Creature)?.species ?? 0;
      if (!this.facts.isTrainable(species, kind)) return reject('not_trainable');
      if (!this.hasKennel()) return reject('no_kennel');
      this.pendingTrain.set(animalId, kind);
      return OK;
    }
    if (cmd.type === 'TameCaged') {
      const cageId = cmd['cageId'];
      if (typeof cageId !== 'number') return reject('not_found');
      const occupantId = this.findOccupant(cageId);
      if (occupantId === 0 || !ctx.world.entities.alive(occupantId)) return reject('not_found');
      const creature = ctx.world.entities.get(occupantId, C.Creature);
      if (creature === undefined || ctx.world.entities.has(occupantId, C.Summoned)) return reject('not_found');
      if (!creature.cagedIn) return reject('not_found');
      if (!this.facts.isTameable(creature.species) || this.cageTile(occupantId) === null) return reject('precondition_failed');
      if (!this.hasKennel()) return reject('no_kennel');
      this.pendingTame.set(cageId, occupantId);
      return OK;
    }
    if (cmd.type === 'ReleaseCaged') {
      const cageId = cmd['cageId'];
      if (typeof cageId !== 'number') return reject('not_found');
      const occupantId = this.findOccupant(cageId);
      if (occupantId === 0 || !ctx.world.entities.alive(occupantId)) return reject('precondition_failed');
      // 20 § Party: what the merchants brought in a cage is theirs until it is bought.
      if (this.merchants(ctx.world.entities.get(occupantId, C.Creature), ctx.world.entities.get(cageId, C.Item))) return reject('not_found');
      if (!this.openCage(cageId, occupantId)) return reject('precondition_failed');
      this.pendingTame.delete(cageId);
      return OK;
    }

    const animalId = cmd['animalId'];
    const t = typeof animalId === 'number' ? ctx.world.entities.get(animalId, C.Tame) : undefined;
    // The hall gives orders for its own beasts, not for a caravan's.
    if (t === undefined || typeof animalId !== 'number' || ctx.world.entities.get(animalId, C.Creature)?.faction !== 'fortress') return reject('not_tame');
    const write = (next: Partial<Tame>): CommandResult => {
      ctx.world.entities.add(animalId, C.Tame, { ...t, ...next });
      return OK;
    };
    if (cmd.type === 'AssignPasture') {
      // "tame grazer; zone is a pasture".
      const species = ctx.world.entities.get(animalId, C.Creature)?.species ?? 0;
      if (this.facts.dietOf(species) !== 'grazer') return reject('not_grazer');
      const zoneId = cmd['zoneId'];
      if (zoneId === 0) return write({ pastureId: 0 });
      if (typeof zoneId !== 'number') return reject('not_found');
      const zone = this.readers.has('14') ? this.readers.of<BuildingsReader>('14').zone(zoneId) : undefined;
      if (zone === undefined || zone.type !== PASTURE_ZONE) return reject('not_found');
      return write({ pastureId: zoneId });
    }
    if (cmd.type === 'MarkSlaughter') {
      // "tame; not assigned as war or hunting animal": one that was trained and goes with nobody may be.
      if (t.assignedTo !== 0) return reject('assigned');
      ctx.world.entities.add(animalId, C.Tame, { ...unmarkSale(t), slaughter: true, pastureId: 0 });
      return OK;
    }
    if (cmd.type === 'UnmarkSlaughter') {
      write({ slaughter: false });
      this.dropOrders(ctx);
      return OK;
    }
    if (cmd.type === 'SellAnimal') {
      const on = cmd['on'];
      if (typeof on !== 'boolean') return reject('bad_setting');
      const owner = ctx.world.entities.get(animalId, C.Creature);
      if (owner === undefined) return reject('not_tame');
      if (!on) {
        if (owner.cagedIn && t.forSale !== undefined) return write({ forSale: false });
        ctx.world.entities.add(animalId, C.Tame, unmarkSale(t));
        this.dropOrders(ctx);
        return OK;
      }
      if (t.petOf !== 0 || t.assignedTo !== 0) return reject('assigned');
      if (owner.cagedIn && t.forSale === undefined) return reject('precondition_failed');
      write({ forSale: true, slaughter: false });
      this.dropOrders(ctx);
      return OK;
    }
    if (cmd.type === 'AssignAnimal') {
      const dwarfId = cmd['dwarfId'];
      if (t.trained === 'none' && this.facts.idOf(ctx.world.entities.get(animalId, C.Creature)?.species ?? 0) !== 'dog') return reject('not_trainable');
      const chainId = cmd['chainId'];
      const squadId = cmd['squadId'];
      const target = typeof chainId === 'number' ? chainId : typeof squadId === 'number' ? squadId : dwarfId;
      if (target === 0) return write({ assignedTo: 0 });
      if (typeof target !== 'number') return reject('not_found');
      if (typeof chainId === 'number') {
        if (!this.readers.has('14') || !this.readers.of<BuildingsReader>('14').byTag('chain').includes(chainId)) return reject('not_found');
      } else if (typeof squadId === 'number') {
        if (!this.readers.has('16') || this.readers.of<{ squad(id: EntityId): unknown }>('16').squad(squadId) === undefined) return reject('not_found');
      } else if (!ctx.world.entities.has(target, C.Brain)) return reject('not_found');
      // Somebody's own now, it is neither for the butcher nor for sale.
      ctx.world.entities.add(animalId, C.Tame, { ...unmarkSale(t), assignedTo: target, slaughter: false });
      this.dropOrders(ctx);
      return OK;
    }
    if (cmd.type === 'NameAnimal') {
      const name = cmd['name'];
      if (typeof name !== 'string' || name.length < 1 || name.length > ANIMAL_NAME_MAX) return reject('bad_name');
      const creature = ctx.world.entities.get(animalId, C.Creature);
      if (creature === undefined) return reject('not_found');
      ctx.world.entities.add(animalId, C.Creature, { ...creature, name });
      return OK;
    }
    return reject('not_found');
  }


  // ---------- the reader ----------

  /**
   * `08` § Vermin, Ratters: vermin has died: `VerminKilled` with who did it. One in `RATTER_GIFT_ONE_IN`
   * a pet kills is a gift: it lies on its dwarf's bed, when the dwarf has one.
   */
  private verminDied(event: GameEvent, id: EntityId, ctx: TickContext): void {
    const species = this.entities.get(id, C.Creature)?.species ?? Number(event['species'] ?? 0);
    if (!this.facts.isVermin(species)) return;
    const by = Number(event['killerId'] ?? 0) as EntityId;
    const owner = by === 0 ? 0 : this.entities.get(by, C.Tame)?.petOf ?? 0;
    const hasBed = owner !== 0 && this.readers.has('14') && this.readers.of<BuildingsReader>('14').bedroomOf(owner) !== 0;
    const gift = hasBed && this.facts.isRatter(this.entities.get(by, C.Creature)?.species ?? 0) && ctx.world.rngFor(FAUNA_STREAM).int(1, RATTER_GIFT_ONE_IN) === 1;
    ctx.emit({ type: 'VerminKilled', species: this.facts.idOf(species), by, ...(gift ? { gift: owner } : {}) });
  }

  /** `08` § Bestiary: whether a kill is the hall's: by one of its own, or in a trap it set. */
  private byTheHall(killer: EntityId): boolean {
    if (killer === 0) return false;
    if (this.entities.get(killer, C.Creature)?.faction === 'fortress') return true;
    const mode = this.readers.has('19') ? this.readers.of<{ trapMode(id: EntityId): string | null }>('19').trapMode(killer) : null;
    return mode !== null && mode !== 'anyone';
  }

  private get bestiary(): Bestiary {
    if (this.bestiaryRef === null) throw new Error('08 animals: bestiary before init');
    return this.bestiaryRef;
  }

  /** The ids that are no summon; the list itself when the game has none. */
  private unsummoned(ids: EntityId[]): EntityId[] {
    if (this.entities.store(C.Summoned).size === 0) return ids;
    return ids.filter((id) => !this.entities.has(id, C.Summoned));
  }

  private makeReader(): AnimalsReader {
    const facts = this.facts;
    const asSpecies = (s: number | string): number => (typeof s === 'number' ? s : facts.indexOf(s));
    return {
      isWild: (id) => this.entities.has(id, C.Wild),
      isTame: (id) => this.entities.has(id, C.Tame),
      state: (id) => this.entities.get(id, C.Wild)?.state ?? '',
      // 25 § Summons: the lists the panels show leave summons out.
      // T-1156: and a caravan's animal, which is its merchandise until bought.
      tameList: () => this.unsummoned(this.entities.with(C.Tame)).filter((id) => this.entities.get(id, C.Creature)?.faction === 'fortress'),
      wildList: () => this.unsummoned(this.entities.with(C.Wild)),
      bySpecies: (s, wild) => {
        const species = asSpecies(s);
        return this.unsummoned(this.entities.with(C.Creature)).filter((id) => {
          if (this.entities.get(id, C.Creature)?.species !== species) return false;
          if (wild === undefined) return this.entities.has(id, C.Wild) || this.entities.has(id, C.Tame);
          return wild ? this.entities.has(id, C.Wild) : this.entities.has(id, C.Tame);
        });
      },
      pastureOf: (id) => this.entities.get(id, C.Tame)?.pastureId ?? 0,
      condition: (id) => this.entities.get(id, C.Tame)?.condition ?? 0,
      assignedTo: (id) => this.entities.get(id, C.Tame)?.assignedTo ?? 0,
      holdsBack: (id, target) => isDwarf(this.brain, target) && (this.entities.has(id, C.Wild) ? timorous(this.brain, id) : this.brain.quietRegion === true && ofACavern(this.brain, id)),
      drivenOff: (id) => {
        const state = this.entities.get(id, C.Wild)?.state ?? '';
        return (state === 'flee' || state === 'leave') && woundedToFlee(this.brain, id);
      },
      threatTo: (id) => {
        const state = this.entities.get(id, C.Wild)?.state ?? '';
        return state === 'attack' || state === 'hunt';
      },
      def: (s) => facts.row(asSpecies(s)),
      capOf: (s) => {
        const species = asSpecies(s);
        const row = facts.row(species);
        if (row === undefined) return 0;
        if (row.cavern !== undefined) return cavernCap(this.spawner, species);
        const biomeWeight = row.biomes?.reduce((acc, b) => (b.biome === this.options.spec.biome ? acc + b.weight : acc), 0) ?? 0;
        const weight = biomeWeight > 0 ? biomeWeight : regionSurfaceSpecies(this.spawner, 0).find(([sp]) => sp === species)?.[1] ?? 0;
        return weight <= 0 ? 0 : surfaceCap(this.spawner, species, weight);
      },
      breedingCap: (s) => this.breedingCaps.get(asSpecies(s)) ?? BREEDING_CAP_DEFAULT,
      pastureRoom: () => this.pastureRoom(),
      // Worked out afresh: a read between ticks must not fill the tick's memo the brains use.
      pastureRest: (zoneId) => this.workOutRest(zoneId, new Set(this.readers.has('07') ? this.readers.of<PlantsReader>('07').bareSoil() : [])),
      isDangerous: (s) => this.facts.alarms(asSpecies(s)),
      huntsDwarves: (s) => this.facts.huntsDwarves(asSpecies(s)),
      habit: (s) => this.facts.habitOf(asSpecies(s)),
      nests: () => this.nests(),
      dams: () => this.works.tiles({ map: this.map, readers: this.readers }),
      bestiary: () => this.bestiary.rows(this.spawner),
      isVermin: (s) => this.facts.isVermin(asSpecies(s)),
      verminCount: () => this.infest.living(this.brain).length,
      looseFood: () => this.foraging.looseUnits(this.brain),
      nestBoxes: () => this.readers.has('14') ? this.readers.of<BuildingsReader>('14').byTag(NEST_BOX_TAG).filter((id) => this.readers.of<BuildingsReader>('14').get(id)?.state === 'built') : [],
      heralded: (now) => Array.from(this.signals.heralded).some((due) => due >= now),
      hives: () => this.hives.ids.slice(),
      hiveFlowers: (id) => (this.hives.ids.includes(id) ? this.hives.flowers(id, this.map) : 0),
      hiveCombs: (id) => this.hives.combsOf(id, (item) => this.entities.alive(item)).length,
    };
  }

  override reader(): AnimalsReader {
    if (this.readerRef === null) throw new Error('08 animals: reader before init');
    return this.readerRef;
  }

  serialize(): AnimalsStateV1 {
    const sortedPairs = <V>(m: Map<number, V>): [number, V][] =>
      Array.from(m.keys())
        .sort((a, b) => a - b)
        .map((k): [number, V] => [k, m.get(k) as V]);
    return {
      stateVersion: 1,
      ...(this.initializedCaverns.size > 0 ? { initializedCaverns: Array.from(this.initializedCaverns).sort((a, b) => a - b) } : {}),
      ...(this.lastDangerousTick < 0 ? {} : { lastDangerousTick: this.lastDangerousTick }),
      ...(this.hoards.size === 0 ? {} : { hoards: sortedPairs(this.hoards).map(([t, items]): [TileIndex, EntityId[]] => [t, items.slice()]) }),
      ...(this.actedOnDay.size === 0 ? {} : { actedOnDay: Array.from(this.actedOnDay.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)) }),
      ...(this.infest.noticed.size === 0 ? {} : { verminNoticed: Array.from(this.infest.noticed.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1)) }),
      ...this.signals.serialize(),
      ...this.hart.serialize(),
      ...this.herds.serialize(),
      ...this.works.serialize(),
      ...this.passages.serialize(),
      ...(this.errands.size === 0 ? {} : { errands: sortedPairs(this.errands).map(([id, w]): [EntityId, Wild] => [id, structuredClone(w)]) }),
      ...(this.spatOnDay < 0 ? {} : { spatOnDay: this.spatOnDay }),
      ...(this.roosts.length === 0 ? {} : { roosts: this.roosts.slice() }),
      ...(this.roostFound ? { roostFound: true } : {}),
      ...(this.colonized.size === 0 ? {} : { colonized: Array.from(this.colonized).sort((a, b) => a - b) }),
      breedingCaps: sortedPairs(this.breedingCaps),
      speciesCounts: sortedPairs(this.speciesCounts).map(([s, c]): [number, SpeciesCount] => [s, { ...c }]),
      nestBoxes: this.nestBoxes.slice(),
      caged: this.caged.map((p): [EntityId, EntityId] => [p[0], p[1]]),
      rng: this.rng.state(),
      dailyDue: this.dailyDue,
      provoked: sortedPairs(this.provoked),
      grazedPending: this.grazedPending.slice(),
      ...(this.grazeEmitted.length === 0 ? {} : { grazeEmitted: this.grazeEmitted.slice() }),
      ...(this.grazeSkips.size === 0 ? {} : {
        grazeSkips: Array.from(this.grazeSkips.keys())
          .filter((id) => this.world?.entities.alive(id) !== false)
          .sort((a, b) => a - b)
          .map((id): [EntityId, number, number] => [id, (this.grazeSkips.get(id) as { tile: number }).tile, (this.grazeSkips.get(id) as { until: number }).until]),
      }),
      hourlyDue: this.hourlyDue,
      seasonDue: this.seasonDue,
      eggs: Array.from(this.eggs.keys())
        .sort((a, b) => a - b)
        .map((e): [EntityId, EggRecord] => [e, { ...(this.eggs.get(e) as EggRecord) }]),
      ready: Array.from(this.ready.keys())
        .sort()
        .map((k): [string, EntityId] => [k, this.ready.get(k) as EntityId]),
      announcedProducts: Array.from(this.announcedProducts).sort(),
      starvingSince: sortedPairs(this.starvingSince),
      starvingAnnounced: sortedPairs(this.starvingAnnounced),
      ...(this.brokeOutAnnounced.size === 0 ? {} : { brokeOutAnnounced: sortedPairs(this.brokeOutAnnounced) }),
      lastTameThink: sortedPairs(this.lastTameThink),
      pendingTrain: Array.from(this.pendingTrain.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([k, v]): [EntityId, 'war' | 'hunting'] => [k, v]),
      pendingTame: Array.from(this.pendingTame.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([k, v]): [EntityId, EntityId] => [k, v]),
      ...this.hives.serialize(),
      ...this.bestiary.serialize(),
    };
  }

  deserialize(state: AnimalsStateV1, ctx: InitContext): void {
    if (this.world === null) this.init(ctx);
    this.fortressNear = null;
    this.initializedCaverns.clear();
    for (const tier of state.initializedCaverns ?? []) this.initializedCaverns.add(tier);
    this.lastDangerousTick = Math.max(state.lastDangerousTick ?? -1, state.lastFaunaDangerousTick ?? -1);
    this.spatOnDay = state.spatOnDay ?? -1;
    this.hoards.clear();
    for (const [t, items] of state.hoards ?? []) this.hoards.set(t, items.slice());
    this.actedOnDay.clear();
    for (const [s, day] of state.actedOnDay ?? []) this.actedOnDay.set(s, day);
    this.infest.noticed.clear();
    for (const [s, season] of state.verminNoticed ?? []) this.infest.noticed.set(s, season);
    this.signals.deserialize(state);
    this.hart.deserialize(state);
    this.herds.deserialize(state);
    this.works.deserialize(state);
    this.passages.deserialize(state);
    this.errands.clear();
    for (const [id, w] of state.errands ?? []) this.errands.set(id, structuredClone(w));
    this.roosts.length = 0;
    this.roosts.push(...(state.roosts ?? []));
    this.roostFound = state.roostFound === true;
    this.colonized.clear();
    for (const k of state.colonized ?? []) this.colonized.add(k);
    this.breedingCaps.clear();
    for (const [s, cap] of state.breedingCaps) this.breedingCaps.set(s, cap);
    this.speciesCounts.clear();
    for (const [s, c] of state.speciesCounts) this.speciesCounts.set(s, { ...c });
    this.nestBoxes.length = 0;
    this.nestBoxes.push(...state.nestBoxes);
    this.caged.length = 0;
    this.caged.push(...state.caged.map((p): [EntityId, EntityId] => [p[0], p[1]]));
    this.pendingTrain.clear();
    for (const [id, kind] of state.pendingTrain ?? []) this.pendingTrain.set(id, kind);
    this.pendingTame.clear();
    for (const [cageId, crId] of state.pendingTame ?? []) this.pendingTame.set(cageId, crId);
    this.grazeSkips.clear();
    for (const [id, tile, until] of state.grazeSkips ?? []) this.grazeSkips.set(id, { tile, until });
    this.rng.setState(state.rng);
    this.dailyDue = state.dailyDue;
    this.provoked.clear();
    for (const [a, b] of state.provoked ?? []) this.provoked.set(a, b);
    this.grazedPending.length = 0;
    this.grazedPending.push(...(state.grazedPending ?? []));
    this.grazeEmitted.length = 0;
    this.grazeEmitted.push(...(state.grazeEmitted ?? []));
    this.hourlyDue = state.hourlyDue === true;
    this.seasonDue = state.seasonDue === true;
    this.eggs.clear();
    for (const [e, record] of state.eggs ?? []) this.eggs.set(e, { ...record });
    this.ready.clear();
    for (const [k, id] of state.ready ?? []) this.ready.set(k, id);
    this.announcedProducts.clear();
    for (const kind of state.announcedProducts ?? []) this.announcedProducts.add(kind);
    this.starvingSince.clear();
    for (const [a, b] of state.starvingSince ?? []) this.starvingSince.set(a, b);
    this.starvingAnnounced.clear();
    for (const [a, b] of state.starvingAnnounced ?? []) this.starvingAnnounced.set(a, b);
    this.brokeOutAnnounced.clear();
    this.restMemo = { tick: -1, bare: new Set(), zones: new Map(), tiles: new Map() };
    for (const [a, b] of state.brokeOutAnnounced ?? []) this.brokeOutAnnounced.set(a, b);
    this.lastTameThink.clear();
    for (const [a, b] of state.lastTameThink ?? []) this.lastTameThink.set(a, b);
    this.hives.deserialize(state);
    this.bestiary.deserialize(state);
    this.cavernTileCache = [null, null, null, null];
  }
}
