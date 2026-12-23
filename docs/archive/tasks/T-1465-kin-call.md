# T-1465 — A hall that lost its own to a fight is shut out of immigration by its grief, and dies out

**Closed:** 2026-12-22, in a788700ba.

**Source:** [T-1464](T-1464-batch-1222-raid-deaths.md), the sweep of run 51190283923 · **Severity:** major (a death spiral, against the forgiving fortress: "cascading failure with no floor") · **Size:** S · **Needs:** — · **Status:** built in t-batch-1222-check

## Why

`three-years-p2-5` at shift 0 (peril 2, master `25ef4c79c`): an ambush on day 58 killed 6 of the 11 dwarves (the base's same ambush killed 1). Year 1's two guaranteed waves brought 7, but grief held the hall spirit at 46 by the end of Year 1 (base 66), under `IMMIGRATION_SPIRIT_MIN` (55). 21 skips every later season for spirit, so no wave came again (2 waves, 7 immigrants in all; the base had 11 waves, 81): the hall dwindled to 2 by the end of Year 2 and died out on day 235. The loss that cut the spirit is the loss immigration would mend, so the floor 21's guaranteed waves give in Year 1 is gone when it is most needed.

## Decision

2026-12-22, t-batch-1222-check (the owner is away and asked for my judgment): **a hall below a founding party calls its kin.**

- At a season's evaluation, a hall of fewer than `KIN_POPULATION` (7, the founding party) dwarves skips the spirit bar: grief after a lost fight does not hold the help back. The other bars stand: the population cap, the wealth bar (each wave asks a little more renown; a hall that was looted bare still waits), the winter passes and the season's roll (700 in 1000), so the kin are likely, not certain, and no stream draws differently.
- The wave that comes is at least what the hall lacks of a founding party, `min(KIN_POPULATION − population, cap − population)`, so one wave makes it seven again.
- No new line: the wave is announced as any wave is. Year 1's guaranteed waves are unchanged.
- Considered and not taken: waiving the wealth bar too (T-750's skip line would lie to a poor small hall, and wealth was not what held p2-5 back); a guaranteed wave with no roll (too sure a rescue; the roll keeps a lost fight costly).

## Spec

- `docs/02-systems/21-immigration.md` (§ Evaluation step 4, § Wave size, the constants table: `KIN_POPULATION`).

## Tests

- `test/unit/immigration/kin-call.test.ts`: seven dwarves at spirit 40 are held back for spirit; three are eligible, and the wave makes the hall seven (fails without the change).
- Expectation moved: `test/unit/immigration/t750-immigration-wealth-bar.test.ts`'s fortress has 7 dwarves, not 4, so its spirit skip still comes.
- A paired sweep against run 51190283923.

## Progress

2026-12-22: built, unit-tested; paired sweep run 51207146260 (e5c2dd9e) against 51190283923: **pass**, deaths +0.25 (± 0.25), living +12.5 (± 12.5). One timeline of 80 moved, the one it was made for: `three-years-p2-5` at shift 0, 14 → 15 deaths and 0 → 50 living (no longer extinct). ci.yml 51220908063 green on 9f1b0dd7 (e2e: 64 passed).
