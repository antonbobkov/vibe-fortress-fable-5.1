# T-973 — Panels and screens record their panel marks and rows

**Closed:** 2026-12-08, in 9ddd439b.

**Source:** [T-934's work file](T-934-ui-marks.md) · **Size:** S · **Needs:** T-934, T-929, T-933 · **Status:** open

Phase: foundation. Presentation only; the cells do not change.

## Why

T-934 made every widget record its UI mark ([graphical-mode.md](../../01-architecture/graphical-mode.md) § `UiMark`), but stayed inside `ui/ui-marks.ts`, `ui/surface.ts` and `ui/widgets/*` while sibling tasks owned the screens. What draws a panel box or a row without a widget records nothing yet, so in graphics mode the sidebar has no stone slab and the Settings screen's rows are plain glyphs ([24 § Graphical interface › Marks](../../02-systems/24-ui-and-input.md#marks): "the sidebar and every modal box are panels").

## What to do

- `ui/screens/fortress.ts`, `drawSidebar`: once the panel is known, `surface.mark({ kind: 'panel', rect, title })` over the whole sidebar (its `│` rule is the panel's edge), `title` being the title row's text (`panelTitle(...)`, computed once and reused for the label), recorded before the title row's label so the panel precedes its key caps.
- The hand-drawn boxes record a `panel` with their title: the confirmation dialog (`screens/confirm.ts`), the game menu, the tutorial's box (`ui/tutorial.ts`), the world-generation box, and any other box drawn with `┌─┐`.
- `screens/settings.ts`: a `panel` over the screen with its title, and a `row` (selected) for each setting row and each key-binding row it draws with `label`.
- Panels with a multi-selection (`Marks`: Units, the squads) pass `marked` to `table`/`list`, so a marked row's mark says so.

Done by T-964: the confirmation dialog, the text dialog, the game menu, the tutorial's box and the Settings screen (its panel, a row per setting and per key binding) record their panels and rows. Left here: the sidebar's panel (`fortress.ts`), the `marked` rows of Units and the squads, and the world-generation box.

## Tests

- `test/unit/ui/t-new-ui-marks-panels.test.ts`: the Units panel's sidebar records one `panel` with its title over the sidebar; the Settings screen records a `panel` and a `row` per setting, the selected one marked; a marked unit's row is `marked`; a confirmation dialog records a `panel`.
- Every file under `test/golden/` byte-identical.

## Gates

lint, typecheck, strings:check, docs:check; `npx vitest run test/unit/ui test/golden`. No sweep.

## Decisions

- **The sidebar's panel** is recorded in `drawSidebar` over the whole sidebar (`rect`), titled by the title row's text (`panelTitle(...)`, computed once and used for the label too), before the title's label, so it precedes the title row's key caps and the panel's icon. Its frame runs on the `│` rule, the sidebar's last column and its last row; its top edge is the title row, whose run of text (the panel's icon to `[x]`) is the title's plate.
- **A word on a panel's edge stands in a gap of the iron.** The sidebar's last row holds words (Units' `sleep 22h [[] earlier`), and a frame drawn through the middle of that row struck through them. `drawPanel` now gives a word cell on the left, right or bottom edge its stone back after the frame is drawn (`openWordsOnEdges` in `ui/graphical/widgets.ts`), and a single blank between two words too, so a line of words sits in one gap. The top edge keeps the title's plate. Panels whose edges are blank or rules (the menus, Settings, the dialogs, the tutorial's box, the world map's side panel) draw as before; Load's and Legends' buttons on the bottom edge cover the same pixels, so their goldens do not move. Rejected: extending the sidebar's panel a row into the log strip (as the world map's runs off the screen's foot): the strip's first row is often empty, and the frame would show through it.
- **Marked rows.** The Units list passes `marked` to `table` (a dwarf in `panel.marks`); the All tab has no multi-selection. The squad's member choice (`drawChoice` in `military.ts`) draws its rows by hand: each records a `row` mark (`rowMark`), selected at the cursor and marked while in the add or remove list's marks; graphics mode only, as the other hand-drawn rows.
- **The world generation box** (the preview, the only `┌─┐` box there) records a `panel` over its lines, with no title, as it has none. The preview's holes stay holes: the slab lays stone on stone cells only.
- Nothing else draws `┌─┐` without a panel: the tutorial's box and the minimap already record theirs.

## Goldens

Moved, by the sidebar's panel (its slab, frame and title plate): `iso/gui-alert` (Threats), `iso/gui-build`, `iso/gui-dwarf` (Look), `iso/gui-stockpile` (Zones), `iso/gui-units`, `iso/gui-units-portraits` (Units, also its tab icons, T-1024), `iso/gui-workshop`. Every file under `test/golden/render/` is byte-identical.
