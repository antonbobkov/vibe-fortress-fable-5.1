/**
 * The small map of the hall's own raids: a second world, built from a plain record and run beside
 * the hall's (`src/core/pocket.ts` has the shapes).
 *
 * It is a {@link HeadlessGame} on a map of 48 × 48 × 3 with the systems a fight needs, all of them
 * but the job board as they are in the hall. The party crosses as a save does: the same components under the same
 * ids, then each system's own `deserialize`. The holders are what 18 already has, beasts that keep
 * to a den and a party under a captain, and the raiding party is a squad of 16 with a station at
 * the goal, so nothing here is a rule of fighting; this file says only when to go in, when to turn
 * back and when it is over.
 *
 * Nothing of the hall is held, read or written after {@link partyOf} has made its copy.
 */

import { contentRegistry } from '@content/loader';
import { C } from '@core/components';
import { entityGeneration, entityIndex, type ComponentType, type EntityKind } from '@core/entities';
import type { GameEvent } from '@core/events';
import { idsToStrings, stringsToIds } from '@core/id-fields';
import { Map3D, TileFlag, TileKind } from '@core/map3d';
import {
  POCKET_H,
  POCKET_LEVELS,
  POCKET_MAX_TICKS,
  POCKET_TURN_TICKS,
  POCKET_W,
  type CrossingRow,
  type PocketInput,
  type PocketMoment,
  type PocketOutcome,
  type PocketParty,
  type PocketResult,
} from '@core/pocket';
import type { Registry } from '@core/registry';
import { RngStream, seedFor } from '@core/rng';
import { StateHasher, deserializeValue, serializeValue } from '@core/serialize';
import type { GameSystem, SystemId } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { AnimalsSystem } from '@systems/animals';
import { BuildingsSystem } from '@systems/buildings';
import { CombatSystem } from '@systems/combat';
import { DefenseSystem } from '@systems/defense';
import { DwarvesSystem } from '@systems/dwarves';
import { freshBrain } from '@systems/dwarves/rules/components';
import { HealthSystem } from '@systems/health';
import { ItemsSystem } from '@systems/items';
import type { ItemsReader } from '@systems/items/reader';
import { JobsSystem } from '@systems/jobs';
import { MagicSystem } from '@systems/magic';
import { MaterialsSystem } from '@systems/materials';
import { ThreatsSystem } from '@systems/threats';
import { MORALE_START } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { HeadlessGame, FLAT_TEST_SPEC } from './headless';

/** The components that cross to the small map. The rest of a dwarf is of the hall: its job, its bed, its path, its post. */
const CROSSING: readonly ComponentType<unknown>[] = [
  C.Creature, C.Body, C.Attributes, C.Skills, C.Personality, C.Schedule, C.Relationships, C.Title, C.Labors, C.Mood,
  C.Equipment, C.Rune, C.Spellbound, C.Tame, C.Item, C.Container,
] as ComponentType<unknown>[];

/** What of them the fight may change for good. The rest is frozen on the road and is not written back. */
const RETURNING: readonly ComponentType<unknown>[] = [
  C.Body, C.Skills, C.Equipment, C.Rune, C.Spellbound, C.Item, C.Container,
] as ComponentType<unknown>[];

/** 08 brings no wild animals of its own to a map with no fauna. */
const NO_FAUNA = { biome: 'ocean', traits: [] } as const;

/**
 * 11 with its board at rest. Everybody on the small map is a soldier on duty, whom no job is given to, and looking for
 * work for them (above all a dressing for each of the wounded) was a quarter of a long fight's cost.
 */
class RestingJobs extends JobsSystem {
  override tick(): void {}
}

/** The systems of the small map, each but the job board as the hall runs it. */
export function pocketSystems(): GameSystem[] {
  return [
    new MaterialsSystem(),
    new AnimalsSystem({ spec: NO_FAUNA }),
    new DwarvesSystem(),
    new RestingJobs(),
    new ItemsSystem(),
    new BuildingsSystem(),
    new CombatSystem(),
    new HealthSystem(),
    new ThreatsSystem(),
    new DefenseSystem(),
    new MagicSystem(),
  ];
}

// ---------- crossing ----------

