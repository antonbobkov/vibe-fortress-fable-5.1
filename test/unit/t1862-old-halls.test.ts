/**
 * T-1862: an old hall has a hundred dwarves, ten thousand things and a cavern under it, and what looked them all through
 * again and again stood still for it. Each of these counts the looking, not the time, and says that what is found is
 * what the whole look finds.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z, HeadlessGame } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_YEAR, WORLD_SIZE_STANDARD } from '@core/constants';
import { TileFlag, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { contentRegistry } from '@content/loader';
import { RoomStore } from '@systems/buildings/rooms';
import type { CombatReader } from '@systems/combat/reader';
import type { DwarvesReader } from '@systems/dwarves';
import { WayRoundFoe } from '@systems/dwarves/foe-ground';
import { momentFacts, whimsToDraw } from '@systems/dwarves/whims';
import type { FluidsSystem } from '@systems/fluids';
import { clearWayIn } from '@systems/immigration/way-in';
import type { ItemsReader } from '@systems/items';
import type { JobsSystem } from '@systems/jobs';
import { placesInReach, SortiesSystem } from '@systems/sorties';
import { NEWS_YEAR } from '@systems/sorties/constants';
import { farShoreOf } from '@systems/terrain/far-shore';
import { CAVERN_BANDS } from '@systems/terrain/api';
import { hearthSide, WaysUp } from '@systems/threats/keep-out';
import { DEPOT_WAIT_DAYS } from '@systems/trade';
import { generate } from '@systems/worldgen';
import { TestWorld } from '../scenarios/test-world';
import { cavernRoom } from './terrain/cavern-room';
import { hallOverCavern, G } from './threats/hall-over-cavern';

const Z = FLAT_TEST_SURFACE_Z;
const flat = (seed: string, startTick = 0): TestWorld => new TestWorld({ seed: `t1862-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none', startTick });

/** The pathing reader with every tile that a search goes on from counted. */
function walked(w: TestWorld): { readers: TestWorld['readers']; count: () => number } {
  let n = 0;
  const pathing = new Proxy(w.readers.pathing, {
    get: (of, key) => {
      const value = Reflect.get(of, key) as unknown;
      if (key !== 'searchEdges') return typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(of) : value;
      return (...args: Parameters<typeof of.searchEdges>) => { const edges = of.searchEdges(...args); return (...a: Parameters<typeof edges>) => { n += 1; edges(...a); }; };
    },
  });
  const readers = new Proxy(w.readers, { get: (of, key) => { const value = Reflect.get(of, key) as unknown; return key === 'pathing' ? pathing : typeof value === 'function' ? (value as (...a: unknown[]) => unknown).bind(of) : value; } });
  return { readers, count: () => n };
}

describe('T-1862 the Thane\'s wish', () => {
  it('asks each dwarf\'s skill, the things that lie in stock and each input of a recipe once', () => {
    const z = Z - 6;
    const w = flat('wish', 130 * TICKS_PER_DAY);
    w.digRoom(10, 10, z, 14, 8);
    for (let y = 9; y <= 18; y += 1) for (let x = 9; x <= 24; x += 1) w.discover(w.index(x, y, z));
    const thane = w.spawnDwarf({ at: w.index(12, 16, z) });
    for (let k = 0; k < 5; k += 1) w.spawnDwarf({ at: w.index(13 + k, 16, z) });
    w.game.world.applyCommand({ type: 'AssignTitle', dwarfId: thane, title: 'thane' });
    w.build('hearth', w.index(17, 13, z), 'granite');
    for (const [shop, x, y] of [['mason', 11, 10], ['carpenter', 20, 10], ['craftdwarf', 20, 14]] as const) w.build(shop, w.index(x, y, z));
    for (let k = 0; k < 12; k += 1) w.spawnItem('raw_stone', 'granite', w.index(11 + (k % 8), 17, z));
    w.step(3);
    const dwarves = w.readers.of<DwarvesReader>('10');
    const skill = vi.fn((id: EntityId, skillId: string) => dwarves.skill(id, skillId));
    const { entities } = w.game.world;
    let looks = 0;
    const facts = momentFacts({ list: () => dwarves.list(), skill } as Pick<DwarvesReader, 'list' | 'skill'>, {
      with: ((kind: Parameters<typeof entities.with>[0]) => { looks += 1; return entities.with(kind); }) as typeof entities.with,
      get: entities.get.bind(entities) as typeof entities.get,
    });
    const items = w.readers.of<ItemsReader>('13');
    const asked = vi.spyOn(items, 'countAvailable');
    const drawn = whimsToDraw(w.readers, w.game.registry, facts, thane, { winter: false, first: false }, { id: null, missed: false }, new Set()).map((r) => r.id);
    expect(drawn.length).toBeGreaterThan(1);
    expect(skill.mock.calls.length).toBeGreaterThan(0);
    expect(new Set(skill.mock.calls.map((c) => c.join())).size).toBe(skill.mock.calls.length);
    const inputs = asked.mock.calls.length;
    asked.mockClear();
    // The stock is looked through once, however many ask what lies in it.
    looks = 0;
    const stone = w.game.registry.table('items').index('raw_stone');
    expect(facts.lyingInStock(() => true)).toBe(12);
    expect(facts.lyingInStock((it) => it.type === stone)).toBe(12);
    expect(facts.lyingInStock((it) => it.type !== stone)).toBe(0);
    expect(looks).toBeLessThanOrEqual(1);
    // A second draw with the same facts asks of no input again.
    whimsToDraw(w.readers, w.game.registry, facts, thane, { winter: false, first: false }, { id: null, missed: false }, new Set());
    expect(asked.mock.calls.length).toBeLessThan(inputs);
  });
});

