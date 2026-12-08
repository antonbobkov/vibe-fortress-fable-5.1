# T-924 — homestead_year sends its work orders unchecked

**Source:** [T-915's work file](../archive/tasks/T-915-waiting-haul-holds-slot.md) (CI run 47817778400) · **Size:** S · **Needs:** — · **Status:** open

## Why

`test/scenarios/homestead_year_fortress.ts` sends its `AddWorkOrder` commands through `w.game.world.applyCommand` and never reads the result. Its carpenter order named `make_barrel_wood`, a recipe id that does not exist, so the order was rejected from T-153 on and no barrel was ever made; the still's hopped ale lived on the wagon's empty barrels, which stayed in the wagon only because the stockpile's slots were all held by hauls nobody took. When T-915 let the waiting goods take turns at those slots, the wagon's barrels were stored and filled with drink, and `brew_hopped` waited for a barrel to the end of the forty days. T-915 corrected the id to `make_barrel`.

The long scripts send every command through `command` in `test/scenarios/script-commands.ts`, which throws on a rejection the call did not name (testing-strategy.md § The long scenarios); the homestead script does not.

## What to do

- Send the homestead script's commands (at least its orders, zones and builds) through `script-commands.ts`'s `command`, or assert each result, so a rejected step fails the scenario.
- Fix any other step that turns out to be rejected today.
