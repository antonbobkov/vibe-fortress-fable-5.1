# T-1499 — [x] on a take-apart job in Jobs does nothing: the job is made again at once

**Closed:** 2026-12-23, in 63d4b7048.

**Source:** review of T-1478 (its Decision, "Not touched") · **Severity:** minor — a building marked by mistake cannot be saved · **Size:** S · **Needs:** nothing · **Status:** done on `t-fix-shelter`

## Why

Reproduced in a test: a bed marked to be taken apart, `[x]` on its job in Jobs, and five ticks later the job is back under a new id. `CancelJob` cancels the job, but the building keeps its `deconstruct` mark, 14's producer makes the job again, and no command takes the mark back.

## Decision

A `deconstruct` job that the player cancels takes the building's mark with it, as a terrain job takes its designation (11 § Cancellation). No new command: any `CancelJob` on the job does it. A job cancelled for another reason is made again as before.

## Spec

11 § Cancellation; `panels.md` § Jobs.

## Tests

`test/unit/ui/t1499-cancel-take-apart.test.ts`.
