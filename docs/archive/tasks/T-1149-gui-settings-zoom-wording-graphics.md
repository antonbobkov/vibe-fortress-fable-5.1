# T-1149 — Settings in graphics mode: the zoom hint names no row, and the shown-at note says "Zoom"

**Closed:** 2026-12-12, in 2ed8631e.

**Source:** [play-test 7](../../../reports/audits/2026-12-12-playtest-7.md) § 7 · **Size:** XS · **Needs:** — · **Status:** open

## Why

- **The hint.** Settings always shows `ui.settings.zoom_hint`, "Auto: a larger cell on a large window. A fixed zoom keeps the old look.", under its list, whatever row is selected (`k-02-rm-settings.png` in `out/t-playtest-7-shots/`, cursor on Auto-pause on danger). Glyph mode has one zoom row. Graphics mode has two with an Auto, Interface size and Graphics zoom, and the hint names neither. "The old look" means nothing to a player who never saw it.
- **The note.** At Interface size 2 on 1280 × 800, the shown-at note reads "Zoom 2 (shown at 1.5: needs 1664 x 832 px)" (`lt-07-settings-2x.png`). In graphics mode the row is named Interface size (24 § Settings).

## What to do

- In graphics mode, say which row the hint is about: "Interface size Auto: larger text on a large window." Better, show each zoom row's own hint while that row is selected, and the Interface size one otherwise.
- Make the shown-at note use the row's name in graphics mode ("Interface size 2 (shown at 1.5: needs 1664 × 832 px)").
- Strings in `src/ui/strings.ts` (`ui.settings.zoom_hint` and the shown-at string); the layout in `src/ui/screens/settings.ts`.

## Tests

Unit (graphics): Settings at 2 on 1280 × 800 shows "Interface size 2 (shown at 1.5" and no "Zoom 2"; glyph mode keeps "Zoom 2". The hint names Interface size in graphics mode.
