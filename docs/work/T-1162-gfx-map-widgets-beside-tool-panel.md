# T-1162 — With a tool panel open, the camera bar, gauge and minimap sit mid-map, where the tool's clicks go

**Source:** [play-test 8](../../reports/audits/2026-12-13-playtest-8.md) · **Size:** S–M · **Needs:** owner's pick of a mock-up · **Status:** open

## Why

In graphics mode the camera bar, the level gauge and the minimap sit at the right edge of the map view. When a side panel opens (Designate, Build, a workshop, Orders), the map view narrows to the left 704 px of a 1280 × 800 window and the three boxes move with its edge. They then cover about 320 × 290 px in the middle-bottom of what map is left: x 368–688, y 400–688 (`out/t-playtest-8-shots/n-19-stairs-box.png`, `n-11-place-carpenter-map.png`).

That is where a player clicks to place things. Playing a new fortress (seed `pt8-a`) by mouse, three clicks meant for the map landed on the boxes:

- **Stairs:** the first corner of a stair box landed on the minimap. The view jumped to another part of the map, and the box started from a corner the player never chose.
- **Stairs again:** a corner click landed on the gauge's track and stepped the view a level.
- **Dig:** a corner landed on the gauge.

Each looks to the player like the map ignoring the click and moving on its own. [T-1158](../archive/tasks/T-1158-gfx-tool-cursor-under-widgets.md) stops the tool cursor and ghost following the pointer under the boxes. That makes the boxes' cover visible, but they are still in the way. [T-1148](T-1148-gui-large-text-map-widgets.md) is about their size at Interface size 1.5 and 2, where this gets worse.

## What to do

Mock-ups first; this changes the look.

- **A.** While a tool is armed (a designation, a building to place, a zone), hide the gauge and minimap, or fold them to a small tab, and keep the camera bar's four buttons.
- **B.** Dock the boxes at the bottom right of the window, under the panel's foot, rather than at the map view's edge.
- **C.** Keep them where they are, but a press on them while a tool is armed and a first corner is set does nothing, and says why on the status row.

## Tests

Unit (graphics, `import '@app/graphics-kit'`): with Designate open and the stairs tool armed, a click at the map view's bottom right sets a corner (or, with C, leaves the view where it was); with no tool armed, the minimap click still moves the view.
