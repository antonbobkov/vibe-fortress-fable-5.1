# T-1103 — The spatial index's box and radius queries allocate less

**Source:** [the graphical frame's allocations](../../reports/audits/2026-12-10-graphics-frame-allocations.md) (V8's heap samples of the frame measurement) · **Size:** S · **Needs:** — · **Status:** open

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
