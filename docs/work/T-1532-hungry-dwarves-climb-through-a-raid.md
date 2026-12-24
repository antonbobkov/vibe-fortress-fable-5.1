# T-1532 — At Calm, hungry dwarves climb through a raid to food on the surface, past meals below

**Source:** play-test 34, 2026-12-23 · **Size:** M · **Needs:** — · **Status:** ready · **Severity:** moderate

## What was seen

Vein Delve (`siege-late-p4`, 78 dwarves, peril 4), the Gloam siege of Summer, Year 6, alert at Calm. About 40 raiders stood on the hall's one stair to the surface, at (30,12). Dwarf after dwarf went up it to eat and to work, one at a time.

- 317 lavish meals lay on z25 and more on z26. One dwarf followed closely was going for the 168 on z32, on the surface, at (37,19,32).
- A good part of the dead had "hunger" as their last activity, at (30,12,31), the top of the stair.
- 78 dwarves were 64 after a day with the squads mostly off, and 38 after three days with all 13 soldiers active.

Under Hearth, on the same save, nobody died in five and a half days: a sheltering dwarf looks for food indoors first.

## Why

[10](../02-systems/10-dwarves.md) § Behavior selection prefers indoor food and drink for a dwarf that shelters. At Calm a need takes the nearest or best food wherever it lies, with no look at the way there. `src/systems/dwarves/brain.ts` (`indoorsFirst`) and the need's search in 13.

## What to do

1. While a hostile party is on the map, look for food and drink indoors first at every alert, and outdoors only when there is none. Or leave out food whose way passes a hostile's tiles, if that can be asked cheaply.
2. Spec: 10 § Behavior selection and § Needs. A focused test: food above and below, raiders on the stair, the dwarf goes down.
3. It moves long games: a paired sweep. It should lower deaths at the hardest peril.
