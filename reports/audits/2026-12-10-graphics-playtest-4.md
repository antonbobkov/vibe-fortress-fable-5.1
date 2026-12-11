# Graphics play-test 4, 2026-12-10

**Build:** `master` @ `73e4c66f` plus this branch (`t-gfx-playtest-4`) · **CI:** see the branch's commit (`Gates:`) · **Tools:** a probe that plays the three-year script and saves it late (`test/perf/gfx_pt4_late_saves.test.ts`, on `measure.yml`), the clip recorder (`npm run record`), `npm run screenshot -- --screen --display graphics`, a draw-list timing probe (`test/perf/gfx_pt4_zoom_frame.test.ts`), and small scripts reading the saves · **Scope:** a big fortress in its second and third years in graphics mode, at 1280 × 800 and 1920 × 1080. Earlier today: [the map in motion](2026-12-10-graphics-playtest.md), [the interface](2026-12-10-graphics-interface-playtest.md), [the new player](2026-12-10-graphics-playtest-2.md), [events](2026-12-10-graphics-playtest-3.md); nothing they found is repeated here.

**Method.** No fixture is a played late fortress: `reference-fortress` has 80 dwarves on day 225 but is built, not played (26,521 items strewn on its surface), and `played-halls` stops on day 71. So the probe plays the three-year script (`threeYearsWorld`, the same as the balance runs) on GitHub and saves on days 150, 230 and 300, at each raid's arrival and 300 ticks after it, and at the end (day 336). Two runs: `three-years-p2-3` (peril 2; grew to 72 dwarves, four raids, 73 beds, twelve workshops, the Thane Ulrik Bearfist) and `three-years-p4-1` (peril 4; a siege of 26 on day 190, then a raid of 17 on day 199 that took it from 19 dwarves to 5). I looked at each as a new player would: the whole screen at both sizes, the hall and workshops at zooms 1 to 4, every panel, Look on the busy and the titled, the siege at its worst, the seasons, then retired and abandoned each to read the legend and the world map. The pictures live under `out/pt4/` (not committed; the commands below make them again).

## Summary

A big fortress reads well as a place. The hall full of 50 dwarves at the hearth, the 73-bed dormitory, the stockpiles of sacks and barrels, the twelve workshops in a block below: each is plain at zoom 2 and handsome at zoom 3, and the seasons (autumn trees, bare winter, the snow) show the years turning. What hurts is what a late fortress has and an early one does not: **a siege's crowd buries its own name tags** in a block of garble at the moment the alert is for; **the legend forgets the fortress's history** (no siege, no dead, and "dog slew 3 enemies." in lower case); **the one noble is hard to find**; and **zoomed out over a crowd the frame gets costly**. The panels hold up at 72 dwarves.

## Found, ranked

