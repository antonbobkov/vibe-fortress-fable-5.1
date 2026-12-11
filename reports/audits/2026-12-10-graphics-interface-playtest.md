# Graphics interface play-test, 2026-12-10

**Build:** `master` @ `8e93d0f1` plus this branch (`t-gui-playtest`) · **CI:** run 48544875613 green on 2ad19244 (e2e: 55 passed) · **Tool:** Playwright against `vite --mode test` with `?display=graphics`, the test hook `window.__deepholm` for screen names and text; the fixtures of `test/fixtures/` loaded through the Load screen's import · **Scope:** every panel, screen and flow a new player meets in graphics mode, at 1280 × 800 and 1920 × 1080, to answer D-257 (should graphics be the default display for new players?). The map in motion was played on the same day (`2026-12-10-graphics-playtest.md`).

**Method.** I played the new-game flow by hand-written scripts that press the keys a player would, taking a screenshot and the screen's text at each step: the main menu, world generation, the world map and its legend, embark (its tabs, presets and loadouts), the first frames of the fortress; then, on `played-fortress` and `played-halls`, every sidebar panel and each of its tabs, Look on dwarves, creatures, buildings and zones, the calendar, the log, the labor manager, the game menu, save (`Ctrl+S`, `F5`), load (`F9`), settings, retiring, the legend, the main menu after it and Legends. The picture goldens of `test/golden/iso/gui-*` covered the alert banner, immigrants, the trade session, the stockpile editor, the workshop and Help's legend. I looked at each screenshot whole and zoomed in on the parts that looked wrong. The screenshots live under `out/gui/shots/<W>x<H>/` (not committed; every one is made again by the steps in the work file that cites it).

## Summary

Graphics mode is ready for a new player in all but a few places. Every flow can be finished with the keys or the mouse, nothing is missing that the glyph display shows, and most screens are better than their glyph versions: the minimap and level gauge, the raid banner and the red edge, the feed's cards, the creature view with its portrait, needs bars, skill pips and body outline, the stockpile tiles, the recipe cards, the threats portraits and the game menu all read at a glance.

What lets it down is a handful of screens that were not given a graphical layout (**the Load screen's previews are glyph maps, the end-of-fortress legend is plain text, the labor manager's headers are letter stacks**), **the 1920 × 1080 window**, where the interface stays at 16 px cells and looks small, and **the first frame of a fortress**, where the camera can leave a third of the view black. Smaller: keys in hints and log lines are raw `[d]` brackets, Settings says every switch twice, the world map's cursor is hard to see.

Fixed here: six small things (below), and T-1074 (the arrow's and bolt's icons). Filed: 12 follow-ups.

## Found

Each with the screenshot that shows it (`1280x800/` unless named).

1. **The embark presets list was struck through** by the stat bars, portraits and buttons of the screen under it: the bars cut its words in half. `start-08-embark-presets.png` (before: `out/gui/before/start-08-embark-presets.png`). **Fixed.**
2. **The trade session could not be finished with the mouse**: its keys line (`[Enter] Offer [g] Gift [x] Done [Esc] Hide`) was plain dim text, no key caps and no click targets. `out/golden/iso/gui-trade.png`. **Fixed.**
3. **Build's first category was cut to "Constructi»"** at every window size (two categories a line do not fit beside their two-cell pictures). `pf-p-build-0.png`; after: `pf2-p-build-0.png`. **Fixed.**
4. **Look on a creature washed it out**: the cursor's half-opaque yellow fill lies over the creature it marks. `pf-look-creature-a.png`, crop `out/gui/c5.png`; after: `pf3-look-creature-a.png`, crop `out/gui/c8.png`. **Fixed.**
5. **Raiders' name tags were drawn over the minimap and the level gauge.** `pf-look-dwarf-0.png` (a tag over the minimap's top edge). **Fixed.**
6. **Designate's "Set a fire" ran into the Blast tool's picture**, no blank between. `pf-p-designate-0.png`, crop `out/gui/c1.png`. **Fixed.**
7. **The Load screen's save previews are glyph maps.** `out/golden/iso/gui-load.png`. Filed: `T-1077-gui-load-previews-glyphs`.
8. **The legend after retiring or losing is plain text.** `ph-menu-11-legend.png`. Filed: `T-1078-gui-legend-plain-text`.
9. **The labor manager's headers are cut letter stacks ("Animal c", "Construc") and its toggles 6 px squares in four shades.** `ph-menu-04-labor-manager.png`. Filed: `T-1079-gui-labor-manager-headers`.
10. **The Labors panel's headers run together with their icons** ("AnC▪AnT▪Bre"). `pf-p-labors-0.png`, crop `out/gui/c4.png`. Filed: `T-1080-gui-labors-panel-headers`.
11. **Settings shows "[on]" and a toggle lamp for every switch**; value settings are bare brackets. `out/golden/iso/gui-settings.png`. Filed: `T-1081-gui-settings-double-toggle`.
12. **The first view of a fortress near the map's edge is a third black void.** `start-14-fortress-first.png`, `pf-look-00-home.png`. Filed: `T-1082-gui-camera-void-at-edge`.
13. **At 1920 × 1080 the cells stay 16 px**: the main menu is a small box in black, and an 8 px black strip runs under the status bar. `1920x1080/start-01-main-menu.png`, `1920x1080/start-07-embark.png`. Filed: `T-1083-gui-large-window-scale`.
14. **The world map's cursor is a thin small square** that vanishes over forests. `start-06-world-map-region.png`. Filed: `T-1084-gui-world-map-cursor`.
15. **Hints, log lines and tooltips show keys as raw "[d]" brackets**, where every button draws a key cap. `out/golden/iso/gui-build.png` (the hint), `ph-menu-03-log.png`. Filed: `T-1085-gui-hint-keys-raw-brackets`.
16. **The standing orders' toggles read as green stripes**, and the last row sits on the panel's frame. `pf-p-orders-0.png`, crop `out/gui/c2.png`. Filed: `T-1086-gui-standing-orders-toggles`.
17. **Recipe cards' input icons are small and grey**, a named wood's too. `out/golden/iso/gui-workshop.png`, crop `out/gui/c6.png`. Filed: `T-1087-gui-recipe-input-icons`.
18. **Embark's supply icons are one 16 px cell**: a pick, an anvil and a barrel are same-size blobs. `out/golden/iso/gui-embark-supplies.png`. Filed: `T-1088-gui-embark-supply-icons`.

