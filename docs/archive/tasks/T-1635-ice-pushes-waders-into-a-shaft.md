# T-NEW Ice pushed two waders down into a shut, flooded shaft

**Closed:** 2026-12-25.

**Status:** mended with T-1623, on the same branch; to be numbered and closed at the merge. **Found:** Measure run 51757284396, hall `three-years-p0-6`: two dwarves drowned at tick 370328, on day 309. **Seen again:** run 51779400905, a replay of the same commit (17769c705) with a trace: the same two, the same tick.

## What happened

- Snorri Saltfoot and Otta Stonecrown were wading the brook at (21,44,z31) on their way to the plots, in water of level 1 and 2, on the last evening of autumn.
- At tick 369604, in the first minutes of winter, the brook froze. 04 moves whoever stands on a freezing tile to the nearest walkable tile within 2 (04 § Freezing and thawing), and it looked at the level *below* first, whether there was water or not. The nearest was (24,43,z30): the stair beside the feed shaft of the hall's cistern, shut in on every side since the breach and flooded to level 3, with 7 levels of water under it.
- They stood there for 710 ticks. Their flight from the water, their beds and their jobs all lay beyond the rock, so each errand was given up as it was taken.
- At tick 370314 the brook thawed, the shaft beside them filled, and the stair went to level 4. Both drowned within 14 ticks.

The script is not at fault: it had shut the stair, as it should. A player who digs a feed stair by a brook, or any flooded cellar under a bank, can lose waders in the same way.

## Reproduction

`test/unit/fluids/freeze.test.ts`, *a dwarf wading over a flooded, shut stair climbs up out of the ice*: a pond with a flooded stair under its bank; it fails with the old search.

## What was done

A creature on a freezing tile climbs out: to the nearest walkable tile with no water on it on its own level or above, then to a dry one below, and only then to one with water, in the same order (04 § Freezing and thawing).

## Left

A dry tile below that is shut in can still take a wader when no bank is within 2 tiles, in the middle of a frozen lake. Nothing drowns there, and nobody has seen it.
