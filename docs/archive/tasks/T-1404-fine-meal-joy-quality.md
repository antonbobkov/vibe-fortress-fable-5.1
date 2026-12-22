# T-1404 — Only an exceptional or masterwork meal relieves joy, not a fine meal

**Closed:** 2026-12-22, in bd0cce1de.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor · **Size:** S · **Status:** done

## Why

10 § Needs: joy is relieved by a "fine meal −20"; § Social, comfort, joy: "fine meals". The code (`src/systems/dwarves/activities.ts`, on finishing a meal) does `if (meal && item.quality >= 4) change('joy', 20)`. Quality 4 is *exceptional* (poor 0, common 1, fine 2, superior 3, exceptional 4, masterwork 5; `src/core/types.ts`). So a `fine_meal` of common quality, and any meal of fine or superior quality, gives no joy; the relief fires for one meal in many, at the top two tiers only. The line has been so since M4-06; no test names it.

"Fine meal" may mean the `fine_meal` item (a better recipe) or a meal of fine quality or better; the code matches neither.

## What to do

Decide the reading and write it in the joy row: suggest "a meal of `fine` quality or better, or a `fine_meal` or `lavish_meal` of any quality" (15's `ate_fine_meal` thought keys on the meal type, so the type reading is consistent with it). Implement.

## Spec

- `docs/02-systems/10-dwarves.md` § Needs (joy row), § Social, comfort, joy.

## Tests

A unit test: a dwarf eats an easy meal of common quality (no joy change), a `fine_meal` of common quality (−20 by the type reading), an easy meal of fine quality (−20 by the quality reading).

## Decision

(t-mood-numbers, 2026-12-22.) The suggested reading, widened to the feast: a fine meal is a meal of `fine` quality (2) or better, or a `fine_meal`, `lavish_meal` or `feast` serving of any quality. Written in 10's joy row and § Social, comfort, joy (`FINE_MEAL_JOY` = 20).