function rowOf(game: HeadlessGame, id: EntityId, types: readonly ComponentType<unknown>[]): CrossingRow {
  const entities = game.world.entities;
  const components: Record<string, unknown> = {};
  for (const type of types) {
    const value = entities.get(id, type);
    if (value === undefined) continue;
    const plain = serializeValue(idsToStrings(type.name, value, game.registry)) as Record<string, unknown>;
    // A reservation is a job's, and jobs do not cross.
    if (type.name === C.Item.name) plain['reservedBy'] = 0;
    components[type.name] = plain;
  }
  return { id, kind: entities.kind(id) as EntityKind, components };
}

/** What each of `owners` carries and what is in it, each thing once, ascending. */
function carriedBy(game: HeadlessGame, owners: readonly EntityId[]): EntityId[] {
  const items = game.world.readers.of<ItemsReader>('13');
  const out = new Set<EntityId>();
  const take = (id: EntityId): void => {
    if (out.has(id)) return;
    out.add(id);
    for (const inside of game.world.entities.get(id, C.Container)?.contents ?? []) take(inside);
  };
  for (const owner of owners) for (const id of items.carriedItems(owner)) take(id);
  return [...out].sort((a, b) => a - b);
}

/**
 * The party as it stands now, copied: squads whole, or those of them who are in `goes`, the hands, and all they
 * carry. Reads the hall and changes nothing in it.
 */
export function partyOf(hall: HeadlessGame, squadIds: readonly EntityId[], hands: readonly EntityId[] = [], goes?: readonly EntityId[]): PocketParty {
  const entities = hall.world.entities;
  const squads = squadIds.map((id) => {
    const squad = entities.get(id, C.Squad);
    if (squad === undefined) throw new Error(`pocket: ${id} is no squad`);
    return { name: squad.name, members: squad.members.filter((id) => goes === undefined || goes.includes(id)).sort((a, b) => a - b) };
  });
  const people = [...squads.flatMap((s) => s.members), ...hands].sort((a, b) => a - b);
  const ids = [...people, ...carriedBy(hall, people)].sort((a, b) => entityIndex(a) - entityIndex(b));
  return { firstSlot: entities.slotCount, rows: ids.map((id) => rowOf(hall, id, CROSSING)), squads, hands: hands.slice().sort((a, b) => a - b) };
}

/** Put the rows into an empty store, each under its own id; the slots between are dead, so an id of somebody at home names nobody here. */
function restoreRows(game: HeadlessGame, party: PocketParty): void {
  const entities = game.world.entities;
  if (entities.slotCount !== 0) throw new Error('pocket: a system made an entity before the party came');
  const dead = { generation: 1, alive: false, kind: 'item' as EntityKind };
  const slots = new Array<typeof dead>(party.firstSlot).fill(dead);
  for (const row of party.rows) {
    const index = entityIndex(row.id);
    slots[index] = { generation: entityGeneration(row.id), alive: true, kind: row.kind };
  }
  // No slot is free: what the pocket makes begins at `firstSlot`, and no id of the hall is given twice.
  entities.importSlots(slots, []);
  const types = new Map(entities.componentTypes().map((t) => [t.name, t]));
  for (const row of party.rows) {
    for (const [name, value] of Object.entries(row.components)) {
      const type = types.get(name);
      if (type === undefined) throw new Error(`pocket: unknown component ${name}`);
      entities.add(row.id, type, stringsToIds(name, deserializeValue(value), game.registry));
    }
  }
}

// ---------- the ground ----------

interface Ground {
  readonly map: Map3D;
  /** The south edge's middle, where the party comes on and goes off. */
  readonly edge: TileIndex;
  readonly goal: TileIndex;
  /** Where the holders are, in their order. */
  readonly posts: readonly TileIndex[];
}

const OUTSIDE = TileFlag.Outdoor | TileFlag.Discovered | TileFlag.Lit;

