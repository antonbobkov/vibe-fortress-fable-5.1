# T-1282 — Clothes lying on the ground stand up at a dwarf's size and read as ghosts

**Source:** play-test 21 (`reports/audits/2026-12-16-playtest-21.md`, finding 4) · **Size:** S · **Needs:** mock-ups, then a look decision (owner or orchestrator) · **Status:** open

## Why

A shirt, tunic or pair of trousers on the floor is drawn upright and as big as a dwarf: pale, with arms or legs, standing on its tile. On Silverstair the clothes of the dead and the dropped clothes of the living lie by the surface wall and in the hearth hall, and each reads as a pale figure or a ghost standing among the dwarves (`reports/audits/2026-12-16-playtest-21/clothes-read-as-ghosts.webp`: two of them beside the wall at the surface; the shirt at the left of `hearth-light-diamonds.webp`, in the hearth hall).

Next to the skeletons of the unburied dead this is a little spooky and a little funny, but it is the wrong signal: a player scanning for creatures sees extra people, and the clothes look far more important than the barrels and bars around them.

## What to do

Mock-ups at zoom 2 and 3 in the hall and on the surface, then a pick:

- **A.** Clothes on the ground lie flat: the garment folded or crumpled on the floor, about half a dwarf's height, in its cloth colour, with a dark shadow under it.
- **B.** A, and a stack of clothes (a stockpile or a pile of several) shows as a folded pile.
- **C.** Keep it (log the ghosts in `docs/fun-features.md`).

## Spec

23 § Items (how worn goods are drawn on the ground), if the picture's description changes.

## Tests

Goldens with clothes on the ground, if a change is picked.
