# T-1211 — A gate door lost two days before the end, with no breaker or blast seen, fails "gate doors built"

**Source:** [T-1203](../archive/tasks/T-1203-three-year-script-builds-round-wagon.md) (sweep 49296077395, `three-years-p4-6` at shift 150; gate journal 49316490086) · **Size:** S · **Needs:** none · **Status:** open

## Why

On `three-years-p4-6` at shift 150 the run failed the T-156 witness "gate doors built". The gate journal (`THREE_YEARS_GATE_JOURNAL=1`) shows both iron gate doors built by day 194; on day 334, under a hearth alert two days before the end, the north door is `gone` with no `DoorBroken` event and no replacement planned. The witness excuses a door broken by breakers or blown by a Gloam charge (`gateDoorBrokenTick`) or taken down by the script's own swap, within `GATE_WALL_REBUILD_TICKS` of the end; a door lost another way (fire, perhaps) is not excused, and the script does not place it again.

## What to do

Find what took the door (replay the seed-shift with the journal and the building's destroyed event), then either have the script place a lost gate door again whatever took it and the witness excuse it while it goes up, or fix the cause.

## Tests

A unit test on a gate door that goes another way; the seed-shift replayed.
