# T-1042 — Graphics: six small gaps from the parity audit

**Closed:** 2026-12-08, in 0a5afa7a.

**Source:** [T-969's graphics parity audit](../../../reports/audits/2026-12-08-graphics-parity.md), finding 6 · **Size:** M · **Needs:** — · **Status:** open

Presentation and one documentation row. Each item is small; they share the files and the goldens, so they go together.

## Why

The audit compared the text of every screen and panel in both modes and looked at each in graphics mode. Nothing a player needs is gone, but six places cut or hide words that glyph mode shows, or draw a glyph where 24 › Marks promises a graphic:

1. **The creature view's second pinned line is cut.** Beside the 4 × 2 portrait the line `Miner · adult · The Hearthguard` reads `Miner · adult · The Hearthg»` (the reference fortress's first dwarf); glyph mode shows it whole.
2. **The raid banner cuts its party line** with the sidebar open: `Gloam raid: 7, coming · 4 warriors, 2 »`, and the morale is lost (screenshot `07`). Its tooltip has the line, but the banner is read at a glance.
3. **The Animals panel's fed column** draws its `▓░` cells as glyphs on the panel's stone, not as a bar mark, unlike every other meter in graphics mode.
4. **The embark screen's dim `[-]` and `[+]`** (a skill at 0, no points left) draw their brackets as text, where 24 › Marks makes the `[k]` of a dim button a dim key cap.
5. **The world map's Legend names no site.** The civilizations' sites are drawn as pictures (a hall, a tree, a tower, a peak) in graphics mode and as `☺` and `G` in glyph mode, and neither Legend says which is which. The region panel names the civilizations in words, so nothing is lost, but the map cannot be read on its own.
6. **`ui-keymap-and-screens.md` § Settings has no `Graphics zoom` row**, though 24 § Settings and `ui-screens/menus-and-world.md` § Settings describe it (shown in graphics mode only, `Auto` or `1×`–`4×`).

## What to do

1. In graphics mode the creature view's two pinned lines beside the portrait wrap onto the line under them when they are too long, as any long view line wraps; the separator moves down by the extra rows. Glyph mode unchanged.
2. The raid banner's party line wraps onto a second row (the banner grows a row) when it does not fit; its buttons move down with it. The feed starts under the banner as before.
3. The Animals panel's fed meter records a `bar` mark (tone `need`, value and max as its cells show them), as the creature view's needs do.
4. The embark skill and quantity rows record their `[-]` and `[+]` as buttons with state `disabled` when they do nothing, so the painter draws a dim key cap.
5. The world map's Legend lists each civilization's site mark after the biomes: its picture in graphics mode, its glyph in glyph mode, and the civilization's name.
6. Add the `Graphics zoom` row to the table in `ui-keymap-and-screens.md` § Settings: `Auto / 1× / 2× / 3× / 4×` (graphics mode only; `Ctrl` + wheel and `Ctrl+↑` `Ctrl+↓` also set it), default `Auto`.

## Files

`src/ui/panels/look.ts` or the creature view's module (1), `src/ui/graphical/banner.ts` (2), `src/ui/panels/animals.ts` (3), `src/ui/screens/embark.ts` (4), `src/ui/screens/world_map.ts` (5), `docs/03-content/ui-keymap-and-screens.md` (6); tests under `test/unit/ui/`.

## Spec

`02-systems/24-ui-and-input.md` § Graphical interface (Graphical layouts: the creature view's pinned lines; The alert moment: the banner's second row); `04-implementation/ui-screens/menus-and-world.md` § World map (the Legend's site rows); `03-content/ui-keymap-and-screens.md` § Settings.

## Tests

Unit, one per item: (1) a creature view with a long second line in graphics mode shows its whole words over two rows beside and under the portrait; (2) the banner of a party whose line does not fit is two rows and holds the morale; (3) the Animals panel records a bar mark for each fed meter in graphics mode; (4) a skill at 0 with no points left records a disabled button over `[-]`; (5) the world map's Legend has a row per civilization with a site, in both modes. Picture goldens that move, predicted: `iso/gui-alert` (2), `iso/gui-embark` (4), `iso/gui-world-map` (5) if their scenes show it.

## Gates

lint, typecheck, strings:check, docs:check, the unit tests and the moved picture goldens. Glyph goldens move only for (5) (the world map's Legend in glyph mode), predicted; world hashes unchanged; no sweep.

## Done

All six: the pinned lines beside the portrait wrap; the banner's party line wraps onto a second row; Fed meters are `need` bars; a `Number` at its bound records a disabled button and key cap (every stepper, not only embark's); the world map's Legend lists each civilization's home (glyph or picture) as "home of the Gloam"; the `Graphics zoom` row. Unit `t1042-parity-gaps`; goldens `iso/gui-alert`, `iso/gui-embark`, `iso/gui-embark-supplies` moved; `iso/gui-world-map` and the glyph goldens did not (no scene shows the Legend). Gates: lint, typecheck, content:check, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (2305 tests); CI run 48246034742 green, e2e: 55 passed; world hashes unchanged.
