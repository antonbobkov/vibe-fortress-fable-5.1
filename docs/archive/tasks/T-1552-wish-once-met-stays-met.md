# T-1552 — A Thane's wish once met is judged missed when it is used up

**Closed:** 2026-12-24, in 4ec50ee96.

**Source:** play-test 35 (`reports/audits/2026-12-24-playtest-35.md`, Noted, not filed) · **Severity:** minor · **Size:** S · **Needs:** nothing · **Status:** done on the branch

## What was seen

The wish for fine meals read "met" at 25 of 20. The hall ate them, and at the season's end the Thane "did not get it". The rule judged only the stock at the turn of the season, so a wish for food or drink asked the player to keep the hall from eating it.

## Decision

A wish once met stays met for its season. It is judged at the first hour it is met: the note and the hall's pleasure come then, once, and nothing later undoes them. The next wish still comes with the next season. The units panel says it stays met.

It holds for every wish, not only those for a stock: a hall that was grander for a month met the wish too, and one rule is easier to know than two.

## Tests

`test/unit/t1552-wish-stays-met.test.ts`: met, saved, eaten down and not judged again; never met, judged missed at the season's end.
