# T-1550 — "Miasma spreads." comes once for each heap, with no count

**Closed:** 2026-12-24, in 4ec50ee96.

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, Noted, not filed) · **Severity:** minor · **Size:** S · **Needs:** nothing · **Status:** done on the branch

## What was seen

69 of the 110 alerts of one season. Two causes:
1. The line named the rot only when a heap lay on a tile the miasma was *new* on. A heap laid beside another lies on a tile that has it already, so its line was the bare "Miasma spreads."
2. Lines of one day merged only when their words were the same, so 5 rotten deer meat after 3 rotten boar meat in one stockpile were two alerts, each with its flash.

## Decision

Rot beside the new tiles is named too. A place has one line a day, which takes the newest words and a count, and does not flash again. The next day it folds by days as before.

## Tests

`test/unit/ui/t1550-miasma-one-line.test.ts`.
