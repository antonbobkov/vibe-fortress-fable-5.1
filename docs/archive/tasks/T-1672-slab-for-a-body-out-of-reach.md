# T-1672 — A ghost asks for a slab that nobody may cut

**Closed:** 2026-12-25.

**Source:** [play-test 45](../../../reports/audits/2026-12-25-playtest-45.md), finding 3 · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Gorm Copperfoot drowned and lay at the bottom of the sea. Everything told me to carve him a slab:

- the ghost's page: "Wish: Sigrid Forgehall comes to sit a while; or a coffin, or a name on a slab";
- fifteen dwarves: "The dead lie unburied", with a memorial slab as the cure;
- each day in the log: "1 dead dwarf waits for burial … lies where no one can reach".

I had the slab made. Its form offered "nobody: a blank slab", and the finished slab said "None of the dead waits for one". The name could be cut only when the body was a skeleton, some two months after the death. The daily line stood about 60 times.

## Why

`eligible` in `src/systems/buildings/burial.ts`: a slab takes a name only when the body is gone or at `rotStage` 3. A body out of reach is not asked about.

## How to reproduce

`au25` (the ghost) and `wi15` (the blank slab) in `out/t-playtest-45-saves/`; `sp19` is the first with the name on offer.

## What to do

1. A slab may bear the name of a dead dwarf whose body nobody can reach for `UNBURIED_DAYS`, as well as of one whose body is gone.
2. The burial line for such a body names the slab, and comes once and then weekly.
3. Until the slab may be cut, its panel says when: "Gorm Copperfoot lies where no one can reach: a slab may bear his name from Autumn 20."

## Done when

On `au25` the name can be cut that day, the ghost goes when it stands, and a test holds a reachable body to the coffin as before.

## As built

- "For `UNBURIED_DAYS`" is counted from the death, and out of reach is asked when the name is chosen: no state is kept.
- Once a slab bears the name it gives rest wherever the body lies by then, even should the sea fall and the way open; the coffin that waited for the body is free again.
- The burial line comes weekly, or at once when its words change (another dead dwarf).
