# Audit: graphics mode against glyph mode

**Task:** T-969 · **Date:** 2026-12-08 · **Commit examined:** master `74ab489c` · **Kind:** a parity walk of every screen, panel, tool and overlay of [`ui-keymap-and-screens.md`](../../docs/03-content/ui-keymap-and-screens.md) in both display modes, with screenshots, and the sprite atlas's coverage of the four main tables · **Source:** [the T-969 work file](../../docs/archive/tasks/T-969-graphics-parity-audit.md), the last task of [T-928's plan](../../docs/archive/tasks/T-928-graphical-mode-design.md); the input to the owner's choice of the default display (D-257 in [`decisions.md`](../../docs/decisions.md))

## The answer

- **No fact, number, key or action of glyph mode is missing in graphics mode.** The text of 119 screen states was compared cell for cell in both modes. Every word, number and key caption glyph mode shows is also in graphics mode. The only exceptions are the trades 24 › Graphical interface makes on purpose: an icon in place of a word, with the word in the tooltip, and names shortened beside a portrait. Two lines are cut further than glyph mode cuts them (finding 6). The keys and clicks run through the same code in both modes, and the graphics-only controls (the minimap, the level gauge, `Ctrl+←` `Ctrl+→`, the left-drag pan) each repeat something the keyboard already does.
- **Art coverage is complete:** all 351 rows of the four main tables have pictures of their own. No row falls back to shared art, to the generic item or to its glyph (§ Art coverage).
- **Three things need fixing before graphics can be the default.** First, a keyboard player's cursor, and the box or zone it draws, can go under the minimap and the level gauge, out of sight (finding 1). Second, Help › Legend teaches the glyph alphabet, not the pictures the graphical map draws (finding 2). Third, the Labors panel's column heads lose their names (finding 3).
- **Three more make graphics harder to read than glyphs.** The `Auto` zoom shows a sixth of the tiles glyph mode shows (finding 5). Ore and gem veins are faint in the cut (finding 4). Six small places cut words or draw a glyph where a graphic was promised (finding 6).
- **Speed is not proven yet.** The sprite atlas takes 2.5 s to build in Node, against the 1.5 s budget (T-978). The frame budget in the browser is still unmeasured (T-968).
- **Recommendation for D-257:** keep glyphs as the default for now. Switch new players to graphics once findings 1–3 are closed and T-968 has measured the frame budget in the browser (§ The default display).

## How it was examined

At master `74ab489c`, a scratch driver (kept outside the repository) loaded saves with `src/app/screenshot.ts`'s `screenOfSave`. This is the code behind `npm run screenshot -- --screen [--display graphics]`. The driver used one Vite server for every shot. It pressed keys through `Game.handleKey`, called the game's own openers for the screens outside the fortress (`mainMenu`, `openWorldGen`, `openWorldMap`, `openEmbark`, `openSettings`, `retireFortress`), and centred the camera with `centerOn`. Each state was shot at 1280 × 800 (80 × 50 cells) in glyph mode and in graphics mode. For each shot it saved the PNG and the screen's text (`Game.textRows()`; in graphics mode the map's cells read as spaces).

