/**
 * The film of a raid's fight (`02-systems/27-sorties.md` § The tale, *The film*): what there was to see of it, tick by
 * tick, taken down while the hall's own fight is worked out, so that its tale can be shown for as long as it is kept,
 * whatever has become of the rules since. {@link FilmedFight} is the fight with somebody writing beside it;
 * {@link FilmStage} is a small map on which nothing is ever worked out: the film says who and what is there, and the
 * systems only read it out, as they do of any map.
 *
 * What is written down is every component of everything on the small map, but for what no screen shows; the tiles that
 * change; the ground as it was made; what the readers know that is in no component ({@link KEPT}); and what happened.
 */

import { C } from '@core/components';
import type { ComponentType, EntityKind } from '@core/entities';
import type { GameEvent } from '@core/events';
import { FilmMaker, FilmReel, type Film, type FilmedPart } from '@core/film';
import { Map3D } from '@core/map3d';
import { POCKET_H, POCKET_LEVELS, POCKET_W, type PocketInput, type PocketResult } from '@core/pocket';
import type { Registry } from '@core/registry';
import type { SystemId } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import type { Ground } from '@systems/sorties/ground-cave';
import { grownToTables } from './game-save';
import { FLAT_TEST_SPEC, HeadlessGame } from './headless';
import { Pocket, pocketSystems } from './pocket';

/** What a tale's screen asks of a fight: the fight itself, or its film. */
export interface FightStage {
  readonly game: HeadlessGame;
  readonly ticks: number;
  readonly done: boolean;
  /** Whether the holders know of the party. */
  readonly heard: boolean;
  /** Who held the place as the party came in, and who has risen since. */
  readonly foes: readonly EntityId[];
  holderOf(id: EntityId): { readonly species: string } | undefined;
  laden(id: EntityId): EntityId;
  bearerOf(who: EntityId): EntityId;
  runTo(tick: number): boolean;
}

/** Events nobody at the screen sees, hears or reads: the stir of every step and the sums of the hall's keeping. */
const UNTOLD: ReadonlySet<string> = new Set(['EntitiesMoved', 'TemperatureTick', 'StocksChanged', 'ThreatNearby', 'WealthChanged', 'ItemCreated', 'JobCreated']);

/** What systems know that no component says and a reader tells: fields of their saved state. */
const KEPT: Readonly<Record<SystemId, readonly string[]>> = {
  '05': ['burning', 'smoke'],
  '10': ['titles'],
  '16': ['alert', 'targets', 'engagements'],
};
/** And what of it changes slowly: looked at as seldom as {@link STILL}. */
const KEPT_STILL: typeof KEPT = { '13': ['rotRecords', 'artifacts'] };

/** Who one is and whom he knows hardly changes in a fight, and is long to compare: it is looked at once in so many ticks, and at the end. */
const STILL: ReadonlySet<ComponentType<unknown>> = new Set([C.Attributes, C.Personality, C.Relationships, C.Labors, C.Schedule, C.Title, C.Mood, C.Skills, C.Needs] as ComponentType<unknown>[]);
const STILL_EVERY = 10;

/** The subject that is no entity: the fight and its ground. */
const FIGHT = 0;
const KIND = 'kind';
const NOW = 'fight';
const TILES = 'tiles';
const BUILT = 'built';
const GROUND = 'ground';

interface FightNow {
  readonly heard: boolean;
  readonly foes: readonly EntityId[];
  readonly species: readonly string[];
  readonly laden: Readonly<Record<string, EntityId>>;
  readonly by: Readonly<Record<string, EntityId>>;
}
interface FilmedGround {
  /** The small map's layers, each as runs: how many tiles, and what they are; stuff by its name. */
  readonly kind: readonly number[];
  readonly material: readonly (number | string)[];
  readonly flags: readonly number[];
  readonly fluid: readonly number[];
  readonly lists: Omit<Ground, 'map'>;
}
/** Kind, material, flags and fluid of a tile that changed. */
type FilmedTile = readonly [number, string, number, number];

