# T-1202 — The Node atlas build fails its budget on slow runners

**Closed:** 2026-12-14, in 578e4f11.

**Source:** T-1160 (measure runs 49236645861 and 49249750430 failed on it, the frame checks all passing) · **Size:** S · **Needs:** — · **Status:** done

## Why

`measure.yml suite=graphics` runs `test/perf/atlas_build.test.ts` in Node, which fails when the warm build is over `ATLAS_BUILD_BUDGET_MS` (1500 ms, `test/perf/atlas-build.ts`). On GitHub the same code reads in three bands by runner: about 850, 1200 and 1500 ms warm. Master's run 49147743852 read 1537.1 ms; T-1160's 49236645861 1546.8 and 49249750430 1559.0, while its 49240338142 read 900.1 on the same art. The art changed nothing between them, so the check fails one run in four or five on runner speed alone, and the job stops there with its frame report already written.

## What to do

- Make the check tell a slower runner from a slower build: for example time a fixed piece of work in the same process and budget the build against it, or take the budget per runner band, or warn above 1500 ms and fail only well above the slowest band (say 2000 ms).
- Keep the browser half's budget (`atlas-build.spec.ts`) as it is unless it shows the same.

## Tests

Five measure runs on master's art in a row all pass the atlas check, and an art batch made twice as slow still fails it.

## Progress

Done (branch `t1161-newday`). The Node check now holds the warm build to a budget scaled by the runner's speed, timed in the same process: `test/perf/runner-probe.ts` times a fixed piece of work (small objects made and filed by string keys, the least of seven runs) before and after the builds, and `atlasBuildBudget` (`test/perf/atlas-build.ts`) allows 1,500 ms on a runner whose probe takes `ATLAS_PROBE_REFERENCE_MS` (75 ms), scaled up in proportion on a slower one and never below 1,500 ms. The browser half's budget is unchanged. `ATLAS_BUILD_REPEAT=2` makes each build twice, as an art batch twice as slow.

Choosing the probe: a raster probe (sprites drawn and blended) tracked the build badly, the build taking 10.4 to 17.5 times it by kind of runner. Eight runs with four kinds of work (raster, integer, allocation, float; runs up to 49281744739) on GitHub's runner kinds (AMD EPYC 7763, 9V45, 9V74; Intel Xeon 6973P-C, 6975P-C, Platinum 8370C, 8573C) showed allocation tracking it best, 49 to 60 times.

Measure runs on master's art (`measure.yml suite=perf file=test/perf/atlas_build.test.ts`), all passing:

| Run | Runner | Probe | Warm build | Budget | Build in probes |
|---|---|---|---|---|---|
| 49283670715 | EPYC 7763 | 114.8 ms | 1,542.6 ms | 2,295 ms | 13.4 |
| 49283683684 | EPYC 9V74 | 96.4 | 1,190.0 | 1,928 | 12.3 |
| 49283690637 | EPYC 9V45 | 60.8 | 915.0 | 1,500 | 15.1 |
| 49283699006 | EPYC 9V74 | 94.8 | 1,203.6 | 1,896 | 12.7 |
| 49283708086 | Xeon Platinum 8573C | 81.8 | 1,207.9 | 1,637 | 14.8 |
| 49283715280 | Xeon Platinum 8370C | 113.3 | 1,579.2 | 2,265 | 13.9 |
| 49283722197 | EPYC 9V45 | 60.9 | 905.0 | 1,500 | 14.9 |
| 49283729594 | EPYC 9V45 | 60.0 | 844.3 | 1,500 | 14.1 |

Two of them (1,542.6 and 1,579.2 ms) would have failed the plain 1,500 ms budget. The build is 20 probes at the budget; master's art measures 12.3 to 15.1.

An art batch twice as slow (`ATLAS_BUILD_REPEAT=2`) fails: run 49284432843 (EPYC 7763, the slowest kind) 3,028.7 ms against 2,387 (25.4 probes), run 49284440646 (EPYC 9V45) 1,704.6 ms against 1,500 (27.1 probes).

Tests: `test/unit/t1202-atlas-budget.test.ts` (the budget at the reference probe, its floor and scaling; the measured pairs above pass and doubled fail; the probe's work gives the same sum every time). `docs/process/testing-strategy.md` describes the check.
