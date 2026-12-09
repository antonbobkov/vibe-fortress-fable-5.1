# T-1048 — Glyph mode: the `]` key's caption in the key colour

**Closed:** 2026-12-08, in 0a5afa7a.

**Source:** [T-1033's work file](T-1033-gui-bracket-keycaps.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

`label` (`src/ui/widgets/label.ts`) colours a `[k]` key in `text_key`. The Units panel's last line, `sleep 22h  [[] earlier  []] later`, names the `]` key as `[]]`: glyph mode draws its first two cells in the key colour and its closing `]` in the text colour, as the colouring stops at the first `]`. T-1033 made the graphics key cap cover all three cells (`keySpans`) but kept the glyph colours, as the render golden `render/m8-panels` holds them (rows 49 and 4211).

## What to do

- Colour a key by `keySpans`, so `[]]` is drawn in the key colour over its three cells, as `[[]` is.
- Re-record `render/m8-panels`; nothing else should move (check the other captions that name `]`: Help's Keys rows, Settings › Keybindings).

## Tests

Unit: a label `[]] later` in glyph mode has its three first cells in `text_key`. Golden `render/m8-panels` moves on those two rows only.

## Done

`label` colours each key over its `keySpans` span, so `[]]` is yellow over its three cells; a `[` before a later key (`[x [y]`) is now text-coloured as its cap already said. Unit `t1048-bracket-key-colour`; `render/m8-panels` moved on its two sleep-line rows only. Gates: lint, typecheck, content:check, docs:check, strings:check, interface:check; `test/unit/ui`, `test/unit/render`, `test/golden` (2305 tests); CI run 48246034742 green, e2e: 55 passed; world hashes unchanged.