- **Fixtures:** `played-fortress.deepholm` (20 dwarves, Spring of Year 3, a bandit raid on the map, a stockpile, workshops, soil under the surface) and `reference-fortress.deepholm` (80 dwarves, 25,000 items, squads, dug farm rooms at z 26). A world of size 32 was generated for the world map and the embark screen.
- **States walked (119, each in both modes).** The fortress screen at the surface, underground, in the sky, zoomed in and out. Every fortress panel: Designate (and its tools Dig, Traffic, Blast), Build (each category, a building armed, its ghost), Zones (the menu, the stockpile tool, a rectangle drawn with the arrows, a stockpile's inspector and its tree), Units (both tabs), Labors, Jobs, Orders (and Add order), Stocks (collapsed and expanded), Military (and its member picker), Animals (both tabs), Threats, Civilizations, Population, Mood, Log (all and combat), Look (a tile list, a dwarf's view and its pages), Overlays (each toggle: priority digits, fluid levels, temperature, jobs, stockpile usage, light, connectivity), Calendar, Help (Keys and Legend), Debug. The labor manager and its templates. The game menu, Settings, the confirmation dialog, the text dialog. The main menu, world generation, the world map with its filter and legend, embark (all three tabs), the legend screen after a retirement, and the intro's first frame.
- **Screens read from the picture goldens instead:** the trade session and the Load screen cannot be opened in a headless load, so their graphics pictures were taken from `out/golden/iso/gui-trade.png` and `gui-load.png`, drawn today by `test/golden/iso/gui-*.test.ts`. The raid banner was taken from `gui-alert.png`.
- **Compared:** the two modes' text rows for each state, line by line, by script; then every graphics PNG, and the glyph PNG wherever the text differed or the map mattered, read by eye. Crops were enlarged for the cursor, the labor grid, the cut and the stockpile's tiles.
- **Coverage:** `npm run sprites:sheet` over all keys, and over `creature:`, `item:`, `building:` and `plant:` for contact sheets.
- **Not walked:** tooltips and hover states (a static shot has no pointer); the camera's turn (`Ctrl` cannot be pressed through the screenshot driver, finding 7); a click on the map in graphics mode (the driver's click lands on the wrong tile there, finding 7); a live trade; the tutorial's box; combat effects in motion; `F6` pressed in the middle of a tool. 23 says the turn and the effects are tested by the iso goldens, and the switch by `graphics-switch.spec.ts`.

The text comparison is strict: a state passes only if every glyph-mode word appears in the graphics-mode cells. The graphics-mode text differs from glyph mode only by:

- icons in blank cells (Build, Orders, Stocks, Jobs, Civilizations, Animals, Designate, Zones, the hover line);
- portraits (Units, Military, Population, the creature view, Threats);
- bars where glyph mode draws `▓░` (needs, skills, mood, renown, morale);
- the Units list's names shortened by the two cells the portrait takes (whole in the tooltip);
- the Labors panel's heads (finding 3);
- the labor manager's column names starting one row lower;
- the stockpile inspector's categories laid out as two columns of tiles, with a `Holds:` list added;
- the Settings rows `Graphics zoom` and `Minimap`, shown only in graphics mode, as specified;
- the two cut lines of finding 6.

The map itself was compared by eye, and the findings below come from that.

## Findings

Severity: **blocks** (a player of graphics mode cannot do or learn something a glyph player can), **confuses** (harder to read than glyph mode, or misleading for a while), **polish**.

| # | Where | What graphics mode shows | Glyph mode | Severity | Work |
|---|---|---|---|---|---|
| 1 | The map cursor with a tool, and every box, ghost or zone it draws | The minimap and the level gauge cover the map view's bottom right corner (about 20 × 14 cells, a seventh of the map view with the sidebar open). The cursor's scroll margin ignores them: `d d Enter`, `Shift+→`, `↓↓↓`, `Enter` designated 44 tiles that lie wholly under the minimap, with only the tip of the cursor's diamond showing between the two boxes. A stockpile drawn with the arrows went under the gauge the same way. | The box is in plain view | blocks (keyboard play) | [T-1037](../../docs/archive/tasks/T-1037-gui-cursor-clear-of-minimap.md) |
| 2 | Help › Legend | Terrain and Fluids list glyphs (`▓` rough wall, `<` stairs up, `~` water) that the graphical map never draws. Creatures, items and buildings have their pictures, but only one cell high. There are no rows for what a graphics player most needs explained: the cut's hatching by material class, the undiscovered block, the designation and zone tints, the ghost's colours. | The Legend is the glyph map's key | blocks (learning) | [T-1038](../../docs/archive/tasks/T-1038-gui-legend-map-pictures.md) |
| 3 | Labors panel (`l`) | Each column's head is a 16-pixel icon, and the labor's name is only in the tooltip. Five of some thirty columns show at once. | `AnC AnT Bre But Car` | confuses | [T-1039](../../docs/archive/tasks/T-1039-gui-labors-panel-heads.md) |
| 4 | The map below the surface | The rock of the view's level is the cut: one dark plane tinted 18% toward its material. Sand, loam and clay read as two greys and a faint red, and an ore vein is told from stone only by its dotted hatching. | Every wall in its material's colour; veins seen at a glance | confuses | [T-1040](../../docs/archive/tasks/T-1040-iso-cut-veins.md) |
| 5 | The map's overview | `Auto` keeps at least 20 tiles across, which is zoom 2 on a 1280-pixel window: about 600 tiles in view. Zoom 1 shows about 2,300 and still reads. | 80 × 44 = 3,520 tiles; the whole camp and both bandits in one view | confuses | [T-1041](../../docs/archive/tasks/T-1041-iso-auto-zoom-wider.md) |
| 6 | Six small places | The creature view's pinned line beside the portrait is cut (`The Hearthg»`). The raid banner's party line is cut with the sidebar open (the morale is lost). The Animals panel's Fed meter is drawn as glyph cells. The embark screen's dim `[-]` `[+]` keep their brackets as text. The world map's Legend names no site picture. `ui-keymap-and-screens.md` § Settings has no `Graphics zoom` row. | Whole lines; the Legend names no site in glyph mode either | polish | [T-1042](../../docs/archive/tasks/T-1042-gui-parity-small-gaps.md) |
| 7 | The screenshot tool | `--click` presses the glyph cell's pixel, which is another tile in graphics mode. `--keys` takes only the keymap's spellings (`Esc`, `↓`), and DOM names like `Escape` and `ArrowDown` silently do nothing. There is no `Ctrl`, so no zoom or turn. | Clicks and keys work | polish (tooling) | [T-1043](../../docs/archive/tasks/T-1043-screenshot-graphics-input.md) |

