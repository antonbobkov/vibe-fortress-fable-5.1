# Graphical UI mock (T-920)

A mock of a graphical, non-ASCII interface for Deepholm: the same screens and the same information
as today, drawn with tiles, sprites, icons, bars and portraits instead of letters. It is a picture
of a direction, not a change to the game. Nothing under `src/` was touched.

Each pair below is the same moment of a real save. The "before" picture is the game's own screen,
drawn by its own code. The "after" picture draws the same moment again from data read out of that
save: the tiles, buildings, items and creatures of the map, and the text of the open panel.

| Screen | Before | After |
|---|---|---|
| Fortress view, units panel, status bar | [fortress-before.png](fortress-before.png) | [fortress-after.png](fortress-after.png) |
| A dwarf's sheet | [dwarf-before.png](dwarf-before.png) | [dwarf-after.png](dwarf-after.png) |
| A workshop | [workshop-before.png](workshop-before.png) | [workshop-after.png](workshop-after.png) |
| A stockpile | [stockpile-before.png](stockpile-before.png) | [stockpile-after.png](stockpile-after.png) |
| A raid alert | [siege-before.png](siege-before.png) | [siege-after.png](siege-after.png) |

The saves are the test fixtures `test/fixtures/reference-fortress.deepholm` (the fortress view,
the workshop and the stockpile, 1,500 ticks on, so the log has a caravan and a bandit raid in it)
and `test/fixtures/played-fortress.deepholm` (the dwarf and the raid, 120 ticks on). Both are
surface fortresses, so the map shows grass, a river and workshops in the open rather than halls.

## Design choices

- **One material language.** Panels are dark carved stone. Frames and buttons are iron, with a
  bevel and rivets. The accent is brass, and the one warm light source is lantern orange. Red is
  kept for danger and green for good, as in today's palette. The colours are CSS tokens, so a
  theme is one block.
- **Two typefaces.** A serif (Palatino, Book Antiqua) for names and headings: dwarves, workshops,
  section titles. A plain sans (Segoe UI) for everything that is read quickly: values, activities,
  buttons. Only system fonts are used.
- **The map is pixel art at 16 px a tile, shown at 2x.** Every sprite is drawn in code: grass,
  soil, paved and smoothed floors, rough and smoothed walls with a lit front face, water, trees
  whose crowns overlap the tile to the north, shrubs, workshops as 3x3 platforms with a prop for
  their trade (anvil and coals, saw and planks, cauldron, still, loom, gears), furniture, items by
  category, dwarves (hair, beard, tunic and hood picked from a hash of the name, iron for soldiers,
  lying down asleep), beasts by species, and raiders in red hoods. Creatures get a one-pixel dark
  outline so they read on any ground. Lantern glow comes from forges, furnaces and kitchens, under
  a vignette.
- **Portraits.** Each dwarf has a 32x32 bust drawn from the same hash as its map sprite, so a dwarf
  looks the same in the list, the sheet and on the map. Four beard cuts, helmets for soldiers.
- **Panels keep the text panel's order and words.** The units list still lists name, title mark,
  mood and activity, but with a portrait, an activity icon and a coloured mood. The dwarf sheet
  shows the same needs, skills, attributes, thoughts, health and gear, as bars, level pips, a mood
  gauge, a paper doll and equipment slots. A thought's "Helps:" line becomes a hint card.
- **Dialogs float next to what they are about.** The workshop and stockpile windows open beside
  the building or zone on the map, which gets a brass selection ring, instead of replacing the
  sidebar. Recipes are cards with item icons; a recipe that cannot be made is dimmed with a lock,
  and its reason is a tooltip. Stockpile categories are toggle tiles; what the stockpile holds is
  shown as an item grid with counts.
- **Every key is still on screen.** Buttons keep their key as a small key cap (`b`, `Enter`,
  `S-s`), so the keyboard-first play of today is not lost.
