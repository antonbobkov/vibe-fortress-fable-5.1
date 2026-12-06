# T-NEW — The gate witness fails when the script's metal door swap begins on Year 3's last day

**Source:** [T-902's work file](T-902-mason-stone-out-of-reach.md), the change's paired sweep (run 47614814441, `b525573f`), seed job `three-years-p4-3` at shift 50 · **Size:** S · **Needs:** — · **Status:** open

## Why

`three-years-p4-3` at shift 50 failed T-156's witnesses with `gate doors built`:

- On day 336, the last day of Year 3, alert calm, the script took a gate door down to hang it again of iron (`three_years_metal_gate` `{"day":336,"down":150995045}`). That is T-823's swap, one door at a time while the other stands.
- The run ended before the door was hung again.

The witness excuses a gate door that a breaker broke within `GATE_WALL_REBUILD_TICKS` (T-846), but on purpose not "a door taken down by the script itself". The rule is there to catch a script that leaves its gate open, but it also fails a swap that has only just begun. A swap begun on the last day can't be finished, so the run fails whenever a change moves the swap there. T-902 parted this timeline; on its base (run 47614785864) the same seed-shift passed.

## What to do

- Excuse a door that the metal swap has taken down within `GATE_WALL_REBUILD_TICKS`: record the tick the swap took it down, as `gateDoorBrokenTick` records a break. Or don't begin a swap in the last `GATE_WALL_REBUILD_TICKS` of Year 3. The first keeps every timeline as it is.
- Check with that seed-shift and the gate's unit tests. No sweep figure moves.
