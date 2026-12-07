# T-913 — A filled tunnel's stair beside the hollow keeps its foot the outside's

**Source:** [T-907's work file](../archive/tasks/T-907-old-tunnel-floor-under-soil.md), its six-year probe of `three-years-p4-1` at peril 4, breakers on (run 47692079500 at `1fd31f35`; base run 47692076912) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-1` day 324's tunnel cut its stair down from the ground at (3, −5, 0), relative to the gate's stair, through (3, −5, −1) to (3, −5, −2), and went level through the soil into the fortress. `keepShaftsFilled` channelled the top at (3, −5, 0) and laid a floor over it (T-893), and T-907 walls the floors in front of the tunnel's wall. But (3, −5, −1) is on the level of the hollow north of the gate, beside its ramp at (4, −5, −1) (the day-372 dump), and a walker steps onto the stair there from the ramp. So the stair's foot (3, −5, −2), two levels under the ground, stayed the outside's, and the sappers of days 372, 427 and 478 started there (8 dead on those raids' days). The base had the same pocket open: its day-634 sapper started from (3, −3, −2), beside that foot.

A wall cannot go on a stair, and `shaftTops` keeps only the topmost stair of a column (or the first stair cut on the start's level when a route starts under the sky).

## What to do

- Trace the pocket with the six-year probe's `T893_WATCH` on (3, −5, −1), (3, −5, −2) and (4, −5, −1), to confirm the way in from the ramp.
- Have the script fill a tunnel's stair that stands beside open ground on its own level as it fills a top (channel it out, and a built wall over the hole under a roof), or wall the open tile beside it if that is not the hollow's only way; say which and why, with its cost.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.
