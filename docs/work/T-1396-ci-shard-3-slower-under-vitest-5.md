# T-1396 — ci.yml's unit shard 3 ran 20 minutes under Vitest 5, against 12 under Vitest 2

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
