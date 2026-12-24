# T-1546 — Dwarves shut outside when the way in is closed are not named

**Closed:** 2026-12-24.

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, finding 5) · **Severity:** major — three dwarves, the Thane among them, stood outside my own wall before a raid, and nothing said so · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

Spring 26, Year 3: a raid of 25 a day away. I closed the front passage with a fortification and raised the Hearth alert. The builders finished it. Dagny Copperspark, Dain Pinehammer (Thane) and Jarl Stormfist were still outside. Nothing said so. All three were dead a day later, and two of the bodies were carried off.

The game is good at the other half: placing a wall that shuts dwarves **in** says "seals 9 dwarves…" before it is built, and one shut in without drink is named with the place. For dwarves shut out there is only "Every dwarf is outside the locked gate", when it is all of them.

## What to do

Proposal: when a wall or fortification is finished, or a door locks for an alert, and some fortress dwarves then have no way to the hearth who had one before, an alert names them and where they are: "Dain Pinehammer (Thane), Dagny Copperspark and Jarl Stormfist are shut outside, at (52,40,z32) and near: open a way in for them." It counts those on their way back too, says nothing of a squad under orders outside, and comes once for each closing. The line goes to them on a click. In the build preview the same count can stand beside "seals": "shuts 3 dwarves out".

## Spec

19 § Hearth alert retreat; 14 § Construction (the sealing warning); 24 § Announcements.

## Tests

A wall closes the only passage with two dwarves out: one alert, both names. With a second way in: none. A door that locks on alert behind the last one in: none. A squad stationed outside: not named.

## Decision

As proposed, with these choices:

- **Every closing counts:** a wall or other blocking building finished, a lock by hand, lever or alert, a raised bridge, a closed floodgate. The last words name what would open it.
- **By the regions, with no search:** the walker labels tell who is cut off, and the closed tiles lying beside both sides tell that this closing did it. It is made by the UI from those events, so it needs no event of its own and is not saved.
- **Outside** is a region that runs to the map's edge under the sky. One shut in a pocket has the older line (Shut away from food).
- **Once for each closing:** a dwarf is named again only after it had a way home. The first three are named and the rest counted, so that the place still fits the log's row.
- **Every dwarf outside the alert's gate:** the line waits 50 ticks for the older one and gives way to it. Without that one it comes, late.
- **The preview** speaks before the click, on the status row, and looks round the tiles before it searches the map.
