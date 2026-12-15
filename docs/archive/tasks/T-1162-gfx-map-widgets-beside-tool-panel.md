# T-1162 — With a tool panel open, the camera bar, gauge and minimap sit mid-map, where the tool's clicks go

**Closed:** 2026-12-14, in 34d77105.

**Source:** [play-test 8](../../../reports/audits/2026-12-13-playtest-8.md) · **Size:** S–M · **Needs:** owner's pick of a mock-up · **Status:** open

## Why

In graphics mode the camera bar, the level gauge and the minimap sit at the right edge of the map view. When a side panel opens (Designate, Build, a workshop, Orders), the map view narrows to the left 704 px of a 1280 × 800 window and the three boxes move with its edge. They then cover about 320 × 290 px in the middle-bottom of what map is left: x 368–688, y 400–688 (`out/t-playtest-8-shots/n-19-stairs-box.png`, `n-11-place-carpenter-map.png`).

That is where a player clicks to place things. Playing a new fortress (seed `pt8-a`) by mouse, three clicks meant for the map landed on the boxes:

- **Stairs:** the first corner of a stair box landed on the minimap. The view jumped to another part of the map, and the box started from a corner the player never chose.
- **Stairs again:** a corner click landed on the gauge's track and stepped the view a level.
- **Dig:** a corner landed on the gauge.

Each looks to the player like the map ignoring the click and moving on its own. [T-1158](T-1158-gfx-tool-cursor-under-widgets.md) stops the tool cursor and ghost following the pointer under the boxes. That makes the boxes' cover visible, but they are still in the way. [T-1148](T-1148-gui-large-text-map-widgets.md) is about their size at Interface size 1.5 and 2, where this gets worse.

## What to do

Mock-ups first; this changes the look.

- **A.** While a tool is armed (a designation, a building to place, a zone), hide the gauge and minimap, or fold them to a small tab, and keep the camera bar's four buttons.
- **B.** Dock the boxes at the bottom right of the window, under the panel's foot, rather than at the map view's edge.
- **C.** Keep them where they are, but a press on them while a tool is armed and a first corner is set does nothing, and says why on the status row.

## Tests

Unit (graphics, `import '@app/graphics-kit'`): with Designate open and the stairs tool armed, a click at the map view's bottom right sets a corner (or, with C, leaves the view where it was); with no tool armed, the minimap click still moves the view.

## Decisions

- 2026-12-12, mock-ups (proposed, waiting for the owner; no game change yet). Sheet: `out/t1162-mockups-shots/widgets-sheet.png` in the main checkout, each picture alone beside it as `widgets-<option>-<window>.png`; made by `node test/mockups/widgets/run.mjs` on the branch `t1162-mockups` (not for master). Every picture is `reference-fortress` at the surface with Build open and a carpenter's workshop armed, at Interface size 1, on a 1920 × 1080 and a 1280 × 800 window.
  - **Now**: the boxes follow the map view's edge to the middle-bottom of the screen: 6% of the map view (1920 × 1080), 17% (1280 × 800).
  - **A**: while a tool is armed (a designation, a building, a zone), the gauge and the minimap fold into a button in the middle of the camera bar (the minimap in small; a click folds them out until clicked again), and the bar drops into the map view's corner: 1% / 3%. The level stays on the status row. Nothing armed: as Now. Laid out from the game's own boxes over the game's screen with the boxes off.
  - **B**: the boxes dock at the window's bottom right, under the panel, where they sit with no panel open; the panel ends above them and its list scrolls sooner. The map view is clear, armed or not; the panel is 320 px (20 rows) shorter, which at 1280 × 800 leaves the Build list three entries. A column of camera buttons beside the gauge would give 4 rows back. Drawn by the game with only where the boxes and the panel go changed.
  - **C**: while a tool is armed, the boxes fade to a third and a press on them goes through to the map (places, or sets a corner). Still 6% / 17% of the view drawn over. The listed C (a press on them does nothing and says why) is not drawn: it leaves the first corner unplaceable under the boxes, the first of play-test 8's three misses.
  - **Recommendation: A.** The boxes leave the map only while the player is placing, which is when they are in the way, and nothing changes otherwise; the bar left in the corner covers 1–3%. B clears the map for good but costs every panel a third of its height at 1280 × 800; C keeps the clutter and asks the player to trust a faded box.
  - With [T-1148](T-1148-gui-large-text-map-widgets.md)'s A (picked: at Interface size 1.5 the boxes keep their size-1 pixels, numbers and buttons at 1.5, minimap 8 cells): A's bar and fold button are buttons, so at 1.5 they grow with the text (the bar 72 px tall, still only the corner). B's strip stays about 320 px tall at 1.5 only because of T-1148's A (cell-sized boxes would take about 480 px of the panel). C's fade is the same at any size. On the large-text grid an open panel already hides the boxes (`MIN_VIEW_COLS`), so T-1162 matters there only on windows wide enough to show them.

## Decision (owner, 2026-12-14)

Don't fix. The owner looked at the mock-ups and keeps the camera bar, gauge and minimap where they are. Closed as won't fix.
