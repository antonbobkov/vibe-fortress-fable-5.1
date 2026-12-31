# T-1897 — Ctrl+Z takes back the last marking, not the last thing the player did

**Source:** [play-test 69](../../reports/audits/2026-12-31-playtest-69.md), trouble 4 · **Kind:** proposal · **Severity:** medium · **Size:** S to M · **Needs:** the owner's word: it changes what a key does · **Status:** open

Winter 5 of Year 2. I placed two weapon racks by mistake and pressed `Ctrl+Z` twice. The racks stayed. The key took back the engraving of the hall, which I had marked three days before and which was half carved. The only sign was a line, "work has begun on 6 of them ... those stay", and I found out three days later, when nobody was carving. The hint of the Designate panel says that undo is for markings; I had not opened that panel.

The code does what its document says: `DesignateTool` keeps the last ten batches of designations, and a placed building is not one of them (`src/ui/panels/designate.ts`, `undoDesignation` in `src/ui/screens/fortress.ts`). The bedroom tool has an undo of its own already.

**To choose from:**

1. The buildings of the last placement count as a batch. `Ctrl+Z` cancels those of them that are still only planned. My pick: it is what the key does everywhere else.
2. The key acts only on what was marked last. With a building placed since, it says "Ctrl+Z takes back markings. For Weapon rack #1: click it, then [x]." and does nothing.

**Check:** a unit test: mark a box, place a building, `Ctrl+Z`: the building's plan is gone and the box is still marked; `Ctrl+Z` again takes the box.
