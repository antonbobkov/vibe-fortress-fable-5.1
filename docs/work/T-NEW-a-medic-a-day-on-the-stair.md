# T-NEW — A medic needs a day for twenty tiles

**Source:** [the unmeasured](../../reports/audits/2026-12-27-the-unmeasured.md), row 2 · **Kind:** bug or balance, not known · **Severity:** medium · **Size:** S · **Needs:** nothing · **Status:** open

## What was seen

A hall of 61 under the Hearth alert, 38 brightleaf in store and three buckets. A dwarf's wound was infected on day 616. A medic took the cleaning at once and went for water: he was at (70,56,18) when he set out, at (72,54,19) after a quarter of a day, at (84,46,23) after nine tenths of one. That is some 50 ticks a tile. Then the next medic had the job. The first cleaning was done on day 618 and failed; the medics of the five days after it were on the stair as well. The patient walked the same stair, though he had a bed.

## Not known

Why they are so slow. The likely reason is the crowd on the one stair while the whole hall is called in (22, `CROWD_*`), and that nobody gives way to a medic. It was not proved. Whether the patient should lie still is a second question.

## How to reproduce

`out/t-playtest-49-saves/b37-sp6.deepholm` in the main checkout, 7 numbers drawn on 18's stream (`rng.int(0, 1000)`), then played on 55 days with the player of `test/perf/t1771_unmeasured.test.ts` (`save:49-b37-sp6:1:7`).

## Done when

The cause is known, and a medic with an infected patient is there within half a day.
