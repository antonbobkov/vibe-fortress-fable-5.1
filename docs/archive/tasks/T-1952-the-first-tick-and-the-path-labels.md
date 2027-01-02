# T-1952 — The first tick and the path labels take longer than they need

**Closed:** 2027-01-01.

**Source:** [the faster checks](../../../reports/audits/2027-01-01-faster-checks.md) · **Kind:** speed · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** done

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

## Done

Seven tenths of a generated map's chunks (1212 to 1227 of 1728) have no tile any class can enter, and 1692 of the flat map's. `rebuildAll` asks that once for all five classes and passes over them; `recomputeChunk` sums the magma along the rows first, and goes tile by tile only where a fire or built ice is near.

| | labels before | after | heat before | after |
|---|---|---|---|---|
| flat map | 77 to 82 ms | 16 ms | 21 to 25 ms | 5 ms |
| two generated maps | 100, 104 ms | 48, 51 ms | 31, 37 ms | 6.5, 7.7 ms |
| three halls of 3 to 6 years | 125 to 131 ms | 59 to 62 ms | 26 to 40 ms | 6 to 8 ms |

Medians of 15 and 9 in a warm process on the owner's computer. The labels, portals, links and overrides have the same checksum before and after on each of them. `test/unit/t1952-labels-and-heat.test.ts` holds both to the plain way.