- **Controls.** A top bar with the date, weather, population, hall spirit, hostiles (a glowing red
  pill), the caravan and the speed buttons; a toolbar of tool buttons with icons and hover
  tooltips; tabs with icons over the side panel; a z-level slider; a minimap of the whole level
  with the view's frame and hostiles marked; a hover line with a tile icon.
- **Notifications are a feed of cards** at the top left of the map, one icon and tone per kind:
  danger red, alert amber, mood violet, trade brass. Repeats collapse to a count (`x3`).
- **The alert moment** gets a red banner across the map with the raid's name, numbers and morale,
  and the three things to do (sound the alarm, go there, pause); raiders get a red ring and a name
  tag on the map and red dots on the minimap; the edges of the map go red; the Threats tab shows
  raider portraits, a morale gauge, renown as a bar, and the caverns as lock chips.

## How it is made

`tools/mockups/graphical-ui/generate.mjs` loads each save headless through `src/app/screenshot.ts`
(as `scripts/screenshot.mjs` does, via Vite), presses the keys and clicks of the scene, writes the
"before" PNG with the game's own rasterizer, and reads the scene: the panel text (on a tall screen,
so nothing scrolls), the log, the units list, the whole level for the minimap, and a 36x27 tile
window of the map (`extract.mjs`). `mock.html`, `mock.css` and `mock.js` draw the "after" page from
that record, and Chromium (Playwright) takes the PNG. Everything is drawn in code; there are no
image or font files.

```
node tools/mockups/graphical-ui/generate.mjs              # read the saves and draw every scene
node tools/mockups/graphical-ui/generate.mjs --draw-only  # redraw from the last run's records
node tools/mockups/graphical-ui/generate.mjs --only dwarf # one scene
```

The pages are kept in `out/mockups/graphical-ui/<scene>.html`. The fortress page is also kept here
as [fortress-mock.html](fortress-mock.html): one self-contained file (inline CSS, script and scene
data, no external assets) that shows the hover states live in a browser: buttons, tabs, list rows,
and the tile under the mouse framed and described in the hover line.

## What a real implementation would take

Rough size: a few weeks of focused work for the map and the chrome, and more for the panels,
which are most of the UI code (about 24,000 lines under `src/ui/panels`, `src/ui/screens` and
`src/ui/widgets`, all of it writing text cells).

The seams:

1. **Map: the compositor already knows what each tile is.** `src/render/compositor.ts` computes
   each map cell in layers (terrain, fluid, building, item, creature, overlays, light) and then
   flattens them into a glyph and two colours. A sprite renderer needs the layers, not the glyph:
   a `SpriteCell` buffer beside the `CellBuffer` (terrain kind and material, building type and
   offset in its footprint, top item's category, creature species and state colour), filled by the
   same steps. `src/render/renderer.ts` then draws the map rect from sprites and leaves the rest of
   the screen to the cell path. `things.ts` (buildings and items) and `environment.ts` (fluids,
   fire, weather) map one to one onto sprite layers. This mock's `extract.mjs` reads exactly that
   data from the readers.
2. **Sprites.** A sprite atlas built at startup from code, as `atlas.ts` builds glyph sheets
   today, keyed by the content ids (`buildings.json`, `items.json` categories, `creatures.json`).
   Content rows can carry a sprite id beside their glyph, with the glyph as the fallback, so new
   content still shows before it has art.
3. **Panels: two routes.** The cheap route keeps the cell layout and draws the widgets in
   `src/ui/widgets` (bar, button, tabs, toggle, list, table) as graphics on the cell grid: real
   bars, bevelled buttons, icons for the glyphs, a proportional font within the cells. That gets
   the chrome and bars of these mocks without touching the panels. The full route, the look of
   the dwarf sheet and the dialogs here, gives each panel a view model (the data it shows and its
   actions) that a DOM or canvas layout draws; `Surface` (`src/ui/surface.ts`) already separates
   drawing from the hit, scroll and tooltip regions that carry the actions, so the keyboard and
   mouse handling can stay.
4. **Tests.** The golden tests compare cells and text (`game.textRows()`), so they keep working as
   long as the text path exists. A graphical path needs its own picture goldens.
