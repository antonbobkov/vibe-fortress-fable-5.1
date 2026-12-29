/**
 * The small map of the hall's own raids: a second world, built from a plain record and run beside
 * the hall's (`src/core/pocket.ts` has the shapes).
 *
 * It is a {@link HeadlessGame} on a map of 48 × 48 × 3 with the systems a fight needs, all of them
 * but the job board as they are in the hall. The party crosses as a save does: the same components under the same
 * ids, then each system's own `deserialize`. The holders are what 18 already has, beasts that keep
 * to a den and a party under a captain, and the party is squads of 16 with their stations, so
 * nothing here is a rule of fighting. This file makes the world, runs it and says what came of it;
 * what the party does there is `pocket-party.ts`.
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
  POCKET_W,
  pocketClock,
  type CrossingRow,
  type PocketFate,
  type PocketHolder,
  type PocketInput,
  type PocketMoment,
  type PocketOutcome,
  type PocketParty,
  type PocketResult,
  type PocketWork,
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
import { GARRISON_LEASH, HOLD_LEASH } from '@systems/sorties/fight';
import { campGround } from '@systems/sorties/ground-camp';
import { OUTSIDE, caveGround, type Ground } from '@systems/sorties/ground-cave';
import { holdGround } from '@systems/sorties/ground-hold';
import { lairGround } from '@systems/sorties/ground-lair';
import { moundsGround } from '@systems/sorties/ground-mounds';
import { ruinGround } from '@systems/sorties/ground-ruin';
import { steadingGround } from '@systems/sorties/ground-steading';
import { MORALE_START } from '@systems/threats/constants';
import { spawnHostileMember } from '@systems/threats/parties';
import { HeadlessGame, FLAT_TEST_SPEC } from './headless';
import { PartyConduct } from './pocket-party';
import { spawnGuard } from './pocket-steading';

/** The components that cross to the small map. The rest of a dwarf is of the hall: its job, its bed, its path, its post. */
const CROSSING: readonly ComponentType<unknown>[] = [
  C.Creature, C.Body, C.Attributes, C.Skills, C.Personality, C.Schedule, C.Relationships, C.Title, C.Labors, C.Mood,
  C.Equipment, C.Rune, C.Spellbound, C.Tame, C.Item, C.Container,
] as ComponentType<unknown>[];

/** What of them the fight may change for good. The rest is frozen on the road and is not written back. */
const RETURNING: readonly ComponentType<unknown>[] = [
  C.Body, C.Skills, C.Equipment, C.Rune, C.Spellbound, C.Item, C.Container,
] as ComponentType<unknown>[];

/** The spot of what a captain has in his hands or on. */
const CAPTAIN = 'captain';

/** 01 § The day: the first hour of the evening, when what sleeps by day is up. */
const DUSK_HOUR = 18;

/** 08 brings no wild animals of its own to a map with no fauna. */
const NO_FAUNA = { biome: 'ocean', traits: [] } as const;

/**
 * 11 with its board at rest. Everybody on the small map is a soldier on duty, whom no job is given to, and looking for
 * work for them (above all a dressing for each of the wounded) was a quarter of a long fight's cost.
 */
