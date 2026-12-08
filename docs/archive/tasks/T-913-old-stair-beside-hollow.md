# T-913 — A filled tunnel's stair beside the hollow keeps its foot the outside's

**Closed:** 2026-12-08, in b235352d.

**Source:** [T-907's work file](T-907-old-tunnel-floor-under-soil.md), its six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47692079500 at `1fd31f35`; base run 47692076912) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-1` day 324's tunnel cut its stair down from the ground at (3, −5, 0), relative to the gate's stair, through (3, −5, −1) to (3, −5, −2), and went level through the soil into the fortress. `keepShaftsFilled` channelled the top at (3, −5, 0) and laid a floor over it (T-893), and T-907 walls the floors in front of the tunnel's wall. But (3, −5, −1) is on the level of the hollow north of the gate, beside its ramp at (4, −5, −1) (the day-372 dump), and a walker steps onto the stair there from the ramp. So the stair's foot (3, −5, −2), two levels under the ground, stayed the outside's, and the sappers of days 372, 427 and 478 started there (8 dead on those raids' days). The base had the same pocket open: its day-634 sapper started from (3, −3, −2), beside that foot.

A wall cannot go on a stair, and `shaftTops` keeps only the topmost stair of a column (or the first stair cut on the start's level when a route starts under the sky).

## What to do

- Trace the pocket with the six-year probe's `T893_WATCH` on (3, −5, −1), (3, −5, −2) and (4, −5, −1), to confirm the way in from the ramp.
- Have the script fill a tunnel's stair that stands beside open ground on its own level as it fills a top (channel it out, and a built wall over the hole under a roof), or wall the open tile beside it if that is not the hollow's only way; say which and why, with its cost.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.

## What the trace found

- **The way in.** On master `15636ac4` (run 47852971325, and traced again with `T893_WATCH` in run 47958066911) day 277's tunnel cut its stair down from the ground at (3, −5, 0) through (3, −5, −1), an up/down stair on the level of the hollow north of the gate, beside its ramps at (4, −5, −1) and (3, −6, −1). The script channelled and floored the top on days 280 and 281, but the stair and its foot (3, −5, −2) stayed the outside's region, walkable from the ramps. The sappers of days 322, 382 and 456 all started at that foot.
- **No rule did other than it says.** A wall goes on a floor or open ground, and a channel takes a down stair, never an up/down one (03 § Tile transitions). So the stair on the hollow's level can be neither walled nor channelled. The gap is the script's.

## Decisions made in the work

- **Fill the ground beside the stair.** The stair itself cannot be filled, so the script walls the hollow's ground a walker steps onto it from (`hollowSides`, `keepShaftsFilled` in `test/scenarios/three_years_fortress.ts`). That ground is every open-to-the-sky floor or ramp beside a tunnel's stair on a level below the tunnel's start, from which the pathing reader has a step onto the stair. A floor is walled. A ramp is channelled first and then walled, and only where the ramp the channel leaves in the soil under it would join nothing walkable but the tunnel's inside (`channelKeepsShut`); that new ramp is forbidden too (T-922).
- **Only while the hollow keeps a way out.** Before choosing the ground, a walk from the hollow's other tiles must reach the ground outside the gate's doors (`hollowKeepsAWay`). Otherwise the ground is left and noted (`three_years_hollow_side`), and looked at again once a day, so the fill never shuts a hollow, or anyone in it, off.
- **Cost.** On p4-1 (the change on `15636ac4`), day 280: two ramps channelled and three walls, 2 channels and 3 builds. Some of the hollow's ramps are lost; it keeps its other ways up.

## Measurements

Owner's process of 2026-12-08: a script fix is gated on CI, the probe of its seed (base vs change), a unit test that fails without it, typecheck and lint; the paired sweep, defence and instrument are batched on master. The sweep, defence and instrument runs queued for this task were cancelled unrun.

Six-year probe `three-years-p4-1:4:1` (breakers on, `T890_ECHO`, `T890_BREAKDUMP`, `T827_TRACE`), deaths / living at each year's end:

| Run | Code | Y1 | Y2 | Y3 | Y4 | Y5 | Y6 | Deaths |
|---|---|---|---|---|---|---|---|---|
| 47957261359 | base `t913-base`, master `7a73cac9` | 1 / 13 | 5 / 30 | 7 / 61 | 10 / 69 | 8 / 75 | 5 / 77 | 36 |
| 47986820530 | change `f07e5ea7` | 1 / 13 | 5 / 30 | 7 / 61 | 10 / 69 | 8 / 75 | 5 / 77 | 36 |
| 47852971325 | master `15636ac4` (T-908's base) | 1 / 13 | 5 / 30 | 7 / 58 | 18 / 58 | 6 / 77 | 7 / 76 | 44 |
| 47986816982 | the change on `15636ac4` (`1321497d`) | 1 / 13 | 5 / 30 | 5 / 52 | 12 / 70 | 4 / 78 | 3 / 79 | 30 |
| 47996494100 | the final change on `15636ac4` (`326f3451`) | 1 / 13 | 5 / 30 | 5 / 52 | 27 / 53 | 9 / 56 | 8 / 60 | 55 |

- **On master's timeline no tunnel is dug.** Since T-908 lined the soil under the cave farm, nine sappers come and none breaks in, so none of this code runs. Base and change are equal year by year, with one dwarf starved outdoors on day 448. The final commit only adds a step taken while filling a hollow's ramp, so it plays the same.
- **The faults are on `15636ac4`'s timeline**, the probe T-922 was filed from. Branch `t913-on-15636ac4` carries this task's commits on that master.
  - Base: 5 tunnels broke in. The sappers of days 322, 382 and 456 started at the foot of day 277's stair beside the hollow (T-913). Two builders starved, shut in on days 280 and 323 (T-922, traced above).
  - Change: on day 280 the script channelled the two ramps beside day 277's stair and walled the floor and the ramps' holes; the hollow kept its other ways up. Of the 9 tunnels that broke in over six years, every one started on the open ground and none at a tunnel's foot. Nobody was shut in.
  - The only starvation left is the base's own outdoor one (day 448 here, 463 and 488 on the change).
- **The change's two runs part after day 280.** The final commit forbids the soil a channelled hollow ramp turns into a ramp beside the stair's foot. That one tile leaves the floor (3, −4, −2) unwalled, and the timelines part. Year 4 then holds 12 deaths in one run and 27 in the other. The 27 are outdoor deaths in the raids of days 370–371 and 438–439, which the script answered by standing down, plus 3 to a tunnel from the open ground on day 382; none comes through a sealed tunnel or a tunnel's foot. One six-year timeline per side cannot price this, and the batched sweep on master will. On master's own timeline the change plays equal (above).
- **CI** 47996497516 at `276159ab`: pass (also 47977928985 and 47986823912 on the earlier commits).
- **Unit tests** `test/unit/t913-old-stair-beside-hollow.test.ts` and `test/unit/t922-shut-in-tunnel.test.ts`. T-913's first test and T-922's first three fail on master's script (checked); T-913's second, the hollow's only way out, guards the fill. T-922's fourth, the heard route past the wall, fails on the change's `687e301b` before the fix it guards. Typecheck and lint are clean; the T-893, T-903, T-907 and T-908 unit tests still pass.
