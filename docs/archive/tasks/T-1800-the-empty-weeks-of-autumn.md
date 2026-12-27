# T-1800 — The empty weeks of summer and autumn

**Closed:** 2026-12-27.

**Source:** [play-test 58](../../../reports/audits/2026-12-27-playtest-58.md), finding 3; the same weeks in play-tests 42, 48 and 56 · **Kind:** idea · **Severity:** medium · **Size:** M · **Needs:** nothing · **Status:** built

## What was seen

A hall of 14, Autumn 5 to 26 of Year 4: full stores, no guest, no raid, a wish that could not be met, and not a line that asked for anything. A hall of 60, Summer 6 to Autumn 2 of Year 4: the same for 24 days. Spring had 46 alerts, the other seasons 12 to 14 each.

## Cause

Spring has raids, a caravan and immigrants, and winter has the feast. A guest rests 30 days and then comes by a chance of 4% a day (`GUEST_REST_DAYS`, `GUEST_PERMILLE`), whatever else is going on.

## Ideas

1. **Guests fall into the gaps.** The chance grows with each day on which nothing was asked of the player, and is small when much is going on. The number in a year stays.
2. **A harvest evening** in the last days of autumn: small, with other wants than the winter's, such as three kinds of crop and a new barrel. It may bring a stranger with a tale.
3. **The Thane's rider in summer first.** Of the guests he alone gives weeks of work.

**My pick: 1 now, since it adds nothing to the game but better days for what is there; then 2.** T-1642 has the same question for a new hall's first winter.

## Done when

The owner has chosen. For idea 1: over the arena's peaceful halls the longest time without a question to the player falls, and guests stay at 1.5 to 2.2 a year.

## Built: idea 1

The day's chance is no longer 4%: it is 0.6% for each quiet day behind it, at most 9%. A quiet day is one since the last guest went and since a raid, an ambush, a beast, a caravan, newcomers, an idea, the call for the feast or a party home from abroad asked something of the player.

**Counted.** Six bot halls were played for four years with the new rule ([run](https://github.com/antonbobkov/vibe-fortress-fable-5.1/actions/runs/52074311203), `test/perf/t1800_quiet_weeks.test.ts`). They were asked for something on 7 to 18 days a year. On those same days both rules were then drawn 4,000 times a hall, with the ten days' rest after a fight, for a hall that always has somebody to be asked for:

| Hall | Days a year with a question | Guests a year, before | after | Longest run of days with nothing, before | after |
|---|---|---|---|---|---|
| `three-years`, peril 0 | 7.0 | 1.84 | 2.03 | 31 | 29 |
| `three-years-p0-2`, peril 0 | 9.3 | 1.83 | 1.97 | 28 | 27 |
| `three-years-p1-1`, peril 1 | 15.3 | 1.47 | 1.54 | 30 | 26 |
| `three-years-p1-2`, peril 1 | 12.3 | 1.67 | 1.82 | 31 | 27 |
| `three-years-p2-2`, peril 2 | 16.3 | 1.34 | 1.47 | 25 | 23 |
| `three-years-p2-1`, peril 2 | 17.9 | 1.15 | 1.17 | 19 | 18 |
| Mean | | 1.55 | 1.67 | 27 | 25 |

In the halls as they were played 1.0 to 1.3 guests a year came from the second year on, since there is not always a reason for one to come. The old rule was not played, so what it would have given there is not known.

**What it is worth.** The number of guests stays: within 1.5 to 2.2 a year in quiet valleys, and under it at peril 2 as before, and the longest empty run is some two days shorter: a small gain. A guest still rests 30 days after the last, and one in a year or two cannot fill a season.

## Built: idea 2

The harvest evening, offered on Summer 15 and kept on Autumn 19: [a task of its own](T-1813-a-harvest-evening.md). No stranger comes to it.

## Built: idea 3

Of the guests who could come in summer the Thane's rider is now the likeliest (weight 7, beside kin 6, a mother 6, a maker 4), and in spring the least likely (2). Those are the only two seasons he comes in, but for a day, since no Thane travels in winter; at 4 in both he would be as he was before. The chance of a day that somebody comes is not touched.

**Counted by the draw,** 3,000 years a row with something asked of the player every eleven days (`test/unit/immigration/guests.test.ts`), before and after:

| Who has a reason to come | Guests a year | Thanes a year | Their riders in summer |
|---|---|---|---|
| maker, mother, Thane | 1.30, 1.29 | 0.32, 0.30 | 40%, 62% |
| kin, maker, Thane | 1.59, 1.60 | 0.33, 0.35 | 56%, 71% |
| all four | 1.64, 1.63 | 0.22, 0.21 | 54%, 74% |

Where only two have a reason they come by turns, as before, and the season makes no difference.
