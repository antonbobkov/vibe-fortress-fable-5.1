/**
 * A `plant` job is for the crop its plot grows (07 § Farm plots). One made for the season before, or for the crop the
 * player has just changed, held its tile with a seed that never came, and nothing was sown there.
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { C } from '@core/components';
import { TICKS_PER_HOUR } from '@core/constants';
import type { EntityId } from '@core/types';
import type { Job, JobsReader } from '@systems/jobs';
import { TestWorld } from '../../scenarios/test-world';

const sowing = (w: TestWorld): Readonly<Job>[] => w.readers.of<JobsReader>('11').list().filter((j) => j.key.startsWith('plant:'));
const wanted = (w: TestWorld): string[] => sowing(w).map((j) => w.game.registry.table<{ id: string }>('plants').byIndex(Number(j.data['species']))?.id ?? '');

function plot(): { w: TestWorld; grow: (speciesId: string | number) => void; flax: EntityId } {
  const w = new TestWorld({ seed: 'crop-changed', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const zoneId = w.zone('farm_plot', [w.index(40, 30, z), w.index(41, 30, z)]);
  const grow = (speciesId: string | number): void => {
    expect(w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId, season: w.readers.calendar.season, speciesId })).toEqual({ ok: true });
  };
  grow('flax');
  return { w, grow, flax: w.spawnItem('seed', 'flax', w.index(20, 30, z), 2) };
}

describe('a plot whose crop is changed while its sowing waits', () => {
  it('sows the new crop, with the old one\'s seed gone', () => {
    const { w, grow, flax } = plot();
    w.step(TICKS_PER_HOUR + 1);
    expect(wanted(w)).toEqual(['flax', 'flax']);
    w.items.destroy(flax, 'eaten');
    w.spawnItem('seed', 'barley', w.index(20, 31, z), 2);
    grow('barley');
    w.step(TICKS_PER_HOUR + 1);
    expect(wanted(w)).toEqual(['barley', 'barley']);
    w.spawnDwarf({ at: w.index(30, 30, z), skills: { farming: 5 } });
    w.until((t) => t.plants.cropAtTile.size === 2, 1000);
    const barley = w.game.registry.table('plants').index('barley');
    expect([...w.plants.cropAtTile.values()].map((id) => w.game.world.entities.get(id, C.Crop)?.plant)).toEqual([barley, barley]);
  });

  it('left to lie fallow, it is sown no more', () => {
    const { w, grow } = plot();
    w.step(TICKS_PER_HOUR + 1);
    grow(0);
    w.step(TICKS_PER_HOUR + 1);
    expect(sowing(w)).toEqual([]);
  });
});
