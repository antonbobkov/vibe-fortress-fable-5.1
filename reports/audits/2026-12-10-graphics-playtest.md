# Graphics play-test, 2026-12-10

**Build:** `master` @ `e288f7a3` plus this branch (`t-gfx-playtest`) · **CI:** run 48509477809 green (e2e: 55 passed) · **Tool:** the clip recorder (`npm run record`, `tooling.md` § Clips), stills with `--stills K` · **Scope:** the graphical map in motion, on the four fixtures of `test/fixtures/`: what still looks wrong or dull, filed as work, the small things fixed.

**Method.** I recorded 20 situations (some at several zooms; 30 clips in all) and looked at their stills frame by frame, at zooms 1 to 4 and turns 0 to 2, by day, at dusk, at night and in fog, rain, storm and snow. Where a fixture had nothing to show (a caravan arriving, a flood, snow, digging) I added a scene to `src/app/clip-scenes.ts`. The stills cited live under `out/t-gfx-playtest-shots/` (not committed; every one is made again by its command). The commands below are run from the repo root; `O=out/t-gfx-playtest-shots`.

## Summary

The graphical map holds up well in motion. Fights read (swings, hit stars, blood, the raiders' rings), the hexers' casts are the best thing on screen, lightning strikes and sets trees alight with a white flash of the ground, fire spreads tile by tile, a flood pours through the halls in sheets of glinting water, snow by day is crisp, and the underground halls and workshops are rich and legible at zoom 2. No missing sprite: every row of the four tables has its own art (`npm run sprites:sheet`: 62 creatures, 171 items, 71 buildings, 47 plants, no glyph fallbacks).

What lets it down is **weather and light changing in big steps** (dusk in one frame, mud over the whole meadow in one hour, snow in 16-tile squares, the river flipping between two blues by blocks), **weather that is too faint** (a storm by day at full sun with a few drops; fog as a screen-door grid), and **readability of people** (dwarves vanishing behind the wagon and trees, a fallen dwarf reading as a red smear, caravan elves from behind looking like bottles). The grass is a quilt of hard-edged tint squares, the largest thing on the surface.

Fixed here: barrels were a head taller than dwarves; raindrops were one faint streak. Filed: 12 follow-ups.

## Situations recorded

| # | Situation | Command (`npm run record -- …`) | What it showed |
|---|---|---|---|
| 1 | The played fortress, afternoon | `--fixture played-fortress --ticks 60 --stills 10 --out $O/pf-base.png` | Wagon, stockpile, workshops; the map's south edge and its soil face |
| 2 | Gloam raiders at the halls' gatehouse, midnight, fog | `--fixture played-halls --ticks 120 --zoom 2 --size 640x400 --center 23,13,32 --stills 6 --out $O/halls-gloam-fight.png` | Dwarves asleep in the gatehouse (z's), raiders at the door; fog; the cut hill bright at night |
| 3 | The hearth hall at night (eating, sleeping) | `--fixture played-halls --ticks 120 --zoom 2 --size 640x400 --center 22,16,26 --stills 10 --out $O/halls-hall-night.png` | Dwarves round the hearth's fire, one asleep on the floor, bedrooms and dining room tinted by room |
| 4 | The workshop level, night and day | `--fixture played-halls [--skip 450] --ticks 160 --zoom 2 --size 640x400 --center 10,19,25 --stills 10 --out $O/halls-workshops-day.png` | Rich workshops, but nobody works (the gatehouse raid holds a hearth alert): the clip is one still frame |
| 5 | Winter on the surface | `--fixture played-halls --skip 17400 --ticks 60 --zoom 2 --size 640x400 --center 23,14,32 --stills 10 --out $O/halls-winter.png` | Bare winter trees, firs, no snow on this site |
| 6 | A raid at the wagon (fight, deaths) | `--fixture played-fortress --scene raid --ticks 200 --zoom 2 --size 640x400 --center 50,89,27 --stills 10 --out $O/pf-raid.png`; close: `--scene raid --ticks 120 --every 1 --zoom 3 --size 480x320 --follow gloam_warrior --stills 4 --out $O/pf-raid-close.png`, and `--zoom 4 … --stills 40 --out $O/pf-raid-zoom4.png` | Swings, hits, blood, two dwarves down; dusk falling mid-fight in one frame |
| 7 | Hexers (magic) | `--fixture played-fortress --scene hexers --ticks 160 --zoom 2 --size 640x400 --center 50,89,27 --stills 8 --out $O/pf-hexers.png` | Blue casts and wards, motes, the hexers' rings |
| 8 | A storm with lightning | `--fixture played-fortress --scene storm --ticks 160 --zoom 2 --size 640x400 --center 55,80,27 --stills 6 --out $O/pf-storm.png`; tick by tick: `--ticks 40 --every 1 --stills 1 --out $O/pf-storm-fine.png` | The strike (frames 15–16 of the fine clip) and its white flash, a tree alight; but full sun and few drops |
| 9 | Fire | `--fixture reference-fortress --scene fire --ticks 240 --every 3 --zoom 2 --size 640x400 --center 60,70,27 --stills 8 --out $O/ref-fire.png` | Flames spreading over a field of goods |
| 10 | The busy reference fortress, camera turning | `--fixture reference-fortress --ticks 160 --zoom 1 --size 640x400 --center 48,84,27 --spin 20 --stills 10 --out $O/ref-busy-spin.png` | 80 dwarves; the river flickering between two blues by blocks |
| 11 | Farming (surface plots), morning rain | `--fixture played-halls --skip 450 --ticks 160 --zoom 2 --size 640x400 --center 9,24,32 --stills 10 --out $O/halls-farm-morning.png` | Crops in rows, autumn trees, the river; reads well |
| 12 | A cavern with its crawlers | `--fixture played-halls --ticks 120 --zoom 2 --size 640x400 --center 33,23,19 --stills 10 --out $O/halls-cavern.png` | Cave moss, mushroom trees, webs, red crawlers |
| 13 | A caravan at the depot (new scene `caravan`) | `--fixture played-halls --skip 450 --scene caravan --ticks 300 --every 3 --zoom 2 --size 640x400 --center 14,19,32 --stills 10 --out $O/halls-caravan.png`; zoom 4: `--skip 450 --ticks 4 --every 1 --zoom 4 --size 480x320 --center 13,17,32 --stills 2 --out $O/halls-depot-zoom4.png` | Elves and bearers ringed round the depot on lime rings; their backs read badly |
| 14 | A flood in the halls (new scene `flood`) | `--fixture played-halls --scene flood --ticks 240 --every 3 --zoom 2 --size 640x400 --center 21,17,26 --stills 10 --out $O/halls-flood.png` | Water spreading through the dining hall and corridors, glinting; reads very well |
| 15 | Snow (new scene `snow`), night and day | `--fixture played-fortress --scene snow --ticks 200 --zoom 2 --size 640x400 --center 50,86,27 --stills 10 --out $O/pf-snow.png`; `--fixture reference-fortress --scene snow … --center 52,88,27 --out $O/ref-snow.png`; zoom 3: `--ticks 6 --every 1 --zoom 3 --size 480x320 --center 46,92,27 --stills 3 --out $O/ref-snow-zoom3.png` | Crisp white by day, grey at night; chunk squares, green trees on snow, flakes invisible |
| 16 | Digging and felling (new scene `dig`) | `--fixture played-halls --skip 450 --scene dig --ticks 600 --every 6 --zoom 2 --size 640x400 --center 17,22,26 --stills 10 --out $O/halls-dig.png`; also `--center 30,12,32` (`halls-chop`), `--fixture played-fortress [--skip 800] --scene dig --ticks 900 --every 6 … --center 60,84,27` (`pf-chop`, `pf-chop-day`), `--fixture reference-fortress --scene dig … --center 66,66,27` (`ref-chop`) | The designations draw clearly (blue dig grid on the cut rock, green chop diamonds); nobody came to dig or fell in any of five tries (the halls under a hearth alert, the surface asleep at night, then rain). Not a graphics problem; the clip of a dwarf mining is still to get |
| 17 | The surface by day, hauling | `--fixture played-fortress --skip 800 --ticks 200 --zoom 2 --size 640x400 --center 48,88,27 --stills 10 --out $O/pf-day-busy.png` | Dwarves at the workshops and stockpile, a bandit in the yard |
| 18 | Following a dwarf, turn 1, zoom 3 | `--fixture played-fortress --skip 800 --ticks 120 --every 1 --zoom 3 --turn 1 --size 480x320 --follow Hallveig --stills 6 --out $O/pf-follow-turn1.png` | The followed dwarf hidden under the wagon for seconds |
| 19 | Overview, turn 2, zoom 1 | `--fixture played-fortress --skip 800 --ticks 120 --zoom 1 --turn 2 --size 800x500 --center 48,82,27 --stills 20 --out $O/pf-overview-turn2.png` | The whole fortress; the grass quilt |
| 20 | Close-ups (zoom 4) of items, the edge, fog | `--fixture reference-fortress --ticks 2 --every 1 --zoom 4 --size 480x320 --center 60,70,27 --stills 1 --out $O/ref-items-zoom4.png`; `--fixture played-halls --ticks 1 --every 1 --zoom 4 --size 320x200 --center 17,14,32 --colors 0 --stills 1 --out $O/halls-night-zoom4.png` (and `--skip 450 … halls-day-zoom4`) | Barrels taller than dwarves; the fog's dot grid |

