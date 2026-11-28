# T-829 — Deep powder P1: the blast core and the powder chain

**Source:** [Deep Powder and Sealed Vaults design](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), signed off by the owner on 2026-11-28 · **Size:** L · **Needs:** — · **Status:** open

## Why

The owner asked for a way for dwarves to make powder and explosives, with the same drawbacks as the Gloam's charges (design § 1–4). This phase is also the blast that Siege Breakers' powder crew (T-826) is built on.

## What to do

- Nitre bed (building), `nitre`, `brimstone` (mineral placed beside magma, on its own stream so other minerals stay put), the alchemist's two recipes, `powder` and `powder_keg`.
- The `blast` designation and its preview, the miner's packing, the fuse and its closed zone, the blast itself (cube sizes by keg count, the cap), the yields table, noise, thoughts and woken cavern creatures, and the misfire by mining skill.
- Arenas: misfire rates at skill 0, 5 and 10; blast sizes; yields. A no-change sweep and instrument.

## How to work it

- The design is [Deep Powder and Sealed Vaults](../../reports/designs/2026-11-28-deep-powder-and-vaults.html), revision 4, signed off by the owner on 2026-11-28: "Start implementing the design (it looks good). As before, don't treat it as a strict spec." Change numbers, names and rules where the code or the measurements argue for it, and record each change under "Decisions made in the work" with the reason. Fold what lands into the spec (03 terrain, 05 materials and fire, 07 farming, 12 workshops, 13 items, 17 health, 18 threats, 25 runecraft, and the content files and strings) as usual.
- The blast is shared with Siege Breakers' Gloam powder crew (T-826): build it once, in one place, with its rules read from one set of constants.
- The three-year script makes no powder in v1, so the balance sweep should not move. Prove it with a sweep paired with a base sweep at the same commit (`npm run sweep:compare`, T-819's rule), plus the instrument. Anything that does move needs its largest movers traced before it is adopted.
- Prove the mechanics in arenas (the combat-pace style, 24 trials per variant) and unit tests.
- Log funny outcomes in `docs/fun-features.md` (keep goofy mechanics; trade-offs are fine).
