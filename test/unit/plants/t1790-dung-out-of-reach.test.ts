/** T-1790: a field does not wait for dung that nobody can reach, and nobody is sent to haul it (07 § Fertilizer, 13 § The "wants hauling" set). */
import { describe, expect, it } from 'vitest';
import { FLAT_TEST_SURFACE_Z as z } from '@app/headless';
import { roundTrip } from '@app/game-save';
import { C } from '@core/components';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { TileKind } from '@core/map3d';
import type { ItemsReader } from '@systems/items';
import type { JobsReader } from '@systems/jobs';
import { Strings } from '@ui/strings';
import { plotWaitNews, plotWaits } from '@ui/plot-wait';
import { TestWorld } from '../../scenarios/test-world';

const PLOT = [[40, 30], [41, 30], [42, 30], [40, 31], [41, 31], [42, 31]] as const;

/** A plot of six tiles with Fertilize on, seeds beside it, and dung in a room of stone `open` or not. */
function field(open: boolean, farmers = 2): { w: TestWorld; zone: number; door: number } {
  const w = new TestWorld({ seed: 't1790', world: 'flat-test', embark: 'none', surfaceWildlife: 'none' });
  for (let y = 40; y < 45; y += 1) for (let x = 40; x < 45; x += 1) if (x === 40 || x === 44 || y === 40 || y === 44) w.carve(w.index(x, y, z), TileKind.Wall);
  const door = w.index(42, 40, z);
  if (open) w.carve(door, TileKind.Floor);
  for (const [x, y] of [[41, 41], [42, 41], [43, 41], [41, 42], [42, 42], [43, 42]] as const) w.spawnItem('guano', 'guano', w.index(x, y, z), 1);
  w.spawnItem('seed', 'flax', w.index(38, 30, z), 10);
  const zone = w.zone('farm_plot', PLOT.map(([x, y]) => w.index(x, y, z)));
  w.game.world.applyCommand({ type: 'SetPlotCrop', zoneId: zone, season: w.readers.calendar.season, speciesId: 'flax' });
  w.game.world.applyCommand({ type: 'SetZoneSetting', zoneId: zone, key: 'fertilize', value: true });
  for (let i = 0; i < farmers; i += 1) w.spawnDwarf({ at: w.index(36, 30 + i, z), skills: { farming: 5 } });
  return { w, zone, door };
}

const fertilized = (w: TestWorld): number => PLOT.filter(([x, y]) => w.plants.reader().cropInfo(w.plants.reader().cropAt(w.index(x, y, z)))?.fertilized === true).length;

describe('T-1790 dung nobody can reach', () => {
  it('a plot is sown without it within a day', () => {
    const { w } = field(false);
    w.step(TICKS_PER_DAY);
    expect(w.plants.cropAtTile.size).toBe(PLOT.length);
    expect(fertilized(w)).toBe(0);
  });

  it('a plot takes the dung there is a way to', () => {
    const { w } = field(true);
    // One stack of seeds is one farmer's at a time, so six trips take a little over a day.
    w.step(2 * TICKS_PER_DAY);
    expect(w.plants.cropAtTile.size).toBe(PLOT.length);
    expect(fertilized(w)).toBe(PLOT.length);
  });

  it('no haul is made for it until there is a way, and one cut off is let go within the hour', () => {
    const { w, door } = field(false);
    const items = w.readers.of<ItemsReader>('13');
    const hauls = (): number => w.readers.of<JobsReader>('11').list().filter((j) => j.key.startsWith('haul:') && items.def(items.get(j.target.ref)?.type ?? 0)?.id === 'guano').length;
    const pile = w.zone('stockpile', [[50, 30], [51, 30], [52, 30], [50, 31], [51, 31], [52, 31]].map(([x, y]) => w.index(x as number, y as number, z)));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'farm' }).ok).toBe(true);
    w.step(TICKS_PER_HOUR);
    expect(hauls()).toBe(0);
    expect(items.beyondReachCount()).toBe(6);
    w.carve(door, TileKind.Floor);
    w.step(20);
    expect(hauls()).toBeGreaterThan(0);
    expect(items.beyondReachCount()).toBe(0);
  });

  it('one that no longer wants to be hauled leaves the set as it would after a load', () => {
    const { w } = field(false);
    const { entities } = w.game.world;
    // A stockpile in the shut room, with an empty barrel on it that it has no use for: the barrel wants to be hauled off.
    const pile = w.zone('stockpile', [[41, 43], [42, 43]].map(([x, y]) => w.index(x as number, y as number, z)));
    expect(w.game.world.applyCommand({ type: 'SetStockpileFilter', zoneId: pile, filter: 'stone' }).ok).toBe(true);
    const barrel = w.spawnItem('barrel', 'oak', w.index(41, 43, z), 1);
    w.step(TICKS_PER_HOUR);
    const items = w.readers.of<ItemsReader>('13');
    expect(items.haulState(barrel)).toBe('beyond');
    // Another barrel that was on its way there is lost, and the stockpile wants one again: this one may stay.
    const S = entities.get(pile, C.Stockpile)!;
    entities.add(pile, C.Stockpile, { ...S, containersWanted: { ...S.containersWanted, barrel: 1 } });
    const loaded = roundTrip(w.game).game;
    w.step(20);
    loaded.step(20);
    expect(items.haulState(barrel)).toBe('none');
    expect(loaded.hash()).toBe(w.game.hash());
  });

  it('an empty plot nobody sows says why, once a season', () => {
    const { w, zone } = field(true, 0);
    const env = { readers: w.readers, registry: w.game.registry, strings: new Strings(w.game.registry) };
    w.step(2 * TICKS_PER_DAY);
    expect(plotWaits(env, zone)).toEqual([]);
    w.step(TICKS_PER_DAY + 2 * TICKS_PER_HOUR);
    const told: string[] = [];
    expect(plotWaitNews(env, told)?.text).toMatch(/^Farm plot #1 has stood empty for 3 days\. .+[^.]\.$/);
    expect(plotWaitNews(env, told)).toBeNull();
  });
});
