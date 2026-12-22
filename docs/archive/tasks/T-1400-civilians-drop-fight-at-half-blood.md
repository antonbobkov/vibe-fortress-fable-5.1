# T-1400 — A cornered civilian stops fighting below half its blood: the animals' flee rule runs for dwarves

**Closed:** 2026-12-22, in 0b82bc83e.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, major (decides who survives a caught civilian's fight) · **Size:** S · **Status:** open

## Why

16 § Fleeing and morale in combat: "A cornered civilian (no flee tile) fights until a critical need or the civilian combat timeout in 10 interrupts it"; a caught civilian "fights that attacker in the same way". The blood rule is for "Animals and hostiles": they flee at their species' `fleeBloodPercent`, or at `FLEE_BLOOD_PERCENT` (50) when the species has none.

`src/systems/combat/index.ts` (the target loop) runs that rule for every creature with a target that is not a soldier on duty and not of the Deep, dwarves included. The dwarf row has `fleeBloodPercent: null` and temper `neutral`, so the cutoff is 50: below half its blood a civilian, or an off-duty squad member who was caught, drops its target every tick, emits `CreatureFled`, and stops hitting back while the attacker keeps hitting it. A cornered dwarf has nowhere to run, so it just stands.

No test covers a civilian below half blood in a fight.

## What to do

Skip the blood rule for dwarves (for creatures with `C.Dwarf`, or for the fortress faction's civilians), as 16 says. If a wounded civilian should try to run, that is 10's flee, which already handles a free tile.

## Spec

- `docs/02-systems/16-combat.md` § Fleeing and morale in combat (already right).

## Tests

A unit test: a cornered civilian dwarf at 40% blood, a hostile adjacent: it keeps its target and strikes back; a wild animal of no flee value at 40% still flees.

## Decision

- The blood rule in the combat target loop now skips any creature with a `Brain` (a dwarf), as 16 already says; the same test the civilian-fight code uses at the line that keeps civilians from approaching. War animals and pets keep the rule (they are animals). A wounded civilian that can run is 10's business.
- No spec change.
- Test: `test/unit/combat/t1400-civilian-fights-below-half-blood.test.ts` uses 45% blood, not the work file's 40%: at 40% a dwarf is unconscious (`BLOOD_UNCONSCIOUS_PERCENT`), which would hide the bug. The second case checks a restless dead (no flee value of its own) at 45% still flees by `FLEE_BLOOD_PERCENT`.
