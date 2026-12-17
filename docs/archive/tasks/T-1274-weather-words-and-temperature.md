# T-1274 — The weather's words disagree with the temperature: a heatwave at 18 °C, snow at +12 °C

**Closed:** 2026-12-16, in 43e513d94.

**Source:** play-test 18 ([`reports/audits/2026-12-16-playtest-18.md`](../../../reports/audits/2026-12-16-playtest-18.md), Noted, not filed: "Odd weather words"; Fun: "A heatwave at 18 °C on the tundra", decide) · **Size:** S · **Needs:** — · **Status:** open

## Why

At Stillfield (a `frostmarrow` tundra, −7 °C mean, temper 3) the log said "A heatwave settles in." at 17–21 °C in summer and "Snow begins to fall." at +9 to +12 °C.

- **The heatwave.** 06 allowed a heatwave in any summer at temper ≥ 2 and added its +10 °C to the site's own summer. Stillfield's summer is 10 °C (7 base + 3 temper), so its hottest heatwave hour was 26 °C and most of its hours 14–22 °C, with thirst ×1.5, wilting and "It is sweltering." to go with it.
- **The snow.** T-701 made precipitation follow the temperature every hour, but kept `frostmarrow`'s rule "rain and storm are always snow" (the trait's 06 hook, "snow whenever precipitation"). So a frostmarrow summer rain at +9 °C fell, and laid cover, as snow.

## Decision

- **Snow only at or below `SNOW_C`, everywhere.** `frostmarrow` loses "snow whenever precipitation": its rain and storms follow `SNOW_C` as on any site (the draw-time and the hourly rule alike). Its long winter still snows: spring and autumn take winter's values.
- **Heat and cold words by absolute thresholds**, the ones the effects need: a `heatwave` is drawn only where the season's warmest clear hour (`weather.seasonDayTempsC()`'s second) plus heatwave's +10 reaches `HEATWAVE_MIN_C` = 30 °C; a `cold_snap` only where the season's coldest clear hour plus its −12 is at most `COLD_SNAP_MAX_C` = 0 °C (its effect is that outdoor water freezes). Applied like the season and temper rule, before the draw. A tundra or alpine summer (hottest heatwave hour 26–29 °C) has no heatwave; a temperate, taiga or mountain summer keeps them (32–42 °C); only a tropical forest winter loses its cold snaps (2 °C at the coldest). The spec's "heatwave +10" stays a relative jump; the threshold only says where it is a heatwave at all. Chosen over site-relative words ("a warm spell") because the heatwave's effects (thirst, wilting, `sweltering`) are about heat, not about the site's normal.
- The embark screen's trait line drops "snow instead of rain".

## Spec

- 06 § Seasons (the table's notes, the frostmarrow sentence), § Weather transitions (the new constraint; the frostmarrow bullet removed), § Tuning constants (`HEATWAVE_MIN_C`, `COLD_SNAP_MAX_C`).
- `regions-biomes-and-traits.md` § Region traits (`frostmarrow`'s 06 hook), `algorithms/environment.md`, `ui-screens/menus-and-world.md` (the trait line in the mock).

## Tests

- `test/unit/weather/t-new-weather-words.test.ts`: Stillfield's summer has no heatwave (26 °C), its winter keeps cold snaps; a temperate summer keeps heatwaves; a tropical winter has no cold snap (2 °C); frostmarrow rain at +9 °C stays rain and snow at +12 °C turns to rain.
- `weather.test.ts`: the frostmarrow expectations now follow `SNOW_C` (they pinned the old rule); the tuning-constants row count is 9.

## Progress

- Done on branch `t-pt18-notes`. No world hash moves: the golden flat-test runs are temper 0 with no `frostmarrow`, where neither rule changes anything. The twenty-seed sweep's fortress (`threeYearsWorld`) is a temperate forest at temper 0 with no `frostmarrow`, so `allowed`, `constrain` and `followTemperature` give it exactly what they gave before: the sweep cannot move, and none was run (see the commit's `Gates:`).
