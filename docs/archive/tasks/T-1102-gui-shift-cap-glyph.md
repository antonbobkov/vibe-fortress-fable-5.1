# T-1102 — Shift keys on caps read "S-s" everywhere in graphics mode

**Closed:** 2026-12-10, in ef3eaf3e.

**Source:** T-1101 (`docs/work/T-1101-gui-shift-keys-and-menu-paths.md`) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-1101 explained the game menu's `S-s`, `S-x` caps with a dim "S- is Shift" note, as the panels do, because the glyph set has no Shift arrow (`⇧`) to draw on a cap. Every other Shift key in graphics mode still reads `S-` on its cap: the Zones panel's `S-z`, the Military panel's `S-t`, the stockpile editor's links, Help's Keys tab. On a cap the dash reads as part of the key, so a new player may press `S`, then `-`.

## What to do

- Give the graphical painter a Shift sign for caps: a keycap whose key starts `S-` (or `Shift+`) draws a small up-arrow picture (`icon:key/shift`, 16 × 16 like the other interface icons) in its first cell and the letter in upper case after it, in the cap's cells as they are (`[S-s]` is five cells: the sign in two, the letter in one, the rest cap). No content glyph is added; glyph mode keeps `[S-s]` as written.
- Then drop the game menu's note (the panels' notes may stay for glyph mode).

## Tests

Unit: a `[S-s]` cap in graphics mode draws the Shift sign and `S` and no `-`; glyph cells unchanged.

## Decisions (T-1102)

- **The look:** a Shift key's cap, the `[S-x]` captions write, draws the Shift sign `icon:key/shift` (a hollow up-arrow, ⇧, drawn white on the font's 8 × 8 grid at two pixels a design pixel, one design pixel wide, tinted by the cap's colour) a cell square, centred over its `S-` cells, and its letter as the capital a quarter cell nearer the sign: `⇧S`. Rejected: a wider cap reading "Shift S" (the cells are fixed; it would move every caption) and an upper-case letter alone (it does not say Shift).
- **Spelled-out modifiers keep their words.** `[Shift+F1]`, `[Shift+Tab]`, `[Ctrl+Z]`, `[Ctrl+Shift+Backspace]` read correctly as written, and a sign over the six cells of `Shift+` would leave a cap mostly empty, so the sign replaces only the `S-` abbreviation. No key is bound with Alt and no caption writes `C-` or `A-`, so there is nothing more to draw.
- **The notes go in graphics mode only:** the game menu's note is gone; the panels' last-row note and Help's Keys tab's first line stay in glyph mode and are not drawn in graphics mode, where no cap reads `S-`.
- Without the sprite atlas (a painter given none) the cap draws its cells as written. Glyph mode is unchanged; the cells still hold `[S-x]`.
