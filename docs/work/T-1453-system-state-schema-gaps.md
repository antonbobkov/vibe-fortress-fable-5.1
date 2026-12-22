# T-1453 — `schemas/system-state.md` is behind the saved state

**Source:** [Save and load audit](../../reports/audits/2026-12-22-save-load.md), finding 6 · **Severity:** minor (documentation; every field below is saved, loaded and given a default, the schema just does not say so) · **Size:** S · **Needs:** — · **Status:** open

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
