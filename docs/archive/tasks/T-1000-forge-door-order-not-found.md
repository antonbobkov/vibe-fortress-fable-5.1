# T-1000 — The three-year script orders the gate's iron doors at a forge that is gone

**Closed:** 2026-12-08, in ebd6e84c.

**Source:** batch sweep run 48023908042 on master `d787274e`, job `sweep (p4-2, 0)` · **Size:** S · **Needs:** — · **Status:** done (branch `forge-door-order`)

## Why

`three-years-p4-2` at shift 0 threw at tick 216320 (day 181) and the whole timeline was lost from the sweep:

`AddWorkOrder rejected (not_found): {"workshopId":184550580,"order":{"recipeId":"forge_door","mode":"once","remaining":2,"materialFilter":"iron","priority":3}}`

The call is `keepMetalGate` in `test/scenarios/three_years_fortress.ts` (from `checkFortressDefense`, every `WATCH_EVERY` ticks). When a gate door waits for an iron door the fortress no longer has, the script cancels it and orders two iron doors at `state.placedIds['forge']`. It checked only that the id was not 0.

## Cause

`placedIds['forge']` does not always name a forge that takes orders. A workshop has its orders (`C.Workshop`) only once built, and `AddWorkOrder` rejects any other id `not_found` (`src/systems/workshops/orders.ts`). Once ambushes are due, `keepWorkBelow` (`three_years_economy.ts`, daily) moves the surface workshops into the work hall. The forge takes the fortress's only anvil, so with no spare anvil the surface forge is taken down first (`moving.forge = { twin: 0, … }`). From then until the twin below is built, `placedIds['forge']` names:

1. the surface forge being taken down;
2. after that, an id that no longer exists, until the next daily look finds a free hall site;
3. then the twin, still going up (no orders yet).

`keepMetalGate` runs many times a day, so it could reach the gate door's cancel during any of these. On `three-years-p4-2` it was the third. The fixed run's note on day 181 is `{"owed":184550580,"forge":"planned","moving":"twin planned"}`: forge 184550580 was the twin, placed in the hall and not yet built. The surface forge was gone. Before day 181, `keepMetalGate` had taken both gate doors down to put them up of iron (days 143 and 147). One of them was waiting for an iron door that was no longer to be had.

## Fix

A script change. No rule changes.

- `keepMetalGate` no longer orders at the forge in the cancel loop. It adds the phase `gate doors owed`.
- After the loop, while the doors are owed, `workingForge` (exported) returns `placedIds['forge']` only if it has `C.Workshop`. When it does, the two doors are ordered there, unless a `forge_door` order already stands, and the phase is cleared. Until then nothing is ordered. The first time a debt waits, a `three_years_metal_gate` note records the forge's state and the move's (`owed`, `forge`, `moving`).
- Every timeline that did not throw is unchanged: when the forge takes orders, the order goes on in the same call as before.
- Before, a gone forge would have lost the order outright (`forge !== 0` was the only guard). Now it waits.
- Not changed: in the take-it-down-first move, `keepWorkBelow` copies the surface forge's orders when it takes it down. An order added to that forge later would not reach the twin. The owed phase no longer adds one there.

Unit test `test/unit/gate-doors-owed.test.ts` covers a gone forge and a forge still going up. Both fail without the fix with the sweep's exact rejection.

## Measurements

Focused perf runs: `three_years_seeds` filtered to `three-years-p4-2` at `THREE_YEARS_SHIFT=0`.

| | Run | Result |
|---|---|---|
| Base: master `a3ca21bf` | 48086756543 | Fails at tick 216320 with the same rejection as the sweep (workshop 184550580) |
| Change: `bd2e8a1c` | 48087310405 | Passes all three years. No rejected command. |

The changed run at a glance:
- **The debt was paid.** The note on day 181 shows the doors owed, and `forge_door` made goes from 2 (day 168) to 4 (day 196): the twin, once built, made the two doors.
- **The gate was refitted.** On day 183 the script took a gate door down to put it up again of iron.
- **End of the run:** 11 dwarf deaths and population 40 at year 3. The base run has no end to compare with. The batch sweep judges the run against the others.

Other gates:
- CI 48087303516 is green (checks, unit 1–4, e2e).
- `npm run typecheck` and eslint on the changed files are clean.
- Run locally, the unit test fails without the fix (both cases throw the `not_found` rejection) and passes with it. So do `t844-gate-swap`, `t822-siege-ram` and `t580-workshop-hall`.
- Sweep: batched.
