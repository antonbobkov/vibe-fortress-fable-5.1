# T-1218 — The farm plot's crop list calls every crop too cold at night

**Source:** play-test 12 (`reports/audits/2026-12-14-playtest-12.md`, finding 3) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1192 marks crops that cannot grow on a plot. "Too cold" and "too hot" are judged from the plot tiles' temperature this hour (`src/ui/panels/zones.ts`, `farmUnfit()`: `plot.maxC < plant.minC`). So the same plot's spring list changes with the clock: at 4 am (−3 °C, first days of spring, Coldford) every crop is dimmed `too cold` (`out/playtest-12-shots/g22-farm-crops.png`); at noon (6 °C) barley, flax, strawberry and turnip are fine (`g25-farm-crops-noon.png`). A player who lays out the first farm in the dark is told nothing grows here.

## What to do

Judge the season's climate, not the hour: the plot's temperature over the day (the warmest hour of the day or the season's mean from 05/06's readers, whichever 07 uses for growth), so the list says the same thing at 4 am and at noon. Keep the frost note (07 § Player-facing behavior, "Too cold to grow: …") as it is.

## Spec

07 § Player-facing behavior (the plot panel) and the farm list's ui-screen, after T-1192.

## Tests

A UI test: one plot, one crop, the list's mark at the coldest and the warmest hour of a spring day is the same.
