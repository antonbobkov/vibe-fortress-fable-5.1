# T-1622 — The trade screen takes two seconds a key with a thousand loose arrows at the depot

**Source:** [play-test 41](../../reports/audits/2026-12-25-playtest-41.md) · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

About 1,300 loose arrows had been carried to the trade depot. Each key in the trade screen then took about two seconds. Seen once; the cause was not looked for.

## What to do

Measure it with a depot of 1,300 loose arrows of a few kinds and qualities, find what is worked out again on every key or frame, and work it out once. Rows of the same good, material and quality are one row with a count, if they are not yet. Look at Stocks and the Move goods list with the same pile.

## Done when

A key in the trade screen, Stocks and Move goods answers within a frame or two (under 50 ms) with 1,300 loose arrows, and a test or a perf probe keeps it.
