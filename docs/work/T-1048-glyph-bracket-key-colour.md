# T-1048 — Glyph mode: the `]` key's caption in the key colour

**Source:** [T-1033's work file](../archive/tasks/T-1033-gui-bracket-keycaps.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

`label` (`src/ui/widgets/label.ts`) colours a `[k]` key in `text_key`. The Units panel's last line, `sleep 22h  [[] earlier  []] later`, names the `]` key as `[]]`: glyph mode draws its first two cells in the key colour and its closing `]` in the text colour, as the colouring stops at the first `]`. T-1033 made the graphics key cap cover all three cells (`keySpans`) but kept the glyph colours, as the render golden `render/m8-panels` holds them (rows 49 and 4211).

## What to do

- Colour a key by `keySpans`, so `[]]` is drawn in the key colour over its three cells, as `[[]` is.
- Re-record `render/m8-panels`; nothing else should move (check the other captions that name `]`: Help's Keys rows, Settings › Keybindings).

## Tests

Unit: a label `[]] later` in glyph mode has its three first cells in `text_key`. Golden `render/m8-panels` moves on those two rows only.
