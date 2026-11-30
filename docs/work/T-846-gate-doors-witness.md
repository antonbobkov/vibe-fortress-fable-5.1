# T-846 — The three-year script's "gate doors built" witness fails when breakers take the gate late in Year 3

**Source:** [T-833](../archive/tasks/T-833-burst-rune-blasting-oil.md) ([report](../../reports/audits/2026-11-29-t833-rune-oil-arena.md), § The sweep) · **Size:** S (a trace, then the script or the witness) · **Needs:** — · **Status:** open

## Why

A sweep's seed job fails, and so its `sweep-verdict` job, when the T-156 witness `gate doors built` (`test/scenarios/three_years_fortress.ts`, the end-of-run witnesses) finds a gate door gone. Two sweeps on 2026-11-29 hit it on timelines that a change had parted from master's: T-831's at `three-years-p4-4` shift 50, and T-833's at `three-years-p4-6` shift 0 (both peril 4; T-833's timeline parted at its Year-3 spring caravan and lost four more dwarves to the raids from day 281). The paired verdicts passed; the failure is the witness, not a bound.

Siege breakers (T-822) break doors, and the script may not rebuild the gate before the run ends. So the witness can fail on any peril-4 timeline that a siege reaches late in Year 3, whatever the change: it reads as a fault of the change it lands on.

## What to do

- Trace one of the two (the seed's log, the `DoorBroken` events and the script's gate rebuild): is the gate broken and not yet rebuilt, or does the script stop rebuilding it?
- Then either the script rebuilds a broken gate door at once (if it does not), or the witness accepts a gate door broken by breakers within the last days of the run, saying so in testing-strategy.md.
