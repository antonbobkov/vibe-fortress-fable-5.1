# T-1839 — Meals kept for the Thane's supper rot or are carried off while the page is all ticks

**Closed:** 2026-12-28.

**Source:** play-test 61 (`reports/audits/2026-12-27-playtest-61.md`), finding 8 · **Kind:** bug · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

Every line of the page for the Thane had its tick, and the evening was "Wanting: good meals". On a copy the player found that three of the kept meals had rotted two hours before the table and three more were in a porter's hands. The depot had also offered fifteen of the supper's meals for sale.

## Cause

T-1825 is about breaks and did not touch this. The save was made on a build that already kept a supper's meals from the hungry (T-1822), but the count took every good meal that lay free now, whatever would be left of it on the evening; a meal being carried to a store was not counted; and the depot's list knew nothing of the supper.

## Decision

- A meal counts for a feast only if by its rot as it lies now it will still be good on the evening. The page says how many more there are that will not keep.
- Those that will not keep are eaten first. The ones that will are kept.
- A meal on its way to a stockpile counts.
- The depot does not offer a coming feast's meals and drink.

## Checked

`test/unit/dwarves/t1839-supper-that-keeps.test.ts`.

The player's save from two days before that supper, played on with no orders. Before, the page had its tick at 31 good meals, eight of which would turn before the last hour the table may begin, five of them by two hours only; that evening the table happened to begin in time and got 26 of 26. After, the page says 23 of 26 from the start, "And 8 more, which will not keep till then", the hall eats those first, and all 23 are there on the evening. So the player has two days to have three more cooked.
