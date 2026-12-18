# T-1367 — The played fixture keeps a bandaging for a dwarf long gone, holding the wagon's cloth

**Source:** T-1364 (its screenshots) · **Size:** S · **Needs:** — · **Status:** open

## Why

`test/fixtures/played-fortress.deepholm` loads with a `stop_bleeding:16777287` job whose patient is not alive. The job holds all five of the wagon's linen as its reserved input, so in any scene built on the fixture no cloth is to be had: a new bleeding there is blocked for a missing input and reads as "no bandage or cloth", though five lie in the wagon. The T-1364 screenshot script cancelled the job by hand (`CancelJob`).

The job board cancels a job whose target entity is destroyed (`board.ts`, `onDestroy`, `target_gone`) and rebuilds that index on load, so on today's code this should not happen; the fixture was likely saved by older code. Check that, and either cancel such jobs on load (a job whose entity target is gone) or re-save the fixture, with the goldens it feeds kept or explained.

## Spec

- `docs/02-systems/17-health-and-medicine.md` § Treatment; `docs/02-systems/11-jobs-and-labor.md` (`target_gone`).
