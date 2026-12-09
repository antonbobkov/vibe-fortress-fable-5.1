# T-1032 — Graphics: icons for the Units All tab and Help's tabs

**Source:** [T-1024's work file](../archive/tasks/T-1024-gui-tab-icons.md) · **Size:** S · **Needs:** T-1024 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-1024 gave the Units and embark tabs their icons from the panels' own (`icon:panel/<id>`). The Units All tab borrows the Animals panel's paw, as `icon:panel/population` is the same picture as `icon:panel/units`; Help's Keys, Legend and Start tabs have none, as no picture in the atlas stands for them.

## What to do

- In `render/sprites/art/ui-icons.ts`: `icon:tab/creatures` (a dwarf beside a beast), `icon:tab/keys` (a key cap), `icon:tab/legend` (a glyph on a plinth), `icon:tab/start` (an open door or a pick).
- The Units All tab takes `icon:tab/creatures`; `drawHelpPanel`'s tabs take the other three, checking that the row fits the sidebar (`tabsWidth`) as the Units tabs do.
- 24 › Marks, the Tab bullet.

## Tests

Unit: the icons resolve to art (T-994's sprite check); Help's tab marks carry them in graphics mode, none in glyph mode. Picture golden `iso/gui-units` does not move (Dwarves tab active); a Help golden, if one exists by then, moves.