1. **A siege's name tags pile into one another.** With 16 to 38 raiders massed at the gate, the alert's one-row tags are drawn over each other with nothing to keep them apart: "gl gl g gloam  gloam hexer", "g glo   icklock r r". The block covers the crowd it names, at the moment the player most needs to read it. Still so with T-1109 merged (the tags clear of the feed's cards, `out/t-gfx-playtest-4-shots/siege-tags-pile-up-1920.png`). Filed: `T-1112-gui-siege-tags-pile-up`.
2. **The legend tells no siege and no loss.** After three years, the fortress crushed by a siege and the fortress that grew to 72 have legends that read alike: their firsts, "The first raid was driven off." (in Year 1), and a short kill list. Nothing says a siege came or how many died. Filed: `T-1113-legend-sieges-and-losses`. Its kill list put the dogs first as "dog slew 3 enemies.": an unnamed animal's kills count to its species' name, so every dog's kills pooled under a lower-case "name". **Fixed** (below).
3. **The Thane is hard to find.** With 72 dwarves alike at the hearth, nothing on the map marks the Thane; the Units list's `♦` does not say which title; Look's header says `Miner · adult · Gate Guard` and puts `Title Thane` on its last line, below the fold at 1280 with a full kit; Look's list on a tile names no title. Filed: `T-1114-gui-thane-hard-to-find`.
4. **The frame zoomed out over a crowd.** Building the draw list (Node, 1920 × 1080, the game at 4×) over the reference fortress: 3.17 ms at zoom 4, 4.69 ms at zoom 3, 5.33 ms at zoom 2, 7.15 ms (p90 10.45 ms) at zoom 1, with 301, 494, 921 and 1,355 moving pictures. That is before a pixel is drawn; T-1090 measures zoom 3 only. The played saves are lighter (about 2 ms, 266 to 326 moving, during the siege). Filed: `T-1115-gfx-frame-at-zoom-1`.
5. **A crowd's count over pets a wall hides.** Four cats behind a cut wall at the hearth get no silhouette (only dwarves and hostiles do) and vanish, while their `×4` floats over the bare floor beside the wall. Filed: `T-1116-gfx-crowd-count-over-hidden-pets`.
6. **The sidebar at 1280 squeezes the map.** With a panel open the map keeps the left part of the screen, and the minimap and gauge stand over about a seventh of what is left, in the middle of the fortress. As designed; noted.
7. **1920 shows fewer rows than 1280.** Auto zoom picks 24 px cells at 1920 × 1080: 80 × 45 cells against 1280 × 800's 80 × 50, so the 72-dwarf Units list shows fewer rows on the bigger screen. `Ctrl+↓` gives smaller cells. Noted.
8. **Three years of battles litter the fields.** Skeletons, rotten food (98 on the surface), 67 spent arrows and dropped gear lie across the meadow and round the gate of the peril-2 fortress. It tells the fortress's story, and it clutters it. Noted, not filed.
9. **The workshop block.** At zoom 2 twelve workshops in a 4 × 3 block are one brown and blue mass; at zoom 3 their outlines and tools read. A dwarf asleep on a workshop floor shows its "z". Fine.
10. **The crowded hall.** 72 dwarves crowd the hearth hall and read as a crowd, with `×4` counts on the busiest tiles; the dormitory's beds stand jammed corner to corner. Fine.
11. **Seasons.** Autumn colours and bare winter trees read well; snow on the late fortress keeps the green plant diamonds (known: T-1064, T-1099).
12. **Moods.** The mood panel reads well at 72 dwarves. After the catastrophe the hall looks as it did when full, only emptier: the loss shows in the count, not the picture.

Seen and known: raw `[b > Furniture]` brackets in mood hints (T-1085).

Not a finding: `End` after loading a probe save says "No danger line has a place to go to." (the probe's saves have no log), and the legends of these saves say "Region 0" with empty last words (no world map, no log in a test save).

## Fixed

- **The legend names an unnamed beast's kills as the fortress's** (`src/app/legend.ts`, `ui.legend.kill_beasts`, 24 § The legend record): "The fortress's dogs slew 3 enemies." where it read "dog slew 3 enemies."; a named dog keeps its name ("Fang slew 3 enemies."). Test: `test/unit/ui/gfx-playtest-4-legend.test.ts`. After: `out/t-gfx-playtest-4-shots/legend-fortress-dogs-1280.png`, `legend-fortress-dogs-p4-1920.png`.
- **Two probes for late saves** (`test/perf/gfx_pt4_late_saves.test.ts`, `GFX_PT4=1`; `test/perf/gfx_pt4_zoom_frame.test.ts`, `GFX_PT4_FRAME=1`): both skip unless asked. The first makes the played late-fortress saves this test used; run it on `measure.yml` (`-f suite=perf -f file=test/perf/gfx_pt4_late_saves.test.ts -f perf_env="GFX_PT4=1 GFX_PT4_SEED=three-years-p2-3 GFX_PT4_PERIL=2"`) and take the saves from the artifact's `out/gfx-pt4/`.

## Filed

| File | Title |
|---|---|
| `docs/work/T-1112-gui-siege-tags-pile-up.md` | A siege's name tags pile into one another |
| `docs/work/T-1113-legend-sieges-and-losses.md` | The legend tells no siege and no loss |
| `docs/work/T-1114-gui-thane-hard-to-find.md` | The Thane is hard to find |
| `docs/work/T-1115-gfx-frame-at-zoom-1.md` | Measure the graphical frame at zoom 1 over a big fortress |
| `docs/work/T-1116-gfx-crowd-count-over-hidden-pets.md` | A crowd's count floats over pets a wall hides |

## Clips for the daily page

The saves are the probe's (`three-years-p2-3-*`, `three-years-p4-1-*`, above).

| File | Shows | Command (`npm run record -- …`) |
|---|---|---|
| `siege-of-thirty-eight-at-the-gate.png` | A siege of 26 and the raid behind it mass round the gatehouse | `--save three-years-p4-1-siege-d190.deepholm --skip 150 --center 28,7,32 --zoom 2 --ticks 360 --every 4 --fps 10 --size 480x300` |
| `winter-raid-cuts-down-the-wagon-guard.png` | Nine days later a raid of 17 falls on the dwarves by the wagon | `--save three-years-p4-1-raid-d199.deepholm --center 26,4,32 --zoom 2 --ticks 330 --every 3 --fps 10 --size 480x300` |
| `seventy-two-dwarves-crowd-the-hearth-hall.png` | The third year's hall: fifty dwarves at the hearth, the dormitory, the stores | `--save three-years-p2-3-day300.deepholm --center 25,12,26 --zoom 2 --ticks 360 --every 4 --fps 10 --size 480x300` |
| `established-fortress-in-its-third-autumn-turns-round.png` | The whole fortress at zoom 1 in its third autumn, the view turning | `--save three-years-p2-3-day300.deepholm --skip 300 --center 22,14,32 --zoom 1 --ticks 320 --every 4 --fps 10 --spin 20 --size 480x300` |
| `twelve-workshops-in-a-block-under-the-hall.png` | The workshop block under the hall: forge, smelter, kitchens, kiln, loom | `--save three-years-p2-3-day300.deepholm --skip 600 --center 7,19,25 --zoom 2 --ticks 360 --every 4 --fps 10 --size 480x300` |

## Fun

| What | Where | Keep / fix / decide |
|---|---|---|
| The peril-4 fortress, broken by a siege and a raid nine days apart, goes on into Year 4 with a handful of dwarves and eleven cats among the skeletons | `three-years-p4-1-day300` | keep |
| The best killers of a 72-dwarf fortress's three years were its dogs, first in the legend | the legend of `three-years-p2-3-day336-end` | keep (the words fixed) |
| A siege of 26 and a raid behind it, 38 hostiles, stand massed round a locked gatehouse | `siege-of-thirty-eight-at-the-gate` | keep (the tags filed) |