/** What a tile is of, by its name; '' where it is of nothing, as the air is where a hold's gate was. */
const stuffOf = (registry: Registry, material: number): string => (material === 0 ? '' : registry.table('materials').idOf(material));
const indexOfStuff = (registry: Registry, id: string): number => (id === '' ? 0 : registry.table('materials').index(id));

const runs = <T>(layer: ArrayLike<number>, as: (n: number) => T): (number | T)[] => {
  const out: (number | T)[] = [];
  for (let from = 0; from < layer.length;) {
    let to = from + 1;
    while (to < layer.length && layer[to] === layer[from]) to += 1;
    out.push(to - from, as(layer[from] as number));
    from = to;
  }
  return out;
};
const unrolled = (into: { [n: number]: number; readonly length: number }, list: readonly (number | string)[], as: (value: number | string) => number): void => {
  let at = 0;
  for (let k = 0; k < list.length; k += 2) {
    const value = as(list[k + 1] as number | string);
    for (const to = at + (list[k] as number); at < to; at += 1) into[at] = value;
  }
  if (at !== into.length) throw new Error('film: the ground is of another size');
};

// ---------- making it ----------

/** The hall's own fight, filmed. It is fought tick for tick as it would be with nobody looking. */
export class FilmedFight {
  private readonly pocket: Pocket;
  private readonly film: FilmMaker;
  private readonly was: Pick<Map3D, 'kind' | 'material' | 'flags' | 'fluid'>;
  private readonly tiles: Record<string, FilmedTile> = {};
  private readonly told: GameEvent[] = [];
  /** Everything there was at the last tick. */
  private readonly there = new Set<EntityId>();
  private readonly kinds: FilmedPart;
  private made: Film | null = null;

  constructor(input: PocketInput, private readonly registry: Registry) {
    this.pocket = new Pocket(input, registry);
    this.film = new FilmMaker(registry);
    this.kinds = this.film.part(KIND);
    const { map } = this.pocket.game;
    this.was = { kind: map.kind.slice(), material: map.material.slice(), flags: map.flags.slice(), fluid: map.fluid.slice() };
    const { map: _, ...lists } = this.pocket.ground;
    this.film.see(FIGHT, this.film.part(GROUND), {
      kind: runs(map.kind, Number), material: runs(map.material, (m) => stuffOf(registry, m)), flags: runs(map.flags, Number), fluid: runs(map.fluid, Number), lists,
    });
    this.pocket.game.world.onEvents((events) => { this.told.push(...events.filter((e) => !UNTOLD.has(e.type))); });
    this.take();
  }

  runTo(tick: number): boolean {
    while (!this.pocket.done && this.pocket.ticks < tick) {
      this.pocket.runTo(this.pocket.ticks + 1);
      this.take();
    }
    return this.pocket.done;
  }

  seal(): PocketResult {
    this.runTo(Infinity);
    return this.pocket.result();
  }

  /** The film of the whole fight, once it is over. */
  filmed(): Film {
    return this.made ??= this.film.finish();
  }

  /** Everything as it is now. */
  private take(): void {
    const { film, pocket } = this;
    const { world } = pocket.game;
    const { entities } = world;
    film.at(pocket.ticks);
    const still = pocket.done || pocket.ticks % STILL_EVERY === 0;
    this.takeAll(still);
    const laden: Record<string, EntityId> = {};
    const by: Record<string, EntityId> = {};
    for (const id of entities.with(C.Creature)) {
      const [load, bearer] = [pocket.laden(id), pocket.bearerOf(id)];
      if (load !== 0) laden[id] = load;
      if (bearer !== 0) by[id] = bearer;
    }
    film.see(FIGHT, this.film.part(NOW), { heard: pocket.heard, foes: pocket.foes, species: pocket.foes.map((id) => pocket.holderOf(id)?.species ?? ''), laden, by } satisfies FightNow);
    for (const [id, fields] of Object.entries(still ? { ...KEPT, ...KEPT_STILL } : KEPT)) {
      const state = world.scheduler.byId(id)?.serialize() as Record<string, unknown> | undefined;
      film.see(FIGHT, this.film.part(id), Object.fromEntries(fields.map((f) => [f, state?.[f]])));
    }
    this.takeTiles();
    for (const event of this.told.splice(0)) film.tell(event);
  }