/** Hand-made ground for the first fixtures, varied by its seed; T-1649 puts the templates' shapes here. */
export function buildGround(ground: PocketInput['ground'], registry: Registry): Ground {
  const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
  const rng = new RngStream(seedFor(ground.seed, 'places.ground'));
  map.material.fill(registry.table('materials').index('granite'));
  map.kind.fill(TileKind.Wall);
  const box = (x0: number, y0: number, x1: number, y1: number, z: number, kind: TileKind, flags: number): TileIndex[] => {
    const out: TileIndex[] = [];
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const i = map.index(x, y, z);
        map.kind[i] = kind;
        map.flags[i] = flags;
        out.push(i);
      }
    }
    return out;
  };
  const last = POCKET_H - 1;
  if (ground.kind === 'stockade') {
    // One level of open ground, a ring of 30 × 26 and a gap three wide in its south side.
    box(0, 0, POCKET_W - 1, last, 1, TileKind.Floor, OUTSIDE);
    box(0, 0, POCKET_W - 1, last, 2, TileKind.Open, OUTSIDE);
    for (const [x0, y0, x1, y1] of [[9, 11, 38, 11], [9, 36, 38, 36], [9, 11, 9, 36], [38, 11, 38, 36]] as const) box(x0, y0, x1, y1, 1, TileKind.Wall, TileFlag.Discovered);
    const gate = rng.int(12, 33);
    box(gate, 36, gate + 2, 36, 1, TileKind.Floor, OUTSIDE);
    return { map, edge: map.index(24, last, 1), goal: map.index(24, 24, 1), posts: box(18, 18, 29, 27, 1, TileKind.Floor, OUTSIDE) };
  }
  // Open ground, a hill in the north, and under it a passage three wide that turns twice to a den of 11 × 10.
  const hand = rng.int(0, 1) === 0 ? 1 : -1;
  const mouth = 24 + rng.int(-4, 4);
  const turn = rng.int(3, 6);
  const side = mouth + hand * rng.int(12, 15);
  const dark = TileFlag.Discovered;
  box(0, 14, POCKET_W - 1, last, 2, TileKind.Floor, OUTSIDE);
  box(mouth - 1, 13, mouth + 1, 13, 1, TileKind.Ramp, dark);
  box(mouth - 1, 13, mouth + 1, 13, 2, TileKind.Open, OUTSIDE);
  box(mouth - 1, turn, mouth + 1, 12, 1, TileKind.Floor, dark);
  box(Math.min(mouth, side) - 1, turn, Math.max(mouth, side) + 1, turn + 2, 1, TileKind.Floor, dark);
  box(side - 1, turn, side + 1, 20, 1, TileKind.Floor, dark);
  const den = box(side - 5, 20, side + 5, 29, 1, TileKind.Floor, dark);
  const goal = map.index(side, 25, 1);
  return { map, edge: map.index(24, last, 2), goal, posts: den.filter((t) => Math.abs(map.xOf(t) - side) <= 2 && Math.abs(map.yOf(t) - 25) <= 1) };
}

// ---------- the fight ----------

const PARTY = 'gloam';

export class Pocket {
  readonly game: HeadlessGame;
  readonly input: PocketInput;
  private readonly ground: Ground;
  private readonly people: readonly EntityId[];
  private readonly squads: EntityId[] = [];
  private readonly holders: EntityId[] = [];
  private readonly homeward = new Set<EntityId>();
  private readonly dead = new Map<EntityId, { cause: string; tile: TileIndex }>();
  private readonly downed = new Set<EntityId>();
  private readonly fallen = new Set<EntityId>();
  private readonly asleep = new Set<EntityId>();
  private readonly moments: PocketMoment[] = [];
  private holderParty = 0;
  private broke = false;
  private turned = false;
  private over = false;

  constructor(input: PocketInput, registry: Registry = contentRegistry(), systems: readonly GameSystem[] = pocketSystems()) {
    this.input = input;
    this.ground = buildGround(input.ground, registry);
    this.game = new HeadlessGame({
      seed: input.seed, registry, map: this.ground.map, spec: FLAT_TEST_SPEC, systems, startTick: input.startTick, embark: 'none',
    });
    const world = this.game.world;
    const { entities } = world;
    restoreRows(this.game, input.party);
    this.people = [...input.party.squads.flatMap((s) => s.members), ...input.party.hands].sort((a, b) => a - b);
    this.people.forEach((id, k) => this.enter(id, k));
    this.loadSystems();
    for (const squad of input.party.squads) this.squads.push(this.formSquad(squad.name, squad.members, this.ground.goal, 'pursue'));
    // Hands: a squad on hold at the edge is one that fights only what comes at it.
    if (input.party.hands.length > 0) this.squads.push(this.formSquad('', input.party.hands, this.ground.edge, 'hold'));
    world.onEvents((events) => { for (const e of events) this.watch(e); });
    for (const id of this.holders) if (entities.get(id, C.Hostile)?.behaviorState === 'asleep') this.asleep.add(id);
  }

