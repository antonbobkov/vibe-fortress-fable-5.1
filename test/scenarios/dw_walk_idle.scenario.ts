/**
 * T-M1-09 scenario: "seven dwarves walk to the hearth-hall fallback (the wagon tile) and idle".
 *
 * `10` § Behavior selection step 9 and `algorithms/creature-brains.md`: with no job, a dwarf goes
 * idle, `goal = hearthHallTile(id) or wagonTile`, and waits `IDLE_TICKS` before choosing again.
 * There is no hearth hall before M4, so the goal is the wagon tile of the arrival (D-057), and each
 * idle dwarf stands round it on a tile of its own, off the wagon's footprint, within
 * `WAGON_STAND_RADIUS` of its tile.
 */

import { expect } from 'vitest';
import type { BuildingsReader } from '@systems/buildings';
import type { DwarvesReader } from '@systems/dwarves';
import { WAGON_STAND_RADIUS } from '@systems/dwarves/constants';
import type { Scenario } from './runner';

const scenario: Scenario = {
  id: 'dw_walk_idle',
  milestone: 1,
  seed: 'dw-walk-idle',
  world: 'flat-test',
  embark: 'default',
  run: 400,
  expect: (w) => {
    const arrival = w.game.arrival;
    expect(arrival).not.toBeNull();
    const dwarves = arrival?.dwarves ?? [];
    expect(dwarves).toHaveLength(7);
    const reader = w.readers.of<DwarvesReader>('10');
    const buildings = w.readers.of<BuildingsReader>('14');
    const map = w.map;
    const tiles = new Set<number>();
    for (const id of dwarves) {
      const at = w.movement.tileOf(id);
      tiles.add(at);
      expect(buildings.at(at)).toBe(0);
      expect(map.zOf(at)).toBe(arrival?.wagon.z);
      expect(Math.max(Math.abs(map.xOf(at) - (arrival?.wagon.x ?? 0)), Math.abs(map.yOf(at) - (arrival?.wagon.y ?? 0)))).toBeLessThanOrEqual(WAGON_STAND_RADIUS);
      expect(reader.behavior(id)).not.toBe('');
      expect(reader.activityText(id)).toBe('No job');
    }
    expect(tiles.size).toBe(dwarves.length);
    // Each went idle once: DwarfIdle is throttled to one per stretch without a job.
    expect(w.events('DwarfIdle')).toHaveLength(7);
    // They walked there: the moves were recorded.
    expect(w.events('EntitiesMoved').length).toBeGreaterThan(0);
  },
};

export default scenario;
