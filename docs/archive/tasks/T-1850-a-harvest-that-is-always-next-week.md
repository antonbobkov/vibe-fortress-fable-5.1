# T-1850 — A harvest that is always next week

**Closed:** 2026-12-28.

**Source:** [play-test 62](../../../reports/audits/2026-12-28-playtest-62.md), finding 3 · **Kind:** words · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A cave farm one level down, in the first winter. The plot and the calendar gave the day of the harvest:

| Asked on | "ripe about" |
|---|---|
| Winter 1 | Winter 7 |
| Winter 2 | Winter 8 |
| Winter 6 | Winter 12 |
| Winter 11 | Winter 16 |
| Winter 12 | Winter 17 |

The cold holds the crop back, and the date moves on with the calendar. The plot does say "Too cold to grow: 20 of 25 tiles are under 2°C", but only in the cold hours. At five in the afternoon on Winter 11 it said nothing.

The advice under it cannot be followed here. "Rock 3 levels below the surface stays warm all year" is true, and a farm wants soil. The soil of the place the game offers a newcomer is three levels deep, so the first warm level is slate. I dug two rooms there for nothing. The hint on this comes on Spring 20, long after the farm is dug.

## Cause

`src/ui/panels/zones.ts`, `ripenLine`: a cave crop counts at 100 percent of growth, whatever the cold (07 § Player-facing behavior says so).

## Ideas

1. A cave crop that stood still for part of yesterday gets no date: "25 cavewheat: the cold holds them back. They go on in spring." The calendar says the same.
2. The advice says what a farm wants: "Three levels down it stays warm. That is rock here: a farm there needs mud, from water let in."
3. The hint comes when the first cave farm is zoned within two levels of the surface, in a region with frost.

**My pick:** all three.

## Done when

Between Winter 1 and Winter 12 of the saves below neither the plot nor the calendar names a day that is not kept. The hint comes with the first shallow farm.

## How to reproduce

`s19-wi1` and `s21-wi11` in the main checkout's `out/t-playtest-62-saves/`: [z], Farm plot #2, and [y].

## Decision

All three ideas. A cave crop stands still in a season whose coldest hour on its tile is under the crop's minimum, by the season's own range (05 `seasonTempRangeAt`) and not by the hour, so the plot says the same at noon and at night: "25 cavewheat: the cold holds them back. They go on in spring." and the calendar "25 cavewheat held: until spring". A crop that the coming winter will stop is dated after it. The advice asks the map whether there is soil three levels down. The hint comes with the first cave farm that a winter would stop.

Seen on `s19-wi1`: Spring 6 on Autumn 28, and no day on Winter 2 and Winter 5.
