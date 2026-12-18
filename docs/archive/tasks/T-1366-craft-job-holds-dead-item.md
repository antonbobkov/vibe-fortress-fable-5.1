# T-1366 — A craft job holds an item that no longer lives (three-years-p2-4, shift 100)

**Closed:** 2026-12-18, in 663201961.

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

## Progress

- [x] **Cause.** Trace run 50310238300 on 72d48b9be (`THREE_YEARS_WATCH`, and `EntityStore.destroy` patched to print its stack): job 23021 (`craft` at a forge) delivered three steel bars (251659389) at t330177 and went back to `open` when the Gloam raid of day 277 sent its smith to shelter, the bars kept reserved and delivered as a workshop's inputs are. A raider took them as loot (`pickUpLoot`, 18) by t334000; nothing told the job, which held them in the raider's hands for 5,600 ticks (a crafter back at work would have worked them out of the raider's hands). At t339599 the raider left the map; 13 destroys escaped loot as `stolen` while it handles `ThiefEscaped`, so its `ItemDestroyed` reached 11 a tick later, and the day's invariant check fell on that tick (t339600). Base 50117495190's p2-4 at 100 passed; its failure was p2-5 at 100, another assertion.
- [x] **Fix.** `JobBoard.itemTaken(itemId)` (`jobs.itemTaken`, optional on `JobsApi`): every job that lists the item as an input lets it go as on `ItemDestroyed` and releases its reservation; 18's `pickUpLoot` calls it for a reserved item. 11 § Job steps and Interfaces, 18 (the loot paragraph), module-interfaces.md say so. Readable: the job fetches other bars, and the theft line names what the thief escaped with.
- [x] **Unit test.** `test/unit/jobs/t1366-thief-takes-craft-input.test.ts`: the job lets a stolen stone go at the pickup and no `job.*` finding on the tick the stone ends; a crafter back at work while a knocked-out thief holds the stone makes the item with another (both fail without the fix).
- [x] **Follow-up.** The one-tick gap for any item destroyed in the dispatch: [T-1369-dead-item-heard-a-tick-late.md](../../work/T-1369-dead-item-heard-a-tick-late.md).
- [x] **Gates.** CI 50326359283 green (7515 unit tests, e2e 64 passed). Base sweep 50321619929 on 79e1ab2c9 (its p2-4 at 100 passed there too: the timeline has moved since 72d48b9be), change sweep 50326367514 on 4d35920b: Pooled 20 / 7 / 0 / 1230.75 living / 109 deaths / 0.5 / 0 against 1226.5 / 110.75; **Verdict: pass**, no invariant findings, p2-4 at 100 passed. **Paired verdict: pass**: deaths -1.75 (-0.93 noises), living +4.25 (+0.99 noises), 3 of 80 timelines moved (all at peril 4). World hashes and render goldens unchanged.
