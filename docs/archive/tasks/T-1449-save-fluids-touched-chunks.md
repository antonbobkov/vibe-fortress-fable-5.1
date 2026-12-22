# T-1449 — A load loses the FluidsChanged that 04 owed the next tick

**Closed:** 2026-12-22, in 31c362996.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), finding 1 · **Severity:** major (breaks the save round-trip contract; a loaded game can take another course) · **Size:** S · **Needs:** — · **Status:** done (branch t-save-fixes)

## Why

04 keeps the chunks it touched since its last `FluidsChanged` in `FluidSim.touchedChunks` (`src/systems/fluids/step.ts`) and reports them from its next tick (`FluidsSystem.tick`, `takeTouchedChunks`). A `TilesChanged` or `BuildingStateChanged` that reaches 04 after its own tick has run (a dig finished by a later system, a door built) touches tiles then, so the chunks wait in the set until the next tick. The set is not saved. A game saved between those two ticks loads with it empty, and the next tick sends no `FluidsChanged`. Its listeners miss it: 11 does not trigger its `unreachable` and `no_magma` blocked jobs (`JobsSystem.handle`), so they wait out their retry timers and the loaded game's job board drifts from the unbroken one.

Seen in the three-year fortress `three-years-p0-3`, saved at tick 3168 (the probe's `wagon` save): the unbroken game emits `FluidsChanged [235]` at tick 3168, the load does not, and three blocked jobs (86, 87, 88) keep `retryTick` 3267 where the unbroken game set them to 3168. The world hashes differ from the first tick. The same seed's raid save at tick 139220 lost `FluidsChanged [226]` the same way. These are 2 of the 161 saves of the three-year probe.

## Reproduction

`SAVE_AUDIT_REPRO=1 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_situations.test.ts -t "fluids"`: a flat-test fortress, a miner digging two tiles; stepped until `touchedChunks` is not empty (tick 4608), saved and loaded in memory (`roundTrip`), both stepped 20 ticks. The unbroken game's tick 4609 has `FluidsChanged`; the load's has none. The test asserts the two event lists are equal and fails.

In the long game: `SAVE_AUDIT_TRACE_SEED=p0-3 SAVE_AUDIT_TRACE_AT=3168,139220 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_trace.test.ts` prints, for each save, `diverged at` the next tick and the first event that differs: the unbroken game's `FluidsChanged{"chunks":[235]}` (and `[226]`), which the load does not have.

## What to do

- Save the set as an optional `FluidsState` field (`touched?: ChunkIndex[]`, ascending, omitted when empty; absent in an older save means none) and restore it in `deserialize`. A flush at save time would change the unbroken game, which the round-trip contract forbids.
- Look at 04's other between-tick buffers while there: `stepTouched` is reset at each step's start, so a leftover is dropped either way; `budget` is refilled before each step. Neither needs saving.

## Spec

- `docs/04-implementation/schemas/system-state.md` `FluidsState`: the new field.
- `docs/04-implementation/save-format.md` § Versions: the field in the list of optional fields, absent meaning none.
- `docs/02-systems/04-fluids.md` § State, if it lists the saved fields.

## Tests

- The reproduction above as a unit test (`describe('T-… …')`): event lists equal for 20 ticks after a load taken with chunks pending, and equal world hashes.
- An old-save case: a save without the field loads with no chunks pending.

## Decision

- Saved as `FluidsState.touched?: ChunkIndex[]` (ascending, omitted when empty; absent means none), restored in `deserialize` through `FluidSim.restoreTouchedChunks`; `pendingTouchedChunks` reads the set without clearing it. No flush at save time, which would change the unbroken game.
- `stepTouched` and `budget` need no saving, as the work file found (reset or refilled at each step's start).
- World hashes: the set is non-empty between ticks only after a dig or a building change that came after 04's tick, so a game hashes differently only at such a moment, and only because the hash now covers it. No golden moved (`world-hashes`, render and iso goldens byte-identical).

## Progress

Done on `t-save-fixes`: `src/systems/fluids/index.ts`, `step.ts`, `state.ts`; test `test/unit/fluids/t1449-save-touched-chunks.test.ts` (the event lists and hashes of 20 ticks after a load taken with chunks waiting, the saved set, an older save), and the CI scenario `core_save_plays_on`'s second save point (a lost `FluidsChanged` parts 11's retry ticks there). Spec: 04 § State, `save-format.md` § Optional fields, `schemas/system-state.md` `FluidsState`.
