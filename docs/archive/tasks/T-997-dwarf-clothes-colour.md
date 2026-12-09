# T-997 — Dwarves in graphics mode all wear the same pale tunic

**Closed:** 2026-12-08, in a2183beb.

**Source:** [T-942's work file](T-942-iso-creatures.md) · **Size:** S · **Needs:** T-942 · **Status:** open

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

## Decisions

- **The second option, as a dye.** A piece in a dwarf's clothing slots made of a `cloth`-class material is tinted by the cloth's colour times the looks' clothing colour (`DWARF_CLOTHES`, the portrait's); leather, metal and every armour piece keep their material's colour. Linen times the looks' colour is the portrait's colour, a shade darker; a green nettle or violet spore cloth keeps some of its hue. Not a fun feature to keep: the pale uniform was the bug.
- The played fortress's dwarves now wear six colours on the map (`iso/creatures-raid`, `iso/surface`, `iso/effects-volley`, `iso/marks-tools`, `iso/items-stockpile`, `iso/fluids-brook`).
- 23 › Creatures says it.
- Tests: `t980-t997-creature-colour.test.ts` (two dwarves in flax tunics of different looks: different tunic tints, each linen times its looks' colour; leather boots and an iron helm keep theirs).
- Gates: lint, typecheck, content:check, strings:check, interface:check, docs:check; vitest test/unit/render, test/unit/ui/graphical, t936, test/golden/render (byte-identical), world hashes (unchanged), test/golden/iso; CI 48193447396 green (npm test 4 shards, e2e: 51 passed). Presentation only, no sweep.
