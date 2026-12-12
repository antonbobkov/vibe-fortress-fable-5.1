# T-1140 — A dwarf walking to bed counts as asleep in a fight

**Source:** T-NEW sleeper slides (`T-1139-sleeper-slides.md`): 10 sets the `sleep` activity when a dwarf sets out for bed · **Size:** S · **Needs:** — · **Status:** open

## Why

16 § Melee gives an attacker +40 to hit a defender "unconscious or asleep", and `combat/melee.ts`'s `isAsleep` reads the brain's `sleep` activity alone. 10 sets that activity when the dwarf sets out for its bed, so a dwarf walking across the fortress to bed is hit as if asleep in it. The graphical map now draws it walking (the scene's asleep is "lying where it sleeps").

## What to do

Decide in 16 § Melee whether "asleep" is the errand or lying in bed. If lying in bed, make `isAsleep` the scene's rule (the sleep activity, on its target tile, with no path; `core/movement.ts`'s `liesDown` is close) and pin it with a unit test. It moves the world hashes: a sim rule change, with its paired sweep.
