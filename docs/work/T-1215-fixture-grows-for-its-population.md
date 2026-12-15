# T-1215 — From day 140 the three-year fixture's dwarves stand idle a third of the day

**Source:** [T-1213](../archive/tasks/T-1213-fixture-idle-share.md) (its probe figures) · **Size:** M · **Status:** open

## Why

T-1213 split the pacing probe's `other` bucket: on the three-year fixture it is all idle, and idle grows with the population. On `three-years-p0-3`, with T-1213's idle hands (the script gives idle masons the fortress's rough stone to smooth and engrave), idle is 2–10% of the day to day 140 and then 24–38% of it with 44–56 dwarves (runs 49460346580; `pt9-a` 49460343238: 24% in days 196–224). By then the stone within reach of the hearth is smoothed and engraved (no idle-hands tile waiting in 71% of the idle samples), and the board offers the idle no job they may take: the craftsdwarf's job is held for its assigned worker, and a few digs and fellings wait for the pick and axe holders (`MINERS_PER_PICK` = 6, unmeasured).

## What to do

Have the script grow the fortress for its population as a player does: dig new rooms or a new level when the idle hands run out of stone (more picks for the miners as the digs grow, `MINERS_PER_PICK` measured), and a second craftsdwarf's workshop with no assigned worker for stone crafts. Measure with the pacing probe (`PACE_FROM=8 PACE_DAYS=224` on `pt9-a` and `three-years-p0-3`) before and after: idle under 10% of the day after day 140. A script change, batched.

## Tests

A unit test of the new script rule, the probe's figures before and after, and the scenario runs.
