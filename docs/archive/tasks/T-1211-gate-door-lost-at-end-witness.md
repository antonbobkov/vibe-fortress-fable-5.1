# T-1211 — A gate door lost two days before the end, with no breaker or blast seen, fails "gate doors built"

**Closed:** 2026-12-14, in 9b2abb2f.

**Source:** [T-1203](T-1203-three-year-script-builds-round-wagon.md) (sweep 49296077395, `three-years-p4-6` at shift 150; gate journal 49316490086) · **Size:** S · **Needs:** none · **Status:** closed (2026-12-14)

## Why

On `three-years-p4-6` at shift 150 the run failed the T-156 witness "gate doors built". The gate journal (`THREE_YEARS_GATE_JOURNAL=1`) shows both iron gate doors built by day 194; on day 334, under a hearth alert two days before the end, the north door is `gone` with no `DoorBroken` event and no replacement planned. The witness excuses a door broken by breakers or blown by a Gloam charge (`gateDoorBrokenTick`) or taken down by the script's own swap, within `GATE_WALL_REBUILD_TICKS` of the end; a door lost another way (fire, perhaps) is not excused, and the script does not place it again.

## What to do

Find what took the door (replay the seed-shift with the journal and the building's destroyed event), then either have the script place a lost gate door again whatever took it and the witness excuse it while it goes up, or fix the cause.

## Tests

A unit test on a gate door that goes another way; the seed-shift replayed.

## Trace (2026-12-14)

`three-years-p4-6` at shift 150 replayed at `9c02d1b1` (the T-1203 journal run's commit) with a probe (branch `t-gate-door-probe`, not for master) that logged, in a tick window, every event touching the gate's 7 × 7 and the stack of each building removal and terrain change there (runs 49449833503, 49451897477):

- Day 334, tick 399810: the raid's Gloam blaster starts packing the north iron door (`PowderPacking`, face 32,17,32), its porter with the keg at 31,16,32.
- Tick 399811: the porter's keg goes off: `Blasted` of cause `fire`, `byId` 0, a 3 × 3 × 3 cube centred on the porter, from 13's `PowderHazards.tick` (carried powder within `POWDER_FIRE_RADIUS` of a fire). The fire is the fortress's surface still (32–34, 12–14, 32; a `fire` workshop), two tiles from the porter. The blast removes the door (14's `blasted`), the gate wall at 31,17, the paved floor at 31,16 and sets the tiles round it alight; the fire that follows burns the wall at 31,18 and others over the next 1,000 ticks.
- No `DoorBroken`, no `PowderMisfired`: the crew never finished, so the script's door clock (which took only `DoorBroken` and a `hostile` blast) never started. The walls' clock (`gateWallLostTick`, any loss) did, the script placed the walls again, and the door waited for them (it is placed only once its walls stand) through the alert to the end.

The game played by its rules (03 § Blasting, the hazards: carried powder a fire reaches goes off; the still is a `fire` workshop). Master's own timeline (run 49449845378 at `522bc9a1`, T-1205/T-1168/T-1161/T-1212 since) no longer meets this raid there and passes its witnesses.

## Decision

- **The script's, not the game's.** A Gloam porter's keg set off by the fortress's still is 03's hazard rule working; kept, and listed in `docs/fun-features.md`.
- **The witness excuses a gate door lost any way but the script's own taking down**, as a broken one, for `GATE_WALL_REBUILD_TICKS` after it went or after the last alert while it is down: a blast of any cause whose tiles held it, or a door the script had seen standing built that is gone with no `gate down <id>` phase. The script already places a lost door again once its walls stand (`keepGateWalls` places those). A door the script took down itself is still excused only for the swap's own window, and a stalled rebuild still fails. testing-strategy.md says so in the witness list.
- The gate journal's `gone` line names the cause of the last blast that held the door (`blasted`).

## Progress

- Script: `test/scenarios/three_years_fortress.ts` (`gateDoorsStood`, the door clock), `test/scenarios/three_years_gate_journal.ts`. Tests: `test/unit/t844-gate-swap.test.ts` § T-1211 (2; both fail on the base). Sim unchanged (script state the witness alone reads).
- 2026-12-14: the fixed script re-played on the original failing timeline (`p4-6` at shift 150, journal on) passes: run 49453894536; the north door's `gone` line reads `blasted: fire`. Master's own `p4-6` at 150: run 49449845378 passes. CI 49455073528 green, e2e: 64 passed.
