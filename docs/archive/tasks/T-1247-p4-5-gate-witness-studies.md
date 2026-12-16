# T-1247 — A studies-on peril-4 hall ends without its gate walls

**Closed:** 2026-12-15, in b991e0187.

**Source:** [T-1229](T-1229-four-benches-measure.md) (sweep 49706461268, job `sweep (p4-5, 100)`) · **Size:** S · **Status:** open

## Why

In T-1229's final studies-on sweep, `three-years-p4-5` at shift 100 failed its T-156 witnesses: a living fortress of 54 adults whose gate walls were not all built at the end of year 3 (and one witness more). Between days 280 and 308, after a Gloam raid on day 283, its meals went from 773 to 0 and its wealth from 80,000 to 34,000. The studies-off baseline (49590420403) passed this seed-shift. Whether the raid broke the walls and the script failed to put them back, or the script took them down itself, is not known.

## What to do

Play `three-years-p4-5` at shift 100 with studies on (`test/perf/t1229_study_trace.test.ts` with `PROBE_SEED=three-years-p4-5 PROBE_SHIFT=100`, on GitHub) and trace the gate walls and the food store from day 270. Fix the script, or the witness if the outcome is a fair one (a wall lost within `GATE_WALL_REBUILD_TICKS` of the end is already excused).

## Tests

The seed-shift passes its witnesses in a studies-on sweep.

## Decision

A script artefact, fixed in the script. Traced with the gate journal (`THREE_YEARS_GATE_JOURNAL=1`, which now also notes a gate wall's stalled build job, where the workers stand against its stand tiles, the second line's doors and the shaft): `three_years_seeds.test.ts` at `three-years-p4-5`, shift 100, studies on, reproduces the sweep's game exactly (runs 49725448430 at the T-1229 branch, 49731734186 at master `64d426e3`).

- Day 283: a Gloam charge blew the north gate door and the four walls beside it (`blasted: hostile`). The script placed the walls again at once.
- Day 287 on: under the calm, the walls' build jobs stood open with every one of the 36 builders unable to reach a stand tile. The second line's four doors stood `locked`: the halls (walker region 151) were cut from the stair's foot and the shaft (region 251). The look at the all-clear had found wolves with nobody in front of the line and locked it outright (`endLook`, T-897).
- `keepInnerLine`, which sets the line back to lock on the alert in the calm, returned at once unless both gate doors were placed; the north door waited on its walls, which nobody could reach. Nothing ever unlocked the line again: the gate stayed open, and the fortress lived behind the locked line to the end of Year 3 (meals 773 to 0, the farms and stocks above out of reach, wealth 80,000 to 34,000, a famine from day 315).

The fix: the script keeps its second line once the gate has stood (`gate stood`), whether or not a gate door is down. The game did nothing wrong: a locked door stays locked until the player opens it. The witness stays as it is.

Test: `test/unit/t1247-inner-line-gate-down.test.ts` (fails without the fix). Checked on the seed: run 49734292507 (master with the fix alone): the walls are built again on days 286 and 287 and the north door hangs on day 288; the hall ends Year 3 with 63 living, 1,082 meals and its witnesses passed. In the studies-on sweep 49734784656 (with T-1246) every seed-shift passed its witnesses.
