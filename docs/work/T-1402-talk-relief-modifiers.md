# T-1402 — Talk relief has no Thane bonus, no Ecstatic bonus and no Charm; Unhappy dwarves do not idle at the hearth

**Source:** [the spec numbers audit of 2026-12-22](../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor (four promised effects missing) · **Size:** M · **Status:** open

## Why

Talking relieves a flat amount: `const relief = (friends ? 60 : 40) * (isTipsy ? 2 : 1)` (`src/systems/dwarves/activities.ts`, `talked`). The spec promises more:

| Spec | Says | Code |
|---|---|---|
| 10 § Titles (Thane) | "the Thane's presence in the hearth hall lets talking relieve `THANE_SOCIAL_BONUS` more" (20) | no Thane term; `THANE_SOCIAL_BONUS` is used nowhere |
| 15 § Tiers and effects (Ecstatic) | "Talks relieve social need more" | no mood-tier read in `src/systems/dwarves` |
| 10 § Attributes | "Charm scales social relief and trade" | `cha` is read only by the embark Thane choice |
| 15 § Tiers and effects (Unhappy) | "more likely to idle at the hearth" | behaviour selection never reads the tier |

The Thane's bonus and the Charm scaling have no test; neither does the tier row. Only the Thane's bonus has a number; the Ecstatic bonus, the Charm scaling and the Unhappy idling have none.

## What to do

- Thane: while the Thane stands in the hearth hall, a talk in the hall relieves `THANE_SOCIAL_BONUS` more, for both talkers.
- Ecstatic: decide the bonus (suggest +10) and add a tuning row.
- Charm: decide the scaling (suggest `× (75 + cha / 2) / 100`, so 50 Charm keeps today's figures) or drop the clause from 10 § Attributes; the same for "Strength scales carry speed" and "Willpower resists grief", which nothing reads either.
- Unhappy: decide or drop the clause (a spare-time hearth visit when joy is above its want is one reading).

Each changes the need cycle a little: run the sweep against the base the orchestrator names.

## Spec

- `docs/02-systems/10-dwarves.md` § Attributes, § Titles, `THANE_SOCIAL_BONUS`.
- `docs/02-systems/15-happiness-and-morale.md` § Tiers and effects.

## Tests

Unit tests of a talk's relief: plain 40, friends 60, tipsy ×2, in the hall with the Thane +20, Ecstatic + the chosen bonus, and at Charm 25 and 75 by the chosen scaling.
