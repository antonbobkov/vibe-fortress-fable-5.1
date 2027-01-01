# T-1952 — The first tick and the path labels take longer than they need

**Source:** [the faster checks](../../reports/audits/2027-01-01-faster-checks.md) · **Kind:** speed · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Two pieces of work are done once for every new hall, and the second for every save that is opened:

- **The heat of the Sea of Fire**, on the hall's first tick: 75 to 80 ms (`MaterialsSystem.start`, `src/systems/materials/index.ts`). `recomputeChunk` (`src/systems/materials/temperature.ts`) asks every tile of every chunk near magma for its 50 neighbours.
- **The path labels of the whole map**: about 70 ms (`Connectivity.rebuildAll`, `src/core/connectivity.ts`).

A player waits for each once, so it is hardly felt. In the tests most halls on the flat map now get a copy of both (`test/scenarios/flat-world.ts`); generated halls and opened saves still pay in full.

## What to do

1. `recomputeChunk`: when a chunk and its surroundings hold no source but magma, sum the magma per row first and read the sums, instead of 50 tiles a tile. Solid magma all round is the common case and has one answer.
2. `rebuildAll`: chunks of one kind of tile (all rock, all air) are most of a map and need no flood fill. Measure first how many there are.

## Done when

- The overrides and the labels are the same to the byte on the flat map, on generated maps and on the old saves; no golden hash changes.
- Each of the two takes half the time or less, by a measurement before and after.
