# T-934 — Widgets say what they are: UI marks beside the cells

**Closed:** 2026-12-08, in f03635b9.

**Source:** [T-928's work file](T-928-graphical-mode-design.md) · **Size:** M · **Needs:** — · **Status:** open

Phase: foundation. Adds data beside the cells; the cells do not change. Runs in parallel with the other foundation tasks.

## Why

The graphical interface keeps the cell layout and draws each widget as graphics in its cells: a bevelled button with a key cap, a real bar, a framed panel, a tab with an icon ([24 § Graphical interface](../../02-systems/24-ui-and-input.md#graphical-interface), the mock README's "cheap route"). For that the painter must know where each widget is and what it is, which today only its cells say.

## What to do

- `src/ui/ui-marks.ts` (new): the `UiMark` union of [graphical-mode.md](../../01-architecture/graphical-mode.md) § `UiMark`.
- `Surface`: `readonly marks: UiMark[]`, `mark(m)`, and `mode: DisplayMode` (`glyphs` unless the app says otherwise; the panels read it to lay out a portrait or an icon in graphics mode, later tasks). Importing `DisplayMode` from `render/map-view.ts`: if T-929 has not merged yet, declare the type in `ui-marks.ts` and let that task point it at `map-view.ts`.
- Every widget in `src/ui/widgets/` records its mark beside its cells: `bar` → `bar` (with a tone), `button` → `button` (its key cap's cells as a `keycap` too), `tabs` → one `tab` each, `list` and `table` → a `row` for each drawn row (selected, marked) and a `scrollbar`, `toggle` → `toggle`, `menu` → `row`s, `dropdown` → `button`, `separator` → `frame`, `marks.ts`'s key captions → `keycap`. The sidebar's title bar and the screens' panel boxes record `panel` with their title.
- The glyph renderer ignores marks; nothing a widget writes into cells changes.

## Files

Owns: `src/ui/ui-marks.ts` (new), `src/ui/surface.ts`, `src/ui/widgets/*`. It does not touch the panels or screens (later tasks add their own marks), nor `src/ui/screens/fortress.ts` (T-933's), except the one line of the sidebar's title bar if it lives there; coordinate by rebasing on whichever merges first.

## Spec

Written: 24 § Graphical interface › Marks. Edit only where the code must differ.

## Tests

- Every file under `test/golden/render/` byte-identical; every `t332-panels-*` and `t332-screens-content` test green unchanged.
- `test/unit/ui/t-new-ui-marks.test.ts`: each widget records the mark of its kind over exactly its cells; a selected row, a disabled button, a full and an empty bar; the Settings screen and the Units panel record a `panel` and their rows.

## Gates

lint, typecheck, strings:check, docs:check; `npx vitest run test/unit/ui test/golden`. Every golden byte-identical, no sweep.

## Decisions

- **`DisplayMode` and `SpriteKey` are declared in `ui-marks.ts`.** Neither `render/map-view.ts` (T-929) nor `render/sprites/keys.ts` (T-931) exists on this branch; each of those tasks points the alias at its own declaration. `Surface.mode` is a plain field, `'glyphs'` by default, for the app to set.
- **Order.** A widget records its own mark before the marks of what it holds (a button before its key cap, a tab or a row before the key caps of its caption), so the painter can draw marks in the order recorded. Written into graphical-mode.md § `UiMark`.
- **Key caps come from `label`.** The work file's "`marks.ts`'s key captions" names no code: `widgets/marks.ts` is the multi-selection (`Marks`), which draws nothing. The key captions are `label`'s coloured `[k]`s (and `captionButtons`, which draws through it), so `label` records a `keycap` over each `[k]` it colours and draws whole (a key cut by `»` is not one; `keys: false` records none). A dim button or menu entry is written with `s.text`, not `label`, so it records its `[k]` itself (`writtenKeycap`, the same at-most-six-characters rule). A side effect, kept: any `[...]` a label colours as a key (Settings' `[On]` values, drawn yellow in glyph mode) is a key cap too; the screen's own task may pass `keys: false` there.
- **Bar tone.** `bar()` takes an optional `tone`; without one it is `good` or `bad` when drawn in the theme's good or bad colour, else `value`. No caller is changed.
- **Rows.** `list` records a `row` per drawn row (not the blank rows past the last) and a `scrollbar` (`at` = the first row in view, `of` = the rows in all; written into graphical-mode.md). `list` and `table` take an optional `marked(index)`; no panel passes it yet. `menu` records a `row` per visible entry over its click cells; an open `dropdown`'s options are rows too and the closed field is a `button` (`hot` while open). `tree` records a `row` over the whole row width; its tri-state box has no mark (a toggle is on or off, and `partial` is neither), so it draws as glyphs.
- **Toggle** marks its three `[■]` cells; the caption stays text. **Separator** is a `frame` over its width. `numberField` and `textField` record nothing (no mark kind fits them; their `[-]`/`[+]` are key caps through `label`).
- **Not done here, a follow-up** ([T-973](../../work/T-973-ui-marks-panels.md)): the sidebar's `panel` mark (its title bar is drawn in `ui/screens/fortress.ts`, `drawSidebar`), the modal boxes' and screens' `panel` marks, and the Settings screen's rows (it draws its rows with `label`, not `list`). This task stayed inside its own files: the orchestrator's brief kept it to `ui/ui-marks.ts`, `ui/surface.ts` and `ui/widgets/*` while T-929 (which owns `ui/screens/settings.ts`) and T-933 (`ui/screens/fortress.ts`) run in parallel. So the test checks the Units panel's rows and scrollbar, not a `panel` mark, and not the Settings screen.

## Spec

No rule changed. graphical-mode.md § `UiMark`: the recording order, what a key cap, a bar's tone, a row and a toggle cover, and the scrollbar's `at` and `of`.
