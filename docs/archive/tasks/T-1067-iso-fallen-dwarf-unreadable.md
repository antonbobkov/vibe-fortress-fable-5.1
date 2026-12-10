# T-1067 — A fallen dwarf reads as a red smear with a stick

**Closed:** 2026-12-10, in d1d9f11a.

**Source:** the graphics play-test of 2026-12-10 ([report](../../../reports/audits/2026-12-10-graphics-playtest.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

In a fight the moment that matters most is a dwarf going down, and at zoom 2 to 4 the lying dwarf (`lying` of the humanoid art, its gear lying with it and its weapon on the ground beside it, 23 § Creatures) is a jagged patch of its shirt colour on its own blood stain, with the weapon's haft across it. There is no head, beard or face to see, so it reads as a dropped cloak and spear, or as more blood. A red-shirted dwarf on a blood stain disappears entirely. Nothing marks that it is a dwarf of ours and not a raider, or whether it is dead or out cold.

- Clip: `npm run record -- --fixture played-fortress --scene raid --ticks 120 --every 1 --zoom 4 --size 480x320 --follow gloam_warrior --stills 40 --out out/t-gfx-playtest-shots/pf-raid-zoom4.png`
- Stills: `out/t-gfx-playtest-shots/pf-raid-zoom4-frames/080.png` (the fallen dwarf below the raiders), `out/t-gfx-playtest-shots/pf-raid-close-frames/080.png` (zoom 3, two of them).

## What to do

- Redraw `lying` for the humanoid plans: the body laid along the view's diagonal, the head at one end in skin and hair colour with the beard showing, the boots at the other, a dark outline round the whole; the blood stain drawn under it, never over.
- An unconscious creature (alive) keeps 23's blink; a dead one could take a flat grey tone or a small marker so the two are told apart at a glance.

## Tests

Unit: a lying dwarf's frame holds skin-coloured pixels and hair-coloured pixels at opposite ends from its boots; its outline is closed. Graphics goldens with a fallen creature re-recorded and named.

## Decisions (made in the work)

- The play-test's "red smear with a stick" at `pf-raid-zoom4-frames/080.png` and `pf-raid-close-frames/080.png` is not a fallen dwarf: it is spent arrows lying on a blood stain (no creature or corpse on those tiles). Left to a follow-up (T-1073-iso-arrow-on-blood).
- A lying humanoid (fallen or asleep) is drawn face up from the front along the floor's diagonal through its tile, fallen the way it faced: from the front its head toward the lower right, from behind toward the upper right. A fallen one has its arms flung up beside its head; the outline's corners the shear opens are closed again. The gear lies with it, masked by the lying pose before it is laid down (a lying cloak does not flare).
- Dead and out cold are told apart by colour: a dead dwarf (a corpse, drawn with the items) has every colour of its looks and gear drawn `ISO_CORPSE_PALLOR` (0.5) of the way toward grey; one fallen alive keeps its colours and its state ring. The graphical map has no blink.
