# T-1102 — Shift keys on caps read "S-s" everywhere in graphics mode

**Source:** T-1101 (`docs/work/T-1101-gui-shift-keys-and-menu-paths.md`) · **Size:** M · **Needs:** — · **Status:** open

## Why

T-1101 explained the game menu's `S-s`, `S-x` caps with a dim "S- is Shift" note, as the panels do, because the glyph set has no Shift arrow (`⇧`) to draw on a cap. Every other Shift key in graphics mode still reads `S-` on its cap: the Zones panel's `S-z`, the Military panel's `S-t`, the stockpile editor's links, Help's Keys tab. On a cap the dash reads as part of the key, so a new player may press `S`, then `-`.

## What to do

- Give the graphical painter a Shift sign for caps: a keycap whose key starts `S-` (or `Shift+`) draws a small up-arrow picture (`icon:key/shift`, 16 × 16 like the other interface icons) in its first cell and the letter in upper case after it, in the cap's cells as they are (`[S-s]` is five cells: the sign in two, the letter in one, the rest cap). No content glyph is added; glyph mode keeps `[S-s]` as written.
- Then drop the game menu's note (the panels' notes may stay for glyph mode).

## Tests

Unit: a `[S-s]` cap in graphics mode draws the Shift sign and `S` and no `-`; glyph cells unchanged.
