# T-1218 — The farm plot's crop list calls every crop too cold at night

**Closed:** 2026-12-15, in ce2b1ea8.

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** done (branch t-pt12-ui)

## Why

T-1192 marks crops that cannot grow on a plot. "Too cold" and "too hot" are judged from the plot tiles' temperature this hour (`src/ui/panels/zones.ts`, `farmUnfit()`: `plot.maxC < plant.minC`). So the same plot's spring list changes with the clock: at 4 am (−3 °C, first days of spring, Coldford) every crop is dimmed `too cold` (`out/playtest-12-shots/g22-farm-crops.png`); at noon (6 °C) barley, flax, strawberry and turnip are fine (`g25-farm-crops-noon.png`). A player who lays out the first farm in the dark is told nothing grows here.

## What to do

Judge the season's climate, not the hour: the plot's temperature over the day (the warmest hour of the day or the season's mean from 05/06's readers, whichever 07 uses for growth), so the list says the same thing at 4 am and at noon. Keep the frost note (07 § Player-facing behavior, "Too cold to grow: …") as it is.

## Spec

07 § Player-facing behavior (the plot panel) and the farm list's ui-screen, after T-1192.

## Tests

A UI test: one plot, one crop, the list's mark at the coldest and the warmest hour of a spring day is the same.

## Decision (orchestrator, 2026-12-14)

judge by the season's growing temperature (the same test the crop's growth uses over its growing time), not the hour.

## Progress (2026-12-14, branch t-pt12-ui)

Done.

- 06's reader gives `seasonDayTempsC()`, the season's clear-day surface range (the day curve's least and most); 05's reader gives `seasonTempRangeAt(i)`, a tile's range over it (depth, hearth warmth and a fixed override such as snow or fire counted as `temperatureAt` counts them).
- The crop list's `too cold` / `too hot` (`farmPlotFacts`, `src/ui/panels/zones.ts`) judge the plot by that range: too cold only when no tile reaches the crop's minimum at the warmest hour, too hot only when none falls under its maximum at the coldest. The cold note under the crop count still reads the plot now.
- Specs: `panels.md` § Zones (the farm plot's crop list), 05 and 06 Interfaces.
- Test `test/unit/ui/t1218-farm-list-cold-by-the-hour.test.ts`: at 4 am a strawberry plot is under the crop's minimum now, and the list marks the same crops at 4 am and 3 pm with strawberry not `too cold`; fails with the old hourly reading. `t1192-farm-unfit.test.ts` now stubs `seasonTempRangeAt`.
- Shots: `out/t-pt12-ui-shots/before-3a-farm-4am.png`, `before-3b-farm-noon.png`, `after-3a-farm-4am.png`, `after-3b-farm-noon.png`.
