# T-1010 — Graphics: items, buildings and creatures read small in a one-cell icon

**Source:** [T-956's work file](../archive/tasks/T-956-art-ui-icons.md) · **Size:** S · **Needs:** T-956 · **Status:** open

Phase 4, the graphical interface. Presentation only.

## Why

An icon mark keyed `item:`, `item-cat:`, `building:` or `creature:` draws the map's picture fitted to its cell: an item sprite drawn for the steep tile (24 to 40 px tall) shrinks to the nearest pixel into a 16 px cell, so in the Workshop panel's recipe cards and the stockpile's tiles a barrel or a bolt is a few pixels and loses its shape (see `gui-workshop`, `gui-stockpile`). The interface's own icons, drawn at 16 × 16, read well.

## What to do

Decide one of: give the panels' item and category pictures two cells where the layout has room; or draw the map picture at the nearest whole fraction with a one-pixel outline kept; or add 16 × 16 inventory pictures for the item categories (`icon:item-cat/<path>`) that the item icons fall back to in the interface. Write the choice into 24 › Marks.

## Tests

The picture goldens that hold item icons move, predicted; a unit test of the chosen fitting.

## Done

Chosen: two cells square where a panel's graphics layout gives the row two lines (24 › Marks, Icon). Help's Legend draws every map picture (terrain, fluid, cut, creature, item, building) 2 × 2 with its row two lines at least, its later lines hanging under its words; interface icons keep one cell. The Workshop panel's recipe cards are two lines, the output's picture 2 × 2, the inputs on the line under the name. The stockpile's category tiles are two rows, the category's picture 2 × 2. The fitting is unchanged (a whole factor up, the nearest pixel down), so most items show at their own size. Build, the trade session and the `Holds:` grid keep one cell: `T-NEW-gui-two-cell-pictures-elsewhere.md`. Unit `t1010-two-cell-pictures`; goldens `iso/gui-help-legend`, `iso/gui-workshop`, `iso/gui-stockpile`.
