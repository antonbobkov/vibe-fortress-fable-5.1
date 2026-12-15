/**
 * T-1161 pass 7: the reference fortress's new day cut further (portable wealth, a caravan's goods, the hourly sweep,
 * the water's pressure search, the calls for patients), each deciding as the full read did.
 */
import { describe, expect, it } from 'vitest';
import { C } from '@core/components';
import { FLUID_MAX_LEVEL } from '@core/constants';
import { TileKind, isSolidBottomed, FLUID_FROZEN_BIT, FLUID_LEVEL_MASK, FLUID_TYPE_BIT } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader, ItemsSystem } from '@systems/items';
import { ItemSearch, type ItemFilter, type SearchHost, type SearchOptions } from '@systems/items/search';
import type { StockpileStore } from '@systems/items/stockpiles';
import { PRESSURE_SEARCH_LIMIT } from '@systems/fluids/constants';
import type { FluidSim } from '@systems/fluids';
import type { Job } from '@systems/jobs/state';
import { RENOWN_PORTABLE_CAP } from '@systems/threats/constants';
import { TestWorld } from '../scenarios/test-world';
import { rect } from '../scenarios/m1-helpers';
import { harness } from './fluids/harness';
import { ItemSearch as LegacySearch } from './items/legacy-search';

const Z = 32;

interface Core {
  create(type: number, material: number, at: number | { containerId: EntityId }, count?: number): EntityId;
  putIn(itemId: EntityId, containerId: EntityId): boolean;
}

interface HaulingInside {
  readonly noHome: EntityId[];
  foreignMaybe: Set<EntityId> | null;
  foreignTiles: unknown;
  foreignTilesKey: number;
}

function world(seed: string): TestWorld {
  return new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
}

describe('T-1161 pass 7: portable wealth in one walk', () => {
  it('the first read at a cap, which writes the terms, gives what the kept terms give after', () => {
    const w = world('t1161-p7-portable');
    const items = w.readers.of<ItemsReader>('13');
    for (let k = 0; k < 400; k += 1) {
      const [type, mat] = k % 3 === 0 ? ['mug', 'gold'] : k % 3 === 1 ? ['stone_block', 'granite'] : ['easy_meal', 'meal'];
      w.spawnItem(type as string, mat as string, w.index(4 + (k % 40), 12 + Math.floor(k / 40), Z), 1 + (k % 4));
    }
    const first = items.portableWealth(RENOWN_PORTABLE_CAP);
    expect(first.goods).toBeGreaterThan(0);
    expect(first.food).toBeGreaterThan(0);
    // Read again from the kept terms, then written afresh at another cap and back.
    expect(items.portableWealth(RENOWN_PORTABLE_CAP)).toEqual(first);
    items.portableWealth(RENOWN_PORTABLE_CAP * 2);
    expect(items.portableWealth(RENOWN_PORTABLE_CAP)).toEqual(first);
  });
});

