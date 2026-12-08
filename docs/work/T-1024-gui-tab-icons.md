# T-1024 — Graphics: the Units panel's tabs show their icons

**Source:** [T-966's work file](../archive/tasks/T-966-gui-panels-rest.md) · **Size:** S · **Needs:** T-966 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

T-966 (closing T-1011) gave the `tabs` widget an icon (`TabSpec.icon`: in graphics mode the tab takes two cells more, its icon in the first) and `drawTab` draws it, but no tab passes one yet: the widget's users are the Units panel (T-959's file), Help (T-964's) and the embark screen (T-965's). 24 › Marks says a tab is "a raised tab with its icon".

## What to do

- The Units panel's tabs: Dwarves `icon:panel/units`, All `icon:panel/population` (or a new `icon:tab/creatures`), in graphics mode only. Check that the tab row still fits the sidebar at its narrowest with the two cells each tab gains, and that the filter field beside it moves with it.
- Help's and the embark screen's tabs, if their tasks have not given them icons.

## Tests

Unit: each tab mark carries its icon in graphics mode and none in glyph mode; a click on a tab's icon chooses it. Picture goldens `iso/gui-units` and `iso/gui-units-portraits` move, predicted.
