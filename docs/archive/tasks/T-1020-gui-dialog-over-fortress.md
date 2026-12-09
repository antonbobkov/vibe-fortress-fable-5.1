# T-1020 — Graphics: the game menu and dialogs over the dimmed fortress

**Closed:** 2026-12-08, in f008b242.

**Source:** [T-964's work file](T-964-gui-menus-dialogs.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

A screen pushed over the fortress (the game menu, a confirmation, the text dialog, Settings and Load from the game menu) is drawn alone on a black buffer (`app/game.ts` `render`), so in graphics mode the fortress vanishes behind a small panel on dark stone. The mock's dialogs float over the map.

## What to do

- In graphics mode, draw the fortress frame under a modal screen (the game menu, `confirm`, `text_input`) and dim it (the map painter's last picture and the UI under a translucent dark wash), the modal's panel over it; full-screen screens (Settings, Load) stay as they are. Glyph mode unchanged. 24 › Menus and dialogs says so.

## Tests

Unit: in graphics mode a confirmation over the fortress leaves the map's pixels under its panel's surroundings dimmed, not black; glyph mode's cells unchanged. Picture golden `gui-confirm`.

## Decisions (made while building it)

- **Which screens:** the game menu, `confirm` and `text_input` when the first screen under them that is none of the three is the running fortress (`Game.overFortress`), so a confirmation from the game menu floats too, and a dialog over the main menu or Load does not. Settings and Load (whole screens) are unchanged. Only the top screen is drawn over the backdrop, as glyph mode draws only the top screen.
- **The backdrop is drawn fresh, not kept:** `Game.render` composes the fortress's frame (`fortressFrame(false)`, the same code as the fortress's own frame, but without moving the tutorial on), paints the map and the fortress's cells with the UI painter, then `GraphicalUiPainter.dim` lays a black wash of `GUI_DIM_ALPHA` (60%) over the canvas. Drawing it each frame keeps it right through a resize and while the fortress runs under a confirmation; the fortress's surface never becomes the frame's surface, so clicks go to the dialog.
- **The dialog is drawn see-through:** its cells are glyph mode's, unchanged (black buffer); the painter's new `seeThrough` leaves a blank black cell outside every `panel` mark undrawn, like a hole, so the dimmed fortress shows there and the panel's inside is still its stone.
- Spec: 24 › Menus and dialogs, `graphical-mode.md` § `UiMark`.

## Tests

`t983-gui-interaction.test.ts` (T-1020): in graphics mode a confirmation leaves a map pixel round its panel at exactly the fortress's pixel under a 60% black wash, its cells equal to glyph mode's; the game menu floats over the fortress and Settings from it does not. Picture golden `iso/gui-confirm` (new): the quick-load question over the played fixture, the map's own pixels round the panel zeroed.
