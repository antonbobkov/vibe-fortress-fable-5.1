# T-1402 — Talk relief has no Thane bonus, no Ecstatic bonus and no Charm; Unhappy dwarves do not idle at the hearth

**Closed:** 2026-12-22, in bd0cce1de.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor (four promised effects missing) · **Size:** M · **Status:** done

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

## Decision

(t-mood-numbers, 2026-12-22; the owner away, my call.)

- **Thane:** a talk in which either dwarf stands on a hearth-hall tile while the living Thane stands on one relieves `THANE_SOCIAL_BONUS` (20) more, for both. The Thane may be one of the talkers.
- **Ecstatic:** `ECSTATIC_SOCIAL_BONUS` = 10 more for an Ecstatic dwarf's own relief (its partner's is unchanged); a tuning row in 10.
- **Charm:** the sum is scaled by the *partner's* Charm, × (150 + Charm) / 200 rounded down (the suggested `(75 + cha / 2) / 100`), so Charm 50 keeps today's figures and a charming dwarf is good company: 35 at Charm 25, 45 at 75, 50 at 100. Order: (base + Thane + Ecstatic) × Charm, then × 2 while tipsy.
- **Unhappy:** kept, made concrete: an Unhappy or Miserable dwarf takes the hall errand (one sit in the hearth hall before work) when social, comfort or joy reaches its *want threshold* (50 / 55 / 60) instead of `LEISURE_MARK` (75); the errand's no-repeat check uses the same mark. Miserable gets it too, since it is the worse tier. It costs some work time and helps the mood climb back.
- **Strength's carry speed, Willpower's grief, Charm's trade:** left in the spec and filed as [T-NEW attribute uses unread](../../work/T-1463-attribute-uses-unread.md): each is its own small mechanic with a balance cost, not part of the talk.

## Progress

Branch t-mood-numbers carries T-1402, T-1403, T-1404, T-1405, T-1411 and T-1414 together (one paired sweep for all six).

- [x] Code, spec (10, 15, personality-and-thoughts), tests; world-hashes re-recorded (flat-test at 5000 ticks moves: talk relief now scales by Charm, and the other reliefs).
- [x] measure.yml sweep 51115488982 paired with base 51094114535 (master 0857754a4): **pass**. Deaths 95.75 → 110.75, +15 (+0.93 noises); living 1254.25 → 1205.5, −48.75 (−1.34 noises); deaths rose in 28 seed-shifts and fell in 22 (+0.85 noises). Nothing at 1.5 noises. Mood flat: mean of the three-year average mood 63.4 → 63.0 (−0.4, se 0.7), lowest mood 42.7 → 41.4 (−1.4, se 1.5); breakdowns (sulks) 1 → 0 over the 80 timelines; dwarves Unhappy or Miserable at the end 0.44 → 0.93 a timeline (se 0.42).
- [x] CI 51125059314 on the first push failed on two pins the new timeline moved (t848's hash without likes; trade-session's broker on its way to bed); both fixed. ci.yml 51144198327 on the finished code (b90ff43d0, master 49c956449 merged): green, e2e 64 passed.