describe('T-1161 pass 7: a new good written in its container', () => {
  it('leaves the item, the container, the counts and the wealth as one made outside and put in', () => {
    const w = world('t1161-p7-into');
    const core = (w.game.world.scheduler.byId('13') as unknown as { core: Core }).core;
    const items = w.readers.of<ItemsReader>('13');
    const types = w.game.registry.table('items');
    const mats = w.game.registry.table('materials');
    const bins = [w.spawnItem('bin', 'pine', w.index(10, 10, Z)), w.spawnItem('bin', 'pine', w.index(12, 10, Z))] as const;
    const barrels = [w.spawnItem('barrel', 'pine', w.index(10, 12, Z)), w.spawnItem('barrel', 'pine', w.index(12, 12, Z))] as const;
    const entities = w.game.world.entities;
    const record = (id: EntityId): Record<string, unknown> => {
      const { containerId: _c, ...rest } = entities.get(id, C.Item) as unknown as Record<string, unknown>;
      return rest;
    };
    const madeIn = (type: string, mat: string, holder: EntityId, count: number): EntityId => core.create(types.index(type), mats.index(mat), { containerId: holder }, count);
    const putIn = (type: string, mat: string, holder: EntityId, count: number): EntityId => {
      const id = core.create(types.index(type), mats.index(mat), w.index(30, 30, Z), count);
      core.putIn(id, holder);
      return id;
    };
    const before = { mugs: items.count('mug') };
    for (let k = 0; k < 6; k += 1) {
      const a = madeIn('mug', 'gold', bins[0], 1);
      const b = putIn('mug', 'gold', bins[1], 1);
      expect(entities.get(a, C.Item)?.containerId).toBe(bins[0]);
      expect(entities.get(b, C.Item)?.containerId).toBe(bins[1]);
      expect(record(a)).toEqual(record(b));
      expect(entities.has(a, C.Position)).toBe(false);
    }
    // The same contents, item for item (the ids of the one made in come first).
    const contents = (c: EntityId): number => (entities.get(c, C.Container)?.contents ?? []).length;
    expect(contents(bins[0])).toBe(contents(bins[1]));
    // Drink by the unit: the barrel fills, and a good with no room lands on the barrel's tile, as `putIn` refuses it.
    const room = items.room(barrels[0]);
    const fill = madeIn('drink', 'ale', barrels[0], room);
    expect(entities.get(fill, C.Item)?.containerId).toBe(barrels[0]);
    const over = madeIn('drink', 'ale', barrels[0], 1);
    expect(entities.get(over, C.Item)?.containerId).toBe(0);
    expect(items.tileOf(over)).toBe(w.index(10, 12, Z));
    // A container is never made inside an item container.
    const inner = madeIn('bin', 'pine', bins[0], 1);
    expect(entities.get(inner, C.Item)?.containerId).toBe(0);
    expect(items.tileOf(inner)).toBe(w.index(10, 10, Z));
    // The counts counted each good once.
    expect(items.count('mug')).toBe(before.mugs + 12);
  });

  it('into a pack animal, as a caravan loads it', () => {
    const w = world('t1161-p7-animal');
    const core = (w.game.world.scheduler.byId('13') as unknown as { core: Core }).core;
    const types = w.game.registry.table('items');
    const mats = w.game.registry.table('materials');
    const entities = w.game.world.entities;
    const mule = w.game.world.services.spawn.creature(w.game.registry.table('creatures').index('mule'), w.index(20, 20, Z), 'trader:mountainhome');
    entities.add(mule, C.Container, { contents: [], capacity: Number.MAX_SAFE_INTEGER, classId: 'wagon' });
    const made = Array.from({ length: 20 }, () => core.create(types.index('mug'), mats.index('gold'), { containerId: mule }, 1));
    expect(entities.get(mule, C.Container)?.contents).toEqual([...made].sort((a, b) => a - b));
    for (const id of made) expect(entities.get(id, C.Item)?.containerId).toBe(mule);
  });
});

