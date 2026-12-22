# T-1383 — Snow falls only near freezing; rain above

**Closed:** 2026-12-22, in 1c7e4f202.

**Source:** the owner's decision, 2026-12-19 (decisions page), on the [fun-features](../../fun-features.md) row "Snow at 10 °C" · **Size:** S · **Needs:** — · **Status:** open

## Why

Snow fell at 10 °C on Autumn 3. The weather drew `snow` without looking at the temperature.

## What to do

- The `snow` state needs the air at about 2 °C or colder. Above that, the same draw is rain (or a storm).
- Snow already lying melts as now.
- Check the four climates (temperate, desert, wetland, cold) across a year: no snow above the threshold, and snow still falls in a cold winter.

## Decision

(Agent, 2026-12-21, the owner away.) The draw already looked at the temperature: since T-701 snow falls only in an hour at or below `SNOW_C` (0 °C), rechecked every hour. What play-test 23 saw was the small hours: on its temperate hills site (6 °C) an autumn night touches −1 to 0 °C at 4 o'clock under rain, the rain turned to snow and "Snow begins to fall" was logged, and the day then warmed to 10–15 °C. A one-year probe of that site (the real weather system) had 17 snow starts in spring and autumn on days whose warmest hour was 9–15 °C. Raising the hour threshold to 2 °C would have made more of these, not fewer. So:

- **A snow day.** Snow needs the hour at or below `SNOW_C` as before **and** a day cold enough to snow: its air under snow over the whole day (`seasonBase + temperSpread` plus snow's −2; the day curve averages 0) at or below `SNOW_DAY_C` = 2 °C, the owner's "about 2 °C". On a warmer day the same draw, and the same cold hour, is rain (or a storm stays a storm). Both the draw's constraint and the hourly rule use it. Snow lying melts as now (`MELT_C`).
- **The four climates across a year** (probe, one year from Spring 1 with the real system; snow hours, then the warmest snow hour):

  | Climate (site) | Before | After |
  |---|---|---|
  | Temperate (temperate hills, 6 °C, temper 1) | 169 h, 0 °C; 17 starts in spring/autumn on 9–15 °C days | 227 h, −1 °C; winter only |
  | Desert (26 °C, temper 2) | 0 | 0 |
  | Wetland (12 °C, temper 1) | 91 h, 0 °C, winter only | unchanged |
  | Cold (tundra, −6 °C, temper 2) | 460 h, 0 °C | unchanged |

  No snow above the threshold anywhere; a cold winter still snows (the temperate winter at every hour of a snowy spell). The taiga (0 °C) keeps a few spring and autumn night snows: its shoulder seasons are snow days (2 °C under snow over the day).
- Spec: 06 § Weather transitions and § Tuning constants (`SNOW_DAY_C`, *unmeasured*), `algorithms/environment.md` § Weather tick. Test: `test/unit/weather/t1383-snow-near-freezing.test.ts` (fails without the fix).

## Progress

- 2026-12-22: done on `t-sim-whim-snow`, closed with T-1381 and T-1383 in one change. CI `ci.yml` 51001308910 green on 76517e9f1 (e2e: 64 passed). Paired sweep `measure.yml` 50994704603 against base 50413556533: **pass**, pooled deaths 110.25 → 107.5 (−2.75, −1.27 noises), living 1219.75 → 1222.25 (+2.5); every shift and peril group equal or better. One seed-shift rose: three-years-p2-3 at shift 50, 4 → 6 deaths (all bled out to a raid of 20 and a siege of 32, which came 5 days earlier in the re-rolled timeline: 15 raids against 14, 10 migrant waves against 9) with 80 living against 79; the same seed fell 15 → 7 at shift 0.
