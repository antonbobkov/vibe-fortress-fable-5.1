# T-1058 — Help's "page n/m" mark cuts the last line's words

**Closed:** 2026-12-10, in 81690c30.

**Source:** found by T-1050 (Help › Legend, `drawHelpPanel` in `src/ui/panels/help.ts`) · **Size:** S · **Needs:** — · **Status:** open

## Why

Help draws its lines from the row under the tabs to the panel's last row, and writes "page 2/17" at the right of that same last row. When the last line drawn is long, the mark covers its end: the Legend's last page reads `the tag over a raidepage 17/17`, and any tab's last line on a page can lose words the same way. `ui-screens/panels.md` § Help says nothing in Help is cut (24 § Input model: a help line is never cut).

## What to do

- When the lines do not fit (the page mark shows), draw one line fewer, so the mark has the last row to itself; `PageDown` keeps its step of a page less one line.
- This moves glyph mode's Help as well: re-record the goldens that show Help with more than one page, and say so.

## Tests

Unit: on every page of each tab the last drawn line and the page mark do not share a row. Goldens that show Help paged move, predicted.

## Done

While a tab's lines do not fit, Help draws one line fewer and the page mark has the last row to itself; `PageDown` steps a page less one line of the shorter page. No render golden shows Help paged, so `test/golden/render/` is byte-identical; the picture golden `iso/gui-help-legend` moves (its first page ends a line earlier). Unit `t1058-help-page-mark`; `m7-help-debug` and `t332-panels-tools-help` expect the page one line shorter, its mark alone on the last row.