## Found

Each with the still that shows it.

1. **Barrels stood a head taller than dwarves** (27 px drawn to a dwarf's 18; a stockpile of them read as a forest of giant casks). `ref-north-frames/030.png`, `ref-items-zoom4-frames/000.png`, `pf-follow-turn1-frames/000.png`. **Fixed.**
2. **Raindrops were one faint 8 px streak** on one tile in sixteen: a storm read as a drizzle. `pf-storm-frames/006.png`, `pf-rain-zoom3-frames/003.png`. **Fixed in part** (each drop draws two brighter streaks: `pf-rain-zoom3-after-frames/003.png`); the density and the daylight gloom are filed.
3. **Dusk switches the whole map's light in one frame**, mid-fight. `pf-raid-frames/060.png` → `070.png`. Filed: `T-NEW-iso-dusk-pop`.
4. **A storm by day is at full sun**; rain and snow are too sparse; snowflakes are lost on snow. `pf-storm-frames/006.png`, `ref-snow-zoom3-frames/003.png`. Filed: `T-NEW-iso-storm-by-day`.
5. **The river flickers between navy and bright blue in square blocks** as it sloshes between levels 6 and 7. `ref-busy-spin-frames/000.png`, `010.png`, `060.png`. Filed: `T-NEW-iso-river-band-flicker`.
6. **Rain turns the whole meadow to brown mud in one hour.** `pf-chop-day-frames/130.png` → `140.png`. Filed: `T-NEW-iso-mud-swallows-grass`.
7. **Snow falls and melts in 16-tile squares** with straight edges. `ref-snow-zoom3-frames/003.png`. Filed: `T-NEW-iso-snow-chunk-squares`.
8. **Trees and shrubs stay summer-green on fresh snow.** `ref-snow-frames/050.png`. Filed: `T-NEW-iso-plants-under-snow`.
9. **Dwarves vanish behind the wagon, workshops and trees** (no silhouette). `pf-follow-turn1-frames/030.png`. Filed: `T-NEW-iso-occluded-silhouettes`.
10. **Fog is a regular screen-door grid of dots.** `halls-night-zoom4-frames/000.png` against `halls-day-zoom4-frames/000.png`. Filed: `T-NEW-iso-fog-screen-door`.
11. **A fallen dwarf reads as a red smear with a stick.** `pf-raid-zoom4-frames/080.png`. Filed: `T-NEW-iso-fallen-dwarf-unreadable`.
12. **Caravan elves and bearers from behind look like bottles and logs.** `halls-depot-zoom4-frames/000.png`. Filed: `T-NEW-iso-elves-from-behind`.
13. **The grass is a quilt of hard-edged tint squares.** `pf-chop-day-frames/060.png`, `pf-overview-turn2-frames/020.png`. Filed: `T-NEW-iso-grass-quilt`.
14. **Cut rock tops stay daylight-bright at night**, so a hill beside the fortress is the brightest thing on screen. `halls-gloam-fight-frames/000.png`. Filed (to decide): `T-NEW-iso-cut-tops-at-night`.

Seen and fine: the lightning strike and its flash (`pf-storm-fine-frames/015.png`), fire (`ref-fire-frames/080.png`), the hexers (`pf-hexers-frames/040.png`), the flood (`halls-flood-frames/040.png`), snow by day (`ref-snow-frames/050.png`), the dig and chop designations, the workshops (`halls-workshops-day-frames/000.png`), turns and zooms 1 to 4. No z-order bug and no flicker other than the ones above; no fallback glyph plinth anywhere.

Not filed: the `reference-fortress` surface is a test field of goods on every tile (barrels, stones, logs, chain posts), so clips of it look cluttered; that is the fixture, not the game. Nobody dug or felled in the `dig` clips (alert, night, rain): to show mining, use a fixture whose dwarves are free.

## Fixed

- **Barrels** (`src/render/sprites/art/items-gear.ts`): the barrel item is 7 px of staves on a mouth 13 px wide (was 14 px on 15), its hoops moved to match, so it stands a little lower than a dwarf. Test: `test/unit/render/sprites/art/gfx-playtest-art.test.ts` (a barrel, empty or full, is no taller than a dwarf; fails on the old art at 27 px to 18).
- **Raindrops** (`src/render/sprites/art/effects.ts`): a falling drop draws a 10 px streak brightening to its foot and a 6 px one behind it up the wind (was one 8 px streak). Test: the same file (a falling drop draws two streaks, at least 14 px; fails on the old art at 8 px in one run).
- **Goldens.** The barrel moved ten graphics goldens (every scene with a barrel in it: `iso/buildings`, `iso/gui-workshop`, `iso-halls`, `iso-raid`, `iso-raid-reference`, `iso-surface`, `iso-surface-reference`, `iso/items-stockpile`, `iso/marks-tools`, `iso/overlays`) and the rain `iso/fluids-brook` (it rains there, among barrels); I looked at the new pictures (`out/golden-iso/items-stockpile-0.png`, `fluids-brook-0.png`). `test/golden/render/` and the world hashes are byte-identical.
- **Clip scenes** (`src/app/clip-scenes.ts`, `scripts/record.mjs`): `snow` (the weather held at snow, four hours fallen before the clip), `caravan` (the next caravan sent now, the clip opening as it nears `--center`), `flood` (three full water sources poured on the floor nearest the centre), `dig` (every natural wall within 5 tiles designated to dig, every tree to fell). Test: `test/unit/gfx-playtest-clip-scenes.test.ts`.

## Filed

| File | Title |
|---|---|
| `docs/work/T-NEW-iso-dusk-pop.md` | Dusk and dawn switch the whole map's light in one frame |
| `docs/work/T-NEW-iso-storm-by-day.md` | A storm by day looks like a sunny day with a few drops |
| `docs/work/T-NEW-iso-river-band-flicker.md` | Rivers flicker between navy and bright blue in square blocks |
| `docs/work/T-NEW-iso-mud-swallows-grass.md` | Two hours of rain turn the whole meadow to brown mud at once |
| `docs/work/T-NEW-iso-snow-chunk-squares.md` | Snow falls and melts in 16-tile squares with ruler-straight edges |
| `docs/work/T-NEW-iso-plants-under-snow.md` | Trees and shrubs stay summer-green on fresh snow |
| `docs/work/T-NEW-iso-occluded-silhouettes.md` | Dwarves vanish behind the wagon, workshops and trees |
| `docs/work/T-NEW-iso-fog-screen-door.md` | Fog is a regular screen-door pattern over the whole surface |
| `docs/work/T-NEW-iso-fallen-dwarf-unreadable.md` | A fallen dwarf reads as a red smear with a stick |
| `docs/work/T-NEW-iso-elves-from-behind.md` | Caravan elves seen from behind look like green bottles |
| `docs/work/T-NEW-iso-grass-quilt.md` | The grass is a quilt of hard-edged squares |
| `docs/work/T-NEW-iso-cut-tops-at-night.md` | Cut rock tops stay daylight-bright at night |

## Fun

| What | Where | Keep / fix / decide |
|---|---|---|
| The flood pours through the hall and the dwarves at the hearth go on warming their hands, ankle-deep | `halls-flood-frames/040.png` | keep |
| At midnight ten dwarves stand round the hearth's fire and none goes to the beds a room away (the gatehouse raid's hearth alert keeps them in the hall) | `halls-hall-night-frames/000.png` | keep |
| Dwarves lie down to sleep out on the open meadow at night, z's rising over the grass, a few steps from the workshops | `pf-chop-frames/050.png` | keep |
| The raiders huddle two to a tile, shields touching, a tight knot of hoods | `pf-raid-zoom4-frames/080.png` | keep |
