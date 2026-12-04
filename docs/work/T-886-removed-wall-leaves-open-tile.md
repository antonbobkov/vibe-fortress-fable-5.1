# T-886 — A built wall that is removed, burned or melted over natural rock leaves an open tile nobody can stand on

**Source:** [T-880](../archive/tasks/T-880-plant-job-unreachable-p4-4.md)'s trace of `three-years-p4-4` at shift 100 (run 47177609626) · **Size:** S · **Needs:** — · **Status:** open

## Why

On p4-4 the three-year script closed a sapper's tunnel with a wooden wall on a dug farm-plot floor. When the wall burned (05 `burnOut`, "removed as a `remove` would"), the tile became `open` over the natural rock below. 03's `remove` turns a `wall` into `open`, and only a constructed *floor* over natural rock gives the natural floor back. The ice walls that melt (05) follow the same rule. An `open` tile over a natural wall cannot be stood on (22: `open` is impassable) and nothing falls through it, so it is a hole in the floor of a room that only a built floor mends. Two other paths treat the same wall differently: a wall a breaker breaks (`breakConstruction`) leaves a floor of the rock below, and so does the lowest level of a blast.

## What to do

- Decide whether a built wall over natural rock leaves that rock's floor when it is removed, burned or melted, as a broken wall does. If it does, change 03 § Designations (`remove`), 05's burn-out and melt, and their code, together. Check the systems that read the change: a zone's tiles qualify again (07, 14), support and collapse, and fluids.
- A unit test for each path.
