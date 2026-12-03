# T-NEW — A dwarf frozen in a fight on `three-years-p4-2` (`dwarf.frozen-2d`)

**Source:** [T-869's work file](T-869-equipped-items-on-floor.md), its paired sweep (base run 46960452111 at master `12b9085b`, change run 46968936212): the same finding on both sides · **Size:** M · **Needs:** — · **Status:** open

## Why

`three-years-p4-2` at shift 100 fails T-176's invariants at master `12b9085b`, with and without T-869:

- `dwarf.frozen-2d (idle/Fighting)` from tick 357,600: dwarf 117441968 (Norna Thunderstair) stands at 32,35,26, `idle`, its status `Fighting`, its target tile 61616 unchanged since t355,145, every need at 100.

The seed's job fails on this finding alone; the sweep verdict still passes. It is a fault of the timeline at master, not of T-869 (no timeline moved between the two sweeps).

## What to do

- Trace `three-years-p4-2` at shift 100 on master (`measure.yml -f suite=perf -f file=test/perf/three_years_seeds.test.ts -f perf_filter="'three-years-p4-2'" -f perf_env="THREE_YEARS_SHIFT=100 THREE_YEARS_WATCH=117441968"`) and find why a dwarf keeps a `Fighting` status and a target for two days while doing nothing: what it fights, whether the target is reachable or alive, and which of 10's or 16's paths should have cleared it.
- Fix it so a dwarf with no fight it can take up leaves the `Fighting` state, with a unit test.
