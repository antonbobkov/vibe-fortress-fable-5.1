# Graphics play-test 5, 2026-12-10: access and controls

**Build:** `master` @ `d4b74114` plus this branch (`t-gfx-playtest-5`) · **CI:** see the branch's commit (`Gates:`) · **Tools:** the test build in a real browser (Chromium through Playwright, `vite --mode test`, `?display=graphics`) at 1024 × 640, 1280 × 720, 1280 × 800 and 2560 × 1440 and at 150 % browser zoom; the dev build for the first launch and Reduced motion (the test build forces it on); `npm run screenshot -- --screen --display graphics`; small scripts for the clips · **Scope:** graphics mode for a player who needs its settings: the colorblind palette, Reduced motion, Interface size, small and big windows, the keyboard alone, the mouse alone, rebound keys. A fortress's first hour (new world, embark, first dig, stockpile, Look) and the played fixtures (`played-fortress`, `played-halls`). Earlier today: [the map in motion](2026-12-10-graphics-playtest.md), [the interface](2026-12-10-graphics-interface-playtest.md), [the new player](2026-12-10-graphics-playtest-2.md), [events](2026-12-10-graphics-playtest-3.md), [a big late fortress](2026-12-10-graphics-playtest-4.md); nothing they found is repeated here.

## Summary

The keyboard player is well served: a new world, the embark, the first dig box, a stockpile and Look all work without the mouse, the cursor's arrows follow the view's turn, `Shift` moves ten, and the rebinding screen refuses a clash in plain words. Reduced motion stills the map to the pixel. What hurt: **the first dig box a new player draws shows nothing** (the game starts paused, and the graphical map drew a paused command's tiles only when time ran); **the colorblind setting reached the minimap but not the map** until the game was loaded again; **there is no large text on a laptop**, and browser zoom makes the text smaller; and **a mouse-only player cannot reach half the panels or turn the camera**. The first two are fixed here.

## Found, ranked

1. **Designations made while paused are invisible in graphics mode.** A box designated while the game is paused (by keys or the mouse) applies at once (the status row says "16 designated") but the map showed nothing until time ran or the display was rebuilt; glyph mode showed it at once. A new fortress starts paused, so a new player's first `[d]` box drew nothing on the map, and the second, and the third. (A paused command's `TilesChanged` and the like are delivered with the next tick; the graphical map's cached layers waited for them.) Before: `d03-dig-box-done.png`, `d06-second-box-paused.png`, `d08-mouse-box-paused.png` (the box after the mouse's drag), `d09-after-running.png` (it shows once time runs). **Fixed.**
2. **The colorblind setting, switched in play, did not reach the map.** Turned on: the minimap and the danger edge went to the colorblind palette, the map stayed green (`f01-colorblind-fortress-1280.png`, `k05-dev-halls-cb-live.png`); only a reload drew it (`f02-cb-played-fortress-reload.png`, `k06-dev-halls-cb-reload.png`). Turned off: the map stayed colorblind khaki over a green minimap (`f03-cb-toggled-off-live.png`). The map's layers kept the colours they had read and the pictures they had drawn. 24 § Accessibility and comfort already says a switch of the setting repaints the map. **Fixed.**
3. **No large text on a laptop; browser zoom shrinks it.** Interface size 1.5 and 2 are refused at 1280 × 800, 1366 × 768 and 1440 × 900 ("Zoom 1.5 (shown at 1: the window is small)", `a03-settings-2x-1280.png`). At 1024 × 640 the game runs at 0.75: 8 px letters (`g-1024x640-01-home.png`). At 150 % browser zoom on a 1280 screen the fit floors 1279.5 device px to 79 columns and drops to 0.75: the letters go from 16 to 12 px as the player zooms in (`b01-browser-zoom-150-at-1280.png`). Filed: `T-1117-gfx-large-text-on-small-windows`.
4. **A mouse-only player cannot reach half the panels or turn the camera.** At 80 columns the hotkey strip ends after `[u] units`; Jobs, Stocks, Animals, Civilizations, Population, the log and the overlays have no click; Help's Keys rows look like keys and are not buttons (`h02-help-keys.png`). Status row 1 opens Mood, Threats, Units and the calendar. The camera turns with `Ctrl+←/→` alone; the map zooms with `Ctrl+wheel`. Filed: `T-1118-gui-mouse-only-panels-out-of-reach`.
5. **Help's Start tab ignored a rebound key.** With Designate rebound to `g`, the strip said `[g] dig` (`i05-fortress-after-rebind.png`) and Help › Start still said "Dig in: [d]" and "Wood: [d] Chop tree" (24 § Settings: every key named is shown as its binding has it now). **Fixed.**
6. **Colorblind: the minimap's grass reads as water.** The colorblind grass (`#3A7A9C`) and shallow water (`#1890E8`) are one blue at the minimap's scale: the river past the wagon vanishes into the meadow; and the map draws its grass khaki while the minimap draws it blue (`f01-colorblind-fortress-1280.png`). Filed: `T-1119-gfx-colorblind-grass-reads-as-water`.
7. **Resizing the window moves the view.** Centred on the wagon at 1280 × 800 (49, 77), then 2560 × 1440, 1280 × 800 and 1024 × 640: the centre went to (59, 74), (28, 82), (21, 84), off the fortress (`m01-after-resizes-1024.png`). Filed: `T-1120-gfx-resize-moves-the-view`.
8. **Reduced motion has to be found first.** It works (a paused fortress with it on is still to the pixel in the dev build), but the game ignores the system's `prefers-reduced-motion`, the first launch plays the animated intro before Settings can be reached (`k00-dev-first-launch.png`), and the log's alert flash plays with it on. Filed: `T-1121-os-reduced-motion-and-first-intro`.
9. **Hints name only the mouse.** Designate says "Click 2 corners; [<] [>] levels.", Zones "Choose a kind, then drag." `Enter` at the cursor does both, and nothing says so. A keyboard player finds it by trying. Noted.
10. **Settings' switches are small and their off state is faint.** About 28 × 8 px at 1280; off is a dark track on the dark panel (`zz-switches.png`). The words beside them say on or off, so nothing is lost. Noted.
11. **2560 × 1440.** 80 × 45 at 32 px cells, crisp and roomy (`g-2560x1440-03-build.png`). Status row 1 drops the word "help" at 80 columns; Look's needs colour a full need red ("Rest 100"), which reads as an alarm on a rested dwarf. Noted.
12. **The keyboard alone.** New world → world map → embark → fortress (`c01`–`c05`), a dig box (`d02-dig-box-keys.png`), a stockpile (`e04-stockpile-box.png`), Look by `[k]`, the arrows and `Enter` (`j01-look-by-keys.png`), the map zoom by `Ctrl+↑/↓`. Rebinding Designate to `x` is refused ("Conflicts with Map: with a building tool: cycle material", `i03-rebind-x.png`); `g` is taken (`i04-rebound.png`). Fine.

