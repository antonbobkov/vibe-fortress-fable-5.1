# The unquiet dead, measured in the sweeps

**Branch:** t-dead-measure-sweeps · **Date:** 2026-12-23 · **Commit examined:** master `cd617cf7f` · **Kind:** measurement · **Source:** [the unquiet dead, detailed](../designs/2026-12-23-the-unquiet-dead-detailed.html#measure), section 10, rows 2, 3, 4, 8 and 13; [T-1495](../../docs/work/T-1495-dead-measure.md)

## The fort that was wiped out

No fault of the merges: the timeline shifted. `three-years-p4-4` at shift 150 went from 74 living to none between `94606e392` and `d5ab59165`. Played at each merge between them (to day 190, runs 51437392727 and 51438642204), the timeline is the same creature for creature up to T-1482 (`af59def85`) and parts on day 111 with T-1483 and T-1484 (`fcd3fc99b`), when three dwarves keep the first wake.

- **It falls as often before.** Over fifteen shifts of the seed on each side (0 to 500), two forts fell on `94606e392` (shift 250 on days 184 to 186, shift 350 on days 149 to 154) and one on `d5ab59165` (shift 150). Shift 250 stands on `d5ab59165`. Shifts 0, 50 and 100 of `d5ab59165` are read from the sweep of `t-fix-shelter`, which is that commit with the shelter fix; the 94606e392 sweep gives its own. The siege of day 184 also took this seed at shift 100 in three sweeps of 12-22 (51205388417, 51207146260, 51228222323), before any of the unquiet dead.
- **It falls the same way.** In shift 250 on the old code and in shift 150 on the new, the raiders come down the marksdwarves' gallery stair at (31,16), about 400 to 600 ticks after they arrive, long before the gate's door breaks.
- **No mourner was out.** At the siege nobody was at a wake or a grave. In the thirteen timelines played with the wake, an alert caught mourners twice, both times inside the hall; they left off within 80 ticks.

