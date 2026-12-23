# T-1407 — A sleeper is hit in the head twice as often by blows, and blocks arrows as if awake

**Closed:** 2026-12-22, in 58f7b8587.

**Source:** [the spec numbers audit of 2026-12-22](../../../reports/audits/2026-12-22-unmeasured-spec-numbers-2.md) § Spec and code disagree · **Severity:** bug, minor · **Size:** S · **Status:** open

## Why

16 § Melee resolution: the hit part is a weighted pick "(attacks from unconscious targets: head weight doubled)"; parry and block are for "defenders that can act: conscious, not fleeing". T-1140/T-1152 added that a sleeper is hit at +40 and neither parries nor blocks; the spec text was not extended.

- Melee (`src/systems/combat/melee.ts`): `unconOrAsleep = !isConscious || isAsleep` is used for the +40, for `canAct`, and also for the head doubling (`weightedPickPart(..., unconOrAsleep)`). So a dwarf asleep in bed, or a sleeping beast, takes about twice the head blows: more deaths in a night ambush than the spec says.
- Ranged (`src/systems/combat/ranged.ts`): the block test is `shieldId !== 0 && defConscious && !defFleeing` and the head doubling `!defConscious`: sleep is ignored for both. A sleeper with a shield blocks arrows at the full chance.

No test checks the head weight on a sleeper or a sleeper's block of a missile.

## What to do

Decide whether sleep doubles the head weight (suggest no: sleep is not unconsciousness; the +40 and no defence already make a sleeper easy). Then make both paths agree: the head doubling for the unconscious only, no parry and no block (melee and ranged) for a sleeper. Write the sleeper rule into 16 § Melee resolution and § Ranged resolution.

## Spec

- `docs/02-systems/16-combat.md` § Melee resolution, § Ranged resolution.

## Tests

Unit tests: head share of 2,000 blows on a sleeping and an unconscious defender (sleeping ≈ normal, unconscious ≈ doubled); a sleeping shield-bearer shot 200 times blocks none.

## Decision

The file's pick: sleep does not double the head weight (sleep is not unconsciousness); the +40 and no parry or block stay. Melee picks the part with the head doubled for the unconscious only; a missile is not blocked by a sleeper (nor, as before, by the unconscious or the fleeing). 16 § Melee resolution and § Ranged resolution say so.

## Progress

2026-12-22: done on branch t-rules-1222a (code, spec, one unit test); local lint, typecheck, docs, strings, interface checks and the area tests pass; CI left to the merge gate (light-testing week).
