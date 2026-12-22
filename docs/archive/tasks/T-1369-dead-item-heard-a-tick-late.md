# T-1369 — Jobs hear of an item destroyed in the dispatch a tick late

**Closed:** 2026-12-22, in 529a14eb9.

**Source:** [T-1366](T-1366-craft-job-holds-dead-item.md) (trace run 50310238300) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1366's trace of `three-years-p2-4` at shift 100 found that an item 13 destroys while it handles an event (`ThiefEscaped` destroys escaped loot as `stolen`; `ItemMelted` and the other handlers in `src/systems/items/index.ts` do the same) emits its `ItemDestroyed` during step 4 of the tick (the dispatch), so it waits for the next tick's dispatch (`src/core/world.ts` `step`). For that one tick every job that lists the item keeps a dead id: the daily invariant check falls on it when the destruction lands on the day's last tick (as T-1366's did, `job.reserved-item-missing` and `job.delivered-item-missing` at t339600), and the next tick's system phase can run the job's steps with the dead id in its lists (whether `revalidateDelivered` then tries to reserve it again is to be checked). T-1366 removed the path the sweep met (a job's input taken by a thief now leaves the job when it is picked up), but any other input destroyed in the dispatch still opens the gap.

## What to do

Decide how a job lets go of an item destroyed in the dispatch in the same tick: 11 handling the destruction at once (through the jobs API, as `itemTaken` does, or by 13 calling it from `items.destroy`), or the board's steps passing over ids that no longer live. Check that world hashes and the sweep do not move, or record why they do. A unit test: an input of an open craft job melted in a dispatch leaves no `job.*` invariant finding on that tick.

## Done

No job lists a dead item at the end of any tick; the test fails without the change.

## Decision

11 handles the destruction at once, called by 13: `items.destroy` calls `jobs.itemDestroyed(itemId)` (a new optional `JobsApi` method, wired through 13's `ItemHost.destroyed`) after it emits `ItemDestroyed`. Every job that lists the id lets it go in that call, as the `ItemDestroyed` handler does, and is marked `inputsInvalidated`; whatever phase of the tick the destruction falls in, no job lists the dead id at the tick's end. Chosen over "the board's steps pass over dead ids" because that leaves the dead id in the lists until the next step, which the end-of-tick invariant check still finds, and over a sweep at 11's tick for the same reason.

- **The exception:** a job in state `completing` keeps its lists in that call. Its producer consumes its inputs and may read them afterwards (07's planting reads whether a fertilizer was delivered after consuming it), and the job leaves the board in the same step. The board's target-gone listener makes the same exception for a completing job.
- **`ItemDestroyed` stays** as it was: at its dispatch it removes any id still listed (a destruction that bypasses 13's API, in tests) and wakes the jobs blocked `missing_input`. The synchronous call does not trigger the wake, so a blocked job retries on the same tick as before.
- **Merges** are not changed: `items.merge` is called only from 13's hauling, at a haul's end in the system phase, so its `ItemMerged` is heard in the same tick's dispatch.
- **Checked:** with the dead id still listed, `revalidateDelivered` does not reserve it again (`reservedFor` of a dead item is -1, so it is spliced out and the job refetches); the gap was the end-of-tick invariant and the steps of the next system phase.

## Progress

- [x] Fix: `JobBoard.itemDestroyed`, `ItemHost.destroyed`, `JobsApi.itemDestroyed`.
- [x] Spec: 11 § Job steps and § Interfaces (the jobs API), 13 § Interfaces (`destroy`), module-interfaces.md.
- [x] Test: `test/unit/jobs/t1369-dead-item-heard-at-once.test.ts` (fails without the fix: the melted stone stays delivered on its tick).
- [x] World hashes and render goldens unchanged locally.
- [x] Paired sweep 51021185690 (with T-1367, on 8221f4b96) against base 50994704603: **paired verdict pass**, 0 of 80 timelines moved, pooled 1222.25 living / 107.5 deaths on both, no invariant findings. The gap was real but the sweep never met it (no dispatch-destroyed job input fell on a day's last tick).
- [x] CI 51029191132 green on the merged code (7600 unit tests, e2e 64 passed).