describe('T-1161 pass 7: the hourly sweep reads only the goods that may lie on a stockpile', () => {
  it('every good without a home lying loose on a stockpile tile is among those it reads', () => {
    const w = world('t1161-p7-sweep');
    const apply = (cmd: Record<string, unknown>): void => { w.game.world.applyCommand(cmd as never); };
    const system = w.game.world.scheduler.byId('13') as unknown as { hauling: HaulingInside; stockpiles: StockpileStore };
    const hauling = system.hauling;
    const store = system.stockpiles;
    // A wood stockpile wide enough that stone in its middle finds no tile out of the way, and no stockpile for stone.
    const wide = w.zone('stockpile', rect(w, 10, 10, Z, 27, 27));
    apply({ type: 'SetStockpileFilter', zoneId: wide, filter: 'wood' });
    for (let k = 0; k < 30; k += 1) w.spawnItem('raw_stone', 'granite', w.index(20 + (k % 6), 20 + Math.floor(k / 6), Z));
    for (let k = 0; k < 10; k += 1) w.spawnItem('raw_stone', 'granite', w.index(50 + k, 50, Z));
    w.spawnDwarf({ at: w.index(45, 45, Z) });
    const reader = w.readers.of<ItemsReader>('13');
    const lying = (): EntityId[] => hauling.noHome.filter((id) => {
      const it = w.game.world.entities.get(id, C.Item);
      return it !== undefined && it.containerId === 0 && it.carriedBy === 0 && store.stockpileAt(reader.tileOf(id)) !== 0;
    });
    let checked = 0;
    for (let t = 0; t < 40; t += 1) {
      w.step(25);
      if (t === 12) {
        // A stockpile laid under goods without a home: the sweep reads the tiles again.
        const more = w.zone('stockpile', rect(w, 48, 48, Z, 14, 5));
        apply({ type: 'SetStockpileFilter', zoneId: more, filter: 'wood' });
      }
      if (t === 24) apply({ type: 'SetStockpileFilter', zoneId: wide, filter: 'stone' });
      const maybe = hauling.foreignMaybe;
      if (maybe === null || hauling.foreignTiles !== store.tiles || hauling.foreignTilesKey !== store.tiles.changes) continue;
      for (const id of lying()) {
        expect(maybe.has(id)).toBe(true);
        checked += 1;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

describe("T-1161 pass 7: the water's pressure search", () => {
  /** `bfsHead` as it read the neighbours before: `neighbors6` and the fluid tests one by one. */
  function plainHead(sim: FluidSim, t: TileIndex, targetZ: number, magma: boolean): number {
    const map = sim.map;
    const seen = new Set<TileIndex>([t]);
    const queue = [t];
    const full = (y: TileIndex): boolean => {
      const f = map.fluid[y] as number;
      return (f & FLUID_LEVEL_MASK) === FLUID_MAX_LEVEL && ((f & FLUID_TYPE_BIT) !== 0) === magma && (f & FLUID_FROZEN_BIT) === 0 && sim.passable(y, magma);
    };
    for (let head = 0, n = 0; head < queue.length && n < PRESSURE_SEARCH_LIMIT; n += 1) {
      const x = queue[head] as TileIndex;
      head += 1;
      if (map.zOf(x) > targetZ && sim.level(x) === FLUID_MAX_LEVEL) return x;
      for (const y of map.neighbors6(x)) {
        if (seen.has(y) || !full(y)) continue;
        if (y === map.above(x) && isSolidBottomed(map.kindAt(y))) continue;
        if (y === map.below(x) && isSolidBottomed(map.kindAt(x))) continue;
        seen.add(y);
        queue.push(y);
      }
    }
    return -1;
  }

  it('finds the head a plain breadth-first walk finds, from every full tile of a body with floors and gates', () => {
    const h = harness('t1161-p7-head', 10, 10, 5);
    const { map, sim } = h;
    for (let z = 1; z <= 3; z += 1) {
      for (let y = 1; y <= 8; y += 1) {
        for (let x = 1; x <= 8; x += 1) {
          const i = map.index(x, y, z);
          // Some floors (closed bottoms), some walls, the rest open; a gate shut on two tiles.
          const kind = (x * 7 + y * 3 + z) % 9 === 0 ? TileKind.Wall : (x + y * 5 + z * 2) % 4 === 0 ? TileKind.Floor : TileKind.Open;
          map.setKind(i, kind, 1);
          if (kind !== TileKind.Wall) map.fluid[i] = (x + y) % 11 === 0 ? 3 : FLUID_MAX_LEVEL;
        }
      }
    }
    h.fluidBlocked.add(map.index(4, 4, 2));
    h.fluidBlocked.add(map.index(5, 6, 1));
    let found = 0;
    for (let i = 0; i < map.tileCount; i += 1) {
      if (sim.level(i) !== FLUID_MAX_LEVEL) continue;
      for (const targetZ of [0, 1, 2]) {
        (sim as unknown as { budget: number }).budget = 1_000_000;
        const head = sim.bfsHead(i, targetZ, false);
        expect(head).toBe(plainHead(sim, i, targetZ, false));
        if (head >= 0) found += 1;
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('T-1161 pass 7: the jobs that may call a worker', () => {
  it('are those marked to summon and those of 15, kept through jobs made and ended', () => {
    const w = world('t1161-p7-calls');
    const board = w.game.world.services.jobs as unknown as {
      readonly jobs: Map<number, Job>; readonly ids: number[]; mayCall: number[];
      create(key: string, spec: Record<string, unknown>): number; cancel(id: number, reason: string): void;
    };
    const made: number[] = [];
    for (let k = 0; k < 40; k += 1) {
      const tile = w.index(10 + k, 10, Z);
      made.push(board.create(`test:${k}`, {
        type: 'haul_to_stockpile', target: { kind: 'tile', ref: tile }, workTile: tile, inputs: [],
        ...(k % 5 === 0 ? { data: { summon: true } } : {}),
      }));
    }
    for (let k = 0; k < made.length; k += 3) board.cancel(made[k] as number, 'test');
    const expected = board.ids.filter((id) => {
      const job = board.jobs.get(id) as Job;
      return job.data['summon'] === true || job.producer === 'health';
    });
    expect(board.mayCall).toEqual(expected);
    expect(board.ids).toEqual([...board.ids].sort((a, b) => a - b));
    expect(board.ids.length).toBe(board.jobs.size);
  });
});

describe('T-1161 pass 7: the barrelled drinks ranked once from a tile', () => {
  it('finds what the oracle finds through reservations, a barrel moved and a new barrel, from the same tile', () => {
    const w = world('t1161-p7-ranked');
    const system = w.game.world.scheduler.byId('13') as unknown as ItemsSystem;
    const core = system.core;
    w.zone('stockpile', rect(w, 10, 10, Z, 6, 5));
    w.zone('stockpile', rect(w, 40, 30, Z, 6, 5));
    w.zone('stockpile', rect(w, 28, 18, Z, 2, 2));
    const barrels: EntityId[] = [];
    const drinks: EntityId[] = [];
    const barrelAt = (x: number, y: number): void => {
      const barrel = w.spawnItem('barrel', 'oak', w.index(x, y, Z));
      barrels.push(barrel);
      drinks.push(w.spawnItem('drink', 'ale', { containerId: barrel }, 5));
    };
    for (let k = 0; k < 12; k += 1) barrelAt(10 + (k % 6), 10 + Math.floor(k / 6));
    for (let k = 0; k < 12; k += 1) barrelAt(40 + (k % 6), 30 + Math.floor(k / 6));
    w.step(2);
    const host: SearchHost = { core, entities: w.readers.entities, spatial: () => w.readers.spatial,
      pathing: () => w.readers.pathing, stockpileAt: (t) => system.stockpiles.stockpileAt(t) };
    const search = new ItemSearch(host);
    const legacy = new LegacySearch(host);
    const filter: ItemFilter = { drinkable: true };
    const opts: SearchOptions = { reservable: true, stockpiledContainerClass: 'barrel' };
    const from = w.index(30, 20, Z);
    const both = (): EntityId => {
      const id = search.findItem(filter, from, 'walker', opts);
      expect(id).toBe(legacy.findItem(filter, from, 'walker', opts));
      return id;
    };
    const seen: EntityId[] = [];
    for (let k = 0; k < 6; k += 1) {
      const id = both();
      expect(id).not.toBe(0);
      seen.push(id);
      // Twice from the kept ranking, then the drink is taken.
      expect(both()).toBe(id);
      core.reserve(id, 99);
    }
    expect(new Set(seen).size).toBe(6);
    // The nearest free barrel moved beside the tile, and a new one put nearer still: each is found.
    const next = both();
    core.dropAt(barrels[drinks.indexOf(next)] as EntityId, w.index(29, 19, Z));
    expect(both()).toBe(next);
    core.dropAt(barrels[drinks.indexOf(next)] as EntityId, w.index(15, 14, Z));
    expect(both()).not.toBe(next);
    barrelAt(28, 18);
    expect(both()).toBe(drinks[drinks.length - 1]);
  });
});
