# T-845: the squad behind a gate at the breach

**Task:** T-845 · **Date:** 2026-12-01 · **Code:** master `5fddca1c` (base); branch `t845-breach` `015de90d` · **Source:** [the T-845 work file](../../docs/archive/tasks/T-845-breach-one-at-a-time.md); [T-842's army arena](2026-11-29-t842-army-against-the-raid.md)

## The change

A soldier on `pursue` does not step onto a doorway (a built door's tile, or a broken door's) while a hostile stands beside it on the far side. It waits on its own side, takes what comes beside it as its target, and goes on under a kill order, with no hostile beyond, or after `DOORWAY_WAIT_TICKS` (100) with nothing beside it (16 § Squads, At a doorway).

## The arena

T-842's army arena (`test/perf/t842_army_arena.test.ts`), the gallery gatehouse, the melee squads posted in the yard behind the iron gate:

`T842_ARENA=1 T842_POST=gate T842_THREATS=p2-siege,p4-siege T842_ARMIES=steel12,steel12+marks`, 24 trials a row, on GitHub (`measure.yml` perf suite): base run 46662077463, branch run 46662070068. Every trial is in [the data](../data/2026-12-01-t845-breach-arena.jsonl) (`code` names the side).

| Threat | Army | Side | Broke | Soldiers lost (of 12) | Marks lost (of 4) | Civilians lost (of 10) | Raiders killed | By soldiers | Gate broken |
|---|---|---|---|---|---|---|---|---|---|
| p2-siege (42) | steel12 | base | 0 | 12.00 | | 10.00 | 7.0 | 4.9 | 24 |
| | | T-845 | 0 | 12.00 | | 10.00 | 8.8 | 4.8 | 24 |
| | steel12+marks | base | 24 | 0.00 | 0.21 | 0.00 | 18.2 | 0.0 | 0 |
| | | T-845 | 24 | 0.00 | 0.21 | 0.00 | 18.2 | 0.0 | 0 |
| p4-siege (53) | steel12 | base | 0 | 12.00 | | 10.00 | 3.5 | 3.4 | 24 |
| | | T-845 | 0 | 12.00 | | 10.00 | 3.6 | 3.3 | 24 |
| | steel12+marks | base | 21 | 1.67 | 1.04 | 1.04 | 24.7 | 0.8 | 4 |
| | | T-845 | 19 | 2.00 | 1.21 | 1.88 | 24.3 | 0.6 | 4 |

- **The rule acts but changes little.** With no marksdwarves, the squad still loses all twelve in every siege, and kills about as many raiders as before.
- **With the marksdwarves at the gallery, the gate breaks in none of the peril-2 sieges and in 4 of 24 at peril 4.** The rows move within the noise of those four breaches.

## Why (trace, branch run 46756934186, `T842_TRACE=1`, two trials of each siege)

- Before the change, the soldiers walked onto the broken gate's tile and died there (T-842).
- Now none steps onto it. Every living soldier stands on the **one** tile inside the doorway, (47,41): eight at once in the trace at tick 3200.
- The raiders crowd onto the doorway tile (47,40) and fight them from there. Of the 48 soldiers' deaths in the four traced sieges, 42 are at (47,41), struck from (47,40). Two came on the doorway or beyond, by a soldier that went on after its wait, and four came in the yard, of wounds or to raiders already through. In one trial the soldiers fell about one every 100 ticks: twelve between ticks 2950 and 4150 after a breach at 2842. They killed the ram's crew, the captains and a few trollkin.
- The doorway is a single file because a wall stands on either side of it. A diagonal step past a wall corner is refused (22 § Edges), so (47,41) is the only tile from which a walk goes onto the doorway. Every soldier whose walk goes out waits there, and the tiles beside the doorway, (46,41) and (48,41), stay empty.
- Creatures never block each other (22 § Movement helper), so the doorway is no choke point for the raiders either.
- A tile's crowd slows everything on it: past `CROWD_FREE` (2), 25% a creature, at most twice the time (22 § Crowding). So the waiting stack attacks at half its rate. The raiders crowded on the doorway are slowed too, but they come on, 42 or 53 of them.

## What follows

- The waiting soldiers should spread over the tiles beside the doorway on their side, `CROWD_FREE` to a tile, the rest behind them, as a loitering party spreads at a gate (18 § Party AI, Loiter). Three tiles touch the doorway from the yard, so six soldiers could strike the doorway at full pace where now eight strike at half. That is [the T-845 work file](../../docs/archive/tasks/T-845-breach-one-at-a-time.md).
- Whether that turns the siege is not known. Raiders and soldiers trade about one for one on the doorway tile, and a siege outnumbers the squad three or four to one. The gallery's marksdwarves remain the answer to a siege (T-842).

## The checks (branch `015de90d`)

| Check | Run | Result |
|---|---|---|
| Sweep, paired with base run 46659523366 | 46662048398 | **pass**: deaths +3.5 (+1.41 noises), living -6.5 (-1.33 noises); 2 of 80 timelines moved, both peril 2 at shift 100 (p2-4 +8 deaths, p2-5 +6) |
| Defence | 46662061609 | **pass**: 7.00 of 8 turned back, a soldier killed in 6.25 |
| Instrument | 46662054923 | **pass** |
| CI | 46662041364 | e2e and unit pass. It fails only on three broken links that master `5fddca1c` already has: the T-850 reports link to `docs/work/T-850-crowd-at-the-gate.md`, which is archived |

- The sweep job `three-years-p4-5` at shift 50 fails its invariant `party.active-over-10d`: a siege still loitering on day 10. The base run fails it identically, with the same party and the same ticks.