describe('T-1862 a caravan leaves', () => {
  it('and the jobs and the equipment are looked through for all its goods at once', () => {
    const w = flat('caravan', 31 * TICKS_PER_DAY);
    const { entities } = w.game.world;
    for (let k = 0; k < 6; k += 1) w.spawnDwarf({ at: w.index(30 + k, 30, Z) });
    w.until(() => w.events('CaravanWaiting').length > 0, 20 * TICKS_PER_DAY);
    w.step(DEPOT_WAIT_DAYS * TICKS_PER_DAY - 3);
    expect(w.events('CaravanDeparted')).toHaveLength(0);
    const { board } = w.game.world.scheduler.byId('11') as JobsSystem;
    const listed = vi.spyOn(board, 'listedItems');
    const letGo = vi.spyOn(board, 'letGo');
    const looks = vi.spyOn(entities, 'with');
    w.until(() => w.events('CaravanDeparted').length > 0, 10);
    w.step(1);
    const gone = w.events('ItemDestroyed').filter((e) => e['reason'] === 'caravan_departed').length;
    expect(gone).toBeGreaterThan(20);
    expect(letGo).not.toHaveBeenCalled();
    expect(listed.mock.calls.length).toBeLessThanOrEqual(3);
    expect(looks.mock.calls.filter(([kind]) => kind === C.Equipment).length).toBeLessThan(gone / 2);
    vi.restoreAllMocks();
  });

  it('what a job lists and what a soldier wears is let go of all the same', () => {
    const w = flat('together');
    const { entities, services } = w.game.world;
    const soldier = w.spawnDwarf({ at: w.index(30, 30, Z) });
    w.game.world.applyCommand({ type: 'CreateSquad', name: 'Guard' });
    const squad = w.readers.of<CombatReader>('16').squads()[0]!.id;
    w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId: squad, equipment: { weaponClass: 'sword', armor: 'any' } });
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad, members: [soldier] });
    const sword = w.spawnItem('short_sword', 'iron', w.index(20, 20, Z));
    w.step(1);
    expect(entities.get(soldier, C.Equipment)?.weapon).toBe(sword);
    const shop = w.build('craftdwarf', w.index(12, 12, Z));
    const crafter = w.spawnDwarf({ at: w.index(16, 16, Z) });
    const stone = w.spawnItem('raw_stone', 'granite', w.index(18, 16, Z));
    w.setLabor(crafter, 'crafts', true);
    w.step(1);
    expect(w.game.world.applyCommand({ type: 'AddWorkOrder', workshopId: shop, order: { recipeId: 'craft_stone', remaining: 1, mode: 'once' } })).toEqual({ ok: true });
    const { board } = w.game.world.scheduler.byId('11') as JobsSystem;
    w.until(() => board.listedItems().has(stone), 3000);
    const others = Array.from({ length: 5 }, (_, k) => w.spawnItem('raw_stone', 'granite', w.index(40 + k, 40, Z)));
    entities.destroyTogether(() => {
      for (const id of [others[0]!, stone, ...others.slice(1)]) services.items?.destroy(id, 'test');
      entities.destroy(sword);
      expect(board.listedItems().has(stone)).toBe(false);
      expect(entities.get(soldier, C.Equipment)?.weapon).toBe(0);
    });
    expect(entities.together).toBe(0);
  });
});

