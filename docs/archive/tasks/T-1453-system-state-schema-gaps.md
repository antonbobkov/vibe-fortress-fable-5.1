# T-1453 — `schemas/system-state.md` is behind the saved state

**Closed:** 2026-12-22, in 31c362996.

**Source:** [Save and load audit](../../../reports/audits/2026-12-22-save-load.md), finding 6 · **Severity:** minor (documentation; every field below is saved, loaded and given a default, the schema just does not say so) · **Size:** S · **Needs:** — · **Status:** done (branch t-save-fixes)

## Why

`schemas/system-state.md` says what each system's `serialize()` returns, and the review checklist (`process/agent-workflow.md` § Review) asks that new state be saved, loaded and given a default. The fields below are all three, but the schema lacks them. Found by comparing each `<System>StateV1` interface's top-level fields with the schema's interface (the audit's script is quoted in the report) and the fields added since 2026-10-15 one by one.

Added in the last two months and missing:

- `LegendState` (system 24) has no interface at all: `stateVersion, peakPopulation, seeded, deepestZ, kills` (each `{ name, count, species?, child? }`) and `lost?, deathDay?, blackDay?`. `save-format.md` § Versions describes the optional ones; the schema should hold the interface.
- `AnimalsState.grazeSkips?`
- `DefenseState.fireLine?`, `heavyFire?`
- `TradeState`: the caravan's `tradeAsked?` and `leavingWarned?`, and `recentTrades?`
- `TerrainState.blastCharges?` (03 § State names it), and a vault's `guardian?`
- `ActivityPlan.plant?` (10)
- `UiState`: `hintsShown`, `hintPending` and `hintBareSince` are saved (`src/ui/ui-state.ts` `toSaved`) but not in the schema's line.

Older and still missing (the same comparison): `TerrainState.pendingMoves, producerCurrent, spec`; `PlantsState.dailyDue, pendingBare, pendingGrazed, pendingPlotTiles, producerDue, wired`; `AnimalsState.announcedProducts, dailyDue, eggs, grazeEmitted, grazedPending, hourlyDue, lastTameThink, pendingTame, pendingTrain, provoked, ready, seasonDue, starvingAnnounced, starvingSince`; `BuildingsState.brokenFurniture, burialAssignments, deadDwarves, doorBreakProgress`; `ThreatsState.hollowWaveIndex, nextHollowWaveTick, pendingArrivals, pendingSpawns`; `WorkshopsState.ticked`, `JobsState.ticked`; `MoraleState.dailyStandingDue, dayOffUntil, floorSleepers, lastHearthTier, statueSeen, sunlightSeen`; `ImmigrationState.deferredSeason, deferredYear, pending, raidOngoing`; `ItemsState.incomingContainers, rotRecords`; `CombatState.cooldownUntil` (and the code names its version `version`, not `stateVersion`). The schema's `TradeState.depotItems` and `merchantItems`, and `CombatState.nextSquadName` and `rng`, are not in the saved state.

In `schemas/components.md`: `Party.captainLost`, `loiterHold` and `lineLoiter` (18 § State names them).

## What to do

Bring `schemas/system-state.md` (and the three `Party` fields of `components.md`) up to the code: each field with its type, what absent means, and the section that owns it, in the file's style. No code changes.

## Spec

- `docs/04-implementation/schemas/system-state.md`, `docs/04-implementation/schemas/components.md`.

## Tests

None (documentation). The six static checks pass.

## Decision

- Every field the comparison found is now in `schemas/system-state.md` with its type, what absent means and its section: `LegendState` (new), the nine new fields, `UiState`'s `hintsShown`, `hintPending`, `hintBareSince`, and the older ones of 03, 07, 08, 11, 12, 13, 14, 15, 16, 18, 19, 20 and 21. The same script (each `<System>StateV1`'s top-level fields against the schema's interface) now finds no difference; `StudiesStateV1` is the schema's inline `WorkshopsState.studies`.
- Nested fields found on the way: 03's `charges` (`item`, `count`, `rune`) and a vault's `guardian`; 20's `activeCaravan` (an object in the code, an id in the schema), `requests` (item ids as strings) and `session.give`/`take` (`{ itemId, count }`) now read as the code saves them.
- Removed: `TradeState.depotItems` and `merchantItems` (the depot's and merchants' goods are the items flagged in 13, not saved by 20), `CombatState.nextSquadName` (a squad's name comes with `CreateSquad`) and `CombatState.rng` (16's stream is in the `rng` section). `CombatState` keeps the code's field name `version`, noted beside it; renaming the field in the code would change saves for nothing.
- `components.md` `Party`: `captainLost`, `loiterHold` and `lineLoiter` as asked, and the other fields the code saves that it lacked (`outcome`, `despawnedCount`, `morale`, `goalUnreachable`, `walkUnreachable`, `breakers`, `breach`, `loiterResume`, `firstLoiter`); `BreachPlan` is described in a comment pointing to the code rather than copied field by field (it has some thirty role-specific fields). The id-field table that `scripts/parse-id-fields.mjs` builds from the file is unchanged (none of the added fields names a content id).

## Progress

Done on `t-save-fixes` (documentation only).
