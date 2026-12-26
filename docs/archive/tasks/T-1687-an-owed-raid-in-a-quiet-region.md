# T-1687 — A quiet region where a goblin raid is owed

**Closed:** 2026-12-25.

**Source:** [play-test 46](../../../reports/audits/2026-12-25-playtest-46.md), finding 10 · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Known from the builders, and confirmed in the code; not played. In a region of peril 0 the Threats panel begins "A quiet region: no armed party comes here, whatever the hall is worth." Some lines below it says that one goblin raid is owed for a camp we struck. The second is true: [18](../../02-systems/18-threats-monsters-and-raids.md) § The answer sends it there too.

## Why

`attentionText()` in `src/ui/panels/threats.ts` looks at the peril alone.

## What to do

While a raid is owed: "A quiet region. No armed party comes here but the one we have called upon ourselves."

A peaceful hall should also be told before its first raid. On the send screen, for a goblin camp at peril 0: "Nobody has ever marched on this hall. If they see us and still stand, one raid will."

## Done when

A test at peril 0 with a raid owed has the new line, and without one the old.
