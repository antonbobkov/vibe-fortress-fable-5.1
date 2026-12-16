# T-1247 — A studies-on peril-4 hall ends without its gate walls

**Source:** [T-1229](../archive/tasks/T-1229-four-benches-measure.md) (sweep 49706461268, job `sweep (p4-5, 100)`) · **Size:** S · **Status:** open

## Why

In T-1229's final studies-on sweep, `three-years-p4-5` at shift 100 failed its T-156 witnesses: a living fortress of 54 adults whose gate walls were not all built at the end of year 3 (and one witness more). Between days 280 and 308, after a Gloam raid on day 283, its meals went from 773 to 0 and its wealth from 80,000 to 34,000. The studies-off baseline (49590420403) passed this seed-shift. Whether the raid broke the walls and the script failed to put them back, or the script took them down itself, is not known.

## What to do

Play `three-years-p4-5` at shift 100 with studies on (`test/perf/t1229_study_trace.test.ts` with `PROBE_SEED=three-years-p4-5 PROBE_SHIFT=100`, on GitHub) and trace the gate walls and the food store from day 270. Fix the script, or the witness if the outcome is a fair one (a wall lost within `GATE_WALL_REBUILD_TICKS` of the end is already excused).

## Tests

The seed-shift passes its witnesses in a studies-on sweep.