  /** Ticks worked out so far. */
  get ticks(): number {
    return this.game.tick - this.input.startTick;
  }

  get done(): boolean {
    return this.over;
  }

  /** The people who hold the place have broken and run for their edge (18 § Morale). */
  get broken(): boolean {
    return this.broke;
  }

  /** Work the fight out as far as its tick `tick`, or to its end. A pocket made again from its record after a load simply has further to go. */
  runTo(tick: number): boolean {
    while (!this.over && this.ticks < tick) this.step();
    return this.over;
  }

  /** The whole of it, whatever is left. */
  seal(): PocketResult {
    this.runTo(POCKET_MAX_TICKS);
    return this.result();
  }

  // ---------- making it ----------

  private enter(id: EntityId, k: number): void {
    const { entities } = this.game.world;
    const map = this.game.map;
    const speed = this.game.registry.table<{ id: string; speed: number }>('creatures').byIndex(entities.get(id, C.Creature)?.species ?? 0)?.speed ?? 0;
    entities.add(id, C.Motion, { pathId: 0, stepIndex: 0, progress: 0, speed, movementClass: 'walker', repathCount: 0, waitUntil: 0 });
    // The supplies feed the road: they come to the place neither hungry nor tired, and no need moves at home for it.
    entities.add(id, C.Needs, { hunger: 0, thirst: 0, rest: 0, social: 0, comfort: 0, purpose: 0, joy: 0 });
    entities.add(id, C.Brain, freshBrain());
    entities.add(id, C.Worker, { jobId: 0, phase: 0, carrying: 0, toolId: 0 });
    this.game.movement.teleport(id, map.offset(this.ground.edge, (k % 7) - 3, -Math.floor(k / 7), 0));
  }

  /** Each system takes up what the party and the holders are to it by its own `deserialize`, as at a load. */
  private loadSystems(): void {
    const { world, registry } = this.game;
    const { entities } = world;
    const own = (id: SystemId): Record<string, unknown> => world.scheduler.byId(id)?.serialize() as Record<string, unknown>;
    this.placeHolders();
    const items = entities.with(C.Item).filter((id) => entities.get(id, C.Item)?.art !== undefined);
    const artifacts = items.map((itemId) => ({ name: entities.get(itemId, C.Item)?.name ?? '', itemId, held: true, had: true }));
    const wounded = this.people.filter((id) => entities.get(id, C.Body)?.parts.some((p) => p.wounds.length > 0) === true);
    const schedule = [...new Set(registry.derived<readonly { kind: string }[]>('threatSchedules').map((r) => r.kind))];
    const patched: Record<SystemId, Record<string, unknown>> = {
      13: { ...own('13'), artifacts },
      17: { ...own('17'), wounded },
      // Nobody comes to the place by a schedule while the party is there.
      18: { ...own('18'), schedule: schedule.map((kind) => [kind, { nextTick: 0, earliestTick: -1, pendingSpawnTick: 0 }]) },
    };
    world.deserializeSystems(Object.fromEntries(Object.entries(patched).map(([id, state]) => [id, { stateVersion: 1, state }])));
  }

  private placeHolders(): void {
    const { world, registry } = this.game;
    const { entities } = world;
    const { posts, goal } = this.ground;
    const creatures = registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures');
    let partyId = 0;
    this.input.holders.forEach((holder, k) => {
      const tile = posts[(k * 7) % posts.length] as TileIndex;
      if (holder.kind === 'beast') {
        const species = creatures.index(holder.species);
        const id = world.services.spawn.creature(species, tile, 'hostile:cavern');
        // 18 § Cavern monsters: one with a `home` keeps to it, and one that `wakesNear` sleeps until somebody comes.
        entities.add(id, C.Hostile, {
          partyId: 0, role: 'cavern_monster', behaviorState: holder.asleep ? 'asleep' : 'wander', stealthed: creatures.byIndex(species)?.flags?.stealth === true,
          spotted: false, breakingDoorId: 0, breakingSince: 0, home: tile, wakesNear: holder.asleep,
        });
        this.holders.push(id);
        return;
      }
      if (partyId === 0) {
        partyId = entities.create('party');
        this.holderParty = partyId;
        entities.add(partyId, C.Party, {
          civ: PARTY, purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: goal, goalEntity: 0, arrivedTick: this.game.tick, stateSince: this.game.tick,
          loot: [], edge: 'n', size: this.input.holders.length, morale: MORALE_START['raid'] ?? 100,
        });
      }
      this.holders.push(spawnHostileMember(world, registry, world.rngFor('18'), partyId, holder.species, holder.role, tile, holder.gearTier, holder.captain));
    });
  }

