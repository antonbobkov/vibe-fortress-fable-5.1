# T-925 — The script floors a shaft over a dwarf standing on its stairs, who dies of thirst there

**Source:** [T-915's work file](../archive/tasks/T-915-waiting-haul-holds-slot.md) § The defence drop, its probe of `defence-year-6` at watch cadence 30 on the change (run 47956896933; followed locally with `T915_FOLLOW=16777284`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `defence-year-6` at cadence 30 (T-915's change, a1376b2f), dwarf 16777284 stood at (31, 5, 31), one level under the ground. On day 59 (tick 69802) a `build` job (worker 16777285) finished a built floor at (31, 5, 32), right above him. From then on all four tiles beside him were wall, and he reached none of the other ten dwarves. He stood there `idle` or at `need`, his thirst rising from 27 to 100 by day 61, and on day 77 he died of thirst (cause `starvation`), indoors, on a calm day, with 55 drinks in stock.

The floor is the three-year script's `keepShaftsFilled` (`test/scenarios/three_years_fortress.ts`, T-893, shared by `defence_year`). Once the alert is calm, it channels a tunnel's down stair on the ground and lays a built floor over the hole, and "the stairs below are left, cut off". It does not look for a dwarf on those stairs, and nothing in 14 refuses a floor that shuts a creature in. Whether a dwarf stands there when the floor goes down is luck of the timeline; the base can do the same.

## What to do

- Before `keepShaftsFilled` floors or walls a shaft's top, check that no fortress creature stands on the stairs or tiles cut off below it, as a player who looks would; wait for the next look while one does.
- Decide whether 14 should refuse a construction that would leave a creature with no way out, as a rule. That would be a spec change with its own task.
