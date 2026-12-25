# T-1579 — What stops a ram is told when the ram has already broken the door

**Closed:** 2026-12-24, in 85a1c36b9.

**Source:** [play-test 37](../../../reports/audits/2026-12-24-playtest-37.md), finding 4 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Wolfgate, first siege, Autumn of Year 2. The warning came a day ahead and named "trollkin, a ram, a picklock and scaling ladders". I locked the door. Less than half an hour after the ram broke it came the hint: "Trollkin break doors, and a siege's ram breaks built walls too; raised bridges and rock hold." All 25 dwarves were dead within two days of it.

In a second run, with rock set at the gate by the debug hook, the ram worked at a built wall on the far side of the hill for two days. Only the Threats panel said so ("Ram at the east wall (rhyolite): 79% broken"). No line did.

## What to do

- Give `hint_troll` with the first warning that names a ram or trollkin, not with the first broken door.
- One alert line when a ram first strikes at a door or a wall: "The ram is at the east wall (rhyolite)." Once for each thing it turns to, with a click to the place.

## How to reproduce

Load `out/t-playtest-37-saves/B18-siege.deepholm` and let it run two days.

## Done when

The hint comes with the warning in a new world, and the line is there once in the ram's test.

## Decision

- The hint comes with a siege's warning, or with that of any party that has a ram, in the log right after it. The first broken door no longer gives it.
- The line is a new event, `RamAtFace`, once for each door or wall the ram strikes. It is kept with the ram's plan (`told`), so a crew drawn off and back does not say it twice.
