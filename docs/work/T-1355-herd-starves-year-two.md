# T-1355 — The herd that lives through its first winter starves in year two

**Source:** T-1346's food probe (seed three-years-p0-3, run 50228600438) · **Size:** M · **Needs:** — · **Status:** open

## Why

- With grazers breaking out of a bare pasture (T-1346) the probe's herd lives through the first winter (8 in Y1 winter, none starved; master lost 4 of 6 there) and grows to 11 by Y2 spring.
- Then it starves: 1 in Y2 summer, 4 in Y2 autumn, 7 in Y2 winter, down to 2 goats for the rest of the run. The pasture is 300 tiles; the fortress has grown to 53 dwarves by then.
- So the herd outgrows what its pasture and the grazing ground about the wagon feed, though the breeding cap's pasture line (T-1335) should hold births to what the pastures feed. Something feeds fewer than the cap counts: the wagon's grass built over or trampled as the fortress grows, the cap counting grass that is under snow, or the script's pasture standing in shade or on a slope.

## What to do

- Trace the probe's Y2: grass in the pasture and about the wagon by season, the breeding cap and what it counted, where the grazers stood while starving (in the pasture, out, in the hall).
- Decide whether the cap should count winter grass (none outdoors), whether the script should give the herd a cave-moss pasture before its second winter, or whether the broken-out herd should come in to the hall's food (fodder) when the wagon's grass is gone.

## Spec

- `docs/02-systems/08-animals-and-domestication.md` § Breeding and § Pastures and feeding if the cap or feeding changes; none if only the script changes.

## Tests

- The food probe on three-years-p0-3: the herd by season through year three, starved deaths against run 50228600438.
