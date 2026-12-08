# T-1022 — Graphics: a text field as a sunken field

**Source:** [T-964's work file](../archive/tasks/T-964-gui-menus-dialogs.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

In graphics mode every widget draws as a graphic but the text field (`ui/widgets/text.ts`): its `[ value___ ]` cells are glyphs on stone, so the rename dialog, the world-generation seed and the panels' filters show ASCII brackets and underscores among plates and levers (T-964's screenshots).

## What to do

- A `field` UI mark (`ui/ui-marks.ts`) recorded by `textField` over its cells, with whether it is focused; the graphical painter draws a sunken trough with an iron rim, a lit rim when focused, and hides the brackets and the `_` fill (the value and the caret stay). 24 › Marks gains the kind.

## Tests

Unit: the mark covers the field's cells and its hit; the painter hides the brackets and fill and draws the value. Every file under `test/golden/render/` byte-identical.
