# T-880 — A plant job stays blocked unreachable beside its tile on three-years-p4-4 (master)

**Source:** [T-875](../archive/tasks/T-875-cave-strip-zone-rejected.md)'s paired sweep: base run 47065842145 at master `d99ec031` (branch `t872-base`) and change run 47069156647, job `sweep (p4-4, 100)`, the same on both sides · **Size:** S · **Needs:** — · **Status:** open

## Why

The T-176 invariants fail at the end of `three-years-p4-4` at shift 100, on master and with T-875 alike (T-875 moved no timeline):

`job.unreachable-anchor-beside (plant) from tick 354000: job 9369 plant blocked unreachable for 1900 ticks (failedWalk false, workTile at), target tile 71595`

A plant job whose tile has a reachable neighbour is held `unreachable` for over 1,900 ticks.

## What to do

- Play the seed-shift on GitHub to tick 354,000 and find what holds the job (the tile's plot, a wall or door built beside it, a stale reachability answer). Fix the job's reach, or the invariant if the wait is designed.