## Fixed

- **A paused command's tiles show at once** (`src/app/game.ts` `markPaused`, `src/render/iso/renderer.ts` `markPaused`, `src/render/iso/painter.ts`, `src/render/map-view.ts`, `src/app/sim-host.ts` `pendingEvents`; 23 § Graphical mode › Performance). A command given while time is paused marks the tiles it names and the events it has queued render-dirty, so the next frame draws what it changed (a dig box, and any other paused command whose tiles waited for the tick). Test: `test/unit/gfx-playtest-5-paused-marks.test.ts` (a chop box by keys while paused draws as a fresh painter draws it). After: `after-01-chop-box-paused-shows.png` (the box made with the keys at 1280 × 800, still paused), the clip `dig-box-by-keys-shows-while-paused` (below).
- **The colorblind setting repaints the graphical map at once** (`src/render/palette.ts` `version`, `PaletteMemo`; the colour caches of `src/render/iso/layers/{buildings,fluids,marks,overlays,terrain}.ts`; `src/app/game.ts` makes the map's painter again on a switch; 23 § Palette). Test: `test/unit/gfx-playtest-5-colorblind-live.test.ts` (on and off in play, the map is what a painter made in that palette draws). After: `after-02-colorblind-on-live.png` (switched on in play: the map's ground, the danger edge and the minimap all in the colorblind palette), the clip `colorblind-switch-in-play`.
- **Help › Start names the keys as they are bound** (`src/ui/panels/help.ts` `helpStartRows`). Test: `test/unit/ui/gfx-playtest-5-help-start-keys.test.ts`. After: `after-09-help-start-rebound-g.png` ("Dig in: [g]", "Wood: [g] Chop tree.").

## Filed

| File | Title |
|---|---|
| `docs/work/T-1117-gfx-large-text-on-small-windows.md` | No large text on a laptop screen; browser zoom makes text smaller |
| `docs/work/T-1118-gui-mouse-only-panels-out-of-reach.md` | Mouse only: half the panels, and the camera's turn, are out of reach |
| `docs/work/T-1119-gfx-colorblind-grass-reads-as-water.md` | Colorblind palette: the minimap's grass reads as water |
| `docs/work/T-1120-gfx-resize-moves-the-view.md` | Resizing the window moves the graphical view off the fortress |
| `docs/work/T-1121-os-reduced-motion-and-first-intro.md` | Follow the system's reduced-motion setting, from the first launch |

## Clips for the daily page

Made from the screen as the game draws it in Node (the screenshot tool's whole-game raster), by a scratch script over `screenOfSave` and `src/app/apng.ts`: `npm run record` draws the map alone and cannot press keys or switch a setting.

| File | Shows |
|---|---|
| `dig-box-by-keys-shows-while-paused.png` | `played-halls`, level 26, paused: Designate, the cursor walked with the arrows, `Enter` twice; the box's blue outline shows at once over the rock |
| `colorblind-switch-in-play.png` | `played-fortress` at 1280 × 800: the colorblind setting switched on, off and on in play; the map's ground, the danger edge and the minimap change together |

The screenshots are under `out/t-gfx-playtest-5-shots/` (not committed).

## Fun

| What | Where | Keep / fix / decide |
|---|---|---|
| A lone hillfolk bandit stands by the wagon and twelve of the fortress's twenty dwarves flee from it, while the other eight drink, eat and sleep | `played-fortress`, Units | keep |
