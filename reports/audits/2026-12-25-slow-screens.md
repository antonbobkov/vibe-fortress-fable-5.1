# Slow panels and screens in an old hall

**Date:** 2026-12-25 · **Branch:** t-slow-screens · **Base:** t-batch-next 53aaded20 · **Script:** `test/perf/slow-screens.mjs`

After T-1622 (the trade screen worked out 48,300 prices for each key) the question was whether other panels hide the same kind of waste. Every panel was opened in the running game on copies of old saves, before and after the mends.

## Summary

- **One panel was slow to the hand: Add order.** Opening it took 131 ms, and 13 of its 20 keys were over 50 ms. Now the longest is 41 ms and the middle key 16 ms.
- **It was also the one that slowed the running game:** a frame with it open took 30.6 ms, two frames' time at 60 a second. Now 10.6 ms.
- **Build, Mood, Jobs and Units** did the same work again in each frame, at a smaller price. They are mended too.
- **What is still over 50 ms** is nearly all one thing: a key that jumps the map somewhere else, which draws the whole map anew.
- **The text on the screen is the same before and after**, key by key, in every panel measured. Only what a clock or a die decides differs: the hour a save was made in Load, the random seed of New world, and the hint on the embark screen.

## How it was measured

- Headless Chrome at 1920 × 1080, a test build of the base and one of the branch. The branch had by then taken in t-batch-next up to the base; the later merge of 153a51545 was not measured.
- The figure is the processor time of the page's main thread, not the clock: other agents kept the machine at three to five times its cores. The graphics card's part is not in it.
- For each case the save is loaded again, the panel opened, the pointer moved over it, the game run for 16 frames of two ticks, then the usual keys pressed. Each case was played once a build, so a difference under about 10% (or a few ms on one key) says nothing.
- The saves:
  - S03-traded (play-test 41): 51 dwarves, 2,079 stacks. All panels, both display modes for the slow ones.
  - 29-y5-horde-eve: 60 dwarves, 1,577 stacks. The slow panels again.
  - 16-caravan-in-time: 42 dwarves, a caravan with 474 goods at the depot. The trade screen.
- "Orders add" is Add order, "Build placing" the Build tool with a building chosen.
- With no panel open a running frame takes 4.5 ms (the row "Map").

## All panels, before and after

Sorted by the running frame before. Graphics mode, S03-traded; Trade on 16-caravan-in-time. A dash: the game stands still behind that screen, or it was not run.

