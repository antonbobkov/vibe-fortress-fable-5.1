# Faults in the week's drawing, sound, files and core

A hunt through what changed in `src/render`, `src/platform`, `src/core` and in the ground of raid places between 12-21 and 12-28 (since 5b59b533f). Fights and raids are in [2026-12-29-faults-fights.md](2026-12-29-faults-fights.md); the rest of the week's code is in a report of its own.

## What there was to look at

| Part | Files | Lines added | The largest |
|---|---|---|---|
| render | 57 | 5,450 | scene, far map, creatures, renderer, compositor, backend-canvas, atlas, light, fire light |
| of these, drawings only | 20 | 2,600 | monsters, humanoids, quadrupeds, places, monster things |
| core | 27 | 3,175 | components, film, events, pocket, path-finding, movement, connectivity |
| platform | 3 | 435 | ambience, audio, sounds |
| ground of raid places | 8 | 1,100 | cave, hold, steading, camp, ruin, lair, mounds |

## In what order, and why

1. **The renderer, its layers' cache and the light** (`iso/renderer`, `backend-*`, `layer-cache`, `light`, `fire-light`). Every frame goes through them, they keep pictures between frames, and night was reworked on 12-27.
2. **What the scene shows** (`scene/*`, `iso/layers/*`), beside **the glyph map** (`compositor`, `things`, `environment`): the two must tell the same.
3. **The atlas and the sprites' table**: made in slices since 12-26; a creature or a thing without a picture.
4. **The far map, the legend's marks, the tale's map and film** (`far-map`, `core/film`, `core/pocket`).
5. **Path-finding, movement, connectivity** (`core`): a wrong way or a costly search.
6. **Saving and files**: `platform/storage` did not change, but what goes into a save did.
7. **Sound** (`audio`, `ambience-synth`): what plays on and never stops.
8. **The ground of raid places**: what is drawn where, and whether it can be reached.

## What was found and mended

Each has a test that fails without the mend.

**Six faults, two of them of that week.** The other four are older and came out because saves of long games were looked at closely. The two that weigh most are the saves: one could tell a player that his hall was saved when it was not. Nothing was found in the week's new drawing that had to be mended; the small things are further down.

| What a player saw | What it was | Since | Test |
|---|---|---|---|
| "Saved", though the disk was full and nothing had been kept | The write was called good when the browser had taken the order, not when it had finished. Seen in a real Chrome with a small quota | older | `test/unit/storage-full-disk.test.ts` |
| Several halls in one browser: the first autosave of a new hall was the first to be deleted | The oldest were chosen by the game's date, and a new hall is always in Year 1 | older | `test/unit/save-game.test.ts` |
| A hitch once an hour, every two seconds at full speed, as long as a cavern was kept out of | The ground behind the order was sought over the whole map each hour, for each cavern. It is remembered now until something is dug, built or locked | that week | `test/unit/threats/t1810-keep-out-cases.test.ts` |
| Nothing at first; saves and memory grew with every death | The walks and the paths of the dead were kept for good, and written into every save. In a hall of Year 12, 890 of 969 walks were of the dead, and their paths took some 430 KB. An old save is cleaned as it is loaded | older | `test/unit/movement.test.ts` |
| At full speed in snow, up to a third of the tiles of a patch stayed as they were an hour before, after about three hours in eight | The last third of a patch's change was dropped when the next hour's was heard first | older | `test/unit/render/iso/t1075-snow-stagger.test.ts` |
| At a barrow field the send screen named goods that fewer than half of the tries brought home, and gave the number wrong for others | A good found in several graves was counted once for each grave, not once for each try | that week | `test/unit/t1652-reckoning.test.ts` |

What the hour's tick took, in the middle case, before and after (on the desktop, three saves; the ticks between did not change):

| Save | Before | After |
|---|---|---|
| 63, `t19-battle`, three caverns kept out of | 77.5 ms | 10.5 ms |
| 63, `s32-sp2-y12` | 67.6 ms | 28.1 ms |
| 61, `s17` | 31.9 ms | 12.8 ms |

