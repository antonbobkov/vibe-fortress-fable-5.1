/**
 * T-1796: whether a sheltering civilian's job finds what it lacks inside the shelter is asked of the goods that lie there,
 * not of the hall's whole stock for every dwarf, job and tick; the answer is the one the whole search gives, and it is
 * read afresh each time, so it follows whatever is brought, taken, reserved, forbidden or shut away.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C, ItemFlag } from '@core/components';
import { PRIORITY_MAX } from '@core/constants';
import { FluidType, Map3D, TileKind } from '@core/map3d';
import type { TickContext } from '@core/system';
import type { EntityId, TileIndex } from '@core/types';
import { water, waterAmong, waterStands } from '@systems/dwarves/activities';
import { ItemSearch } from '@systems/items';
import type { JobBoard, JobsReader } from '@systems/jobs';
import { TestWorld } from '../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z - 7;
const OUTSIDE = 40;

/** A hearth hall in a long chamber, a wall ordered inside it, and forty stacks of blocks at the chamber's far end, none in the hall. */
function hall(seed: string, dwarves = 2) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
  w.digRoom(14, 14, Z, 34, 14);
  for (let y = 14; y < 28; y += 1) for (let x = 14; x < 48; x += 1) w.discover(w.index(x, y, Z));
  w.build('hearth', w.index(20, 20, Z), 'granite');
  const tiles: TileIndex[] = [];
  for (let y = 17; y < 24; y += 1) for (let x = 17; x < 24; x += 1) tiles.push(w.index(x, y, Z));
  w.zone('hearth_hall', tiles);
  const ids: EntityId[] = [];
  for (let k = 0; k < dwarves; k += 1) ids.push(w.spawnDwarf({ at: w.index(18 + (k % 5), 21 + Math.floor(k / 5), Z) }));
  for (const id of ids) w.setLabor(id, 'masonry', true);
  for (let k = 0; k < OUTSIDE; k += 1) w.spawnItem('stone_block', 'granite', w.index(38 + (k % 10), 15 + Math.floor(k / 10), Z));
  expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
  w.step(20);
  expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'wall', origin: w.index(18, 19, Z), orientation: 0, materialChoice: 0, priority: 4 }).ok).toBe(true);
  w.step(1);
  const board = w.game.world.services.jobs as JobBoard;
  const jobs = w.readers.of<JobsReader>('11');
  const items = w.game.world.services.items!;
  return { w, ids, board, jobs, items };
}