| Panel or screen | Longest key before, ms | after | Middle key before | after | Running frame before | after |
|---|---|---|---|---|---|---|
| Orders add | 131 (`n`) | 41 (`n`) | 79 | 16 | 30.6 | 10.6 |
| Build placing | 41 (`Enter`) | 27 (`w`) | 29 | 18 | 14.6 | 8.8 |
| Jobs | 66 (`Enter`) | 72 (`Enter`) | 17 | 17 | 13.3 | 11.0 |
| Dwarf view | 92 (`Enter`) | 93 (`Enter`) | 20 | 20 | 12.3 | 10.9 |
| Look at the fullest tile | 26 (`PageDown`) | 26 (`PageDown`) | 20 | 20 | 12.2 | 12.1 |
| Mood | 69 (`Enter`) | 63 (`Enter`) | 24 | 15 | 11.7 | 8.0 |
| Labor templates | 24 (`Enter`) | 28 (`Enter`) | 12 | 12 | 10.4 | 11.2 |
| Labor manager | 30 (`Enter`) | 33 (`Enter`) | 10 | 11 | 10.1 | 10.7 |
| Units filter | 27 (`1`) | 31 (`u`) | 19 | 17 | 9.9 | 8.6 |
| Units all | 49 (`c`) | 44 (`c`) | 19 | 17 | 9.8 | 8.1 |
| Item view | 27 (`Enter`) | 28 (`Enter`) | 20 | 18 | 9.7 | 8.6 |
| Workshop | 23 (`o`) | 20 (`o`) | 18 | 16 | 9.6 | 9.0 |
| Stocks depot | 26 (`t`) | 27 (`s`) | 20 | 19 | 9.6 | 9.4 |
| Zone stockpile | 71 (`Enter`) | 71 (`Enter`) | 17 | 17 | 9.4 | 8.9 |
| Zone settings | 106 (`Enter`) | 107 (`Enter`) | 18 | 18 | 9.2 | 9.1 |
| Units | 83 (`c`) | 78 (`c`) | 20 | 18 | 9.1 | 8.8 |
| Stocks filter | 30 (`o`) | 33 (`o`) | 23 | 21 | 9.1 | 9.7 |
| Help | 34 (`?`) | 31 (`?`) | 19 | 17 | 8.8 | 7.9 |
| Stocks | 33 (`s`) | 34 (`s`) | 16 | 17 | 8.6 | 8.5 |
| Labors | 32 (`l`) | 30 (`l`) | 16 | 16 | 8.5 | 7.5 |
| Building | 14 (`down`) | 15 (`down`) | 12 | 13 | 8.3 | 7.2 |
| Log | 56 (`Enter`) | 58 (`Enter`) | 17 | 17 | 8.3 | 8.0 |
| Orders | 34 (`o`) | 34 (`o`) | 16 | 16 | 8.1 | 8.4 |
| Zones | 33 (`z`) | 28 (`z`) | 17 | 16 | 7.9 | 8.0 |
| Zone drawing | 29 (`z`) | 27 (`Enter`) | 22 | 22 | 7.9 | 7.8 |
| Military | 35 (`m`) | 35 (`m`) | 16 | 17 | 7.6 | 7.8 |
| Military members | 25 (`m`) | 29 (`m`) | 15 | 15 | 7.4 | 7.7 |
| Military station | 29 (`m`) | 31 (`m`) | 22 | 21 | 7.4 | 6.9 |
| Military kill | 26 (`m`) | 28 (`m`) | 21 | 23 | 7.3 | 7.5 |
| Jobs filter | 24 (`j`) | 23 (`j`) | 14 | 15 | 7.2 | 7.9 |
| Threats | 28 (`t`) | 29 (`t`) | 16 | 16 | 7.2 | 6.9 |
| Build walls | 25 (`right`) | 23 (`Shift down`) | 20 | 17 | 7.2 | 7.1 |
| Debug | 83 (`h`) | 74 (`h`) | 33 | 22 | 7.1 | 6.8 |
| Bestiary | 33 (`3`) | 29 (`3`) | 17 | 17 | 7.0 | 7.2 |
| Zone farm | 42 (`Enter`) | 41 (`Enter`) | 18 | 18 | 6.8 | 6.8 |
| Zone pasture | 59 (`Enter`) | 57 (`Enter`) | 15 | 14 | 6.4 | 6.1 |
| Military weapon | 22 (`w`) | 28 (`m`) | 15 | 14 | 6.3 | 6.1 |
| Civilizations | 21 (`c`) | 21 (`c`) | 17 | 15 | 6.3 | 6.6 |
| Stocks artifacts | 28 (`s`) | 31 (`s`) | 21 | 19 | 6.0 | 5.8 |
| Military leader | 22 (`l`) | 22 (`m`) | 21 | 19 | 6.0 | 6.3 |
| Military armor | 29 (`g`) | 23 (`m`) | 14 | 13 | 5.9 | 5.7 |
| Military barracks | 26 (`m`) | 20 (`m`) | 20 | 19 | 5.8 | 5.7 |
| Population | 22 (`p`) | 19 (`p`) | 11 | 10 | 5.6 | 5.2 |
| Overlays | 19 (`f`) | 18 (`f`) | 14 | 13 | 5.5 | 5.3 |
| Build menus | 37 (`w`) | 25 (`w`) | 16 | 14 | 5.5 | 5.0 |
| Animals | 29 (`n`) | 23 (`n`) | 11 | 11 | 5.4 | 5.6 |
| Units title | 35 (`u`) | 34 (`u`) | 20 | 19 | 5.4 | 5.2 |
| Depot | 25 (`c`) | 25 (`c`) | 10 | 10 | 5.4 | 5.0 |
| Animals wild | 56 (`Enter`) | 57 (`Enter`) | 11 | 11 | 5.3 | 5.3 |
| Animals pasture | 19 (`n`) | 20 (`n`) | 19 | 18 | 5.3 | 5.2 |
| Designate | 22 (`d`) | 21 (`d`) | 11 | 11 | 5.3 | 5.1 |
| Units squad | 28 (`u`) | 27 (`1`) | 26 | 26 | 5.3 | 5.0 |
| Calendar | 19 (`y`) | 19 (`y`) | 10 | 10 | 4.9 | 5.2 |
| Orders material | 22 (`o`) | 27 (`o`) | 13 | 13 | 4.9 | 5.7 |
| Map | 90 (`Home`) | 87 (`Home`) | 12 | 12 | 4.5 | 4.4 |
| Zone bedroom | 26 (`z`) | 39 (`z`) | 15 | 15 | 4.5 | 4.2 |
| Trade | 35 (`c`) | 34 (`c`) | 7 | 7 | - | - |
| Game menu | 22 (`Escape`) | 22 (`Escape`) | 5 | 5 | - | - |
| Settings | 18 (`Escape`) | 19 (`Escape`) | 4 | 4 | - | - |
| Save menu | 18 (`Ctrl s`) | 19 (`Ctrl s`) | 6 | 5 | - | - |
| Load | 20 (`down`) | 20 (`Escape`) | 11 | 9 | - | - |
| Dialog | 18 (`F9`) | 15 (`F9`) | 5 | 5 | - | - |
| Legend | 533 (`y`) | 524 (`y`) | 17 | 16 | - | - |
| Main menu | 17 (`Escape`) | 16 (`Escape`) | 2 | 3 | - | - |
| Legends | 18 (`down`) | 16 (`down`) | 17 | 15 | - | - |
| New world | 101 (`g`) | 116 (`g`) | 3 | 3 | - | - |
| World map | 41 (`Enter`) | 40 (`Enter`) | 8 | 7 | - | - |
| Embark | 37 (`Enter`) | 35 (`Enter`) | 8 | 8 | - | - |

