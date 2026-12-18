# T-NEW — A craft job keeps an input that is no longer an item (p2-4 at shift 100)

**Source:** T-1364 (its base sweep) · **Size:** S · **Needs:** trace · **Status:** open

## Why

The base sweep of T-1364, master at 94aa3033f with default settings (run 50281584207), failed one seed job, `sweep (p2-4, 100)`, on the T-176 invariants:

- `job.reserved-item-missing (craft) from tick 339600: job 23021 craft reserves 251659389, not a living item`
- `job.delivered-item-missing (craft) from tick 339600: job 23021 craft state open delivered 251659389, not a living item`

A craft job, open, still names an input already delivered and since gone (eaten, merged, used by another job or destroyed). It may never finish, or it may hold a workshop. T-1364's change moved that timeline, and its sweep (run 50285968725) passed every seed job, so the seed no longer shows it there.

## What to do

- Trace `three-years-p2-4` at `THREE_YEARS_SHIFT=100` on master at 94aa3033f around tick 339600 (day 283): what job 23021 makes, at which workshop, and what ends item 251659389 while it lies delivered.
- Fix the path that removes a delivered input without cancelling or releasing its job.

## Spec

- `docs/02-systems/11-jobs-and-labor.md` (reservations and delivery); the invariants in `docs/process/testing-strategy.md` (T-176).
