# T-1292 — A workshop's lists take the minimap's room; locked recipes go to the bottom

**Closed:** 2026-12-17, in aedc1818e.

**Source:** the owner, 2026-12-16 ("Showing minimap under the workshop list makes workshop list too small") · **Size:** S · **Status:** done

## Why

In graphics mode a workshop's panel and Build's Workshops list lie over the map and end two rows above the corner boxes (the minimap, the level gauge, the camera bar). At 1920 × 1080 that left the recipe list about ten cards, and the Workshops list about twenty rows. Locked recipes (`○`, grey with a lock) stood among the ones that can be made, in content order.

## Change

- `src/ui/screens/fortress.ts`: `boxesOn()`. The three boxes are not drawn while a workshop's panel or Build's Workshops list is open. Those two then lie over the map down to the view's last rows (`fitOver` takes the view's rows under the stock bar for them, not `GUI_PANEL_OVER_SHARE`). The boxes come back when the panel closes or shows another panel or category.
- `src/ui/panels/orders.ts`: `groupRecipes` takes what the workshop can make. The Workshop panel's list (`workshopGroups`) and Add order opened from a workshop put the categories with a recipe it can make first, then the others, and inside each category the `●` recipes first, then the `○`. Its keys walk the same order.
- 24 § The minimap and the level gauge, § Fortress screen layout; `ui-screens/panels.md` § Workshop, § Add order.

## Tests

- `test/unit/ui/graphical/owner-workshop-list-room.test.ts`, which fails without the change. A workshop's panel at 1920 × 1080 has no boxes and runs past where they stood; Build › Workshops hides them too, and Build › Furniture keeps them. A carpenter's with one log lists `●` before `○` in each category and the categories with nothing to make last.
- Expectations changed:
  - `t1241-tall-panel-over-map`: the workshop's panel now runs past the boxes. The "ends above the boxes" case moves to Build › Furniture, and the small-window case is the kitchen laid over at 1024 × 600.
  - `t1130-t1135-map-clicks`: at 1280 × 800 the workshop's panel now lies over the map, so a far-left click keeps its tile and a middle one comes to the middle left of the panel.
  - `t332-panels-orders-animals`: the locked bed is now last in Furniture.
  - `t651-shared-missing-input`: the cabinet is picked by the panel's order.

## Screenshots

`out/t-owner-1216-shots/`, play-test 12's save, 1920 × 1080:
- `ws-panel-before.png`, `ws-panel-after.png`: a carpenter's panel, graphics.
- `ws-build-before.png`, `ws-build-after.png`: Build › Workshops, graphics.
- `ws-panel-glyph-after.png`: glyph mode, where the panel always stood beside the map and only the order changed.

## Decision

- The boxes give way only to the two panels the owner named (a workshop's, Build's Workshops list), not to every tall panel. The minimap stays where it does not cost a list its rows.
- "Locked" is read as a `○` recipe, one the workshop cannot make now. The order follows the stock as it changes, so a recipe moves up when its input comes in. The studies not worked out yet were already last, under "To work out". Build's Workshops list already shows only known workshops and puts the unknown ones under "To work out" at its end, so it needed no reorder. A workshop that lacks an input there ("(no anvil)") stays in alphabetical order, since it is not locked and can be placed and built later.
