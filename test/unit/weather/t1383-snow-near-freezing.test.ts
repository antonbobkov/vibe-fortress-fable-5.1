/**
 * T-1383: "Snow begins to fall" came on Autumn 3 at 10 °C (play-test 23, a temperate hills site at
 * 6 °C). The hour was 0 °C, the small hours of a day that warmed to 10 °C and more. Snow now needs a
 * snow day too, one whose air under snow over the whole day is at or below `SNOW_DAY_C` (06 § Weather
 * transitions); on a warmer day the same draw, and the same cold hour, is rain or a storm.
 */
import { describe, expect, it } from 'vitest';
import { contentRegistry } from '@content/loader';
import { regionSpec } from '@app/headless';
import { DAYS_PER_SEASON, TICKS_PER_DAY, TICKS_PER_HOUR } from '@core/constants';
import type { WeatherReader } from '@systems/weather';
import * as K from '@systems/weather/constants';
import { constrain, followTemperature, snowDay, snowDayTemp, surfaceTemp, type Climate } from '@systems/weather/transitions';
import { TestWorld } from '../../scenarios/test-world';

const registry = contentRegistry();

function climate(biome: string, tempC: number, temper: number): Climate {
  const row = registry.table<{ id: string; seasonTemp: number[]; referenceTempC: number }>('biomes').byId(biome);
  if (row === undefined) throw new Error(biome);
  return { seasonTemp: row.seasonTemp, referenceTempC: row.referenceTempC, tempC, temper, traits: [] };
}

/** The four climates: play-test 23's temperate hills, a desert, a wetland and a cold tundra. */
const CLIMATES: readonly (readonly [string, Climate])[] = [
  ['temperate', climate('temperate_hills', 6, 1)],
  ['desert', climate('desert', 26, 2)],
  ['wetland', climate('wetland', 12, 1)],
  ['cold', climate('tundra', -6, 2)],
];
const PRECIPITATION = ['rain', 'storm', 'snow'] as const;
const AUTUMN = 2;
const WINTER = 3;

/** Every hour of every season: the precipitation each state turns to, with its hour's temperature. */
function year(c: Climate): { season: number; hour: number; state: string; tempC: number }[] {
  const out: { season: number; hour: number; state: string; tempC: number }[] = [];
  for (let season = 0; season < 4; season += 1) {
    for (let hour = 0; hour < 24; hour += 1) {
      for (const s of PRECIPITATION) {
        const drawn = constrain(s, surfaceTemp(season, hour, s, c), snowDay(season, c));
        const state = followTemperature(drawn, surfaceTemp(season, hour, drawn, c), snowDay(season, c));
        out.push({ season, hour, state, tempC: surfaceTemp(season, hour, state, c) });
      }
    }
  }
  return out;
}

describe('T-1383 snow only near freezing', () => {
  it('SNOW_DAY_C is 2 (06 § Tuning constants); a snow day is the day\'s air under snow at or below it', () => {
    expect(K.SNOW_DAY_C).toBe(2);
    const hills = CLIMATES[0]![1];
    // Autumn on the hills: 7 °C base, 5 °C under snow over the day; −1 °C at 4 o'clock, 11 °C at 3 pm.
    expect(snowDayTemp(AUTUMN, hills)).toBe(5);
    expect(snowDay(AUTUMN, hills)).toBe(false);
    expect(snowDayTemp(WINTER, hills)).toBe(-7);
    expect(snowDay(WINTER, hills)).toBe(true);
  });

  it('the four climates across a year: no snow above SNOW_C or on a day warmer than SNOW_DAY_C; a cold winter still snows', () => {
    const snows: Record<string, number> = {};
    for (const [name, c] of CLIMATES) {
      const hours = year(c);
      for (const h of hours.filter((x) => x.state === 'snow')) {
        expect(h.tempC, `${name} season ${h.season} hour ${h.hour}`).toBeLessThanOrEqual(K.SNOW_C);
        expect(snowDayTemp(h.season, c), `${name} season ${h.season}`).toBeLessThanOrEqual(K.SNOW_DAY_C);
      }
      // A rain never falls more than a degree below freezing on a snow day.
      for (const h of hours.filter((x) => x.state === 'rain' && snowDay(x.season, c))) expect(h.tempC).toBeGreaterThanOrEqual(K.SNOW_C);
      snows[name] = hours.filter((x) => x.state === 'snow').length;
    }
    // The desert never snows. The temperate and tundra winters snow at every hour, the milder wetland
    // winter (−1 °C under snow over the day) in its cold hours; the tundra snows in spring and autumn too.
    const winterSnow = (name: string): number => year(CLIMATES.find(([n]) => n === name)![1]).filter((x) => x.season === WINTER && x.state === 'snow').length;
    expect(snows['desert']).toBe(0);
    expect(winterSnow('temperate')).toBe(24 * PRECIPITATION.length);
    expect(winterSnow('cold')).toBe(24 * PRECIPITATION.length);
    expect(winterSnow('wetland')).toBeGreaterThan(0);
    expect(snows['temperate']).toBe(winterSnow('temperate'));
    expect(snows['cold']).toBeGreaterThan(winterSnow('cold'));
  });

  it('play-test 23: a rain in the 4 o\'clock cold of a temperate autumn stays rain; the same hour of winter snows', () => {
    const at = (season: number): TestWorld => new TestWorld({ seed: 't1383', world: 'local',
      spec: regionSpec('t1383', { biome: 'temperate_hills', tempC: 6, temper: 1, traits: [] }, registry),
      startTick: season * DAYS_PER_SEASON * TICKS_PER_DAY + 2 * TICKS_PER_DAY + 3 * TICKS_PER_HOUR });
    const autumn = at(AUTUMN);
    const reader = autumn.readers.of<WeatherReader>('06');
    autumn.step(TICKS_PER_HOUR);
    autumn.weather.state = 'rain';
    autumn.weather.stateEndsTick = autumn.tick + 10 * TICKS_PER_HOUR;
    autumn.step(TICKS_PER_HOUR);
    expect(reader.surfaceTempC()).toBeLessThanOrEqual(K.SNOW_C);
    expect(reader.state()).toBe('rain');
    autumn.weather.state = 'snow';
    autumn.step(TICKS_PER_HOUR);
    expect(reader.state()).toBe('rain');
    expect(autumn.events('WeatherChanged').filter((e) => e['to'] === 'snow')).toEqual([]);

    const winter = at(WINTER);
    winter.step(TICKS_PER_HOUR);
    winter.weather.state = 'rain';
    winter.weather.stateEndsTick = winter.tick + 10 * TICKS_PER_HOUR;
    winter.step(TICKS_PER_HOUR);
    expect(winter.readers.of<WeatherReader>('06').state()).toBe('snow');
  });
});
