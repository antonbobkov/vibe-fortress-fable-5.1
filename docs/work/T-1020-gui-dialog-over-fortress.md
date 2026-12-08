# T-1020 — Graphics: the game menu and dialogs over the dimmed fortress

**Source:** [T-964's work file](../archive/tasks/T-964-gui-menus-dialogs.md) · **Size:** S · **Needs:** — · **Status:** open

Presentation only.

## Why

A screen pushed over the fortress (the game menu, a confirmation, the text dialog, Settings and Load from the game menu) is drawn alone on a black buffer (`app/game.ts` `render`), so in graphics mode the fortress vanishes behind a small panel on dark stone. The mock's dialogs float over the map.

## What to do

- In graphics mode, draw the fortress frame under a modal screen (the game menu, `confirm`, `text_input`) and dim it (the map painter's last picture and the UI under a translucent dark wash), the modal's panel over it; full-screen screens (Settings, Load) stay as they are. Glyph mode unchanged. 24 › Menus and dialogs says so.

## Tests

Unit: in graphics mode a confirmation over the fortress leaves the map's pixels under its panel's surroundings dimmed, not black; glyph mode's cells unchanged. Picture golden `gui-confirm`.
