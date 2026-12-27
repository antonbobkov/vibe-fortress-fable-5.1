# T-1752 — A save goes on naming raiders and animals that left the map

**Closed:** 2026-12-26.

**Source:** [the things and monsters review](../../../reports/audits/2026-12-26-things-and-monsters-review.md) · **Kind:** debt · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** declined (2026-12-27): a quarter of a percent of a save, and no player meets it

## What was seen

The review's script walks the saved state every day and counts the ids of creatures that are gone. Most are kept on purpose (the dead, the tales). These are not. 16's are let go when a creature dies, but not when it leaves the map alive; 15's not even then:

| State | What it is | Ids of the gone, on an average day of an 80-day hall |
|---|---|---|
| 16 `cooldownUntil`, `engagements` | when a creature may strike again, when it last fought | 63 each |
| 08 `provoked` | who struck a creature | 46 |
| 15 `floorSleepers` | who slept on the floor | 18 |
| 15 `sunlightSeen` | who has seen the sun again | 6 |

Nothing reads them, so no player meets it. A hall of many years with raids carries some thousands of pairs in every save.

## What to do

Let them go when a creature dies or leaves the map for good. The hash of a running world changes with it, so do it with other work that changes hashes.

## Done when

The script (`test/perf/t_review_things_probe.test.ts`, `stale` in `out/things.jsonl`) shows none of the five.

## Looked at with T-1751 (2026-12-26): it can stay

The change is small (a daily look in 08, 15 and 16 that lets go of ids that no longer stand for anything), but these maps are part of the world hash. Every golden and every recorded base run in which a raider or an animal has left would change, for a fault that no player meets, while other branches are open whose gates compare those hashes. It costs a save about 200 ids on an average day of the review's hall, and some thousands of pairs after many years. Do it on the next branch that records the goldens anew for another reason.

## Measured again with the slow ticks (2026-12-27): it can stay

Written with and without the ids of those who are gone, four old halls' saves differ by a quarter of a percent or less: 2,538 of 990,023 bytes in Year 9 (play-test 51's `c22-sp7y9`), 1,233 of 954,124 in a siege of Year 8 (`c16-sp19y8-siege`), 889 of 751,763 in Year 5 (`b33-wi1y5` of play-test 49), 389 of 377,724 in `B2-pursue-half` of play-test 43. In Year 9 the largest of the five, `engagements`, has 207 entries, 168 of them of the gone. The save does not grow by it in any way a player could notice.
