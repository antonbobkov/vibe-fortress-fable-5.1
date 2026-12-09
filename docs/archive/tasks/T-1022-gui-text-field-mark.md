# T-1022 — Graphics: a text field as a sunken field

**Closed:** 2026-12-08, in f008b242.

**Source:** [T-964's work file](T-964-gui-menus-dialogs.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

In graphics mode every widget draws as a graphic but the text field (`ui/widgets/text.ts`): its `[ value___ ]` cells are glyphs on stone, so the rename dialog, the world-generation seed and the panels' filters show ASCII brackets and underscores among plates and levers (T-964's screenshots).

## What to do

- A `field` UI mark (`ui/ui-marks.ts`) recorded by `textField` over its cells, with whether it is focused; the graphical painter draws a sunken trough with an iron rim, a lit rim when focused, and hides the brackets and the `_` fill (the value and the caret stay). 24 › Marks gains the kind.

## Tests

Unit: the mark covers the field's cells and its hit; the painter hides the brackets and fill and draws the value. Every file under `test/golden/render/` byte-identical.

## Decisions (made while building it)

- **The mark** is `{ kind: 'field', rect, focused, fill }`: `rect` is the field's `[ value___ ]` cells, the same as its click region; `fill` is how many `_` cells end it (the caret's inverted cell, when it sits on the fill, is among them, and is drawn by its colour). Recorded by `textField` before its cells, in both modes.
- **The painter** hides the `[` and `]` and every `_` of the fill (not an `_` the value holds), draws a trough over the whole row (the glyphs fill their cells, as under a key cap), inset a quarter cell at each end: a black outline, an iron rim (lantern while focused), the trough colour with a shadow under its top edge; then the caret, any cell inverted to a colour of its own, as a brass block, the value's glyphs over it.
- Spec: 24 › Marks (a Field bullet), `graphical-mode.md` § `UiMark`.

## Tests

`t983-gui-interaction.test.ts` (T-1022): the mark covers the field's cells and its click; the painter draws no bracket and no fill glyph, the value as without the mark, the caret brass and the trough round it. Every file under `test/golden/render/` byte-identical.
