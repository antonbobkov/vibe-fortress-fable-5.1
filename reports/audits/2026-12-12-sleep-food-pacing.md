# Measurement: the stretches of work between sleeps and meals, before and after the pacing change

**Date:** 2026-12-12 · **Commits examined:** base `2f72442f` (master `bfd047bd` with the probe), change `f6f41881` (branch `t-sleep-food-pacing`) · **Kind:** measurement of a tuning change · **Source:** the owner's play-test of 2026-12-12: "Sleeping feels too frequent - can we adjust? It's okay if it's less realistic. There should be longer periods of work between sleep/food."

## The answer

- **Before**, a dwarf in the three-year fortress went **15 to 16 hours** between two sleeps (median), **7 to 8** of them at work; **53 to 58 hours** between meals and **35 to 36** between drinks. Sleep errands took **26 to 27%** of its time, eating and drinking **19 to 25%**, work **33 to 39%**.
- **After** (hunger 0.5 an hour, thirst 0.8, rest 2 awake and −10 asleep, the bedtime only above rest 40): **31 to 34 hours** between sleeps, **19 to 20** of them at work; **102 to 109 hours** between meals and **66** between drinks. Sleep errands take **17%**, eating and drinking **10 to 11%**, work **43 to 45%**.
- The stretch between sleeps is a little over twice as long and the work in it nearly three times; meals and drinks come half as often. Needs fall from 59–66% of the day to 43–44%; work rises by about ten points and idle time by about nine, as the fortress more often has no job open.
- Food and drink eaten halve with the errands: 0.36–0.37 meals and 0.59 drinks a dwarf-day before, 0.21–0.22 and 0.34 after.

## What was run

`test/perf/pacing_probe.test.ts` through `measure.yml`'s perf suite with `PACE_PROBE=1 PACE_SEEDS=three-years,three-years-p0-2,three-years-p0-3,homestead`: run 48993284643 on the base, run 48993294144 on the change. It plays the three-year fortress's first year on its sweep cadence (and the homestead year's script) and, every tick from day 28 to day 112, puts each fortress dwarf in one bucket: the sleep errand (the walk to bed included), eating, drinking, leisure (talk, sit, hearth), work (behaviour `work`), or the rest (idle, duty, flight, patient). A stretch between sleeps runs from the end of one rest errand to the start of the next, and counts its work ticks; meals and drinks the same.

| Seed | Between sleeps, h (work) | Between meals, h | Between drinks, h | Sleep | Eat | Drink | Leisure | Work | Other | Needs in use / travel | Meals / drinks a dwarf-day |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `three-years` before | 15.1 (6.6) | 56.1 | 35.7 | 26.9% | 9.7% | 10.2% | 14.8% | 33.9% | 4.4% | 20.1 / 41.5% | 0.37 / 0.59 |
| `three-years` after | 32.9 (19.3) | 106.9 | 66.2 | 16.9% | 5.0% | 5.4% | 16.2% | 43.3% | 13.2% | 17.8 / 25.7% | 0.21 / 0.34 |
| `-p0-2` before | 14.7 (6.8) | 52.6 | 35.2 | 27.1% | 14.9% | 10.2% | 13.7% | 32.9% | 1.2% | 18.8 / 47.1% | 0.36 / 0.59 |
| `-p0-2` after | 31.2 (18.6) | 102.2 | 65.9 | 17.4% | 5.8% | 5.2% | 15.4% | 45.1% | 11.0% | 16.9 / 26.9% | 0.22 / 0.34 |
| `-p0-3` before | 16.0 (8.2) | 57.5 | 35.7 | 26.1% | 10.9% | 9.1% | 12.9% | 39.0% | 1.9% | 22.8 / 36.2% | 0.36 / 0.59 |
| `-p0-3` after | 33.5 (20.2) | 108.5 | 66.1 | 16.9% | 5.3% | 5.3% | 15.8% | 44.9% | 11.9% | 17.4 / 25.7% | 0.21 / 0.34 |

Sleep errands a dwarf-day: 1.13–1.19 before, 0.60–0.63 after; hours a day in bed 1.8–2.7 before, 1.5–1.7 after (the rest of the errand is the walk, which counts as rest). Errands between body needs of any kind (sleep, meal, drink): a median 2.6–4.8 hours apart before, 12.9–14.0 after.

The homestead year is no normal fortress: its seven dwarves are idle half of the time before and three fifths after, with a bed close by. There the stretch between sleeps went from 12 to 28 hours, between meals from 49 to 97 and between drinks from 32 to 63.

## What this does not measure

- Years 2 and 3, and the deaths of the twenty-seed sweep: the change makes food and drink last twice as long, which should make a fortress easier to keep alive, not harder; the sweep is the orchestrator's.
- How long a fortress with no drink at all lasts at the new thirst rate (by the rates, thirst reaches 100 in about five days, and damage follows three days later); `test/unit/dwarves/sleep-food-pacing.test.ts` shows that it still dies of thirst.
