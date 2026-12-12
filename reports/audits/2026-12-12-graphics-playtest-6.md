# Graphics play-test 6, 2026-12-12: poses, panels, hitches and pace

**Build:** `master` @ `bfd047bd` plus this branch (`t-gfx-playtest-6`) · **CI:** see the branch's commit (`Gates:`) · **Tools:** headless Chromium through Playwright over CDP. The test build (`vite build --mode test`, `?display=graphics`, the `__deepholm` hook) was used for hover, picking and state. The prod build (animations on, no hook) was used for frame timing (rAF gaps and long tasks) and the clips. Window sizes were 1280 × 800, 1024 × 640, and 853 × 533 at device scale 1.5 and 1.25. `npm run record` made the clip. · **Scope:** playing as a player in graphics mode with the mouse and the keys, at zooms 1 to 4, all four turns and several levels, and at 1×, 2× and 4×:

- a new world (seed `pt6-a`, "Deepdeep") from the embark to day 3, with a carpenter, a still, a mason, orders and a stockpile
- a second new world (`pt6-b`), first two days
- `played-halls`, `played-fortress` and `reference-fortress`
- the probe's siege save `three-years-p4-1-siege-d190` (38 hostiles at the gate)

On every screen I looked for a fall back to the glyph look, a hover or selection that doesn't line up with the mouse, hitches, wrong poses and pacing. The owner's play-test of 12-12 found seven problems that are already being fixed, so they are not repeated here:

- the first visit to a level lags
- the hover square is off when the view is levels up
- the stair art is plain
- a sleeping dwarf slides
- there is no digging animation
- workshop add-order screens drop into text mode
- sleep and meals come too often

Nothing filed by play-tests 1 to 5 is repeated either.

## Summary

Graphics mode holds up under long play. These were smooth, with numbers below:

- the siege of 38 at 4×
- `played-halls` at 1× and 2×
- every panel's first open
- every turn and zoom

The hover square sits on the pointer at every zoom, turn and window size I tried, except the edge cases noted below. The biggest gap is **life on the map**: apart from walking, sleeping and fighting, a dwarf has one pose, standing upright and still. That covers crafting at a bench, building, chopping, farming, eating at a table and crossing water. Next is a group of **glyph-look leftovers**:

- tooltip boxes drawn as `[text]`
- raw `[d]` keys in Help and Jobs
- a Legend row that overprints the next

A **panel opening over the thing the player clicked** hides it on the right half of the map. Nothing new hitched. The only frame-time problems are the known large-fortress ones (T-1090, T-1115). Pacing on a new fortress is slow but explained: idle dwarves have no job they can do, and every unbuilt workshop says why. No fix was trivial enough to make here.

## Found, ranked

1. **No work, sit or wade poses.** A creature has six animations: idle, walk, attack, hurt, asleep and lying (`animationOf` in `src/render/iso/layers/creatures.ts`). Digging is getting one (`t-dig-anim-sleep-slide`). Everything else a dwarf does in place shows the idle stand:
   - A dwarf making a table at the carpenter's stands still on the bench for the whole job, then walks off (clip `crafting-at-the-carpenter-stands-still.png`).
   - A hungry dwarf eating at the still stands upright at zoom 4 (`u01-eating.png`).
   - Building, chopping, farming, fishing and butchering also show the idle stand.
   - Wading through shallow water looks like walking on dry ground.
   - Climbing stairs and falling are jumps.

   Most of the map is dwarves at work, so most of the map is upright statues. Filed: `T-1129-gfx-work-and-sit-poses`.
2. **A panel opens over what was clicked.** The sidebar takes the right 36 columns, and the map view keeps its top-left. A click on the right 45% of the map opens the panel on top of the thing clicked: the forge at (752, 354) goes under its own workshop panel (`c01-forge-click.png` → `c02-forge-panel.png`), and a tile at (900, 250) goes under its Look panel (`k01-click-right-covered.png`). Filed: `T-1130-gfx-panel-hides-clicked-thing`.
3. **Tooltip boxes keep the text look.** The box over a cut row is `[` text `]` on flat panel colour, with no frame:
   - `[• Greaves · 2 bars]` over the forge's recipes (`c02-forge-panel.png`).
   - `[Every panel in a list…]` across the status row, running into the date as "Day 15 of A[Every…" (`d02-more.png`).

   Filed: `T-1131-gui-tooltip-box-text-look`.
4. **Raw keys left after T-1085:**
   - Help › Start rows show `[d] [z] [b] [o] [e] [m] [?]` as bracketed text (`p-help.png`).
   - Help › Keys shows its keys as plain letters, not caps (`p-help-keys.png`).
   - The Jobs rule reads "Orders waiting (1) [Tab]" (`t06-jobs.png`).

   Filed: `T-1132-gui-raw-keys-help-and-jobs`.
5. **Help › Legend:**
   - "tree: maple, oak, willow, ironwood" wraps into the gap row, and "ironwood" touches the next row's text.
   - "flowers on grass (outdoors)" shows a glyph bar where every other row has a picture.

   Evidence: `y02-legend-crop.png`, `y01-help-legend.png`. Filed: `T-1133-gui-help-legend-overlap`.
