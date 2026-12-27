/** 24: the saved milestone journal consumed by the app's legend record. */
import { C } from '@core/components';
import type { GameEvent } from '@core/events';
import type { EventType } from '@core/event-types';
import { BaseSystem, type InitContext, type TickContext } from '@core/system';
import type { ArtifactGain, ArtifactLoss } from '@core/artifacts';
import { dayIndexOf } from '@core/calendar';
import { TICKS_PER_DAY } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, Tick, TileIndex } from '@core/types';
import { wieldedItem } from '@systems/items/item-effects';
import { CARVING_THOUGHT_DAYS, LEGEND_ARTIFACTS, LEGEND_DECADE_YEAR, LEGEND_FIFTY_POPULATION, LEGEND_LINGERED } from './constants';
import { allMoments, keepMoment, MOMENT_EVENTS, momentOf, type HallMoment, type OlderRecords } from './moments';

export { MOMENT_WHAT, type HallMoment, type MomentKind } from './moments';

/**
 * A doer's kill tally: its name, its count, and the doer as of its latest kill: its species' content
 * id, and `child` when it was a child then. An older save's entries have neither: the legend then
 * knows its doer by name alone.
 */
export interface LegendKill {
  readonly name: string;
  readonly count: number;
  readonly species?: string;
  readonly child?: true;
  /** The name of the artifact it last killed with; absent: none. */
  readonly with?: string;
}

/** An artifact gained or lost by the hall (13 § Artifacts), and how. */
export interface LegendArtifact {
  readonly name: string;
  readonly how: ArtifactGain | ArtifactLoss;
  readonly tick: number;
}

/** The day the most fortress dwarves died: the tick of the death that made it so, and how many died that day. */
export interface LegendBlackDay {
  readonly tick: number;
  readonly deaths: number;
}

/** A lingerer laid to rest (10 § The lingering): how many days it stayed, and the wish or the grave that let it go. */
export interface LegendLingered {
  readonly name: string;
  readonly days: number;
  readonly why: string;
  /** What granted the wish (`LaidToRest`'s `what`); absent for a grave. */
  readonly what?: string;
}

export interface LegendStateV1 {
  readonly stateVersion: 1;
  readonly peakPopulation: number;
  readonly seeded: boolean;
  readonly deepestZ: number;
  readonly kills: readonly LegendKill[];
  /**
   * The fortress's dwarves who have died, the day of the latest death with that day's count, and the
   * worst day so far. All absent until a fortress dwarf dies (so a fortress that lost none hashes as
   * before), and absent in a save from before the journal kept them: absent, none counted.
   */
  readonly lost?: number;
  readonly deathDay?: readonly [day: number, deaths: number];
  readonly blackDay?: LegendBlackDay;
  /** The lingerers laid to rest, the latest `LEGEND_LINGERED` of them; absent while there is none. */
  readonly lingered?: readonly LegendLingered[];
  /** The artifacts gained and lost, the latest `LEGEND_ARTIFACTS` of them; absent while there is none. */
  readonly artifacts?: readonly LegendArtifact[];
  /** § The hall's moments, oldest first; absent while there is none, and in a save from before they were kept. */
  readonly moments?: readonly HallMoment[];
  /** The newcomers and the tick each came, while they live; absent: everyone was here from the start. */
  readonly came?: readonly (readonly [EntityId, Tick])[];
  /** The tick from which a dwarf may think of a carving again; absent: none has. */
  readonly gazed?: readonly (readonly [EntityId, Tick])[];
}

export interface LegendReader {
  peakPopulation(): number;
  deepestZ(): number;
  kills(): readonly LegendKill[];
  /** The fortress's dwarves who have died (0 when none, or the journal predates the count). */
  dwarvesLost?(): number;
  /** The day the most fortress dwarves died, null when none has. */
  blackDay?(): LegendBlackDay | null;
  /** The lingerers laid to rest, oldest first. */
  lingered?(): readonly LegendLingered[];
  /** The artifacts gained and lost, oldest first. */
  artifacts?(): readonly LegendArtifact[];
  /** § The hall's moments: what an engraver may carve, the journal's oldest first, then what older records tell. */
  moments?(): readonly HallMoment[];
  /** The tick a newcomer came, while it lives; undefined for one who was here from the start, or came before this was kept. */
  cameOn?(id: EntityId): Tick | undefined;
}

