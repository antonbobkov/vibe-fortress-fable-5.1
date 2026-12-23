import { describe, expect, it } from 'vitest';
import { roundTrip } from '@app/game-save';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import type { BuildingsSystem } from '@systems/buildings';
import { TestWorld } from '../../scenarios/test-world';

describe('furniture stands on a paved floor', () => {
  it('a chair is placed on a built paved floor, and taken away the floor holds its tile again, across a load too', () => {
    const w = new TestWorld({ seed: 'paved-furniture', world: 'flat-test', embark: 'none' });
    const t = w.index(20, 20, FLAT_TEST_SURFACE_Z);
    const paved = w.build('paved_floor', t, 'granite');
    expect(w.map.buildingAtTile(t)).toBe(paved);
    // A second paving, a construction, is still refused.
    expect(w.game.world.applyCommand({ type: 'PlaceBuilding', buildingType: 'paved_floor', origin: t, orientation: 0, materialChoice: 0 }))
      .toMatchObject({ ok: false, reason: 'footprint_blocked' });
    const chair = w.build('chair', t, 'granite');
    expect(w.map.buildingAtTile(t)).toBe(chair);
    w.replaceGame(roundTrip(w.game).game);
    const buildings = w.game.world.scheduler.byId('14') as BuildingsSystem;
    expect(buildings.buildings.covered.get(t)).toBe(paved);
    buildings.buildings.remove(chair);
    expect(w.map.buildingAtTile(t)).toBe(paved);
    expect(buildings.buildings.get(paved)?.state).toBe('built');
    expect(buildings.buildings.covered.size).toBe(0);
  });
});
