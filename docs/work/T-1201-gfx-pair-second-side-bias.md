# T-1201 — The frame measurement's pairs favour their second side

**Source:** T-1160 (its measure runs 49235066615, 49236599900, 49236645861, 49240338142, 49242810385; see [its work file](../archive/tasks/T-1160-profiled-frame-pixels-off-by-one.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

`graphics-frame-page.ts`'s `pairCase` draws one world two ways frame for frame and reports "b less a, frame by frame (median)" as the cost of a change. On the reference fortress at zoom 1, pairs whose two sides draw alike read the second side faster by itself: "need poses (a) or none (b)" with none of the 80 dwarves at a need pose gave -0.22, -0.57, -0.21, -0.33 and +0.02 ms over five runs, and "building ahead (a) or not (b)" leans the same way. The sides alternate which draws first each frame, so it is not the order within a frame; it may be the second side's renderer and backends being made later (their caches, the garbage collector's state), or the page's compare of each side every tenth frame. T-1160 worked round it by timing its pair both ways round and halving the difference; a pair read on its own over-states the cost of every change by up to half a millisecond on that fixture.

## What to do

- Add a pair whose two sides are the same and report it in every run, or find the cause and remove it.
- Then either correct each pair by it, or run each pair both ways round and report the change as half the difference of the two "b less a".

## Tests

The same-sides pair reads within ±0.1 ms on both fixtures over three runs, or the report gives each change corrected.
