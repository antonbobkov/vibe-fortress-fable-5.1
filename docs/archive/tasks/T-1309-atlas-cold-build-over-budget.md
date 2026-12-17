# T-1309 — The release build's cold atlas build runs over its 1,500 ms budget on Measure

**Closed:** 2026-12-17, in d2b4d091e.

**Source:** T-1287 (seen while measuring frame times) · **Size:** S · **Needs:** nothing · **Status:** open

## Why

The Measure suite (graphics) failed on master 5c62b1533 itself (run 50003526447) on one test only, `test/perf/atlas-build.spec.ts` "T-978 the atlas build in the release build, cold": three fresh pages took 1,698, 1,609 and 1,366 ms against `ATLAS_BUILD_BUDGET_MS` = 1,500 (the test takes the middle one). The same run's dev-server cold build was 1,441 ms. The t-look-3 branch measured 1,581 ms in run 50003565246. Every frame test passed in both runs. The browser test has no runner-probe scaling, unlike the Node build (T-1202), so a slow runner or the art that has grown since T-978 can push the cold build over.

## What to do

Find whether the art has grown past the budget (by batch, `atlas-build.spec.ts` "by art batch") or the runner varies. Then either make the cold build cheaper, or scale the browser budget by the runner probe as T-1202 does for Node, and record the choice in performance-budget.md § Rendering budget.

## Spec

docs/01-architecture/performance-budget.md § Rendering budget.

## Tests

The Measure suite (graphics) green on master three runs in a row.

## Findings

The art has grown, not the runner: the workshops alone were 497 ms of the 1,043 ms warm build in Chromium (run 50003526447, by batch), 870 ms of 2,036 ms cold in Node. A profile of the Node build (both builds, about 3.9 s) put 1.68 s in the workshops' `drawPiece`, and timing `drawLayers` by key split it evenly between the pieces (`building:`, 307 ms a build) and their relit mirrors (278 ms): every workshop piece reads its side faces' light, so the atlas drew each a second time with the lights swapped (graphical-mode.md § The sprite atlas). No other sprite family has relit mirrors.

## Decision

Make the build cheaper; the budget stays (the pictures and the 1.5 s are both right).

- A workshop piece makes its relit mirror in the same pass: each side-face pixel is shaded in both lights (`litSwapped`), written to the piece's fill and to a twin of it, and the piece's composite records the mirror's pixel writes; the atlas's next call, the mirror of that frame, replays them. A mirror asked for out of order is drawn afresh. The replayed layers equal the fresh ones byte for byte (test), and every page of the atlas is unchanged.
- `drawBox` tests each row only in the columns a face can lie in (a pixel's slack each way), with its face numbers flat; a piece's scratch rasters are made once and cleared only where written; `shade` at full light, `Raster.set`'s blend and `LayeredRaster.set` with no upper layers skip work that changed nothing.

## Progress

- Done. Test `test/unit/render/sprites/t1309-atlas-build-cost.test.ts`: the new `drawBox` calls its shader for the same pixels in the same order and sets the same bytes as the old one on 400 hashed boxes; a forge's relit mirrors replayed equal those drawn afresh, every layer. The atlas's pages are unchanged (hash of all pages in Node the same before and after); the render goldens are unchanged.
- Measure `graphics`, release build cold, three fresh pages (budget 1,500 ms). Before (master `5c62b153`, run 50003526447, AMD EPYC 7763): 1,698, 1,609, 1,366 ms; master `aa196863` (run 50021517003, AMD EPYC 9V74, a faster runner kind): 1,187, 1,264, 1,269. After (`3e143ca4`): run 50021384692 (EPYC 7763) 1,281, 1,162, 1,153; run 50025328622 (EPYC 7763) 1,261, 1,192, 1,146; run 50025264156 (Intel Xeon 8370C, the slowest probe) 1,348, 1,344, 1,385. Dev server warm, workshops batch: 497 of 1,043 ms before, 293 of 972 and 365 of 926 after. Node build, cold / warm: 2,190 / 1,544 before, 1,884 / 1,221 after.
- The budget stays: 1.5 s is the owner's figure and the build fits it on every runner kind seen. Headroom on the Xeon kind is about 10%: follow-up T-NEW atlas-browser-headroom.
