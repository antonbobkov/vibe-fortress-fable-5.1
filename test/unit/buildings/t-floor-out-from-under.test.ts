/**
 * 14 § Placement: furniture on a floor built over a drop. The floor is taken out from under it, and it comes down with it.
 * (The chair stayed, on open air, where nobody could come to it or take it apart.)
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import { C } from '@core/components';
import { TileKind } from '@core/map3d';
import type { EntityId } from '@core/types';
import { TestWorld } from '../../scenarios/test-world';

/** A pit one level deep under (20,20), a granite floor built over it, and a dwarf with a pick beside it. */
function overAPit(seed: string) {
  const w = new TestWorld({ seed, world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const t = w.index(20, 20, Z);
  w.carve(w.map.below(t), TileKind.Floor);
  w.carve(t, TileKind.Open);
  const floor = w.build('floor', t, 'granite');
  w.spawnDwarf({ at: w.index(24, 20, Z) });
  w.spawnItem('pick', 'iron', w.index(24, 20, Z));
  return { w, t, floor };
}

const removeFloor = (w: TestWorld, t: number): void => {
  expect(w.game.world.applyCommand({ type: 'Designate', kind: 'remove', tiles: [t], priority: 5 })).toEqual({ ok: true });
  w.until(() => w.map.designationAt(t) === 0, 2400);
  w.step(2);
};

describe('a floor built over a drop, taken out from under what stands on it', () => {
  it('brings the chair down with it, whole, on the ground below', () => {
    const { w, t, floor } = overAPit('floor-under-chair');
    const chair = w.build('chair', t, 'granite');
    const { itemId } = w.game.world.entities.get(chair, C.Building)!;
    removeFloor(w, t);
    expect(w.map.kindAt(t)).toBe(TileKind.Open);
    expect(w.map.buildingAtTile(t)).toBe(0);
    expect([floor, chair].map((id) => w.game.world.entities.alive(id as EntityId))).toEqual([false, false]);
    expect(w.events('BuildingRemoved').map((e) => e['id'])).toContain(chair);
    const at = w.game.world.entities.get(itemId, C.Position)!;
    expect([at.x, at.y, at.z]).toEqual([20, 20, Z - 1]);
  });

  it('leaves the chair where a paved floor lay on the ground', () => {
    const { w } = overAPit('paving-under-chair');
    const t = w.index(30, 30, Z);
    w.build('paved_floor', t, 'granite');
    const chair = w.build('chair', t, 'granite');
    removeFloor(w, t);
    expect(w.map.kindAt(t)).toBe(TileKind.Floor);
    expect(w.map.buildingAtTile(t)).toBe(chair);
  });
});
