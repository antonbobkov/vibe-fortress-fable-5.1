# T-1414 — No skill-milestone thought at level 20: the system docs say 5, 10, 15 and 20, the thought table and the code stop at 15

**Closed:** 2026-12-22, in bd0cce1de.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, trivial (decide) · **Size:** S · **Status:** done

## Why

10 § Skills and experience and 15 § Thoughts give the happy thought "at levels 5, 10, 15 and 20". `personality-and-thoughts.md`'s `skill_milestone` row says "levels 5, 10, 15", and `src/systems/morale/thoughts.ts` does `[5, 10, 15].includes(level)`. `THOUGHT_LEVELS = [5, 10, 15, 20]` in `src/systems/dwarves/rules/skills.ts` is exported and used nowhere. So a dwarf reaching Legendary gets the `legendary` event and no +4 thought.

## What to do

Decide: either level 20 gives `skill_milestone` too (the content row and `thoughts.ts` read `THOUGHT_LEVELS`), or 10 and 15 drop "and 20" (Legendary has its own announcement). Suggest the first. Either way `thoughts.ts` should read the one list, not a literal.

## Spec

- `docs/02-systems/10-dwarves.md` § Skills and experience; `docs/02-systems/15-happiness-and-morale.md` § Thoughts; `docs/03-content/personality-and-thoughts.md` (`skill_milestone`).

## Tests

A unit test: `SkillLevelUp` at 4, 5, 15, 19 and 20 gives the thought at exactly the chosen levels.

## Decision

(t-mood-numbers, 2026-12-22.) The first option: level 20 gives `skill_milestone` too, beside the `legendary` thought. `thoughts.ts` reads `THOUGHT_LEVELS` (`src/systems/dwarves/rules/skills.ts`); the content row says "levels 5, 10, 15, 20". 10 and 15 already said so.
