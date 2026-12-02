# T-846 — The three-year script's "gate doors built" witness fails when breakers take the gate late in Year 3

**Closed:** 2026-12-01, in e476a909, 9469115f.

**Source:** [T-833](T-833-burst-rune-blasting-oil.md) ([report](../../../reports/audits/2026-11-29-t833-rune-oil-arena.md), § The sweep) · **Size:** S (a trace, then the script or the witness) · **Needs:** — · **Status:** open

## Why

A sweep's seed job fails, and so its `sweep-verdict` job, when the T-156 witness `gate doors built` (`test/scenarios/three_years_fortress.ts`, the end-of-run witnesses) finds a gate door gone. Two sweeps on 2026-11-29 hit it on timelines that a change had parted from master's: T-831's at `three-years-p4-4` shift 50, and T-833's at `three-years-p4-6` shift 0 (both peril 4; T-833's timeline parted at its Year-3 spring caravan and lost four more dwarves to the raids from day 281). The paired verdicts passed; the failure is the witness, not a bound.

Siege breakers (T-822) break doors, and the script may not rebuild the gate before the run ends. So the witness can fail on any peril-4 timeline that a siege reaches late in Year 3, whatever the change: it reads as a fault of the change it lands on.

## What to do

- Trace one of the two (the seed's log, the `DoorBroken` events and the script's gate rebuild): is the gate broken and not yet rebuilt, or does the script stop rebuilding it?
- Then either the script rebuilds a broken gate door at once (if it does not), or the witness accepts a gate door broken by breakers within the last days of the run, saying so in testing-strategy.md.

## Trace (2026-12-01)

Both failing seed-shifts replayed with T-844's gate journal (runs of `three_years_seeds` through measure.yml's perf suite; [T-844 § Trace](T-844-stalled-gate-swap.md) has the method):

- **`three-years-p4-6` shift 0 at `438ecc79`** (T-833's sweep; run 46606832812): no breaker took the gate late. The north door, broken by a ram on day 188, was up again of iron on day 208. The south door was marked to come down for iron on day 161 and its `deconstruct` job stood open at routine priority until day 332; a mason took it then, under a raid's alert, and its iron door was not hung by day 336. The witness failed on T-844's stall.
- **`three-years-p4-4` shift 50 at `a703e13a`** (master's sweep, the timeline of T-831's base; run 46606718825): the same stall (the north door's job open 23 days), then its iron door, delivered, went with the siege of day 184, and the script's fallback for a missing iron door read `planned` only, so the door stood `constructing` and blocked to the end, 145 days.
- So the script does rebuild a broken gate door, and neither failure was a late breaker. Both are T-844's faults, fixed there. A siege can still break a gate door in the last days of Year 3 (at `ecf0c4b7`, `p4-6` shift 100: a ram broke the north door on day 188, and its replacement was up on day 201 after seven days of the siege's alert), and then the fortress has had no calm days to hang it.

## Decisions made in the work

- **The witness excuses a gate door that breakers broke, for `GATE_WALL_REBUILD_TICKS` (five days) after it broke or after the last alert while a door is down**, as a burnt gate wall is excused for five days (T-426). The script notes the tick a gate door is found gone with a `DoorBroken` event for it, moves it on each tick the alert is raised while a gate door is down, and clears it once both doors stand (`gateDoorBrokenTick`). A door the script took down itself is not excused: a stalled swap still fails the witness. testing-strategy.md says so, in the three-year fortress's witness list.
- **The script's rebuild is made faster rather than the witness wider where it could be:** a gate door put up again is placed at `KIT_FIRST` (T-844).
