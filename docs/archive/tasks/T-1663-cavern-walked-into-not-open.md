# T-1663 — A cavern that dwarves walk about in is still "not open"

**Closed:** 2026-12-25.

**Source:** [play-test 44](../../../reports/audits/2026-12-25-playtest-44.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

I dug down beside the second cavern and sent the squad in. They stood in three places there for eight days. The Threats panel went on saying "2: seen at (63,37,z14), not open · 10 monsters, none can reach the halls". No line in the log said that we had set foot in it.

A player who trusts the panel believes his stair to be shut when it is not.

## Why

A cavern seen but not entered is watched in two ways, and both miss this one (`src/systems/terrain`):

- `watchCaverns` waits until the ground **under the first glimpse** can be walked to. Here that ground is the bed of a lake (63,37,z9), which nobody can ever walk on.
- `checkOpened` looks at the tiles beside a new dig, but only at those within the cavern's band (z 11 to 14). The floor of this cavern is at z 10, one level under the band.

Checked on `e-au17`: (65,57,z10) shares its walking region with the hall's stair, and the watch still stands.

## How to reproduce

`e-au17` in `out/t-playtest-44-saves/`: open [t], and look at z 10 round (64,57).

## What to do

Count as the cavern's the floor below its band too, down to the first solid ground. The watch can also ask for any floor of the cavern, not only the one under the first glimpse.

The monsters' "none can reach" is worked out on its own; check it once the cavern counts as open.

## Done when

A test in which the first glimpse is over water and the stair comes down elsewhere: "open at …", and the event `CavernOpened` once. `e-au17` says "open" after its next dig.

## Decision

Done. Once an hour, while a cavern is watched, 03 looks whether ground of it can be walked to from the halls; it stops for good once the cavern is open. Cavern ground counts down to three levels under the band where the cavern's air stands over it: the floor the soldiers stood on lay there, which was the fault's other half. `e-au17` tells "Cavern 2 is open at (65,56,z10)" at its next full hour, without a dig. `f-sp1y3` likewise; `e-au14`, its stair unfinished, does not.
