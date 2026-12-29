/**
 * `13` § Spawning and placing: what comes down over a tree or a boulder lies beside it. It stayed on the open tile
 * over the tree, where nobody can go: a spent bolt was out of reach for good, and hauling made a job of it each day.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_DAY } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { EntityId, TileIndex } from '@core/types';
import type { ItemsReader } from '@systems/items';
import { TestWorld } from '../../scenarios/test-world';

const Z = FLAT_TEST_SURFACE_Z;

function flat(seed: string): { w: TestWorld; tree: TileIndex; tileOf: (id: EntityId) => TileIndex } {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const tree = w.index(20, 20, Z);
  w.game.world.map.setKind(tree, TileKind.Tree, w.game.registry.table('materials').index('oak'));
  return { w, tree, tileOf: (id) => w.readers.of<ItemsReader>('13').tileOf(id) };
}

describe('what comes down over a tree', () => {
  it('lies on the ground beside it', () => {
    const { w, tree, tileOf } = flat('t-over-a-tree');
    const { map } = w.game.world;
    const bolt = w.spawnItem('bolt', 'iron', map.above(tree), 1);
    const at = tileOf(bolt);
    expect(map.kindAt(at)).toBe(TileKind.Floor);
    expect(map.zOf(at)).toBe(Z);
    expect(map.neighbors8(tree)).toContain(at);
  });

  it('comes down within a day in a save where it hangs there already', () => {
    const { w, tree, tileOf } = flat('t-hangs-in-a-tree');
    const { map, entities, services } = w.game.world;
    const bolt = w.spawnItem('bolt', 'iron', w.index(30, 30, Z), 1);
    const was = tileOf(bolt);
    entities.add(bolt, C.Position, map.unpack(map.above(tree)));
    services.spatial!.move(bolt, was, map.above(tree));
    w.step(TICKS_PER_DAY + 2);
    expect(map.kindAt(tileOf(bolt))).toBe(TileKind.Floor);
  });
});
