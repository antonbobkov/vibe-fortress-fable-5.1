# T-1202 — The Node atlas build fails its budget on slow runners

**Source:** T-1160 (measure runs 49236645861 and 49249750430 failed on it, the frame checks all passing) · **Size:** S · **Needs:** — · **Status:** open

## Why

`measure.yml suite=graphics` runs `test/perf/atlas_build.test.ts` in Node, which fails when the warm build is over `ATLAS_BUILD_BUDGET_MS` (1500 ms, `test/perf/atlas-build.ts`). On GitHub the same code reads in three bands by runner: about 850, 1200 and 1500 ms warm. Master's run 49147743852 read 1537.1 ms; T-1160's 49236645861 1546.8 and 49249750430 1559.0, while its 49240338142 read 900.1 on the same art. The art changed nothing between them, so the check fails one run in four or five on runner speed alone, and the job stops there with its frame report already written.

## What to do

- Make the check tell a slower runner from a slower build: for example time a fixed piece of work in the same process and budget the build against it, or take the budget per runner band, or warn above 1500 ms and fail only well above the slowest band (say 2000 ms).
- Keep the browser half's budget (`atlas-build.spec.ts`) as it is unless it shows the same.

## Tests

Five measure runs on master's art in a row all pass the atlas check, and an art batch made twice as slow still fails it.
