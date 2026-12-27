/**
 * T-1816: webs in the hall are gathered as a chore, walked round, and spoken of when they hold several in a day (`18`
 * § Cavern monsters, *Webs in the hall*; `22` § Costs).
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { Pathfinder, TileGraph } from '@core/pathfinding';
import { Designation, TileFlag, TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

interface Threats { webs: Map<TileIndex, EntityId>; monsterInfo: Map<EntityId, { species: string; tier: number; lairTile: TileIndex; noTargetTicks: number }> }

/** Four dwarves, and webs on these tiles of a wide floor. */
function hall(seed: string, at: readonly (readonly [number, number])[]) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const folk = [0, 1, 2, 3].map((k) => w.spawnDwarf({ at: w.index(10, 10 + k, Z), ageYears: 40 }));
  w.step(1);
  const threats = w.game.world.scheduler.byId('18') as unknown as Threats;
  const { map } = w.game.world;
  const webs = at.map(([x, y]) => w.index(x, y, Z));
  for (const t of webs) { map.setFlag(t, TileFlag.Web, true); threats.webs.set(t, 0); }
  return { w, folk, webs, map, threats };
}
const step = (w: TestWorld, id: EntityId, to: TileIndex): void => {
  w.game.world.emit({ type: 'EntitiesMoved', moves: [[id, to - 1, to]] } as never);
};

/** How many webs lie on the way a mover finds from one side of them to the other. */
function onTheWay(w: TestWorld, faction: string): number {
  const { map } = w.game.world;
  const finder = new Pathfinder(map, new TileGraph(map));
  const id = finder.requestPath(1, w.index(15, 10, Z), w.index(25, 10, Z), 'walker', 'job', {}, { faction });
  finder.tick();
  const way = finder.pathResult(id);
  return (way as { path: readonly TileIndex[] }).path.filter((t) => map.hasFlag(t, TileFlag.Web)).length;
}

describe('T-1816 webs in the hall', () => {
  it('are gathered within the day with no zone, for their silk', () => {
    const { w, webs, map } = hall('t1816-chore', [[20, 20], [21, 20], [22, 20]]);
    w.step(TICKS_PER_DAY + 10);
    w.until(() => webs.every((t) => !map.hasFlag(t, TileFlag.Web)), 2 * TICKS_PER_DAY);
    const silk = w.game.registry.table('materials').index('silk_web');
    const items = w.game.world.entities;
    expect(items.with(C.Item).filter((id) => items.get(id, C.Item)?.material === silk).length).toBeGreaterThan(0);
  });

  it('on a stair too, where one stands beside it', () => {
    const { w, map } = hall('t1816-stair', []);
    const stair = w.index(20, 20, Z);
    w.carve(stair, TileKind.StairsUpDown);
    map.setFlag(stair, TileFlag.Web, true);
    (w.game.world.scheduler.byId('18') as unknown as Threats).webs.set(stair, 0);
    w.step(TICKS_PER_DAY + 10);
    w.until(() => !map.hasFlag(stair, TileFlag.Web), TICKS_PER_DAY);
    expect(map.kindAt(stair)).toBe(TileKind.StairsUpDown);
  });

  it('not beside a living spider or its lair', () => {
    const { w, webs, map, threats } = hall('t1816-lair', [[20, 20], [40, 40]]);
    const spider = w.spawnCreature('giant_cave_spider', w.index(60, 60, Z), 'wild');
    threats.monsterInfo.set(spider, { species: 'giant_cave_spider', tier: 1, lairTile: w.index(21, 21, Z), noTargetTicks: 0 });
    w.step(TICKS_PER_DAY + 2);
    expect(map.designationAt(webs[0] as TileIndex)).toBe(Designation.None);
    expect(map.designationAt(webs[1] as TileIndex) === Designation.Gather || !map.hasFlag(webs[1] as TileIndex, TileFlag.Web)).toBe(true);
  });

  it('are walked round where there is a way, and through where there is none', () => {
    const { w, map } = hall('t1816-way', [[20, 7], [20, 8], [20, 9], [20, 10], [20, 11], [20, 12], [20, 13]]);
    expect(onTheWay(w, 'fortress')).toBe(0);
    // The same webs across the only way through a wall.
    for (let y = 0; y < map.h; y += 1) if (y < 7 || y > 13) w.carve(w.index(20, y, Z), TileKind.Wall);
    expect(onTheWay(w, 'fortress')).toBe(1);
  });

  it('that hold three dwarves in a day are told of once, and why nobody is sent', () => {
    const { w, folk, webs } = hall('t1816-line', [[20, 20]]);
    for (const id of folk) step(w, id, webs[0] as TileIndex);
    w.step(2);
    const told = w.events('WebsHold');
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ tile: webs[0], count: 3, of: 'chore' });
    expect(strings.get('announce.webs_hold.chore', { n: 'Three', x: 1, y: 2, z: 3 })).toContain('will be gathered');
  });
});
