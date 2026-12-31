/**
 * What a large hall is looked through for at an alarm, and while its goods wait for a bin. Each of these counts the
 * looking, not the time: what nothing has changed is not searched again, and what has changed is.
 */
import { describe, expect, it, vi } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { BuildingsReader } from '@systems/buildings';
import { retreatTile } from '@systems/defense/retreat';
import { shelterArea } from '@systems/dwarves/shelter';
import type { ItemsSystem } from '@systems/items';
import { TestWorld } from '../scenarios/test-world';

const z = FLAT_TEST_SURFACE_Z;
const flat = (seed: string): TestWorld => new TestWorld({ seed: `alarm-${seed}`, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });

/**
 * Indoors: the hall (x 21 to 27, y 20 to 26) with its hearth, its front gate west at (20, 23) with a passage beyond, and its cellar
 * (y 28 to 34) behind a door at (24, 27). Both doors lock on the alert.
 */
function hall(seed: string): { w: TestWorld; gate: EntityId; cellar: EntityId; tiles: TileIndex[] } {
  const w = flat(seed);
  const granite = w.game.registry.table('materials').index('granite');
  const terrain = w.game.world.services.terrain;
  const open = (x: number, y: number): boolean => (x >= 21 && x <= 27 && y >= 20 && y <= 26) || (x >= 16 && x <= 20 && y === 23) ||
    (x === 24 && y === 27) || (x >= 21 && x <= 27 && y >= 28 && y <= 34);
  for (let y = 19; y <= 35; y += 1) for (let x = 16; x <= 28; x += 1) {
    if (!open(x, y)) terrain.setKind(w.index(x, y, z), TileKind.Wall, granite);
    terrain.setFlag(w.index(x, y, z), TileFlag.Outdoor, false);
  }
  w.build('hearth', w.index(24, 22, z), 'granite');
  const [gate, cellar] = [w.index(20, 23, z), w.index(24, 27, z)].map((at) => w.build('door', at, 'oak')) as [EntityId, EntityId];
  for (const door of [gate, cellar]) expect(w.game.world.applyCommand({ type: 'SetDoorMode', buildingId: door, mode: 'lock_on_alert' }).ok).toBe(true);
  const tiles: TileIndex[] = [];
  for (let y = 20; y <= 26; y += 1) for (let x = 21; x <= 27; x += 1) tiles.push(w.index(x, y, z));
  w.step(2);
  return { w, gate, cellar, tiles };
}

describe('the doors that wait to lock at an alarm', () => {
  it('are searched for who holds them once, and again when a way is opened', () => {
    const { w, cellar } = hall('gates');
    const buildings = w.readers.of<BuildingsReader>('14');
    const [below] = [w.spawnDwarf({ at: w.index(24, 31, z) }), w.spawnDwarf({ at: w.index(22, 24, z) })];
    w.game.world.entities.remove(below, C.Brain);
    w.step(1);
    const search = vi.spyOn(w.game.world.readers.pathing, 'searchEdges');
    // The gate's own search is the one that asks for a walker's steps with no more said of him.
    const searches = (): number => search.mock.calls.filter(([cls, mover]) => cls === 'walker' && mover === undefined).length;
    expect(w.game.world.applyCommand({ type: 'SetAlert', level: 'hearth' }).ok).toBe(true);
    w.step(60);
    const before = searches();
    expect(before).toBeGreaterThan(0);
    w.step(200);
    expect(buildings.mechanismState(cellar), 'it still waits for the one below').toBe('lock_on_alert');
    expect(searches(), 'nothing has changed').toBe(before);
    w.carve(w.index(19, 22, z), TileKind.Floor);
    w.step(20);
    expect(searches(), 'a wall is gone').toBeGreaterThan(before);
  });
});

describe('the shelter a dwarf looks for at an alarm', () => {
  it('is found over ground that the dwarf before him has looked at', () => {
    const { w, tiles } = hall('shelter');
    expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'hearth_hall', tiles }).ok).toBe(true);
    const ids = [22, 23, 25, 26].map((x) => w.spawnDwarf({ at: w.index(x, 25, z) }));
    w.step(1);
    const shot = new Set(tiles);
    const ctx = { world: w.game.world, readers: w.readers } as never;
    const passable = vi.spyOn(w.readers.pathing, 'passable');
    const look = (id: EntityId): { tile: TileIndex; asked: number } => {
      passable.mockClear();
      return { tile: retreatTile(ctx, id, -1, (t) => shot.has(t)), asked: passable.mock.calls.length };
    };
    const first = look(ids[0]!);
    const second = look(ids[1]!);
    expect(second.asked).toBeLessThan(first.asked / 2);
    // Ground that has changed is looked at anew.
    const elsewhere = look(ids[2]!);
    expect(elsewhere.asked).toBeLessThan(first.asked / 2);
    w.carve(w.index(19, 22, z), TileKind.Floor);
    expect(look(ids[3]!).asked).toBeGreaterThan(first.asked / 2);
  });

  it('outside the hearth hall is one area for all who shelter there, until a door or a roof changes it', () => {
    const { w } = hall('area');
    const at = w.index(24, 31, z);
    const area = (): ReturnType<typeof shelterArea> => shelterArea(w.map, w.readers, at);
    const first = area();
    expect(first.tiles!.size).toBe(49);
    expect(area()).toBe(first);
    w.step(5);
    expect(area(), 'five ticks on').toBe(first);
    w.game.world.services.terrain.setFlag(w.index(27, 34, z), TileFlag.Outdoor, true);
    expect(area().tiles!.size, 'a corner under the open sky').toBe(48);
    for (let x = 21; x <= 27; x += 1) if (x !== 24) w.carve(w.index(x, 30, z), TileKind.Wall);
    expect(area().tiles!.has(w.index(24, 29, z)), 'through a gap in a wall').toBe(true);
    w.build('door', w.index(24, 30, z), 'oak');
    expect(area().tiles!.has(w.index(24, 29, z)), 'and a door in the gap').toBe(false);
  });
});

describe('goods that wait for a bin', () => {
  it('ask once whether the stockpile has an empty tile', () => {
    const w = flat('bins');
    const tiles = Array.from({ length: 24 }, (_, k) => w.index(20 + (k % 6), 20 + Math.floor(k / 6), z));
    expect(w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'stockpile', tiles }).ok).toBe(true);
    const store = (w.game.world.scheduler.byId('13') as ItemsSystem).stockpiles;
    w.step(1);
    const [pile] = store.all() as [EntityId];
    expect(w.game.world.applyCommand({ type: 'SetStockpileContainers', zoneId: pile, wants: { bin: 2 } }).ok).toBe(true);
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: { categories: ['bar'] } }).ok).toBe(true);
    for (let k = 0; k < 40; k += 1) w.spawnItem('bar', 'copper', w.index(40 + (k % 20), 40 + Math.floor(k / 20), z));
    w.spawnDwarf({ at: w.index(30, 30, z) });
    const empty = vi.spyOn(store, 'emptyTile');
    let most = 0;
    for (let k = 0; k < 30; k += 1) {
      empty.mockClear();
      w.step(1);
      most = Math.max(most, empty.mock.calls.length);
    }
    expect(most).toBeGreaterThan(0);
    expect(most).toBeLessThan(10);
  });
});
