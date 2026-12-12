# T-1129 — Dwarves stand idle while they craft, build, chop, farm, eat and wade

**Closed:** 2026-12-12, in caeffeb4.

**Source:** [graphics play-test 6](../../../reports/audits/2026-12-12-graphics-playtest-6.md) § 1 · **Size:** L · **Needs:** the digging animation (the owner's play-test of 12-12, being added on `t-dig-anim-sleep-slide`) · **Status:** open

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

## Decisions

Done together with [T-1141](T-1141-work-poses-other-jobs.md), on top of the dig swing (T-1138); the rules are in 23 § Graphical mode › Creatures.

- **The poses.** Four work poses beside the swing (`work`, 3 frames, kept for the pick and the axe): `tap` (2: raised, struck; with a hammer, or a mallet on a chisel), `craft` (2: bent over, the hands working in turn), `tend` (2: stooped low, the hands down in turn; with a rod for fishing) and `sit` (2: seated; the hand to the mouth when eating). Adult dwarves only (`DWARF_FRAMES`); a child and other humanoids fall back to idle. The work file's "strike" is the swing for chopping and mining; building taps instead, a smaller motion that reads as a hammer, not a pick.
- **Which job, which pose.** From the job type's row, not its id: its `tool` (pick or axe: swing), then its `workTile` (`workshop`: craft), then its `skill` (building, mechanics: tap with a hammer; masonry, engraving: tap with a chisel; farming, herbalism, animal care, medicine: tend; fishing: tend with a rod). A job with none of these stands idle.
- **The tools.** `tool:hammer`, `tool:chisel` (with its mallet) and `tool:rod` are their own sprites, drawn only in their pose, not gear: nothing in the dwarf's equipment changes. While a dwarf works or sits, its weapon or held tool is not drawn, a shield is slung and a cloak hangs close (`HANDS_BUSY`). Dust (`fx:chips`) flies from the chisel's edge on its strike, as from the swing; the hammer raises none.
- **Facing.** The worked tile, at every turn; a fisher the water beside its bank (on its level or up to two below, the channel 21 fishes from); a craftsdwarf the workshop's middle; one standing on its worked tile (a farmer on its plot, a craftsdwarf on a middle work tile) keeps the way it came.
- **Carrying.** No new carry pose: the carried picture (T-1106) is already held in the hands while walking. A worker or a seated dwarf has its carried thing put away (not drawn) until it walks again, so the hands show the work.
- **Sitting.** On any building tagged `sit` (the chair) that the dwarf is not walking through. Eating or drinking there (10's `hunger`/`thirst` errand with the chair as its tile): it faces the first `eat_at` building beside it (the table) and lifts its hand to its mouth, four steps a frame. Otherwise frame 0 held.
- **Wading.** Any walker (`walker`, `small`, `large`) on an unfrozen liquid: every picture drawn for it is clipped at the surface (`fluidHeightPx(level)` over the floor), its state ring drawn on the surface, a ripple ring (`water_1`, `magma_1` on magma, `ISO_RIPPLE_ALPHA` 0.7) round it. The work file's "depth 1 to 3" became the 04 rule: below `FLUID_DEEP_LEVEL` it wades, from it it swims, drawn so `ISO_SWIM_SHOWN_PX` (8) of it from the top of its head is over the surface. Lying and asleep are not cut.
- **Beats.** Each on the worker's own beat by its id: tap and craft two steps a frame, tend three, sit (eating) four. Reduced motion holds frame 0 and no dust flies.
- **Not done here.** Picking up and putting down, and steps on stairs, ramps and falls (in *Why*, not in *What to do*): a follow-up, `T-1150-gfx-pickup-and-stairs.md`.

## Tests

`test/unit/render/iso/t1129-work-poses.test.ts` and the golden `iso/creatures-work` (the world in `test/golden/iso/work-poses-world.ts`). Asked for:

Unit: `animationOf` picks strike for a dwarf chopping, craft for one at a workshop job, sit for one eating at a table, and walk for one on its way; a wading dwarf's sprite is cut at the waterline. A golden-iso scene with one dwarf in each verb.

Overlap: [T-1141](T-1141-work-poses-other-jobs.md) lists the same jobs from the dig-swing work; do the two together, on top of the dig swing (T-1138).
