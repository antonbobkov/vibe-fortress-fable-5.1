# T-990 — A played fixture with dug halls for the graphical map's goldens

**Closed:** 2026-12-09, in eda000a5.

**Source:** [T-935's work file](T-935-iso-terrain-renderer.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

The `iso-halls` golden draws the played fixture (`test/fixtures/played-fortress.deepholm`) at a hall level, but the fixture digs nothing below its surface: it is the performance reference, its dwarves work on the surface. So the golden digs a hall by direct setup (`test/golden/iso/iso-harness.ts`'s `digHalls`), which covers every terrain picture but not a fortress as players dig it: rooms of several finishes, workshops underground, stockpiles, a stair through several levels, a cave farm. The map content tasks (buildings, items, plants, creatures) and the goldens of T-967 need such a fortress to show their layers in place.

## What to do

- Make a fixture of a fortress played until it has dug and furnished halls on two or three levels (the three-year script's fortress, `three-years-p2-3` at peril 2, by about day 70 has its hall level at the surface less six), saved the way `played-reference.ts` saves the played fixture, with its builder kept beside it so it can be made again when the save format moves.
- Point `iso-halls` at it, drop `digHalls`, and rewrite the golden with `npm run golden:update -- iso-halls`.

## Files

Owns: the new fixture and its builder under `test/`, `test/golden/iso/iso-halls.json`, `test/golden/iso/iso-harness.ts`.

## Gates

lint, typecheck, docs:check; the iso goldens (their PNGs looked at); every file under `test/golden/render/` byte-identical.
