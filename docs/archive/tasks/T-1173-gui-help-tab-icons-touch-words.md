# T-1173 — Help's tab icons sit in the gap and touch the previous tab's word

**Closed:** 2026-12-13, in 48f03615.

**Source:** [UI sweep](../../../reports/audits/2026-12-13-ui-sweep.md) § 3 · **Size:** S · **Needs:** nothing; option A picked · **Status:** open

## Why

In graphics mode the Help panel's tabs row is `[1] Keys  [2] Legend  [3] Start` with each tab's icon drawn in one of the two blank cells between tabs. So the icon sits right after the previous tab's word: Keys then a smiley glued on, Legend then a bar glued on, and the gap that separated the tabs is gone (`out/t-ui-sweep-shots/f29-help-keys__1280x800-s1.5.png`, `f30-help-legend…`, `f31-help-start…`, at every size and window). The Units and Animals tabs, which have room for an icon before their key cap, do not have this problem.

## What to do

Mock-ups first, then the owner picks:

- **A.** The icon goes before its own tab's key cap with a blank cell on each side, as on Units' tabs, and the row gives up a cell of each word's room when it is tight.
- **B.** No icons on Help's tabs: the three words are short and the panel has its own icon.

`24` § Graphical interface › Marks (tab) and `panels.md` § Help.

## Tests

Unit (graphics): on the Help panel, no tab mark's icon cell is next to a non-blank cell of another tab's text.

## Mock-ups

Drawn by the game itself: `node test/mockups/t1173/run.mjs` (branch `t1173-mockups`) loads `test/fixtures/played-fortress.deepholm` in graphics mode on a 1280 × 800 window at Interface size 1 and 1.5, presses `?` and then `1`, `2` or `3`. Each option is a Vite transform of `src/ui/panels/help.ts` that only that option's server loads; the game code is unchanged. The pictures are in `out/t-ui-help-shots/` (`t1173-<option>-help-<tab>-1280x800-s<size>.png`), and `sheet-1173.png` puts Now, A, B and C side by side: the tab row enlarged with each tab active in turn at both sizes, then the whole screens. Help's tabs may take 34 cells (sidebar columns 2 to 35, the last under the panel's right rim); now they take 33.

- **Now.** No blank between tabs: each icon follows the previous tab's word (`Keys☺`, `Legend▮`), and the plates stand edge to edge, so nothing separates one tab from the next.
- **A.** As on Units' tabs: one blank between tabs, then the icon, a blank and the key cap. That is one cell wider than the row has, so each caption gives up its blank after the key cap (`[1]Keys`); the key cap is its own brass plate, so the word still reads apart from the digit. The row takes 32 cells and ends two cells short of the rim. *Pros:* keeps the icons; the same layout as Units' and Animals' tabs; nothing touches a word or the rim. *Cons:* the icon is one blank from the previous word and one from its own key cap, so only the tab plate says which tab it belongs to; `[1]Keys` differs from glyph mode's `[1] Keys`.
- **B.** No icons on Help's tabs: the row as glyph mode draws it, three blanks between tabs. *Pros:* the clearest row and the smallest change; the words are short and Help already has its icon on the strip and the title. *Cons:* Help becomes the one tabbed panel in graphics mode without tab pictures.
- **C.** The icon against its own key cap (no blank between them) and two blanks between tabs. *Pros:* the clearest grouping: each icon sits on its own tab, with a wide gap before it. *Cons:* 34 cells, the whole room, so `Start` ends in the last column and runs into the panel's right rim at both sizes, a smaller version of the same fault.

**Recommendation: A.** It fixes the fault without losing the pictures, matches the tabs of Units and Animals, and is the only icon option that leaves the rim clear. If the owner would rather not have the `[1]Keys` squeeze, B is the next best: plainer, but without the problem.

## Decision

2026-12-13, by the orchestrator (a sweep finding, not an owner-raised look issue): **option A**, a blank each side of the icon as on the Units and Animals tabs, with `[1]Keys` losing its blank after the key cap. It keeps the icons, matches the other tabbed panels and stays off the panel edge.
