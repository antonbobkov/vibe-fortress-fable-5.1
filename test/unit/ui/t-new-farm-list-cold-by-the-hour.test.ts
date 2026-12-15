/**
 * T-NEW farm-list-cold-by-the-hour (play-test 12): a farm plot's crop list judges "too cold" and
 * "too hot" by the season's growing temperature, the plot's temperature at the coldest and the
 * warmest hour of a clear day of the season (the test growth makes each hour), not by the hour's
 * reading: at 4 am and at 3 pm the list says the same (`panels.md` § Zones).
 */
import { describe, expect, it } from 'vitest';
import { Game } from '@app/game';
import { loadContent } from '@content/loader';
import type { BuildingsReader } from '@systems/buildings';
import type { MaterialsReader } from '@systems/materials';
import type { PlantRow } from '@systems/plants';
import type { WeatherReader } from '@systems/weather';
import { DAY_CURVE_MAX_HOUR, DAY_CURVE_MIN_HOUR } from '@systems/weather/constants';
import { MockCanvas, mockCanvasFactory } from '../render/canvas-mock';

async function plot(): Promise<{ g: Game; tile: number }> {
  const g = new Game({ canvas: new MockCanvas(), seed: 't-new-farm-cold', registry: loadContent(), createCanvas: mockCanvasFactory(), devicePixelRatio: 1, width: 1280, height: 800 });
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

/** Plays on to the next time the clock shows `hour`. */
function stepTo(g: Game, hour: number): void {
  for (let k = 0; k < 400 && g.host.readers.calendar.hour !== hour; k += 1) g.host.step(50);
  expect(g.host.readers.calendar.hour).toBe(hour);
}

describe('T-NEW farm-list-cold-by-the-hour the crop list judges the season, not the hour', () => {
  it('at the day\'s coldest and warmest hour the current season\'s list marks the same crops; one too cold at 4 am alone is not marked', async () => {
    const { g, tile } = await plot();
    const ctx = g.fortress.ctx;
    const season = g.host.readers.calendar.season;
    const materials = g.host.readers.of<MaterialsReader>('05');
    const strawberry = g.registry.table<PlantRow>('plants').byId('strawberry') as PlantRow;
    const marks = (): string[] => g.fortress.zones.farmOptions(ctx, season).map((o) => `${o.id}:${o.detail ?? ''}`);

    stepTo(g, DAY_CURVE_MIN_HOUR);
    // The hour's reading is below the strawberry's least temperature: by the hour it would be too cold.
    expect(materials.temperatureAt(tile)).toBeLessThan(strawberry.minC);
    const cold = marks();
    stepTo(g, DAY_CURVE_MAX_HOUR);
    expect(materials.temperatureAt(tile)).toBeGreaterThanOrEqual(strawberry.minC);
    expect(marks()).toEqual(cold);
    expect(cold).toContain('strawberry:');
    expect(cold.filter((m) => m.endsWith(':too cold'))).toEqual([]);
  });

  it('the plot is judged by its tiles at the season\'s coldest and warmest clear hour', async () => {
    const { g, tile } = await plot();
    const materials = g.host.readers.of<MaterialsReader>('05');
    const weather = g.host.readers.of<WeatherReader>('06');
    const [low, high] = weather.seasonDayTempsC();
    expect(high - low).toBe(12);
    // An outdoor tile is the surface's temperature: the range is the season's day, whatever the hour.
    stepTo(g, 2);
    expect(materials.seasonTempRangeAt(tile)).toEqual([low, high]);
    stepTo(g, 13);
    expect(materials.seasonTempRangeAt(tile)).toEqual([low, high]);
  });
});
