# T-874 — A gate wall lost late in a siege fails the T-156 witness on three-years-p4-2

**Source:** [T-868](../archive/tasks/T-868-haul-follows-moved-container.md)'s paired sweep, run 46982394898 at `ffba93f2`, job `sweep (p4-2, 150)` · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p4-2` at shift 150, with T-868 (which moves every timeline), the run ends with the T-156 witness `gate walls built` missing. The base sweep on master `2aa750de` (run 46981843841) ran this seed-shift clean, so this is most likely a new timeline reaching a gap in the script's witness, not T-868's own fault (T-868 changes only hauls into containers).

What the job log shows: a Gloam powder crew blew the gate door at 32,9,32 (`powder-blown:door:slate@32,9,32`); a raid was on from day 325 (tick 389,000) to day 331; the run ended on day 337. The gate walls stand beside the gate door (cx+5 and cx+7 on the door's rows), so the blast most likely took a wall with the door.

The likely gap: the door's excuse (T-846, T-826) counts its five days again from each alert while the door is down, but the wall's (`gateWallLostTick`, T-426, `keepGateWalls`) counts only from when the wall was first found missing. A wall blown early in a six-day siege is no longer excused at the end of year 3, though no calm day came to rebuild it.

## What to do

- Confirm on GitHub (a perf probe through `measure.yml`, `three-years-p4-2` at shift 150 on `ffba93f2` or a later master that still moves it there) what took the wall, when, and whether its replacement was placed and why it was not built by the end.
- If it is the excuse: count a gate wall's five days again from each alert while it is down, as the door's are (test/scenarios/three_years_fortress.ts, `keepGateWalls` and `fortressWitnesses`), and say so in testing-strategy.md where the witnesses are described. If it is something else (the wall not placed again, its builder blocked), fix that.
