# T-1173 — Help's tab icons sit in the gap and touch the previous tab's word

**Source:** [UI sweep](../../reports/audits/2026-12-13-ui-sweep.md) § 3 · **Size:** S · **Needs:** owner's pick of a mock-up (look change) · **Status:** open

## Why

In graphics mode the Help panel's tabs row is `[1] Keys  [2] Legend  [3] Start` with each tab's icon drawn in one of the two blank cells between tabs. So the icon sits right after the previous tab's word: Keys then a smiley glued on, Legend then a bar glued on, and the gap that separated the tabs is gone (`out/t-ui-sweep-shots/f29-help-keys__1280x800-s1.5.png`, `f30-help-legend…`, `f31-help-start…`, at every size and window). The Units and Animals tabs, which have room for an icon before their key cap, do not have this problem.

## What to do

Mock-ups first, then the owner picks:

- **A.** The icon goes before its own tab's key cap with a blank cell on each side, as on Units' tabs, and the row gives up a cell of each word's room when it is tight.
- **B.** No icons on Help's tabs: the three words are short and the panel has its own icon.

`24` § Graphical interface › Marks (tab) and `panels.md` § Help.

## Tests

Unit (graphics): on the Help panel, no tab mark's icon cell is next to a non-blank cell of another tab's text.
