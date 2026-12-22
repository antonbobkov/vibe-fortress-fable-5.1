# T-NEW — The three-day re-equip restarts its count at a load

**Source:** [Save and load audit](../../reports/audits/2026-12-22-save-load.md), finding 2 · **Severity:** major (breaks the save round-trip contract; a soldier picks up gear days later after a load) · **Size:** S · **Needs:** — · **Status:** open

## Why

16 § Equipment refreshes every squad's kit "every `REEQUIP_CHECK_DAYS`". `CombatSystem` counts the days in a private field, `daysCount` (`src/systems/combat/index.ts`, its `DayPassed` branch: `daysCount += 1`, refresh when `daysCount % REEQUIP_CHECK_DAYS === 0`). The field is not in `CombatStateV1`, so a load starts it at 0: the next refreshes come up to two days later than in the unbroken game, and from then on on other days. Gear that only the day refresh picks up (an item unforbidden, released by a building or a merchant, or dropped where no `ItemCreated` comes with it) reaches the soldier on another day, and the world hashes part.

`lastItemReequipTick`, the field beside it, only keeps a tick's `ItemCreated` refresh to one; a load never falls inside a tick, so it needs no saving.

## Reproduction

`SAVE_AUDIT_REPRO=1 npx vitest run -c vitest.perf.config.ts test/perf/save_audit_situations.test.ts -t "re-equip"`: a flat-test fortress, one soldier in a squad, an iron spear lying forbidden when the squad is made, unforbidden on day 2 (tick 1210). Saved then and loaded, the load run beside the unbroken game (`startShadow`). At tick 3610 (the third `DayPassed`) the unbroken soldier owns and carries the spear (`Equipment.weapon` 16777220); the loaded one does not, and will not before its own third `DayPassed` at tick 4810. The test asserts no divergence and fails.

## What to do

Either save the count (`CombatState.reequipDays?: number`, omitted at 0; absent in an older save means 0, which keeps today's behaviour for those saves), or drop the counter and refresh on the days whose index (`dayIndexOf(tick)`) is a multiple of `REEQUIP_CHECK_DAYS`. The second needs no state, but moves the refresh days of every game whose first `DayPassed` is not day 1, so it changes the timeline: then it needs the paired sweep. Prefer the saved count.

## Spec

- `docs/02-systems/16-combat.md` § State: the count.
- `docs/04-implementation/schemas/system-state.md` `CombatState`, and `save-format.md` § Versions if a field is added.

## Tests

- The reproduction above as a unit test: no divergence over three days after a load on day 2, the soldier armed on the same tick in both.
