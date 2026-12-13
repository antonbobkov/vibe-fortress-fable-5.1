# T-1152 — A sleeping animal or cavern monster is struck as awake

**Closed:** 2026-12-12, in cfe48938.

**Source:** T-1140 (a dwarf walking to bed is awake): 16's `isAsleep` reads only a dwarf's sleep (core's `liesAsleep`) · **Size:** S · **Needs:** — · **Status:** open

## Why

16 § Melee resolution gives an attacker +40 to hit a defender "unconscious or asleep", and an asleep defender neither parries nor blocks. `combat/melee.ts`'s `isAsleep` asks only about a dwarf on 10's sleep errand. A wild animal in its `sleep` state (08 § Wild behavior, `Wild.state`) and a cavern monster lying `asleep` (18 § Cavern monsters, `Hostile.behaviorState`) are struck as if awake, though a hunter or a soldier who finds one asleep is the case the bonus is for. 08 already wakes an animal struck in its sleep; the first blow is the one this would change.

## What to do

Decide in 16 § Melee resolution whether a sleeping animal or monster is asleep for the to-hit (the plain reading of the rule says yes). If so, add both to `isAsleep`, pin it with a unit test (a blow at a sleeping wolf, then at the same wolf awake), and run the paired sweep and defence_seeds: it is a rule change that moves the hunts and the cavern fights.
