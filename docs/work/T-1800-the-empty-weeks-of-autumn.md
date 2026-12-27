# T-1800 — The empty weeks of summer and autumn

**Source:** [play-test 58](../../reports/audits/2026-12-27-playtest-58.md), finding 3; the same weeks in play-tests 42, 48 and 56 · **Kind:** idea · **Severity:** medium · **Size:** M · **Needs:** nothing (1 picked for now by the orchestrator; the rest waits for the owner) · **Status:** open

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
