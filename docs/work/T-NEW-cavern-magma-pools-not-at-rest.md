# T-NEW — Cavern magma pools are not at rest: woken, they spread a film of magma over the cavern floor

**Source:** T-1456 (`docs/work/T-1456-cavern-lakes-flood-the-whole-cavern-floor.md`, found while making cavern lakes at rest) · **Severity:** minor (caverns two and three, and glasslands' cavern one) · **Size:** S · **Needs:** — · **Status:** open

## Why

03 § Local map generation, stage 6 lays a cavern magma pool as a disc of level-7 magma on the floor's own level: each dry `floor` in the disc becomes `open` over the rock, with magma in it. The dry floor around the disc is on the same level, so a woken pool spreads (04 rule 2, a unit to each neighbour more than one below it) until the magma lies as a film over the floor around it. Nothing wakes a pool at generation (a new game has no active tiles), so it stands until a dig, a fall or a fluid beside it touches it, exactly as the cavern lakes did before T-1456. The glasslands' two extra pools in cavern one are laid the same way. Measured on the T-1456 branch (seed `mag-1`, no traits, deepness 250, the bare fluid simulation of T-1456's generation test): cavern two's 185 magma tiles, all woken, changed 996 tiles in 300 magma steps.

T-1456 made the lakes at rest by sinking each lake tile one level below the floor around it, walled on its level; it did not change the pools beyond keeping them off lake beds.

## What to do

Lay a pool as a lake is laid: the magma one level below the floor around it (the disc's floors become `open` and the rock under them a `floor` holding level-7 magma, where that rock and its neighbours on its level are wall), so a woken pool keeps its shape. Add a generation test like T-1456's: wake every magma tile of the caverns and run the magma steps; no tile changes.

## Spec

- `docs/02-systems/03-terrain-and-mining.md` (§ Local map generation, stage 6: magma pools).
- `docs/04-implementation/algorithms/local-map-generation.md` (step 4: magma pools).
