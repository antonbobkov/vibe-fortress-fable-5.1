# T-1268 — A channel dug from a ramp in a pit drops its digger: the Thane fell five levels into the cavern lake and drowned

**Source:** play-test 18 (`reports/audits/2026-12-16-playtest-18.md`, finding 2) · **Size:** S · **Needs:** — · **Status:** open

## Why

I wanted a well, so I dug a channel down to cavern 1's lake from the hall:

1. A channel at (54,49,z24), in the hall's floor. That left a ramp at (54,49,z23).
2. A second channel on that ramp, (54,49,z23). Under it was open cavern air down to the lake at z17.

The second channel was worked by Ingrid Shaletongue, the Thane. She stood on the ramp, as `03` says. The ramp's neighbours on z23 are all rock, so `03`'s step-off rule (T-1096) found no passable 8-neighbour. When the floor opened she fell five levels into water 5/7 and drowned:

- Summer 12: "Ingrid Shaletongue is wounded and needs care."
- "!! Ingrid Shaletongue, Thane, has drowned."

Picture: `reports/audits/2026-12-16-playtest-18/channel-drowned.webp`, the lake under the hall at z17. The cursor reads "Basalt floor · water 5/7", where she lay.

The tool said nothing at either step. The well works: it was built over the shaft and draws from the lake. But it cost the Thane, and her body never left the lake (see the burial finding).

The step-off rule only looks at the worker's own level. A ramp's way out is up: the ramp at z23 leads to the floor of z24, which was walkable all round. So a worker on a ramp had a safe exit the rule never tried.

## What to do

- In the channel step-off (`03` § Designations, "Channeling"), also consider the tiles a ramp leads up to (the level above, as the walker graph does) when the worker stands on a ramp. Then the digger steps up onto the hall floor before the ramp opens.
- If no exit is found and the drop below is more than one level or into water, the designation tool should say so: "Channel (54,49,z23): the digger will fall 6 levels into water." It could also refuse until a side is opened.

## Spec

- `docs/02-systems/03-terrain-and-mining.md` § Designations, the channeling step-off: a worker on a ramp may step to the tiles the ramp leads up to.

## Tests

- A unit test: a channel on a ramp at the bottom of a one-tile pit, over open air, moves the worker up to the level above before the floor opens. No `Fell` event.
