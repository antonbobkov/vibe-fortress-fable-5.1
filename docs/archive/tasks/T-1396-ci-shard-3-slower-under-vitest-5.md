# T-1396 — ci.yml's unit shard 3 ran 20 minutes under Vitest 5, against 12 under Vitest 2

**Closed:** 2026-12-22, in e3aef2355.

**Source:** T-1388's CI runs, 2026-12-22 · **Size:** S · **Needs:** — · **Status:** open

## Why

ci.yml's unit job takes as long as its slowest shard, and shard 3 holds the three longest files (`test/scenarios/inventory.test.ts`, `test/property/t184-paused-command-catalog.test.ts`, `test/scenarios/m8.test.ts`). The four shards hold the same files under both Vitest versions.

| Run | Vitest | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
|---|---|---|---|---|---|
| 51015028663 (master 99ba9d0ca) | 2.1.9 | 579 s | 558 s | 698 s | 462 s |
| 51019089545 (master bbda176b3) | 2.1.9 | 514 s | 570 s | 749 s | 713 s |
| 51033086747 (T-1388) | 5.1.2 | 732 s | 635 s | 1,172 s | 385 s |
| 51039574460 (T-1388) | 5.1.2 | 643 s | 472 s | 1,237 s | 425 s |

What is known:

- The same files run as fast under Vitest 5 on one machine: `inventory.test.ts` in 217 s (Vitest 2) and 207 s (Vitest 5), run side by side, `th_schedule` 86.9 s and 85.9 s; the timing suite on Actions was the same or faster (T-1388's work file).
- In shard 3 of both Vitest 5 runs every file was slower, the small ones too (1.6 × the first Vitest 2 run, summed); in the other shards 0.86 to 1.34 ×. Two Vitest 2 runs of master differ by up to 1.55 × in a shard (shard 4 above), so one slow runner is not unusual; two in a row for the same shard is less likely.
- Vitest 5 orders the files of the `jsdom` project before those of the `node` project (its sequencer sorts by project name first), so the three long files started 316 s, 686 s and 733 s into the shard, where Vitest 2 started `inventory` first and the other two about 260 s and 300 s in. Replayed with the measured durations on three workers, the order alone moves the shard's end by little (`m8.test.ts` is the long pole either way); an earlier start would still save part of the tail.

## What to do

- Look at shard 3's time in the next few ci.yml runs after T-1388 merges. If it stays near 20 minutes, profile one shard-3 run (which files slowed, and whether memory is short with the three long files side by side on a 16 GB runner), and try a sequencer that starts the long files first (`sequence.sequencer` in `vitest.config.ts`, extending `BaseSequencer` from `vitest/node`) or a fifth shard.

## Findings (2026-12-22)

Per-file times from the unit logs of the six green Vitest 5 runs (51039574460, 51052388027, 51057766837, 51058638141, 51061987015, 51063363919). Shard 3 holds 1,627 to 2,547 s of test time against 811 to 1,531 s in the others: `m8` (321 to 497 s), `t184-paused-command-catalog` (241 to 343 s) and `inventory` (174 to 319 s) all hash into it. Replaying each run's own file times on three workers with Vitest 5's order (no results cache on a runner: project `jsdom` before `node`, then larger file first) puts shard 3 last in every run, 150 to 190 s under its real wall time (the replay leaves out each file's import and environment). Runner speed differs from job to job: the median file in a job ran at 0.68 to 1.49 × its median time over the six runs, every file of a job moving together, which is why shard 3 ranged from 13 to 21 minutes. No sign of memory pressure from the three long files side by side: in each run they were as slow, relative to their median, as shard 3's other files (`m8`/`t184`/`inventory` at 1.44/1.30/1.60 against 1.42 for the shard in 51039574460, 1.29/1.27/1.49 against 1.36 in 51063363919, 0.87 to 1.11 against 0.90 to 1.07 in the other four).

The same replay with the files split by recorded time (longest first to the least-loaded shard) and ordered longest first within a shard: the four shards end within 10 % of each other, at 366 to 546 s of test time, against 684 to 1,052 s for shard 3 now.

## Decision: shard and order by recorded duration, four shards

`vitest.config.ts` sets `sequence.sequencer` to `test/duration-sequencer.ts` (extends `BaseSequencer`): `shard()` hands each file, longest first, to the shard with the least recorded time so far (ties to the lower shard, then by path, so all four jobs compute the same split); `sort()` runs the longest first regardless of project. Durations live in `test/unit-durations.json` (median of the six runs above, 1,285 files), rebuilt by `node scripts/unit-durations.mjs <run ids>` (tooling.md § CI). A file the table lacks counts as 2 s; each file also counts 1 s for its import. Why not the alternatives:
- A fifth shard: the replay gains about 1.5 minutes over four balanced shards, for one more job against the 20-job cap shared by every agent and one more `npm ci`. Four balanced shards already end near the ideal (the suite's test time over twelve workers, about 7 to 9 minutes before overhead).
- Splitting `m8.test.ts`: with balanced shards `m8` (about 6 minutes) is shorter than a shard's share, so it does not set the length; no test file changes.
- Vitest's results cache (`node_modules/.vite`) on Actions: it would order by duration but not shard by it, and needs cache plumbing in ci.yml.

## Decision: a stale table degrades gently

New files count as short until the table is refreshed; a refresh is a one-command commit, needed only when a new long file lands or the shards drift apart. No CI check that the table is current: a missing entry costs balance, never correctness.

## Results

Unit job wall times in seconds (shard 1 / 2 / 3 / 4, job start to end, `npm ci` included), and the slowest:

| Run | Sharding | Shard 1 | Shard 2 | Shard 3 | Shard 4 | Slowest |
|---|---|---|---|---|---|---|
| 51039574460 (t-1388-vitest5) | path hash | 662 | 496 | 1,254 | 442 | 1,254 |
| 51052388027 (gate/adb652dc2) | path hash | 435 | 559 | 840 | 549 | 840 |
| 51058638141 (t-1380-sheep) | path hash | 483 | 464 | 938 | 718 | 938 |
| 51057766837 (gate/b19bb8dc5) | path hash | 763 | 645 | 809 | 428 | 809 |
| 51061987015 (t-pt28-minor) | path hash | 622 | 457 | 831 | 429 | 831 |
| 51063363919 (gate/91e61afe4) | path hash | 754 | 504 | 1,178 | 715 | 1,178 |
| 51070413039 (t-1396-shards) | recorded duration | 568 | 521 | 602 | 503 | 602 |
| 51074751564 (t-1396-shards, master 0f59f3605 merged) | recorded duration | 516 | 694 | 534 | 497 | 694 |

The six runs before averaged 975 s (16 minutes) for the slowest job, never under 809 s; the two runs after, 602 and 694 s (10 and 11.5 minutes). Each shard now carries 1,095 to 1,534 s of test time (shard 3 carried 1,627 to 2,547 s before). The 694 s is runner speed, not the split: shard 2's files ran at 1.18 × their recorded median that run, the other three at 0.79 to 0.90 ×. The same files and tests run as before: 51070413039 had master 91e61afe4's 1,282 files and 7,613 tests plus this task's 1 file and 4 tests; 51074751564 adds the 3 files and 9 tests of T-1391 to T-1393 from master 0f59f3605, which the table does not hold yet and count as short.

## Progress

- 2026-12-22: done. Sequencer, table, refresh script, test (`test/unit/t1396-duration-sequencer.test.ts`), tooling.md § CI; local gates green; ci.yml 51070413039 and 51074751564 green (e2e 64 passed each).
