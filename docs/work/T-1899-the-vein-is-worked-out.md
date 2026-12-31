# T-1899 — A vein is worked out, and the hall is not told

**Source:** [play-test 69](../../reports/audits/2026-12-31-playtest-69.md), trouble 2 · **Kind:** proposal · **Severity:** medium · **Size:** S · **Needs:** the owner's word on the words · **Status:** open

The first iron was the best thread of the year: a miner's word on Spring 8, the vein on Spring 19, the first bar on Summer 3, the first spear on Summer 11. By Autumn 15 the 25 bars were used up. Nothing said that the vein was at its end. The smelter's order stood at "waiting for limonite ore (0)" for the rest of the year, which reads as if ore were on its way.

After that the search was blind again. I dug 30 tiles on one level and 25 on another and found nothing. The miner's silence does mean something, that there is no ore within some ten tiles, but only the first hint says so, and it had come and gone in summer.

**Proposed:**

1. A note when the last tile of an ore that the hall has seen is dug and the hall knows of no other ore of that metal: "That was the last of the limonite we know of." With the way to look for more, as `hint_ore` has it.
2. The order's line then reads "no limonite known: dig for more" in place of "waiting for limonite ore (0)".

**Check:** a unit test: two tiles of limonite seen, both dug: one note, on the second; with a third tile seen elsewhere, none.
