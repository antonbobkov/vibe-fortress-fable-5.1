# T-864 — A haul to a stockpile stands blocked unreachable for 2,200 ticks on p2-5

**Source:** [T-844](../archive/tasks/T-844-stalled-gate-swap.md)'s paired sweep on master 6b871bb1 (run 46773045487, job `sweep (p2-5, 0)`) · **Size:** S · **Needs:** — · **Status:** open

## Why

On `three-years-p2-5` at shift 0, with T-844 and T-846 merged, T-176's invariant fails:

`job.unreachable-anchor-beside (haul_to_stockpile) from tick 206400: job 4786 haul_to_stockpile blocked unreachable for 2200 ticks (failedWalk false, workTile 76347), target entity 184550205`

The base sweep on 5fddca1c ran this seed-shift clean. T-844 moves 25 of 28 peril-2 timelines (the test player swaps its gate doors sooner), so this is most likely an existing fault that a new timeline reaches, not T-844's own. The name says the job's anchor stands beside an unreachable spot, and `failedWalk false` says no walk was tried. Candidates:
- the item lies in a pocket that a locked door, a forbidden area (T-859 changed how inputs behind forbidden tiles are found) or a wall closes off;
- the job is retried as blocked without being given back.

## What to do

- Trace `three-years-p2-5` at shift 0 on GitHub, from tick 204000 to 206400. Record where the item lies, the stockpile, the doors and forbidden tiles between them, and the job's claims, blocks and retries.
- Fix the cause (jobs and hauling, 11 and 13) or, if the item really can't be reached, have the job give it up the way the spec says. Add a unit test.
- If it changes a timeline, run a paired sweep with base 46659523366.
