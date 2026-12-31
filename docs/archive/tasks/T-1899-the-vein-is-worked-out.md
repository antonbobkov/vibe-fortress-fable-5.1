# T-1899 — A vein is worked out, and the hall is not told

**Closed:** 2026-12-31.

**Source:** [play-test 69](../../../reports/audits/2026-12-31-playtest-69.md), trouble 2 · **Kind:** proposal · **Severity:** medium · **Size:** S · **Needs:** — · **Status:** done

The first iron was the best thread of the year: a miner's word on Spring 8, the vein on Spring 19, the first bar on Summer 3, the first spear on Summer 11. By Autumn 15 the 25 bars were used up. Nothing said that the vein was at its end. The smelter's order stood at "waiting for limonite ore (0)" for the rest of the year, which reads as if ore were on its way.

After that the search was blind again. I dug 30 tiles on one level and 25 on another and found nothing. The miner's silence does mean something, that there is no ore within some ten tiles, but only the first hint says so, and it had come and gone in summer.

**Proposed:**

1. A note when the last tile of an ore that the hall has seen is dug and the hall knows of no other ore of that metal: "That was the last of the limonite we know of." With the way to look for more, as `hint_ore` has it.
2. The order's line then reads "no limonite known: dig for more" in place of "waiting for limonite ore (0)".

**Check:** a unit test: two tiles of limonite seen, both dug: one note, on the second; with a third tile seen elsewhere, none.

**Decided:** both proposals, by the orchestrator, with the words "That was the last limonite we know of. Dig to look for more."

## What was done

- The note comes when a miner digs an ore and the hall then knows of no ore of the same metal: none seen in rock or in a boulder, and none told of by a miner (`src/ui/known-ore.ts`; rule in 03 § Discovery, The last of an ore). It leads to the tile. Not for gems, bone, deepsilver or star iron, and not for a lone boulder on open ground.
- The order's line reads "no limonite known: dig for more" while none of that ore lies on the map and none is known in the rock. The order's own text says so too.
- It is read from the map by the UI: no state, no change to the world.

**Tests:** `test/unit/ui/t1899-the-last-of-an-ore.test.ts` (each part taken out fails one).
**Seen** in the browser, in the hall of play-test 69: after its last tiles were dug the note came, and with the ore gone the order said to dig.

**Found on the way:** in that hall the vein was not worked out. On Autumn 20 nine tiles of limonite stood seen one level up, on z26, and a boulder on z29. So neither the note nor the new line would have come there: the order still says "waiting for limonite ore (0)". A line that names the nearest ore seen and not marked would have helped that player. It is not built; it needs a decision.