Already filed, and confirmed by this walk:

- [T-1010](../../docs/archive/tasks/T-1010-gui-item-icon-size.md): building and item icons are a few pixels in one cell. Seen in the Build list, the stockpile's tiles, its `Holds:` list and the Legend's creatures.
- [T-1033](../../docs/archive/tasks/T-1033-gui-bracket-keycaps.md): the `[` `]` key caps on the Units panel's sleep line.
- [T-1032](../../docs/archive/tasks/T-1032-gui-tab-icons-art.md): the Units All tab and Help's tabs.
- [T-987](../../docs/archive/tasks/T-987-gui-creature-pictures.md): skill pips, body outline and paper doll in the creature view.
- [T-993](../../docs/archive/tasks/T-993-immigrant-portraits.md): the immigrants' portraits.
- [T-1006](../../docs/archive/tasks/T-1006-iso-burning-blocks.md): burning walls.
- [T-968](../../docs/archive/tasks/T-968-iso-frame-budget.md) and [T-978](../../docs/archive/tasks/T-978-atlas-build-budget.md): the frame and atlas budgets.

Seen and not filed. These are design choices or not specific to graphics mode:

- **Dense floors.** At the reference fortress's surface, items stand `ISO_OBJECT_PX` tall as 23 says, so a field of barrels becomes a field of cylinders. It hides the zone tints under it and, in part, the dwarves among it. The glyph map shows each tile's zone colour under its item. This is a stress fixture, not a played fortress. Worth looking at again on a played fortress before anything is changed.
- **Look-alike pictures.** The nine Gloam kinds differ in small details of the same dark figure. The raider tags name each one on the view's level, so nothing is lost. Many small goods (salve, honey, tallow, beeswax, draughts) are coloured dots of a few pixels, and are told apart by the hover line and Look.
- **Save thumbnails.** The Load screen's save thumbnail is the ASCII snapshot that `persistence.md` specifies, in both modes. It reads well.
- **Above the surface.** At a level above the surface, graphics mode shows the ground below through the open air while glyph mode shows an empty sky. Graphics adds a fact here; nothing is lost.

## Art coverage

`npm run sprites:sheet` at `74ab489c`: 894 registered sprites from 20 art modules, 7,272 frames on 11 atlas pages (44.0 MB), built in 2,473 ms in Node.

| Table | Rows | Art of its own | Shared art (body plan, category, tag, kind) | Generic item | Glyph fallback |
|---|---:|---:|---:|---:|---:|
| creatures | 62 | 62 | 0 | 0 | 0 |
| items | 171 | 171 | 0 | 0 | 0 |
| buildings | 71 | 71 | 0 | 0 | 0 |
| plants | 47 | 47 | 0 | 0 | 0 |
| **all** | **351** | **351 (100%)** | **0** | **0** | **0** |

