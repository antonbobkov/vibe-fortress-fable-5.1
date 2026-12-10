# Graphics play-test 2, 2026-12-10

**Build:** `master` @ `f753d305` (after T-1077 … T-1092) plus this branch (`t-gfx-playtest-2`) · **CI:** see the branch's commit (`Gates:`) · **Tools:** Playwright against `vite --mode test` with `?display=graphics` and the test hook `window.__deepholm`; the clip recorder (`npm run record`) · **Scope:** graphics mode as a new player meets it after the day's work, to answer D-257 (should graphics be the default display for new players?). Earlier today: [the map in motion](2026-12-10-graphics-playtest.md) and [the interface](2026-12-10-graphics-interface-playtest.md).

**Method.** I played by scripts that press the keys and click where a player would, at 1280 × 800 and 1920 × 1080, taking a screenshot and the screen's text at each step: the main menu, a new world (seed `playtest-2`, standard size), the world map with its legend, filter, cursor and a click, embark (every tab, the presets list, the skill list to its end), the first frames of the fortress and 300 ticks of it, every panel, Look, a stockpile and its editor, the labor manager, Settings, the game menu, retiring and the legend; then the played fixtures (`played-fortress`, `played-halls` with its raid, fog and caravan, the busy 80-dwarf `reference-fortress`) the same way, and Load and import. I compared the new fortress's first view and the world map with glyph mode at the same size. On the map I recorded clips of the new fortress (the party at the wagon, a raid there, digging into the hill, snow) and close stills at zooms 3 and 4. I looked at every screenshot whole, at contact sheets, and zoomed into what looked wrong. The pictures live under `out/pt2/` (not committed; the scripts and commands below make them again).

## Summary

Nothing broke. Every flow from the main menu to a retired fortress's legend can be finished with the keys or the mouse at both sizes, no page logged an error in about twenty sessions, and the day's work landed: at 1920 × 1080 the interface is drawn at 24 px cells and fills the window with no strip, the world map's cursor is easy to find, the Load screen shows picture previews, the legend is dressed, the labor manager has icon heads and lamps, the check boxes are one kind of switch, and keys in hints and cards are caps. On the map the dusk now falls smoothly, snow caps the firs, and a dwarf behind the wagon shows as a silhouette.

What still reads worse than it should is the **first picture of a new fortress**: on a hilly embark half the view is the hill's cut, a quilt of three greys (`T-1097-iso-cut-soil-quilt`), each tree stands on its own bare diamond (`T-1099-iso-tree-ground-plots`), and when time starts the seven dwarves walk into the wagon and become one white scribble on its planks (`T-1098-iso-wagon-crowd-ghost`). None is worse than the glyph map's speckle and single `☺`, and none stops play. Two small interface leftovers are filed too.

## Verdict on D-257

**Yes.** Graphics mode can be the default for new players now. The two first impressions the morning's play-test named as blockers (`T-1082` the black third, `T-1083` the 1920 × 1080 window) are fixed and hold up in play: the first view of a new fortress is three quarters map at both sizes (its top-right corner black, where the wagon sits near the map's north edge, as the framing rule allows), and the 24 px interface reads well at 1920 × 1080. Every screen a new player meets is complete in pictures, every action has its key on screen, and glyph mode stays one key (`F6`) away. The findings below are polish; the cut quilt and the wagon crowd are the two to take first, since a new player sees both in the first minute.

## Found, ranked

Each with how to see it (shots under `out/pt2/shots/<W>x<H>/`).

1. **A soil hill's cut is a quilt of three greys over half the first view.** The cut leans toward each tile's own soil (loam, peat, silt), so neighbours differ by a visible step; at noon, at night and under snow. `1920x1080/a15-fortress-first.png`, `1280x800/g01-turned.png`, zoom 3: `out/pt2/clips/z3-forest-frames/000.png`. Glyph mode shows the same mix as speckle (`1280x800/h01-glyph-first.png`). Filed: `T-1097-iso-cut-soil-quilt`.
2. **Seven dwarves on the wagon's tile are one white ghost.** In the first minutes the idle party stands on the wagon's centre tile; the map shows no dwarves to count or click. `1920x1080/a16-fortress-300.png`, `1280x800/g03-wagon-crop.png`, clip `wagon-pile-day-one`. Filed: `T-1098-iso-wagon-crowd-ghost` (the pile-up itself is kept as fun).
3. **Every tree stands on its own bare diamond**, so a forest reads as potted plants. `out/pt2/clips/z4-wagon-frames/000.png`. Filed: `T-1099-iso-tree-ground-plots`.
4. **The stockpile tiles glue a long name, its `▸` and its switch** ("Furniture▸", "Container▸" against the track). `1920x1080/l01-pile.png`. Filed: `T-1100-gui-stockpile-tile-arrow`.
5. **Menu paths and Shift keys are not caps like the rest**: "[b > Workshops]" stays raw text in hints beside caps for `[p]` and `[m]`; the game menu's caps read `S-s`, `S-x`, and its words start in two columns. `1920x1080/j-01-step400.png` (the hint), `1920x1080/ph-13-game-menu.png`. Filed: `T-1101-gui-shift-keys-and-menu-paths`.

