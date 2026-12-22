# T-1455 — A test that a loaded game plays on as the unbroken one

**Source:** [Save and load audit](../../reports/audits/2026-12-22-save-load.md), § Round trip · **Severity:** minor (a test gap; it let the four lost-state findings through) · **Size:** S · **Needs:** the four lost-state work files (fluids touched chunks, combat clocks, cavern monsters rebuilt, restless dead) fixed first, or the test starts red · **Status:** open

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
