# T-904 — A blast opens the gate's ground and the lining stops walling under it

**Source:** [T-893's work file](../archive/tasks/T-893-old-tunnel-shaft-reused.md), the six-year probe of `three-years-p4-1` at peril 4, breakers on, with `T893_WATCH` (run 47572154803, T-893's branch on master `04a781ae`) · **Size:** M · **Needs:** — · **Status:** open

## Why

On `three-years-p4-1` the raid of day 349 dug from the hollow north of the gate (open ground a level down) one tile into the soil and down: its stair at (3, −5, −1) stood beside the stairs of day 293's tunnel, filled at the top, and joined them to the outside for the rest of the raid. On tick 419,034 the raid's powder charge at the north gate door cleared the 3 × 3 × 3 cube over (0, −1, 0): the paved ground over the coal drifts off the shaft at (−1 … 1, −2 … 0, 0) opened (a construction with no wall under it opens, 03 § Blasting). Within the hour the soil lining's built walls at (1, −3, −1) and (2, −3, −1) came down to floors and the one at (3, −3, −1) to open air (as a ram's break leaves them: a floor of the wall beneath, open where a floor lies under it), which joined those old stairs to the drift. The sappers of days 396 and 485 then dug from the hollow one or two tiles into the old stairs, which were now the fortress's.

After the raid the lining walled the open tile again (T-893) but not the two floors: the drift tiles beside them lie under the opened ground and are open to the sky now, and the lining's search of dug tiles in front of the line stops at open-sky tiles (T-884), so the two floors are beside nothing it found.

## What to do

- Trace what took the three lining walls down on tick ~419,700 (the ram, a breaker, a collapse) with `T893_WATCH` and the parties' places.
- Have the script answer as a player would: lay the gate's ground again over the drifts after a blast (a built floor over the open tiles, as `keepGateGround` puts back the gate's stair), and have the lining look through open-sky dug tiles in front of the line, so the lining's walls beside them are walled again.
- Measure with the six-year probe `three-years-p4-1:4:1` and a paired sweep.
