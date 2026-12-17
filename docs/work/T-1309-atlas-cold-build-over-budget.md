# T-1309 — The release build's cold atlas build runs over its 1,500 ms budget on Measure

**Source:** T-1287 (seen while measuring frame times) · **Size:** S · **Needs:** nothing · **Status:** open

## Why

The Measure suite (graphics) failed on master 5c62b1533 itself (run 50003526447) on one test only, `test/perf/atlas-build.spec.ts` "T-978 the atlas build in the release build, cold": three fresh pages took 1,698, 1,609 and 1,366 ms against `ATLAS_BUILD_BUDGET_MS` = 1,500 (the test takes the middle one). The same run's dev-server cold build was 1,441 ms. The t-look-3 branch measured 1,581 ms in run 50003565246. Every frame test passed in both runs. The browser test has no runner-probe scaling, unlike the Node build (T-1202), so a slow runner or the art that has grown since T-978 can push the cold build over.

## What to do

Find whether the art has grown past the budget (by batch, `atlas-build.spec.ts` "by art batch") or the runner varies. Then either make the cold build cheaper, or scale the browser budget by the runner probe as T-1202 does for Node, and record the choice in performance-budget.md § Rendering budget.

## Spec

docs/01-architecture/performance-budget.md § Rendering budget.

## Tests

The Measure suite (graphics) green on master three runs in a row.
