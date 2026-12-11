# T-924 — homestead_year sends its work orders unchecked

**Source:** [T-915's work file](../archive/tasks/T-915-waiting-haul-holds-slot.md) (CI run 47817778400) · **Size:** S · **Needs:** — · **Status:** open

## Why

`test/scenarios/homestead_year_fortress.ts` sends its `AddWorkOrder` commands through `w.game.world.applyCommand` and never reads the result. Its carpenter order named `make_barrel_wood`, a recipe id that does not exist, so the order was rejected from T-153 on and no barrel was ever made; the still's hopped ale lived on the wagon's empty barrels, which stayed in the wagon only because the stockpile's slots were all held by hauls nobody took. When T-915 let the waiting goods take turns at those slots, the wagon's barrels were stored and filled with drink, and `brew_hopped` waited for a barrel to the end of the forty days. T-915 corrected the id to `make_barrel`.

The long scripts send every command through `command` in `test/scenarios/script-commands.ts`, which throws on a rejection the call did not name (testing-strategy.md § The long scenarios); the homestead script does not.

## What to do

- Send the homestead script's commands (at least its orders, zones and builds) through `script-commands.ts`'s `command`, or assert each result, so a rejected step fails the scenario.
- Fix any other step that turns out to be rejected today.

## What was done
- test/scenarios/homestead_year_fortress.ts now sends every world command through `command` from script-commands.ts (about 60 call sites), so a rejection the script did not name throws `UnexpectedRejection`. The embark session's SetSkill and SetSupply steps are checked the same way (a local `step` helper that throws on a refusal).
- The carpenter's barrel order named `make_barrel_wood`, which is not a recipe; it now names `make_barrel`. This corrects the script's intent only (no expectation changed). It was still in the script on master at 7a73cac9.
- test/unit/t924-homestead-orders.test.ts: an order for `make_barrel_wood` is refused by the game and now throws; `make_barrel` is accepted.

## Found
- The only rejection known is the barrel recipe. `homestead_year` is not in ci.yml (long scenarios run only through measure.yml suite=scenario), so the full year was not run: the dispatch of that one scenario was refused in this session and the sweep, defence and instrument queues were out of scope. Any other rejected step in the year will show as an `UnexpectedRejection` when `gh workflow run measure.yml --ref t924-homestead-orders -f suite=scenario -f scenario=homestead_year` runs; the DumpItem step (retried until accepted, no reason named) is the one most likely to need an `expected` reason.
- CI (ci.yml) is green.