describe('T-1796 a sheltering civilian looks for what a job lacks among the goods in its shelter', () => {
  it('searches the whole stock at no tick, and reads no thing outside the hall', () => {
    const { w, ids, jobs, board } = hall('t1796-count', 10);
    const whole = vi.spyOn(ItemSearch.prototype, 'findItems');
    const within = vi.spyOn(ItemSearch.prototype, 'foundWithin');
    const read = vi.spyOn(ItemSearch.prototype as unknown as { acceptable(id: EntityId): TileIndex }, 'acceptable');
    let asked = 0;
    let searched = 0;
    let things = 0;
    for (let tick = 0; tick < 10; tick += 1) {
      w.step(1);
      for (const spy of [whole, within, read]) spy.mockClear();
      for (const id of ids) expect(jobs.hasUrgent(id, PRIORITY_MAX)).toBe(false);
      asked += within.mock.calls.length;
      searched += whole.mock.calls.length;
      things += read.mock.calls.length;
    }
    vi.restoreAllMocks();
    expect(board.ids.some((id) => board.jobs.get(id)?.state === 'open' && (board.jobs.get(id)?.inputs.length ?? 0) > 0)).toBe(true);
    // One question a dwarf and tick, of the wall's block; the forty stacks outside are not looked at for any of them.
    expect(asked).toBe(100);
    expect(searched).toBe(0);
    expect(things).toBe(0);
  });

  it('does not ask it for a dwarf the job is not for', () => {
    const { w, ids, jobs, board } = hall('t1796-labor');
    const job = board.ids.map((id) => board.jobs.get(id)!).find((j) => j.state === 'open' && j.inputs.length > 0)!;
    const within = vi.spyOn(ItemSearch.prototype, 'foundWithin');
    job.data['excludeWorker'] = ids[0]!;
    expect(jobs.hasUrgent(ids[0]!, PRIORITY_MAX)).toBe(false);
    expect(within).not.toHaveBeenCalled();
    w.spawnItem('stone_block', 'granite', w.index(22, 18, Z));
    expect(jobs.hasUrgent(ids[0]!, PRIORITY_MAX)).toBe(false);
    expect(jobs.hasUrgent(ids[1]!, PRIORITY_MAX)).toBe(true);
    vi.restoreAllMocks();
  });

  it('follows each change of a thing within one tick, as the whole search does', () => {
    const { w, ids, jobs, items, board } = hall('t1796-changes');
    const source = board.items;
    const job = board.ids.map((id) => board.jobs.get(id)!).find((j) => j.state === 'open' && j.inputs.length > 0)!;
    const input = job.inputs[0]!;
    const area = new Set<TileIndex>();
    for (let y = 17; y < 24; y += 1) for (let x = 17; x < 24; x += 1) area.add(w.index(x, y, Z));
    const from = w.game.movement.tileOf(ids[0]!);
    const urgent = (): boolean => {
      const whole = source.findItems(input.filter, 1, from, (t) => area.has(t)).length > 0;
      expect(source.foundWithin!(input.filter, 1, false, from, area)).toBe(whole);
      expect(jobs.hasUrgent(ids[0]!, PRIORITY_MAX)).toBe(whole);
      return whole;
    };
    const inHall = w.index(22, 18, Z);
    const far = w.index(40, 24, Z);
    expect(urgent()).toBe(false);
    const block = w.spawnItem('stone_block', 'granite', inHall);
    expect(urgent()).toBe(true);
    items.setFlag(block, ItemFlag.Forbidden, true);
    expect(urgent()).toBe(false);
    items.setFlag(block, ItemFlag.Forbidden, false);
    expect(urgent()).toBe(true);
    items.reserve(block, 9999);
    expect(urgent()).toBe(false);
    items.release(block);
    expect(urgent()).toBe(true);
    items.dropAt(block, far);
    expect(urgent()).toBe(false);
    // In a bin: where the bin stands is where it lies.
    const bin = w.spawnItem('bin', 'oak', far);
    expect(items.putIn(block, bin)).toBe(true);
    expect(urgent()).toBe(false);
    items.dropAt(bin, inHall);
    expect(urgent()).toBe(true);
    items.setFlag(bin, ItemFlag.Forbidden, true);
    expect(urgent()).toBe(false);
    items.setFlag(bin, ItemFlag.Forbidden, false);
    items.attachToCarrier(bin, ids[1]!);
    expect(urgent()).toBe(false);
    items.dropAt(bin, inHall);
    expect(urgent()).toBe(true);
    // Deep water over it, and no water again.
    w.setFluid(inHall, 6);
    expect(urgent()).toBe(false);
    w.setFluid(inHall, 0);
    expect(urgent()).toBe(true);
    items.destroy(block, 'test');
    expect(urgent()).toBe(false);
  });

  it('10 looks no farther than the shelter for a drink that only the shelter may give, and takes one that is brought in', () => {
    const { w, ids } = hall('t1796-drink', 1);
    const id = ids[0]!;
    const far = w.spawnItem('barrel', 'oak', w.index(40, 24, Z));
    const drink = w.spawnItem('drink', 'ale', w.index(41, 24, Z), 10);
    const items = w.game.world.services.items!;
    expect(items.putIn(drink, far)).toBe(true);
    w.setNeed(id, 'thirst', 55);
    const one = vi.spyOn(ItemSearch.prototype, 'findItem');
    const many = vi.spyOn(ItemSearch.prototype, 'findItems');
    const within = vi.spyOn(ItemSearch.prototype, 'foundWithin');
    for (let tick = 0; tick < 5; tick += 1) {
      w.step(1);
      expect(w.game.world.entities.get(id, C.Brain)?.behavior).toBe('retreat');
    }
    const drinks = [...one.mock.calls, ...many.mock.calls].filter(([filter]) => filter.drinkable === true);
    expect(drinks).toEqual([]);
    expect(within.mock.calls.some(([filter]) => filter.drinkable === true)).toBe(true);
    vi.restoreAllMocks();
    items.dropAt(far, w.index(22, 18, Z));
    w.until(() => w.game.world.entities.get(id, C.Brain)?.activity === 'thirst', 1500);
    expect(w.game.world.entities.get(id, C.Brain)?.activity).toBe('thirst');
  });

  it('finds the water of an area as the search over the map does, near and deep, from anywhere', () => {
    const w = new TestWorld({ seed: 't1796-water', world: 'flat-test', embark: 'none' });
    w.digRoom(14, 14, Z, 20, 10);
    w.digRoom(24, 16, Z - 1, 3, 3);
    // A pool on the level below, open above it, and a puddle, a deep place, and a pool of magma on the chamber's own level.
    w.carve(w.index(25, 17, Z), TileKind.Open);
    w.setFluid(w.index(25, 17, Z - 1), 6);
    w.setFluid(w.index(16, 22, Z), 2);
    w.setFluid(w.index(17, 22, Z), 4);
    w.map.fluid[w.index(30, 20, Z)] = Map3D.packFluid(3, FluidType.Magma);
    w.spawnDwarf({ at: w.index(20, 15, Z) });
    w.step(1);
    const ctx = { world: w.game.world, readers: w.readers } as unknown as TickContext;
    const chamber: TileIndex[] = [];
    for (let y = 14; y < 24; y += 1) for (let x = 14; x < 34; x += 1) chamber.push(w.index(x, y, Z));
    for (let y = 16; y < 19; y += 1) for (let x = 24; x < 27; x += 1) chamber.push(w.index(x, y, Z - 1));
    const areas = [...chamber.map((t) => new Set([t])), new Set(chamber), new Set(chamber.filter((t) => w.map.xOf(t) > 21)), new Set(chamber.filter((t) => w.map.yOf(t) > 19))];
    let found = 0;
    for (const area of areas) for (const from of [w.index(20, 15, Z), w.index(33, 23, Z), w.index(24, 16, Z - 1), w.index(15, 23, Z)]) {
      for (const [levels, searched] of [[undefined, undefined], [0, -1], [w.map.d, 0]] as const) {
        const at = water(ctx, from, (t) => area.has(t), levels, searched);
        if (at >= 0) found += 1;
        expect(waterAmong(ctx, from, waterStands(w.map, area), (t) => area.has(t), levels, searched), `${from} ${area.size} ${levels}`).toBe(at);
      }
    }
    expect(found).toBeGreaterThan(100);
  });

  it('counts units over the stacks in the area only', () => {
    const { w, ids, board } = hall('t1796-units');
    const source = board.items;
    const type = board.registry.table('items').index('bar');
    const area = new Set<TileIndex>([w.index(22, 18, Z), w.index(23, 18, Z)]);
    const from = w.game.movement.tileOf(ids[0]!);
    w.spawnItem('bar', 'iron', w.index(22, 18, Z), 2);
    w.spawnItem('bar', 'iron', w.index(23, 18, Z), 1);
    w.spawnItem('bar', 'iron', w.index(21, 18, Z), 5);
    for (const [n, want] of [[1, true], [3, true], [4, false]] as const) {
      expect(source.foundWithin!({ type }, n, true, from, area)).toBe(want);
      expect((source.findUnits!({ type }, n, from, false, (t) => area.has(t)).length > 0)).toBe(want);
    }
    expect(source.foundWithin!({ type }, 2, false, from, area)).toBe(true);
    expect(source.foundWithin!({ type }, 3, false, from, area)).toBe(false);
    expect(source.foundWithin!({ type }, 2, true, from, area, (t) => t !== w.index(22, 18, Z))).toBe(false);
  });
});
