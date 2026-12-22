# T-1367 — The played fixture keeps a bandaging for a dwarf long gone, holding the wagon's cloth

**Closed:** 2026-12-22, in 529a14eb9.

**Source:** T-1364 (its screenshots) · **Size:** S · **Needs:** — · **Status:** open

## Why

`test/fixtures/played-fortress.deepholm` loads with a `stop_bleeding:16777287` job whose patient is not alive. The job holds all five of the wagon's linen as its reserved input, so in any scene built on the fixture no cloth is to be had: a new bleeding there is blocked for a missing input and reads as "no bandage or cloth", though five lie in the wagon. The T-1364 screenshot script cancelled the job by hand (`CancelJob`).

The job board cancels a job whose target entity is destroyed (`board.ts`, `onDestroy`, `target_gone`) and rebuilds that index on load, so on today's code this should not happen; the fixture was likely saved by older code. Check that, and either cancel such jobs on load (a job whose entity target is gone) or re-save the fixture, with the goldens it feeds kept or explained.

## Spec

- `docs/02-systems/17-health-and-medicine.md` § Treatment; `docs/02-systems/11-jobs-and-labor.md` (`target_gone`).

## Decision

The fixture was saved by older code: it is the M6 gate's save (529b7f153, 2026-09-27), and a job's cancellation when its entity target is destroyed came with T-172 (a141d4cf0, 2026-10-09). It holds two such jobs, `stop_bleeding:16777287` (open, the five linen reserved) and `stop_bleeding:16777288` (blocked), animal bandagings (`animal_care`) of animals that are gone.

Cancel on load rather than re-save the fixture: re-saving would move every golden and perf reference the fixture feeds, and any player's save from before T-172 has the same ghost. The board notes, as it deserializes, each job whose entity, building or zone target is not alive, and its first tick cancels them `target_gone` through the ordinary `cancel` (reservations released, worker freed, `JobCancelled`), before producers run or workers are assigned. Not in `deserialize` itself: events emitted there are overwritten when the saved queues are restored, and 22's walks are restored after 11, so a claimed job's worker could not be stopped cleanly. The list is derived on load and never saved; a save made by today's code has no such job, so saves and loads keep their hashes. A paused, just-loaded old save still lists the ghost job until the first tick.

## Progress

- [x] Fix in `JobBoard.deserialize` / `tick` (`goneOnLoad`).
- [x] Spec: 11 § The job record (the target_gone paragraph).
- [x] Test: `test/unit/jobs/t1367-loaded-job-target-gone.test.ts` (fails without the fix).
- [x] Render goldens and world hashes unchanged locally (the screens built on the fixture do not tick).
- [x] Paired sweep 51021185690 (with T-1369): pass, 0 of 80 timelines moved (no sweep fortress loads an old save).
- [x] CI 51029191132 green (7600 unit tests, e2e 64 passed).
