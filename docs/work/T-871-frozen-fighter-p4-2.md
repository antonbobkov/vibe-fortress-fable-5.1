# T-871 — A dwarf stands idle in a fight for two days on three-years-p4-2

**Source:** [T-867](../archive/tasks/T-867-placebo-calibration.md) § Placebos run (master `0cecaa3d`'s sweep, Measure run 46900756216, job `sweep (p4-2, 100)`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On master `0cecaa3d`, `three-years-p4-2` at shift 100 failed the T-176 invariants:

```
dwarf.frozen-2d (idle/Fighting) from tick 357600: t357600: dwarf 117441968 Norna Thunderstair 32,35,26|idle|Fighting|0
target 61616 unchanged since t355145; needs {"hunger":100,"thirst":100,"rest":100,"social":100,"comfort":100,"purpose":100,"joy":100}
```

A dwarf held `idle` with the activity `Fighting` and target 61616 for two days with no change. T-648 fixed one way into this (a fight that harms no one, 16 § Targeting); this is another, or the same by another road. Every need reads 100, which is odd for a dwarf two days in one place. The other 79 seed-shifts of the sweep, and the T-867 placebos' 480, did not hit it.

## What to do

- Replay `three-years-p4-2` at shift 100 on GitHub (`measure.yml` `suite=perf` with the seed file and `THREE_YEARS_SHIFT=100`, or a probe) to tick 355145 and log what entity 61616 is and why the fight neither resolves nor ends.
- Fix the cause in 16 (or the system that holds the target), with a unit test of the state that froze; edit 16 § Targeting if the rule changes.
- Measure with a paired sweep against master.
