# T-1822 — The hall eats the Thane's supper, and the harvest sheet does not say when to sow

**Closed:** 2026-12-27.

**Source:** [play-test 60](../../../reports/audits/2026-12-27-playtest-60.md), finding 3 · **Kind:** bug · **Severity:** medium · **Size:** S to M · **Needs:** nothing · **Status:** open

## What was seen

1. A foreign Thane was to sup with the hall. The sheet showed 31 good meals of 19 wanted, and three days before the log said "Nothing is wanting." On the evening: "It is a good evening. Wanting: good meals." The hall had eaten them.
2. The harvest sheet asked for turnips and said "From the fields: there is seed for it, or it stands there." Turnips need 20 days. The player looked at the farm with 13 days left and lost the evening's basket.
3. The harvest was held "by the hearth, for want of level ground outside". There was level ground. A statue shut the way out of the hearth hall. Nothing said so before the evening.

## Cause

1. `keepsMeals` is set for the midwinter feast only (`src/systems/dwarves/midwinter.ts:147`; read at `activities.ts:1026`).
2. `src/ui/strings.ts:6085` has no day. `Harvest.within` works out whether a crop can still ripen.
3. `Harvest.outside` (`src/systems/dwarves/harvest.ts:489`) finds no tile and has one reason, `door`, for "no level ground" and "no way out".

## Ideas

1. The hall keeps its good meals for the days before an announced supper as before the feast, and the sheet says "Kept for the guests". It never lets anybody go hungry for it.
2. "From the fields: sow it by 27 Summer." After that day: "too late to sow".
3. Two reasons, and the day before the evening a line that names the place and what is in the way.

## Done when

A hall that shows enough good meals three days before has them on the evening; the sheet names the last day for sowing; the place of the fire is known a day ahead with its true reason.

## How to reproduce

`s29-au3-y3-before-supper` (1; the supper is on the next day), `s30-au19-statue-in-the-way` (3), in the main checkout's `out/t-playtest-60-saves/`.