describe('T-1862 a caravan unloads', () => {
  it('writes the depot\'s list once for all its goods, and leaves what putting them in one by one leaves', () => {
    const [w, one] = [flat('unload'), flat('unload')];
    const laid = [w, one].map((world) => {
      const depot = world.build('trade_depot', world.index(30, 30, Z), 'granite');
      const barrel = world.spawnItem('barrel', 'oak', world.index(12, 40, Z));
      const goods = Array.from({ length: 60 }, (_, k) => world.spawnItem('raw_stone', 'granite', world.index(10 + (k % 20), 20 + Math.floor(k / 20), Z)));
      const { entities, services } = world.game.world;
      if (!entities.has(depot, C.Container)) entities.add(depot, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
      services.items!.putIn(goods[40]!, depot);
      return { depot, goods: [barrel, ...goods.reverse()] };
    });
    const { depot, goods } = laid[0]!;
    expect(laid[1]).toEqual(laid[0]);
    const add = vi.spyOn(w.game.world.entities, 'add');
    w.game.world.services.items!.putAllIn(goods, depot);
    expect(add.mock.calls.filter(([id, type]) => id === depot && (type as unknown) === C.Container)).toHaveLength(1);
    add.mockRestore();
    for (const id of goods) if (one.game.world.entities.get(id, C.Item)?.containerId !== depot) one.game.world.services.items!.putIn(id, depot);
    expect(w.game.world.entities.get(depot, C.Container)?.contents).toEqual([...goods].sort((a, b) => a - b));
    expect(w.hash()).toBe(one.hash());
    w.step(120);
    one.step(120);
    expect(w.hash()).toBe(one.hash());
  });
});

describe('T-1862 the kit', () => {
  it('scores things of one make once, and the best is still found', () => {
    const w = flat('kit');
    const soldiers = Array.from({ length: 2 }, (_, k) => w.spawnDwarf({ at: w.index(30 + k, 30, Z) }));
    w.game.world.applyCommand({ type: 'CreateSquad', name: 'Swords' });
    const squad = w.readers.of<CombatReader>('16').squads()[0]!.id;
    w.game.world.applyCommand({ type: 'SetSquadEquipment', squadId: squad, equipment: { weaponClass: 'sword', armor: 'any' } });
    w.step(1);
    for (let k = 0; k < 40; k += 1) w.spawnItem('short_sword', 'copper', w.index(10 + k, 20, Z));
    const best = w.spawnItem('short_sword', 'steel', w.index(50, 21, Z));
    const byId = vi.spyOn(w.game.registry.table('weapons'), 'byId');
    w.game.world.applyCommand({ type: 'SetSquadMembers', squadId: squad, members: soldiers });
    w.step(1);
    const held = soldiers.map((id) => w.game.world.entities.get(id, C.Equipment)?.weapon ?? 0);
    expect(held[0]).toBe(best);
    expect(held[1]).not.toBe(0);
    expect(byId.mock.calls.filter(([id]) => id === 'short_sword').length).toBeLessThan(40);
    byId.mockRestore();
  });
});

describe('T-1862 all that is in stock', () => {
  it('is counted from the units kept, not from the things one by one', () => {
    const w = flat('stock');
    for (let k = 0; k < 60; k += 1) w.spawnItem(k % 2 === 0 ? 'raw_stone' : 'log', k % 2 === 0 ? 'granite' : 'oak', w.index(10 + (k % 30), 20 + Math.floor(k / 30), Z));
    w.step(1);
    const items = w.readers.of<ItemsReader>('13');
    items.countAvailable({});
    const get = vi.spyOn(w.game.world.entities, 'get');
    expect(items.countAvailable({})).toBe(60);
    expect(get.mock.calls.length).toBeLessThan(10);
    get.mockRestore();
  });
});

describe('T-1862 the finest piece there is', () => {
  it('is looked for among what is made in qualities, not in the stone and the wood', () => {
    const w = flat('fine');
    for (let k = 0; k < 60; k += 1) w.spawnItem('raw_stone', 'granite', w.index(10 + (k % 30), 20 + Math.floor(k / 30), Z));
    w.spawnItem('table', 'granite', w.index(12, 24, Z), 1, 3);
    w.spawnItem('table', 'granite', w.index(13, 24, Z), 1, 1);
    w.step(1);
    const items = w.readers.of<ItemsReader>('13');
    items.countAvailable({ minQuality: 2 });
    const get = vi.spyOn(w.game.world.entities, 'get');
    expect(items.countAvailable({ minQuality: 2 })).toBe(1);
    expect(items.countMatching({ minQuality: 1 })).toBe(2);
    expect(get.mock.calls.length).toBeLessThan(30);
    get.mockRestore();
  });
});

describe('T-1862 a rain', () => {
  it('looks up only the water in the columns it wets', () => {
    const w = flat('rain');
    const { map } = w;
    const { freezer } = w.game.world.scheduler.byId('04') as FluidsSystem;
    const ground = Array.from({ length: map.w * map.h }, (_, k) => k + Z * map.w * map.h).filter((t) => map.hasFlag(t, TileFlag.Outdoor));
    expect(ground.length).toBeGreaterThan(500);
    // Water come and gone that nobody has noted yet.
    for (const [k, t] of ground.entries()) if (k % 97 === 0) map.fluid[t] = 3;
    freezer.outdoor.push(ground[1]!, ground[2]!);
    freezer.outdoor.sort((a, b) => a - b);
    const belongs = vi.spyOn(freezer as unknown as { belongs: (t: TileIndex) => boolean }, 'belongs');
    freezer.tilesChanged(ground);
    const looked = belongs.mock.calls.length;
    belongs.mockRestore();
    const found = freezer.outdoor.slice();
    freezer.scan();
    expect(found).toEqual(freezer.outdoor);
    expect(found.length).toBeGreaterThan(5);
    expect(looked).toBeLessThan((ground.length * map.d) / 8);
  });

  it('asks the rooms\' own tiles and not the land\'s', () => {
    const w = flat('rooms');
    const { map } = w;
    const room = Array.from({ length: 9 }, (_, k) => w.index(20 + (k % 3), 20 + Math.floor(k / 3), Z));
    const dirty: EntityId[] = [];
    const zoneAt = new Map(room.map((t) => [t, 7]));
    const asked = vi.spyOn(zoneAt, 'get');
    const store = { host: { zones: { zoneAt, typeIdOf: () => 'hearth_hall' } }, map, isRoomType: () => true, markDirty: (z: EntityId) => dirty.push(z) };
    Object.setPrototypeOf(store, RoomStore.prototype);
    const mark = (tiles: readonly TileIndex[]): number[] => { dirty.length = 0; (store as unknown as RoomStore).markTiles(tiles); return [...new Set(dirty)]; };
    const far = Array.from({ length: 400 }, (_, k) => w.index(40 + (k % 20), 40 + Math.floor(k / 20), Z));
    expect(mark(far)).toEqual([]);
    expect(mark([...far, w.index(19, 19, Z)])).toEqual([7]);
    expect(mark([w.index(19, 19, Z)])).toEqual([7]);
    expect(mark([w.index(18, 19, Z)])).toEqual([]);
    expect(asked.mock.calls.length).toBeLessThan(40);
  });
});

describe('T-1862 the traders\' news', () => {
  it('looks at each place the hall knows once, however much it lacks', () => {
    const registry = contentRegistry();
    const map = generate('t1862-news', WORLD_SIZE_STANDARD, registry);
    const home = map.regions.find((r) => !['ocean', 'glacier'].includes(r.biome) && !Object.values(map.civHomes).includes(r.id) && placesInReach(map, r.id, registry).length > 5)!.id;
    const system = new SortiesSystem({ spec: { regionId: home }, world: map });
    const game = new HeadlessGame({ seed: map.seed, world: 'empty', worldMap: map, systems: [system] });
    let told = 0;
    const talk = (): void => { told += 1; system.handle({ type: 'CaravanAtDepot', civ: 'hillfolk', partyId: 1, depotId: 1 } as never, { world: game.world, tick: (NEWS_YEAR + told) * TICKS_PER_YEAR, emit: () => undefined } as unknown as TickContext); };
    for (let k = 0; k < 4; k += 1) talk();
    const known = system.reader().places().length;
    expect(known).toBeGreaterThan(1);
    const inside = system as unknown as { lacks: () => readonly string[]; view: (place: unknown) => unknown };
    vi.spyOn(inside, 'lacks').mockReturnValue(Array.from({ length: 12 }, (_, k) => `nothing_${k}`));
    const view = vi.spyOn(inside, 'view');
    talk();
    expect(view.mock.calls.length).toBeLessThan(3 * known + 3);
    vi.restoreAllMocks();
  });
});

describe('T-1862 the cavern under the hall', () => {
  it('whoever comes up is told the way by a walk from the hearth that ends where he stands', () => {
    const { w, beast } = hallOverCavern();
    beast(20);
    w.step(1);
    const { map } = w;
    const all = walked(w);
    const shut = Array.from({ length: map.tileCount }, (_, t) => t).filter((t) => map.zOf(t) === G && map.kindAt(t) === TileKind.Floor);
    const view = (readers: TestWorld['readers']) => ({ world: w.game.world, readers });
    // The whole walk, by a hall that asks for a tile no way leads to.
    const whole = new WaysUp(view(all.readers) as never, [shut], []);
    expect(whole.leads(w.index(0, 0, G))).toBe(false);
    const hearth = hearthSide(view(w.readers) as never)!;
    const near = walked(w);
    const ways = new WaysUp(view(near.readers) as never, [shut], []);
    expect(near.count()).toBe(0);
    expect(ways.leads(hearth)).toBe(true);
    expect(near.count()).toBe(0);
    const foot = w.index(12, 12, G);
    expect(ways.leg(foot)).toBe(whole.leg(foot));
    expect(near.count()).toBeLessThan(all.count() / 2);
    // It goes on from where it stopped, and says the same of every tile.
    for (const t of shut) { expect(ways.leads(t)).toBe(whole.leads(t)); expect(ways.leg(t)).toBe(whole.leg(t)); }
  });

  it('with no other shore there is none to walk to', () => {
    const w = flat('shore');
    const ground = cavernRoom(w, 1, 12, 40, 10, 14);
    w.step(1);
    const hall = w.readers.pathing.labelOf(ground[0]!, 'walker');
    const label = vi.spyOn(w.readers.pathing, 'labelOf');
    const { map } = w;
    const level = map.w * map.h;
    const low = CAVERN_BANDS[1]![0];
    let floors = 0;
    for (let t = 0; t < low * level; t += 1) if (map.kindAt(t) === TileKind.Floor) floors += 1;
    expect(farShoreOf(map, w.readers.pathing, 1, hall)).toBeNull();
    expect(label.mock.calls.length).toBeGreaterThan(0);
    expect(label.mock.calls.length).toBeLessThanOrEqual(floors);
    label.mockRestore();
  });
});

describe('T-1862 a drink on the far side of the foe', () => {
  it('is walked to round him by the fewest steps, and a long way is not kept tile by tile', () => {
    const w = flat('foe');
    const from = w.index(4, 40, Z);
    const id = w.spawnDwarf({ at: from });
    // The foe holds a strip across the land but for its north end.
    const foe = new Set<TileIndex>();
    for (let y = 6; y < w.map.h; y += 1) foe.add(w.index(20, y, Z));
    const edges = w.readers.pathing.searchEdges('walker', { faction: 'fortress' });
    const steps = new Map<TileIndex, number>([[from, 0]]);
    for (const at of steps.keys()) edges(at, (to) => { if (!steps.has(to) && !foe.has(to)) steps.set(to, (steps.get(at) as number) + 1); });
    const view = { world: w.game.world, readers: w.readers } as never;
    const places = [w.index(60, 60, Z), w.index(22, 60, Z), w.index(60, 8, Z), w.index(20, 30, Z)];
    const best = places.map((t) => steps.get(t) ?? 1e9);
    const way = new WayRoundFoe(view, id, from, foe);
    const kept = vi.spyOn(Map.prototype, 'set');
    const found = way.nearest(places);
    const near = way.nearest([w.index(6, 41, Z), from, w.index(20, 30, Z)]);
    const sets = kept.mock.calls.length;
    kept.mockRestore();
    expect(found).toBe(best.indexOf(Math.min(...best)));
    expect(near).toBe(1);
    expect(steps.size).toBeGreaterThan(4000);
    expect(sets).toBeLessThan(1500);
    expect(way.nearest([w.index(20, 30, Z)])).toBe(-1);
    expect(way.nearest([w.index(20, 30, Z), places[1]!, places[0]!])).toBe(steps.get(places[1]!)! <= steps.get(places[0]!)! ? 1 : 2);
  });
});

describe('T-1862 the one drink there is', () => {
  it('a hall of thirsty dwarves finds whether a way leads to it by few steps, and one that is shut off by one search', () => {
    const w = flat('thirst');
    const dwarves = Array.from({ length: 6 }, (_, k) => w.spawnDwarf({ at: w.index(4 + k, 40, Z) }));
    const at = (k: number): TileIndex => w.index(4 + k, 40, Z);
    // The foe holds a strip across the land but for its north end, and a ring round one place.
    const foe = new Set<TileIndex>();
    for (let y = 6; y < w.map.h; y += 1) foe.add(w.index(20, y, Z));
    for (let y = 60; y <= 64; y += 1) for (let x = 60; x <= 64; x += 1) if (x !== 62 || y !== 62) foe.add(w.index(x, y, Z));
    const edges = w.readers.pathing.searchEdges('walker', { faction: 'fortress' });
    const reached = new Set<TileIndex>([at(0)]);
    for (const t of reached) edges(t, (to) => { if (!foe.has(to)) reached.add(to); });
    const counted = walked(w);
    const view = { world: w.game.world, readers: counted.readers } as never;
    const [barrel, shut] = [w.index(24, 30, Z), w.index(62, 62, Z)];
    for (const [k, id] of dwarves.entries()) expect(new WayRoundFoe(view, id, at(k), foe).nearest([barrel])).toBe(0);
    expect(counted.count()).toBeLessThan(reached.size / 2);
    const before = counted.count();
    for (const [k, id] of dwarves.entries()) expect(new WayRoundFoe(view, id, at(k), foe).nearest([shut])).toBe(-1);
    expect(counted.count() - before).toBeLessThanOrEqual(reached.size);
    // The same as the whole walk says, for whatever place, one way asked of place after place too.
    const one = new WayRoundFoe(view, dwarves[0]!, at(0), foe);
    for (let t = w.index(0, 0, Z); t < w.index(0, 0, Z) + w.map.w * w.map.h; t += 131) {
      expect(new WayRoundFoe(view, dwarves[1]!, at(1), foe).nearest([t])).toBe(reached.has(t) ? 0 : -1);
      expect(one.nearest([t])).toBe(reached.has(t) ? 0 : -1);
    }
  });
});

describe('T-1862 a wave comes on', () => {
  it('by its own side of the map, and the others are not walked to', () => {
    const w = flat('wave');
    const goal = w.index(Math.floor(w.map.w / 2), 12, Z);
    const ctx = (readers: TestWorld['readers']): TickContext => ({ world: w.game.world, readers }) as unknown as TickContext;
    const north = walked(w);
    const south = walked(w);
    const by = clearWayIn(ctx(north.readers), [], [goal], 'n', 3) as { tiles: readonly TileIndex[] };
    expect(by.tiles.length).toBeGreaterThan(0);
    expect(by.tiles.every((t) => w.map.yOf(t) < 5)).toBe(true);
    clearWayIn(ctx(south.readers), [], [goal], 's', 3);
    expect(north.count()).toBeLessThan(south.count() * 0.75);
  });

  it('a search by steps asks for no cost', () => {
    const w = flat('steps');
    const { graph } = w.game.pathing;
    const cost = vi.spyOn(graph, 'cost');
    const edges = w.readers.pathing.searchEdges('walker');
    const to: TileIndex[] = [];
    edges(w.index(30, 30, Z), (t) => { to.push(t); });
    expect(to).toHaveLength(8);
    expect(cost).not.toHaveBeenCalled();
    cost.mockRestore();
  });
});
