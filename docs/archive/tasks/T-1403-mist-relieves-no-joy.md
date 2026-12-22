# T-1403 — Mist and warm springs relieve no joy, and a test pins the joy a mist step leaves

**Closed:** 2026-12-22, in bd0cce1de.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor (waterfall gardens and springs do half of what the spec says) · **Size:** S · **Status:** done

## Why

10 § Needs gives joy's relief as "hearth hall visit −30 …; mist −30; fine meal −20; seeing a masterwork −10", and 10 § Social, comfort, joy says "Joy is also relieved by mist (`DwarfFeltMist`), warm springs (`DwarfNearSpring`), …".

`src/systems/dwarves/movement-effects.ts` emits both events, but nothing in 10 consumes them: the only joy writes are the hearth visit (−30), a meal of quality ≥ 4 (−20, see [T-NEW fine-meal joy](T-1404-fine-meal-joy-quality.md)) and a masterwork (−10) (`activities.ts`, `index.ts`). Only 15's thoughts `felt_mist` and `warm_spring` react. So a waterfall garden gives a thought but never spares a hearth visit.

`test/unit/t119-retained-system-decisions.test.ts` (the misty masterwork step) expects joy 45 → 35, which is the masterwork's −10 alone; a fix makes it 45 → 5 (clamped at 0 if lower), and that expectation must change with it.

The spec gives no figure for a warm spring.

## What to do

On `DwarfFeltMist`, relieve joy by 30 (the mist cooldown already limits how often it fires). Decide the warm spring's relief (suggest the same −30, once per entry, as the event already fires only on entering) and write it in 10 § Needs' joy row. Change the t119 expectation and say so in the commit.

## Spec

- `docs/02-systems/10-dwarves.md` § Needs (joy row), § Social, comfort, joy.

## Tests

A unit test: a dwarf at joy 50 steps into mist: joy 20; steps beside a warm spring: joy lowered by the chosen amount; a second mist step inside the cooldown changes nothing.

## Decision

(t-mood-numbers, 2026-12-22.) Mist relieves 30 on each `DwarfFeltMist` (once per `MIST_THOUGHT_COOLDOWN`). A warm spring relieves 30 on each `DwarfNearSpring`, which fires only on a step into a spring's reach from outside it: no cooldown of its own, so a dwarf whose path to the river passes a `gemsprings` pool gets its joy there. That is a perk of a rare map trait; no new saved state. Both are applied by 10's movement handler, where the masterwork relief already is (`MIST_JOY`, `WARM_SPRING_JOY`). The t119 misty-masterwork expectation is now 45 → 5.
