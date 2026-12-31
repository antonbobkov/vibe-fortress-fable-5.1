# T-1900 — A change of level shows one level, as it is now

**Closed:** 2026-12-31.

**Source:** [play-test 68](../../../reports/audits/2026-12-30-playtest-68.md): for a third of a second after a change of level in graphics, half the map still shows an old picture · **Kind:** a fault of drawing · **Severity:** medium · **Size:** M · **Status:** done (2026-12-31)

## Done when

A change of level or a jump shows one level or the other, whole and as it is now, never parts of two pictures; the light does not flicker; a usual frame is no slower.

## Progress

The report is [changing level](../../../reports/audits/2026-12-31-changing-level.md). The rules are in [23](../../02-systems/23-rendering.md) § Graphical mode, Performance.

- **The cause:** a level seen before was shown from its kept layers, however old, and those were built again four a frame after it was shown. The view last drawn is now held until they are built.
- **A jump** (the centre moves more than `ISO_JUMP_TILES` in a frame) with a change of level is drawn at once, whole. On the same level, what it brings into view is.
- **To win the time back,** a held view builds by the clock alone (`ISO_HELD_BUILD_MS`), and a frame that builds none has that time for drawing too.
- **Measured** in the old hall with a graphics card, the middle of 14 changes: shown at 228 ms and right at 923 before, shown and right at 245 after. A usual frame is unchanged as far as could be measured.

**Tests:** `t1900-level-switch` (six; five fail on the old code, the sixth holds what was right already), `t1051-moving-kept` (two expectations changed with the rule, both fail on the old code).

**Gates:** CI run 52955339970, green; e2e: 70 passed.
