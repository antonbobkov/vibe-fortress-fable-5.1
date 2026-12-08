# T-NEW — Widgets say what they are: UI marks beside the cells

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. Adds data beside the cells; the cells do not change. Runs in parallel with the other foundation tasks.

## Why

The graphical interface keeps the cell layout and draws each widget as graphics in its cells: a bevelled button with a key cap, a real bar, a framed panel, a tab with an icon ([24 § Graphical interface](../02-systems/24-ui-and-input.md#graphical-interface), the mock README's "cheap route"). For that the painter must know where each widget is and what it is, which today only its cells say.

## What to do

- `src/ui/ui-marks.ts` (new): the `UiMark` union of [graphical-mode.md](../01-architecture/graphical-mode.md) § `UiMark`.
- `Surface`: `readonly marks: UiMark[]`, `mark(m)`, and `mode: DisplayMode` (`glyphs` unless the app says otherwise; the panels read it to lay out a portrait or an icon in graphics mode, later tasks). Importing `DisplayMode` from `render/map-view.ts`: if T-NEW-graphics-mode-setting has not merged yet, declare the type in `ui-marks.ts` and let that task point it at `map-view.ts`.
- Every widget in `src/ui/widgets/` records its mark beside its cells: `bar` → `bar` (with a tone), `button` → `button` (its key cap's cells as a `keycap` too), `tabs` → one `tab` each, `list` and `table` → a `row` for each drawn row (selected, marked) and a `scrollbar`, `toggle` → `toggle`, `menu` → `row`s, `dropdown` → `button`, `separator` → `frame`, `marks.ts`'s key captions → `keycap`. The sidebar's title bar and the screens' panel boxes record `panel` with their title.
- The glyph renderer ignores marks; nothing a widget writes into cells changes.

## Files

Owns: `src/ui/ui-marks.ts` (new), `src/ui/surface.ts`, `src/ui/widgets/*`. It does not touch the panels or screens (later tasks add their own marks), nor `src/ui/screens/fortress.ts` (T-NEW-map-marks-seam's), except the one line of the sidebar's title bar if it lives there; coordinate by rebasing on whichever merges first.

## Spec

Written: 24 § Graphical interface › Marks. Edit only where the code must differ.

## Tests

- Every file under `test/golden/render/` byte-identical; every `t332-panels-*` and `t332-screens-content` test green unchanged.
- `test/unit/ui/t-new-ui-marks.test.ts`: each widget records the mark of its kind over exactly its cells; a selected row, a disabled button, a full and an empty bar; the Settings screen and the Units panel record a `panel` and their rows.

## Gates

lint, typecheck, strings:check, docs:check; `npx vitest run test/unit/ui test/golden`. Every golden byte-identical, no sweep.
