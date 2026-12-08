# T-997 — Dwarves in graphics mode all wear the same pale tunic

**Source:** [T-942's work file](../archive/tasks/T-942-iso-creatures.md) · **Size:** S · **Needs:** T-942 · **Status:** open

## Why

A dwarf's picture is its looks (`appearanceOf`: hair, beard, skin and one of six clothing colours, the same as its portrait) with its worn items drawn over them, each in its item's material colour (23 › Creatures). Every dwarf of a played fortress wears a tunic, trousers and boots of cloth, so the clothing layer of its looks is covered by the cloth's colour, and on the map every dwarf wears the same pale tunic and trousers (T-942's screenshots of the played and reference fortresses): only hair, beard and skin tell them apart, and the portrait's clothing colour is not the map's.

## What to do

Decide one, write it into 23 › Creatures and `fun-features.md` if kept:

- keep it (a dwarf wears what it wears; cloth is pale);
- draw a clothing item made of a dyeless material (cloth, leather) in the looks' clothing colour, and a dyed or metal one in its material's;
- or give cloth a lighter tint pass so the looks' colour shows through (a blend of the two).

## Files

Owns: `src/render/iso/layers/creatures.ts` (the gear tint), or `src/render/sprites/art/gear-layers.ts` for the third.

## Gates

lint, typecheck, docs:check; the creatures golden moves as the decision says; every file under `test/golden/render/` byte-identical.
