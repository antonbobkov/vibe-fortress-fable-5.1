# T-NEW — A rule that depends on which module is loaded first

**Source:** [the faster checks](../../reports/audits/2027-01-01-faster-checks.md) · **Kind:** tidying · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

`src/systems/threats/breakers.ts` and `src/systems/threats/wreck.ts` import each other in a circle with 41 more modules. `wreck.ts` reads `RAM_ROLE` of `breakers.ts` while it loads, for the set of those who go out to wreck things. When `breakers.ts` is the first of the circle to be loaded, the constant is not there yet, and the battering ram is missing from the set.

The game always loads the circle from another end, so the player's game is right, and so are the tests since each of their processes loads the game first. An import moved in some other file could change that without a word.

## What to do

1. Move `RAM_ROLE` to a module that imports nothing of the circle (the constants of `src/systems/threats/`).
2. Look at the other names read while a module of a circle loads. The report's method: load the modules of each circle one by one first, and compare what all of them export.

## Done when

- A test loads `breakers.ts` first and finds the ram among the wreckers; it fails without the change.