interface MilestoneRow { readonly id: string; readonly trigger: string; readonly text: string }

/** The `milestones` content rows are the registry; each id is awarded once. */
export class LegendSystem extends BaseSystem<LegendStateV1> {
  readonly id = '24';
  readonly order = 24;
  override readonly subscribes: readonly EventType[] = [
    'HearthLit', 'ItemCrafted', 'CavernBreached', 'DeepsilverMined', 'CreatureDied',
    'RaidEnded', 'BuildingCompleted', 'RoomQualityChanged', 'YearPassed',
    'LegendaryReached', 'ImmigrantsArrived', 'EntitiesMoved', 'StoneSet', 'FirstRunecaster', 'SummonCalled',
    'StudyCompleted', 'WorkshopBrought', 'RevenantRested', 'MereQuiet', 'LaidToRest', 'ArtifactGained', 'ArtifactLost', 'ArtifactMade',
    'BeastLeft', 'BestiaryEntry', 'PlaceSacked',
    ...MOMENT_EVENTS,
  ].filter((e, k, all) => all.indexOf(e) === k) as EventType[];
  private peak = 0;
  private seeded = false;
  private deepest = 0;
  private readonly killCounts = new Map<string, LegendKill>();
  private lost = 0;
  private deathDay: [number, number] | null = null;
  private worst: LegendBlackDay | null = null;
  private lingered: LegendLingered[] = [];
  private artifacts: LegendArtifact[] = [];
  private journal: readonly HallMoment[] = [];
  private readonly came = new Map<EntityId, Tick>();
  private readonly gazed = new Map<EntityId, Tick>();
  private registry!: InitContext['registry'];
  private rows: readonly MilestoneRow[] = [];
  /** Every workshop type of the content, for `m_benches`. */
  private workshopTypes: readonly string[] = [];
  private readerRef!: LegendReader;

