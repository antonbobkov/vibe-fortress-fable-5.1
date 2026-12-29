# T-1857 — The test script closes what the alert says lies open

**Source:** [raids and sieges](../../reports/audits/2026-12-28-raids-and-sieges.md), T-1854 · **Kind:** test tool · **Severity:** low · **Size:** S · **Needs:** nothing · **Status:** open

The script began a cistern in hall p1-2 and never finished it. Its floodgate stood "constructing" for years, and the stair dug for it led from the open air into the halls. A siege walked down it and killed 33 (day 979 on 2ee1f345c). The game's alert named the stair ("The hall still lies open", (25, 44, 32)); the script does not read it.

- Finish the cistern, or wall up its stair when the floodgate does not get built.
- When the alert names a way in, close it as a player would.
- Check: `test/perf/t1854_way_in.test.ts` on branch `t-siege-cause` finds such a way in a save.