The new search gave the same ground as the old one in all three caverns of 97 saves. What is left of the hour's tick in the second save is over the budget of 20 ms: [T-1862-hour-tick-old-hall](../../docs/archive/tasks/T-1862-hour-tick-old-hall.md).

## Seen in the window

At 1920x1080, in Chrome, on saves of play-tests 58, 60, 61 and 63. Pictures are in `out/t-hunt-look-shots/`.

- A siege of Year 11 by day and by night, at every zoom; a battle at the door; a raid at night; a forest fire; a harvest evening; two winters with the rime wyrm; caverns on two levels with magma, water and webs. Most of them in both views: the two tell the same.
- The tale of a raid on a hold, from sunrise through the night to the next morning, in both views, and the hall after it was closed. The light is the hour's: the film runs a whole day.
- Up and down the levels, once round, out and in, away and back, in the battle, the cavern and the fire: afterwards not one pixel of the map was another.
- Memory while a siege was played, and over four days after a long tour of levels and places: it does not grow (61 to 63 MB in one hall, 79 to 84 MB in another).
- Frames in the siege: 17 ms in the middle case, 50 ms for one in a hundred, 117 ms the worst. The worst came once an hour and are the third row above.

## Read and found sound

- **Drawing**: the renderer, its kept layers and the light; the three backends; the atlas and its table (every creature, thing, building and plant has a picture); the layers of ground, things and creatures; the far map; the legend's marks; the glyph map.
- **Sound**: the beds and the synthesizer; nothing plays on, and no sound gives a broken number.
- **Core**: path-finding, movement, connectivity, the film, the raid's small fight, plurals, remains, wading.
- **The ground of raid places**: cave, camp, hold, steading, grove, ruin, lair, mounds, and how a tale draws them.

## Played by chance

| What | How much | What it found |
|---|---|---|
| A renderer that has heard everything against one made this moment: every picture of every level must be the same | 7 halls, 3,000 ticks and more each; in five of them 5,000, with orders by chance (dig, build, clear, zone, lock) | the snow; after the mend nothing |
| Grounds of raid places: each spot, post, bed, trap and way walkable and to be reached, nothing twice, nothing in rock | 2,500 for each of nine kinds | nothing |
| The same as a tale draws them | 120 for each kind | straw on a shrub in one grove of five, which harms nothing |

The first of these is `test/perf/t_hunt_look_fresh.test.ts`; it runs only when it is given saves.

## Suspected, and dropped

- A checkerboard of snow, a gap in the hatching of danger behind a tree, a red smear behind rock: all by the documents (snow comes patch by patch; the tree hides the ground; a monster behind a wall shows as a shadow).
- Camp fires and torches do not light the night in the glyph view, as they do in graphics: the document gives light there only to a pyre and the harvest fire.

## Not proven

- A lanternwood that was lost in any way but by felling or a blast would leave its light behind. I found no way in play to lose one so.
- One or two paths in an old hall belong to a dead fighter and to no walk. None came in 4,000 ticks of four halls.

## Small things left as they are

- **For the owner:** in the tale of a cave, faint darker diamonds show in the rock wherever a boulder or a plant stands on the land above (picture `tale-cave-rock-specks.png`). It came with that week.
- Closing the tab with unsaved play asks nothing. A question there would be new, so it is only proposed.
- Two halls of one browser share the names of their autosaves when season and year are the same: the later one takes the place of the other.
- After the view is moved while dusk or dawn waits to begin, the new part is not made ready beforehand; one slow frame is possible, none was seen.
- More than three vermin on one tile are drawn as three. The shadow of a thing is cut at its tile's edge by the next floor.

## Not got to

- The pictures of monsters, people, beasts and places (2,600 lines that only draw) were looked at and counted, not read line by line.
- A flood in a played hall was not looked at. Water and magma were seen in caverns only.
- The tales of a camp, a ruin, a lair and mounds were seen as still pictures of their ground, not played in the window.
- Frame times were taken on the desktop only. No mend here touches what a frame costs, but for the snow, which asks a little more of a patch in the hour it changes.