6. **The workshop panel says "Orders (5)" and lists 3,** with blank rows below and nothing saying `[o]` shows the rest (`c02-forge-panel.png`). Filed: `T-1134-gui-workshop-orders-more-line`.
7. **Zooming with the pointer on the minimap or the camera bar jumps the view.** The anchor is the tile hidden under the widget. `Ctrl+wheel` over the minimap moved the centre from (24, 20) to (11, 23); `Ctrl+↑` over the camera bar moved it to (27, 18). Filed: `T-1135-gfx-zoom-over-overlay-widgets`.
8. **Hitches: none new.** All from the prod build at 1280 × 800, headless:

   | What | Result |
   |---|---|
   | `played-halls` at 1× and at 2× | 63 fps over 40 s and 30 s, no gap over 80 ms (an earlier first run had one of 117 ms at 1×, and 54 to 73 ms long tasks at 2×) |
   | `played-halls` at 4× | 64 fps over 90 s, five gaps of 83 to 100 ms |
   | The siege save, load | one long task of 201 ms |
   | The siege save at 1×, 2× and 4×, fortress in view, zoom 1 to 4 | no frame over 50 ms but one of 83 ms (`v05-siege-view-4x.png`) |
   | Every panel's first open, every turn and zoom | ≤ 50 ms |
   | Quick save (`F5`) | one long task of 60 ms |
   | `played-halls`, load | a 408 ms long task, then seven frames of 55 to 67 ms |
   | `reference-fortress`, load | 823 ms |
   | `reference-fortress` at 4× | 26 fps, worst frame 383 ms, long tasks 4.6 s of 8 s (`q21-ref-4x.png`) |

   The `reference-fortress` 4× numbers are evidence for the open T-1090 and T-1115, not a new filing.
9. **Hover and picking: aligned.** I used a pixel diff of the hover square against the pointer:
   - at zoom 1 to 4 and turns 0 to 3, with a panel open and closed
   - at 1024 × 640, and at device scales 1.25 and 1.5 (`h01-z1-hover.png`)
   - at Interface size 1.5, on levels 25 and 32

   Two exceptions:
   - With the pointer on the map block's side skirt below an edge tile, the edge tile lights 25 to 55 px above the pointer. Minor; noted, not filed.
   - Offsets near the pit above ground are the known levels-up pick problem (`t-level-lag-mouse`).
10. **Pacing on a new fortress: slow, but explained.**
    - On Deepdeep's first 48 hours, 42% of dwarf samples were idle. On `pt6-b`'s first day, 56% idle with 10 trees marked to chop and one axe.
    - The idle dwarves say "No job".
    - The still and the mason planned on day 1 were still unbuilt on day 3; both say why: "waiting: 1 stone - dig down to rock: soil 4 levels deep".
    - The bed order says "cloth kept for wounds".

    Every wait has its reason on screen, so nothing is filed. A line naming the missing tool when there are designations and idle dwarves ("36 dig jobs, 2 picks") would help a new player. Noted.
11. **Screens checked that stay in the graphics look:**
    - Trade (Civilizations, `z03-trade.png`) and Depot (`z02-depot.png`)
    - Labors (`pace-labors.png`)
    - Units, Military, Stocks, Animals, Population, Mood, Threats, Calendar, Overlays and Zones (`p-*.png`)
    - Build and its tabs (`s-build-*.png`), Look (`s-look-dwarf*.png`)
    - Settings, rename and retire (`g-*.png`)
    - the world map, embark and presets (`n01`–`n03`)
12. **Art at zoom 1 and 2** reads as one set across the wagon, the workshops, barrels, sacks, the stockpile tiles, trees, shrubs and boulders (`x01-fort-zoom1.png`, `x02-fort-zoom2.png`). One small mismatch: the side of the map block (the black wedge with a striped rim) is a lot darker than anything else at zoom 1. Noted.

## Fixed

None. Nothing found was a one-line fix outside the areas other agents are working on.

## Filed

| File | Title |
|---|---|
| `docs/work/T-1129-gfx-work-and-sit-poses.md` | Dwarves stand idle while they craft, build, chop, farm, eat and wade |
| `docs/work/T-1130-gfx-panel-hides-clicked-thing.md` | Clicking the map's right side opens a panel over what was clicked |
| `docs/work/T-1131-gui-tooltip-box-text-look.md` | Tooltip boxes keep the glyph look in graphics mode |
| `docs/work/T-1132-gui-raw-keys-help-and-jobs.md` | Help and the Jobs panel still show keys as raw "[d]" in graphics mode |
| `docs/work/T-1133-gui-help-legend-overlap.md` | Help › Legend: a wrapped row overprints the next, and flowers are a glyph |
| `docs/work/T-1134-gui-workshop-orders-more-line.md` | The workshop panel says "Orders (5)" and shows 3, with nothing for the rest |
| `docs/work/T-1135-gfx-zoom-over-overlay-widgets.md` | Zooming with the pointer on the minimap or the camera bar jumps the view |

## Clips for the daily page

Screenshots and the clip are in `out/t-gfx-playtest-6-shots/` (not committed).

| File | Shows | Command (`npm run record -- …`) |
|---|---|---|
| `crafting-at-the-carpenter-stands-still.png` | Deepdeep, day 3, in the rain: a dwarf makes furniture at the carpenter's workshop, standing upright and still for the whole job, then walks off | `--save new-d3.deepholm --center 39,21,27 --zoom 3 --ticks 360 --every 3 --fps 10 --size 480x300` (the save is Deepdeep's day 3, exported by the play-test) |

## Fun

| What | Where | Keep / fix / decide |
|---|---|---|
| The ram breaks the west door while 38 gloam warriors, archers, captains and trollkin pile up in tags over the gate, and a bandit wanders into the farm plots | the siege save, `v05-siege-view-4x.png` | keep |
| A lynx and "a beast that hunts dwarves" show up on day 2 of a seven-dwarf fortress that has no hall to hide in | `pt6-b`, `pace-labors.png` | keep |
| The carpenter's workshop stops because "the last cloth is kept to bandage wounds": the fortress puts its future patients ahead of its beds | Deepdeep, day 2 | keep |
