# T-1886 — A squad called to a fight comes one by one

**Closed:** 2026-12-30.

**Source:** [play-test 67](../../../reports/audits/2026-12-30-playtest-67.md), finding 2 · **Kind:** balance and interface · **Severity:** high · **Size:** M · **Status:** done

Autumn 14 of Year 5: an ambush of ten. Four squads were set on it, straight from bed and drill, and came one at a time over 24 levels. Six died for six goblins. In Summer 13 of Year 6, against the same ten, the squads were first posted at the foot of the stair on "hold", waited for there, and the hatch then opened by hand: four goblins fell, six fled, nobody of ours was hurt. The same in the open on Spring 3 of Year 5.

So gathering first is worth more than steel, and the game has all the parts of it. It says so nowhere, and the way to it is long: post, hold, active, for each of six squads, then look at six panels to see who has come.

**To choose from:**

1. Words only: when a kill order goes to a squad that is scattered, the panel says "They come one by one: the last is 60 steps behind the first. A post to gather at first: [s]."
2. A third stance beside "pursue" and "hold": "together", which waits at the post until half the squad is there and then goes for the foe.
3. Leave it. Finding it out was one of the best things in Year 6.

I would take 1.

**Check:** `s33-su13-ambush` (gathered); `s20-au14-ambush` (one by one). Saves are in `out/t-playtest-67-saves`.

## Picked

Way 1, words only, by the orchestrator (2026-12-30).

## Progress

Done on `t-fight-words` (2026-12-30).

- The Military panel, under a kill order: "They come one by one: the last is about 60 steps behind the first. To gather them first: a post [s] and Hold [i], and Pursue when all are there." From `ONE_BY_ONE_STEPS` (24) steps on. Squads sent at the same foe, or at others of its party, count together: "The 3 squads sent there come one by one: …". It was small, so it is in.
- The words name Hold beside the post: with Pursue a post alone does not keep a squad from its kill order.
- Nothing is said of a squad on hold, of one that gathers by itself, nor counted of who is down, in his sickbed or in flight.
- Played on a copy of `s20-au14-ambush`: three squads given the kill, a post and Hold stood at the post, 13 of 16, after four hours, the orders still standing.

Not done: a third stance.
