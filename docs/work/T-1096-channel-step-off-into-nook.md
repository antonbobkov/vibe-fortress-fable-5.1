# T-1096 — A channel's miner steps off into a nook the channel shuts off

**Source:** [T-1089's work file](../archive/tasks/T-1089-p4-1-dwarf-shut-in-south.md), its probe of `three-years-p4-1` at shift 0 (run 48598251485) · **Size:** S · **Needs:** — · **Status:** open

## Why

03 § Digging as a job: before a channel removes the floor, its worker moves "to the first passable 8-neighbour in tile order" (`TerrainProducer.stepOff`). The rule looks at the neighbour alone, not at what lies beyond it. On `three-years-p4-1` the cistern's breach channelled the brook's bank at (20, 41, 31); the first walkable neighbour in tile order was (19, 40, 31), a floor between the brook, the open feed shaft and three trees whose only way out was the bank itself, while the feed stair (21, 40, 31), the next neighbour, led on. The miner stood in the nook drinking from the brook and starved 23 days later. A player channelling a bank, a ledge or a trench beside a pond or trees can strand a miner the same way and cannot see it coming: nothing on screen says which neighbour the miner will step to.

T-1089 kept the three-year script clear of it (the cistern forbids the tiles a channel would shut off before it channels), as a player who read the rule would; the rule itself is unchanged.

## What to do

- Decide the rule: the worker steps to a walkable 8-neighbour that stays joined to the walker region it came from once the tile opens (the first such in tile order), and only when none does, to the first walkable one as now (or falls). The check is the channelled tile's neighbours' walk without it, bounded as `channelPockets` in `test/scenarios/cistern-well.ts` bounds it, or the connectivity's articulation test if 22 has one.
- Write it in 03 § Digging as a job; test it with a nook before a stair in tile order (the T-1089 unit test's layout, `test/unit/t1089-breach-pocket.test.ts`).
- A rule change: its own paired sweep and defence_seeds (testing-strategy § Judging a change by its paired seed-shifts).

## Done

- A miner channelling a tile beside a nook steps onto the neighbour that leads on; the rule is in 03 and pinned by a test.
