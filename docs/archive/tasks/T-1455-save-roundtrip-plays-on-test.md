# T-1455 — A test that a loaded game plays on as the unbroken one

**Closed:** 2026-12-22, in 31c362996.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), § Round trip · **Severity:** minor (a test gap; it let the four lost-state findings through) · **Size:** S · **Needs:** the four lost-state work files (fluids touched chunks, combat clocks, cavern monsters rebuilt, restless dead) fixed first, or the test starts red · **Status:** done (branch t-save-fixes)

## Why

`simulation-core.md` § Determinism and `save-format.md` § Load procedure ask that a loaded game continue exactly as the game that was saved. The tests check less: `three_years.scenario`'s reload (T-176) and `test/property/save-roundtrip` compare the world hash right after the load, which shows the save and the load are inverse. Neither runs the loaded game on beside the unbroken one. State kept in a private field that `serialize` does not write passes that check and parts the games one tick to three days later. That is how the four lost-state findings of the audit went unseen.

The audit's tools do it: `test/perf/save-audit/shadow.ts` (`startShadow`) loads a game in memory and steps the load beside it, giving it the script's commands, and compares the hashes every tick and then every 100 ticks. On a mismatch, `stateDiff` names the fields.

## What to do

- Move `shadow.ts` (and `graph-diff.ts`, which `stateDiff` uses) from `test/perf/save-audit/` to `test/scenarios/` or `test/helpers/`.
- Add a scenario to the CI tiers: one three-year seed whose squad drills and whose caverns are open (`three-years-p2-3` or `p0-3`), saved at four or five points across the three years, each load run beside it for one day. Five days of a second game cost a few percent over the seed's run (the probe's 40 saves of two days each, with an object walk at each, about doubled it).
- Add the built situations of `test/perf/save_audit_situations.test.ts` (the charge being packed, packed and lit; the flood) to the unit tier, where they take seconds.
- Write the rule in `docs/process/testing-strategy.md` (or the review checklist in `agent-workflow.md`): state a system keeps between ticks outside its saved state (a buffer for the next tick, a clock, a map rebuilt at load) needs a test that a load continues as the unbroken game.

## Spec

- `docs/process/testing-strategy.md`; no game spec changes.

## Tests

The scenario and the unit tests above; they pass once the four lost-state work files are done.

## Decision

- **A flat fortress, not a three-year seed.** `three_years` is in the performance tier (about 18 minutes); a CI test that plays a three-year seed even to its first drilling day would not fit `ci.yml`'s shards, and the work file's year-3 save points would start red on T-1450 (cavern monsters, another branch's). `core_save_plays_on` (milestone 6, in `m6.test.ts`, about 18 s) is a busy `flat-test` fortress: the default embark unloading its wagon, `core_save_roundtrip`'s haul, walls, workshop and channels, a squad of three at drill (a sparring pair and one alone), a miner digging a tunnel with an unreachable pocket designated beyond it, and water let into a dug room. It saves four times (the water spreading; the water still and a dug tile's chunk waiting for 04's next tick; in the middle of a sparring session; on a `DayPassed` tick) and runs each load beside the unbroken game for a day. Without T-1448 it parts at the first and third save points on the first tick; without T-1449 at the second, where the lost `FluidsChanged` leaves the pocket's job a later retry tick. The restless dead (T-1451) and the cavern monsters (T-1450) need a map trait and caverns a flat map does not have; their own fixes should add save points here or unit tests of their own.
- `shadow.ts` and `graph-diff.ts` moved to `test/scenarios/` (`save-shadow.ts`), with `runBeside` and `describeShadow` added; the perf probes import them from there.
- The built situations (a charge being packed, packed, its fuse lit; a flood saved 3, 40 and 200 ticks in) are `test/unit/t1455-save-situations-play-on.test.ts`, two days beside each (about 24 s). The fixed reproductions of T-1448 and T-1449 are their unit tests; `test/perf/save_audit_situations.test.ts` keeps only the open T-1451 reproduction.
- The rule is in `testing-strategy.md` § A load plays on and the review checklist (`agent-workflow.md` § Review, save/load).

## Progress

Done on `t-save-fixes`; ci.yml run 51140570934 green (`core_save_plays_on` in `m6.test.ts`, the unit tests in their shards; e2e 64 passed).
