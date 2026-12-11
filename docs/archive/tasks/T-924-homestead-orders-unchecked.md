# T-924 — homestead_year sends its work orders unchecked

**Closed:** 2026-12-10, in 86bff113.

**Source:** [T-915's work file](T-915-waiting-haul-holds-slot.md) (CI run 47817778400) · **Size:** S · **Needs:** — · **Status:** open

## Why

`test/scenarios/homestead_year_fortress.ts` sends its `AddWorkOrder` commands through `w.game.world.applyCommand` and never reads the result. Its carpenter order named `make_barrel_wood`, a recipe id that does not exist, so the order was rejected from T-153 on and no barrel was ever made; the still's hopped ale lived on the wagon's empty barrels, which stayed in the wagon only because the stockpile's slots were all held by hauls nobody took. When T-915 let the waiting goods take turns at those slots, the wagon's barrels were stored and filled with drink, and `brew_hopped` waited for a barrel to the end of the forty days. T-915 corrected the id to `make_barrel`.

The long scripts send every command through `command` in `test/scenarios/script-commands.ts`, which throws on a rejection the call did not name (testing-strategy.md § The long scenarios); the homestead script does not.

## What to do

- Send the homestead script's commands (at least its orders, zones and builds) through `script-commands.ts`'s `command`, or assert each result, so a rejected step fails the scenario.
- Fix any other step that turns out to be rejected today.

## What was done
- test/scenarios/homestead_year_fortress.ts sends every world command through `command` from script-commands.ts (about 60 call sites), so a rejection the script did not name throws `UnexpectedRejection`. The embark session's SetSkill and SetSupply steps are checked the same way (a local `step` helper that throws on a refusal).
- The carpenter's barrel order names `make_barrel` (T-915 had made the same fix on master; the merge kept it).
- The script logs its forty days' key results (`T-924 homestead_year results`: crafts by recipe, barrels and drink at the end, drinks taken, deaths) so two runs can be compared.
- test/unit/t924-homestead-orders.test.ts: an order for `make_barrel_wood` is refused by the game and now throws; `make_barrel` is accepted.

## Found
- `homestead_year` passed on the first run with every command checked (measure.yml suite=scenario, run 48703530686): no step of the year is rejected today, the DumpItem step included, so no script intent needed fixing.
- Against master (1c52b8b4 plus the same log line, run 48703533862) the results are identical: 4 barrels made (10 at the end), `brew` and `brew_hopped` once each, 30 drink at the end and 30 drinks taken, 2 deaths (no dwarf), no starvation, first birth by day 41. Checking the commands changed nothing in the play, as expected once T-915's recipe fix was on master.
- CI's first run (48703770066) failed in test/unit/spatial.test.ts, T-1103's property test, not this task's code: with seed 1441284469 an in-chunk move from y=32 stepped to y=40, off the 40-tile test map (the edge chunk is partial), and the spatial index was handed an off-map tile. The test now keeps that move on the map (Math.min to W-1 and H-1); a minimal edit outside this task's files.
- CI (ci.yml) green on 8e5c77da, run 48705348305 (e2e: 55 passed).