  /** Every component of everything; `still`: those too that hardly ever change. */
  private takeAll(still: boolean): void {
    const { film } = this;
    const { entities } = this.pocket.game.world;
    for (const id of this.there) {
      if (entities.alive(id)) continue;
      film.see(id, this.kinds, undefined);
      film.forget(id);
      this.there.delete(id);
    }
    for (const type of entities.componentTypes()) {
      if (!still && STILL.has(type)) continue;
      const store = entities.store(type);
      const part = film.part(type.name);
      for (const index of store.indices()) {
        const id = entities.idOfIndex(index);
        if (!this.there.has(id)) {
          film.see(id, this.kinds, entities.kind(id));
          this.there.add(id);
        }
        film.see(id, part, shown(type, store.get(index)));
      }
      if (part.seen.size > store.size) for (const id of [...part.seen.keys()]) if (!entities.has(id, type)) film.see(id, part, undefined);
    }
  }

  private takeTiles(): void {
    const { map } = this.pocket.game;
    const [was, now] = [this.was, map];
    let any = false;
    const [k0, m0, f0, w0, k1, m1, f1, w1] = [was.kind, was.material, was.flags, was.fluid, now.kind, now.material, now.flags, now.fluid];
    for (let i = 0; i < k0.length; i += 1) {
      if (k0[i] === k1[i] && f0[i] === f1[i] && m0[i] === m1[i] && w0[i] === w1[i]) continue;
      this.tiles[i] = [map.kindAt(i), stuffOf(this.registry, map.materialAt(i)), map.flagsAt(i), map.fluid[i] as number];
      was.kind[i] = map.kind[i] as number;
      was.material[i] = map.material[i] as number;
      was.flags[i] = map.flags[i] as number;
      was.fluid[i] = map.fluid[i] as number;
      any = true;
    }
    if (any) this.film.see(FIGHT, this.film.part(TILES), this.tiles);
    this.film.see(FIGHT, this.film.part(BUILT), Object.fromEntries(map.buildingEntries()));
  }
}

/** What of a component is filmed. How far one is on his step, and which way he found, nobody sees. */
function shown(type: ComponentType<unknown>, value: unknown): unknown {
  if (type !== C.Motion || value === undefined) return value;
  const { pathId, speed, movementClass } = value as { pathId: number; speed: number; movementClass: string };
  return { pathId: pathId === 0 ? 0 : 1, speed, movementClass };
}
const UNSHOWN_MOTION = { stepIndex: 0, progress: 0, repathCount: 0, waitUntil: 0 };

// ---------- showing it ----------

export class FilmStage implements FightStage {
  readonly game: HeadlessGame;
  /** The ground the fight began on. */
  readonly ground: Ground;
  private readonly types: ReadonlyMap<string, ComponentType<unknown>>;
  private now: FightNow = { heard: false, foes: [], species: [], laden: {}, by: {} };
  private at = 0;

  constructor(private readonly reel: FilmReel, private readonly input: PocketInput, private readonly registry: Registry) {
    reel.rewind();
    const first = reel.play();
    const { lists, ...layers } = first.parts.find((p) => p.subject === FIGHT && p.part === GROUND)?.value as FilmedGround;
    const map = new Map3D(POCKET_W, POCKET_H, POCKET_LEVELS);
    unrolled(map.kind, layers.kind, Number);
    unrolled(map.material, layers.material, (id) => indexOfStuff(registry, String(id)));
    unrolled(map.flags, layers.flags, Number);
    unrolled(map.fluid, layers.fluid, Number);
    this.ground = { ...lists, map };
    this.game = new HeadlessGame({ seed: input.seed, registry, map, spec: FLAT_TEST_SPEC, systems: pocketSystems(), startTick: input.startTick, embark: 'none' });
    this.types = new Map(this.game.world.entities.componentTypes().map((t) => [t.name, t]));
    this.show(first);
  }