Seen and fine: the main menu, world generation, the world map (its cursor, legend, filter's switches, a click), embark (tabs, presets list over the screen, skills scrolling to Weaponsmithing in 45 rows at 1920, two-row supply and animal lines), the first fortress frames and the hint caps, Build, Designate, Zones, Orders, Military, Labors (icon heads), the labor manager (lamps by skill tint, the info line naming the cell), Units, Look on a dwarf (portrait, bars, pips, doll), Threats, Log, Mood, Calendar, Animals, Help, Stocks, Overlays, the stockpile editor's switches and materials checklist, Settings (switches, Interface size Auto, Graphics zoom), the game menu, the retire dialog, the legend (calendar icons, the dog's portrait, rules), Load previews and import; turning (`Ctrl+←` `Ctrl+→`) and zoom (`Ctrl` and the wheel); the raid banner, red edge and tags on `played-halls`; fog at night on its surface; the 80-dwarf fortress at 24 px cells. Same as glyph mode and not filed: the world map shows 43 of 64 regions across at either size (glyph mode too, `1280x800/m01-world-glyph.png`); `Home` on `played-halls` centres on undiscovered rock under the wagon; the river's active surface still shows lighter blocks (kept by T-1061).

## Fixed

- **The clip recorder's zoom range was documented as 1 or 2**; it takes 1 to 4 (`scripts/record.mjs`'s header, `tooling.md` § Clips). No behaviour changed, so no test.

No art or layout fix in this pass: each finding above needs a choice (a tint rule, a crowd rule, a tile layout) more than a one-cell nudge, so each is filed with its steps.

## Filed

| File | Title |
|---|---|
| `docs/work/T-1097-iso-cut-soil-quilt.md` | A soil hill's cut is a quilt of three greys over half the first view |
| `docs/work/T-1098-iso-wagon-crowd-ghost.md` | Seven dwarves on the wagon's tile are one white ghost: the first minute shows no dwarves |
| `docs/work/T-1099-iso-tree-ground-plots.md` | Every tree stands on its own bare diamond: a forest reads as potted plants |
| `docs/work/T-1100-gui-stockpile-tile-arrow.md` | The stockpile tiles glue a long name, its ▸ and its switch together |
| `docs/work/T-1101-gui-shift-keys-and-menu-paths.md` | Shift keys read "S-s" and menu paths "[b > Workshops]" where every other key is a cap |

## Clips and stills for the daily page

The fortress is the new world of seed `playtest-2` (Flintkeep at Bonepool, a taiga), exported from the Load screen to `out/pt2/newfort.deepholm`.

| File | Shows | Command (`npm run record -- --save out/pt2/newfort.deepholm …`) |
|---|---|---|
| `wagon-pile-day-one.png` | The party walks into the wagon on day one; their silhouettes show through the planks | `--center 45,5,30 --zoom 2 --size 480x300 --ticks 200 --every 2 --fps 10` |
| `raid-dwarves-burst-from-wagon.png` | A Gloam raid at the wagon: the seven tumble out together and stand in a line; the dusk falls smoothly mid-fight | `--skip 300 --scene raid --center 42,5,30 --zoom 2 --size 480x300 --ticks 240 --every 2 --fps 12` |
| `first-dig-into-the-hill.png` | The first clip of mining: the dig marks on the hill vanish tile by tile as the miners cut a room into it, which stays lit as the evening comes | `--scene dig --center 42,9,30 --zoom 2 --size 480x300 --ticks 900 --every 6 --fps 10` |
| `gui-world-map-legend-1920.png` | The world map at 1920 × 1080: the new cursor, the legend with its pictures | still |
| `gui-big-fortress-24px.png` | The 80-dwarf reference fortress at 1920 × 1080, 24 px cells, the hint's key caps | still |

## Fun

| What | Where | Keep / fix / decide |
|---|---|---|
| On day one all seven dwarves climb into the wagon and wait there, ghosts through the planks | `wagon-pile-day-one` | keep (the picture filed as `T-1098-iso-wagon-crowd-ghost`) |
| When the raid comes they burst out of the wagon in one clump and form a line | `raid-dwarves-burst-from-wagon` | keep |
| The first room dug into the hill stays bright while the meadow outside goes dark at dusk | `first-dig-into-the-hill`, frames 090 to 150 | keep |
