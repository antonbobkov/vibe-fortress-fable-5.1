# T-1406 — A hunter never gives up on quarry that runs out of sight; `HUNT_GIVE_UP_TICKS` is unused

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor · **Size:** S · **Status:** open

## Why

09 § Hunting: the hunter repeats "until the target is dead, flees out of perception for `HUNT_GIVE_UP_TICKS` (300), or the hunter runs out of ammunition".

`stepHunt` (`src/systems/jobs/steps.ts`) counts `lostTicks` only while the target has no `Position` (it is carried, caged or off the map), against a literal `300`; `HUNT_GIVE_UP_TICKS` in `src/systems/foraging/constants.ts` is used nowhere. A quarry that is merely far away or behind rock never counts as lost: the hunter chases a fleeing deer across the whole map, for as long as a path exists. 09's table is not mirrored by a test, and no test names the constant.

## What to do

Count the ticks the target is beyond the hunter's perception (16's `PERCEPTION_RADIUS` and line of sight, as 16's target loss does) or has no position, and give up at `HUNT_GIVE_UP_TICKS`; reset the count when it is seen again. Use the constant in place of the literal.

## Spec

- `docs/02-systems/09-hunting-gathering-fishing.md` § Hunting (already right).

## Tests

A unit test: a deer that flees 30 tiles away behind a wall: the hunt is abandoned (`HuntAbandoned`, `lost_target`) 300 ticks after it left sight, not before; one that comes back into sight at tick 200 resets the count.

## Decision

- The sight test is 16's: within `PERCEPTION_RADIUS` horizontally and two levels, and in 22's `lineOfSight`; a quarry with no position counts too. The count starts only once the hunter has seen its quarry ("flees out of perception"), so a hunter walking across the map to a deer it has not yet seen is not timed out. Seeing it again resets the count; at `HUNT_GIVE_UP_TICKS` the hunt ends with `HuntAbandoned { reason: lost_target }`.
- The old `unreachable` give-up shared `lostTicks`, which was reset every tick the quarry had a position, so it could never fire. It now has its own count (`unreachableTicks`) against the same constant, reset when a walk succeeds.

## Progress

2026-12-22: done on branch t-rules-1222a (code, spec, one unit test); local lint, typecheck, docs, strings, interface checks and the area tests pass; CI left to the merge gate (light-testing week).
