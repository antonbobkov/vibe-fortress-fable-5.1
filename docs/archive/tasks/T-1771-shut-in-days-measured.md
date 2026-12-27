# T-1771 — Raiders shut in: the days and the weakness, measured

**Closed:** 2026-12-27.

**Source:** point 5 of [T-1769](T-1769-shut-in-what-was-not-tried.md) · **Kind:** measurement · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

`SHUT_IN_*` (days to the offer, the weakness, the rush, the end) were set by judgment. In the two games where the hall went in after them it cost 28 and 12 of the hall. Whether going in is ever the right answer is not known.

Play ten games of a siege shut in behind a locked door on Actions (an arena in the manner of T-1738), with six and with twelve soldiers, going in on day 1, day 4 and day 6, and count who falls on each side.

## Done when

A table says what going in costs on each day, and the numbers of `SHUT_IN_*` are kept or changed by it.

## Decision

Twenty and ten raiders on their way home in a room of eleven by eleven, a captain, warriors and archers; six or twelve soldiers in iron at level 5 behind the inner door, sent in on a day (`test/perf/t1771_unmeasured.test.ts`, `bay:`). The table is in [the report](../../../reports/audits/2026-12-27-the-unmeasured.md).

- **Going in at once is an open fight.** Twelve lose nine against twenty, on day 1 as on day 2.
- **Waiting was worth it, and stopped being so on day 4.** Blows were slower by 40% a day of weakness and 100% at most, which day 5 reached.
- `SHUT_IN_NUMB` is 80 now, with no upper end. The days stay as they were: the offer on day 2, weakness from 3, the rush on 5, the end on 7.
- **Going in is never the cheapest answer.** Nobody of the hall dies when nobody goes in, and what they took lies there after the rush. What going in buys is time, and the arms of those who fall.
