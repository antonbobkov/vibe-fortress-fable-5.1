/**
 * T-1433: 08's job producer looked up the farmer's workshop, the butcher's and the kennel every jobs tick (14's `byType`,
 * which reads every building: 0.1–0.2 ms a tick of 11's time on the 600-building fixtures), with nothing to place at
 * them. It now looks a workshop up only when there is a job for it.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as Z } from '@app/headless';
import type { TickContext } from '@core/system';
import type { BuildingsReader } from '@systems/buildings';
import type { JobBoard } from '@systems/jobs/board';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1433 the animals producer reads the buildings only for a job to place', () => {
  it('nothing to milk, slaughter, train or tame: no building is looked up', () => {
    const w = new TestWorld({ seed: 't1433-workshop-tile', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
    w.build('farmers_workshop', w.index(30, 30, Z), 'granite');
    w.build('butcher', w.index(40, 30, Z), 'granite');
    w.build('kennel', w.index(50, 30, Z), 'granite');
    w.spawnDwarf({ at: w.index(10, 10, Z), ageYears: 30 });
    w.step(2);
    const board = w.game.world.services.jobs as unknown as JobBoard;
    const producer = board.producers.find((p) => p.id === 'animals');
    if (producer === undefined) throw new Error('no animals producer');
    const buildings = w.readers.of<BuildingsReader>('14');
    const byType = buildings.byType.bind(buildings);
    let calls = 0;
    buildings.byType = (type: string) => { calls += 1; return byType(type); };
    try {
      producer.produce({ tick: w.tick } as unknown as TickContext, board);
      expect(calls).toBe(0);
    } finally {
      buildings.byType = byType;
    }
  });
});
