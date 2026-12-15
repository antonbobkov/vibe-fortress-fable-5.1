# T-1224 — On `three-years-p2-4` at shift 0 a soldier stands two days at a surface post with thirst 100

**Source:** [T-1215](../archive/tasks/T-1215-fixture-grows-for-its-population.md) (its seed runs) · **Size:** S (a trace first) · **Status:** open

## Why

The twenty-seed file's `three-years-p2-4` at shift 0 fails its invariants on T-1213's head (`2f158d4c`, run 49476963540) and, identically, with the fixture's growing halls on top (runs 49471662761, 49476971308): `dwarf.frozen-2d (duty/On duty)` for Oskar Wolfcrown at 34,11,32, a surface tile, unchanged from tick 275864 (day 229) to 278400, with thirst 100, hunger 57 and rest 88. 10 § Eating and drinking lets a soldier the alert's locks shut in at its post stay there, looking again each hour; two days at thirst 100 is past what the watch (`WATCH_HOURS`) and the hold mark should allow, or the post is one the script should not man under a long alert.

## What to do

Trace the seed from day 225 (`THREE_YEARS_WATCH` on the soldier): which squad and order hold it, the alert and the gate doors' locks, and what drink it could reach. Then decide between a rule (10 § Behavior selection step 5, a shut-in soldier) and the script's posting (`keepGateWatch`), and whether the invariant should excuse a soldier shut in by the locks. Check whether master before T-1213 (`f19ba76c`) fails the same.

## Tests

The seed at shift 0 passes; a unit test of whatever rule or script line changes.
