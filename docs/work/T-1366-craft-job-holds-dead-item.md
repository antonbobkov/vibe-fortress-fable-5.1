# T-1366 — A craft job holds an item that no longer lives (three-years-p2-4, shift 100)

**Source:** T-1355 (paired sweep 50269022258 against base 50252545570) · **Size:** S · **Needs:** trace · **Status:** open

## Why

The sweep's `three-years-p2-4` at shift 100 fails its invariants on master 72d48b9be (base 50252545570) and on t-herd-3 alike, with the same two lines:

- `job.reserved-item-missing (craft) from tick 339600: job 23021 craft reserves 251659389, not a living item`
- `job.delivered-item-missing (craft) from tick 339600: job 23021 craft state open delivered 251659389, not a living item`

So a craft job, open, keeps a reservation and a delivered input after the item is gone (eaten, burnt, rotted, traded or used by another job?). The other 89 runs of each sweep pass their invariants.

## What to do

- Run `three-years-p2-4` at shift 100 to tick 339600 and look at what ended item 251659389 and what job 23021 did with it on that tick.
- Fix the path that destroys an item without releasing the job that holds it (or the job that does not drop a dead input), with a test that fails without the fix.

## Spec

- `docs/02-systems/11-jobs-and-labor.md` (reservations, delivered inputs); `docs/process/testing-strategy.md` (the three-year seeds' invariants, T-176).
