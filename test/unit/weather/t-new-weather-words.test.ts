/**
 * T-NEW weather words (play-test 18, noted): the weather's words agree with the temperature. A
 * heatwave needs a hot enough site (`HEATWAVE_MIN_C` at the season's warmest hour under it), a cold
 * snap a cold enough one (`COLD_SNAP_MAX_C` at its coldest), and snow falls only at or below
 * `SNOW_C`, `frostmarrow` too (06 § Weather transitions).
 */
import { describe, expect, it } from 'vitest';
import * as K from '@systems/weather/constants';
import { allowed, constrain, followTemperature, seasonDayTemps, surfaceTemp, transitionWeights, type Climate } from '@systems/weather/transitions';

/** Play-test 18's Stillfield: a tundra (−2 / 8 / 0 / −16 at −6 °C) at −7 °C, temper 3, `frostmarrow`. */
const stillfield: Climate = { seasonTemp: [-2, 8, 0, -16], referenceTempC: -6, tempC: -7, temper: 3, traits: ['frostmarrow', 'old_battlefield'] };
const grassland: Climate = { seasonTemp: [10, 22, 12, 0], referenceTempC: 10, tempC: 10, temper: 2, traits: [] };
const tropical: Climate = { seasonTemp: [25, 29, 26, 22], referenceTempC: 26, tempC: 26, temper: 2, traits: [] };
const SUMMER = 1;
const WINTER = 3;
const row = { clear: 40, overcast: 30, rain: 20, storm: 3, snow: 2, fog: 5, heatwave: 5, cold_snap: 5 };
const idx = (s: K.WeatherStateId): number => K.WEATHER_STATES.indexOf(s);

describe('T-NEW weather words agree with the temperature', () => {
  it('the thresholds are 06 § Tuning constants', () => {
    expect(K.HEATWAVE_MIN_C).toBe(30);
    expect(K.COLD_SNAP_MAX_C).toBe(0);
  });

  it('the tundra summer has no heatwave: its hottest heatwave hour would be 26 °C', () => {
    const [, warmest] = seasonDayTemps(SUMMER, stillfield);
    expect(warmest + K.WEATHER_DELTA_C.heatwave).toBe(26);
    expect(allowed('heatwave', SUMMER, stillfield)).toBe(false);
    expect(transitionWeights(row, SUMMER, stillfield)[idx('heatwave')]).toBe(0);
    // Its winter keeps its cold snaps: −36 °C nights.
    expect(allowed('cold_snap', WINTER, stillfield)).toBe(true);
    expect(transitionWeights(row, WINTER, stillfield)[idx('cold_snap')]).toBeGreaterThan(0);
  });

  it('a temperate summer keeps its heatwaves, hot enough to be called one', () => {
    expect(allowed('heatwave', SUMMER, grassland)).toBe(true);
    expect(transitionWeights(row, SUMMER, grassland)[idx('heatwave')]).toBeGreaterThan(0);
    expect(surfaceTemp(SUMMER, K.DAY_CURVE_MAX_HOUR, 'heatwave', grassland)).toBeGreaterThanOrEqual(K.HEATWAVE_MIN_C);
  });

  it('a tropical winter has no cold snap: its coldest cold-snap hour would be 2 °C', () => {
    const [coldest] = seasonDayTemps(WINTER, tropical);
    expect(coldest + K.WEATHER_DELTA_C.cold_snap).toBe(2);
    expect(allowed('cold_snap', WINTER, tropical)).toBe(false);
    expect(transitionWeights(row, WINTER, tropical)[idx('cold_snap')]).toBe(0);
    expect(allowed('heatwave', SUMMER, tropical)).toBe(true);
  });

  it('frostmarrow snows only at or below SNOW_C: a +9 °C rain stays rain, a +9 °C snow turns to rain', () => {
    expect(constrain('rain', 9)).toBe('rain');
    expect(constrain('storm', 12)).toBe('storm');
    expect(constrain('snow', 9)).toBe('rain');
    expect(followTemperature('rain', 9)).toBe('rain');
    expect(followTemperature('snow', 12)).toBe('rain');
    // At or below freezing it snows there as anywhere.
    expect(constrain('rain', -1)).toBe('snow');
    expect(followTemperature('rain', -5)).toBe('snow');
  });
});
