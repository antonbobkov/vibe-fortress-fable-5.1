# T-1096 — A channel's miner steps off into a nook the channel shuts off

**Closed:** 2026-12-10, in aa862264.

**Source:** [T-1089's work file](T-1089-p4-1-dwarf-shut-in-south.md), its probe of `three-years-p4-1` at shift 0 (run 48598251485) · **Size:** S · **Needs:** — · **Status:** open

## Why

03 § Digging as a job: before a channel removes the floor, its worker moves "to the first passable 8-neighbour in tile order" (`TerrainProducer.stepOff`). The rule looks at the neighbour alone, not at what lies beyond it. On `three-years-p4-1` the cistern's breach channelled the brook's bank at (20, 41, 31); the first walkable neighbour in tile order was (19, 40, 31), a floor between the brook, the open feed shaft and three trees whose only way out was the bank itself, while the feed stair (21, 40, 31), the next neighbour, led on. The miner stood in the nook drinking from the brook and starved 23 days later. A player channelling a bank, a ledge or a trench beside a pond or trees can strand a miner the same way and cannot see it coming: nothing on screen says which neighbour the miner will step to.

T-1089 kept the three-year script clear of it (the cistern forbids the tiles a channel would shut off before it channels), as a player who read the rule would; the rule itself is unchanged.

## What to do

- Decide the rule: the worker steps to a walkable 8-neighbour that stays joined to the walker region it came from once the tile opens (the first such in tile order), and only when none does, to the first walkable one as now (or falls). The check is the channelled tile's neighbours' walk without it, bounded as `channelPockets` in `test/scenarios/cistern-well.ts` bounds it, or the connectivity's articulation test if 22 has one.
- Write it in 03 § Digging as a job; test it with a nook before a stair in tile order (the T-1089 unit test's layout, `test/unit/t1089-breach-pocket.test.ts`).
- A rule change: its own paired sweep and defence_seeds (testing-strategy § Judging a change by its paired seed-shifts).

## Done

- A miner channelling a tile beside a nook steps onto the neighbour that leads on; the rule is in 03 and pinned by a test.

## Decisions made in the work

- **The rule (03 § Digging as a job).** From each walkable 8-neighbour in tile order, 03 walks 22's edges for the fortress (forbidden traffic shut, as the old step-off's own check) without passing through the channelled tile, counting up to `STEP_OFF_LOOK` (200, *unmeasured*, `channelPockets`' bound) tiles; a neighbour an earlier one's walk reached shares its count. The worker steps to the first neighbour whose walk reaches the bound; when none does, to the one whose walk counts the most, the first in tile order among equals; with none walkable it falls, as before. "Joined to the region it came from" is read as "joined to more than a nook": 22 has no articulation test (its labels are union-find over chunk components, rebuilt at tick end), and the walk is cheap: one walk of at most 200 tiles when the first neighbour leads on, which is nearly always, so wherever the first neighbour leads on the step is the old one and the timeline does not move.
- **Where every neighbour is a pocket** the largest is taken rather than the first: more room, and the side that more likely holds the way the miner came. A tie keeps tile order.
- **The walk does not look past the channel's result:** a ramp the channel leaves below can still join a neighbour the walk counted short. The miner may then step to another neighbour than it needed to, never into a pocket the ramp does not join; written in 03.
- **The T-1089 script guard goes.** `channelPockets`, `POCKET_LOOK` and the cistern's forbidding of pockets before a channel are removed from `test/scenarios/cistern-well.ts`; the game now does it, and a player need not know the rule. `test/unit/t1089-breach-pocket.test.ts` now orders the breach on `p4-1`'s works with nothing forbidden and checks the channel's miner steps onto the feed stair and the nook is shut off; it fails on the old rule (the miner steps to (19, 40, 31)). New `test/unit/terrain/t1096-channel-step-off.test.ts`: a two-tile nook first in tile order before the way on (fails on the old rule), and every neighbour a pocket, the three-tile one after the two-tile nook taken (fails on the old rule).
- **No fun feature.** A miner stranded by its own channel was a fault (T-1089); the new rule removes it.

## Measurements

Paired sweep, shifts 0 to 150, base `t1096-base` (master `3a226b3a`, run 48646138567) against change (`2898afdd`, run 48646379391), `npm run sweep:compare -- 48646138567 48646379391`:

| Group | Timelines moved | Deaths up / down / equal | Deaths | Paired deaths | Living | Paired living |
|---|---|---|---|---|---|---|
| shift 0 | 0 of 20 | 0 / 0 / 20 | 137 → 137 | 0 (± 0) | 1072 → 1072 | 0 (± 0) |
| shift 50 | 1 of 20 | 0 / 0 / 20 | 134 → 134 | 0 (± 0) | 1053 → 1053 | 0 (± 0) |
| shift 100 | 1 of 20 | 0 / 0 / 20 | 127 → 127 | 0 (± 0) | 1047 → 1047 | 0 (± 0) |
| shift 150 | 1 of 20 | 0 / 0 / 20 | 88 → 88 | 0 (± 0) | 1136 → 1137 | +1 (± 1) |
| peril 0 (pooled) | 3 of 28 | 0 / 0 / 28 | 1.75 → 1.75 | 0 (± 0) | 476.25 → 476.5 | +0.25 (± 0.25) |
| peril 2 (pooled) | 0 of 28 | 0 / 0 / 28 | 40.5 → 40.5 | 0 (± 0) | 387.25 → 387.25 | 0 (± 0) |
| peril 4 (pooled) | 0 of 24 | 0 / 0 / 24 | 79.25 → 79.25 | 0 (± 0) | 213.5 → 213.5 | 0 (± 0) |
| **Pooled** | 3 of 80 | 0 / 0 / 80 | 121.5 → 121.5 | **0** (± 0) | 1077 → 1077.25 | **+0.25** (± 0.25) |

- **Paired verdict: pass**, nothing at 1.5 noises. The three timelines whose figures moved are `three-years-p0-1` at shifts 50, 100 and 150 (the rule: the change's script there sent one more `SetTraffic`, not one fewer, so it is not the guard), with no death moved and one more living at 150.
- Five seed-shifts end on another world hash: those three, and `three-years-p4-1` at shifts 0 and 150, where the base's guard forbade a pocket (49 and 50 `SetTraffic` against the change's 48) and the change forbade none; every printed figure of both is equal. **`p4-1` lives without the guard:** at shift 0 it ends year 3 with 61 living and no need death, as the base; at 150, 62 and none. Its cistern steps (breach ordered at t310200 on day 259, the well working on day 265) are the base's to the tick.
- `defence_seeds`, base run 48646155682 against change run 48646395286: equal in every cell (6.88 of 8 seeds turn every raid back, 6.38 with a soldier's kill, 23.83 living a seed, 3.00 deaths a seed).
