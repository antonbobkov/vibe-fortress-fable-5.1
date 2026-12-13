# T-1158 — The tool cursor and the ghost follow the pointer under the camera bar, the gauge and the minimap

**Closed:** 2026-12-12, in e5226f16.

**Source:** T-1147's work ([T-1147](T-1147-gfx-hover-after-turn-and-under-widgets.md)) · **Size:** S · **Needs:** — · **Status:** open

## Why

T-1147 took the hover off the map while the pointer is on a box drawn over the graphical map (the minimap, the gauge, the camera bar, the raid banner, a feed card): no outline, and status row 3 falls back to the map cursor's tile. What else follows the pointer still reads the map tile hidden under the box. With a tool armed or a panel picking, moving the pointer onto the camera bar moves the map cursor (and a building's ghost) to the tile under the bar, so the cursor peeks out above it and row 3 names that hidden tile; a designation or zone drag whose pointer passes over a box takes its end from under the box. 24 § The minimap and the level gauge already says the keyboard cursor is never left under the boxes.

A second point found on the way: `overMapBox` reads the boxes drawn at the last frame. Between a panel opening (the map view narrowing, the boxes moving or going) and the next draw, a pointer move tests against boxes that are no longer there. The hover is worked out again at each draw, so it is right by the next frame; anything that acts on the move itself would need the boxes of the map rect as it is now.

## What to do

- A pointer on a box over the map does not move the map cursor, the ghost or a drag's end; they stay where the pointer left the map, as when it leaves the map view.
- Test the boxes for the current map rect (lay them out again when the rect changed since the last draw), not only the last frame's.
- Note it in 24 § The minimap and the level gauge.

## Tests

Unit (graphics, `import '@app/graphics-kit'`):

- With the dig tool armed, the pointer moved from the map onto a camera-bar button leaves the cursor on the last map tile.
- A drag from the map onto the minimap and back keeps a map tile as its end.
- A pointer move right after a panel opens (no draw between) on a cell where the boxes were is a map move.
