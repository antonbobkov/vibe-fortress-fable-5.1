# T-1909 — An order waits for ore that the hall has seen, and does not say where

**Closed:** 2026-12-31.

**Source:** [play-test 69](../../../reports/audits/2026-12-31-playtest-69.md), and [T-1899](T-1899-the-vein-is-worked-out.md), *Found on the way* · **Kind:** proposal · **Severity:** medium · **Size:** S · **Needs:** — · **Status:** done 2026-12-31

An order read "waiting for limonite ore (0)" for a year while nine tiles of limonite stood seen one level up, unmarked. The player dug 55 tiles of blind tunnel after it.

**Decided** (the orchestrator): the order says where: "limonite seen on level 26: designate it", and a key goes there. The nearest that digging can reach; nothing when some is marked already.

## What was done

- The order's line reads "limonite seen on level 26: designate it". The selected order's text names the tile: "There is limonite at (16,19,z26): designate it with Dig [d]." `[Enter] go to the limonite` under it centers the map there. The rule is in 03 § Discovery, Ore seen and not marked; `src/ui/known-ore.ts`.
- The nearest is the one with the fewest tiles to dig between it and the ground the dwarves walk on. Built walls, open air and water are not dug through.
- Once some of it is marked, or a piece lies on the map, the order says what it said before.
- No state, no change to the world.

**Cost:** the map is looked over for all ores at once, once a game hour while such an order is shown: 5 to 6 ms (15 ms the first time after a load). The search for the nearest, once a day: 0.2 to 3 ms. In between a frame pays some thousandths of a millisecond. Measured on this desktop in four played halls of Years 2 to 12.

**Tests:** `test/unit/ui/ore-seen-not-marked.test.ts`.
