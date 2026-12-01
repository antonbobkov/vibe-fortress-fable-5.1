# T-NEW-1 — Measure the rockgnaw again once the script holds its gate

**Source:** T-825 (the rockgnaw), measurements · **Size:** S · **Needs:** T-835 · **Status:** open

## Why

T-825's rockgnaw comes from Year 4 at peril 4 (Year 6 at peril 2) with renown 30. In its six-year probe it was felt in none of four fortresses: two at peril 2 met no siege after their schedule stepped to peril 3, one at peril 4 never reached renown 30, and the one it met (`three-years-p4-1`) had already been let in by sappers' tunnels into its cave farm, so the siege loitered inside and the beast (which gnaws in only from outside) dug nothing. A stress that brings it with every raid from Year 3 cost +21 deaths and −43 living over four peril-4 seeds, nearly all on `p4-1`, again through the cave farm beside the gate (T-825 § Measurements). The rule is untested against a fortress whose gate holds until Year 4.

## What to do

- Once T-835's script answers the sapper (built walls lining the soil at the gate, the farm in rock, tunnels walled up before the next party), run T-825's six-year probe (`test/perf/t825_six_year_probe.test.ts`, `-f suite=perf`, `T825_CASES` with and without the row) at perils 2 and 4 on the four seeds T-825 used, and the stress with `T825_FROM_YEAR=3 T825_FLOOR=0 T825_KINDS=raid,siege`.
- Judge the floor (30, half the design's 60) and the first years against what renown T-836 gives Year-4 to Year-6 fortresses; record a cost of 2 noises or more for the owner.
