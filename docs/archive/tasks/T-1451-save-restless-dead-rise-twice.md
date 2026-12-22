# T-1451 — Load an autumn night on an old battlefield and the dead rise a second time

**Closed:** 2026-12-22, in 0b82bc83e.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), finding 4 · **Severity:** major on `old_battlefield` maps (twice the restless dead after a night load; breaks the save round-trip contract) · **Size:** S · **Needs:** — · **Status:** open

## Why

18 § Threat kinds: the restless dead rise at dusk on autumn nights of an `old_battlefield` region and fall to dust at dawn. `ThreatsSystem` finds dusk and dawn by comparing each `HourPassed`'s daylight with the last one's, kept in the private `wasDaylight` (`src/systems/threats/index.ts`, `handleRestlessDeadHour` in `caverns.ts`). The field is not saved and starts `true`, so a game loaded during an autumn night believes the sun has just set: the next `HourPassed` raises a second night's dead beside the first. A game loaded in daylight is unaffected.

## Reproduction

`SAVE_AUDIT_REPRO=1 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_situations.test.ts -t "old battlefield"`: a flat-test fortress on `FLAT_TEST_SPEC` with the trait `old_battlefield`, started on the first day of autumn at 17:00. Stepped until the dead rise (2 of them), one hour more, saved and loaded in memory, and both stepped two hours. The unbroken game has 2 restless dead, the load 4. The test fails on the count and on the hash.

## What to do

Save the flag (an optional `ThreatsState` field, written only when it is `false`, absent meaning `true`, the day it starts with), or derive it from the calendar at load (06's daylight for the hour before the saved tick), so no older save's night load raises them twice either. Deriving covers older saves; a saved field does not.

The `t-threat-numbers` branch (T-1401, the restless dead's count and place) is changing `riseRestlessDead` at the time of this audit; take its version as the base.

## Spec

- `docs/02-systems/18-threats-monsters-and-raids.md` § State: the flag, or the sentence that says it is derived at load.
- `docs/04-implementation/schemas/system-state.md` `ThreatsState` and `save-format.md` § Versions, if a field is added.

## Tests

- The reproduction above as a unit test: the same count of restless dead and the same hash two hours after a night load.
- A dawn after a night load still lays them to rest (the same test, stepped to dawn).

## Decision

Done on `t-threat-numbers` with T-1401, at the orchestrator's request.

- Saved, not derived: `ThreatsState.night?: true`, written while the last `HourPassed` was night, absent meaning day (the day a game starts with). Deriving it from 06 at load would also mend older saves, but it reads another system's state at load (save-format.md § Migration: a load never reads other systems' state); an older save loaded on an autumn night still raises its dead once more, as before.
- Spec: 18 § State names `night`; schemas/system-state.md `ThreatsState` gains the field. save-format.md § Optional fields already covers a new optional state field; no line there names fields one by one.
- Tests: `test/unit/threats/t1401-restless-count-and-band.test.ts` › T-1451: a night load, two hours on, has the unbroken game's restless dead and hash (4 against 2 without the fix), the dawn lays them to rest, one rising in all; an older save with no `night` loads as day. The audit's own repro (`SAVE_AUDIT_REPRO=1 … save_audit_situations.test.ts -t "old battlefield"`) passes.
- The flat-test world hashes at tick 1000 (`deepholm|1000`, `emberhall|1000`, hour 20) moved: the hash covers the saved state, which now carries `night`. The simulation did not change; re-recorded in a `golden:` commit.
