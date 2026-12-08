# T-973 — Panels and screens record their panel marks and rows

**Source:** [T-934's work file](../archive/tasks/T-934-ui-marks.md) · **Size:** S · **Needs:** T-934, T-929, T-933 · **Status:** open

Phase: foundation. Presentation only; the cells do not change.

## Why

T-934 made every widget record its UI mark ([graphical-mode.md](../01-architecture/graphical-mode.md) § `UiMark`), but stayed inside `ui/ui-marks.ts`, `ui/surface.ts` and `ui/widgets/*` while sibling tasks owned the screens. What draws a panel box or a row without a widget records nothing yet, so in graphics mode the sidebar has no stone slab and the Settings screen's rows are plain glyphs ([24 § Graphical interface › Marks](../02-systems/24-ui-and-input.md#marks): "the sidebar and every modal box are panels").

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
