# T-1129 — Dwarves stand idle while they craft, build, chop, farm, eat and wade

**Source:** [graphics play-test 6](../../reports/audits/2026-12-12-graphics-playtest-6.md) § 1 · **Size:** L · **Needs:** the digging animation (the owner's play-test of 12-12, being added on `t-dig-anim-sleep-slide`) · **Status:** open

## Why

A creature on the graphical map has six animations: idle, walk, attack, hurt, asleep and lying (`animationOf` in `src/render/iso/layers/creatures.ts`; 23 § Graphical mode › Creatures). Digging is getting its own. Everything else a dwarf does at a spot shows the idle stand:

- Crafting at a workshop (carpenter, mason, still, forge, kitchen, loom...): the dwarf stands on the workshop's tile, upright, still.
- Building a construction or a building, chopping a tree, planting and harvesting, fishing, butchering, smoothing and engraving: idle.
- Eating and drinking: idle, standing, even at a table with a chair. `u01-eating.png`: a hungry dwarf eating at the still, upright and still, at zoom 4.
- Hauling: the goods show in the dwarf's hands, but picking up and putting down is a jump.
- Water: a dwarf crossing shallow water walks as on dry ground; nothing shows a swim or a wade.
- Stairs and ramps: the walk is a slide between levels; a fall is a jump.

A fortress is mostly dwarves at work, so most of the map is upright statues standing on their jobs. The player has to open Look to tell a worker from an idler. Graphics mode is meant to show this from a glance.

## What to do

- Add a `work` animation with a few verbs, chosen by the job's kind: **strike** (chop, mine and build: a tool raised and dropped, two to four frames, sharing the dig frames' raster), **craft** (bent over the bench: hands moving), **tend** (stooped: farm, fish, butcher, plant) and **sit** (at a chair or a table: eating, drinking, a meeting in the hall).
- Pick the verb from the creature's current job and need, as the renderer already reads `asleep`. A creature on its way to a job walks; one standing at its job plays the verb.
- **Wade:** in water of depth 1 to 3, cut the sprite's lower half at the waterline and add a ripple. Deeper is swimming: show the head and shoulders.
- Keep Reduced motion still: show the verb's first frame.
- Decide in 23 § Creatures: the verb list, which job maps to which verb, and what a creature that is carrying goods shows while it works.

## Tests

Unit: `animationOf` picks strike for a dwarf chopping, craft for one at a workshop job, sit for one eating at a table, and walk for one on its way; a wading dwarf's sprite is cut at the waterline. A golden-iso scene with one dwarf in each verb.

Overlap: [T-1141](T-1141-work-poses-other-jobs.md) lists the same jobs from the dig-swing work; do the two together, on top of the dig swing (T-1138).
