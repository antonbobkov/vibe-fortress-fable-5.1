/**
 * T-1375 (play-test 27): the heat notes the right way round. The crop list marks a crop `too hot` on
 * any season's row whose mean on the plot is over the crop's maximum (a desert summer's turnip, read
 * in spring), and "hot: grows slowly" when only the season's midday peak is; the heat alert waits for
 * a day whose mean was over the maximum, so a forest noon's hour over it says nothing.
 */
import { describe, expect, it, vi } from 'vitest';
import { Game } from '@app/game';
import { FLAT_TEST_SURFACE_Z } from '@app/headless';
import { TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import { loadContent } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import type { MaterialsReader } from '@systems/materials';
import type { WeatherReader } from '@systems/weather';
import { AnnouncementLog } from '@ui/announcements';
import { Strings } from '@ui/strings';
import { TestWorld } from '../../scenarios/test-world';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

async function plot(): Promise<{ g: Game; tile: number }> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't1375', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
  await g.start({ embark: 'default' });
  const map = g.host.readers.map;
  const tile = map.index(40, 30, g.ui.z);
  g.host.submit({ type: 'CreateZone', zoneType: 'farm_plot', tiles: [tile, map.index(41, 30, g.ui.z)] });
  g.host.step(1);
  g.fortress.zones.selected = g.host.readers.of<BuildingsReader>('14').zoneAt(tile);
  g.ui.panel = 'zones';
  g.ui.sidebar = true;
  return { g, tile };
}

const SUMMER = 1;

describe('T-1375 the crop list reads each season\'s heat', () => {
  it('a tile\'s season range is the weather\'s day of that season', async () => {
    const { g, tile } = await plot();
    const materials = g.host.readers.of<MaterialsReader>('05');
    const weather = g.host.readers.of<WeatherReader>('06');
    for (let season = 0; season < 4; season += 1) expect(materials.seasonTempRangeAt(tile, season)).toEqual(weather.seasonDayTempsC(season));
    expect(materials.seasonTempRangeAt(tile)).toEqual(weather.seasonDayTempsC(g.host.readers.calendar.season));
    expect((weather.seasonDayTempsC(SUMMER)[1])).toBeGreaterThan(weather.seasonDayTempsC(3)[1]);
  });

  it('a desert summer (36°C) marks turnip and flax "too hot" on the Summer row while it is still Spring', async () => {
    const { g } = await plot();
    expect(g.host.readers.calendar.season).not.toBe(SUMMER);
    const weather = g.host.readers.of<WeatherReader>('06');
    // The season's clear day runs 6° either side of its mean.
    vi.spyOn(weather, 'seasonDayTempsC').mockImplementation((season) => (season === SUMMER ? [30, 42] : [10, 22]));
    const option = (season: number, id: string) => g.fortress.zones.farmOptions(g.fortress.ctx, season).find((o) => o.id === id);
    expect(option(SUMMER, 'turnip')).toMatchObject({ detail: 'too hot', dim: true, detailBad: true });
    expect(option(SUMMER, 'flax')).toMatchObject({ detail: 'too hot', dim: true });
    // Wyrmtongue takes the heat (maximum 45°C): its reason is ash, not heat.
    expect(option(SUMMER, 'wyrmtongue')?.detail).toBe('needs ash');
    expect(option(0, 'turnip')?.detail).toBeUndefined();
  });

  it('a forest summer (23°C, 29°C at noon) says turnip "hot: grows slowly", still a crop to choose', async () => {
    const { g } = await plot();
    const weather = g.host.readers.of<WeatherReader>('06');
    vi.spyOn(weather, 'seasonDayTempsC').mockImplementation((season) => (season === SUMMER ? [17, 29] : [8, 20]));
    const turnip = g.fortress.zones.farmOptions(g.fortress.ctx, SUMMER).find((o) => o.id === 'turnip');
    expect(turnip).toMatchObject({ detail: 'hot: grows slowly', detailBad: true });
    expect(turnip?.dim).toBeUndefined();
    expect(turnip?.note).toMatch(/^\d+ days · food/);
    // Barley's 30°C maximum is over the noon peak: no word of heat.
    expect(g.fortress.zones.farmOptions(g.fortress.ctx, SUMMER).find((o) => o.id === 'barley')?.detail).not.toMatch(/hot/);
  });
});

describe('T-1375 the heat alert waits for a hot day, not a hot hour', () => {
  function farm(seed: string): { w: TestWorld; tiles: number[]; told: () => string[] } {
    const w = new TestWorld({ seed, world: 'flat-test', embark: 'none' });
    const tiles = [w.index(20, 20, FLAT_TEST_SURFACE_Z), w.index(21, 20, FLAT_TEST_SURFACE_Z)];
    w.game.world.applyCommand({ type: 'CreateZone', zoneType: 'farm_plot', tiles });
    w.step(1);
    for (const tile of tiles) w.plantCrop(tile, 'barley', 1);
    const log = new AnnouncementLog(new Strings(w.game.registry), w.game.registry);
    log.register(w.game.world.registrations.announcements);
    w.game.world.onEvents((events) => { for (const event of events) log.announce(event, w.readers, w.tick); });
    return { w, tiles, told: () => log.lines.filter((l) => l.key === 'announce.crop_heat').map((l) => l.text) };
  }

  it('an hour over the maximum at noon each day raises no alert', () => {
    const { w, tiles, told } = farm('t1375-noon');
    for (let k = 0; k < 3 * 24; k += 1) {
      const t = w.readers.calendar.hour === 12 ? 38 : 20;
      for (const tile of tiles) w.forceTemperature(tile, t);
      w.step(TICKS_PER_HOUR);
    }
    expect(told()).toEqual([]);
  });

  it('a whole day over it raises one, once a season, naming the plot, the crop and the maximum', () => {
    const { w, tiles, told } = farm('t1375-day');
    w.forceTemperature(tiles[0] as number, 38);
    w.forceTemperature(tiles[1] as number, 20);
    w.step(TICKS_PER_DAY * 3);
    expect(told()).toHaveLength(1);
    expect(told()[0]).toMatch(/^Farm plot #\d+: the heat has stopped the barley \(1 of 2 crops over 30°C all day on average\)\./);
  });
});
