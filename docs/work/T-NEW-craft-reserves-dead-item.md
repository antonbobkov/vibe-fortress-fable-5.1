# T-NEW — A craft job keeps reserving an item that no longer exists

**Source:** T-1363 (master sweep run 50281584207 at 94aa3033f, job `sweep (p2-4, 100)`) · **Size:** S · **Needs:** trace · **Status:** open

## Why

`three-years-p2-4` at shift 100 fails the T-176 invariants on master:

- `job.reserved-item-missing (craft) from tick 339600: job 23021 craft reserves 251659389, not a living item`
- `job.delivered-item-missing (craft) from tick 339600: job 23021 craft state open delivered 251659389, not a living item`

So a craft job that is back to `open` still lists an item as reserved and delivered after that item is gone. It may have been eaten, burnt, spoiled, taken by a thief or used by another job. 11 says every job drops a destroyed item from its reserved and delivered lists on `ItemDestroyed`, so either the item left the world without that event (an `ItemMerged`?), or the job missed it. T-687 fixed a similar leak for seeds (`test/unit/jobs/t687-lapsed-delivered-seed.test.ts`).

## What to do

- Rerun `three-years-p2-4` at shift 100 on master to tick 339600 and find which event destroyed item 251659389, and which input of job 23021 it filled.
- Make that destruction path release the item from the job, as T-687 did for seeds. Add a unit test that fails without the fix.
