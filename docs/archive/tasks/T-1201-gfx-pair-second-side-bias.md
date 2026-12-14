# T-1201 — The frame measurement's pairs favour their second side

**Closed:** 2026-12-14, in b7015d33.

**Source:** T-1160 (its measure runs 49235066615, 49236599900, 49236645861, 49240338142, 49242810385; see [its work file](T-1160-profiled-frame-pixels-off-by-one.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

`graphics-frame-page.ts`'s `pairCase` draws one world two ways frame for frame and reports "b less a, frame by frame (median)" as the cost of a change. On the reference fortress at zoom 1, pairs whose two sides draw alike read the second side faster by itself: "need poses (a) or none (b)" with none of the 80 dwarves at a need pose gave -0.22, -0.57, -0.21, -0.33 and +0.02 ms over five runs, and "building ahead (a) or not (b)" leans the same way. The sides alternate which draws first each frame, so it is not the order within a frame; it may be the second side's renderer and backends being made later (their caches, the garbage collector's state), or the page's compare of each side every tenth frame. T-1160 worked round it by timing its pair both ways round and halving the difference; a pair read on its own over-states the cost of every change by up to half a millisecond on that fixture.

## What to do

- Add a pair whose two sides are the same and report it in every run, or find the cause and remove it.
- Then either correct each pair by it, or run each pair both ways round and report the change as half the difference of the two "b less a".

## Tests

The same-sides pair reads within ±0.1 ms on both fixtures over three runs, or the report gives each change corrected.

## Progress (2026-12-14, branch t1115-pass6)

Done, with T-1115's sixth pass ([its report](../../../reports/audits/2026-12-14-graphics-frame-at-zoom-1-pass-6.md)):

- **One cause, removed.** `pairCase` compared each side with the reference backend every tenth frame, between the timed frames (forty reference draws and a full read a compare). The frames it compared on (9, 19, …) are odd, so side b drew first there, and side a drew right after b's compare and again first in the next frame, right after its own: two of every ten of a's timed frames followed a compare, none of b's. Each side's last frame is now drawn again and compared after the timed frames, so no timed frame follows a compare.
- **A pair whose sides are the same** ("the same both sides") is reported in every run.
- **A change is measured both ways round** (`bothWays` in `graphics-frame-page.ts`): the pair with it on side a, then on side b, and the change reported as half the difference of the two "b less a", which takes out whatever a side gains or loses of itself.

Measured (`measure.yml`, suite=graphics), "b less a" of the frame, reference fortress / played fixture:

| Run | Same sides, compared every tenth frame (as before) | Same sides, compared after the frames |
|---|---|---|
| 49268868986 | −0.06 / −0.02 | +0.01 / +0.02 |
| 49268875389 | +0.08 / −0.07 | −0.11 / +0.01 |
| 49270267595 | −0.30 / −0.03 | −0.01 / +0.07 |
| 49270272168 | +0.07 / −0.06 | −0.10 / +0.01 |
| 49272172073 | — | +0.38 / +0.01 |
| 49272176785 | — | +0.14 / −0.00 |

On the played fixture the same sides read within ±0.1 ms in every run. On the reference fortress they still stray by up to 0.4 ms either way: in the last two runs the pair came first after the single cases (in the others it came after the diagnostic pair) and read the second side slower. So the compare was one cause, not the only one; what is left changes sign from run to run and is not explained. A pair read on its own on the reference fortress is good to about ±0.4 ms; the changes of T-1115's sixth pass are reported both ways round, which takes the bias out whatever its cause (the task's "or the report gives each change corrected"). Closed on that.
