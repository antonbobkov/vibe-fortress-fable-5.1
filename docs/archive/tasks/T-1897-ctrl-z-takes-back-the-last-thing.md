# T-1897 — Ctrl+Z takes back the last marking, not the last thing the player did

**Closed:** 2026-12-31.

**Source:** [play-test 69](../../../reports/audits/2026-12-31-playtest-69.md), trouble 4 · **Kind:** proposal · **Severity:** medium · **Size:** S to M · **Needs:** — · **Status:** done

Winter 5 of Year 2. I placed two weapon racks by mistake and pressed `Ctrl+Z` twice. The racks stayed. The key took back the engraving of the hall, which I had marked three days before and which was half carved. The only sign was a line, "work has begun on 6 of them ... those stay", and I found out three days later, when nobody was carving. The hint of the Designate panel says that undo is for markings; I had not opened that panel.

The code does what its document says: `DesignateTool` keeps the last ten batches of designations, and a placed building is not one of them (`src/ui/panels/designate.ts`, `undoDesignation` in `src/ui/screens/fortress.ts`). The bedroom tool has an undo of its own already.

**To choose from:**

1. The buildings of the last placement count as a batch. `Ctrl+Z` cancels those of them that are still only planned. My pick: it is what the key does everywhere else.
2. The key acts only on what was marked last. With a building placed since, it says "Ctrl+Z takes back markings. For Weapon rack #1: click it, then [x]." and does nothing.

**Check:** a unit test: mark a box, place a building, `Ctrl+Z`: the building's plan is gone and the box is still marked; `Ctrl+Z` again takes the box.

**Decided:** way 1, by the orchestrator, and the same for everything else a player places with a tool.

## What was done

- `Ctrl+Z` takes back the last thing done with any map tool, then the one before it, up to ten (`src/ui/undo.ts`; rules in 24 § Input model, Taking back). The status row names it: "Taken back: Chair ×3."
- Buildings of every kind, one by one or a box at once, go while they are only planned. One that has been started stays: "Taken back: Chair. 2 more stay: work has begun."
- A box of marks, a traffic box (each tile gets its old traffic), a clearing box (its marks come back with their priorities), a zone just drawn, a zone drawn anew (its old tiles), a room of the bedroom tool.
- A started mark stays as before, but the row counts it in place of a refusal.
- It asks only before it removes a plot with crops, or a stockpile that holds more goods than lay there when it was drawn.
- Not taken back: a priority given with `[p]`, blast charges a clearing box removed, settings, links and names, and what the player removed, cancelled or took apart. The help page says so.

**Tests:** `test/unit/ui/t1897-taking-back.test.ts` (each part taken out fails one), a case in `t1779-room-sketch.test.ts`, and the older undo tests moved to the new list.
**Seen** in the browser at 1920x1080 in graphics mode, in the hall of play-test 69: a box of marks, three chairs, a chair begun, a stockpile, a traffic box.