  get ticks(): number { return this.at; }
  get done(): boolean { return this.at >= this.reel.ticks; }
  get heard(): boolean { return this.now.heard; }
  get foes(): readonly EntityId[] { return this.now.foes; }
  holderOf(id: EntityId): { readonly species: string } | undefined {
    const k = this.now.foes.indexOf(id);
    return k < 0 ? undefined : { species: this.now.species[k] as string };
  }
  laden(id: EntityId): EntityId { return this.now.laden[id] ?? 0; }
  bearerOf(who: EntityId): EntityId { return this.now.by[who] ?? 0; }

  runTo(tick: number): boolean {
    while (!this.done && this.at < tick) {
      this.at += 1;
      this.show(this.reel.play());
    }
    return this.done;
  }

  private patch(id: SystemId, fields: object): void {
    const { world } = this.game;
    const system = world.scheduler.byId(id);
    if (system !== undefined) world.deserializeSystems({ [id]: { stateVersion: 1, state: { ...(system.serialize() as object), ...fields } } });
  }

  /** Everything as the film has it at its next tick, and then what happened in it. */
  private show({ parts, events }: ReturnType<FilmReel['play']>): void {
    const { world, spatial, map } = this.game;
    const { entities, calendar } = world;
    for (const { subject, part, value } of parts) if (part === KIND && value === undefined) this.leave(subject);
    for (const { subject, part, value } of parts) if (part === KIND && value !== undefined) entities.place(subject, value as EntityKind);
    let [things, built] = [false, false];
    for (const { subject, part, value } of parts) {
      const type = this.types.get(part);
      if (subject === FIGHT || type === undefined || !entities.alive(subject)) continue;
      const from = type === C.Position ? spatial.tileOf(subject) : -1;
      if (value === undefined) entities.remove(subject, type);
      else entities.add(subject, type, type === C.Motion ? { ...UNSHOWN_MOTION, ...(value as object) } : grownToTables(type, value, this.registry));
      if (type === C.Position) spatial.move(subject, from, spatial.tileOf(subject));
      things ||= type === C.Item || type === C.Container || type === C.Corpse || (type === C.Position && entities.has(subject, C.Item));
      built ||= type === C.Building;
    }
    for (const { subject, part, value } of parts) {
      if (subject !== FIGHT) continue;
      if (part === NOW) this.now = value as FightNow;
      else if (part === TILES) {
        for (const [i, [kind, material, flags, fluid]] of Object.entries(value as Record<string, FilmedTile>)) {
          map.setKind(Number(i), kind, indexOfStuff(this.registry, material));
          map.flags[Number(i)] = flags;
          map.fluid[Number(i)] = fluid;
        }
      } else if (part === BUILT) {
        for (const [i] of map.buildingEntries()) map.setBuildingAt(i, 0);
        for (const [i, id] of Object.entries(value as Record<string, EntityId>)) map.setBuildingAt(Number(i), id);
        built = true;
      } else if (part in KEPT || part in KEPT_STILL) this.patch(part, value as object);
    }
    if (built) this.patch('14', {});
    if (things) this.patch('13', {});
    calendar.setTick(this.input.startTick + Math.max(0, this.at - 1));
    if (events.length > 0) world.listeners.deliver(events);
    calendar.setTick(this.input.startTick + this.at);
  }

  private leave(id: EntityId): void {
    const { world, spatial } = this.game;
    const tile: TileIndex = spatial.tileOf(id);
    if (tile >= 0) spatial.remove(id, tile);
    world.entities.destroy(id);
  }
}
