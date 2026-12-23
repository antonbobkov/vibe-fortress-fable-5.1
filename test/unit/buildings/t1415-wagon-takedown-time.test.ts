/**
 * T-1415: the wagon's row gives no build time ("—"), so it builds in `BUILD_BASE_TICKS` (14 § Tuning
 * constants) and its deconstruct job takes half that, not 0.
 */
import { describe, expect, it } from 'vitest';
import type { BuildingsReader } from '@systems/buildings';
import { buildTicksOf, type BuildingRow } from '@systems/buildings';
import { BUILD_BASE_TICKS } from '@systems/buildings/constants';
import { deconstructKey } from '@systems/buildings';
import type { JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

describe('T-1415 the wagon takes time to take down', () => {
  it('a "—" build time is BUILD_BASE_TICKS; the wagon\'s deconstruct job is half of it', () => {
    const w = new TestWorld({ seed: 't1415', world: 'flat-test', embark: 'default' });
    const row = w.game.registry.table<BuildingRow>('buildings').byId('wagon') as BuildingRow;
    expect(row.buildTicks).toBeUndefined();
    expect(buildTicksOf(row, false)).toBe(BUILD_BASE_TICKS);
    const wagon = w.readers.of<BuildingsReader>('14').wagon();
    expect(w.game.world.applyCommand({ type: 'DeconstructBuilding', buildingId: wagon })).toEqual({ ok: true });
    w.step(1);
    const job = w.readers.of<JobsReader>('11').byKey(deconstructKey(wagon));
    expect(job?.data['buildTicks']).toBe(BUILD_BASE_TICKS / 2);
  });
});
