# T-996 — Art: the body plans' shared creature pictures (`body:<plan>`)

**Source:** [T-942's work file](../archive/tasks/T-942-iso-creatures.md) · **Size:** S · **Needs:** T-942 · **Status:** open

## Why

The chain of a creature's key is `creature:<id>` → `body:<body plan>` → its glyph (23 § Graphical mode › The sprite atlas, Fallback). T-942's work file named `render/sprites/art/creatures-base.ts` for the seven `body:` pictures, but every one of the 62 creature rows now has art of its own (T-950, T-951, T-952), so no creature draws by its plan today, and T-942 kept to its layer file. A new creature row would draw as its glyph on a plinth until its art is drawn.

## What to do

- `src/render/sprites/art/creatures-base.ts`: `body:<plan>` for the seven plans of `bodyPlans.json` (amorphous, bird, crawler, fish, humanoid, quadruped, serpent), each one of the creature batches' rigs in a plain build in greys (`tint: 'species'`), with the creatures' animations (idle 2, walk 4, attack 3, hurt 1, lying 1, asleep 1) and two drawn facings: the quadruped rig as a dog, the other batch's models as the cave crawler, the giant lizard, the chicken, the blind fish and the Hollow Maw, and the gloam hexer's robed drawing turned to greys (luminance, brightest pixel white) for the humanoid. A draft that does this was written in T-942 and set aside.
- A unit test: each plan's key resolves to its own art and builds; a creature row with no art of its own (a test registry) resolves through its plan.

## Files

Owns: `src/render/sprites/art/creatures-base.ts` and its test.

## Gates

lint, typecheck, docs:check; the unit test; every file under `test/golden/` byte-identical (no row draws by its plan).