class RestingJobs extends JobsSystem {
  protected override readonly mindsTheDead = false;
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
    new CombatSystem({ toComrades: false }),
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

/** What goes besides the people: the work some of the hands came for, and animals with their room. */
export interface PartyMore {
  readonly works?: readonly { readonly id: EntityId; readonly work: PocketWork }[];
  readonly beasts?: readonly { readonly id: EntityId; readonly carries: number }[];
}

/** The party as it stands now, copied: of the squads those who go, the hands, the animals, and all they carry. Reads the hall and changes nothing in it. */
export function partyOf(
  hall: HeadlessGame, squadIds: readonly EntityId[], hands: readonly EntityId[] = [], goes: (id: EntityId) => boolean = () => true, { works = [], beasts = [] }: PartyMore = {},
): PocketParty {
  const entities = hall.world.entities;
  const squads = squadIds.map((id) => {
    const squad = entities.get(id, C.Squad);
    if (squad === undefined) throw new Error(`pocket: ${id} is no squad`);
    return { name: squad.name, members: squad.members.filter(goes).sort((a, b) => a - b) };
  });
  const people = [...squads.flatMap((s) => s.members), ...hands, ...beasts.map((b) => b.id)].sort((a, b) => a - b);
  const ids = [...people, ...carriedBy(hall, people)].sort((a, b) => entityIndex(a) - entityIndex(b));
  return {
    firstSlot: entities.slotCount, rows: ids.map((id) => rowOf(hall, id, CROSSING)), squads, hands: hands.slice().sort((a, b) => a - b),
    ...(works.length > 0 ? { works } : {}), ...(beasts.length > 0 ? { beasts } : {}),
  };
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

/** The ground of an input. The stockade is the spike's, hand-made and varied by its seed. */
export function buildGround(ground: PocketInput['ground'], registry: Registry): Ground {
  if (ground.kind === 'cave') return caveGround(ground, registry);
  if (ground.kind === 'camp') return campGround(ground, registry);
  if (ground.kind === 'ruin') return ruinGround(ground, registry);
  if (ground.kind === 'mounds') return moundsGround(ground, registry);
  if (ground.kind === 'lair') return lairGround(ground, registry);
  if (ground.kind === 'hold') return holdGround(ground, registry);
  if (ground.kind === 'steading') return steadingGround(ground, registry);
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
  // One level of open ground, a ring of 30 × 26 and a gap three wide in its south side.
  box(0, 0, POCKET_W - 1, last, 1, TileKind.Floor, OUTSIDE);
  box(0, 0, POCKET_W - 1, last, 2, TileKind.Open, OUTSIDE);
  for (const [x0, y0, x1, y1] of [[9, 11, 38, 11], [9, 36, 38, 36], [9, 11, 9, 36], [38, 11, 38, 36]] as const) box(x0, y0, x1, y1, 1, TileKind.Wall, TileFlag.Discovered);
  const gate = rng.int(12, 33);
  box(gate, 36, gate + 2, 36, 1, TileKind.Floor, OUTSIDE);
  const posts = box(18, 18, 29, 27, 1, TileKind.Floor, OUTSIDE);
  const edge = map.index(24, last, 1);
  return { map, edge, camp: map.index(24, last - 3, 1), way: [], goal: map.index(24, 24, 1), posts: posts.map((_, k) => posts[k % posts.length] as TileIndex), spots: {}, veins: [] };
}

// ---------- the fight ----------

/** The most any need of the party grows to at a place: less than any that a dwarf stops for, by night too (10 § Needs, `SLEEP_NEED_MIN`). */
const POCKET_NEED_MOST = 36;

export class Pocket {
  readonly game: HeadlessGame;
  readonly input: PocketInput;
  readonly ground: Ground;
  private readonly people: readonly EntityId[];
  private readonly animals: readonly EntityId[];
  private readonly conduct: PartyConduct;
  private out = { n: 0, from: 0, to: 0 };
  private readonly corpses = new Map<EntityId, EntityId>();
  private readonly squads: EntityId[] = [];
  /** Who is or was up on the ground, or asleep there; whoever has yet to rise is not one of them. */
  private readonly holders: EntityId[] = [];
  private readonly kinds = new Map<EntityId, PocketHolder>();
  private readonly waiting: PocketHolder[] = [];
  /** Those of the restless dead whom the sunrise laid down again. */
  private readonly laid = new Set<EntityId>();
  private readonly homeward = new Set<EntityId>();
  private readonly dead = new Map<EntityId, { cause: string; tile: TileIndex }>();
  private readonly downed = new Set<EntityId>();
  private readonly fallen = new Set<EntityId>();
  /** Who hit one last. */
  private readonly hitBy = new Map<EntityId, EntityId>();
  private readonly moments: PocketMoment[] = [];
  private holderParty = 0;
  private broke = false;
  private readonly clock: ReturnType<typeof pocketClock>;
  private over = false;

  constructor(input: PocketInput, registry: Registry = contentRegistry(), systems: readonly GameSystem[] = pocketSystems()) {
    this.input = input;
    this.clock = pocketClock(input.ground.kind);
    this.ground = buildGround(input.ground, registry);
    this.game = new HeadlessGame({
      seed: input.seed, registry, map: this.ground.map, spec: FLAT_TEST_SPEC, systems, startTick: input.startTick, embark: 'none',
    });
    const world = this.game.world;
    restoreRows(this.game, input.party);
    this.people = [...input.party.squads.flatMap((s) => s.members), ...input.party.hands].sort((a, b) => a - b);
    this.animals = (input.party.beasts ?? []).map((b) => b.id);
    [...this.people, ...this.animals].forEach((id, k) => { this.enter(id, k); });
    this.loadSystems();
    for (const squad of input.party.squads) this.squads.push(this.formSquad(squad.name, squad.members, this.ground.camp, 'pursue'));
    // Hands: a squad on hold at the camp is one that fights only what comes at it.
    if (input.party.hands.length > 0) this.formSquad('', input.party.hands, this.ground.camp, 'hold');
    world.onEvents((events) => { for (const e of events) this.watch(e); });
    const ticks = (): number => this.ticks;
    const broke = (): boolean => this.broke;
    this.conduct = new PartyConduct({
      game: this.game, input, ground: this.ground, people: this.people, hands: input.party.hands, animals: this.animals, holders: this.holders, squads: this.squads, corpses: this.corpses,
      get ticks() { return ticks(); },
      get broke() { return broke(); },
      holderOf: (id) => this.holderOf(id),
      onFeet: () => this.onFeet(),
      opened: (grave) => { this.rise((h) => h.rises === 'mound' && h.grave === grave); },
      standing: () => this.standing(),
      leave: (id) => { this.leave(id); },
      takeOff: (id) => { this.takeOff(id); },
      note: (kind, more) => { this.note(kind, more); },
    });
  }

  /** Ticks worked out so far. */
  get ticks(): number {
    return this.game.tick - this.input.startTick;
  }

  get done(): boolean {
    return this.over;
  }

  /** What the party is about now. */
  get phase(): string {
    return this.conduct.phase;
  }

  /** What one is seen to carry: one of the party in his arms, else what he has taken; 0 for nothing. */
  laden(id: EntityId): EntityId {
    for (const who of this.conduct.carriedBy.keys()) if (this.bearerOf(who) === id) return who;
    return this.conduct.laden(id);
  }

  /** Who has one of the party in his arms now, or 0. */
  bearerOf(who: EntityId): EntityId {
    const { entities } = this.game.world;
    const by = this.conduct.carriedBy.get(who) ?? 0;
    const [a, b] = [entities.get(who, C.Position), entities.get(by, C.Position)];
    if (a === undefined || b === undefined || entities.get(who, C.Body)?.conscious !== false) return 0;
    return a.z === b.z && Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) <= 1 ? by : 0;
  }

  /** Whether the holders know of the party. */
  get heard(): boolean {
    return this.conduct.seen;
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

  /** One of those who hold the place, as the record has it. */
  holderOf(id: EntityId): PocketHolder | undefined {
    return this.kinds.get(id);
  }

  /** The whole of it, whatever is left. */
  seal(): PocketResult {
    this.runTo(this.clock.max);
    return this.result();
  }

  // ---------- making it ----------

  private enter(id: EntityId, k: number): void {
    const { entities } = this.game.world;
    const map = this.game.map;
    const speed = this.game.registry.table<{ id: string; speed: number }>('creatures').byIndex(entities.get(id, C.Creature)?.species ?? 0)?.speed ?? 0;
    // An animal of the party goes where it is led: nothing of a tame beast's day at home is to be done here.
    const animal = this.animals.includes(id);
    if (animal) entities.remove(id, C.Tame);
    entities.add(id, C.Motion, { pathId: 0, stepIndex: 0, progress: 0, speed, movementClass: 'walker', repathCount: 0, waitUntil: 0 });
    this.game.movement.teleport(id, map.offset(this.ground.edge, (k % 7) - 3, -Math.floor(k / 7), 0));
    if (animal) return;
    // The supplies feed the road: they come to the place neither hungry nor tired, and no need moves at home for it.
    entities.add(id, C.Needs, { hunger: 0, thirst: 0, rest: 0, social: 0, comfort: 0, purpose: 0, joy: 0 });
    entities.add(id, C.Brain, freshBrain());
    entities.add(id, C.Worker, { jobId: 0, phase: 0, carrying: 0, toolId: 0 });
  }

  /** Each system takes up what the party and the holders are to it by its own `deserialize`, as at a load. */
  private loadSystems(): void {
    const { world, registry } = this.game;
    const { entities } = world;
    const own = (id: SystemId): Record<string, unknown> => world.scheduler.byId(id)?.serialize() as Record<string, unknown>;
    this.placeHolders();
    const items = entities.with(C.Item).filter((id) => entities.get(id, C.Item)?.art !== undefined);
    const artifacts = items.map((itemId) => ({ name: entities.get(itemId, C.Item)?.name ?? '', itemId, ...(this.input.party.rows.some((r) => r.id === itemId) ? { held: true, had: true } : {}) }));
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
    const creatures = registry.table<{ id: string; factionDefault?: string; flags?: { stealth?: boolean } }>('creatures');
    let partyId = 0;
    const placed = { gap: 0, fire: 0, bed: 0, walk: 0, pen: 0 };
    // At a hold the second of the gaps is the foot of a stair: the watch is at the gate.
    const spots = { gap: this.ground.hold === undefined ? this.ground.gaps ?? posts : [this.ground.hold.gate.inside], fire: posts, bed: this.ground.beds ?? posts, walk: this.ground.walk ?? posts, pen: this.ground.pen ?? posts };
    let art = this.input.goods?.find((g) => g.what === 'artifact' && g.on === CAPTAIN && g.count > 0)?.art;
    // Those of a camp keep to their posts; those of the spike's stockade come for the middle of it, as a party of 18's.
    const garrison = this.ground.gaps !== undefined;
    const sneaked = this.input.way === 'sneak';
    this.input.holders.forEach((holder, k) => {
      if (holder.kind === 'beast') {
        if (holder.rises === undefined) this.placeBeast(holder, k);
        else this.waiting.push(holder);
        return;
      }
      if (partyId === 0) {
        partyId = entities.create('party');
        this.holderParty = partyId;
        entities.add(partyId, C.Party, {
          civ: holder.guards ?? (creatures.byId(holder.species)?.factionDefault === 'hostile:hillfolk' ? 'hillfolk' : 'gloam'), purpose: 'raid', members: [], leaderId: 0,
          state: garrison ? 'garrison' : 'approach', goalTile: garrison ? 0 : goal, goalEntity: 0, arrivedTick: this.game.tick, stateSince: this.game.tick,
          loot: [], edge: 'n', size: this.input.holders.length, morale: this.input.morale ?? MORALE_START['raid'] ?? 100,
        });
      }
      const at = holder.at ?? 'fire';
      const on = spots[at];
      const tile = garrison ? on[placed[at] % on.length] as TileIndex : posts[(k * 7) % posts.length] as TileIndex;
      placed[at] += 1;
      const id = holder.guards !== undefined ? spawnGuard(world, registry, partyId, holder.species, holder.role, tile, holder.gearTier, holder.guards)
        : spawnHostileMember(world, registry, world.rngFor('18'), partyId, holder.species, holder.role, tile, holder.gearTier, holder.captain, holder.captain ? art : undefined);
      if (holder.captain) art = undefined;
      this.holders.push(id);
      this.kinds.set(id, holder);
      const h = entities.get(id, C.Hostile);
      if (!garrison || h === undefined) return;
      h.post = { tile, reach: this.ground.hold === undefined ? GARRISON_LEASH : HOLD_LEASH };
      h.behaviorState = at === 'bed' ? 'asleep' : sneaked ? 'watch' : 'garrison';
      // Until they know of the party they hear and see it by 27's rules alone.
      if (at === 'bed' || sneaked) h.wakesNear = false;
    });
  }

  private placeBeast(holder: PocketHolder & { kind: 'beast' }, k: number): EntityId {
    const { world, registry } = this.game;
    const { posts, chambers } = this.ground;
    const creatures = registry.table<{ id: string; flags?: { stealth?: boolean } }>('creatures');
    const tile = (holder.grave === undefined ? posts[(k * 7) % posts.length] : chambers?.[holder.grave]?.[0]) ?? this.ground.goal;
    const species = creatures.index(holder.species);
    const id = world.services.spawn.creature(species, tile, 'hostile:cavern');
    // 18 § Cavern monsters: one with a `home` keeps to it. What wakes it is 27's own rule, not 18's `wakesNear`.
    world.entities.add(id, C.Hostile, {
      partyId: 0, role: 'cavern_monster', behaviorState: holder.asleep ? 'asleep' : 'wander', stealthed: creatures.byIndex(species)?.flags?.stealth === true,
      spotted: false, breakingDoorId: 0, breakingSince: 0, home: tile, wakesNear: false, ...(holder.great === true ? { cornered: true as const } : {}),
    });
    this.holders.push(id);
    this.kinds.set(id, holder);
    return id;
  }

  /** § The fight, *The old hall*, *The barrow field*: those of the dead who were not up as the party came. */
  private rise(which: (holder: PocketHolder & { kind: 'beast' }) => boolean): void {
    const up: EntityId[] = [];
    for (const holder of [...this.waiting]) {
      if (holder.kind !== 'beast' || !which(holder)) continue;
      this.waiting.splice(this.waiting.indexOf(holder), 1);
      up.push(this.placeBeast(holder, this.input.holders.indexOf(holder)));
    }
    if (up.length > 0) this.conduct.met(up);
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
    const { entities } = this.game.world;
    // A need that grows on them on a long day never comes over them: nobody lies down to sleep on the way out.
    for (const id of this.people) {
      const needs = entities.get(id, C.Needs) as Record<string, number> | undefined;
      if (needs !== undefined) for (const need of Object.keys(needs)) needs[need] = Math.min(POCKET_NEED_MOST, needs[need] as number);
    }
    for (const id of [...this.conduct.asleep]) {
      if (entities.alive(id) && entities.get(id, C.Hostile)?.behaviorState !== 'asleep') this.conduct.wake(id, this.nearest(id));
    }
    if (!this.broke && entities.get(this.holderParty, C.Party)?.state === 'retreat') {
      this.broke = true;
      this.note('broke');
    }
    const lost = this.people.filter((id) => this.dead.has(id) || this.conduct.seized.has(id) || (!this.homeward.has(id) && entities.get(id, C.Body)?.conscious === false)).length;
    // Nobody turns his back on a people that runs.
    if (this.conduct.mayTurn && !this.broke && ((this.input.turnBack > 0 && lost >= this.input.turnBack) || this.ticks >= this.clock.turn)) this.conduct.turn();
    // Whoever is on his way out by dusk has got away with it.
    if (this.waiting.length > 0 && this.conduct.phase !== 'off' && this.game.world.calendar.hour >= DUSK_HOUR) this.rise((h) => h.rises === 'dusk');
    this.conduct.step();
    this.watchOut();
    const awake = this.onFeet();
    if (awake.length > 0 && this.ticks < this.clock.max) return;
    // Where no holder stands everybody living is brought home, by those who are off already too; else those who can walk come, and the rest are left.
    const held = this.standing().length === 0 && (awake.length > 0 || this.people.some((id) => this.homeward.has(id) && !this.dead.has(id)));
    for (const id of held ? this.people.filter((p) => entities.alive(p)) : awake) this.homeward.add(id);
    const home = this.people.filter((id) => this.homeward.has(id) && !this.dead.has(id));
    // The animals never left the camp: whoever comes home leads them.
    if (home.length > 0) for (const id of this.animals) if (entities.alive(id)) this.homeward.add(id);
    this.conduct.bindForTheRoad(home);
    if (home.length > 0) this.note('away', { n: home.length });
    this.over = true;
  }

  /** For the tale's last picture: when most of the party and its animals were out under the sky on their way home. */
  private watchOut(): void {
    if (this.conduct.phase !== 'home' && this.conduct.phase !== 'off') return;
    const { entities } = this.game.world;
    const n = [...this.people, ...this.animals].filter((id) => entities.has(id, C.Position) && entities.alive(id) && this.game.map.hasFlag(this.game.movement.tileOf(id), TileFlag.Outdoor)).length;
    if (n > this.out.n) this.out = { n, from: this.ticks, to: this.ticks };
    else if (n === this.out.n) this.out.to = this.ticks;
  }

  /** The one of the party nearest to a holder, awake. */
  private nearest(id: EntityId): EntityId {
    const { map, movement } = this.game;
    const far = (a: EntityId): number => Math.max(Math.abs(map.xOf(movement.tileOf(a)) - map.xOf(movement.tileOf(id))), Math.abs(map.yOf(movement.tileOf(a)) - map.yOf(movement.tileOf(id))));
    return this.onFeet().sort((a, b) => far(a) - far(b) || a - b)[0] ?? 0;
  }

  private onFeet(): EntityId[] {
    const { entities } = this.game.world;
    return this.people.filter((id) => !this.homeward.has(id) && entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false);
  }

  /** Who held the place as the party came in, in the record's order. */
  get foes(): readonly EntityId[] { return this.holders; }

  /** The holders still up on the ground. */
  private standing(): EntityId[] {
    const { entities } = this.game.world;
    return this.holders.filter((id) => entities.alive(id) && entities.has(id, C.Position) && entities.get(id, C.Body)?.conscious !== false);
  }

  /** Home by the edge. */
  private leave(id: EntityId): void {
    this.homeward.add(id);
    this.takeOff(id);
  }

  /** Off the map with all it carries; it keeps its entity. */
  private takeOff(id: EntityId): void {
    const { world, movement, spatial } = this.game;
    const tile = movement.tileOf(id);
    world.services.combat?.clearTarget(id);
    movement.stopWalking(id);
    spatial.remove(id, tile);
    world.entities.remove(id, C.Position);
    for (const squadId of world.entities.with(C.Squad)) {
      const squad = world.entities.get(squadId, C.Squad);
      if (squad !== undefined) squad.members = squad.members.filter((m) => m !== id);
    }
    world.entities.remove(id, C.Soldier);
  }

  private note(kind: PocketMoment['kind'], more: Omit<PocketMoment, 'at' | 'kind'> = {}): void {
    this.moments.push({ at: this.ticks, kind, ...more });
  }

  private watch(event: GameEvent): void {
    const id = Number(event['id'] ?? 0);
    if (event.type === 'TrapTriggered') this.conduct.sprung(Number(event['trapId'] ?? 0), Number(event['creatureId'] ?? 0));
    if (event.type === 'AttackResolved') this.conduct.struck(Number(event['defenderId'] ?? 0), Number(event['attackerId'] ?? 0));
    if (event.type === 'CreatureUnconscious' && this.people.includes(id) && !this.downed.has(id)) {
      this.downed.add(id);
      const by = this.hitBy.get(id);
      this.note('down', { who: id, ...(by === undefined ? {} : { by }), ...this.beastOf(by) });
    } else if (event.type === 'CreatureDied') {
      const by = Number(event['killerId'] ?? 0);
      if (this.people.includes(id)) {
        this.dead.set(id, { cause: String(event['cause']), tile: Number(event['tile'] ?? -1) });
        this.note('died', { who: id, ...(by === 0 ? {} : { by }), ...this.beastOf(by) });
      } else if (this.holders.includes(id) && event['cause'] === 'dawn') {
        this.laid.add(id);
        if (this.laid.size === 1) this.note('laid', { what: this.speciesOf(id) });
      } else if (this.holders.includes(id)) {
        this.fallen.add(id);
        this.note('holder_died', { who: id, ...(by === 0 ? {} : { by }), what: this.speciesOf(id) });
      }
    } else if (event.type === 'AttackResolved' && event['outcome'] === 'hit') {
      const [who, by] = [Number(event['defenderId']), Number(event['attackerId'])];
      const trapped = !this.people.includes(by) && !this.holders.includes(by);
      if (!trapped) this.hitBy.set(who, by);
      if (!trapped && !this.moments.some((m) => m.kind === 'first_blood')) this.note('first_blood', { who, by, ...this.beastOf(who), ...this.beastOf(by) });
    } else if (event.type === 'CorpseCreated') {
      this.corpses.set(Number(event['creatureId']), Number(event['itemId']));
    }
  }

  /** Whether a people holds the place: they keep whom beasts would kill. */
  private get keepers(): boolean {
    return this.input.holders.some((h) => h.kind === 'raider');
  }

  /** `what`, when it is a holder. */
  private beastOf(id: EntityId | undefined): { what?: string } {
    return id !== undefined && this.holders.includes(id) ? { what: this.speciesOf(id) } : {};
  }

  private speciesOf(id: EntityId): string {
    return this.kinds.get(id)?.species ?? '';
  }

  // ---------- its end ----------

  /** What a finished fight comes to. */
  result(): PocketResult {
    if (!this.over) throw new Error('pocket: the fight is not over');
    const { world } = this.game;
    const { entities } = world;
    const items = world.readers.of<ItemsReader>('13');
    const home = this.people.filter((id) => this.homeward.has(id) && !this.dead.has(id));
    const behind = this.people.filter((id) => !this.homeward.has(id) && !this.dead.has(id));
    const kept = this.keepers ? behind : [];
    const cage = this.ground.spots['cage']?.[0] ?? this.ground.goal;
    const standing = this.standing().length;
    const down = this.holders.filter((id) => entities.alive(id) && entities.has(id, C.Position)).length - standing;
    const animals = this.animals.filter((id) => this.homeward.has(id));
    const { conduct } = this;
    const way = this.input.way ?? 'storm';
    const nothing = this.holders.length === 0 && this.waiting.length === 0 && (this.input.goods ?? []).every((g) => g.count === 0) && this.input.ours === undefined;
    /** Where a thing of the hall's lies: with one who is in the cage, there. */
    const tileOf = (id: EntityId): TileIndex => {
      let holder = id;
      for (let up = entities.get(holder, C.Item); up !== undefined && (up.carriedBy !== 0 || up.containerId !== 0); up = entities.get(holder, C.Item)) holder = up.carriedBy !== 0 ? up.carriedBy : up.containerId;
      return kept.includes(holder) ? cage : items.tileOf(id);
    };
    const outcome: PocketOutcome = home.length === 0 ? 'lost' : conduct.turnedBack ? 'turned_back' : nothing ? 'empty' : standing === 0 ? 'won' : conduct.seen ? 'turned_back' : 'slipped_out';
    // The dead who are carried home have on what they had on; the bodies themselves are named in `bodies`, and the goods in `takings`.
    const carriers = [...home, ...animals];
    const bodies = conduct.bodies(carriers);
    const worn = new Map(bodies.flatMap((id) => carriedBy(this.game, [this.corpses.get(id) ?? 0]).map((it) => [it, id] as const)));
    const things = [...carriedBy(this.game, carriers).filter((id) => !conduct.isGood(id) && !entities.has(id, C.Corpse)), ...worn.keys()];
    const came = new Set(things);
    const back = [...carriers, ...came].sort((a, b) => entityIndex(a) - entityIndex(b)).map((id) => {
      const row = rowOf(this.game, id, entityIndex(id) < this.input.party.firstSlot ? RETURNING : CROSSING);
      const on = worn.get(id);
      if (on === undefined) return row;
      return { ...row, components: { ...row.components, [C.Item.name]: { ...(row.components[C.Item.name] as object), carriedBy: on } } };
    });
    const marks = conduct.marks([...this.fallen].flatMap((id) => { const h = this.kinds.get(id); return h?.kind === 'beast' && h.grave !== undefined ? [h.grave] : []; }));
    return {
      outcome,
      ticks: this.ticks,
      home,
      left: this.keepers ? [] : behind.map((id) => ({ id, tile: this.game.movement.tileOf(id) })),
      taken: kept.map((id) => ({ id, tile: cage, row: rowOf(this.game, id, RETURNING) })),
      freed: home.length > 0 ? conduct.freed() : [],
      dead: this.people.filter((id) => this.dead.has(id)).map((id) => ({ id, ...(this.dead.get(id) as { cause: string; tile: TileIndex }) })),
      holders: {
        came: this.holders.length, dead: this.fallen.size, fled: this.holders.length - this.fallen.size - this.laid.size - standing - down, down, standing: standing + this.laid.size,
        ...(this.waiting.length === 0 ? {} : { waiting: this.waiting.length }),
      },
      way,
      seen: conduct.seen,
      fates: this.people.map((id) => this.fate(id)),
      takings: conduct.takings(carriers),
      ...(this.input.ours === undefined ? {} : { ours: conduct.ours(carriers) }),
      remains: conduct.remains(carriers),
      slain: [...this.fallen].map((id) => this.speciesOf(id)).sort().reduce<{ species: string; n: number }[]>((all, species) => {
        const row = all.find((x) => x.species === species);
        if (row === undefined) all.push({ species, n: 1 });
        else row.n += 1;
        return all;
      }, []),
      bodies,
      ...(marks === undefined ? {} : { marks }),
      moments: this.moments,
      back,
      things: this.input.party.rows.filter((r) => r.kind === 'item' && !came.has(r.id)).map((r) => ({ id: r.id, tile: entities.alive(r.id) ? tileOf(r.id) : -1 })),
      ...(this.out.n === 0 ? {} : { going: Math.round(this.out.to - (this.out.to - this.out.from) / 4) }),
      digest: this.digest(outcome),
    };
  }

  private fate(id: EntityId): PocketFate {
    const { conduct } = this;
    const end = this.dead.has(id) ? 'dead' : this.homeward.has(id) ? 'home' : this.keepers ? 'taken' : 'left';
    const by = conduct.carriedBy.get(id);
    return {
      id, end, down: this.downed.has(id), felled: this.moments.filter((m) => m.kind === 'holder_died' && m.by === id).length,
      ...(end === 'home' && by !== undefined ? { carriedBy: by } : {}), ...(conduct.bound.has(id) ? { bound: true } : {}),
      ...(end === 'left' || end === 'taken' ? { why: conduct.whyLeft.get(id) ?? (this.ticks >= this.clock.max ? 'time' : 'no_arms') } : {}),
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
