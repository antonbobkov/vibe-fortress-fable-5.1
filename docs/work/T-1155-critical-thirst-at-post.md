# T-1155 — A soldier at its post goes twenty hours at a critical thirst

**Source:** [T-1151](../archive/tasks/T-1151-sweep-soldiers-frozen-on-duty.md)'s trace of `three-years-p2-1` at shift 50 (measure run 49037764809, master `6b773828`) · **Size:** S · **Needs:** — · **Status:** open

## Why

Lida Hearthgate (Endurance 69), posted at 31,8,32 under a hearth alert from tick 295340, crossed thirst 85 near tick 298800 and stood at her post until thirst 100 (tick 300060), sleeping on the floor there at her critical rest. A critical need wins in every case (10 § Behavior selection step 4), so her thirst errand found no drink it could reach from the post. At tick 301800, after a dread flight carried her to 22,14,32 on the same level, she drank there at once. Either the drink at 22,14,32 came later, or the search from the post missed it (a locked door of the alert, the last-resort loose drink, or the level's route). Before T-1128 her rest put her to sleep within a day and the frozen-dwarf invariant never saw it.

## What to do

Replay the seed to tick 298800 with `THREE_YEARS_WATCH=117441381` and trace the thirst search from 31,8,32: what drink exists on the level and why none is reachable. Fix the search if it misses reachable drink; if none is reachable, say what a posted soldier does (10 § Eating and drinking), with a unit test.
