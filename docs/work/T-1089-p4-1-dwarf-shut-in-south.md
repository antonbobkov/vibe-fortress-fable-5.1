# T-1089 — A dwarf of `three-years-p4-1` starves shut in at (19, 40, 31) in Year 3

**Source:** [T-1076's work file](../archive/tasks/T-1076-stills-run-dry-year-three.md), its probes of `three-years-p4-1` at shift 0 (`t982_need_probe.test.ts`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On three timelines of `three-years-p4-1` at shift 0 one dwarf dies of `starvation` standing at (19, 40, 31), in a walker region of its own with no drink or food in it, idle ("No job"), hunger 100, its last target (25, 2, 32) unreachable:

- base `t1076-base` (`ec1de255`), run 48546286645: dwarf #419431056 on day 302;
- T-1076's first try, run 48546078866: #16777281 on day 301;
- T-1076's change, run 48550562882: #16777281 on day 282.

The same tile on timelines that otherwise differ (48 to 70 dwarves) suggests the script walls or digs something that shuts a dwarf in there, at the south of the map, at z 31, rather than chance.

## What to do

- Probe `three-years-p4-1` shift 0 with `T982_BOX` around (19, 40, 31) (say x 14..24, y 35..45, z 30..32) and `T982_DUMP` on the day before the death, to see what closed the region and when, and what the dwarf was doing when it was shut in.
- Fix what shut it in as T-982 did for the tomb and the tunnel walls (no wall or build that parts a dwarf from the halls), with a unit test that fails without it; script only unless a game rule is at fault.
