# T-843 — A blocked job's retry searches from a stand tile no one can reach

**Closed:** 2026-11-30, in a06af5c3..8b2e246e.

**Source:** [T-831](T-831-sealed-vaults.md) · **Size:** S · **Needs:** — · **Status:** open

## Why

A blocked job's retry looks for its inputs and its tool from its first stand tile in index order (`retryOrigin` in `src/systems/jobs/board.ts`, 11 § Blocked jobs). For an `adjacent` job that tile can lie in a region no worker can reach: the sealed chamber of a vault beside its wardstone face (T-831 met it), or the floor of a cavern not yet breached beside the wall being dug. A search from there finds nothing, so a job blocked `missing_input`, or `no_tool` while no worker holds the tool, stays blocked although what it needs lies in reach of the workers. T-831 searched from every stand tile for a job that names its tool's material; the ordinary retry still uses the first.

## What to do

- Search from the first stand tile that shares a label with a worker who has the job's labor (or from each until one finds it), for every blocked job's retry and for `jobs.unfoundInput`.
- A unit test: a dig beside an unbreached cavern floor, no worker holding a pick, a free pick in the hall: the job unblocks.
- This changes when blocked jobs reopen, so it gets a paired sweep and the instrument.

## Decisions made in the work

- **The first reached stand tile, not each in turn.** The retry origin is the job's first stand tile in index order that shares a walker label, and the pocket of the forbidden set, with a worker who has the job's labor; with none, its first stand tile as before, and with no stand tile its anchor. One search per input, as before, so a retry costs what it did.
- **A job whose labor its producer decides (`build`, labor 0) counts every worker,** as `openProblem` already lets such a job through.
- **The tool of a named material uses the same origin.** T-831's search from every stand tile is gone: it could unblock a job for a deepsilver pick that lay where no worker reaches, only for the claim to block it again.

## Measurements

- **Unit** (`test/unit/jobs/t843-retry-origin.test.ts`): the dig beside an unbreached cavern floor, no pick held, unblocks when a pick is laid in the hall and is dug; on the base the job stays blocked.
- **Paired sweep** against a base sweep at `cdb29e67` (run 46556953802, temporary branch `t843-base`): at `a06af5c3` (run 46556957619) **0 of 80 timelines moved**, deaths and living equal in every seed-shift, `pass`. Both sweeps' absolute verdicts read `blocked` on dwarf deaths (186.5 against the reference's bound of 170.5): the base's own figure, which T-835's new reference addresses.
- **Instrument** (run 46556961270, `a06af5c3`): **pass**, pooled median 13, worst 9.25, second-worst 11, living 154.75, wildlife-free 9.88, none extinct, no starved year.
- **CI** (run 46556966031): `npm test` and e2e (47 passed) green.