The same on another save, and in glyph mode:

| | Year 5, 60 dwarves, graphics: longest key | running frame | The first save in glyph mode: longest key | running frame |
|---|---|---|---|---|
| Orders add | 125 to 36 | 31.8 to 10.7 | 109 to 27 | 30.9 to 8.6 |
| Build placing | 39 to 25 | 14.7 to 9.1 | 27 to 11 | 9.9 to 5.3 |
| Mood | 47 to 42 | 11.6 to 8.3 | 62 to 54 | 8.5 to 5.0 |
| Jobs | 62 to 59 | 11.7 to 11.9 | 43 to 41 | 8.3 to 5.8 |
| Workshop | 22 to 20 | 10.4 to 10.3 | 22 to 23 | 8.5 to 8.1 |
| Units all | 88 to 84 | 9.6 to 8.8 | 26 to 27 | 5.6 to 5.0 |
| Units | 52 to 50 | 10.4 to 10.2 | 51 to 47 | 5.3 to 5.3 |
| Stocks | 30 to 35 | 9.5 to 8.3 | 16 to 20 | 5.9 to 6.1 |
| Help | 31 to 30 | 8.9 to 8.3 | 39 to 40 | 5.3 to 4.6 |
| Map | 80 to 77 | 5.3 to 5.1 | 122 to 118 | 4.4 to 4.2 |

## What was mended

| Where | The waste | Now |
|---|---|---|
| Add order, Build, a workshop's list | Sorting by name made a new language comparer for every pair of names | One comparer for all |
| Add order | The list was built several times a draw; each row asked each workshop again whether it can run the recipe, and counted the hall's food again | Each asked once while the world stands |
| Add order, a workshop's list | "No thread: made at a loom" read all recipes again each time a row was measured or drawn | Once for each recipe |
| Build | The category's list was filtered and sorted for each question about the chosen row | Once |
| Mood | Every dwarf's thoughts were read up to three times a frame | Once |
| Units, Mood | Shortening a name compared it with every other name: 51 × 51 a frame | One pass over the list |
| Jobs | A blocked haul of one known item looked through all 2,079 stacks for it | Looks at that item. It helps only a hall with such hauls: the second save gained nothing |
| Orders, a workshop, a building, Stocks | The picture of a category or an input was looked for through the items table for each row | Once a game |
| Help, Mood and all wrapped lines | The same text was wrapped again each frame | Kept |

"While the world stands" means until the next tick or command (`whileWorldStands` in `src/ui/panels/context.ts`), the same stamp Orders and Jobs already used. So a running game still works these out once a tick.

**Two of the changes are in simulation files**, and neither changes an answer: `countAvailable` for one item by its id (`src/systems/items/search.ts`), and the thoughts' names kept by number (`src/systems/morale/index.ts`).

## What was left, and why

- **Keys that move the map** (`Home`, `c`, `Enter` on a job, a zone, an animal or a log line; opening a dwarf's page): 55 to 107 ms. Every tile on the screen is another one, so the whole map is drawn anew.
- **The first opening of Units**, 66 ms; the later ones took 25 to 34. I did not profile it; most likely the dwarves' portraits are drawn for the first time.
- **Debug `h`**, 74 ms: it hashes the whole world, which is what it is for.
- **Retiring the fortress**, about 530 ms, once: it writes the hall's record and its last save. Not profiled.
- **Generate in New world**, about 110 ms, once: it starts the making of a world. Not profiled.
- **The labor manager and its templates**, about 11 ms a frame: they fill the window with cells and portraits, and nearly all of it is drawing.
- **Look on the fullest tile**, 12 ms: a line for each of the tile's goods, each worked out once a frame.
- **A dwarf's page**, 11 ms: skills, gear and thoughts, thinly spread, nothing done twice that stood out.
- **Jobs, Orders, Stocks, a workshop**, 8 to 12 ms: they count the stock or ask each order's state once a tick. That is their subject, and while paused they cost nothing more.

By the letter, most panels still take more than a tenth of a 16.7 ms frame while the game runs: an open panel adds up to 8 ms. What is left is drawing and one honest reading a tick.

## Not checked

- The time to write and to read a save, and to make a world: only the menus and the keys that start them.
- Screens for the intro, the tutorial and the playground.
- The graphics card's share, and a real screen.
- Zone bedroom: the hall has no zone of that name, so that row is only the Zones list with a filter.
