# T-1369 — Jobs hear of an item destroyed in the dispatch a tick late

**Source:** [T-1366](../archive/tasks/T-1366-craft-job-holds-dead-item.md) (trace run 50310238300) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1366's trace of `three-years-p2-4` at shift 100 found that an item 13 destroys while it handles an event (`ThiefEscaped` destroys escaped loot as `stolen`; `ItemMelted` and the other handlers in `src/systems/items/index.ts` do the same) emits its `ItemDestroyed` during step 4 of the tick (the dispatch), so it waits for the next tick's dispatch (`src/core/world.ts` `step`). For that one tick every job that lists the item keeps a dead id: the daily invariant check falls on it when the destruction lands on the day's last tick (as T-1366's did, `job.reserved-item-missing` and `job.delivered-item-missing` at t339600), and the next tick's system phase can run the job's steps with the dead id in its lists (whether `revalidateDelivered` then tries to reserve it again is to be checked). T-1366 removed the path the sweep met (a job's input taken by a thief now leaves the job when it is picked up), but any other input destroyed in the dispatch still opens the gap.

## What to do

Decide how a job lets go of an item destroyed in the dispatch in the same tick: 11 handling the destruction at once (through the jobs API, as `itemTaken` does, or by 13 calling it from `items.destroy`), or the board's steps passing over ids that no longer live. Check that world hashes and the sweep do not move, or record why they do. A unit test: an input of an open craft job melted in a dispatch leaves no `job.*` invariant finding on that tick.

## Done

No job lists a dead item at the end of any tick; the test fails without the change.
