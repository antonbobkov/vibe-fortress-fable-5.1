# T-843 — A blocked job's retry searches from a stand tile no one can reach

**Source:** [T-831](../archive/tasks/T-831-sealed-vaults.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

A blocked job's retry looks for its inputs and its tool from its first stand tile in index order (`retryOrigin` in `src/systems/jobs/board.ts`, 11 § Blocked jobs). For an `adjacent` job that tile can lie in a region no worker can reach: the sealed chamber of a vault beside its wardstone face (T-831 met it), or the floor of a cavern not yet breached beside the wall being dug. A search from there finds nothing, so a job blocked `missing_input`, or `no_tool` while no worker holds the tool, stays blocked although what it needs lies in reach of the workers. T-831 searched from every stand tile for a job that names its tool's material; the ordinary retry still uses the first.

## What to do

- Search from the first stand tile that shares a label with a worker who has the job's labor (or from each until one finds it), for every blocked job's retry and for `jobs.unfoundInput`.
- A unit test: a dig beside an unbreached cavern floor, no worker holding a pick, a free pick in the hall: the job unblocks.
- This changes when blocked jobs reopen, so it gets a paired sweep and the instrument.
