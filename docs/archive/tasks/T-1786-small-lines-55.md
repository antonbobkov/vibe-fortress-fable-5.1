# T-1786 — Small lines from play-test 55

**Closed:** 2026-12-26.

**Source:** [play-test 55](../../../reports/audits/2026-12-26-playtest-55.md), finding 6 · **Kind:** small · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

1. **A fishing zone on a cavern lake sends you the wrong way.** On z17, over the water: "none of the 30 tiles qualify (a bank facing deep, open water). The ground here is a level down, on z16: press [<]." On z16: none qualify either. The bank is on z17, beside the box. `groundBelowBox` (`src/ui/screens/fortress.ts`) does not see that the ground below is a lake's bed. Pick: over water it says "Mark the bank, not the water."
2. **The depth of the first cavern is not told.** "2: sealed, its floor some 7 levels under the last" is excellent. "1: sealed" is all there is for the first, and that is the one a new player looks for. I dug a tunnel of 24 tiles past it. Pick: "1: sealed, its floor some 12 levels under the grass".
3. **A site without water sends you to a cavern lake**, on the map page, and later nothing speaks of it. When the cavern is struck in such a place, one more sentence: "And water, as much as we want."

## Decision

As picked, all three. The depth of the first cavern is told from the grass at the hearth.
