# T-1146 — The Playground's status row spills "more" onto the hover row

**Closed:** 2026-12-12, in 2ed8631e.

**Source:** [play-test 7](../../../reports/audits/2026-12-12-playtest-7.md) § 4 · **Size:** XS · **Needs:** — · **Status:** open

## Why

24 § Playground: the status bar's second row reads "Playground · [Shift+F3] +1 hour · [Shift+F4] next season · [Delete] erases", "then as much of the panel strip as fits".

At 80 columns, `statusRow2` (`src/ui/screens/fortress.ts`) leaves 5 columns after that line. `statusPanelStrip` (`src/ui/status.ts`) returns `[≡] more` however few columns it gets, so the row runs past the edge: "[≡]" ends row 2 and "more" starts row 3, the hover line (`pg-r-01-open.png` in `out/t-playtest-7-shots/`).

`[≡] more` is the mouse's way to every panel (24 § Input model), so dropping it when it does not fit would leave mouse-only play no way to open panels in a playground.

## What to do

- `statusPanelStrip` returns '' when even `[≡] more` does not fit, so no caller can spill.
- In a playground, shorten the line before the strip loses `[≡] more`. Spell the clock keys tighter ("[⇧F3] +1 h · [⇧F4] season · [Del] erases"), or drop "Playground · " when space is short, since the title bar already says so. `[≡] more` keeps its place at 80 columns.
- Spec: say in 24 § Playground that `[≡] more` is kept and the playground's words give way first.

## Tests

Unit: at 80 columns in a playground, row 2 fits in 80 columns and ends with `[≡] more`, and row 3 is the hover line. At 200 columns the whole line and strip show.