Every content row resolves to a key registered for it. The fallback chains (`body:`, `item-cat:`, `building-tag:`, `plant-kind:`, the glyph on its plinth) are only used by rows added after today. The contact sheets show distinct pictures for each row. The look-alikes are listed above.

## The default display

D-257 says glyphs stay the default until this audit finds every screen complete in graphics mode, and that the owner then chooses. Every screen is complete in what it says and what it lets the player do. It is not yet as easy to use as glyph mode, for three reasons:

1. **Keyboard play.** Finding 1 hides the player's own box under the minimap. A player who switches to graphics and designates with the arrows meets it in the first minutes, as the tutorial's dig step directs. It is a small fix.
2. **Learning.** A new player's way into the map's pictures is Help › Legend (finding 2), and today it teaches glyphs. A new player is exactly who a graphics default is for.
3. **Speed.** The atlas build is over its budget in Node, and the frame budget has not been measured in a browser (T-968, T-978). Glyph mode's budgets are measured and held.

**Recommendation:** keep glyphs as the default today. Make graphics the default for a new install, with a saved Display preference always respected, once findings 1 to 3 are closed and T-968's measurement holds the frame budget on the reference fortress. Findings 4 and 5 would make the first impression better and are cheap, so do them in the same batch. Glyph mode remains a first-class choice under `F6` and in Settings either way, as `graphical-mode.md` requires.

The reasons for graphics as the default once those land:

- a new player reads a dwarf, a door or a workshop without learning an alphabet;
- the parity holds: every fact is still in words, in the panels, the hover line and the tooltips;
- every content row already has its own art.

The reasons against are the overview (finding 5 narrows it but does not close it: 40 tiles across against 80 cells) and the denser look of a big fortress (§ Seen and not filed). A veteran will want glyphs, and `F6` is one key away.

## Screenshots

In [`2026-12-08-graphics-parity/`](2026-12-08-graphics-parity/), 1280 × 800 game pictures or crops of them, graphics on the left where two are side by side:

| File | What it shows |
|---|---|
| [`01-surface-graphics-vs-glyphs.png`](2026-12-08-graphics-parity/01-surface-graphics-vs-glyphs.png) | The played fortress's camp at z 27 in both modes: the overview of finding 5 (graphics at `Auto` zoom 2) |
| [`02-dig-box-graphics-vs-glyphs.png`](2026-12-08-graphics-parity/02-dig-box-graphics-vs-glyphs.png) | The same keys designate 44 tiles: visible in glyph mode, under the minimap in graphics mode (finding 1) |
| [`03-cursor-under-minimap.png`](2026-12-08-graphics-parity/03-cursor-under-minimap.png) | The enlarged corner: the cursor's diamond peeks out between the gauge and the minimap |
| [`10-zone-under-minimap.png`](2026-12-08-graphics-parity/10-zone-under-minimap.png) | A stockpile rectangle drawn with the arrows running under the gauge |
| [`04-help-legend-graphics.png`](2026-12-08-graphics-parity/04-help-legend-graphics.png) | Help › Legend in graphics mode: glyph rows for terrain and fluids (finding 2) |
| [`05-labors-panel-graphics-vs-glyphs.png`](2026-12-08-graphics-parity/05-labors-panel-graphics-vs-glyphs.png) | The Labors panel's heads: icons against `AnC AnT Bre But Car` (finding 3) |
| [`06-halls-cut-graphics-vs-glyphs.png`](2026-12-08-graphics-parity/06-halls-cut-graphics-vs-glyphs.png) | The reference fortress at z 26: the cut's dark plane against the glyph map's material colours (finding 4) |
| [`07-raid-banner-graphics.png`](2026-12-08-graphics-parity/07-raid-banner-graphics.png) | The raid banner and the raiders' tags (`gui-alert` golden): the party line cut (finding 6) |
| [`08-dwarf-view-graphics.png`](2026-12-08-graphics-parity/08-dwarf-view-graphics.png) | A dwarf's view in graphics mode: portrait, need and skill bars, the mood gauge, the "Helps:" card; every glyph-mode line kept |
| [`09-stockpile-tiles-graphics.png`](2026-12-08-graphics-parity/09-stockpile-tiles-graphics.png) | The stockpile inspector's category tiles and `Holds:` list, enlarged: the one-cell item icons of T-1010 |
