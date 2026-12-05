# T-895 — `three-years-p4-2` at shift 0: a chest no dwarf reaches

**Source:** [T-890's work file](../archive/tasks/T-890-p4-4-seven-bedrooms.md), its paired sweep · **Size:** S · **Needs:** — · **Status:** open

## Why

`sweep (p4-2, 0)` fails its T-176 invariants on master `cd8f990c` (T-890's base sweep, run 47415997790) and on T-890's change (run 47421921807, the same world hash `0cd566ef42da0952`, so T-890 does not reach it): `container.no-work-tile (chest) from tick 388800: built chest 16777549 at 60708 holds 8 items, no tile beside it that a dwarf reaches, for 1400 ticks`. It passed in T-888's change sweep (run 47369698894, at 226724e7 on base 3e346e0e), so T-884 or T-887, merged since, moved the timeline onto it or caused it (T-887 lets a miner carve a stair from below; T-884 walls and paves soil beside dug tiles in front of the second line).

## What to do

- Replay the seed-shift on GitHub to tick 388,800 and find which chest it is (the hospital's, a bedroom's, a tomb's) and what closed its last reachable side: a wall the script built, a stair carved, a cave-in.
- Fix the script or the rule that walled it in, as a player would answer it.
