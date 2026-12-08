# T-924: the homestead script's commands are checked

Source: T-915 (the barrel order named no recipe since T-153).

## What was done
- test/scenarios/homestead_year_fortress.ts now sends every world command through `command` from script-commands.ts (about 60 call sites), so a rejection the script did not name throws `UnexpectedRejection`. The embark session's SetSkill and SetSupply steps are checked the same way (a local `step` helper that throws on a refusal).
- The carpenter's barrel order named `make_barrel_wood`, which is not a recipe; it now names `make_barrel`. This corrects the script's intent only (no expectation changed). It was still in the script on master at 7a73cac9.
- test/unit/t924-homestead-orders.test.ts: an order for `make_barrel_wood` is refused by the game and now throws; `make_barrel` is accepted.

## Found
- The only rejection known is the barrel recipe. `homestead_year` is not in ci.yml (long scenarios run only through measure.yml suite=scenario), so the full year was not run: the dispatch of that one scenario was refused in this session and the sweep, defence and instrument queues were out of scope. Any other rejected step in the year will show as an `UnexpectedRejection` when `gh workflow run measure.yml --ref t924-homestead-orders -f suite=scenario -f scenario=homestead_year` runs; the DumpItem step (retried until accepted, no reason named) is the one most likely to need an `expected` reason.
- CI (ci.yml) is green.
