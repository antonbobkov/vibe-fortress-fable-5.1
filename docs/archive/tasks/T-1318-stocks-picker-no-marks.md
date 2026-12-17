# T-1318 — The move-to-depot picker shows nothing on picked rows, and a click doesn't move its cursor

**Closed:** 2026-12-17, in b6b709413.

**Source:** play-test 22 (`reports/audits/2026-12-17-playtest-22.md`, finding 9) · **Size:** S · **Needs:** — · **Status:** open

## Why

Every caravan starts with the depot panel's [m] move, a stocks tree where Space picks a row and [t] moves. Each season:

- A picked row looks the same as any other; only the footer's "[t] move 61" changes. Twice I picked the whole wood branch (61 logs) when I meant the 10 willow logs, and found out only from the count (`picker-no-marks.webp`).
- Clicking a row expands it but leaves the cursor where it was (the highlight stays on the top row), so the next Space picks the top row.
- With a `/filter` ("willow") the parents keep their full counts ("wood 61", "log 61") above the 10 willow logs, and the tree repeats a level: "log ▼ log", "figurine ▼ figurine", "statue ▼ statue".
- The filter field ignores Ctrl+A; Backspace works.
- After [t] nothing says what went ("33 goods marked for the depot").

## What to do

- A mark on picked rows (a tick, or the brass row of graphics mode), a part-mark on a parent with some children picked.
- A click puts the cursor on the row.
- Filtered parents show the matching count; no repeated level.
- A status line after [t]: "33 goods marked for Trade depot #1."

## Spec

- `docs/04-implementation/ui-screens/panels.md` § Stocks (picking) and § Depot.

## Tests

- UI unit tests: Space marks the row; a click moves the cursor; a filtered parent's count.

## Progress

- 2026-12-17: the picker draws each row's pick as a box (■ all, ▪ some, □ none; ticked rows in graphics mode); a click on the box picks. A click on a row leaves the filter field, and leaving the field with Enter or Esc keeps the cursor (the real cause of "the next Space picks the top row": the focused filter reset the cursor). Under a filter a row counts and picks only its matching stacks (`wood 10`, not 61). The repeated level ("log ▾ log", a category over the one type of its name) is left: folding it moves every Stocks tree's ids and depths (`t738-stocks-like-stacks` and the Stocks goldens), more than this task; it and Ctrl+A in the filter go to [T-NEW stocks tree repeated level](../../work/T-1332-stocks-tree-repeated-level.md). After `[t]`: "33 goods marked for Trade depot #1." Test: `test/unit/ui/t1318-depot-picker.test.ts`.
