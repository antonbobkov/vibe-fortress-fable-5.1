# T-1355 — The herd that lives through its first winter starves in year two

**Closed:** 2026-12-18, in a12d71268.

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

## Done

**Cause.** Nothing in the simulation held births to the pastures. The breeding cap is the player's number, 12 a species (goats and sheep counted apart), and T-1335's "Breeding cap 12: pastures feed 9" was only a line in the Animals panel. The probe's 300-tile pasture fed 4; the herd bred to 11 under two caps of 12 and starved in year two.

**The pastures' room** (08 § Breeding). A grazer is conceived only while the fortress's tame grazers (young included) and the pregnant ones are fewer than all its pastures feed at full grass: grass and grazed soil that regrows (07's `bareSoil`), 64 a grazer, so a pasture being eaten keeps its count. A litter is cut to the room left, at least one young. A fortress with no pasture breeds no grazer. The Animals panel (under the cap) and the pasture's zone panel say "Breeding stopped: 4 grazers; pastures feed 4 at full grass", or "…and 1 unborn…", or "no pasture feeds the grazers".

**Resting** (08 § Pastures and feeding). With the room alone (run 50259535655) the herd held at 4 for two and a half years but lost all 4 in Y3 winter: its pasture was eaten to 10 grass of 300 in the first winter and never grew back (19 to 43 grass for two years, the herd eating each tuft as it regrew), and by Y3 the wagon's ground fed nobody. So a pasture under its rest mark (32 grass a grazer assigned, at most half its ground) *rests*: its grazers that are out stay out and leave its grass alone until it is back to the mark (not outdoors in winter, when nothing regrows). The pasture's panel says "Resting: its grazers graze outside until it has 128 grass".

**Probe** (`t1336_food_probe`, three-years-p0-3; herd at each season's end, Spring Summer Autumn Winter; starved deaths over three years):

| Run | Y1 | Y2 | Y3 | Starved |
|---|---|---|---|---|
| base 50151287700 | 4 5 6 2 | 2 2 2 2 | 2 2 2 2 | 4 |
| food fixes 50151302016 | 4 6 6 0 | 0 0 0 0 | 0 0 0 0 | 8 |
| break-out 50228600438 | 4 6 8 8 | 11 11 8 2 | 2 2 2 2 | 12 |
| the room only 50259535655 | 4 4 4 4 | 4 4 4 4 | 4 4 4 0 | 4 |
| this change 50266254987 | 4 4 4 4 | 4 4 4 4 | 4 4 4 4 | 0 |

The pasture's grass at season ends with this change: 186, 132, 115, 58 in Y1; 116, 120, 124, 57 in Y2; 120, 131, 125, 57 in Y3 (the room only: 10 by Y1 winter, then 19 to 43). "Will be bare" alert-days fell from 28 a season to 0 to 11. The herd still reads "starving" now and then (1 to 4 lines a season) and lives.

**Sweep.** Paired sweep 50269022258 against master's 50252545570: pass, 0 of 80 timelines moved (the script's fortresses keep no breeding grazers in a pasture). Both fail the invariants of `three-years-p2-4` at shift 100 alike (a craft job holding a dead item, T-NEW craft-job-holds-dead-item).
