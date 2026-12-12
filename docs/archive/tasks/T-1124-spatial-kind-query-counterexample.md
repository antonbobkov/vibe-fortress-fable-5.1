# T-1124 — The spatial index's kind queries miss a creature after a move within its chunk

**Closed:** 2026-12-12, in 871bcc05.

**Source:** CI run 48707257728 (branch `d257-graphics-default`, unit shard 2), on code that does not touch `src/core` · **Size:** S · **Needs:** none · **Status:** open

## Why

`test/unit/spatial.test.ts` › "T-1103 spatial: box and radius queries allocate only their result › kind queries agree with a scan after moves within and across chunks, destruction and reuse" is a fast-check property with a random seed. It failed once and passed on the rerun of the same commit, so it is a real case the random runs reach only now and then:

```
{ seed: -961262025, path: "29:4:3:3:7:11:11:11:11:12:13:13:14:14:13:13:14:14:6:8:8:8:8:8", endOnFailure: true }
Counterexample: [[{"op":"spawn","pick":0,"x":0,"y":32,"z":4},{"op":"move","pick":0,"x":0,"y":8,"z":0},{"op":"spawn","pick":0,"x":0,"y":0,"z":0}],0]
Got AssertionError: expected [ 16777217 ] to deeply equal [ 16777216, 16777217 ]
```

A creature spawned, moved within its chunk, then a second spawned: the kind query returns the second alone, where the scan finds both.

## What to do

- Replay the property with that seed and path (`fc.assert(..., { seed: -961262025, path: '29:4:…', endOnFailure: true })`), or the counterexample as a plain unit test.
- Decide whether the index (`src/core/spatial.ts`, its per-chunk kind lists on a move within a chunk) or the test's scan is wrong, and fix that side; keep the counterexample as a fixed test.

## Gates

lint, typecheck; `test/unit/spatial.test.ts`; world hashes unchanged unless the index was wrong in play (then the paired sweep the workflow asks for).