Seen and fine: the main menu, world generation and its preview, the world map's legend, embark's tabs and loadouts, the minimap and level gauge (click and drag), the feed's cards, the raid banner and red edge, Look on a dwarf (portrait, needs, skill pips, mood thoughts with their help line), on a creature (body outline), on the wagon and on zones, the stockpile tiles, the units list with portraits, threats, military, jobs, stocks, mood, animals, civs, Help's tabs and legend, the calendar (its date is clickable), the log's tabs, the game menu, the save, quick-save and quick-load confirmations, retiring, Legends. Every screen's actions have keys shown on screen; I found no flow that needs a key the screen does not show. No page error at either size.

Not filed: the glyph-mode Debug panel (`F12`) is a developer's screen and stays text.

## Fixed

- **A `cover` mark** (`src/ui/ui-marks.ts`, `src/ui/graphical/painter.ts`, `src/ui/graphical/widgets.ts`): a box drawn over what the screen drew before it. The marks before it no longer hide or style its cells, and its cells' backgrounds are drawn again over theirs. A dropdown's open list (`src/ui/widgets/dropdown.ts`) and a tooltip box (`src/ui/widgets/label.ts`) are covers, so the presets list is clean. Spec: `graphical-mode.md` § the marks. Test: `test/unit/ui/graphical/t-gui-playtest-fixes.test.ts` (a bar under an open list leaves its pixels as with no bar; fails before: the list carried no cover). Expectation: `test/unit/ui/t934-ui-marks.test.ts`, the open dropdown's marks include its cover.
- **The trade session's keys line** (`src/ui/screens/trade_session.ts`): a row of buttons, `captionButtons` over its keys. A click on a key or its word does what the key does. In graphics mode the keys are caps; glyph mode keeps its dim line, cell for cell. Spec: `docs/04-implementation/ui-screens/trade-session.md`. Test: the same file (eight caps; a click on "side" changes side and on "Hide" hides, in both modes; glyph cells not in the key colour).
- **Build's categories** (`src/ui/panels/build.ts`): in graphics mode they go one to a line when two do not fit beside their pictures. Spec: 24 › Build. Test: the same file ("[c] Constructions" whole in both modes, two a line in glyph mode).
- **The cursor while Look shows a creature** (`src/render/iso/layers/marks.ts`): with a `focus` mark the cursor is its outline alone. Spec: 23 § Cursor and marks. Test: `test/unit/render/iso/t937-iso-marks.test.ts` (one outline diamond with a focus mark).
- **Raiders' tags** (`src/ui/graphical/banner.ts`, `src/ui/screens/fortress.ts`): a tag that would lie over the minimap or the level gauge is not drawn (`BannerScene.avoid`). Spec: 24 › The alert moment. Test: the fixes file (the fortress hands the banner both boxes; a raider placed under the minimap gets a tag with no box to avoid and none with it).
- **Designate's columns** (`src/ui/panels/designate.ts`): the left column is a cell wider in graphics mode. Spec: 24 › Designate and Zones. Test: the fixes file (a blank between "fire" and the Blast picture).
- **T-1074, the arrow's and bolt's icons** (`src/render/sprites/art/items-gear.ts`): `idle` draws the fletching in pale feathers and the head in steel on the accent layer, and the shaft white in the tinted layer, so an oak arrow is a brown shaft with a white tail and a steel point, not a club. Spec: 23 (items' icons). Test: `test/unit/render/sprites/art/t1074-arrow-icon-fletching.test.ts`. Expectation: `test/unit/render/sprites/art/t948-art-items-gear.test.ts` reads the tinted layer for its greys rule.
- **Goldens.** I re-recorded these with `DEEPHOLM_GOLDEN_UPDATE` and looked at each new picture:
  - `iso/gui-embark-supplies`, `iso/gui-workshop` (the wooden bolts recipe), `iso/gui-stockpile` (the Ammo tile) and `iso/items-stockpile` (the arrow piles): the new arrow and bolt.
  - `iso/gui-build`: one category a line.
  - `iso/gui-trade`: the key caps.

  `test/golden/render/` and the world hashes are byte-identical.

## Filed

| File | Title |
|---|---|
| `docs/work/T-1077-gui-load-previews-glyphs` | The Load screen's save previews are glyph maps in graphics mode |
| `docs/work/T-1078-gui-legend-plain-text` | The fortress's legend after retiring or losing is plain text in graphics mode |
| `docs/work/T-1079-gui-labor-manager-headers` | The labor manager's column headers are cut-off letter stacks and its toggles are tiny |
| `docs/work/T-1080-gui-labors-panel-headers` | The Labors panel's column headers run together in graphics mode |
| `docs/work/T-1081-gui-settings-double-toggle` | Settings shows each switch twice: the words "[on]" and a toggle lamp |
| `docs/work/T-1082-gui-camera-void-at-edge` | The first view of a fortress at the map's edge is a third black void |
| `docs/work/T-1083-gui-large-window-scale` | At 1920 × 1080 the interface stays at 16 px cells: tiny menus and a black strip |
| `docs/work/T-1084-gui-world-map-cursor` | The world map's cursor is a thin small square that is easy to lose |
| `docs/work/T-1085-gui-hint-keys-raw-brackets` | Hints, log lines and tooltips show keys as raw "[d]" brackets |
| `docs/work/T-1086-gui-standing-orders-toggles` | The standing orders' toggles read as green stripes |
| `docs/work/T-1087-gui-recipe-input-icons` | Workshop recipe cards' input icons are small and grey, wooden inputs too |
| `docs/work/T-1088-gui-embark-supply-icons` | The embark supply list's one-cell icons are too small to read |

## Verdict on D-257

**Yes, after two named tasks.** A new player can do everything in graphics mode that the glyph display lets them do, with the keys the screen shows or with the mouse, and most of what they see is clearer in pictures. The fixes here removed the two things that broke a flow (a presets list you could not read, a trade you could not finish with the mouse). What remains is polish, except for two first impressions. One is `T-1082-gui-camera-void-at-edge`: the first frame of a new fortress can be a third black. The other is `T-1083-gui-large-window-scale`: on a 1920 × 1080 screen, the most common desktop size, the interface looks small and unfinished. Make graphics the default once those two land. The other ten follow-ups can come after, since glyph mode stays one setting away.

## Screenshots for the daily page

- `gui-halls-1920.png`: the played halls at 1920 × 1080: rooms tinted by use, the hearth's fire, the minimap and level gauge.
- `gui-look-dwarf.png`: Look on a dwarf: portrait, needs as bars, skills as pips, and why she is miserable.
- `gui-embark-presets.png`: the embark presets list, now drawn clean over the screen under it.
- `gui-trade.png`: the trade session; its keys line is now key caps you can click.

## Fun

| What | Where | Keep / fix / decide |
|---|---|---|
| The legend of a retired fortress lists among its notables "dog slew 1 enemy" | `ph-menu-11-legend.png` | keep |
| On `played-fortress` every dwarf is Miserable and Look shows them "Fleeing" from a bandit in the yard, while one's worst thought is "The Thane sleeps in a hovel" | `pf3-look-dwarf-0.png` | keep |
| A thought comes with its own advice: "I have not talked to anyone in a while. Helps: a hearth hall or a meeting area [z]" | `pf3-look-dwarf-0.png` | keep |
