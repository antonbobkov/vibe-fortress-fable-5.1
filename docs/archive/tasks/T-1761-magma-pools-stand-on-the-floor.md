# T-1761 — A mark on a mushroom lets the magma out

**Closed:** 2026-12-26.

**Source:** [play-test 53](../../../reports/audits/2026-12-26-playtest-53.md), finding 1 · **Kind:** fault · **Severity:** high: it killed a dwarf, and later cut the hall's main stair, each time for an order that was no mistake · **Size:** M · **Needs:** nothing · **Status:** open

## What was seen

- **Winter 6, Year 2, cavern three.** I marked trees and shrubs near two magma pools for chopping. Before anybody had touched one, both pools ran out over the floor: 114 tiles became 384 in about 250 ticks. Ragna Bronzestone, Broker, who stood guard there, died in it.
- **The proof.** The same save without the marks: nothing moves in 300 ticks. With them: it moves by tick 5.
- **Summer 25, Year 3, cavern two.** I laid nine iron floors over a pool, for a magma smelter. Within a day the pool had run over about 130 tiles, over the shore of the grove, up my corridor and onto the stair that the whole hall uses, (24,48,z10).
- **Nobody said so.** The only lines were "Obsidian has formed: 19 tiles near (14,58,z10)". The iron cut below was out of reach from then on, and Jobs said "no dwarf can reach it yet: open a side or a stair above".

## Cause

1. **A pool has no sides.** `magmaPool()` (`src/systems/terrain/generate/caverns.ts:76`) writes level-7 magma into the floor's own tiles, so it stands on the cavern floor like a slab. It lies still only because nothing has woken it. T-1456 sank the water lakes one level for this very reason, and left the magma.
2. **A mark wakes it.** `setDesignation()` and `clearDesignation()` (`src/systems/terrain/api.ts:284–304`) push the tile to `changed`. That becomes `TilesChanged`, and the fluids answer every changed tile with `opened()` and `touch()` (`src/systems/fluids/step.ts:347`), which wake what lies beside it. `setFlag()` does the same.
3. Any real change does it too: a tree felled, a floor laid, a dwarf's digging.

## What to do (own pick)

- **Sink the pools one level**, by the rule of `sinkLakes()`: rock under and round the bed, or no pool there. This is the cure. It changes the maps of new games and their golden hashes; 03 stage 6 and `local-map-generation.md` say the new rule.
- **For the saves there are**: a mark is no change for the fluids. Wake them only when a tile's kind, material or fluid has changed.
- **Say it when magma comes where dwarves walk**: an alert, once for each outbreak, with a place: "Magma is running out over the second cavern, by (14,58,z10)." When it lies on a stair or a corridor: "Magma lies on the stair at (24,48,z10): nobody can pass."
- Keep the obsidian. Fourteen tiles of it for nothing was the good side of the thing.

## How to reproduce

`A10-c3-in-wi` in `out/t-playtest-53-saves/`: [d], chop, drag over the trees by the pools at z4, and let a few ticks go by. `A10b-marked` has the marks already. `A18-before-magma-smelter` and `A19-obsidian` are before and after the floors.

## Done when

On a new map no order beside a pool moves it, unless the dig opens its side. On `A10-c3-in-wi` the marks alone move nothing. A test marks a tree beside a resting pool. A flood of magma in a corridor is told.

## Decision

- **New maps.** Pools are sunk as the lakes are: a walled bed one level under the cavern's floor. A floor whose bed is not walled stays floor, so a pool loses a tile here and there at its rim. The third cavern's floor is mostly the roof of the Sea of Fire, where there is no rock for a bed: there the pool is a hole on the Sea itself. Beside a volcano it is not, since the pipe stands higher and would well up; that cavern has only the pools of its ledges. The two pools of the Glasslands are laid where a whole one fits.
- **What wakes a fluid.** Only a tile that lets it move: one it can enter now, one whose bottom is gone, one that closed on it, a floodgate, bridge or hatch that changes state or is taken down. Not a mark, moss, mud, a smoothed wall or a floor laid. The mark woke water too, but lakes and rivers lie level, so nothing was seen of it. One flood hung on the old way: a shut floodgate taken down woke its water only by the mark for the work. It now does so itself.
- **Old saves.** A pool on the floor rests until its own neighbour is opened. Felling the tree beside it lets it out, and the status row says so before: "Chop: 10 designated · 2 beside magma: it will run out."
- **The alert.** At most three lines for an outbreak: that it runs out, its first corridor, its first stair.
- **On the saves:** on `A10-c3-in-wi` 131 trees beside the pools marked, 800 ticks: no magma moved. `A10b-marked` loaded: no magma moves.
