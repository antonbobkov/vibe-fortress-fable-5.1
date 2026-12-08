/** T-910: a building moves the loose items off every tile it makes impassable before it stands. */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { BuildingsReader, BuildingsSystem } from '@systems/buildings';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

function position(w: TestWorld, id: number): number {
  const p = w.game.world.entities.get(id, C.Position);
  expect(p).toBeDefined();
  return w.index(p!.x, p!.y, p!.z);
}
function place(w: TestWorld, type: string, origin: number, materialChoice: string | number = 0): number {
  expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: type, origin, orientation: 0, materialChoice }).ok).toBe(true);
  return (w.game.world.scheduler.byId('14') as BuildingsSystem).lastPlacedBuilding;
}

describe('T-910 furniture built over a loose item moves it off first', () => {
  it('a chest built by a dwarf over a dug stone leaves the stone beside it, on the lowest tile index, still to be had', () => {
    const w = new TestWorld({ seed: 't910-chest-stone', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const tile = w.index(40, 40, Z);
    const stone = w.spawnItem('raw_stone', 'granite', tile);
    w.spawnItem('chest', 'oak', w.index(43, 40, Z));
    w.spawnDwarf({ at: w.index(42, 40, Z) });
    const id = place(w, 'chest', tile);
    w.until(() => w.readers.of<BuildingsReader>('14').get(id)?.state === 'built', 3000);
    const destination = Math.min(...w.map.neighbors8(tile));
    expect(position(w, stone)).toBe(destination);
    const items = w.readers.of<ItemsReader>('13');
    expect(items.at(tile)).not.toContain(stone);
    expect(items.at(destination)).toContain(stone);
    expect(items.available('raw_stone')).toBe(1);
    expect(w.game.world.readers.pathing.passable(destination, 'walker')).toBe(true);
    expect(w.game.world.readers.pathing.passable(tile, 'walker')).toBe(false);
  });

  it('a forge moves the items off its impassable corners and leaves those on its passable tiles', () => {
    const w = new TestWorld({ seed: 't910-forge-corner', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const id = place(w, 'forge', w.index(20, 20, Z));
    const footprint = w.game.world.entities.get(id, C.Building)!.footprint;
    const corner = footprint[0]!;
    const middle = footprint[4]!;
    const onCorner = w.spawnItem('log', 'oak', corner);
    const onMiddle = w.spawnItem('log', 'oak', middle);
    (w.game.world.scheduler.byId('14') as BuildingsSystem).completeNow(id, w.game.registry.table('materials').index('granite'), 0);
    expect(w.readers.of<BuildingsReader>('14').get(id)?.state).toBe('built');
    const destination = Math.min(...w.map.neighbors8(corner).filter((t) => !footprint.includes(t)));
    expect(position(w, onCorner)).toBe(destination);
    expect(position(w, onMiddle)).toBe(middle);
  });

  it('a forge in the corner of a room puts its corner item on its own passable tile and is built (descent M8)', () => {
    const w = new TestWorld({ seed: 't910-forge-room-corner', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    for (let d = 0; d <= 4; d += 1) {
      w.carve(w.index(19, 19 + d, Z), TileKind.Wall);
      w.carve(w.index(19 + d, 19, Z), TileKind.Wall);
    }
    const id = place(w, 'forge', w.index(20, 20, Z));
    const footprint = w.game.world.entities.get(id, C.Building)!.footprint;
    const corner = footprint[0]!;
    const log = w.spawnItem('log', 'oak', corner);
    (w.game.world.scheduler.byId('14') as BuildingsSystem).completeNow(id, w.game.registry.table('materials').index('granite'), 0);
    expect(w.readers.of<BuildingsReader>('14').get(id)?.state).toBe('built');
    expect(position(w, log)).toBe(footprint[1]);
    expect(w.game.world.readers.pathing.passable(footprint[1]!, 'walker')).toBe(true);
  });

  it('a coffin waits, consuming nothing, while no tile beside it can take the item; a door moves nothing', () => {
    const w = new TestWorld({ seed: 't910-coffin-waits', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    const tile = w.index(40, 40, Z);
    const stone = w.spawnItem('raw_stone', 'granite', tile);
    const coffin = w.spawnItem('coffin', 'granite', tile);
    const id = place(w, 'coffin', tile);
    const system = w.game.world.scheduler.byId('14') as BuildingsSystem;
    for (const at of w.map.neighbors8(tile)) w.carve(at, TileKind.Wall);
    const job = { key: `build:${id}`, data: { building: id }, inputs: [{ count: 1, delivered: [coffin] }] };
    expect(system.buildings.producer().canComplete?.(job)).toBe(false);
    system.buildings.complete(id, [coffin], 0, 0, new Map([[coffin, 1]]));
    expect(system.buildings.get(id)?.state).not.toBe('built');
    expect(position(w, coffin)).toBe(tile);
    const free = w.index(41, 41, Z);
    w.carve(free, TileKind.Floor);
    expect(system.buildings.producer().canComplete?.(job)).toBe(true);
    system.buildings.complete(id, [coffin], 0, 0, new Map([[coffin, 1]]));
    expect(system.buildings.get(id)?.state).toBe('built');
    expect(position(w, stone)).toBe(free);
    expect(system.buildings.get(id)?.itemId).toBe(coffin);

    const doorway = w.index(30, 30, Z);
    w.carve(w.index(29, 30, Z), TileKind.Wall);
    w.carve(w.index(31, 30, Z), TileKind.Wall);
    const log = w.spawnItem('log', 'oak', doorway);
    w.build('door', doorway, 'oak');
    expect(position(w, log)).toBe(doorway);
  });
});
