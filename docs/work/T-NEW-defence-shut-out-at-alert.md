# T-NEW — Dwarves outdoors when the hearth alert locks the gate are shut out and cut down fleeing to the map's edge

**Source:** [T-1203](T-1203-three-year-script-builds-round-wagon.md) (defence_seeds 49296083719 against master 49286429187 and the pre-T-1191 base 49162969620; traces 49297891868, 49297905075, 49325013202, 49325019042, 49333998623, 49334005040) · **Size:** M · **Needs:** none · **Status:** open

## Why

With the three-year plan laid out round the centre wagon (T-1203), `defence_seeds`' dwarf deaths and living come back to the pre-T-1191 base (2.12 against 2.14 deaths a seed, 39.2 against 39.8 living), but dwarves killed by raids do not: 4 (base) → 13 (master, the plan by the edge) → 19 over the 64 raids. 14 of the 19 are on `defence-year-6` (cadences 25, 45, 50, 55; master 2 there); on the other seven seeds they fell from 11 to 5.

Traced (t915 probe, branch t1203-script-wagon): on `defence-year-6` at cadence 25 the hearth alert is raised on day 118 for the Gloam raid of day 119. Dwarves outdoors then (hauling to the trade depot, hauling to a surface stockpile south of the wagon, drinking at the surface drink stockpile, planting the surface field, chopping) are left outside the locked gate: the follow lines show each of them unable to reach the dwarves inside from then on. When the raid comes they flee, away to the map's west and north edges, and are cut down there: (46, 2), (13, 24), (0, 17), (3, 14), (1, 0). At cadence 55 the same raid killed two planters and a drinker by the wagon and the gate. On master (the plan by the edge) the raid deaths traced on `defence-year-3` and `defence-year-4` were the same kind: depot haulers, outdoor crafters, a drinker and choppers outdoors at the alert, fleeing to the edges.

## What to do

Find why the script's alert leaves these dwarves outside: the hauls and outdoor work that go on after the alert is raised a day ahead of the raid, the second line's letting-in (`foundLetIn`, `keepInnerLine`) for dwarves on the surface rather than between the doors, and whether a dwarf shut out could be let in before the party reaches the gate. Fix it in the script (or file the rule it needs), and judge it by `defence_seeds` against T-1203's run.

## Tests

A unit test on a shut-out dwarf at the alert; `defence_seeds` paired with 49296083719.
