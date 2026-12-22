# T-1432 — Embark in glyph mode: the Presets list shows the dwarf card through it; the Items hint writes over the filter

**Closed:** 2026-12-22, in bfe023100.

**Source:** [UI sweep 2](../../../reports/audits/2026-12-22-ui-sweep-2.md), finding G · **Severity:** minor (glyph mode only; graphics mode draws both right) · **Size:** S · **Needs:** — · **Status:** open

## Why

At 1920 × 1080 in glyph mode (`out/t-ui-sweep-2-shots/front-glyphs/`):

- **Presets (`p`)** (`embark-presets.png`): the menu opens under the `[ Presets ▼ ]` caption, over the dwarf card. It has no frame and does not clear the cells to its left, so each row starts with the card's text cut at the menu's edge: `Orm Coppe► Balanced`, `Male · 24  Farmstead`, `Str ▓▓░░░  Miner's Guild`, `Gregariou  Warband`, `─── Skill  brings the forge`, `Carpent  Testing fortress`. The left column reads as part of the menu. Graphics mode frames the menu and blanks the card behind it (`front-graphics/embark-presets.png`).
- **Items tab (`4`, testing mode)** (`embark-items.png`): the hint "Any item in any material. ←→ change, [a] add, [x] remove." starts inside the `/filter: [ ____ ]` field. It covers the field's right half and its closing bracket, so the filter reads `[ __________Any item…`. Graphics mode puts the hint after the field.
- **Saved loadouts row** of the same menu reads `Saved loadouts» 0 saved` (in both modes). That is the `…` glyph alias, covered in finding B's work file.

To check while there: `l` pressed on the Dwarves tab right after closing Presets did not open the saved loadouts panel (`embark-loadouts.png` shows the dwarf card). `embark.md` § Saved loadouts says `l` opens it, and its keys line lists `[l] loadouts` only on Supplies. Make the spec say which tabs `l` works on, and make the game do that.

## What to do

- Glyph mode: draw the Presets menu with a frame, and every cell inside the frame cleared, from the caption's left edge to the widest row.
- Items: start the hint after the filter field's closing bracket, as graphics mode does, or on its own row under the field.
- `embark.md`: write down where `l` works.

## Spec

- `docs/04-implementation/ui-screens/embark.md` (the Presets menu paragraph), § Testing mode (the Items tab), § Saved loadouts.

## Tests

- UI tests in glyph mode at 120 × 67: with Presets open, no cell left of the menu's frame on its rows shows card text; on the Items tab the filter field ends with `]` before the hint starts.

## Decision

- Presets menu (glyph mode): the open list gets a line round it (its field is the top edge, a foot row under the last option), as graphics mode frames it. The dwarf card's text beside it is not cleared, but it no longer reads as part of an option. The testing preset's detail reads `· no budget`; `Saved loadouts` lost its `…` (see T-1427).
- Items tab: the hint moved after the filter field (`/filter: [ … ] Any item, any material: ←→ change [a] add [x] remove.`), shortened so it fits at 80 columns.
- `l` (saved loadouts) works on every tab and while the presets menu is open (it closes the menu). The keys line of the Dwarves tab is unchanged: it would pass 80 columns with `[l]` added, and the presets option names it.
- Spec: `ui-screens/embark.md`. Test: `test/unit/ui/t1432-embark-glyph-overlaps.test.ts`.