  private formSquad(name: string, members: readonly EntityId[], station: TileIndex, stance: 'hold' | 'pursue'): EntityId {
    const { world } = this.game;
    const { entities } = world;
    // Set up whole, as a loaded squad is: a command would send its members to look for other kit.
    const id = entities.create('squad');
    entities.add(id, C.Squad, {
      name, leaderId: members[0] ?? 0, members: [...members], mode: 'active', station, patrol: null, equipment: { weaponClass: 'any', armor: 'any', ranged: false },
      orders: [], barracksZoneId: 0, stance,
    });
    for (const m of members) entities.add(m, C.Soldier, { squadId: id, onDuty: true, stance, targetId: 0, cooldownUntil: 0, lastShiftTick: this.game.tick });
    return id;
  }

  // ---------- running it ----------

  private step(): void {
    this.game.step(1);
    const { world } = this.game;
    const { entities } = world;
    for (const id of this.asleep) {
      if (entities.alive(id) && entities.get(id, C.Hostile)?.behaviorState === 'asleep') continue;
      this.asleep.delete(id);
      if (entities.alive(id)) this.note('woke', id);
    }
    if (!this.broke && entities.get(this.holderParty, C.Party)?.state === 'retreat') {
      this.broke = true;
      this.note('broke');
    }
    const lost = this.people.filter((id) => this.dead.has(id) || (!this.homeward.has(id) && entities.get(id, C.Body)?.conscious === false)).length;
    if (!this.turned && ((this.input.turnBack > 0 && lost >= this.input.turnBack) || this.ticks >= POCKET_TURN_TICKS)) this.turnHome();
    if (this.turned) for (const id of this.onFeet()) if (this.game.map.yOf(this.game.movement.tileOf(id)) >= POCKET_H - 2) this.leave(id);
    if (this.onFeet().length === 0 || this.ticks >= POCKET_MAX_TICKS || (!this.turned && this.standing().length === 0)) {
      const { entities: all } = this.game.world;
      const awake = this.onFeet();
      // Who holds the ground brings everybody living home; else those who can walk, and the rest are left.
      const held = awake.length > 0 && this.standing().length === 0;
      for (const id of held ? this.people.filter((p) => all.alive(p)) : awake) this.homeward.add(id);
      this.over = true;
    }
  }

  private onFeet(): EntityId[] {
    const { entities } = this.game.world;
    return this.people.filter((id) => !this.homeward.has(id) && entities.alive(id) && entities.get(id, C.Body)?.conscious !== false);
  }

  /** The holders still up on the ground. */
  private standing(): EntityId[] {
    const { entities } = this.game.world;
    return this.holders.filter((id) => entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false);
  }

  /** The turn-back order: every squad on hold at the edge it came from, so that nobody stops for a foe it is not beside. */
  private turnHome(): void {
    const { world } = this.game;
    this.turned = true;
    this.note('turned');
    for (const squadId of this.squads) {
      world.applyCommand({ type: 'SetSquadStance', squadId, stance: 'hold' });
      world.applyCommand({ type: 'SetSquadStation', squadId, tile: this.ground.edge });
    }
    for (const id of this.people) if (world.entities.alive(id)) world.services.combat?.clearTarget(id);
  }

  /** Off the map with all it carries; it keeps its entity. */
  private leave(id: EntityId): void {
    const { world, movement, spatial } = this.game;
    const tile = movement.tileOf(id);
    this.homeward.add(id);
    this.note('away', id);
    world.services.combat?.clearTarget(id);
    movement.stopWalking(id);
    spatial.remove(id, tile);
    world.entities.remove(id, C.Position);
    for (const squadId of this.squads) {
      const squad = world.entities.get(squadId, C.Squad);
      if (squad !== undefined) squad.members = squad.members.filter((m) => m !== id);
    }
    world.entities.remove(id, C.Soldier);
  }

