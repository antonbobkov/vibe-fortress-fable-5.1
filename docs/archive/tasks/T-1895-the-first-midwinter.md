# T-1895 — A first-year hall hears of the midwinter feast when it is too late

**Closed:** 2026-12-31.

**Source:** [play-test 68](../../../reports/audits/2026-12-30-playtest-68.md), finding 8 · **Kind:** balance of time · **Severity:** low · **Size:** S · **Status:** done

## What was seen

The feast is offered from Winter 4 and held on Winter 14 (`FEAST_OFFER_DAY`, `FEAST_DAY`). For fourteen dwarves it asked for 65 drinks, 14 good meals and 6 more seats. Good meals want the study Fine cooking, which I had not heard of. Fine cooking was worked out on Winter 15, one day late. The page said, honestly: "As things stand: a poor feast, and worse than none." I let it go. The harvest evening, offered a full month ahead, was the best evening of the year.

A hall of more than 30 dwarves is already told on Autumn 22 (`FEAST_LARGE_OFFER_DAY`), for just this reason.

## Proposal

Offer the first midwinter of any hall from Autumn 22 too. It then has 20 days for a study, a brew and six chairs. Later winters stay as they are, since by then the player knows.

This may let more first-year halls hold a feast, so the sweep should count feasts held and their grade before and after.

## Done when

The owner has chosen, and the sweep shows how many first-year halls hold a feast, and how good.

## Decided

By the orchestrator (2026-12-31): as proposed, for the first midwinter only, and only if it does no harm.

## Progress

Done on `t-newcomer-mends` (2026-12-31). The rule is in [10](../../02-systems/10-dwarves.md) § The midwinter feast. A hall in its first year is offered the feast from Autumn 22 (`FEAST_EARLY_OFFER_DAY`), like a hall of more than 30. Later winters are as before.

**Measured** with `test/perf/first_midwinter.test.ts` (run 52929774025): 40 first-year halls (20 worlds, two starts each), each played a year and a half three times. The player of the script has not heard of fine cooking before the feast's page names it.

| | lets it go | gets ready from Winter 4 | gets ready from Autumn 22 |
|---|---|---|---|
| feasts held | 0 of 40 | 40 of 40 | 40 of 40 |
| great / fair / poor | - | 31 / 3 / 6 | 32 / 5 / 3 |
| fine cooking known, day of the year (the feast is on day 98) | - | 89 to 94 | 78 to 87 |
| deaths in all halls | 71 | 61 | 70 |

Getting ready from Autumn 22, against the two others (mean difference, 95%):

| | against letting it go | against Winter 4 |
|---|---|---|
| food on the eve | +77 [+57, +98] | +59 [+42, +75] |
| food two weeks after | +98 [+67, +130] | +4 [-22, +29] |
| drink on the eve | +5 [-4, +13] | +1 [-6, +8] |
| drink two weeks after | -6 [-23, +11] | -4 [-15, +6] |
| spirit two weeks after | +3.6 [+2.1, +5.2] | +0.2 [-1.2, +1.7] |
| deaths a hall | 0.0 [-1.0, +1.0] | +0.2 [-0.6, +1.1] |

- **No harm** from getting ready was found, in food, drink, spirit or deaths. So the rule stays in. The interval for deaths is wide: one death a hall more or fewer would not show.
- **No clearly better feasts either:** 3 poor ones of 40 instead of 6, which may be chance. A script that wastes no hour mostly gets a great feast from Winter 4 too. What the early offer gives is time: about ten days for a player who is slower, as in the play-test, where the study came one day late. That gain is not measured.
- A hall that feasts has 11 dwarves more [9, 13] half a year later, early or late, so less food a head by then. That is the feast's word abroad, and older than this change.

**Tests:** `t1584-midwinter-feast`: offered in the last week of autumn in the first year, ten days ahead in the second. Taken out, the test fails.
