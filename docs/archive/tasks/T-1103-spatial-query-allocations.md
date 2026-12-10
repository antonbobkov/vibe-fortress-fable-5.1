# T-1103 — The spatial index's box and radius queries allocate less

**Closed:** 2026-12-10, in c7ece9ac.

**Source:** [the graphical frame's allocations](../../../reports/audits/2026-12-10-graphics-frame-allocations.md) (V8's heap samples of the frame measurement) · **Size:** S · **Needs:** — · **Status:** open

## Why

With the game at 4× on the reference fortress, the simulation allocates more between frames than the graphical map does in them. V8's sampling heap profiler, over the measurement's "at 4×" case (480 MB sampled), puts about 190 MB in `SpatialIndex.collect` (`src/core/spatial.ts`): its result array, a `Set` of the ids seen, and the iterators of `for … of` over each chunk's bucket. The item search calls it ring by ring (`radiusItems` in `src/systems/items/api.ts`, from `search.ts`), many times a tick. Every allocation brings the next major collection nearer, and a major collection that lands in a frame is the longest pause the graphical map has (tens of ms).

## What to do

- Make `collect` allocate only its result: an index loop over each bucket, and no `Set` where no entity can be listed twice (each entity is in one chunk's bucket; check `kinds` too).
- Consider a variant that writes into a caller's array for the item search's rings.
- Keep every result as it is (ascending by id, the same ids): world hashes unchanged.
- Measure with `measure.yml -f suite=graphics -f perf_env=GRAPHICS_ALLOC=1`, the "at 4×" case's MB before and after, and the sim's tick benchmark.

## Files

`src/core/spatial.ts`, `src/systems/items/api.ts`, `src/systems/items/search.ts`.

## Gates

lint, typecheck, docs:check; the unit tests; world hashes and every golden unchanged.

## Done

`collect` walks the chunks the box touches in place (no list of chunk indices), reads each list by index, keeps no `Set` (the result is sorted, and an entity listed in two chunks is dropped there as a neighbour of itself), and sorts with one comparator made once. A chunk's lists by kind are ascending arrays (they were `Set`s, which only a `for … of` could read), kept without `splice`. The reader's kind queries pass the kind to `collect` instead of a closure made per call. A move within one chunk touches its kind list once instead of removing and adding. `at` fills its result directly instead of copying the tile's set first. The results and their order are unchanged; the item search (`radiusItems`) was not a caller of `collect` (it reads its own type index), so no variant into a caller's array was needed. Tested: `test/unit/spatial.test.ts` (T-1103: the queries make no iterator and fill no set; an entity left in two chunks is answered once; kind queries against a scan through moves within and across chunks, destruction and reuse).

## Measured

Base `3a226b3a` (master), change `6588ae37`. Heap samples: `measure.yml -f suite=graphics -f perf_env=GRAPHICS_ALLOC=1`, base 48642917030, change 48643857152 and 48643866435. MB sampled over each case's frames.

| Case | Base | Change | Change (2nd) |
|---|---|---|---|
| reference fortress at 4× | 473.3 | 295.9 | 303.0 |
| … `collect` (with its `values`, `next`, `add`, `sort`) | 188.1 + sort | 27.0 | 28.1 |
| … `at` | 16.8 | 19.0 | 19.0 |
| reference fortress at 4× in a snowfall | 439.1 | 285.4 | 289.4 |
| played fixture at 4× | 64.2 | 60.7 | 61.3 |
| reference fortress session | 228.7 | 239.6 | 234.8 |
| reference fortress still | 93.4 | 92.9 | 92.1 |

Over every case, `collect` and its parts fell from 357 MB (157.7 + 96.5 values + 95.2 next + 9.9 add, plus sort 7.2) to 53.5 / 55.3 MB (its result arrays and their sort). What is left of the spatial index at 4× is its results and `at` (about 19 MB, its callers' lists).

Tick time: `measure.yml -f suite=timing`, base 48642923541 and 48643917385, change 48643880717 and 48643924467. The runners differ by up to 1.8× (the compositor's median took 1.66–4.04 ms), so each run is read against its own fluids system (04), which this change does not touch.

| Run | 80 dwarves, mean tick (ms) | ÷ fluids (04) | animals (08) ÷ fluids | combat (16) ms | 20 dwarves, mean tick |
|---|---|---|---|---|---|
| base 48642923541 | 4.58 / 4.41 | 3.56 / 3.89 | 0.63 / 0.70 | 0.105 | 1.005 |
| base 48643917385 | 3.52 / 3.47 | 3.63 / 3.88 | 0.64 / 0.70 | 0.081 | 0.761 |
| change 48643880717 | 3.31 / 3.19 | 3.38 / 3.61 | 0.44 / 0.47 | 0.062 | 0.737 |
| change 48643924467 | 2.51 / 2.32 | 3.45 / 3.64 | 0.44 / 0.48 | 0.047 | 0.581 |

(The two figures of a cell are `perf_reference` and `per-system`.) The animals' tick, which asks for nearby creatures most, is about 30% shorter against the same runner's fluids, and the whole tick about 6%. The graphical frames' medians moved within the runners' spread (reference fortress at 4×: base 8.33 ms on a 4.48 ms still frame; change 7.47 on 3.78 and 7.96 on 4.18).
