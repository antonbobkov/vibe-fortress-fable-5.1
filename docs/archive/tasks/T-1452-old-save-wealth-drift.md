# T-1452 — A save from before a value change keeps its old wealth for good

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), finding 5 · **Severity:** minor (a few dozen marks off in a fortress of thousands; it reaches the wealth bar of immigration, renown's goods and the legend) · **Size:** S · **Needs:** — · **Status:** open

## Why

13 saves the fortress's item wealth as a running sum (`ItemsState.wealthCached`) and its load takes the sum as saved (`ItemsSystem.deserialize`: `core.wealth = state.wealthCached`). Items are then added and taken away at the values of the content now loaded. When a row's value changed between the build that wrote the save and this one, the sum carries the old values of the items that were in the fortress at the save, and never meets the recount again. T-1310..T-1318 (2026-12-17) doubled the `mult` of `amulet`, `figurine` and `ring`; every save made before that with crafts in stock now loads with its wealth short by the difference.

`save-format.md` § Load procedure already says 13 recounts its stock counts from the restored items at a load, so stale counts in older saves are repaired. The wealth is not.

## Reproduction

- The repository's own fixture, made on 2026-12-09: load `test/fixtures/played-halls.deepholm` and compare `ItemsSystem.core.wealth` (10473) with `core.recount().wealth` (10509) right after the load; 1200 ticks later they are still 36 apart (10401 and 10437). `siege-late-p4` (made after 2026-12-17) and `reference-fortress` agree to the mark.
- `SAVE_AUDIT_OLD_DIR=<dir> npx vitest run -c vitest.perf.config.ts test/perf/save_audit_old_saves.test.ts` over saves of the three-year fortress made at day 75 by the builds of 2026-11-24, 12-08 and 12-15 (`save_audit_save_gen.test.ts`): each shows the invariant `wealth.drift` from the load on, and 12000 ticks later still: cached 15259 against a recount of 15292 (11-24, `f8c10b0e5`), 17093 against 17117 (12-08, `1d867eadb`), 20896 against 20921 (12-15, `23ddf268d`). The day-30 saves (no crafts yet) and the same day-75 save made by master have none.

## What to do

- At load, recount the item wealth from the restored items with this build's values, as the stock counts are recounted. Keep `wealthLastEmitted` as saved, so the next `WealthChanged` reports the step. A same-build save gives the same number, so the round-trip contract still holds; the recount may be done always or only when the content hash differs (`content.match === 'soft'`).
- Do the same for `ItemsState.buildingWealth`, the furniture's wealth, saved and restored the same way.

## Spec

- `docs/04-implementation/save-format.md` § Load procedure, the 13 recount line: the wealth too.

## Tests

- Load `played-halls.deepholm`: the cached wealth equals the recount at once.
- A same-build round trip still gives the same world hash.

## Decision

Recount always, not only on a soft content match: every item and building value is an integer (`itemValue` floors; 14's `valueOf` sums integers), so a same-build save's recount equals its running sums to the mark (checked on all five fixtures: played-fortress, reference-fortress, reference-fortress-furniture and siege-late-p4 give the saved sums; played-halls 10473 → 10509). The item wealth is summed in `rebuildStockCounts`' walk; the furniture's from 14's `value(id)` over every `Building` entity (0 unless built), which is what `BuildingCompleted`/`BuildingRemoved` add and take. `wealthLastEmitted` and the fortress's `wealthCached` stay as saved; the next tick of 13 writes the latter.

## Progress

Done on t-save-1222: src/systems/items/api.ts (`rebuildStockCounts`), src/systems/items/index.ts (`deserialize`, `recountBuildingWealth`); test/unit/items/t1452-old-save-wealth.test.ts. Spec: save-format.md § Load procedure.
