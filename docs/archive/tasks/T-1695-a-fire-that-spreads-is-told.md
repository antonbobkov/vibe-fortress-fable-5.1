# T-1695 — A forest fire is told as "The fire has burned out"

**Closed:** 2026-12-25.

**Source:** [play-test 48](../../../reports/audits/2026-12-25-playtest-48.md), finding 1 · **Severity:** high · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Spring 5, Year 2, the tutorial's own map. Lightning lit the wood beside the hall. The fire burned for three days, up to the wagon and the workshops. It wounded three dwarves, took all the cloth and nearly half the wood, stopped the barley and left the forest ash.

The log had one grey line of it, "Lightning set a fire near Bedroom #1.", and then "The fire has burned out.", 215 times. No alert, nothing under Threats, no red frame. I found out from the wood count. ([picture](../../../reports/audits/2026-12-25-playtest-48/1-the-fire-has-burned-out.webp))

The other way round, 61 of the first year's 222 lines were storms and lightning that harmed nothing. On Spring 23 they were 12 of 13. So the player has learnt to skip the one line that mattered.

## Cause

`announceLightningFire` (`src/ui/announcements.ts`) makes a strike's fire a note, on the grounds that a strike lights its one tile (05 § Fire). What spreads from it is told by nothing: `FireSpread` has no line. `FireOut` comes for each tile or group that burns out while the rest still burns.

## How to reproduce

`a7-sp6y2` in `out/t-playtest-48-saves/`: run to Spring 7.

## What to do

- A fire that has spread to about ten tiles is an alert that centres the view: "The forest is burning near Bedroom #1: 40 tiles, and it goes east." One alert a fire, its count kept up to date. A second when it reaches a building, a stockpile or a farm.
- "The fire has burned out" once, when no tile of that fire burns, with what it took: "It took 31 trees and 26 logs, and burned Asa, Magnar and Vidar."
- A strike whose fire dies on its own tile has no line at all. One line a storm is enough.

## Done when

The save gives one alert, at the most one more at the first building, and one end. A storm that harms nothing makes one line.
