/**
 * T-1251: a farm plot short of seeds says it is short, not that it has none (07 § Registrations).
 * Play-test 15 read "Farm plot #1 has no flax seeds." while its 9 flax seeds were on their way to 9
 * of its 21 tiles. The note counts the plot's tiles being planted and those that wait for a seed;
 * with none being planted it keeps "has no … seeds".
 */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { AnnouncementLog } from '@ui/announcements';
import { defaultUiState } from '@ui/ui-state';
import { TestWorld } from '../../scenarios/test-world';
import { strings } from '../ui/ui-fixture';

/** A plot of 7 × 3 = 21 surface tiles sown with flax this season, and `seeds` flax seeds on the ground beside it. */
function plotWith(seeds: number): { w: TestWorld; plot: number } {
  const w = new TestWorld({ seed: 't1251-seeds', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  const tiles: number[] = [];
  for (let dy = 0; dy < 3; dy += 1) for (let dx = 0; dx < 7; dx += 1) tiles.push(w.index(30 + dx, 30 + dy, z));
  const plot = w.zone('farm_plot', tiles);
  const season = w.readers.calendar.season;
  expect(w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId: plot, season, speciesId: 'flax' }).ok).toBe(true);
  if (seeds > 0) w.spawnItem('seed', 'flax', w.index(28, 30, z), seeds);
  return { w, plot };
}

function noteText(w: TestWorld, event: Parameters<AnnouncementLog['announce']>[0]): string | undefined {
  const log = new AnnouncementLog(strings, w.game.registry, defaultUiState(z));
  log.register(w.game.world.registrations.announcements);
  return log.announce(event, w.readers, w.readers.calendar.tick)?.line.text;
}

describe('T-1251 a farm plot short of seeds', () => {
  it('21 tiles and 9 seeds: the note says the plot is short, with the tiles being planted and those that wait', () => {
    const { w, plot } = plotWith(9);
    w.step(300);
    const notes = w.events('PlotNeedsSeeds');
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ zoneId: plot, species: 'flax', planting: 9, waiting: 12 });
    expect(noteText(w, notes[0]!)).toBe('Farm plot #1 is short of flax seeds: 9 being planted, 12 tiles wait.');
  });

  it('with no seed in stock the note is unchanged: the plot has none', () => {
    const { w, plot } = plotWith(0);
    w.step(300);
    const notes = w.events('PlotNeedsSeeds');
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatchObject({ zoneId: plot, species: 'flax', planting: 0, waiting: 21 });
    expect(noteText(w, notes[0]!)).toBe('Farm plot #1 has no flax seeds.');
  });

  it('one tile waits: the count is singular', () => {
    const { w } = plotWith(20);
    w.step(300);
    const note = w.events('PlotNeedsSeeds')[0];
    expect(note).toMatchObject({ planting: 20, waiting: 1 });
    expect(noteText(w, note!)).toBe('Farm plot #1 is short of flax seeds: 20 being planted, 1 tile waits.');
  });
});
