# T-1891 — The tick after an alarm, in a very old hall

**Source:** [the speed of large halls again](../../reports/audits/2026-12-30-speed-again.md) · **Kind:** speed · **Severity:** low · **Size:** M · **Needs:** nothing · **Status:** open

A hall of Year 12 with 106 dwarves (save `s32-sp2-y12` of play-test 63) stands still for a moment when Hearth is sounded. Most of that is
mended. What is left is the tick after it, and it is as old as the rule it comes from.

## What happens

On the tick after the alarm every civilian thinks anew. Those who are thirsty or hungry may leave their shelter for a drink
(`leaveShelterForNeed`), and with foes on the map each looks for one by a way that leads round them (`sourceInRaid`). Each search is
short; there are dozens in the one tick, 60 ms of some 85 on the owner's desktop. The same comes back, smaller, at the hours that follow.

## What could be done

- The searches of one tick share what they learn of the ground, as the search for a shelter now does (`retreat.ts`, `Map3D.wayWrites`),
  and what lies free to drink in the hall is listed once a tick.
- To spread the thinking over some ticks would be simpler, but it changes what happens in the world. Not that.

## Done when

The tick after an alarm in that save takes less than half of what it takes now, the world's hash is the same with drills of the alarm in
all the saves of the report, and a test counts the looking.