  override init(ctx: InitContext): void {
    this.deepest = ctx.world.map.d - 1;
    this.registry = ctx.registry;
    this.rows = ctx.registry.table<MilestoneRow>('milestones').ids()
      .map((id) => ctx.registry.table<MilestoneRow>('milestones').byId(id) as MilestoneRow);
    for (const row of this.rows) ctx.register.milestone({ id: row.id, trigger: row.trigger });
    const buildings = ctx.registry.table<{ id: string; category: string }>('buildings');
    this.workshopTypes = buildings.ids().filter((id) => buildings.byId(id)?.category === 'workshop');
    this.readerRef = {
      peakPopulation: () => this.peak,
      deepestZ: () => this.deepest,
      kills: () => Array.from(this.killCounts.values())
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)),
      dwarvesLost: () => this.lost,
      blackDay: () => this.worst,
      lingered: () => this.lingered,
      artifacts: () => this.artifacts,
      moments: () => allMoments(this.journal, this.older(ctx)),
      cameOn: (id) => this.came.get(id),
    };
  }

  override reader(): LegendReader { return this.readerRef; }

  /** What a hall older than its journal can still tell (`allMoments`). */
  private older(ctx: InitContext): OlderRecords {
    return {
      milestones: ctx.world.fortress.milestones,
      kills: this.readerRef.kills(),
      remembered: ctx.readers.has('14') ? ctx.readers.of<{ remembered(): OlderRecords['remembered'] }>('14').remembered() : [],
      lingered: this.lingered,
    };
  }

  override tick(ctx: TickContext): void {
    // The embark party is created after system init. Revisit only until it is first present.
    if (this.seeded) return;
    this.seeded = true;
    const population = ctx.world.fortress.populationCached;
    this.peak = Math.max(this.peak, population);
    if (population >= LEGEND_FIFTY_POPULATION) this.award('m_fifty', ctx);
  }

  /** `name`: whom the row's `{name}` is, for the one that has it. */
  private award(id: string, ctx: TickContext, name?: string): void {
    const milestones = ctx.world.fortress.milestones;
    if (!milestones.some((entry) => entry.id === id)) milestones.push({ id, tick: ctx.tick, ...(name === undefined ? {} : { name }) });
  }

  private crafted(event: GameEvent, ctx: TickContext): void {
    const itemId = Number(event['itemId'] ?? 0);
    const item = ctx.world.entities.get(itemId, C.Item);
    if (item === undefined) return;
    const type = this.registry.table<{ id: string; category: string }>('items').byIndex(item.type);
    if (type?.category !== 'bar/metal') return;
    this.award('m_metal', ctx);
    const material = this.registry.table<{ id: string }>('materials').byIndex(item.material);
    if (material?.id === 'steel') this.award('m_steel', ctx);
  }

  override handle(event: GameEvent, ctx: TickContext): void {
    // Dispatch invokes this only for `subscribes`; the full EventType union is wider.
    if (event.type !== 'EntitiesMoved') {
      const moment = momentOf(event, ctx, this.registry);
      if (moment !== null) this.journal = keepMoment(this.journal, moment);
    }
    const type: string = event.type;
    switch (type) {
      case 'HearthLit': this.award('m_hearth', ctx); break;
      case 'ItemCrafted': this.crafted(event, ctx); break;
      case 'CavernBreached': {
        const cavern = Number(event['cavern']);
        if (cavern === 1) this.award('m_cavern1', ctx);
        if (cavern === 2) this.award('m_cavern2', ctx);
        if (cavern === 3) this.award('m_sea', ctx);
        break;
      }
      case 'DeepsilverMined': this.award('m_deepsilver', ctx); break;
      case 'BuildingCompleted': {
        if (event['buildingType'] === 'magma_forge') this.award('m_magma_forge', ctx);
        break;
      }
      case 'RoomQualityChanged': {
        const royal = this.registry.table<{ id: string; tier: number }>('roomTiers').byId('royal');
        if (royal !== undefined && Number(event['tier']) >= royal.tier) this.award('m_royal', ctx);
        break;
      }
      case 'YearPassed': if (Number(event['year']) >= LEGEND_DECADE_YEAR) this.award('m_decade', ctx); break;
      case 'LegendaryReached': this.award('m_legend', ctx); break;
      case 'StoneSet': this.award('m_stone_set', ctx); break;
      case 'FirstRunecaster': this.award('m_runecaster', ctx); break;
      case 'SummonCalled': this.award('m_summon', ctx); break;
      case 'PlaceSacked': if (event['kind'] === 'goblin_hold' && event['standing'] === 0) this.award('m_hold', ctx); break;
      case 'MereQuiet': this.award('m_mere_quiet', ctx); break;
      case 'ArtifactMade': this.award('m_inspired_work', ctx); break;
      case 'BeastLeft': this.award('m_great_beast', ctx); break;
      case 'BestiaryEntry': if (event['whole'] === true) this.award('m_bestiary', ctx); break;
      case 'StudyCompleted': this.studied(ctx, true); break;
      case 'WorkshopBrought': this.studied(ctx, false); break;
      case 'RevenantRested': this.award('m_captain_rested', ctx, String(event['name'] ?? '')); break;
      case 'ArtifactGained': this.award('m_first_artifact', ctx, String(event['name'] ?? '')); this.keepArtifact(event, ctx.tick); break;
      case 'ArtifactLost': this.keepArtifact(event, ctx.tick); break;
      case 'LaidToRest':
        this.lingered = [...this.lingered, { name: String(event['name']), days: Number(event['days']), why: event['by'] === 'grave' ? 'a_grave' : String(event['wish']), ...(typeof event['what'] === 'string' ? { what: event['what'] } : {}) }].slice(-LEGEND_LINGERED);
        break;
      case 'RaidEnded': {
        const outcome = event['outcome'];
        if (outcome === 'repelled' || outcome === 'wiped') this.award('m_raid', ctx);
        // A siege the fortress outlasted: driven off, destroyed, or gone from the gate with nothing.
        const party = ctx.world.entities.get(Number(event['partyId'] ?? 0), C.Party);
        if (party?.purpose === 'siege' && (outcome === 'repelled' || outcome === 'wiped' || outcome === 'withdrew')) this.award('m_siege', ctx);
        break;
      }
      case 'ImmigrantsArrived': {
        for (const id of (event['ids'] as readonly EntityId[] | undefined) ?? []) this.came.set(id, ctx.tick);
        const population = ctx.readers.of<{ population(): number }>('10').population();
        this.peak = Math.max(this.peak, population);
        if (population >= LEGEND_FIFTY_POPULATION) this.award('m_fifty', ctx);
        break;
      }
      case 'CreatureDied': {
        this.came.delete(Number(event['id'] ?? 0));
        this.gazed.delete(Number(event['id'] ?? 0));
        if (event['faction'] === 'fortress' && event['species'] === this.registry.table('creatures').index('dwarf')) this.dwarfDied(ctx.tick);
        const killerId = Number(event['killerId'] ?? 0);
        const killer = ctx.world.entities.get(killerId, C.Creature);
        if (killer?.faction !== 'fortress') break;
        // A summon's kills are the fortress's, but it is no name in the legend (25 § Summons).
        if (ctx.world.entities.get(killerId, C.Summoned) === undefined) this.countKill(killerId, killer, ctx);
        const speciesIndex = Number(event['species'] ?? 0);
        const species = this.registry.table<{ id: string }>('creatures').byIndex(speciesIndex)?.id ?? '';
        if (species.startsWith('hollow_')) this.award('m_hollow', ctx);
        if (species === 'magma_wyrm') this.award('m_wyrm', ctx);
        break;
      }
      case 'EntitiesMoved': {
        const moves = event['moves'] as readonly (readonly [number, number, number])[] | undefined;
        if (moves === undefined) break;
        for (const [id, , to] of moves) {
          const creature = ctx.world.entities.get(id, C.Creature);
          if (creature?.faction !== 'fortress') continue;
          this.deepest = Math.min(this.deepest, ctx.world.map.zOf(to));
          this.passCarving(id, to, ctx);
        }
        break;
      }
      default: break;
    }
  }

  /**
   * 12 § Studies: a study done gives `m_study` the first time; a study done or a workshop brought
   * gives `m_benches` once every workshop type is known. Only a fortress that studies earns either:
   * one that knows everything from the start never does.
   */
  private studied(ctx: TickContext, completed: boolean): void {
    if (!ctx.readers.has('12')) return;
    const workshops = ctx.readers.of<{ studying(): boolean; knowsWorkshop(type: string): boolean }>('12');
    if (!workshops.studying()) return;
    if (completed) this.award('m_study', ctx);
    if (this.workshopTypes.every((type) => workshops.knowsWorkshop(type))) this.award('m_benches', ctx);
  }

  /**
   * 03 § Engravings: a dwarf on an engraved floor, or beside an engraved wall, that shows what it lived
   * through, whom the hall has lost, or itself: `CarvingSeen`, once in `CARVING_THOUGHT_DAYS` a dwarf.
   */
  private passCarving(id: EntityId, to: TileIndex, ctx: TickContext): void {
    const { map, entities } = ctx.world;
    if (!ctx.readers.has('03') || ctx.tick < (this.gazed.get(id) ?? 0) || !entities.has(id, C.Personality) || !map.validIndex(to)) return;
    const { w } = map;
    const beside = map.hasFlag(to, TileFlag.Engraved) ? [to]
      : [to - w, to - 1, to + 1, to + w].filter((i) => map.validIndex(i) && map.hasFlag(i, TileFlag.Engraved) && map.kindAt(i) === TileKind.Wall);
    if (beside.length === 0) return;
    const terrain = ctx.readers.of<{ engravingAt?(i: TileIndex): { engraverId: EntityId; scene?: { k: string; t: Tick; who?: string } } | null }>('03');
    for (const tile of beside) {
      const carving = terrain.engravingAt?.(tile) ?? null;
      const scene = carving?.scene;
      // A small thing is nobody's memory, and a carver has seen enough of its own work.
      if (scene === undefined || scene.k === 'small' || carving?.engraverId === id) continue;
      const own = scene.who !== undefined && scene.who === entities.get(id, C.Creature)?.name;
      const dead = scene.k === 'death' || scene.k === 'death_by';
      if (!own && !dead && (this.came.get(id) ?? 0) > scene.t) continue;
      this.gazed.set(id, ctx.tick + CARVING_THOUGHT_DAYS * TICKS_PER_DAY);
      ctx.emit({ type: 'CarvingSeen', id, tile, scene: scene.k, who: scene.who ?? '', own });
      return;
    }
  }

  private keepArtifact(event: GameEvent, tick: number): void {
    this.artifacts = [...this.artifacts, { name: String(event['name'] ?? ''), how: event['how'] as LegendArtifact['how'], tick }].slice(-LEGEND_ARTIFACTS);
  }

  /**
   * A fortress dwarf's death: counted, and counted to its day; the day with the most deaths is the
   * black day, the first such day on a tie.
   */
  private dwarfDied(tick: number): void {
    this.lost += 1;
    const day = dayIndexOf(tick);
    const deaths = this.deathDay !== null && this.deathDay[0] === day ? this.deathDay[1] + 1 : 1;
    this.deathDay = [day, deaths];
    if (this.worst === null || deaths > this.worst.deaths) this.worst = { tick, deaths };
  }

  /**
   * A kill counts to its doer's name, and keeps the doer as it is now: its species, and for a dwarf
   * (a creature with a personality) whether it is a child (the dwarves' reader says), so the
   * legend's portrait is the doer's own.
   */
  private countKill(id: number, killer: { readonly name: string; readonly species: number }, ctx: TickContext): void {
    const name = killer.name;
    const before = this.killCounts.get(name);
    const count = (before?.count ?? 0) + 1;
    const weapon = ctx.world.entities.get(wieldedItem(ctx.world.entities, id), C.Item);
    const by = weapon?.art === undefined ? before?.with : weapon.name;
    const armed = by === undefined ? {} : { with: by };
    const species = this.registry.table<{ id: string }>('creatures').byIndex(killer.species)?.id;
    if (species === undefined) { this.killCounts.set(name, { name, count, ...armed }); return; }
    const dwarf = ctx.world.entities.has(id, C.Personality) && ctx.readers.has('10');
    const child = dwarf && ctx.readers.of<{ isChild(id: number): boolean }>('10').isChild(id);
    this.killCounts.set(name, { name, count, species, ...(child ? { child: true } : {}), ...armed });
  }

  override serialize(): LegendStateV1 {
    return {
      stateVersion: 1, peakPopulation: this.peak, seeded: this.seeded, deepestZ: this.deepest, kills: this.reader().kills(),
      ...(this.lost > 0 ? { lost: this.lost } : {}),
      ...(this.deathDay === null ? {} : { deathDay: [this.deathDay[0], this.deathDay[1]] as const }),
      ...(this.worst === null ? {} : { blackDay: { tick: this.worst.tick, deaths: this.worst.deaths } }),
      ...(this.lingered.length === 0 ? {} : { lingered: this.lingered.map((entry) => ({ ...entry })) }),
      ...(this.artifacts.length === 0 ? {} : { artifacts: this.artifacts.map((entry) => ({ ...entry })) }),
      ...(this.journal.length === 0 ? {} : { moments: this.journal.map((m) => ({ ...m })) }),
      ...(this.came.size === 0 ? {} : { came: Array.from(this.came).sort((a, b) => a[0] - b[0]) }),
      ...(this.gazed.size === 0 ? {} : { gazed: Array.from(this.gazed).sort((a, b) => a[0] - b[0]) }),
    };
  }

  override deserialize(state: LegendStateV1, ctx: InitContext): void {
    if (!this.readerRef) this.init(ctx);
    this.peak = state.peakPopulation;
    this.seeded = state.seeded ?? true;
    this.deepest = state.deepestZ;
    this.lost = state.lost ?? 0;
    this.deathDay = state.deathDay === undefined ? null : [state.deathDay[0], state.deathDay[1]];
    this.worst = state.blackDay === undefined ? null : { tick: state.blackDay.tick, deaths: state.blackDay.deaths };
    this.lingered = (state.lingered ?? []).map((entry) => ({ ...entry }));
    this.artifacts = (state.artifacts ?? []).map((entry) => ({ ...entry }));
    this.journal = (state.moments ?? []).map((m) => ({ ...m }));
    this.came.clear();
    for (const [id, tick] of state.came ?? []) this.came.set(id, tick);
    this.gazed.clear();
    for (const [id, tick] of state.gazed ?? []) this.gazed.set(id, tick);
    this.killCounts.clear();
    for (const entry of state.kills) {
      this.killCounts.set(entry.name, {
        name: entry.name, count: entry.count,
        ...(entry.species === undefined ? {} : { species: entry.species }),
        ...(entry.child === true ? { child: true } : {}),
        ...(entry.with === undefined ? {} : { with: entry.with }),
      });
    }
  }
}
