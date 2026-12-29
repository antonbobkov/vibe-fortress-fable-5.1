/** A hall that can send a raid (T-1648): a squad, people at home, mules, a stocked larder, a depot, and a beast cave it knows of. */

import { FLAT_TEST_SPEC, FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { WORLD_SIZE_STANDARD } from '@core/constants';
import { C } from '@core/components';
import type { PocketInput, PocketResult } from '@core/pocket';
import type { EntityId, TileIndex } from '@core/types';
import type { TickContext } from '@core/system';
import type { GameEvent } from '@core/events';
import { contentRegistry } from '@content/loader';
import { killCreature } from '@systems/health/tick';
import { spawnHostileMember } from '@systems/threats/parties';
import { placeKey, placesInReach, type PlaceInReach, type SortieOrder, type SortiesReader, type SortiesSystem } from '@systems/sorties';
import { generate, type WorldMap } from '@systems/worldgen';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { fieldSquad, type ArenaSquad } from '../../scenarios/wild-squad-arena';

const registry = contentRegistry();
let map: WorldMap | null = null;
const worldMap = (): WorldMap => (map ??= generate('t1648', WORLD_SIZE_STANDARD, registry));

export interface RaidHall {
  readonly w: TestWorld;
  readonly world: WorldMap;
  readonly squad: EntityId;
  readonly fighters: readonly EntityId[];
  readonly home: readonly EntityId[];
  readonly mules: readonly EntityId[];
  /** The beast cave the hall knows of. */
  readonly place: string;
  readonly days: number;
  /** The log's lines as they came, with their days. */
  readonly lines: string[];
  system(): SortiesSystem;
  reader(): SortiesReader;
  order(more?: Partial<SortieOrder>): SortieOrder;
  send(more?: Partial<SortieOrder>): string;
  /** Save the game and go on from the save. */
  reload(): void;
  /** The end the next fights have, whatever they would have had: made from the true one. */
  fated(end: (result: PocketResult, input: PocketInput) => PocketResult): void;
}

export function raidHall(options: { readonly squad?: ArenaSquad; readonly home?: number; readonly startTick?: number; readonly minDays?: number; readonly larder?: number; /** Only a region that has these kinds of place in reach, waves to come among them. */ readonly near?: readonly string[]; /** The peril of the hall's own region; without it, a quiet vale's. */ readonly peril?: number } = {}): RaidHall {
  const world = worldMap();
  // A hall with a cave `minDays` off or a day more, another than its first, which has less in it.
  const minDays = options.minDays ?? 3;
  const fits = (p: PlaceInReach): boolean => p.first !== true && p.travel >= minDays && p.travel <= minDays + 1;
  const make = (regionId: number): TestWorld => new TestWorld({
    seed: 't1648', world: 'flat-test', embark: 'none', spec: { ...FLAT_TEST_SPEC, regionId, ...(options.peril === undefined ? {} : { peril: options.peril, traits: [] }) }, worldMap: world, ...(options.startTick === undefined ? {} : { startTick: options.startTick }),
  });
  const land = world.regions.filter((r) => !['ocean', 'glacier'].includes(r.biome)).map((r) => r.id);
  let w = make(land[0] as number);
  const sys = (): SortiesSystem => w.game.world.scheduler.byId('27') as SortiesSystem;
  for (const id of land) {
    if (options.near !== undefined && !options.near.every((kind) => placesInReach(world, id, registry, 9).some((p) => p.kind === kind))) continue;
    if (!placesInReach(world, id, registry, 1).some(fits)) continue;
    w = make(id);
    break;
  }
  // It hears of caves alone: a test with camps in it switches them on.
  const cavesAlone = (): void => { sys().wave = 1; };
  cavesAlone();
  const near = sys().inReach().find(fits)!;
  const { guard, marks } = fieldSquad(w, options.squad ?? 'iron5-skilled', 46, 40, Z);
  const fighters = w.game.world.entities.get(guard, C.Squad)!.members.slice().sort((a, b) => a - b);
  // Eight stay, any marksdwarves of a second squad among them.
  const home = Array.from({ length: (options.home ?? 8) - marks.length }, (_, k) => w.spawnDwarf({ at: w.index(40 + k, 50, Z), ageYears: 60, ...(k === 0 ? { skills: { medicine: 5 } } : k === 1 ? { skills: { mining: 5 } } : {}) }));
  const mules = [0, 1].map((k) => w.spawnTame('mule', w.index(50 + k, 52, Z)));
  w.build('trade_depot', w.index(56, 46, Z), 'oak');
  const larder = options.larder ?? 400;
  for (let k = 0; k < 4; k += 1) {
    w.spawnItem('easy_meal', 'dimcap', w.index(40 + k, 54, Z), larder / 4, 1);
    w.spawnItem('drink', 'ale', w.index(40 + k, 56, Z), larder / 4, 1);
  }
  const lines: string[] = [];
  const log = new AnnouncementLog(new Strings(registry), registry);
  log.register(w.game.world.registrations.announcements);
  const listen = (): void => {
    w.game.world.onEvents((events: readonly GameEvent[]) => {
      for (const event of events) {
        const line = log.announce(event, w.readers, w.game.tick);
        if (line !== null) lines.push(`day ${(w.game.tick / 1200).toFixed(1)}: ${line.line.text}`);
      }
    });
  };
  listen();
  w.step(5);
  const ctx = { world: w.game.world, tick: w.game.tick, emit: (e: GameEvent) => w.game.world.events.emit(e as never) } as unknown as TickContext;
  sys().learn(near, 'known', 'traders', ctx, 'hillfolk');
  w.step(1);
  let fate: ((result: PocketResult, input: PocketInput) => PocketResult) | null = null;
  const arrange = (): void => {
    const real = sys().port!;
    const end = fate;
    if (end !== null) sys().port = { record: (go) => real.record(go), ...(real.meets === undefined ? {} : { meets: real.meets }), open: (input) => { const fight = real.open(input); return { runTo: (t) => fight.runTo(t), seal: () => end(fight.seal(), input) }; } };
  };
  const order = (more: Partial<SortieOrder> = {}): SortieOrder => ({
    place: placeKey(near), way: 'storm', squads: [guard], members: [], hands: [], beasts: [], first: [], turnBack: 'never', confirmed: [], ...more,
  });
  return {
    w, world, squad: guard, fighters, home, mules, place: placeKey(near), days: near.travel, lines,
    system: sys,
    reader: () => sys().reader(),
    order,
    send: (more) => {
      const result = w.game.world.applyCommand({ type: 'SendSortie', ...order(more) });
      return result.ok ? 'ok' : result.reason;
    },
    reload: () => {
      w.replaceGame(roundTrip(w.game, { worldMap: world }).game);
      cavesAlone();
      listen();
      arrange();
    },
    fated: (end) => { fate = end; arrange(); },
  };
}

/** A raid whose time is up while one of the fighters has died: the player is asked. */
export function shortRaid(more: Partial<SortieOrder> = {}): RaidHall {
  const h = raidHall({ minDays: 1 });
  if (h.send(more) !== 'ok') throw new Error('the raid was refused');
  killCreature((h.w.game.world as unknown as { tickContext(s: unknown): TickContext }).tickContext(h.w.game.world.scheduler.byId('17')), h.fighters[0]!, 'killed', 0);
  h.w.until(() => h.reader().current()?.muster?.asks !== undefined, 2400);
  return h;
}

/** Goblins on the map: `n` of them, standing about a tile. */
/** The tile, or the nearest beside it that a walker can stand on: random play builds and lays heaps where it later puts somebody. */
export function standAt(w: TestWorld, tile: TileIndex): TileIndex {
  const { map, pathing } = w.game;
  const free = (i: number): boolean => pathing.graph.passable(i, 'walker');
  if (free(tile)) return tile;
  const near = map.neighbors8(tile);
  return near.find(free) ?? near.flatMap((i) => map.neighbors8(i)).find(free) ?? tile;
}

export function goblinsAt(w: TestWorld, x: number, y: number, n = 3): EntityId[] {
  const { world, registry } = w.game;
  const at = (k: number): number => standAt(w, w.index(x + k, y, Z));
  const id = world.entities.create('party');
  world.entities.add(id, C.Party, { civ: 'gloam', purpose: 'raid', members: [], leaderId: 0, state: 'approach', goalTile: at(0), goalEntity: 0, arrivedTick: w.tick, stateSince: w.tick, loot: [], edge: 'n', size: n });
  for (let k = 0; k < n; k += 1) spawnHostileMember(world, registry, world.rngFor('18'), id, 'gloam_warrior', 'warrior', at(k), 1, k === 0);
  return [...world.entities.get(id, C.Party)!.members];
}

/** A raid that waits in the hills, with goblins on the map so many tiles from where it left. */
export function waitingRaid(tiles = 40, more: Partial<SortieOrder> = {}): RaidHall & { readonly gate: number; readonly goblins: readonly EntityId[] } {
  const h = raidHall({ minDays: 1 });
  if (h.send(more) !== 'ok') throw new Error('the raid was refused');
  h.w.until(() => h.reader().current()?.state === 'away', 4800);
  const { map } = h.w.game.world;
  const gate = (h.system() as unknown as { sorties: { gate: number }[] }).sorties[0]!.gate;
  const [x, y] = [map.xOf(gate), map.yOf(gate)];
  h.w.until(() => h.w.game.tick >= (h.reader().current()?.due ?? 0) - 1, 24_000);
  const inland = (v: number, size: number): number => (v < size / 2 ? tiles : size - 1 - tiles);
  const goblins = x === 0 || x === map.w - 1 ? goblinsAt(h.w, inland(x, map.w), y) : goblinsAt(h.w, x, inland(y, map.h));
  h.w.until(() => h.reader().current()?.state === 'waiting', 5);
  return { ...h, gate, goblins };
}

/** Everybody alive of the hall, home or away, and every item with its type: what a raid may only change by what is told of it. */
export function census(w: TestWorld): { dwarves: number; animals: number; things: Map<EntityId, string> } {
  const { entities } = w.game.world;
  const ours = entities.with(C.Creature).filter((id) => entities.alive(id) && entities.get(id, C.Creature)?.faction === 'fortress');
  return {
    dwarves: ours.filter((id) => entities.has(id, C.Attributes)).length,
    animals: ours.filter((id) => !entities.has(id, C.Attributes)).length,
    things: new Map(entities.with(C.Item).map((id) => [id, w.game.registry.table<{ id: string }>('items').byIndex(entities.get(id, C.Item)?.type ?? 0)?.id ?? ''])),
  };
}