  private note(kind: PocketMoment['kind'], who?: EntityId, by?: EntityId): void {
    this.moments.push({ at: this.ticks, kind, ...(who === undefined ? {} : { who }), ...(by === undefined || by === 0 ? {} : { by }) });
  }

  private watch(event: GameEvent): void {
    const id = Number(event['id'] ?? 0);
    if (event.type === 'CreatureUnconscious' && this.people.includes(id) && !this.downed.has(id)) {
      this.downed.add(id);
      this.note('down', id);
    } else if (event.type === 'CreatureDied') {
      const by = Number(event['killerId'] ?? 0);
      if (this.people.includes(id)) {
        this.dead.set(id, { cause: String(event['cause']), tile: Number(event['tile'] ?? -1) });
        this.note('died', id, by);
      } else if (this.holders.includes(id)) {
        this.fallen.add(id);
        this.note('holder_died', id, by);
      }
    } else if (event.type === 'AttackResolved' && event['outcome'] === 'hit' && !this.moments.some((m) => m.kind === 'first_blood')) {
      this.note('first_blood', Number(event['defenderId']), Number(event['attackerId']));
    }
  }

  // ---------- its end ----------

  /** What a finished fight comes to. */
  result(): PocketResult {
    if (!this.over) throw new Error('pocket: the fight is not over');
    const { world } = this.game;
    const { entities } = world;
    const items = world.readers.of<ItemsReader>('13');
    const home = this.people.filter((id) => this.homeward.has(id) && !this.dead.has(id));
    const left = this.people.filter((id) => !this.homeward.has(id) && !this.dead.has(id)).map((id) => ({ id, tile: this.game.movement.tileOf(id) }));
    const standing = this.standing().length;
    const down = this.holders.filter((id) => entities.alive(id) && entities.has(id, C.Position)).length - standing;
    const outcome: PocketOutcome = this.turned ? (home.length === 0 ? 'lost' : 'turned_back') : home.length === 0 ? 'lost' : 'won';
    const things = carriedBy(this.game, home);
    const came = new Set(things);
    const back = [...home, ...things].sort((a, b) => entityIndex(a) - entityIndex(b))
      .map((id) => rowOf(this.game, id, entityIndex(id) < this.input.party.firstSlot ? RETURNING : CROSSING));
    return {
      outcome,
      ticks: this.ticks,
      home,
      left,
      dead: this.people.filter((id) => this.dead.has(id)).map((id) => ({ id, ...(this.dead.get(id) as { cause: string; tile: TileIndex }) })),
      holders: { came: this.holders.length, dead: this.fallen.size, fled: this.holders.length - this.fallen.size - standing - down, down, standing },
      way: this.input.way ?? 'storm',
      seen: true,
      fates: this.people.map((id) => ({
        id, end: this.dead.has(id) ? 'dead' : this.homeward.has(id) ? 'home' : 'left', down: this.downed.has(id), felled: this.moments.filter((m) => m.kind === 'holder_died' && m.by === id).length,
      })),
      takings: [],
      remains: this.input.goods ?? [],
      slain: [],
      bodies: [],
      moments: this.moments,
      back,
      things: this.input.party.rows.filter((r) => r.kind === 'item' && !came.has(r.id)).map((r) => ({ id: r.id, tile: entities.alive(r.id) ? items.tileOf(r.id) : -1 })),
      digest: this.digest(outcome),
    };
  }

  /** How it ended, when, and who stands where in what state: enough to know the fight again, and nothing a later version may add to a component. */
  private digest(outcome: PocketOutcome): string {
    const { entities } = this.game.world;
    const hasher = new StateHasher().string(outcome).number(this.ticks);
    for (const id of [...this.people, ...this.holders]) {
      const body = entities.get(id, C.Body);
      hasher.number(id).number(this.homeward.has(id) ? 1 : 0).number(entities.has(id, C.Position) ? this.game.movement.tileOf(id) : -1)
        .number(body === undefined ? -1 : body.blood).number(body?.conscious === true ? 1 : 0);
    }
    return hasher.digest();
  }
}
