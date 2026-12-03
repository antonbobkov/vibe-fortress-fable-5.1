# T-874 — A gate wall lost late in a siege fails the T-156 witness on three-years-p4-2

**Closed:** 2026-12-03, in ac47f6a8, 3c6eb332, ab840fa8.

**Source:** [T-868](T-868-haul-follows-moved-container.md)'s paired sweep, run 46982394898 at `ffba93f2`, job `sweep (p4-2, 150)` · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p4-2` at shift 150, with T-868 (which moves every timeline), the run ends with the T-156 witness `gate walls built` missing. The base sweep on master `2aa750de` (run 46981843841) ran this seed-shift clean, so this is most likely a new timeline reaching a gap in the script's witness, not T-868's own fault (T-868 changes only hauls into containers).

What the job log shows: a Gloam powder crew blew the gate door at 32,9,32 (`powder-blown:door:slate@32,9,32`); a raid was on from day 325 (tick 389,000) to day 331; the run ended on day 337. The gate walls stand beside the gate door (cx+5 and cx+7 on the door's rows), so the blast most likely took a wall with the door.

The likely gap: the door's excuse (T-846, T-826) counts its five days again from each alert while the door is down, but the wall's (`gateWallLostTick`, T-426, `keepGateWalls`) counts only from when the wall was first found missing. A wall blown early in a six-day siege is no longer excused at the end of year 3, though no calm day came to rebuild it.

## What to do

- Confirm on GitHub (a perf probe through `measure.yml`, `three-years-p4-2` at shift 150 on `ffba93f2` or a later master that still moves it there) what took the wall, when, and whether its replacement was placed and why it was not built by the end.
- If it is the excuse: count a gate wall's five days again from each alert while it is down, as the door's are (test/scenarios/three_years_fortress.ts, `keepGateWalls` and `fortressWitnesses`), and say so in testing-strategy.md where the witnesses are described. If it is something else (the wall not placed again, its builder blocked), fix that.

## Cause (the agent, 2026-12-03)

- **On current master `three-years-p4-2` at shift 150 no longer blows the gate** (d99ec031 with the gate journal, run 47066110105, passed).
- **On `ffba93f2` it does, and the excuse is the gap.** ffba93f2 with the gate journal and the wall clock below (branch `t874-probe`, run 47074512107): on day 329, under a raid's alert, a Gloam charge at the north door took it and the walls at (33,9), (33,10), (33,11) and (31,11) (their tiles open; the ones at (31,9) and (31,10) floors). The script placed all six again at once (a wall over open that its neighbours support is accepted), but the alert kept the builders in until day 332; the walls went up on days 333 to 335, and the last, at (31,11), was still being built when a new alert came on day 336, the run's last. The wall's clock had started on day 329, so by the end (about 7.5 days) it was no longer excused: the witness's `gate walls built` missing. The door's clock is counted again from each alert (T-846) and excused its door.

## Decisions (the agent, 2026-12-03)

- **A gate wall's rebuild excuse is counted again from each alert while a wall is down**, as a door's is (`keepGateWalls`; `GATE_WALL_REBUILD_TICKS` unchanged, five days). Only the clock moves: it reads the alert and never writes the world, so no timeline moves. testing-strategy.md § the witnesses says so, and that the script puts back the gate's ground (T-872).

## Measurements

- **The same timeline with the wall clock** (run 47074512107): the seed passes its witnesses; the clock stood at the last alert's tick (402160) at the end.
- **Unit test**: `t426-gate-wall-rebuilt.test.ts`, describe T-874: the clock restarts under the alert and stays once it is calm.
- The sweep, defence, instrument and CI: shared with T-872 (its work file): 0 of 80 timelines moved, pass.
