# T-1752 — A save goes on naming raiders and animals that left the map

**Source:** [the things and monsters review](../../reports/audits/2026-12-26-things-and-monsters-review.md) · **Kind:** debt · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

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
