# T-1430 — Jobs: forty "Hunt deer · no worker" rows bury the list in a large fort

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [UI sweep 2](../../../reports/audits/2026-12-22-ui-sweep-2.md), finding E · **Severity:** minor · **Size:** S · **Needs:** a spec change (`panels.md` § Jobs: "nor a job on a creature") · **Status:** open

## Why

On the mature fixture (80 dwarves, Year 3), Jobs shows `Plant`, `Plant ×15`, `Plant ×96`, then the rest of its 45 rows are hunts. They come in turn, `Hunt deer`, `Hunt fox`, `Hunt wild horse`, each with `no worker`, about 44 rows for 15 deer, 14 foxes and some horses (both modes, `reference-fortress-*/jobs.png`). The 24 other open jobs, and the 171 blocked ones that the summary line counts, are below the fold. The young fixture has the same thing on a small scale: six `Hunt cave crab · no worker` rows, split by a `Haul ×6`.

The rows follow the spec: "A claimed job never batches …, nor a job on a creature (Hunt cave crab, Carry patient Liv Hammerfall)". A claimed hunt or a patient's carry should keep its own row, because its target is its fact. But an open hunt that nobody takes, for an animal the player marked with `[h]` by species, reads better as one row per species.

## What to do

- Batch open or blocked hunts by species when their reason is the same: `Hunt deer ×15 · no worker`, `Hunt fox ×14 · no worker`. Claimed hunts and patient carries stay one row each.
- The batch row's line under the list says why nobody takes it ("Nobody takes it: no dwarf has the hunting labor. Turn it on in Labors [l]."), as for any batch. `[x]` on the row cancels the hunts of that species, which is what `[h] hunt toggle` in Animals › Wild does too.
- `panels.md` § Jobs: change "nor a job on a creature" to "nor a claimed job on a creature, nor a carry".

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Jobs (batches).

## Tests

- A UI test: a fortress with 15 deer and 14 foxes marked to hunt and no hunter shows two hunt rows, `Hunt deer ×15` and `Hunt fox ×14`, each with `no worker`. A claimed hunt shows its own row with the hunter's name.

## Decision

(2026-12-22, build agent, owner away.) As the file says, with the rule worded by name rather than by job type: a job on a creature batches with like jobs when the list names its creature by its species (`Hunt deer ×15`), and never when it names it by its own name (a dwarf a patient's carry is for, a named animal): "nor a job on a creature the list names by its own name". So a patient's carry, which always names a dwarf, stays one row, and so does a hunt of a named animal. `[x]` on a batch of hunts of one species sends `SetHuntable { species, on: false }` before the cancels, as `[h]` in Animals › Wild does; otherwise 09's producer would make the hunts again at its next scan. A single hunt row's `[x]` is unchanged.
