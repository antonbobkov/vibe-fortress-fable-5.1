# T-884 — Sappers come in at the gate's foot, in front of the second line

**Source:** [T-873's work file](../archive/tasks/T-873-breakers-p4-six-year-cost.md), the six-year probe's traces of `three-years-p4-4` at peril 4 (runs 47058037670 and 47092819711) · **Size:** M · **Needs:** — · **Status:** open

## Why

At peril 4 every raid from Year 3 brings sappers, and on `three-years-p4-4` their tunnels all start on the open ground within two tiles of the gate and come in one or two levels down beside the stair shaft: into the coal drifts and the cave farm off it, in front of the second line. The script's soil lining (T-835, `keepSoilLined`) digs and walls the soil beside the cave farm and the shaft and paves the ground over the farm, but never the gate's own ground (within two tiles), and not the soil beside the drifts. On day 381 (master `9dddc3b5`'s timeline) the squad, posted at the gatehouse stair for the raid, met the Gloam coming out of the tunnel in the shaft; those who fled went out through the tunnel and were cut down on the surface (18 dead with an ambush that sprang at the same time). Days 273 and 332 on master `d99ec031` are the same way in (14 and 15 dead).

## What to do

- Trace which tiles the tunnels cross on `three-years-p4-4` (days 273, 332 and 393 on master `d99ec031`, the probe's `T873_DUMP`).
- Have the script answer as a player who has read "with sappers" would: pave or wall the ground the tunnels start from (keeping the gate's wall and door tiles and the tiles outside its doors free, where they are put back after a breach), and line the soil beside every dug tile between the gate and the second line, not only the cave farm's.
- When a tunnel is heard heading in front of the second line, pull the squad behind the line before it breaks through, instead of leaving it at the gatehouse stair.
- Measure with a paired sweep and the six-year probe at peril 4.
